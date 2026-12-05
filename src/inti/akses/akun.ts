/**
 * Akun, sesi, undangan, dan atur ulang sandi (RANCANGAN §3.4, §5.1).
 *
 * - Token sesi dan undangan hanya disimpan sebagai hash sha256.
 * - Undangan sekali pakai: ditandai terpakai secara atomik (UPDATE ... WHERE dipakai_pada IS NULL).
 * - Admin situs tidak otomatis bisa melihat isi kebun.
 */
import { and, eq, gt, isNull, isNotNull, ne, or, sql } from "drizzle-orm";
import type { Db, DbAtauTx } from "./db";
import { pengguna, sesi, usaha, anggota, undangan, riwayat, type Peran, type JenisUndangan } from "../skema/akun";
import { hashSandi, cocokSandi, tokenBaru, hashToken, bakukanPengenal, SANDI_MIN, SANDI_TERKUNCI } from "./sandi";
import { AksesDitolak, GalatData } from "./galat";
import { type Konteks, type PenggunaMasuk, wajibBoleh } from "./konteks";
import { nantiIso, SATU_HARI } from "../waktu";
import { sekaliKirim, POLA_KUNCI_KIRIM } from "./kirim";
import {
  batalkanPercobaan,
  bersihkanPercobaanBerhasil,
  bersihkanPercobaanLama,
  catatPercobaan,
  denganGiliranSandi,
  galatSibuk,
  giliranSandiPenuh,
  jedaPercobaan,
  PESAN_SIBUK,
  kunciGanti,
  kunciIp,
  kunciMasuk,
  pesanTerkunci,
} from "./percobaan";
import { bersihkanJejakLama, catatJejak, jaringanPernahMasuk } from "./jejak";

export const UMUR_SESI_MS = 30 * SATU_HARI;
export const UMUR_UNDANGAN_MS = 7 * SATU_HARI;
export const UMUR_ATUR_ULANG_MS = 1 * SATU_HARI;

/** Batas panjang isian sebelum pekerjaan apa pun (W2): sama dengan zod di aksi dan `periksaSandi`. */
export const PANJANG_PENGENAL_MAKS = 254;
export const PANJANG_SANDI_MAKS = 200;

/** IP (dari `ipKlien` lapisan app; null tanpa proxy tepercaya) dan agen pengguna untuk pembatas dan jejak akun. */
export type OpsiKlien = { ip?: string | null; ua?: string | null };

// ---------------------------------------------------------------------------
// Pemeriksaan isian akun
// ---------------------------------------------------------------------------

export function periksaIsianAkun(isian: { nama: string; pengenal: string; sandi: string }) {
  const nama = isian.nama.trim();
  if (nama.length < 2 || nama.length > 80) throw new GalatData("Nama harus 2 sampai 80 huruf.");
  if (isian.pengenal.length > PANJANG_PENGENAL_MAKS) throw new GalatData("Email atau nomor HP terlalu panjang.");
  const pengenal = bakukanPengenal(isian.pengenal);
  if (!pengenal) throw new GalatData("Isi email atau nomor HP yang benar, misalnya 0812xxxxxxxx.");
  periksaSandi(isian.sandi);
  return { nama, pengenal, sandi: isian.sandi };
}

export function periksaSandi(sandi: string) {
  if (sandi.length < SANDI_MIN) throw new GalatData(`Kata sandi minimal ${SANDI_MIN} karakter.`);
  if (sandi.length > PANJANG_SANDI_MAKS) throw new GalatData("Kata sandi terlalu panjang.");
}

/** Satu percobaan dicatat di ember sebelum pekerjaan mahal; terkunci → GalatData dengan pesan yang sama untuk siapa pun. */
async function ambilJatah(db: Db, kunci: string[], jejak: { pengguna_id: string | null } & OpsiKlien) {
  const cek = await catatPercobaan(db, { kunci });
  if (!cek.boleh) {
    // Jejak `terkunci` ditulis sekali, saat kunci dipasang (AB-19).
    if (cek.baru_terkunci) await catatJejak(db, { pengguna_id: jejak.pengguna_id, jenis: "terkunci", ip: jejak.ip, ua: jejak.ua });
    throw new GalatData(pesanTerkunci(cek.sampai_ms));
  }
  if (cek.jeda_ms > 0) await jedaPercobaan.tidur(cek.jeda_ms);
  return cek;
}

/** Semafor penuh: tolak SEBELUM percobaan dicatat (sandi tidak diperiksa, jadi bukan kegagalan; perbaikan tinjauan). */
function tolakBilaSibuk() {
  if (giliranSandiPenuh()) throw new GalatData(PESAN_SIBUK);
}

/**
 * scrypt di bawah semafor sesudah `ambilJatah`. Bila ditolak `PESAN_SIBUK` (semafor penuh di antara pemeriksaan awal dan
 * giliran), hitungan ember yang baru dinaikkan dikurangi lagi agar pengguna yang mengulang tidak terkunci.
 */
async function giliranSandiTercatat<T>(db: Db, kunci: string[], kerja: () => Promise<T>): Promise<T> {
  try {
    return await denganGiliranSandi(kerja);
  } catch (e) {
    if (galatSibuk(e)) await batalkanPercobaan(db, kunci);
    throw e;
  }
}

/** Peluang pembersihan sesekali per percobaan masuk (tanpa cron, D-13). */
export const PELUANG_BERSIH = 0.01;

/** Membersihkan ember percobaan lama, sesi kedaluwarsa, dan jejak akun lebih dari 90 hari. */
export async function bersihkanAkunLama(db: Db, kini_ms = Date.now()) {
  const percobaan = await bersihkanPercobaanLama(db, kini_ms);
  await bersihkanSesi(db);
  const jejak = await bersihkanJejakLama(db, kini_ms);
  return { percobaan, jejak };
}

async function bersihSesekali(db: Db) {
  if (Math.random() >= PELUANG_BERSIH) return;
  try {
    await bersihkanAkunLama(db);
  } catch {
    // Pembersihan tidak boleh menggagalkan masuk.
  }
}

function penggunaMasukDari(p: typeof pengguna.$inferSelect): PenggunaMasuk {
  return { id: p.id, nama: p.nama, pengenal_masuk: p.pengenal_masuk, admin_situs: p.admin_situs };
}

// ---------------------------------------------------------------------------
// Sesi
// ---------------------------------------------------------------------------

async function buatSesi(db: DbAtauTx, pengguna_id: string) {
  const token = tokenBaru();
  const kedaluwarsa = nantiIso(UMUR_SESI_MS);
  await db.insert(sesi).values({ pengguna_id, token_hash: hashToken(token), kedaluwarsa });
  return { token, kedaluwarsa };
}

