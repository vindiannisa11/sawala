/**
 * Pemulihan dari cadangan (rancangan Tahap 6 D-4, §3.3; catatan-ops §2; kritik aman A-3, A-4, A-5, A-9, AB-11, AB-12).
 * Klien mentah, tanpa `server-only` (dipakai `scripts/pulihkan.ts`).
 *
 * Mode dipilih dengan flag eksplisit (A-4), bukan dari perbandingan jalur:
 * - **latihan** (bawaan): `ke` wajib, berkas tujuan (dan -wal/-shm) tidak boleh sudah ada, dan jalurnya (realpath,
 *   huruf kecil di Windows) tidak boleh sama dengan basis data hidup.
 * - **ganti** (`ganti: true`): butuh `ya`; ditolak bila `/sehat` menjawab di PORT atau SAWALA_URL, bila `fuser` menemukan
 *   pemegang, atau bila `fuser` tidak ada tanpa `layananSudahMati` (A-5). Langkah tukar pertama = rename DB hidup ke
 *   `sebelum-pulih-*`; EBUSY/EPERM → batal tanpa ada yang terpindah. -wal/-shm ikut dipindah (R1).
 *
 * Urutan (A-3): verifikasi manifest, sha256, dan jurnal → ekstrak ke `<tujuan>.pulih-*` → integrity/foreign key →
 * MIGRASI salinan itu dengan jurnal kode → langkah akun PADA SALINAN: pengetatan dari DB hidup diterapkan ulang (A-9),
 * `sesi` dan `percobaan_masuk` dikosongkan, undangan terbuka dikedaluwarsakan (baris tetap), riwayat `sistem` (satu
 * baris tanpa usaha + satu per usaha, AB-12) → integrity lagi → foto yang belum ada disalin (AB-11) → baru tukar.
 * Gagal di langkah mana pun: salinan sementara dihapus, tujuan tidak tersentuh.
 */
