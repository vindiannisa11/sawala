/**
 * Admin situs (rancangan Tahap 6 D-8, D-12, §3.1; catatan-akun §3.1; kritik aman AB-17; kritik ux S-2, S-9).
 *
 * - Setiap fungsi diawali `wajibAdminSitus(admin)` SEBELUM membaca atau menulis apa pun; admin null = skrip baris
 *   perintah. Fungsi tulis membaca ulang baris admin (aktif, admin_situs) di dalam transaksinya.
 * - Tidak memakai `kx` dan tidak membaca tabel data kebun selain `usaha` dan `anggota` (hitungan, nama kebun, nama
 *   Pemodal; D-8 *(pemilik)*). Tidak ada angka uang.
 * - Kiriman sekali (kunci_kirim): `kiriman_klien` wajib ber-usaha_id, jadi penanda kiriman disimpan di baris riwayat
 *   (usaha_id null, `sesudah.kunci_kirim` + `sesudah.jenis_kirim`), dicari dan ditulis di satu transaksi tulis yang
 *   bergiliran (pola `tautanAdminSekali`). Baris riwayat itu sekaligus jejak perubahan. Aksi riwayat yang dipakai
 *   ("ubah"/"hapus") tidak pernah cocok dengan pencarian `tautanAdminSekali` (aksi "buat").
 * - Jejak akun (`dinonaktifkan`, `keluar_semua`) lewat `catatJejak` di transaksi yang sama (IP admin tidak relevan
 *   untuk jejak akun sasaran). Token tautan tidak pernah dikembalikan oleh fungsi daftar.
 */
import { and, asc, count, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbAtauTx } from "./db";
import type { PenggunaMasuk } from "./konteks";
import { anggota, jejak_akun, pengguna, riwayat, sesi, undangan, usaha, type JenisJejak } from "../skema/akun";
import { AksesDitolak, GalatData } from "./galat";
import { POLA_KUNCI_KIRIM } from "./kirim";
import { UMUR_UNDANGAN_MS, cabutTerbuka } from "./akun";
import { hashToken, tampilkanPengenal, tokenBaru } from "./sandi";
import { catatJejak } from "./jejak";
import { nantiIso } from "../waktu";

/** Sama bentuknya dengan `Peringatan` perintah catat (lapisan akses tidak mengimpor `catat`). */
type Peringatan = { kode: string; pesan: string };

export type OpsiKirimSitus = { kunci?: string };

export type RingkasanSitus = {
  akun_aktif: number;
  akun_admin: number;
  kebun_aktif: number;
  kebun_diarsipkan: number;
  undangan_pemodal_terbuka: number;
  sesi_hidup: number;
  /** Per kebun (D-8 *(pemilik)*): nama, Pemodal aktif, jumlah anggota per peran, tanggal dibuat. Tanpa angka uang. */
  kebun: { usaha_id: string; nama: string; pemodal: string[]; jumlah_pemodal: number; jumlah_pengelola: number; dibuat_pada: string; diarsipkan: boolean }[];
};

export type UndanganPemodalTerbuka = {
  id: string;
  nama_usulan: string | null;
  dibuat_pada: string;
  kedaluwarsa: string;
  /** Nama pembuat, atau "skrip" untuk undangan buatan baris perintah (dibuat_oleh kosong). */
  pembuat: string;
};

export type AkunSitus = {
  id: string;
  nama: string;
  /** `tampilkanPengenal`. */
  pengenal: string;
  admin_situs: boolean;
  aktif: boolean;
  dibuat_pada: string;
  n_pemodal: number;
  n_pengelola: number;
};

export type JejakSitus = {
  id: string;
  pengguna_id: string | null;
  /** Nama akun, atau null untuk pengenal yang tidak dikenal. */
  nama: string | null;
  jenis: JenisJejak;
  ip_ringkas: string | null;
  waktu_ms: number;
};

/** Batas baris jejak per akun di /admin/akun (keputusan kritik §2 S-9). */
export const BATAS_JEJAK_SITUS = 20;