let hashPalsu: Promise<string> | null = null;

/**
 * Masuk dengan email/nomor HP dan sandi (rancangan Tahap 6 D-13). Mengembalikan token sesi, null bila salah, atau
 * melempar GalatData bila terkunci atau server sibuk.
 *
 * Urutan: batas panjang (W2) → ember di basis data, dicatat atomik SEBELUM scrypt (percobaan serentak ikut terhitung)
 * → scrypt di bawah semafor → berhasil: ember `pip:` dihapus, `ip:`/`p:` dikurangi satu. Isian yang terlalu panjang
 * atau bukan pengenal memakai satu ember `tidak-sah` dan tidak pernah menjalankan scrypt.
 */
export async function masuk(db: Db, pengenalMasukan: string, sandi: string, opsi: OpsiKlien = {}) {
  const ip = opsi.ip ?? null;
  const ua = opsi.ua ?? null;
  const panjangSah = pengenalMasukan.length <= PANJANG_PENGENAL_MAKS && sandi.length <= PANJANG_SANDI_MAKS;
  const pengenal = panjangSah ? bakukanPengenal(pengenalMasukan) : null;
  const [p] = pengenal ? await db.select().from(pengguna).where(eq(pengguna.pengenal_masuk, pengenal)).limit(1) : [];
  const dikenal = p && ip ? await jaringanPernahMasuk(db, p.id, ip) : false;
  const kunci = kunciMasuk(pengenal ?? "tidak-sah", ip, { jaringanDikenal: dikenal });
  tolakBilaSibuk();
  const cek = await ambilJatah(db, kunci, { pengguna_id: p?.id ?? null, ip, ua });
  await bersihSesekali(db);

  const catatGagal = async () => {
    // Paling banyak satu baris per percobaan yang masih di dalam ambang (AB-19).
    if (cek.dalam_batas) await catatJejak(db, { pengguna_id: p?.id ?? null, jenis: "gagal", ip, ua });
  };
  if (!pengenal) {
    await catatGagal();
    return null;
  }
  const cocok = await giliranSandiTercatat(db, kunci, async () => {
    if (!p || !p.aktif || p.sandi_hash === SANDI_TERKUNCI) {
      // Samakan waktu tanggap agar keberadaan akun tidak bisa ditebak dari lamanya.
      hashPalsu ??= hashSandi("sandi-palsu-untuk-penyamaan-waktu");
      await cocokSandi(sandi, await hashPalsu);
      return false;
    }
    return cocokSandi(sandi, p.sandi_hash);
  });
  if (!cocok || !p) {
    await catatGagal();
    return null;
  }
  const sesiBaru = await buatSesi(db, p.id);
  await bersihkanPercobaanBerhasil(db, kunci);
  await catatJejak(db, { pengguna_id: p.id, jenis: "masuk", ip, ua });
  return sesiBaru;
}

export async function penggunaDariToken(db: Db, token: string | undefined | null): Promise<PenggunaMasuk | null> {
  if (!token) return null;
  const kini = new Date().toISOString();
  const [b] = await db
    .select({ p: pengguna })
    .from(sesi)
    .innerJoin(pengguna, eq(pengguna.id, sesi.pengguna_id))
    .where(and(eq(sesi.token_hash, hashToken(token)), gt(sesi.kedaluwarsa, kini), eq(pengguna.aktif, true)))
    .limit(1);
  return b ? penggunaMasukDari(b.p) : null;
}

export async function keluar(db: Db, token: string | undefined | null) {
  if (!token) return;
  await db.delete(sesi).where(eq(sesi.token_hash, hashToken(token)));
}

/** Membersihkan sesi kedaluwarsa. Aman dipanggil kapan saja (dipanggil sesekali dari `masuk`). */
export async function bersihkanSesi(db: Db) {
  await db.delete(sesi).where(sql`${sesi.kedaluwarsa} <= ${new Date().toISOString()}`);
}

/**
 * Keluar dari semua perangkat (W7, D-21): semua sesi akun ini dihapus, kecuali `sisakanToken` bila diberikan. Tidak
 * menyentuh sesi akun lain. Mengembalikan jumlah sesi yang dihapus.
 */
export async function keluarSemua(db: Db, p: PenggunaMasuk, opsi: OpsiKlien & { sisakanToken?: string | null } = {}) {
  return db.transaction(async (tx) => {
    const r = await tx
      .delete(sesi)
      .where(and(eq(sesi.pengguna_id, p.id), opsi.sisakanToken ? ne(sesi.token_hash, hashToken(opsi.sisakanToken)) : undefined));
    await catatJejak(tx, { pengguna_id: p.id, jenis: "keluar_semua", ip: opsi.ip, ua: opsi.ua });
    return r.rowsAffected;
  });
}

// ---------------------------------------------------------------------------
// Undangan
// ---------------------------------------------------------------------------

async function simpanUndangan(
  db: DbAtauTx,
  data: {
    jenis: JenisUndangan;
    usaha_id?: string | null;
    peran?: Peran | null;
    pengguna_id?: string | null;
    nama_usulan?: string | null;
    dibuat_oleh: string | null;
    umur: number;
  },
) {
  const token = tokenBaru();
  const [u] = await db
    .insert(undangan)
    .values({
      jenis: data.jenis,
      usaha_id: data.usaha_id ?? null,
      peran: data.peran ?? null,
      pengguna_id: data.pengguna_id ?? null,
      nama_usulan: data.nama_usulan ?? null,
      dibuat_oleh: data.dibuat_oleh,
      token_hash: hashToken(token),
      kedaluwarsa: nantiIso(data.umur),
    })
    .returning();
  return { token, undangan: u };
}

// ---------------------------------------------------------------------------
// Kiriman ulang pembuatan tautan (kunci_kirim; experimental.useOffline mengirim ulang aksi yang jaringannya putus)
// ---------------------------------------------------------------------------

/** Opsi kiriman: `kunci` = kunci_kirim formulir (32 heks). Kosong hanya untuk skrip dan uji yang memanggil langsung. */
export type OpsiKirimTautan = { kunci?: string };

type BarisUndangan = typeof undangan.$inferSelect;
type TautanBaru = { token: string; undangan: BarisUndangan };
/** `ulang: true` = kiriman yang sama sudah pernah tersimpan; tidak ada undangan kedua, tokennya diganti. */
export type HasilTautan = TautanBaru & { ulang: boolean };

export const JENIS_KIRIM_UNDANGAN_ANGGOTA = "undangan_anggota";
export const JENIS_KIRIM_ATUR_ULANG = "tautan_atur_ulang";

