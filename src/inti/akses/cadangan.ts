/**
 * Cadangan basis data dan foto (rancangan Tahap 6 D-3, §3.3; catatan-ops §1; kritik aman A-2, AB-8, AB-9, AB-10).
 * `scripts/cadangan.ts` hanya pembungkus CLI. Tanpa `server-only` (dipakai skrip); `bacaStatusCadangan` dipakai /admin.
 *
 * Langkah (hanya URL `file:`):
 * 1. Tolak bila berkas sumber tidak ada (SEBELUM membuka klien, agar tidak tercipta berkas kosong), bila jalurnya relatif
 *    (kecuali `izinkanRelatif`), atau bila `__drizzle_migrations` tidak ada/kosong (A-2). Kunci `<tujuan>/.kunci` (AB-10).
 * 2. Klien mentah, TIDAK PERNAH `bukaDb` (tanpa migrasi, catatan-ops T1). `VACUUM INTO` ke folder `.tmp-*` (aman
 *    terhadap WAL dan transaksi yang belum di-commit, catatan-ops §0).
 * 3. Salinan diperiksa: `integrity_check`, `foreign_key_check`, jumlah baris per tabel (`baris`, D-3). Gagal → snapshot
 *    tetap disimpan dengan `integritas:"gagal"` + daftar pelanggaran, keluar 1, tidak pernah dihitung terverifikasi (AB-8).
 * 4. Foto SESUDAH DB (setiap foto yang dirujuk salinan pasti sudah ada); berkas yang sama dengan snapshot terverifikasi
 *    sebelumnya di-hard-link dan mewarisi sha256-nya.
 * 5. gzip + sha256; `manifest.json`; izin 0700/0600 di POSIX (AB-9); rename folder `.tmp-*` → `sawala-<stempel WIB>`.
 * 6. Bila jumlah `pengguna`/`usaha`/`transaksi` turun ke 0 atau lebih dari 50 % dibanding snapshot terverifikasi
 *    terakhir: `curiga`, keluar 1, rotasi TIDAK dijalankan (A-2). `terimaTurun` (`--terima-turun`, keputusan operator
 *    sesudah memeriksa, mis. sesudah pulih dari snapshot lama): tidak curiga, sebabnya di `turun_diterima`, dan snapshot
 *    ini menjadi patokan baru.
 * 7. Rotasi GFS 7/4/12 (WIB) hanya atas snapshot terverifikasi; folder lain tidak pernah dihapus. Snapshot berlabel
 *    `alasan` (mis. pra-migrasi) tidak dirotasi selama 30 hari. `terakhir.json` untuk kartu /admin.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { createClient, type Client } from "@libsql/client";
import { bacaJurnalMigrasi, berkasDariUrl, folderMigrasi, statusMigrasi, type EntriJurnal } from "./db";
import { kunciPenyimpananSah } from "./penyimpanan";
import { stempelWib } from "../waktu";

/** Aturan rotasi GFS (WIB): banyaknya snapshot harian, mingguan (ISO), bulanan yang disimpan. */
export type AturanSimpan = { harian: number; mingguan: number; bulanan: number };

export const ATURAN_SIMPAN_BAWAAN: AturanSimpan = { harian: 7, mingguan: 4, bulanan: 12 };

export type OpsiCadangan = {
  /** URL basis data sumber (`file:` saja; `libsql://` ditolak). */
  url: string;
  /** Folder tujuan (SAWALA_CADANGAN_DIR atau --ke). */
  tujuan: string;
  /** Folder foto (SAWALA_BERKAS_DIR). */
  berkasDir: string;
  rotasi?: boolean;
  simpan?: AturanSimpan;
  alasan?: string | null;
  /** Saat cadangan (untuk uji); bawaan sekarang. */
  saat?: Date;
  /** Jalur `file:` relatif diterima (bawaan ditolak: tugas terjadwal bisa berjalan di folder kerja lain, A-2). */
  izinkanRelatif?: boolean;
  /** Folder migrasi kode untuk nama tag (bawaan `folderMigrasi()`). */
  folderMigrasi?: string;
  /**
   * `--terima-turun`: penurunan tajam jumlah baris diterima (mis. sesudah `pulihkan --ganti` dari snapshot lama). Snapshot
   * ini tidak ditandai curiga, sebabnya dicatat di `turun_diterima`, dan ia menjadi patokan putaran berikutnya.
   */
  terimaTurun?: boolean;
};