const PESAN_UNDANGAN_TIDAK_TERBUKA = "Undangan ini sudah dipakai, dicabut, atau tidak ada.";

const JENIS_KIRIM = {
  cabut: "cabut_undangan_pemodal",
  ganti: "ganti_tautan_pemodal",
  aktif: "ubah_aktif_akun",
  keluar: "keluarkan_semua_admin",
} as const;

const zId = z.string().trim().min(1, "Data tidak ditemukan.").max(64, "Data tidak ditemukan.");
const IsianId = z.object({ id: zId }).strict();
const IsianPengguna = z.object({ pengguna_id: zId }).strict();
const IsianAktif = z.object({ pengguna_id: zId, aktif: z.boolean() }).strict();

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new GalatData(r.error.issues[0]?.message ?? "Isian tidak sah.");
  return r.data;
}

/** Melempar AksesDitolak kecuali `admin` admin situs; null (skrip) lolos. Tanpa basis data (dipanggil paling awal). */
export function wajibAdminSitus(admin: PenggunaMasuk | null): void {
  if (admin === null) return;
  if (!admin?.admin_situs) throw new AksesDitolak("Hanya admin situs.");
}

/** Admin masih ada, aktif, dan admin situs (akun bisa dinonaktifkan atau dicabut adminnya di antara dua permintaan). */
async function wajibAdminAktif(db: DbAtauTx, admin: PenggunaMasuk | null): Promise<void> {
  if (admin === null) return;
  const [b] = await db.select({ aktif: pengguna.aktif, admin_situs: pengguna.admin_situs }).from(pengguna).where(eq(pengguna.id, admin.id)).limit(1);
  if (!b || !b.aktif || !b.admin_situs) throw new AksesDitolak("Hanya admin situs.");
}

/**
 * Kiriman sekali untuk tulisan admin. `kerja` menulis perubahan dan mengembalikan isi baris riwayat; penanda kiriman
 * ikut di `sesudah`. Kunci yang sama → `kerja` tidak dijalankan, `ulang(tx, sesudah)` dipanggil dengan isi riwayat yang
 * tersimpan. Tanpa kunci (skrip): tetap menulis riwayat, tanpa penanda.
 */
async function sekaliAdmin<H>(
  db: Db,
  admin: PenggunaMasuk | null,
  kunci: string | undefined,
  jenis: string,
  kerja: (tx: DbAtauTx) => Promise<{ riwayat: { tabel: string; baris_id: string; aksi: "ubah" | "hapus"; sebelum?: unknown; sesudah: Record<string, unknown> }; hasil: H }>,
  ulang: (tx: DbAtauTx, sesudah: Record<string, unknown>, baris_id: string) => Promise<H>,
): Promise<{ hasil: H; ulang: boolean }> {
  if (kunci !== undefined) {
    if (!admin) throw new GalatData("Kunci kiriman hanya untuk admin yang masuk.");
    if (!POLA_KUNCI_KIRIM.test(kunci)) throw new GalatData("Kunci kiriman tidak sah. Muat ulang halaman.");
  }
  return db.transaction(async (tx) => {
    await wajibAdminAktif(tx, admin);
    if (kunci !== undefined && admin) {
      const [ada] = await tx
        .select({ baris_id: riwayat.baris_id, sesudah: riwayat.sesudah })
        .from(riwayat)
        .where(
          and(
            isNull(riwayat.usaha_id),
            eq(riwayat.pengguna_id, admin.id),
            sql`json_extract(${riwayat.sesudah}, '$.kunci_kirim') = ${kunci}`,
            sql`json_extract(${riwayat.sesudah}, '$.jenis_kirim') = ${jenis}`,
          ),
        )
        .limit(1);
      if (ada) return { hasil: await ulang(tx, JSON.parse(ada.sesudah ?? "{}") as Record<string, unknown>, ada.baris_id), ulang: true };
    }
    const r = await kerja(tx);
    const penanda = kunci !== undefined ? { jenis_kirim: jenis, kunci_kirim: kunci } : { jenis_kirim: jenis };
    await tx.insert(riwayat).values({
      usaha_id: null,
      pengguna_id: admin?.id ?? null,
      tabel: r.riwayat.tabel,
      baris_id: r.riwayat.baris_id,
      aksi: r.riwayat.aksi,
      sebelum: r.riwayat.sebelum === undefined ? null : JSON.stringify(r.riwayat.sebelum),
      sesudah: JSON.stringify({ ...r.riwayat.sesudah, ...penanda }),
    });
    return { hasil: r.hasil, ulang: false };
  });
}