export const PESAN_TAUTAN_ULANG_TIDAK_BERLAKU =
  "Tautan dari kiriman ini sudah dipakai, dicabut, atau kedaluwarsa. Muat ulang halaman lalu buat tautan baru.";

/**
 * Kiriman ulang (kunci_kirim sama) tidak membuat undangan kedua. Token tidak boleh disimpan selain sebagai hash, jadi
 * token pertama tidak bisa dikembalikan lagi; padahal kiriman diulang justru karena jawaban pertama (berisi token itu)
 * tidak pernah sampai. Maka token baris yang SAMA diganti dan tautan barunya dikembalikan; token pertama tidak berlaku
 * lagi. Hanya untuk tautan yang masih terbuka, dengan jenis, pembuat, kebun, dan sasaran yang sama.
 */
export async function putarTokenUndangan(
  db: DbAtauTx,
  id: string,
  syarat: { jenis: JenisUndangan; dibuat_oleh: string; usaha_id: string | null; pengguna_id?: string | null },
): Promise<TautanBaru> {
  const token = tokenBaru();
  const kini = new Date().toISOString();
  const [u] = await db
    .update(undangan)
    .set({ token_hash: hashToken(token), diubah_pada: kini })
    .where(
      and(
        eq(undangan.id, id),
        eq(undangan.jenis, syarat.jenis),
        eq(undangan.dibuat_oleh, syarat.dibuat_oleh),
        syarat.usaha_id ? eq(undangan.usaha_id, syarat.usaha_id) : isNull(undangan.usaha_id),
        syarat.pengguna_id ? eq(undangan.pengguna_id, syarat.pengguna_id) : undefined,
        isNull(undangan.dipakai_pada),
        isNull(undangan.dicabut_pada),
        gt(undangan.kedaluwarsa, kini),
      ),
    )
    .returning();
  if (!u) throw new GalatData(PESAN_TAUTAN_ULANG_TIDAK_BERLAKU);
  return { token, undangan: u };
}

/**
 * Tautan buatan Pemodal (di dalam kebun): buku kiriman_klien lewat sekaliKirim, dengan hasil HANYA id undangan
 * (tanpa token). Kiriman ulang memutar token baris yang sama.
 */
async function tautanKebunSekali(kx: Konteks, kunci: string | undefined, jenisKirim: string, data: Parameters<typeof simpanUndangan>[1], sesudah: Record<string, unknown>): Promise<HasilTautan> {
  const tulis: { baru?: TautanBaru } = {};
  const r = await sekaliKirim(kx, kunci, jenisKirim, async (tkx) => {
    const db: DbAtauTx = tkx.db;
    const baru = await simpanUndangan(db, data);
    await db.insert(riwayat).values({
      usaha_id: kx.usaha_id,
      pengguna_id: kx.pengguna.id,
      tabel: "undangan",
      baris_id: baru.undangan.id,
      aksi: "buat",
      sesudah: JSON.stringify(sesudah),
    });
    tulis.baru = baru;
    return { undangan: baru.undangan.id };
  });
  if (!r.ulang && tulis.baru) return { ...tulis.baru, ulang: false };
  const putar = await putarTokenUndangan(kx.db, r.hasil.undangan, {
    jenis: data.jenis,
    dibuat_oleh: kx.pengguna.id,
    usaha_id: kx.usaha_id,
    pengguna_id: data.pengguna_id,
  });
  return { ...putar, ulang: true };
}

/**
 * Tautan buatan admin situs (tanpa kebun). kiriman_klien wajib punya usaha_id, jadi penanda kiriman disimpan di
 * riwayat buat undangan itu (usaha_id kosong, sesudah.kunci_kirim), dicari dan ditulis di satu transaksi tulis yang
 * bergiliran. Tanpa kunci (skrip baris perintah), perilaku lama: tanpa riwayat.
 */
export async function tautanAdminSekali(
  db: Db,
  admin: PenggunaMasuk | null,
  kunci: string | undefined,
  data: Parameters<typeof simpanUndangan>[1],
  sesudah: Record<string, unknown>,
): Promise<HasilTautan> {
  if (kunci === undefined) return { ...(await simpanUndangan(db, data)), ulang: false };
  if (!admin) throw new GalatData("Kunci kiriman hanya untuk admin yang masuk.");
  if (!POLA_KUNCI_KIRIM.test(kunci)) throw new GalatData("Kunci kiriman tidak sah. Muat ulang halaman.");
  return db.transaction(async (tx) => {
    const [ada] = await tx
      .select({ baris_id: riwayat.baris_id })
      .from(riwayat)
      .where(
        and(
          isNull(riwayat.usaha_id),
          eq(riwayat.pengguna_id, admin.id),
          eq(riwayat.tabel, "undangan"),
          eq(riwayat.aksi, "buat"),
          sql`json_extract(${riwayat.sesudah}, '$.kunci_kirim') = ${kunci}`,
        ),
      )
      .limit(1);
    if (ada) {
      const putar = await putarTokenUndangan(tx, ada.baris_id, { jenis: data.jenis, dibuat_oleh: admin.id, usaha_id: null, pengguna_id: data.pengguna_id });
      return { ...putar, ulang: true };
    }
    const baru = await simpanUndangan(tx, data);
    await tx.insert(riwayat).values({
      usaha_id: null,
      pengguna_id: admin.id,
      tabel: "undangan",
      baris_id: baru.undangan.id,
      aksi: "buat",
      sesudah: JSON.stringify({ ...sesudah, kunci_kirim: kunci }),
    });
    return { ...baru, ulang: false };
  });
}

/** Pemodal mengundang Pengelola atau Pemodal lain ke kebunnya. */
export async function buatUndanganAnggota(kx: Konteks, isian: { peran: Peran; nama_usulan?: string | null }, opsi: OpsiKirimTautan = {}) {
  wajibBoleh(kx, "kelola_anggota");
  const nama = isian.nama_usulan?.trim() || null;
  if (nama && nama.length > 80) throw new GalatData("Nama terlalu panjang.");
  return tautanKebunSekali(
    kx,
    opsi.kunci,
    JENIS_KIRIM_UNDANGAN_ANGGOTA,
    { jenis: "anggota_usaha", usaha_id: kx.usaha_id, peran: isian.peran, nama_usulan: nama, dibuat_oleh: kx.pengguna.id, umur: UMUR_UNDANGAN_MS },
    { jenis: "anggota_usaha", peran: isian.peran, nama_usulan: nama },
  );
}