export type ManifestCadangan = {
  versi: 1;
  /** Stempel WIB "YYYYMMDD-HHmm" (`stempelWib`), dengan akhiran "-2", "-3", … bila menit yang sama sudah terpakai. */
  stempel: string;
  dibuat_wib: string;
  /** Milidetik epoch saat cadangan (pembanding jejak akun saat pulih, A-9). */
  dibuat_ms: number;
  /** Sumber tanpa rahasia (token disamarkan). */
  sumber: string;
  alasan: string | null;
  integritas: "ok" | "gagal";
  /** Pelanggaran integritas/kunci tamu (nama tabel dan rowid saja, tanpa isi). */
  pelanggaran?: string[];
  curiga?: boolean;
  /** Sebab `curiga` (nama tabel dan hitungan saja). */
  catatan?: string[];
  /** Penurunan tajam yang diterima operator (`--terima-turun`); snapshot ini patokan baru (nama tabel dan hitungan saja). */
  turun_diterima?: string[];
  migrasi: { jumlah: number; terakhir_tag: string; terakhir_when: number };
  db: { berkas: string; byte: number; byte_asli: number; sha256: string };
  berkas: { jumlah: number; daftar: { kunci: string; byte: number; sha256: string }[] };
  /** `lampiran.berkas` hidup yang tidak ditemukan di folder foto (peringatan, bukan gagal). */
  foto_hilang: string[];
  /** Banyaknya baris per tabel pada salinan (D-3). */
  baris: Record<string, number>;
};

export type HasilCadangan = {
  ok: boolean;
  folder: string;
  manifest: ManifestCadangan;
  dihapus: string[];
  ringkasan: string;
  /** Peringatan letak (satu disk dengan data, di bawah public/, di luar profil Windows). */
  peringatan?: string[];
};

/** Status `terakhir.json` untuk kartu /admin. null bila belum ada cadangan atau folder tidak disetel. */
export type StatusCadangan = { stempel: string; dibuat_wib: string; waktu_ms: number; ok: boolean; jenis_url: "file" | "lain" } | null;

/** Galat yang pesannya aman ditampilkan apa adanya di baris perintah (tanpa rahasia). */
export class GalatCadangan extends Error {}

const NAMA_DB_GZ = "sawala.db.gz";
const BERKAS_MANIFEST = "manifest.json";
const BERKAS_TERAKHIR = "terakhir.json";
const POLA_FOLDER = /^sawala-(\d{8}-\d{4}(?:-\d+)?)$/;
const TABEL_INTI_CURIGA = ["pengguna", "usaha", "transaksi"] as const;
const UMUR_KUNCI_BASI_MS = 2 * 60 * 60 * 1000;
const UMUR_LABEL_DIPERTAHANKAN_MS = 30 * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Bantu murni
// ---------------------------------------------------------------------------

/** URL tanpa rahasia (H-13): `file:` tanpa query; URL lain tanpa userinfo dan query (authToken). */
export function samarkanUrl(url: string): string {
  const berkas = berkasDariUrl(url);
  if (url.startsWith("file:")) return `file:${berkas ?? url.slice(5).split("?")[0]}`;
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return "(alamat tidak terbaca)";
  }
}

type StempelUrai = { hari: string; minggu: string; bulan: string };

function uraiStempel(s: string): StempelUrai | null {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(?:-(\d+))?$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  if (Number.isNaN(t) || new Date(t).getUTCDate() !== d || new Date(t).getUTCMonth() !== mo - 1) return null;
  // Minggu ISO: Kamis pada minggu yang sama menentukan tahunnya.
  const hariIso = (new Date(t).getUTCDay() + 6) % 7;
  const kamis = new Date(t + (3 - hariIso) * 86_400_000);
  const tahunIso = kamis.getUTCFullYear();
  const awal = Date.UTC(tahunIso, 0, 1);
  const minggu = 1 + Math.floor((kamis.getTime() - awal) / (7 * 86_400_000));
  return { hari: `${m[1]}${m[2]}${m[3]}`, minggu: `${tahunIso}-W${minggu}`, bulan: `${m[1]}${m[2]}` };
}