/** Syarat undangan Pemodal yang masih bisa dicabut atau diganti tautannya. Pembuat siapa pun, termasuk skrip. */
function undanganPemodalTerbuka(id: string) {
  return and(eq(undangan.id, id), eq(undangan.jenis, "pemodal_baru"), isNull(undangan.usaha_id), isNull(undangan.dipakai_pada), isNull(undangan.dicabut_pada));
}

/** Jejak akun sasaran di transaksi yang sama; IP admin tidak dicatat (bukan aktivitas pemilik akun). */
async function catatJejakAdmin(tx: DbAtauTx, pengguna_id: string, jenis: JenisJejak) {
  await catatJejak(tx, { pengguna_id, jenis });
}

// ---------------------------------------------------------------------------
// Bacaan
// ---------------------------------------------------------------------------

export async function ringkasanSitus(db: Db, admin: PenggunaMasuk | null): Promise<RingkasanSitus> {
  wajibAdminSitus(admin);
  await wajibAdminAktif(db, admin);
  const kini = new Date().toISOString();
  const satu = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [akun_aktif, akun_admin, undangan_pemodal_terbuka, sesi_hidup, kebunBaris, anggotaBaris] = await Promise.all([
    satu(db.select({ n: count() }).from(pengguna).where(eq(pengguna.aktif, true))),
    satu(db.select({ n: count() }).from(pengguna).where(and(eq(pengguna.aktif, true), eq(pengguna.admin_situs, true)))),
    satu(
      db
        .select({ n: count() })
        .from(undangan)
        .where(and(eq(undangan.jenis, "pemodal_baru"), isNull(undangan.dipakai_pada), isNull(undangan.dicabut_pada), gt(undangan.kedaluwarsa, kini))),
    ),
    satu(db.select({ n: count() }).from(sesi).innerJoin(pengguna, eq(pengguna.id, sesi.pengguna_id)).where(and(gt(sesi.kedaluwarsa, kini), eq(pengguna.aktif, true)))),
    db.select({ id: usaha.id, nama: usaha.nama, dibuat_pada: usaha.dibuat_pada, diarsipkan: usaha.diarsipkan }).from(usaha).orderBy(asc(usaha.nama)),
    db
      .select({ usaha_id: anggota.usaha_id, peran: anggota.peran, nama: pengguna.nama })
      .from(anggota)
      .innerJoin(pengguna, eq(pengguna.id, anggota.pengguna_id))
      .where(and(eq(anggota.aktif, true), eq(pengguna.aktif, true)))
      .orderBy(asc(pengguna.nama)),
  ]);
  const kebun = kebunBaris.map((k) => {
    const a = anggotaBaris.filter((x) => x.usaha_id === k.id);
    const pemodal = a.filter((x) => x.peran === "pemodal").map((x) => x.nama);
    return {
      usaha_id: k.id,
      nama: k.nama,
      pemodal,
      jumlah_pemodal: pemodal.length,
      jumlah_pengelola: a.filter((x) => x.peran === "pengelola").length,
      dibuat_pada: k.dibuat_pada,
      diarsipkan: k.diarsipkan,
    };
  });
  return {
    akun_aktif,
    akun_admin,
    kebun_aktif: kebun.filter((k) => !k.diarsipkan).length,
    kebun_diarsipkan: kebun.filter((k) => k.diarsipkan).length,
    undangan_pemodal_terbuka,
    sesi_hidup,
    kebun,
  };
}