/** Admin situs mengundang Pemodal baru, yang lalu membuat kebunnya sendiri. */
export async function buatUndanganPemodalBaru(db: Db, admin: PenggunaMasuk | null, nama_usulan?: string | null, opsi: OpsiKirimTautan = {}) {
  if (admin && !admin.admin_situs) throw new AksesDitolak("Hanya admin situs yang bisa mengundang Pemodal baru.");
  const nama = nama_usulan?.trim() || null;
  return tautanAdminSekali(
    db,
    admin,
    opsi.kunci,
    { jenis: "pemodal_baru", nama_usulan: nama, dibuat_oleh: admin?.id ?? null, umur: UMUR_UNDANGAN_MS },
    { jenis: "pemodal_baru", nama_usulan: nama },
  );
}

/**
 * Pemodal membuat tautan atur ulang sandi untuk anggota kebunnya.
 * Agar tidak bisa dipakai mengambil alih akun yang juga punya akses ke kebun lain, sasaran harus:
 * bukan admin situs, dan semua keanggotaan aktifnya berada di kebun tempat pembuat tautan juga Pemodal.
 * Di luar itu, hanya admin situs yang bisa membuat tautannya. Syarat diperiksa ulang juga pada kiriman ulang.
 */
export async function buatTautanAturUlang(kx: Konteks, pengguna_id: string, opsi: OpsiKirimTautan = {}) {
  wajibBoleh(kx, "kelola_anggota");
  if (pengguna_id === kx.pengguna.id) throw new GalatData("Untuk akun sendiri, pakai Ganti kata sandi di halaman Akun.");
  await syaratAturUlangOlehPemodal(kx.db, kx.pengguna.id, kx.usaha_id, pengguna_id);
  return tautanKebunSekali(
    kx,
    opsi.kunci,
    JENIS_KIRIM_ATUR_ULANG,
    { jenis: "atur_ulang_sandi", usaha_id: kx.usaha_id, pengguna_id, dibuat_oleh: kx.pengguna.id, umur: UMUR_ATUR_ULANG_MS },
    { jenis: "atur_ulang_sandi", untuk: pengguna_id },
  );
}

/**
 * Syarat tautan atur ulang buatan Pemodal. Diperiksa saat tautan dibuat DAN saat dipakai, karena keadaan
 * bisa berubah di antaranya (sasaran bergabung ke kebun lain, dijadikan admin, atau pembuat dikeluarkan).
 */
async function syaratAturUlangOlehPemodal(db: DbAtauTx, pembuat_id: string, usaha_id: string, sasaran_id: string) {
  const [k] = await db.select({ diarsipkan: usaha.diarsipkan }).from(usaha).where(eq(usaha.id, usaha_id));
  if (!k || k.diarsipkan) throw new AksesDitolak("Kebun ini tidak lagi aktif.");
  const kebunPembuat = await db
    .select({ usaha_id: anggota.usaha_id })
    .from(anggota)
    .innerJoin(pengguna, eq(pengguna.id, anggota.pengguna_id))
    .where(and(eq(anggota.pengguna_id, pembuat_id), eq(anggota.peran, "pemodal"), eq(anggota.aktif, true), eq(pengguna.aktif, true)));
  const pemodalDi = new Set(kebunPembuat.map((a) => a.usaha_id));
  if (!pemodalDi.has(usaha_id)) throw new AksesDitolak("Pembuat tautan bukan lagi Pemodal kebun ini.");
  const [sasaran] = await db.select().from(pengguna).where(eq(pengguna.id, sasaran_id)).limit(1);
  if (!sasaran || !sasaran.aktif) throw new GalatData("Akun tidak ditemukan.");
  if (sasaran.admin_situs) throw new AksesDitolak("Sandi admin situs hanya bisa diatur ulang oleh admin situs.");
  const keanggotaan = await db
    .select({ usaha_id: anggota.usaha_id })
    .from(anggota)
    .where(and(eq(anggota.pengguna_id, sasaran_id), eq(anggota.aktif, true)));
  if (!keanggotaan.some((a) => a.usaha_id === usaha_id)) throw new GalatData("Akun ini bukan anggota kebun ini.");
  if (!keanggotaan.every((a) => pemodalDi.has(a.usaha_id))) {
    throw new AksesDitolak("Akun ini juga anggota kebun lain. Minta admin situs membuat tautan atur ulang.");
  }
}

/** Undangan yang dibuat seseorang hanya berlaku selama pembuatnya masih berwenang. */
async function syaratPembuatUndangan(db: DbAtauTx, u: typeof undangan.$inferSelect) {
  if (!u.dibuat_oleh) return; // dibuat skrip baris perintah
  const [p] = await db.select().from(pengguna).where(eq(pengguna.id, u.dibuat_oleh)).limit(1);
  if (!p || !p.aktif) throw new GalatData("Tautan ini tidak berlaku lagi.");
  if (u.jenis === "pemodal_baru" || (u.jenis === "atur_ulang_sandi" && !u.usaha_id)) {
    if (!p.admin_situs) throw new GalatData("Tautan ini tidak berlaku lagi.");
    return;
  }
  if (u.jenis === "anggota_usaha") {
    const [a] = await db
      .select({ id: anggota.id })
      .from(anggota)
      .innerJoin(usaha, eq(usaha.id, anggota.usaha_id))
      .where(
        and(
          eq(anggota.usaha_id, u.usaha_id!),
          eq(anggota.pengguna_id, p.id),
          eq(anggota.peran, "pemodal"),
          eq(anggota.aktif, true),
          eq(usaha.diarsipkan, false),
        ),
      )
      .limit(1);
    if (!a) throw new GalatData("Tautan ini tidak berlaku lagi.");
  }
}

/** Mencabut tautan yang masih terbuka, dengan saringan tambahan. */
export async function cabutTerbuka(db: DbAtauTx, saring: ReturnType<typeof and>) {
  const kini = new Date().toISOString();
  await db
    .update(undangan)
    .set({ dicabut_pada: kini, diubah_pada: kini })
    .where(and(isNull(undangan.dipakai_pada), isNull(undangan.dicabut_pada), saring));
}

/** Admin situs (atau skrip baris perintah, admin = null) membuat tautan atur ulang sandi. */
export async function buatTautanAturUlangAdmin(db: Db, admin: PenggunaMasuk | null, pengguna_id: string, opsi: OpsiKirimTautan = {}) {
  if (admin && !admin.admin_situs) throw new AksesDitolak();
  const [sasaran] = await db.select().from(pengguna).where(eq(pengguna.id, pengguna_id)).limit(1);
  if (!sasaran) throw new GalatData("Akun tidak ditemukan.");
  return tautanAdminSekali(
    db,
    admin,
    opsi.kunci,
    { jenis: "atur_ulang_sandi", pengguna_id, dibuat_oleh: admin?.id ?? null, umur: UMUR_ATUR_ULANG_MS },
    { jenis: "atur_ulang_sandi", untuk: pengguna_id },
  );
}