/** Urutan stempel: teks, lalu akhiran angka ("-10" sesudah "-2"). */
function bandingStempel(a: string, b: string): number {
  const [pa, sa] = [a.slice(0, 13), Number(a.slice(14) || 0)];
  const [pb, sb] = [b.slice(0, 13), Number(b.slice(14) || 0)];
  return pa < pb ? -1 : pa > pb ? 1 : sa - sb;
}

/**
 * Rotasi murni: stempel yang DISIMPAN (sisanya boleh dihapus). Harian = snapshot terakhir dari `harian` hari terbaru
 * yang punya snapshot; mingguan (minggu ISO) dan bulanan sama. Snapshot terbaru selalu disimpan; stempel yang tidak
 * terbaca tidak pernah dilepas.
 */
export function pilihSimpan(stempel: readonly string[], aturan: AturanSimpan = ATURAN_SIMPAN_BAWAAN): string[] {
  const sah = [...new Set(stempel.filter((s) => uraiStempel(s) !== null))].sort((a, b) => bandingStempel(b, a));
  const simpan = new Set<string>(sah.slice(0, 1));
  const ambil = (kunci: (u: StempelUrai) => string, banyak: number) => {
    const terlihat = new Set<string>();
    for (const s of sah) {
      const k = kunci(uraiStempel(s)!);
      if (terlihat.has(k)) continue;
      if (terlihat.size >= banyak) break;
      terlihat.add(k);
      simpan.add(s);
    }
  };
  ambil((u) => u.hari, aturan.harian);
  ambil((u) => u.minggu, aturan.mingguan);
  ambil((u) => u.bulan, aturan.bulanan);
  return stempel.filter((s) => uraiStempel(s) === null || simpan.has(s));
}

function wibDariStempel(s: string): string {
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(9, 11)}:${s.slice(11, 13)}`;
}

function formatMb(byte: number): string {
  if (byte < 1024 * 1024) return `${Math.max(1, Math.round(byte / 1024))} KB`;
  return `${(byte / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

// ---------------------------------------------------------------------------
// Berkas dan snapshot
// ---------------------------------------------------------------------------

/** sha256 heks dari isi berkas (dibaca bertahap). */
export async function sha256BerkasCadangan(jalur: string): Promise<string> {
  const h = createHash("sha256");
  await pipeline(fs.createReadStream(/*turbopackIgnore: true*/ jalur), h);
  return h.digest("hex");
}

export type SnapshotCadangan = { nama: string; folder: string; stempel: string; manifest: ManifestCadangan | null };

/** Manifest sebuah folder snapshot, atau null bila tidak ada/tidak terbaca. */
export function bacaManifestCadangan(folder: string): ManifestCadangan | null {
  try {
    const m = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ path.join(folder, BERKAS_MANIFEST), "utf8")) as ManifestCadangan;
    if (m?.versi !== 1 || typeof m.stempel !== "string" || !m.db || !m.migrasi || !m.berkas) return null;
    return m;
  } catch {
    return null;
  }
}

/** Snapshot di folder tujuan (nama folder sesuai pola), urut dari yang tertua. */
export function daftarSnapshotCadangan(tujuan: string): SnapshotCadangan[] {
  if (!fs.existsSync(tujuan)) return [];
  return fs
    .readdirSync(/*turbopackIgnore: true*/ tujuan, { withFileTypes: true })
    .filter((e) => e.isDirectory() && POLA_FOLDER.test(e.name))
    .map((e) => {
      const folder = path.join(tujuan, e.name);
      return { nama: e.name, folder, stempel: POLA_FOLDER.exec(e.name)![1], manifest: bacaManifestCadangan(folder) };
    })
    .sort((a, b) => bandingStempel(a.stempel, b.stempel));
}