export async function daftarUndanganPemodalTerbuka(db: Db, admin: PenggunaMasuk | null): Promise<UndanganPemodalTerbuka[]> {
  wajibAdminSitus(admin);
  await wajibAdminAktif(db, admin);
  const baris = await db
    .select({ id: undangan.id, nama_usulan: undangan.nama_usulan, dibuat_pada: undangan.dibuat_pada, kedaluwarsa: undangan.kedaluwarsa, pembuat: pengguna.nama })
    .from(undangan)
    .leftJoin(pengguna, eq(pengguna.id, undangan.dibuat_oleh))
    .where(
      and(
        eq(undangan.jenis, "pemodal_baru"),
        isNull(undangan.usaha_id),
        isNull(undangan.dipakai_pada),
        isNull(undangan.dicabut_pada),
        gt(undangan.kedaluwarsa, new Date().toISOString()),
      ),
    )
    .orderBy(asc(undangan.kedaluwarsa));
  return baris.map((b) => ({ id: b.id, nama_usulan: b.nama_usulan, dibuat_pada: b.dibuat_pada, kedaluwarsa: b.kedaluwarsa, pembuat: b.pembuat ?? "skrip" }));
}

export async function daftarAkunSitus(db: Db, admin: PenggunaMasuk | null): Promise<AkunSitus[]> {
  wajibAdminSitus(admin);
  await wajibAdminAktif(db, admin);
  const [akun, keanggotaan] = await Promise.all([
    db.select().from(pengguna).orderBy(desc(pengguna.aktif), asc(pengguna.nama)),
    db
      .select({ pengguna_id: anggota.pengguna_id, peran: anggota.peran })
      .from(anggota)
      .innerJoin(usaha, eq(usaha.id, anggota.usaha_id))
      .where(and(eq(anggota.aktif, true), eq(usaha.diarsipkan, false))),
  ]);
  return akun.map((p) => {
    const a = keanggotaan.filter((x) => x.pengguna_id === p.id);
    return {
      id: p.id,
      nama: p.nama,
      pengenal: tampilkanPengenal(p.pengenal_masuk),
      admin_situs: p.admin_situs,
      aktif: p.aktif,
      dibuat_pada: p.dibuat_pada,
      n_pemodal: a.filter((x) => x.peran === "pemodal").length,
      n_pengelola: a.filter((x) => x.peran === "pengelola").length,
    };
  });
}

/** Jejak akun untuk admin (keputusan kritik §2 S-9: per akun terpilih, paling banyak 20; tanpa akun = se-situs). */
export async function bacaJejakSitus(db: Db, admin: PenggunaMasuk | null, opsi: { pengguna_id?: string; batas?: number } = {}): Promise<JejakSitus[]> {
  wajibAdminSitus(admin);
  await wajibAdminAktif(db, admin);
  const batas = Math.max(1, Math.min(BATAS_JEJAK_SITUS, Math.trunc(opsi.batas ?? BATAS_JEJAK_SITUS)));
  const baris = await db
    .select({ id: jejak_akun.id, pengguna_id: jejak_akun.pengguna_id, nama: pengguna.nama, jenis: jejak_akun.jenis, ip_ringkas: jejak_akun.ip_ringkas, waktu_ms: jejak_akun.waktu_ms })
    .from(jejak_akun)
    .leftJoin(pengguna, eq(pengguna.id, jejak_akun.pengguna_id))
    .where(opsi.pengguna_id ? eq(jejak_akun.pengguna_id, opsi.pengguna_id) : undefined)
    .orderBy(desc(jejak_akun.waktu_ms))
    .limit(batas);
  return baris.map((b) => ({ ...b, nama: b.nama ?? null, jenis: b.jenis as JenisJejak }));
}

// ---------------------------------------------------------------------------
// Tulisan
// ---------------------------------------------------------------------------