/**
 * Sebab tautan tidak sah (rancangan Tahap 6 D-11). Jenis dari F0; `infoUndangan` mengisinya di slice AM. Token yang tidak
 * dikenal tidak membuka info apa pun selain kodenya.
 */
export type KodeUndanganTidakSah = "tidak_dikenal" | "dipakai" | "dicabut" | "kedaluwarsa" | "kebun_nonaktif" | "pembuat_tidak_berlaku";

export type InfoUndangan =
  | {
      sah: false;
      alasan: string;
      /** Selalu diisi (D-11). Nama kebun tidak pernah ikut untuk tautan tidak sah (kritik aman AB-17). */
      kode?: KodeUndanganTidakSah;
      /** Hanya dari `infoUndanganUntuk` dengan pengguna masuk: tautan ini dipakai oleh akun yang sedang masuk. */
      dipakai_oleh_anda?: boolean;
      /** Hanya bila `dipakai_oleh_anda`: tujuan pengalihan (`/kebun/baru` untuk pemodal_baru, `/k/<usaha_id>` untuk anggota). */
      jenis?: JenisUndangan;
      usaha_id?: string | null;
    }
  | {
      sah: true;
      id: string;
      jenis: JenisUndangan;
      peran: Peran | null;
      usaha_nama: string | null;
      nama_usulan: string | null;
      /** Untuk atur ulang: nama akun sasaran. */
      nama_akun: string | null;
    };

async function cariUndangan(db: DbAtauTx, token: string) {
  const [u] = await db.select().from(undangan).where(eq(undangan.token_hash, hashToken(token))).limit(1);
  return u ?? null;
}

export function alasanTidakSah(u: typeof undangan.$inferSelect | null): string | null {
  if (!u) return "Tautan tidak dikenal.";
  if (u.dicabut_pada) return "Tautan ini sudah dicabut.";
  if (u.dipakai_pada) return "Tautan ini sudah dipakai.";
  if (u.kedaluwarsa <= new Date().toISOString()) return "Tautan ini sudah kedaluwarsa. Minta tautan baru.";
  return null;
}

/** Kode untuk keadaan baris (tanpa kebun dan pembuat). Urutan sama dengan `alasanTidakSah`. */
function kodeTidakSah(u: typeof undangan.$inferSelect | null): KodeUndanganTidakSah | null {
  if (!u) return "tidak_dikenal";
  if (u.dicabut_pada) return "dicabut";
  if (u.dipakai_pada) return "dipakai";
  if (u.kedaluwarsa <= new Date().toISOString()) return "kedaluwarsa";
  return null;
}

export const PESAN_PEMBUAT_TIDAK_BERLAKU = "Tautan ini tidak berlaku lagi. Minta tautan baru kepada yang mengirimnya.";

export async function infoUndangan(db: Db, token: string): Promise<InfoUndangan> {
  return infoUndanganUntuk(db, token, null);
}

/**
 * Info tautan untuk halaman undangan/atur ulang (D-11). Tautan tidak sah hanya membawa `alasan` + `kode`, tanpa nama
 * kebun (AB-17). Bila tautan sudah dipakai oleh akun yang sedang masuk, `dipakai_oleh_anda` + tujuan pengalihan.
 * Pembuat yang tidak lagi berwenang (atau syarat atur ulang Pemodal yang gugur) → `pembuat_tidak_berlaku`.
 */
export async function infoUndanganUntuk(db: Db, token: string, p: PenggunaMasuk | null): Promise<InfoUndangan> {
  const u = await cariUndangan(db, token);
  const kode = kodeTidakSah(u);
  if (kode || !u) {
    const tolak: InfoUndangan = { sah: false, alasan: alasanTidakSah(u) ?? "Tautan tidak dikenal.", kode: kode ?? "tidak_dikenal" };
    if (kode === "dipakai" && u && p && u.dipakai_oleh === p.id) return { ...tolak, dipakai_oleh_anda: true, jenis: u.jenis, usaha_id: u.usaha_id };
    return tolak;
  }
  let usaha_nama: string | null = null;
  if (u.usaha_id) {
    const [k] = await db.select({ nama: usaha.nama, diarsipkan: usaha.diarsipkan }).from(usaha).where(eq(usaha.id, u.usaha_id));
    if (!k || k.diarsipkan) return { sah: false, alasan: "Kebun ini tidak lagi aktif.", kode: "kebun_nonaktif" };
    usaha_nama = k.nama;
  }
  try {
    await syaratPembuatUndangan(db, u);
    if (u.jenis === "atur_ulang_sandi" && u.usaha_id) {
      if (!u.dibuat_oleh || !u.pengguna_id) throw new GalatData(PESAN_PEMBUAT_TIDAK_BERLAKU);
      await syaratAturUlangOlehPemodal(db, u.dibuat_oleh, u.usaha_id, u.pengguna_id);
    }
  } catch (e) {
    if (!(e instanceof GalatData || e instanceof AksesDitolak)) throw e;
    return { sah: false, alasan: PESAN_PEMBUAT_TIDAK_BERLAKU, kode: "pembuat_tidak_berlaku" };
  }
  let nama_akun: string | null = null;
  if (u.pengguna_id) {
    const [p] = await db.select({ nama: pengguna.nama }).from(pengguna).where(eq(pengguna.id, u.pengguna_id));
    nama_akun = p?.nama ?? null;
  }
  return { sah: true, id: u.id, jenis: u.jenis, peran: u.peran, usaha_nama, nama_usulan: u.nama_usulan, nama_akun };
}

/** Menandai undangan terpakai secara atomik. Melempar galat bila sudah dipakai/dicabut/kedaluwarsa. */
async function pakaiUndangan(tx: DbAtauTx, u: typeof undangan.$inferSelect, pengguna_id: string) {
  const kini = new Date().toISOString();
  const hasil = await tx
    .update(undangan)
    .set({ dipakai_pada: kini, dipakai_oleh: pengguna_id, diubah_pada: kini })
    .where(
      and(eq(undangan.id, u.id), isNull(undangan.dipakai_pada), isNull(undangan.dicabut_pada), gt(undangan.kedaluwarsa, kini)),
    );
  if (hasil.rowsAffected !== 1) throw new GalatData("Tautan ini sudah dipakai atau tidak berlaku lagi.");
}