/** Terverifikasi = manifest sah, integritas ok, tidak curiga. Hanya ini yang ikut rotasi dan jadi dasar hard link. */
function terverifikasi(s: SnapshotCadangan): boolean {
  return !!s.manifest && s.manifest.integritas === "ok" && !s.manifest.curiga;
}

function ambilKunciFolder(tujuan: string): () => void {
  const jalur = path.join(tujuan, ".kunci");
  for (let coba = 0; coba < 2; coba++) {
    try {
      const fd = fs.openSync(jalur, "wx");
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, mulai: new Date().toISOString() }));
      fs.closeSync(fd);
      return () => fs.rmSync(jalur, { force: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code !== "EEXIST") throw e;
      const st = fs.statSync(jalur, { throwIfNoEntry: false });
      if (st && Date.now() - st.mtimeMs > UMUR_KUNCI_BASI_MS) {
        fs.rmSync(jalur, { force: true });
        continue;
      }
      throw new GalatCadangan("Cadangan lain sedang berjalan di folder ini (berkas .kunci). Bila tidak ada yang berjalan, hapus berkas itu.");
    }
  }
  throw new GalatCadangan("Folder cadangan terkunci.");
}

/** Semua berkas foto di bawah `<akar>/lampiran`, sebagai kunci relatif (garis miring), tanpa `*.tmp`. */
function daftarFoto(akar: string): string[] {
  const hasil: string[] = [];
  const telusur = (dir: string, awalan: string) => {
    for (const e of fs.readdirSync(/*turbopackIgnore: true*/ dir, { withFileTypes: true })) {
      const kunci = `${awalan}/${e.name}`;
      if (e.isDirectory()) telusur(path.join(dir, e.name), kunci);
      else if (e.isFile() && !e.name.endsWith(".tmp") && kunciPenyimpananSah(kunci)) hasil.push(kunci);
    }
  };
  const dasar = path.join(akar, "lampiran");
  if (fs.existsSync(dasar) && fs.statSync(dasar).isDirectory()) telusur(dasar, "lampiran");
  return hasil.sort();
}

function jalurKunci(akar: string, kunci: string): string {
  return path.join(akar, ...kunci.split("/"));
}

/** Izin pemilik saja di POSIX (AB-9): folder 0700, berkas 0600. Windows: tidak berlaku (ACL profil; lihat peringatan). */
function ketatkanIzin(folder: string) {
  if (process.platform === "win32") return;
  const jalan = (p: string) => {
    const st = fs.lstatSync(p);
    if (st.isDirectory()) {
      fs.chmodSync(p, 0o700);
      for (const n of fs.readdirSync(p)) jalan(path.join(p, n));
    } else if (st.isFile()) fs.chmodSync(p, 0o600);
  };
  jalan(folder);
}

async function satuNilai(k: Client, sql: string): Promise<unknown[]> {
  return Array.from((await k.execute(sql)).rows).map((r) => Object.values(r)[0]);
}

function kutipNama(n: string): string {
  return `"${n.replace(/"/g, '""')}"`;
}

function skemaSah(skema: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(skema)) throw new Error("Nama skema tidak sah.");
  return skema;
}

/** Banyaknya baris setiap tabel (selain tabel internal sqlite_*) pada `skema` (bawaan main). */
export async function hitungBarisTabel(k: Client, skema = "main"): Promise<Record<string, number>> {
  const s = skemaSah(skema);
  const nama = (await satuNilai(k, `select name from ${s}.sqlite_master where type = 'table' and name not like 'sqlite_%' order by name`)).map(String);
  const baris: Record<string, number> = {};
  for (const n of nama) baris[n] = Number((await satuNilai(k, `select count(*) from ${s}.${kutipNama(n)}`))[0]);
  return baris;
}