import fs from "node:fs";
import path from "node:path";
import v8 from "node:v8";
import vm from "node:vm";
import zlib from "node:zlib";
import { randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { bacaJurnalMigrasi, berkasDariUrl, folderMigrasi, statusMigrasi, URL_BAWAAN, type EntriJurnal } from "./db";
import { akarPenyimpananLokal, kunciPenyimpananSah } from "./penyimpanan";
import { bacaManifestCadangan, denganBerkasTerlampir, periksaIntegritasDb, sha256BerkasCadangan, urlBerkasDb, type ManifestCadangan } from "./cadangan";
import { stempelWib } from "../waktu";

export type PemegangBerkas = "dipegang" | "bebas" | "tanpa_alat";

export type OpsiPulihkan = {
  /** Folder snapshot (berisi manifest.json). */
  dari: string;
  /** Tujuan basis data (latihan, wajib); di mode ganti kosong = DB hidup dari SAWALA_DB_URL. */
  ke?: string;
  /** Folder foto tujuan. Bawaan: latihan `<folder ke>/<nama ke>-berkas` (folder foto hidup ditolak), ganti SAWALA_BERKAS_DIR. */
  berkasKe?: string;
  ganti?: boolean;
  ya?: boolean;
  pertahankanSesi?: boolean;
  periksaFoto?: boolean;
  layananSudahMati?: boolean;
  /** Folder migrasi kode (SAWALA_MIGRASI_DIR atau cwd/drizzle). */
  folderMigrasi?: string;
  saat?: Date;
  /** URL basis data hidup (bawaan SAWALA_DB_URL, lalu URL bawaan). Sumber pengetatan A-9 dan pembanding A-4. */
  urlHidup?: string;
  /** Alamat /sehat yang diperiksa (bawaan `http://127.0.0.1:${PORT||3000}/sehat` dan `${SAWALA_URL}/sehat`). */
  alamatSehat?: string[];
  /** Untuk uji: platform dan pemeriksa pemegang berkas (bawaan `process.platform` dan `fuser`). */
  platform?: NodeJS.Platform;
  periksaPemegang?: (berkas: string) => PemegangBerkas | Promise<PemegangBerkas>;
};

export type HasilPulihkan = {
  ok: boolean;
  mode: "latihan" | "ganti";
  tujuan: string;
  stempel: string;
  foto_disalin: number;
  foto_hilang: string[];
  /** Id akun yang pengetatannya diterapkan ulang dari DB hidup (A-9), tanpa isi. */
  akun_diketatkan: string[];
  sebelum_pulih: string | null;
  ringkasan: string;
  /** Tag migrasi salinan sesudah dimigrasi. */
  migrasi_tag?: string | null;
};

/** Galat yang pesannya aman ditampilkan apa adanya (tanpa rahasia, tanpa isi data). */
export class GalatPulihkan extends Error {}

const PESAN_LEBIH_BARU = "Cadangan ini dari versi aplikasi yang lebih baru. Perbarui aplikasi dulu.";

/** Jalur kanonik untuk dibandingkan (realpath bagian yang ada; huruf kecil di Windows, A-4). */
export function jalurKanonikPulih(p: string, platform: NodeJS.Platform = process.platform): string {
  const mutlak = path.resolve(p);
  let hasil: string;
  try {
    hasil = fs.realpathSync.native(mutlak);
  } catch {
    try {
      hasil = path.join(fs.realpathSync.native(path.dirname(mutlak)), path.basename(mutlak));
    } catch {
      hasil = mutlak;
    }
  }
  return platform === "win32" ? hasil.toLowerCase() : hasil;
}

async function pemegangDenganFuser(berkas: string): Promise<PemegangBerkas> {
  const { spawnSync } = await import("node:child_process");
  const r = spawnSync("fuser", [berkas], { stdio: "ignore" });
  if (r.error) return (r.error as NodeJS.ErrnoException).code === "ENOENT" ? "tanpa_alat" : "dipegang";
  return r.status === 0 ? "dipegang" : "bebas";
}

/** Alamat /sehat yang menjawab dengan jawaban Sawala (kunci `ok`), atau null. 502 dari proxy bukan jawaban Sawala. */
async function serverMenjawab(alamat: string[]): Promise<string | null> {
  for (const a of alamat) {
    try {
      const r = await fetch(a, { signal: AbortSignal.timeout(2000), redirect: "manual", cache: "no-store" });
      const isi = (await r.json().catch(() => null)) as Record<string, unknown> | null;
      if (isi && typeof isi === "object" && "ok" in isi) return a;
    } catch {
      /* tidak menjawab */
    }
  }
  return null;
}

function alamatSehatBawaan(): string[] {
  const hasil = [`http://127.0.0.1:${process.env.PORT || 3000}/sehat`];
  const situs = process.env.SAWALA_URL?.trim();
  if (situs) hasil.push(`${situs.replace(/\/+$/, "")}/sehat`);
  return hasil;
}

async function nilaiPertama(k: Client, sql: string, args: (string | number | null)[] = []): Promise<unknown[]> {
  return Array.from((await k.execute({ sql, args })).rows).map((r) => Object.values(r)[0]);
}

async function adaTabel(k: Client, nama: string, skema = "main"): Promise<boolean> {
  return (await nilaiPertama(k, `select name from ${skema}.sqlite_master where type = 'table' and name = ?`, [nama])).length > 0;
}

/**
 * Melepas pegangan berkas klien libsql yang sudah ditutup (Windows menahan berkas sampai pernyataannya difinalisasi
 * oleh GC). Hanya dipanggil sebelum menghapus salinan sementara; tanpa efek lain.
 */
function jalankanGc() {
  const bawaan = (globalThis as { gc?: () => void }).gc;
  if (typeof bawaan === "function") {
    bawaan();
    return;
  }
  // Mengubah flag V8 sesudah start tidak dijamin aman; hanya di Windows, satu-satunya tempat pegangan tertahan.
  if (process.platform !== "win32") return;
  try {
    v8.setFlagsFromString("--expose_gc");
    const gc = vm.runInNewContext("gc") as unknown;
    if (typeof gc === "function") (gc as () => void)();
  } catch {
    /* GC tidak tersedia: penghapusan dicoba saja */
  }
}

/** Menghapus salinan sementara; di Windows mencoba lagi sesudah GC (finalizer berjalan di tugas berikutnya). */
async function buangSementara(p: string): Promise<boolean> {
  for (let coba = 0; coba < 6; coba++) {
    if (hapusSementara(p)) return true;
    jalankanGc();
    await new Promise((r) => setTimeout(r, 25 * (coba + 1)));
    jalankanGc();
  }
  return hapusSementara(p);
}

/** Menghapus salinan sementara beserta jurnalnya. false bila berkas masih tertahan (Windows). */
function hapusSementara(p: string): boolean {
  let ok = true;
  for (const s of ["", "-journal", "-wal", "-shm"]) {
    try {
      fs.rmSync(p + s, { force: true });
    } catch {
      ok = false;
    }
  }
  return ok;
}

type BarisPengguna = { id: string; aktif: number; admin_situs: number; sandi_hash: string; diubah_pada: string };

async function bacaPengguna(k: Client, skema = "main"): Promise<Map<string, BarisPengguna>> {
  const r = await k.execute(`select id, aktif, admin_situs, sandi_hash, diubah_pada from ${skema}.pengguna`);
  return new Map(
    Array.from(r.rows).map((b) => [
      String(b.id),
      { id: String(b.id), aktif: Number(b.aktif), admin_situs: Number(b.admin_situs), sandi_hash: String(b.sandi_hash), diubah_pada: String(b.diubah_pada) },
    ]),
  );
}

type BarisJejak = { id: string; pengguna_id: string | null; jenis: string; ip_ringkas: string | null; ua_ringkas: string | null; waktu_ms: number };

/** Keadaan keamanan akun DB hidup (dibaca lewat ATTACH agar DB hidup tidak tertahan dan tetap bisa dipindah). */
async function bacaKeamananHidup(hidupBerkas: string, sejakMs: number): Promise<{ pengguna: Map<string, BarisPengguna>; jejak: BarisJejak[] } | null> {
  return denganBerkasTerlampir({ hidup: hidupBerkas }, async (h) => {
    if (!(await adaTabel(h, "pengguna", "hidup"))) return null;
    const pengguna = await bacaPengguna(h, "hidup");
    const jejak: BarisJejak[] = [];
    if (await adaTabel(h, "jejak_akun", "hidup")) {
      const r = await h.execute({ sql: "select id, pengguna_id, jenis, ip_ringkas, ua_ringkas, waktu_ms from hidup.jejak_akun where waktu_ms > ?", args: [sejakMs] });
      for (const b of Array.from(r.rows)) {
        jejak.push({
          id: String(b.id),
          pengguna_id: b.pengguna_id === null ? null : String(b.pengguna_id),
          jenis: String(b.jenis),
          ip_ringkas: b.ip_ringkas === null ? null : String(b.ip_ringkas),
          ua_ringkas: b.ua_ringkas === null ? null : String(b.ua_ringkas),
          waktu_ms: Number(b.waktu_ms),
        });
      }
    }
    return { pengguna, jejak };
  });
}

/**
 * A-9: perubahan yang MENGETATKAN keamanan akun di DB hidup diterapkan ulang ke salinan: aktif=false, admin_situs=false,
 * sandi_hash yang lebih baru (menurut diubah_pada), dan baris jejak_akun yang lebih baru dari waktu snapshot.
 * Mengembalikan id akun yang diketatkan.
 */
async function terapkanPengetatan(salinan: Client, keadaan: NonNullable<Awaited<ReturnType<typeof bacaKeamananHidup>>>): Promise<string[]> {
  {
    const lama = await bacaPengguna(salinan);
    const kini = keadaan.pengguna;
    const diketatkan = new Set<string>();
    for (const [id, h] of kini) {
      const s = lama.get(id);
      if (!s) continue;
      if (!h.aktif && s.aktif) {
        await salinan.execute({ sql: "update pengguna set aktif = 0 where id = ?", args: [id] });
        diketatkan.add(id);
      }
      if (!h.admin_situs && s.admin_situs) {
        await salinan.execute({ sql: "update pengguna set admin_situs = 0 where id = ?", args: [id] });
        diketatkan.add(id);
      }
      if (h.sandi_hash !== s.sandi_hash && h.diubah_pada > s.diubah_pada) {
        await salinan.execute({ sql: "update pengguna set sandi_hash = ?, diubah_pada = ? where id = ?", args: [h.sandi_hash, h.diubah_pada, id] });
        diketatkan.add(id);
      }
    }
    if (keadaan.jejak.length && (await adaTabel(salinan, "jejak_akun"))) {
      const sudah = new Set((await nilaiPertama(salinan, "select id from jejak_akun")).map(String));
      for (const b of keadaan.jejak) {
        if (sudah.has(b.id)) continue;
        await salinan.execute({
          sql: "insert into jejak_akun (id, pengguna_id, jenis, ip_ringkas, ua_ringkas, waktu_ms) values (?, ?, ?, ?, ?, ?)",
          args: [b.id, b.pengguna_id && lama.has(b.pengguna_id) ? b.pengguna_id : null, b.jenis, b.ip_ringkas, b.ua_ringkas, b.waktu_ms],
        });
      }
    }
    return [...diketatkan].sort();
  }
}

/**
 * Langkah pada salinan sementara (A-3, A-9, D-4, AB-12): periksa, migrasi dengan jurnal kode, pengetatan dari DB hidup,
 * sesi/percobaan/undangan, riwayat sistem, periksa lagi. Fungsi terpisah agar klien salinan tidak lagi terjangkau
 * sesudah kembali (pegangan berkasnya bisa dilepas GC sebelum salinan dihapus, Windows).
 */
async function siapkanSalinan(
  sementara: string,
  c: { opsi: OpsiPulihkan; jurnal: EntriJurnal[]; manifest: ManifestCadangan; hidup: string | null; saat: Date },
): Promise<{ akun_diketatkan: string[]; dirujuk: string[]; migrasi_tag: string | null; hidup_tidak_terbaca: boolean }> {
  const k = createClient({ url: urlBerkasDb(sementara) });
  try {
    const pelanggaran = await periksaIntegritasDb(k);
    if (pelanggaran.length) throw new GalatPulihkan(`Salinan hasil ekstrak gagal diperiksa (${pelanggaran.length} pelanggaran integritas/kunci tamu).`);
    const stAwal = await statusMigrasi(k, c.jurnal);
    if (stAwal.lebih_baru) throw new GalatPulihkan(PESAN_LEBIH_BARU);
    if (stAwal.jumlah === 0) throw new GalatPulihkan("Salinan tidak punya tabel migrasi; bukan basis data Sawala.");
    await k.execute("PRAGMA foreign_keys = ON");
    await migrate(drizzle(k), { migrationsFolder: c.opsi.folderMigrasi ?? folderMigrasi() });
    const migrasi_tag = (await statusMigrasi(k, c.jurnal)).terakhir_tag;

    // A-9: DB hidup dipakai hanya bila ada DAN terbaca. Rusak/tidak terbaca (justru saat bencana) → pengetatan dilewati
    // dengan peringatan, bukan menggagalkan pemulihan (perbaikan tinjauan). Hanya PEMBACAAN DB hidup yang ditangkap;
    // galat pada salinan tetap menggagalkan.
    let keadaanHidup: Awaited<ReturnType<typeof bacaKeamananHidup>> = null;
    let hidup_tidak_terbaca = false;
    if (c.hidup) {
      try {
        keadaanHidup = await bacaKeamananHidup(c.hidup, c.manifest.dibuat_ms ?? 0);
      } catch {
        hidup_tidak_terbaca = true;
      }
    }
    const akun_diketatkan = keadaanHidup ? await terapkanPengetatan(k, keadaanHidup) : [];
    const kini = new Date(Math.min(Date.now(), c.saat.getTime()) - 1000).toISOString();
    if (!c.opsi.pertahankanSesi) await k.execute("delete from sesi");
    else if (akun_diketatkan.length) {
      await k.execute({ sql: `delete from sesi where pengguna_id in (${akun_diketatkan.map(() => "?").join(",")})`, args: akun_diketatkan });
    }
    await k.execute("delete from percobaan_masuk");
    await k.execute({
      sql: "update undangan set kedaluwarsa = ?, diubah_pada = ? where dipakai_pada is null and dicabut_pada is null and kedaluwarsa > ?",
      args: [kini, kini, kini],
    });
    const sesudah = JSON.stringify({ pulih_dari: c.manifest.stempel, dibuat_wib: c.manifest.dibuat_wib });
    const usahaIds = (await nilaiPertama(k, "select id from usaha order by dibuat_pada, id")).map(String);
    const waktu = new Date().toISOString();
    for (const usaha_id of [null, ...usahaIds]) {
      await k.execute({
        sql: "insert into riwayat (id, usaha_id, pengguna_id, waktu, tabel, baris_id, aksi, sebelum, sesudah) values (?, ?, null, ?, 'sistem', ?, 'ubah', null, ?)",
        args: [randomUUID(), usaha_id, waktu, `pulih-${c.manifest.stempel}`, sesudah],
      });
    }
    const akhir = await periksaIntegritasDb(k);
    if (akhir.length) throw new GalatPulihkan("Salinan gagal diperiksa sesudah migrasi dan langkah akun.");
    const dirujuk = (await nilaiPertama(k, "select berkas from lampiran where dihapus_pada is null")).map(String);
    return { akun_diketatkan, dirujuk, migrasi_tag, hidup_tidak_terbaca };
  } finally {
    k.close();
  }
}

/**
 * Mengembalikan berkas yang sudah dipindah ke `sebelum-pulih-*` (urutan terbalik). Mengembalikan jalur yang GAGAL
 * dikembalikan. Folder dilepas hanya bila semua berhasil dan foldernya kosong (`rmdirSync`, tidak pernah rekursif): bila
 * ada yang gagal, folder itu satu-satunya salinan DB hidup dan tidak boleh dihapus (perbaikan tinjauan).
 */
export function kembalikanPindahan(
  dipindah: readonly (readonly [asal: string, ke: string])[],
  folder: string | null,
  ganti: (dari: string, ke: string) => void = fs.renameSync,
): string[] {
  const gagal: string[] = [];
  for (const [asal, ke] of [...dipindah].reverse()) {
    try {
      ganti(ke, asal);
    } catch {
      gagal.push(ke);
    }
  }
  if (folder && !gagal.length) {
    try {
      fs.rmdirSync(/*turbopackIgnore: true*/ folder);
    } catch {
      /* tidak kosong atau sudah tidak ada: biarkan */
    }
  }
  return gagal;
}

function folderBaru(dasar: string): string {
  let p = dasar;
  // turbopackIgnore: jalur saat berjalan; mencegah build standalone melacak seluruh proyek (slice D Tahap 6).
  for (let i = 2; fs.existsSync(/*turbopackIgnore: true*/ p); i++) p = `${dasar}-${i}`;
  return p;
}

export async function pulihkanCadangan(opsi: OpsiPulihkan): Promise<HasilPulihkan> {
  const saat = opsi.saat ?? new Date();
  const platform = opsi.platform ?? process.platform;
  const mode: HasilPulihkan["mode"] = opsi.ganti ? "ganti" : "latihan";

  // 1. Manifest, jurnal, sha256.
  const dari = path.resolve(opsi.dari);
  const manifest: ManifestCadangan | null = bacaManifestCadangan(dari);
  if (!manifest) throw new GalatPulihkan("Folder ini bukan cadangan Sawala (manifest.json tidak ada atau rusak).");
  if (manifest.integritas !== "ok") throw new GalatPulihkan("Cadangan ini gagal pemeriksaan integritas saat dibuat. Pilih cadangan lain.");
  if (manifest.db.berkas !== "sawala.db.gz") throw new GalatPulihkan("Manifest cadangan tidak dikenal.");
  const jurnal = bacaJurnalMigrasi(opsi.folderMigrasi ?? folderMigrasi());
  const whens = new Set(jurnal.map((e) => e.when));
  if (manifest.migrasi.jumlah > jurnal.length || !whens.has(manifest.migrasi.terakhir_when)) throw new GalatPulihkan(PESAN_LEBIH_BARU);
  const gz = path.join(dari, manifest.db.berkas);
  if (!fs.existsSync(gz)) throw new GalatPulihkan("Berkas sawala.db.gz tidak ada di folder cadangan.");
  if ((await sha256BerkasCadangan(gz)) !== manifest.db.sha256) throw new GalatPulihkan("Cadangan rusak: sha256 sawala.db.gz tidak cocok dengan manifest.");

  // 2. Tujuan dan mode (A-4).
  const urlHidup = opsi.urlHidup ?? process.env.SAWALA_DB_URL ?? URL_BAWAAN;
  const hidupMentah = berkasDariUrl(urlHidup);
  const hidup = hidupMentah ? path.resolve(hidupMentah) : null;
  let tujuan: string;
  if (mode === "ganti") {
    const t = opsi.ke ? path.resolve(opsi.ke) : hidup;
    if (!t) throw new GalatPulihkan("Mode ganti hanya untuk basis data berkas (SAWALA_DB_URL file:). Basis data terkelola dipulihkan lewat penyedia.");
    tujuan = t;
  } else {
    if (!opsi.ke) throw new GalatPulihkan("Isi --ke <jalur baru> untuk latihan, atau pakai --ganti untuk mengganti basis data hidup.");
    tujuan = path.resolve(opsi.ke);
    if (["", "-wal", "-shm"].some((s) => fs.existsSync(tujuan + s))) {
      throw new GalatPulihkan("Berkas tujuan latihan sudah ada. Latihan hanya menulis ke jalur baru; pilih jalur lain.");
    }
    if (hidup && jalurKanonikPulih(tujuan, platform) === jalurKanonikPulih(hidup, platform)) {
      throw new GalatPulihkan("Tujuan latihan sama dengan basis data hidup. Pakai --ganti bila memang ingin mengganti.");
    }
  }
  // Latihan: bawaan folder baru di sebelah tujuan (`<nama>-berkas`), BUKAN `<folder>/berkas` yang di tata letak data/ sama
  // dengan folder foto hidup; folder foto hidup (atau di dalamnya) ditolak juga bila diisi lewat --berkas-ke.
  const berkasKe = path.resolve(
    opsi.berkasKe ?? (mode === "ganti" ? akarPenyimpananLokal() : path.join(path.dirname(tujuan), `${path.basename(tujuan, path.extname(tujuan))}-berkas`)),
  );
  if (mode === "latihan") {
    const rel = path.relative(jalurKanonikPulih(akarPenyimpananLokal(), platform), jalurKanonikPulih(berkasKe, platform));
    if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
      throw new GalatPulihkan("Folder foto latihan sama dengan (atau di dalam) folder foto hidup (SAWALA_BERKAS_DIR). Isi --berkas-ke dengan folder baru.");
    }
  }

  // 3. Mode ganti: server harus mati (A-5). Konfirmasi tidak menggantikan pemeriksaan.
  const alamat = opsi.alamatSehat ?? alamatSehatBawaan();
  if (mode === "ganti") {
    if (!opsi.ya) throw new GalatPulihkan("Mode ganti butuh --ya (atau ketik PULIHKAN saat diminta).");
    const menjawab = await serverMenjawab(alamat);
    if (menjawab) throw new GalatPulihkan(`Server Sawala masih hidup (${new URL(menjawab).host} menjawab /sehat). Hentikan layanan dulu.`);
    if (platform !== "win32" && fs.existsSync(tujuan)) {
      const pemegang = await (opsi.periksaPemegang ?? pemegangDenganFuser)(tujuan);
      if (pemegang === "dipegang") throw new GalatPulihkan("Basis data hidup masih dibuka proses lain (fuser). Hentikan layanan dulu.");
      if (pemegang === "tanpa_alat" && !opsi.layananSudahMati) {
        throw new GalatPulihkan("Alat fuser tidak ada, jadi server hidup tidak bisa diperiksa. Pasang psmisc, atau hentikan layanan lalu tambahkan --layanan-sudah-mati.");
      }
    }
  }

  // 4. Ekstrak ke salinan sementara di folder tujuan.
  fs.mkdirSync(path.dirname(tujuan), { recursive: true });
  const sementara = `${tujuan}.pulih-${stempelWib(new Date())}-${process.pid}`;
  if (!hapusSementara(sementara)) throw new GalatPulihkan(`Berkas sementara ${sementara} tertahan; hapus dulu.`);
  let tertukar = false;
  try {
    await pipeline(fs.createReadStream(gz), zlib.createGunzip(), fs.createWriteStream(sementara, { flags: "wx" }));

    // 5. Periksa, migrasi, dan langkah akun pada salinan.
    const hidupLain = hidup && fs.existsSync(hidup) && jalurKanonikPulih(hidup, platform) !== jalurKanonikPulih(sementara, platform) ? hidup : null;
    const { akun_diketatkan, dirujuk, migrasi_tag, hidup_tidak_terbaca } = await siapkanSalinan(sementara, { opsi, jurnal, manifest, hidup: hidupLain, saat });

    // 6. Foto yang belum ada, SEBELUM tukar (AB-11). Foto di tujuan tidak pernah ditimpa atau dihapus.
    let foto_disalin = 0;
    for (const d of manifest.berkas.daftar) {
      if (!kunciPenyimpananSah(d.kunci)) throw new GalatPulihkan("Daftar foto di manifest memuat kunci tidak sah.");
      const ke = path.join(berkasKe, ...d.kunci.split("/"));
      if (fs.existsSync(ke)) continue;
      const asal = path.join(dari, "berkas", ...d.kunci.split("/"));
      if (!fs.existsSync(asal)) throw new GalatPulihkan(`Foto ${d.kunci} tidak ada di folder cadangan.`);
      if (opsi.periksaFoto && (await sha256BerkasCadangan(asal)) !== d.sha256) throw new GalatPulihkan(`Foto ${d.kunci} di cadangan rusak (sha256).`);
      fs.mkdirSync(path.dirname(ke), { recursive: true });
      fs.copyFileSync(asal, `${ke}.tmp`);
      fs.renameSync(`${ke}.tmp`, ke);
      foto_disalin++;
    }
    const foto_hilang = [...new Set(dirujuk.filter((b) => !kunciPenyimpananSah(b) || !fs.existsSync(path.join(berkasKe, ...b.split("/")))))].sort();

    // 7. Tukar. Berkas akhir ditulis dengan `VACUUM s INTO` dari klien penampung (berkas baru yang tidak tertahan klien
    //    mana pun, juga di Windows); salinan sementara dihapus sesudahnya.
    const tulisAkhir = () => denganBerkasTerlampir({ s: sementara }, (h) => h.execute({ sql: "VACUUM s INTO ?", args: [tujuan] }));
    let sebelum_pulih: string | null = null;
    if (mode === "latihan") {
      if (["", "-wal", "-shm"].some((s) => fs.existsSync(tujuan + s))) throw new GalatPulihkan("Berkas tujuan latihan muncul selama pemulihan; dibatalkan.");
      await tulisAkhir();
    } else {
      const menjawab = await serverMenjawab(alamat);
      if (menjawab) throw new GalatPulihkan(`Server Sawala masih hidup (${new URL(menjawab).host} menjawab /sehat). Hentikan layanan dulu.`);
      const dipindah: [string, string][] = [];
      /** Pesan galat bila ada berkas yang tidak bisa dikembalikan (folder dibiarkan), atau null bila semua kembali. */
      const kembalikan = (): string | null => {
        const folder = sebelum_pulih;
        const gagal = kembalikanPindahan(dipindah, folder);
        sebelum_pulih = null;
        if (!gagal.length) return null;
        return `Pemulihan dibatalkan, tetapi ${gagal.length} berkas basis data hidup tidak bisa dikembalikan dan masih ada di ${folder}. Folder itu TIDAK dihapus: pindahkan isinya kembali ke ${path.dirname(tujuan)} sebelum menyalakan layanan.`;
      };
      if (["", "-wal", "-shm"].some((s) => fs.existsSync(tujuan + s))) {
        sebelum_pulih = folderBaru(path.join(path.dirname(tujuan), `sebelum-pulih-${stempelWib(new Date())}`));
        fs.mkdirSync(sebelum_pulih);
        // Langkah pertama = rename DB hidup; EBUSY/EPERM (Windows: masih dibuka) → batal tanpa ada yang terpindah.
        for (const s of ["", "-wal", "-shm"]) {
          const asal = tujuan + s;
          if (!fs.existsSync(/*turbopackIgnore: true*/ asal)) continue;
          const ke = path.join(/*turbopackIgnore: true*/ sebelum_pulih, path.basename(asal));
          try {
            fs.renameSync(asal, ke);
            dipindah.push([asal, ke]);
          } catch (e) {
            const adaPindah = dipindah.length > 0;
            const tertinggal = kembalikan();
            if (tertinggal) throw new GalatPulihkan(tertinggal, { cause: e });
            const kode = (e as NodeJS.ErrnoException)?.code;
            if (kode === "EBUSY" || kode === "EPERM" || kode === "EACCES") {
              throw new GalatPulihkan(
                `Basis data hidup masih dibuka proses lain (server?). Hentikan layanan dulu; ${adaPindah ? "berkas yang sempat dipindah sudah dikembalikan" : "tidak ada yang dipindah"}.`,
              );
            }
            throw e;
          }
        }
      }
      try {
        await tulisAkhir();
      } catch (e) {
        fs.rmSync(tujuan, { force: true });
        const tertinggal = kembalikan();
        if (tertinggal) throw new GalatPulihkan(tertinggal, { cause: e });
        throw e;
      }
    }
    tertukar = true;

    // 8. Periksa hasil di tempatnya, lalu hapus salinan sementara.
    const hasilOk = (await denganBerkasTerlampir({ hasil: tujuan }, (h) => periksaIntegritasDb(h, "hasil"))).length === 0;
    const sisaSementara = (await buangSementara(sementara)) ? null : sementara;

    const baris = [
      `${hasilOk ? "Pulih OK" : "Pulih SELESAI dengan galat integritas"} (${mode}) dari cadangan ${manifest.dibuat_wib} WIB · skema ${migrasi_tag ?? "?"}`,
      `${foto_disalin} foto disalin${foto_hilang.length ? `, ${foto_hilang.length} foto dirujuk tetapi tidak ada` : ""}`,
    ];
    if (akun_diketatkan.length) baris.push(`${akun_diketatkan.length} akun diketatkan ulang dari basis data hidup`);
    if (hidup_tidak_terbaca) {
      baris.push(
        "PERHATIAN: basis data hidup tidak terbaca (rusak?); pengetatan akun dari basis data hidup dilewati. Periksa akun yang dinonaktifkan, dicabut adminnya, atau diganti sandinya sesudah cadangan ini.",
      );
    }
    if (sebelum_pulih) baris.push(`basis data lama disimpan di ${sebelum_pulih}`);
    if (manifest.curiga) baris.push("PERHATIAN: cadangan ini ditandai curiga (jumlah baris turun tajam saat dibuat)");
    if (sisaSementara) baris.push(`Berkas sementara ${sisaSementara} masih tertahan; hapus sesudah perintah ini selesai.`);
    baris.push(
      mode === "latihan"
        ? `Langkah berikut: jalankan salinan di port lain dengan SAWALA_DB_URL=${urlBerkasDb(tujuan)} SAWALA_BERKAS_DIR=${berkasKe} (PASANG §8). Semua orang perlu masuk ulang.`
        : "Langkah berikut: nyalakan layanan lagi, lalu buka /sehat. Semua orang perlu masuk ulang; undangan yang belum dipakai perlu dibuat ulang. Bila cadangan ini jauh lebih lama, `npm run cadangan` berikutnya bisa ditandai curiga: sesudah memeriksa, jalankan sekali dengan --terima-turun.",
    );
    return {
      ok: hasilOk,
      mode,
      tujuan,
      stempel: manifest.stempel,
      foto_disalin,
      foto_hilang,
      akun_diketatkan,
      sebelum_pulih,
      ringkasan: baris.join("\n"),
      migrasi_tag,
    };
  } finally {
    if (!tertukar) await buangSementara(sementara);
  }
}