async function tambahKeanggotaan(tx: DbAtauTx, u: typeof undangan.$inferSelect, pengguna_id: string) {
  if (!u.usaha_id || !u.peran) throw new GalatData("Undangan tidak lengkap.");
  const [ada] = await tx
    .select()
    .from(anggota)
    .where(and(eq(anggota.usaha_id, u.usaha_id), eq(anggota.pengguna_id, pengguna_id)))
    .limit(1);
  if (ada?.aktif) throw new GalatData("Anda sudah menjadi anggota kebun ini.");
  let baris_id: string;
  if (ada) {
    await tx
      .update(anggota)
      .set({ aktif: true, peran: u.peran, diubah_pada: new Date().toISOString() })
      .where(eq(anggota.id, ada.id));
    baris_id = ada.id;
  } else {
    const [baru] = await tx
      .insert(anggota)
      .values({ usaha_id: u.usaha_id, pengguna_id, peran: u.peran, dibuat_oleh: u.dibuat_oleh })
      .returning({ id: anggota.id });
    baris_id = baru.id;
  }
  // Tautan atur ulang buatan Pemodal kebun lain untuk akun ini tidak lagi pantas berlaku.
  await cabutTerbuka(tx, and(eq(undangan.jenis, "atur_ulang_sandi"), eq(undangan.pengguna_id, pengguna_id), isNotNull(undangan.usaha_id)));
  await tx.insert(riwayat).values({
    usaha_id: u.usaha_id,
    pengguna_id,
    tabel: "anggota",
    baris_id,
    aksi: ada ? "pulihkan" : "buat",
    sesudah: JSON.stringify({ pengguna_id, peran: u.peran, lewat_undangan: u.id }),
  });
}

/**
 * Tautan dicari dan diperiksa SEBELUM scrypt (H-3), sehingga token berpola sah yang tidak dikenal tidak memaksa satu
 * hash penuh. Pemeriksaan diulang di dalam transaksi (tetap atomik lewat `pakaiUndangan`).
 */
async function periksaTautanAwal(db: Db, token: string, cocokJenis: (j: JenisUndangan) => string | null) {
  const u = await cariUndangan(db, token);
  const alasan = alasanTidakSah(u);
  if (alasan || !u) throw new GalatData(alasan ?? "Tautan tidak dikenal.");
  const salah = cocokJenis(u.jenis);
  if (salah) throw new GalatData(salah);
  return u;
}

/** Menerima undangan (anggota atau Pemodal baru) dengan membuat akun baru. Mengembalikan sesi. */
export async function terimaUndanganAkunBaru(db: Db, token: string, isian: { nama: string; pengenal: string; sandi: string }, opsi: OpsiKlien = {}) {
  const bersih = periksaIsianAkun(isian);
  const kunci = [kunciIp(opsi.ip ?? null)];
  tolakBilaSibuk();
  await ambilJatah(db, kunci, { pengguna_id: null, ...opsi });
  await periksaTautanAwal(db, token, (j) => (j === "atur_ulang_sandi" ? "Tautan ini untuk atur ulang sandi." : null));
  const sandi_hash = await giliranSandiTercatat(db, kunci, () => hashSandi(bersih.sandi));
  const sesiBaru = await db.transaction(async (tx) => {
    const u = await cariUndangan(tx, token);
    const alasan = alasanTidakSah(u);
    if (alasan || !u) throw new GalatData(alasan ?? "Tautan tidak dikenal.");
    if (u.jenis === "atur_ulang_sandi") throw new GalatData("Tautan ini untuk atur ulang sandi.");
    await syaratPembuatUndangan(tx, u);
    const [sudah] = await tx.select({ id: pengguna.id }).from(pengguna).where(eq(pengguna.pengenal_masuk, bersih.pengenal)).limit(1);
    if (sudah) throw new GalatData("Email atau nomor HP ini sudah terdaftar. Masuk dulu, lalu buka tautan ini lagi.");
    const [p] = await tx
      .insert(pengguna)
      .values({ nama: bersih.nama, pengenal_masuk: bersih.pengenal, sandi_hash })
      .returning();
    await pakaiUndangan(tx, u, p.id);
    if (u.jenis === "anggota_usaha") await tambahKeanggotaan(tx, u, p.id);
    await catatJejak(tx, { pengguna_id: p.id, jenis: "undangan_dipakai", ip: opsi.ip, ua: opsi.ua });
    return buatSesi(tx, p.id);
  });
  await bersihkanPercobaanBerhasil(db, kunci);
  return sesiBaru;
}

/** Pengguna yang sudah masuk menerima undangan anggota kebun. */
export async function terimaUndanganAkunAda(db: Db, token: string, p: PenggunaMasuk, opsi: OpsiKlien = {}) {
  return db.transaction(async (tx) => {
    const u = await cariUndangan(tx, token);
    const alasan = alasanTidakSah(u);
    if (alasan || !u) throw new GalatData(alasan ?? "Tautan tidak dikenal.");
    if (u.jenis !== "anggota_usaha") throw new GalatData("Tautan ini bukan undangan ke kebun.");
    await syaratPembuatUndangan(tx, u);
    await pakaiUndangan(tx, u, p.id);
    await tambahKeanggotaan(tx, u, p.id);
    await catatJejak(tx, { pengguna_id: p.id, jenis: "undangan_dipakai", ip: opsi.ip, ua: opsi.ua });
    return { usaha_id: u.usaha_id! };
  });
}

/**
 * Akun yang sudah ada menerima undangan Pemodal baru (D-11 *(pemilik)*, keputusan kritik W-9): undangan ditandai
 * terpakai oleh akun ini (sehingga `bolehBuatUsaha` benar), tanpa keanggotaan kebun apa pun. Akun nonaktif ditolak.
 *
 * Kiriman ulang (jaringan putus sesudah tersimpan) dikenali dari keadaan baris: undangan pemodal_baru yang sudah dipakai
 * oleh akun ini sendiri → `ulang: true` tanpa menulis apa pun. `kunci` hanya diperiksa bentuknya (tidak ada buku kiriman
 * tanpa kebun; keadaan baris sudah cukup sebagai penanda).
 */