/** `integrity_check` + `foreign_key_check` pada `skema` → daftar pelanggaran (kosong = ok). Tanpa isi baris. */
export async function periksaIntegritasDb(k: Client, skema = "main"): Promise<string[]> {
  const s = skemaSah(skema);
  const pelanggaran: string[] = [];
  const integ = (await satuNilai(k, `PRAGMA ${s}.integrity_check`)).map(String);
  if (!(integ.length === 1 && integ[0] === "ok")) pelanggaran.push(...integ.slice(0, 20).map((x) => `integrity: ${x}`));
  const fk = Array.from((await k.execute(`PRAGMA ${s}.foreign_key_check`)).rows);
  for (const r of fk.slice(0, 50)) pelanggaran.push(`foreign_key: ${String(r.table)}#${String(r.rowid)} -> ${String(r.parent)}`);
  if (fk.length > 50) pelanggaran.push(`foreign_key: … ${fk.length - 50} lagi`);
  return pelanggaran;
}

/**
 * Menjalankan `kerja` pada klien penampung di memori dengan berkas-berkas basis data di-ATTACH (nama skema → jalur),
 * lalu DETACH. Di Windows, klien libsql yang ditutup tetap memegang berkasnya sampai GC (pernyataan belum difinalisasi),
 * sehingga berkas itu tidak bisa di-rename; DETACH melepasnya seketika. Dipakai untuk salinan cadangan, DB hidup saat
 * pulih (A-9), dan salinan pulih sebelum ditukar.
 */
export async function denganBerkasTerlampir<T>(berkas: Record<string, string>, kerja: (k: Client) => Promise<T>): Promise<T> {
  const penampung = createClient({ url: ":memory:" });
  const terlampir: string[] = [];
  try {
    for (const [skema, jalur] of Object.entries(berkas)) {
      await penampung.execute({ sql: `ATTACH DATABASE ? AS ${skemaSah(skema)}`, args: [path.resolve(jalur)] });
      terlampir.push(skema);
    }
    await penampung.execute("PRAGMA busy_timeout = 5000");
    return await kerja(penampung);
  } finally {
    for (const s of terlampir.reverse()) {
      try {
        await penampung.execute(`DETACH DATABASE ${s}`);
      } catch {
        /* klien tetap ditutup */
      }
    }
    penampung.close();
  }
}

/**
 * URL `file:` untuk jalur mutlak (garis miring maju, juga di Windows). `%`, `#`, dan `?` di-escape: libsql mendekode
 * `%XX`, menolak `#` (fragmen), dan memotong `?` (query), sehingga tanpa escape jalur seperti `a%20b/` atau `uji#1/`
 * membuka berkas lain atau gagal (perbaikan tinjauan). Kebalikannya: `berkasDariUrl`.
 */