export async function cabutUndanganPemodal(db: Db, admin: PenggunaMasuk | null, isian: { id: string }, opsi: OpsiKirimSitus = {}): Promise<{ ulang: boolean }> {
  wajibAdminSitus(admin);
  const { id } = urai(IsianId, isian);
  const r = await sekaliAdmin(
    db,
    admin,
    opsi.kunci,
    JENIS_KIRIM.cabut,
    async (tx) => {
      const kini = new Date().toISOString();
      const hasil = await tx.update(undangan).set({ dicabut_pada: kini, diubah_pada: kini }).where(undanganPemodalTerbuka(id));
      if (hasil.rowsAffected !== 1) throw new GalatData(PESAN_UNDANGAN_TIDAK_TERBUKA);
      return { riwayat: { tabel: "undangan", baris_id: id, aksi: "hapus", sesudah: { dicabut_pada: kini } }, hasil: null };
    },
    async () => null,
  );
  return { ulang: r.ulang };
}

/** Token baru sekali tampil; kedaluwarsa diperpanjang 7 hari; kunci yang sama → baris yang sama (`ulang`). */
export async function gantiTautanPemodal(
  db: Db,
  admin: PenggunaMasuk | null,
  isian: { id: string },
  opsi: OpsiKirimSitus = {},
): Promise<{ token: string; kedaluwarsa: string; ulang: boolean }> {
  wajibAdminSitus(admin);
  const { id } = urai(IsianId, isian);
  // Kiriman ulang: token pertama tidak bisa dikembalikan (hanya hash yang disimpan), jadi token baris yang SAMA diputar
  // lagi; masa berlakunya tidak diperpanjang dua kali.
  const putar = async (tx: DbAtauTx, perpanjang: boolean) => {
    const token = tokenBaru();
    const kini = new Date().toISOString();
    const isi: Partial<typeof undangan.$inferInsert> = { token_hash: hashToken(token), diubah_pada: kini };
    if (perpanjang) {
      isi.kedaluwarsa = nantiIso(UMUR_UNDANGAN_MS);
      // Tautan baru diterbitkan admin ini: syarat pembuat saat dipakai mengikuti admin yang masih berwenang.
      if (admin) isi.dibuat_oleh = admin.id;
    }
    const [u] = await tx.update(undangan).set(isi).where(perpanjang ? undanganPemodalTerbuka(id) : and(undanganPemodalTerbuka(id), gt(undangan.kedaluwarsa, kini))).returning();
    if (!u) throw new GalatData(PESAN_UNDANGAN_TIDAK_TERBUKA);
    return { token, kedaluwarsa: u.kedaluwarsa };
  };
  const r = await sekaliAdmin(
    db,
    admin,
    opsi.kunci,
    JENIS_KIRIM.ganti,
    async (tx) => {
      const hasil = await putar(tx, true);
      return { riwayat: { tabel: "undangan", baris_id: id, aksi: "ubah", sesudah: { tautan_diganti: true, kedaluwarsa: hasil.kedaluwarsa } }, hasil };
    },
    async (tx) => putar(tx, false),
  );
  return { ...r.hasil, ulang: r.ulang };
}

/** Menolak akun sendiri dan admin aktif terakhir; peringatan W-PEMODAL-TERAKHIR per kebun. */
export async function ubahAktifAkun(
  db: Db,
  admin: PenggunaMasuk | null,
  isian: { pengguna_id: string; aktif: boolean },
  opsi: OpsiKirimSitus = {},
): Promise<{ ulang: boolean; peringatan: Peringatan[] }> {
  wajibAdminSitus(admin);
  const { pengguna_id, aktif } = urai(IsianAktif, isian);
  if (admin && pengguna_id === admin.id && !aktif) throw new GalatData("Tidak bisa menonaktifkan akun sendiri.");
  const r = await sekaliAdmin(
    db,
    admin,
    opsi.kunci,
    JENIS_KIRIM.aktif,
    async (tx) => {
      const [p] = await tx.select().from(pengguna).where(eq(pengguna.id, pengguna_id)).limit(1);
      if (!p) throw new GalatData("Akun tidak ditemukan.");
      const peringatan: Peringatan[] = [];
      if (!aktif) {
        if (p.admin_situs && p.aktif) {
          const [lain] = await tx
            .select({ n: count() })
            .from(pengguna)
            .where(and(eq(pengguna.admin_situs, true), eq(pengguna.aktif, true), ne(pengguna.id, p.id)));
          if (!lain || lain.n === 0) throw new GalatData("Admin situs aktif terakhir tidak bisa dinonaktifkan.");
        }
        peringatan.push(...(await pemodalTerakhir(tx, p.id)));
      }
      const kini = new Date().toISOString();
      if (p.aktif !== aktif) await tx.update(pengguna).set({ aktif, diubah_pada: kini }).where(eq(pengguna.id, p.id));
      if (!aktif) {
        await tx.delete(sesi).where(eq(sesi.pengguna_id, p.id));
        // Tautan yang dibuat akun ini atau yang menyasar akun ini tidak pantas berlaku lagi (D-12).
        await cabutTerbuka(tx, or(eq(undangan.dibuat_oleh, p.id), eq(undangan.pengguna_id, p.id)));
        if (p.aktif) await catatJejakAdmin(tx, p.id, "dinonaktifkan");
      }
      return { riwayat: { tabel: "pengguna", baris_id: p.id, aksi: "ubah", sebelum: { aktif: p.aktif }, sesudah: { aktif } }, hasil: peringatan };
    },
    async () => [],
  );
  return { ulang: r.ulang, peringatan: r.hasil };
}