export async function terimaUndanganPemodalAkunAda(db: Db, token: string, p: PenggunaMasuk, opsi: OpsiKirimTautan & OpsiKlien = {}) {
  if (opsi.kunci !== undefined && !POLA_KUNCI_KIRIM.test(opsi.kunci)) throw new GalatData("Kunci kiriman tidak sah. Muat ulang halaman.");
  return db.transaction(async (tx) => {
    const u = await cariUndangan(tx, token);
    if (u && u.jenis === "pemodal_baru" && u.dipakai_oleh === p.id && u.dipakai_pada) return { ulang: true };
    const alasan = alasanTidakSah(u);
    if (alasan || !u) throw new GalatData(alasan ?? "Tautan tidak dikenal.");
    if (u.jenis !== "pemodal_baru") throw new GalatData("Tautan ini bukan undangan Pemodal baru.");
    const [akun] = await tx.select({ aktif: pengguna.aktif }).from(pengguna).where(eq(pengguna.id, p.id)).limit(1);
    if (!akun?.aktif) throw new AksesDitolak("Akun ini tidak aktif.");
    await syaratPembuatUndangan(tx, u);
    await pakaiUndangan(tx, u, p.id);
    await catatJejak(tx, { pengguna_id: p.id, jenis: "undangan_dipakai", ip: opsi.ip, ua: opsi.ua });
    return { ulang: false };
  });
}

/**
 * Mengatur sandi baru lewat tautan atur ulang. Semua sesi lama akun itu dihapus. Mengembalikan sesi baru.
 * Ember IP + semafor; tautan dicari dan diperiksa SEBELUM scrypt (H-3).
 */
export async function aturUlangSandi(db: Db, token: string, sandiBaru: string, opsi: OpsiKlien = {}) {
  periksaSandi(sandiBaru);
  const kunci = [kunciIp(opsi.ip ?? null)];
  tolakBilaSibuk();
  await ambilJatah(db, kunci, { pengguna_id: null, ...opsi });
  await periksaTautanAwal(db, token, (j) => (j === "atur_ulang_sandi" ? null : "Tautan ini bukan untuk atur ulang sandi."));
  const sandi_hash = await giliranSandiTercatat(db, kunci, () => hashSandi(sandiBaru));
  const sesiBaru = await db.transaction(async (tx) => {
    const u = await cariUndangan(tx, token);
    const alasan = alasanTidakSah(u);
    if (alasan || !u) throw new GalatData(alasan ?? "Tautan tidak dikenal.");
    if (u.jenis !== "atur_ulang_sandi" || !u.pengguna_id) throw new GalatData("Tautan ini bukan untuk atur ulang sandi.");
    await syaratPembuatUndangan(tx, u);
    if (u.usaha_id) {
      if (!u.dibuat_oleh) throw new GalatData("Tautan ini tidak berlaku lagi.");
      try {
        await syaratAturUlangOlehPemodal(tx, u.dibuat_oleh, u.usaha_id, u.pengguna_id);
      } catch {
        throw new GalatData("Tautan ini tidak berlaku lagi. Minta tautan baru kepada Pemodal atau admin situs.");
      }
    }
    await pakaiUndangan(tx, u, u.pengguna_id);
    await tx
      .update(pengguna)
      .set({ sandi_hash, diubah_pada: new Date().toISOString() })
      .where(eq(pengguna.id, u.pengguna_id));
    await tx.delete(sesi).where(eq(sesi.pengguna_id, u.pengguna_id));
    await tx.insert(riwayat).values({
      usaha_id: u.usaha_id,
      pengguna_id: u.pengguna_id,
      tabel: "pengguna",
      baris_id: u.pengguna_id,
      aksi: "ubah",
      sesudah: JSON.stringify({ sandi: "diatur ulang", lewat_undangan: u.id }),
    });
    await catatJejak(tx, { pengguna_id: u.pengguna_id, jenis: "atur_ulang", ip: opsi.ip, ua: opsi.ua });
    return buatSesi(tx, u.pengguna_id);
  });
  await bersihkanPercobaanBerhasil(db, kunci);
  return sesiBaru;
}

/**
 * Mengganti sandi sendiri. Sesi lain akun ini dihapus. Ember `ganti:<pengguna_id>` (5 kali / 15 menit): pemegang sesi
 * curian tidak bisa menebak sandi lama tanpa batas (W1 butir terakhir).
 */
export async function gantiSandi(db: Db, p: PenggunaMasuk, sandiLama: string, sandiBaru: string, opsi: OpsiKlien = {}) {
  periksaSandi(sandiBaru);
  if (sandiLama.length > PANJANG_SANDI_MAKS) throw new GalatData("Kata sandi lama salah.");
  const kunci = [kunciGanti(p.id)];
  tolakBilaSibuk();
  await ambilJatah(db, kunci, { pengguna_id: p.id, ...opsi });
  const [baris] = await db.select().from(pengguna).where(eq(pengguna.id, p.id)).limit(1);
  const cocok = baris ? await giliranSandiTercatat(db, kunci, () => cocokSandi(sandiLama, baris.sandi_hash)) : false;
  if (!cocok) throw new GalatData("Kata sandi lama salah.");
  const sandi_hash = await giliranSandiTercatat(db, kunci, () => hashSandi(sandiBaru));
  const sesiBaru = await db.transaction(async (tx) => {
    await tx.update(pengguna).set({ sandi_hash, diubah_pada: new Date().toISOString() }).where(eq(pengguna.id, p.id));
    await tx.delete(sesi).where(eq(sesi.pengguna_id, p.id));
    await catatJejak(tx, { pengguna_id: p.id, jenis: "ganti_sandi", ip: opsi.ip, ua: opsi.ua });
    return buatSesi(tx, p.id);
  });
  await bersihkanPercobaanBerhasil(db, kunci);
  return sesiBaru;
}

// ---------------------------------------------------------------------------
// Anggota
// ---------------------------------------------------------------------------

export async function daftarAnggota(kx: Konteks) {
  return kx.db
    .select({
      id: anggota.id,
      pengguna_id: pengguna.id,
      nama: pengguna.nama,
      pengenal_masuk: pengguna.pengenal_masuk,
      peran: anggota.peran,
      aktif: anggota.aktif,
      bergabung: anggota.dibuat_pada,
    })
    .from(anggota)
    .innerJoin(pengguna, eq(pengguna.id, anggota.pengguna_id))
    .where(and(eq(anggota.usaha_id, kx.usaha_id), eq(anggota.aktif, true)))
    .orderBy(anggota.peran, pengguna.nama);
}

/** Nama semua orang yang pernah menjadi anggota usaha ini (aktif atau sudah keluar), untuk tampilan riwayat. */
export async function namaAnggotaPernah(kx: Konteks): Promise<Map<string, string>> {
  const baris = await kx.db
    .select({ id: pengguna.id, nama: pengguna.nama })
    .from(anggota)
    .innerJoin(pengguna, eq(pengguna.id, anggota.pengguna_id))
    .where(eq(anggota.usaha_id, kx.usaha_id));
  return new Map(baris.map((b) => [b.id, b.nama]));
}