export function urlBerkasDb(jalur: string): string {
  const garis = path.resolve(jalur).split(path.sep).join("/");
  return "file:" + garis.replace(/%/g, "%25").replace(/#/g, "%23").replace(/\?/g, "%3F");
}

/** Jenis URL basis data aplikasi (kartu /admin, kritik UX S-2): `lain` = cadangan dikelola penyedia. */
export function jenisUrlDbAplikasi(): "file" | "lain" {
  const url = process.env.SAWALA_DB_URL;
  return !url || url.startsWith("file:") ? "file" : "lain";
}

/** Peringatan letak folder cadangan (R4, N9, AB-9). Murni terhadap sistem berkas; tidak pernah menolak. */
export function peringatanLetakCadangan(dbBerkas: string, tujuan: string): string[] {
  const hasil: string[] = [];
  try {
    const devDb = fs.statSync(path.dirname(path.resolve(dbBerkas))).dev;
    const devTujuan = fs.statSync(path.resolve(tujuan)).dev;
    if (devDb === devTujuan) hasil.push("Folder cadangan berada di disk yang sama dengan data. Salin juga ke disk atau mesin lain (PASANG §7).");
  } catch {
    /* folder belum ada */
  }
  const segmen = path.resolve(tujuan).split(path.sep).map((s) => s.toLowerCase());
  if (segmen.includes("public")) hasil.push("Folder cadangan berada di bawah folder public/. Pindahkan: isinya bisa ikut tersaji ke peramban.");
  if (process.platform === "win32") {
    const profil = process.env.USERPROFILE;
    if (profil && !path.resolve(tujuan).toLowerCase().startsWith(path.resolve(profil).toLowerCase() + path.sep)) {
      hasil.push("Folder cadangan di luar profil pengguna Windows: pastikan hanya akun Anda yang bisa membukanya (berisi hash kata sandi).");
    }
  }
  return hasil;
}

function jurnalAtauKosong(folder: string): EntriJurnal[] {
  try {
    return bacaJurnalMigrasi(folder);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Cadangan
// ---------------------------------------------------------------------------

export async function buatCadangan(opsi: OpsiCadangan): Promise<HasilCadangan> {
  if (!opsi.url.startsWith("file:")) {
    throw new GalatCadangan(`Basis data ${samarkanUrl(opsi.url)} bukan berkas lokal. Pakai cadangan penyedia; lihat docs/PASANG.md §7.`);
  }
  const berkasSumber = berkasDariUrl(opsi.url);
  if (!berkasSumber) throw new GalatCadangan("Basis data di memori tidak bisa dicadangkan.");
  if (!path.isAbsolute(berkasSumber) && !opsi.izinkanRelatif) {
    throw new GalatCadangan(`Jalur basis data relatif (${berkasSumber}). Isi SAWALA_DB_URL dengan jalur mutlak, mis. file:/srv/sawala/data/sawala.db.`);
  }
  const sumber = path.resolve(berkasSumber);
  // A-2: periksa SEBELUM createClient, yang akan membuat berkas kosong baru.
  if (!fs.existsSync(sumber) || !fs.statSync(sumber).isFile()) throw new GalatCadangan(`Berkas basis data sumber tidak ada: ${sumber}`);

  const saat = opsi.saat ?? new Date();
  const aturan = opsi.simpan ?? ATURAN_SIMPAN_BAWAAN;
  const tujuan = path.resolve(opsi.tujuan);
  fs.mkdirSync(tujuan, { recursive: true });
  const lepasKunci = ambilKunciFolder(tujuan);
  let folderTmp: string | null = null;
  try {
    const jurnal = jurnalAtauKosong(opsi.folderMigrasi ?? folderMigrasi());

    // 1. Sumber: klien mentah, tanpa migrasi. Skema harus terpasang (A-2).
    const klien = createClient({ url: urlBerkasDb(sumber) });
    let statusSumber;
    try {
      await klien.execute("PRAGMA busy_timeout = 5000");
      statusSumber = await statusMigrasi(klien, jurnal);
      if (statusSumber.jumlah === 0) {
        throw new GalatCadangan("Basis data sumber belum punya migrasi (__drizzle_migrations kosong atau tidak ada). Periksa SAWALA_DB_URL.");
      }
      // 2. Stempel dan folder sementara.
      const ada = new Set(daftarSnapshotCadangan(tujuan).map((s) => s.stempel));
      const dasar = stempelWib(saat);
      let stempel = dasar;
      for (let i = 2; ada.has(stempel) || fs.existsSync(path.join(tujuan, `sawala-${stempel}`)); i++) stempel = `${dasar}-${i}`;
      folderTmp = path.join(tujuan, `.tmp-sawala-${stempel}-${process.pid}`);
      fs.rmSync(folderTmp, { recursive: true, force: true });
      fs.mkdirSync(folderTmp, { recursive: true });
      const salinanTmp = path.join(folderTmp, "sawala.db.tmp");
      await klien.execute({ sql: "VACUUM INTO ?", args: [salinanTmp] });
      fs.renameSync(salinanTmp, path.join(folderTmp, "sawala.db"));
      return await lanjutCadangan({ opsi, saat, aturan, tujuan, folderTmp, stempel, statusSumber, jurnal, sumber });
    } finally {
      klien.close();
    }
  } catch (e) {
    if (folderTmp) fs.rmSync(folderTmp, { recursive: true, force: true });
    throw e;
  } finally {
    lepasKunci();
  }
}

type KonteksCadangan = {
  opsi: OpsiCadangan;
  saat: Date;
  aturan: AturanSimpan;
  tujuan: string;
  folderTmp: string;
  stempel: string;
  statusSumber: Awaited<ReturnType<typeof statusMigrasi>>;
  jurnal: EntriJurnal[];
  sumber: string;
};

async function lanjutCadangan(c: KonteksCadangan): Promise<HasilCadangan> {
  const { opsi, saat, aturan, tujuan, folderTmp, stempel } = c;
  const salinan = path.join(folderTmp, "sawala.db");

  // 3. Periksa salinan (lewat ATTACH agar berkasnya tidak tertahan di Windows).
  const { pelanggaran, baris, dirujuk, st } = await denganBerkasTerlampir({ salinan }, async (k) => {
    const baris = await hitungBarisTabel(k, "salinan");
    return {
      pelanggaran: await periksaIntegritasDb(k, "salinan"),
      baris,
      st: await statusMigrasi(k, c.jurnal, "salinan"),
      dirujuk: "lampiran" in baris ? (await satuNilai(k, "select berkas from salinan.lampiran where dihapus_pada is null")).map(String) : [],
    };
  });

  // 4. Foto sesudah DB; hard link dari snapshot terverifikasi sebelumnya bila sama.
  const sebelum = daftarSnapshotCadangan(tujuan).filter(terverifikasi).at(-1) ?? null;
  const warisan = new Map((sebelum?.manifest?.berkas.daftar ?? []).map((d) => [d.kunci, d]));
  const akarFoto = path.resolve(opsi.berkasDir);
  const daftar: ManifestCadangan["berkas"]["daftar"] = [];
  let baru = 0;
  for (const kunci of daftarFoto(akarFoto)) {
    const asal = jalurKunci(akarFoto, kunci);
    const ke = jalurKunci(path.join(folderTmp, "berkas"), kunci);
    fs.mkdirSync(path.dirname(ke), { recursive: true });
    const byte = fs.statSync(asal).size;
    const lama = warisan.get(kunci);
    const jalurLama = sebelum && lama ? jalurKunci(path.join(sebelum.folder, "berkas"), kunci) : null;
    let ditaut = false;
    if (lama && jalurLama && lama.byte === byte && fs.existsSync(jalurLama)) {
      try {
        fs.linkSync(jalurLama, ke);
        ditaut = true;
      } catch {
        /* EXDEV/EPERM: salin */
      }
    }
    if (!ditaut) {
      fs.copyFileSync(asal, ke, fs.constants.COPYFILE_EXCL);
      baru++;
    }
    daftar.push({ kunci, byte, sha256: ditaut && lama ? lama.sha256 : await sha256BerkasCadangan(ke) });
  }
  const adaFoto = new Set(daftar.map((d) => d.kunci));
  const foto_hilang = [...new Set(dirujuk.filter((b) => !adaFoto.has(b)))].sort();

  // 5. gzip + sha256.
  const gz = path.join(folderTmp, NAMA_DB_GZ);
  const byteAsli = fs.statSync(salinan).size;
  await pipeline(fs.createReadStream(salinan), zlib.createGzip(), fs.createWriteStream(gz, { flags: "wx" }));
  fs.rmSync(salinan);
  const shaDb = await sha256BerkasCadangan(gz);

  // 6. Penurunan tajam dibanding snapshot terverifikasi terakhir (A-2).
  const catatan: string[] = [];
  if (sebelum?.manifest) {
    for (const t of TABEL_INTI_CURIGA) {
      const lama = sebelum.manifest.baris?.[t] ?? 0;
      const kini = baris[t] ?? 0;
      if (lama > 0 && (kini === 0 || kini < lama * 0.5)) catatan.push(`${t}: ${lama} → ${kini}`);
    }
  }
  const integritas = pelanggaran.length === 0 ? "ok" : "gagal";
  const diterima = catatan.length > 0 && !!opsi.terimaTurun;
  const curiga = catatan.length > 0 && !diterima;

  const manifest: ManifestCadangan = {
    versi: 1,
    stempel,
    dibuat_wib: wibDariStempel(stempel),
    dibuat_ms: saat.getTime(),
    sumber: samarkanUrl(urlBerkasDb(c.sumber)),
    alasan: opsi.alasan?.trim() || null,
    integritas,
    ...(pelanggaran.length ? { pelanggaran } : {}),
    ...(curiga ? { curiga: true, catatan } : {}),
    ...(diterima ? { turun_diterima: catatan } : {}),
    migrasi: { jumlah: st.jumlah, terakhir_tag: st.terakhir_tag ?? "tidak-dikenal", terakhir_when: st.terakhir_when ?? 0 },
    db: { berkas: NAMA_DB_GZ, byte: fs.statSync(gz).size, byte_asli: byteAsli, sha256: shaDb },
    berkas: { jumlah: daftar.length, daftar },
    foto_hilang,
    baris,
  };
  fs.writeFileSync(path.join(folderTmp, BERKAS_MANIFEST), JSON.stringify(manifest, null, 2), { flag: "wx" });
  ketatkanIzin(folderTmp);
  const folder = path.join(tujuan, `sawala-${stempel}`);
  fs.renameSync(folderTmp, folder);

  // 7. Rotasi (hanya putaran yang sehat) dan terakhir.json.
  const ok = integritas === "ok" && !curiga;
  const dihapus: string[] = [];
  if (ok && opsi.rotasi !== false) {
    const semua = daftarSnapshotCadangan(tujuan).filter(terverifikasi);
    const disimpan = new Set(pilihSimpan(semua.map((s) => s.stempel), aturan));
    for (const s of semua) {
      if (disimpan.has(s.stempel) || s.stempel === stempel) continue;
      if (s.manifest?.alasan && saat.getTime() - (s.manifest.dibuat_ms ?? 0) < UMUR_LABEL_DIPERTAHANKAN_MS) continue;
      fs.rmSync(s.folder, { recursive: true, force: true });
      dihapus.push(s.nama);
    }
  }
  const terakhir = { stempel, dibuat_wib: manifest.dibuat_wib, waktu_ms: manifest.dibuat_ms, ok, folder: path.basename(folder) };
  const jalurTerakhir = path.join(tujuan, BERKAS_TERAKHIR);
  fs.writeFileSync(`${jalurTerakhir}.tmp`, JSON.stringify(terakhir, null, 2));
  fs.renameSync(`${jalurTerakhir}.tmp`, jalurTerakhir);

  const bagian = [
    `${ok ? "Cadangan OK" : "Cadangan BERMASALAH"} ${manifest.dibuat_wib} WIB`,
    `DB ${formatMb(manifest.db.byte)}`,
    `${daftar.length} foto (${baru} baru)`,
    opsi.rotasi === false || !ok ? "tanpa rotasi" : `simpan ${aturan.harian}/${aturan.mingguan}/${aturan.bulanan}${dihapus.length ? `, ${dihapus.length} dihapus` : ""}`,
  ];
  if (integritas === "gagal") bagian.push(`integritas gagal (${pelanggaran.length} pelanggaran, lihat manifest.json)`);
  if (curiga) bagian.push(`jumlah baris turun tajam: ${catatan.join("; ")} (bila memang disengaja, mis. sesudah pulih dari snapshot lama: ulangi dengan --terima-turun)`);
  if (diterima) bagian.push(`penurunan diterima sebagai patokan baru: ${catatan.join("; ")}`);
  if (foto_hilang.length) bagian.push(`${foto_hilang.length} foto dirujuk tetapi tidak ada`);
  return { ok, folder, manifest, dihapus, ringkasan: bagian.join(" · "), peringatan: peringatanLetakCadangan(c.sumber, tujuan) };
}

// ---------------------------------------------------------------------------
// Status untuk /admin
// ---------------------------------------------------------------------------

export async function bacaStatusCadangan(tujuan: string | null | undefined): Promise<StatusCadangan> {
  if (!tujuan) return null;
  try {
    const t = JSON.parse(await fs.promises.readFile(/*turbopackIgnore: true*/ path.join(path.resolve(tujuan), BERKAS_TERAKHIR), "utf8")) as Record<string, unknown>;
    if (typeof t.stempel !== "string" || typeof t.dibuat_wib !== "string" || typeof t.waktu_ms !== "number" || typeof t.ok !== "boolean") return null;
    return { stempel: t.stempel, dibuat_wib: t.dibuat_wib, waktu_ms: t.waktu_ms, ok: t.ok, jenis_url: jenisUrlDbAplikasi() };
  } catch {
    return null;
  }
}