/** Kebun aktif yang tidak lagi punya Pemodal aktif lain bila akun ini dinonaktifkan. Kebun tetap ada (dapat dibalik). */
async function pemodalTerakhir(tx: DbAtauTx, pengguna_id: string): Promise<Peringatan[]> {
  const kebun = await tx
    .select({ usaha_id: usaha.id, nama: usaha.nama })
    .from(anggota)
    .innerJoin(usaha, eq(usaha.id, anggota.usaha_id))
    .where(and(eq(anggota.pengguna_id, pengguna_id), eq(anggota.peran, "pemodal"), eq(anggota.aktif, true), eq(usaha.diarsipkan, false)));
  const hasil: Peringatan[] = [];
  for (const k of kebun) {
    const [lain] = await tx
      .select({ n: count() })
      .from(anggota)
      .innerJoin(pengguna, eq(pengguna.id, anggota.pengguna_id))
      .where(and(eq(anggota.usaha_id, k.usaha_id), eq(anggota.peran, "pemodal"), eq(anggota.aktif, true), eq(pengguna.aktif, true), ne(anggota.pengguna_id, pengguna_id)));
    if (!lain || lain.n === 0) {
      hasil.push({ kode: "W-PEMODAL-TERAKHIR", pesan: `${k.nama} tidak punya Pemodal aktif lain. Kebun tetap ada; aktifkan lagi akun ini bila perlu.` });
    }
  }
  return hasil;
}

export async function keluarkanSemuaAdmin(db: Db, admin: PenggunaMasuk | null, isian: { pengguna_id: string }, opsi: OpsiKirimSitus = {}): Promise<{ ulang: boolean; sesi_dihapus: number }> {
  wajibAdminSitus(admin);
  const { pengguna_id } = urai(IsianPengguna, isian);
  if (admin && pengguna_id === admin.id) throw new GalatData("Untuk akun sendiri, pakai Keluar dari semua perangkat di halaman Akun.");
  const r = await sekaliAdmin(
    db,
    admin,
    opsi.kunci,
    JENIS_KIRIM.keluar,
    async (tx) => {
      const [p] = await tx.select({ id: pengguna.id }).from(pengguna).where(eq(pengguna.id, pengguna_id)).limit(1);
      if (!p) throw new GalatData("Akun tidak ditemukan.");
      const hapus = await tx.delete(sesi).where(eq(sesi.pengguna_id, p.id));
      await catatJejakAdmin(tx, p.id, "keluar_semua");
      return { riwayat: { tabel: "pengguna", baris_id: p.id, aksi: "ubah", sesudah: { keluar_semua: true, sesi_dihapus: hapus.rowsAffected } }, hasil: hapus.rowsAffected };
    },
    async (_tx, sesudah) => Number(sesudah.sesi_dihapus ?? 0),
  );
  return { ulang: r.ulang, sesi_dihapus: r.hasil };
}