export async function daftarUndanganTerbuka(kx: Konteks) {
  wajibBoleh(kx, "kelola_anggota");
  return kx.db
    .select({
      id: undangan.id,
      jenis: undangan.jenis,
      peran: undangan.peran,
      nama_usulan: undangan.nama_usulan,
      kedaluwarsa: undangan.kedaluwarsa,
      dibuat_pada: undangan.dibuat_pada,
    })
    .from(undangan)
    .where(
      and(
        eq(undangan.usaha_id, kx.usaha_id),
        eq(undangan.jenis, "anggota_usaha"),
        isNull(undangan.dipakai_pada),
        isNull(undangan.dicabut_pada),
        gt(undangan.kedaluwarsa, new Date().toISOString()),
      ),
    )
    .orderBy(sql`${undangan.dibuat_pada} desc`);
}

export async function cabutUndangan(kx: Konteks, undangan_id: string) {
  wajibBoleh(kx, "kelola_anggota");
  await kx.db.transaction(async (tx) => {
    const kini = new Date().toISOString();
    const hasil = await tx
      .update(undangan)
      .set({ dicabut_pada: kini, diubah_pada: kini })
      .where(
        and(
          eq(undangan.id, undangan_id),
          eq(undangan.usaha_id, kx.usaha_id),
          isNull(undangan.dipakai_pada),
          isNull(undangan.dicabut_pada),
        ),
      );
    if (hasil.rowsAffected !== 1) throw new GalatData("Undangan tidak ditemukan.");
    await tx.insert(riwayat).values({
      usaha_id: kx.usaha_id,
      pengguna_id: kx.pengguna.id,
      tabel: "undangan",
      baris_id: undangan_id,
      aksi: "hapus",
      sesudah: JSON.stringify({ dicabut_pada: kini }),
    });
  });
}

/** Mengeluarkan anggota. Pemodal terakhir tidak bisa dikeluarkan. */
export async function keluarkanAnggota(kx: Konteks, anggota_id: string) {
  wajibBoleh(kx, "kelola_anggota");
  await kx.db.transaction(async (tx) => {
    const [a] = await tx
      .select()
      .from(anggota)
      .where(and(eq(anggota.id, anggota_id), eq(anggota.usaha_id, kx.usaha_id), eq(anggota.aktif, true)))
      .limit(1);
    if (!a) throw new GalatData("Anggota tidak ditemukan.");
    if (a.peran === "pemodal") {
      const lain = await tx
        .select({ id: anggota.id })
        .from(anggota)
        .where(
          and(eq(anggota.usaha_id, kx.usaha_id), eq(anggota.peran, "pemodal"), eq(anggota.aktif, true), ne(anggota.id, a.id)),
        )
        .limit(1);
      if (!lain.length) throw new GalatData("Kebun harus punya sedikitnya satu Pemodal.");
    }
    await tx.update(anggota).set({ aktif: false, diubah_pada: new Date().toISOString() }).where(eq(anggota.id, a.id));
    await cabutTerbuka(
      tx,
      and(eq(undangan.usaha_id, kx.usaha_id), or(eq(undangan.dibuat_oleh, a.pengguna_id), eq(undangan.pengguna_id, a.pengguna_id))),
    );
    await tx.insert(riwayat).values({
      usaha_id: kx.usaha_id,
      pengguna_id: kx.pengguna.id,
      tabel: "anggota",
      baris_id: a.id,
      aksi: "hapus",
      sebelum: JSON.stringify(a),
    });
  });
}

// ---------------------------------------------------------------------------
// Kebun milik pengguna
// ---------------------------------------------------------------------------

export async function usahaSaya(db: Db, p: PenggunaMasuk) {
  return db
    .select({ id: usaha.id, nama: usaha.nama, lokasi: usaha.lokasi, modul: usaha.modul, peran: anggota.peran })
    .from(anggota)
    .innerJoin(usaha, eq(usaha.id, anggota.usaha_id))
    .where(and(eq(anggota.pengguna_id, p.id), eq(anggota.aktif, true), eq(usaha.diarsipkan, false)))
    .orderBy(usaha.nama);
}

/**
 * Siapa yang boleh membuat kebun: admin situs, pengguna yang mendaftar lewat undangan Pemodal baru,
 * atau yang sudah menjadi Pemodal di kebun lain. Pengelola saja tidak.
 */
export async function bolehBuatUsaha(db: DbAtauTx, p: PenggunaMasuk): Promise<boolean> {
  if (p.admin_situs) return true;
  const [lewatUndangan] = await db
    .select({ id: undangan.id })
    .from(undangan)
    .where(and(eq(undangan.dipakai_oleh, p.id), eq(undangan.jenis, "pemodal_baru")))
    .limit(1);
  if (lewatUndangan) return true;
  const [pemodal] = await db
    .select({ id: anggota.id })
    .from(anggota)
    .where(and(eq(anggota.pengguna_id, p.id), eq(anggota.peran, "pemodal"), eq(anggota.aktif, true)))
    .limit(1);
  return !!pemodal;
}

/** Untuk skrip admin: membuat akun admin situs tanpa sandi (diatur lewat tautan atur ulang). */
export async function buatAdminSitus(db: Db, isian: { nama: string; pengenal: string }) {
  const pengenal = bakukanPengenal(isian.pengenal);
  if (!pengenal) throw new GalatData("Pengenal masuk tidak sah.");
  const [ada] = await db.select().from(pengguna).where(eq(pengguna.pengenal_masuk, pengenal)).limit(1);
  if (ada) {
    // "Admin lupa sandi → buat-admin lagi" juga harus berlaku untuk admin yang pernah dinonaktifkan (kritik aman AB-18).
    await db.update(pengguna).set({ admin_situs: true, aktif: true, diubah_pada: new Date().toISOString() }).where(eq(pengguna.id, ada.id));
    return ada.id;
  }
  const [p] = await db
    .insert(pengguna)
    .values({ nama: isian.nama.trim(), pengenal_masuk: pengenal, sandi_hash: SANDI_TERKUNCI, admin_situs: true })
    .returning();
  return p.id;
}

export async function cariPenggunaLewatPengenal(db: Db, pengenalMasukan: string) {
  const pengenal = bakukanPengenal(pengenalMasukan);
  if (!pengenal) return null;
  const [p] = await db.select().from(pengguna).where(eq(pengguna.pengenal_masuk, pengenal)).limit(1);
  return p ? penggunaMasukDari(p) : null;
}

