/**
 * Penyimpanan berkas lampiran (foto nota dan foto kegiatan, Tahap 2 §6.1). Hanya di server.
 *
 * - Penyimpanan lewat antarmuka `PenyimpananBerkas` (rancangan Tahap 6 D-7, `penyimpanan.ts`); kini hanya lokal:
 *   akar SAWALA_BERKAS_DIR, atau data/berkas di folder kerja, dibaca setiap kali dipakai (uji mengganti nilainya).
 * - Kunci: lampiran/<usaha_id>/<32 heks>.<ext>. Nama berkas dari HP tidak pernah dipakai.
 * - Jenis dari magic bytes (JPEG, PNG, WebP), paling besar 2 MB. Jenis dari klien tidak dipercaya.
 * - Penyimpanan lokal menulis ke *.tmp lalu menautkan, sehingga berkas tidak pernah setengah jadi.
 * - Setiap kunci diperiksa di SINI (pola + usaha_id = usaha konteks) sebelum menyentuh penyimpanan (kritik aman AB-16),
 *   dan penyimpanan lokal memeriksa lagi bahwa jalurnya tetap di dalam akar.
 * - Berkas yang ditulis di dalam transaksi dicatat per transaksi sebagai KUNCI (catatan-ops T7); bila transaksi gagal,
 *   `dalamTransaksi` (data.ts) menghapusnya lagi (Kritik 16). Berkas lampiran yang dihapus lunak tetap disimpan.
 */
import { randomBytes } from "node:crypto";
import type { Konteks } from "./konteks";
import { GalatData, TidakDitemukan } from "./galat";
import { akarPenyimpananLokal, GalatKunciPenyimpanan, penyimpananAplikasi, type PenyimpananBerkas } from "./penyimpanan";

export const BATAS_FOTO_BYTE = 2 * 1024 * 1024;
/** Paling banyak foto per catatan (K-5). */
export const FOTO_PER_ENTRI = 3;

export type JenisGambar = { mime: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" };
export type BerkasTersimpan = { berkas: string; jenis_mime: JenisGambar["mime"]; ukuran: number };

/** Folder akar berkas lampiran lokal (mutlak). */
export function akarBerkas(): string {
  return akarPenyimpananLokal();
}

/** Jenis gambar dari magic bytes, atau null bila bukan JPEG/PNG/WebP. */
export function jenisGambar(b: Uint8Array): JenisGambar | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return { mime: "image/png", ext: "png" };
  }
  const ascii = (a: number, z: number) => String.fromCharCode(...b.subarray(a, z));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}

const POLA_USAHA = /^[A-Za-z0-9-]{1,100}$/;
const POLA_BERKAS = /^lampiran\/([A-Za-z0-9-]{1,100})\/[0-9a-f]{32}\.(jpg|png|webp)$/;

/** Kunci yang sudah diperiksa: pola baku dan milik usaha konteks; selain itu TidakDitemukan. */
function kunciAman(kx: Konteks, berkas: string): string {
  const m = POLA_BERKAS.exec(berkas);
  if (!m || m[1] !== kx.usaha_id) throw new TidakDitemukan("Berkas tidak ditemukan.");
  return berkas;
}

/** Penyimpanan aplikasi; kunci yang ditolak penyimpanan juga menjadi TidakDitemukan. */
async function denganPenyimpanan<R>(kerja: (p: PenyimpananBerkas) => Promise<R>): Promise<R> {
  const p = penyimpananAplikasi();
  try {
    return await kerja(p);
  } catch (e) {
    if (e instanceof GalatKunciPenyimpanan) throw new TidakDitemukan("Berkas tidak ditemukan.");
    throw e;
  }
}

async function bacaIsi(isi: Blob | Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  if (isi instanceof Uint8Array) return isi;
  if (isi instanceof ArrayBuffer) return new Uint8Array(isi);
  if (isi.size > BATAS_FOTO_BYTE) throw new GalatData("Foto terlalu besar (paling besar 2 MB).");
  return new Uint8Array(await isi.arrayBuffer());
}

// ---------------------------------------------------------------------------
// Berkas tertunda per transaksi (dibersihkan bila transaksi gagal)
// ---------------------------------------------------------------------------

type BerkasTertunda = { kunci: string; penyimpanan: PenyimpananBerkas };
const tertunda = new WeakMap<object, BerkasTertunda[]>();

function dalamTx(db: unknown): db is object {
  return typeof db === "object" && db !== null && typeof (db as { rollback?: unknown }).rollback === "function";
}

/** Mencatat kunci berkas yang baru ditulis di dalam transaksi `db`. Di luar transaksi tidak dicatat. */
export function catatBerkasTertunda(db: unknown, kunci: string, penyimpanan: PenyimpananBerkas = penyimpananAplikasi()) {
  if (!dalamTx(db)) return;
  tertunda.set(db, [...(tertunda.get(db) ?? []), { kunci, penyimpanan }]);
}

/** Memindahkan catatan berkas dari transaksi bersarang ke transaksi luarnya (savepoint yang berhasil). */
export function pindahkanBerkasTertunda(dari: object, ke: unknown) {
  const daftar = tertunda.get(dari);
  tertunda.delete(dari);
  if (daftar?.length && dalamTx(ke)) tertunda.set(ke, [...(tertunda.get(ke) ?? []), ...daftar]);
}

/** Transaksi berhasil: berkasnya dipertahankan. */
export function lupakanBerkasTertunda(db: object) {
  tertunda.delete(db);
}

/** Transaksi gagal: hapus semua berkas yang ditulis di dalamnya. Galat penghapusan diabaikan. */
export async function buangBerkasTertunda(db: object) {
  const daftar = tertunda.get(db) ?? [];
  tertunda.delete(db);
  await Promise.all(daftar.map((b) => b.penyimpanan.hapus(b.kunci).catch(() => undefined)));
}

// ---------------------------------------------------------------------------
// Simpan, baca, hapus
// ---------------------------------------------------------------------------

/**
 * Menyimpan satu foto untuk usaha konteks. Mengembalikan kunci (untuk `lampiran.berkas`), jenis, dan ukuran.
 * Bila dipanggil dengan konteks transaksi, berkas dihapus lagi saat transaksi itu gagal.
 */
export async function simpanBerkasLampiran(kx: Konteks, isi: Blob | Uint8Array | ArrayBuffer): Promise<BerkasTersimpan> {
  if (!POLA_USAHA.test(kx.usaha_id)) throw new GalatData("Kebun tidak sah.");
  const b = await bacaIsi(isi);
  if (b.length === 0) throw new GalatData("Foto kosong.");
  if (b.length > BATAS_FOTO_BYTE) throw new GalatData("Foto terlalu besar (paling besar 2 MB).");
  const jenis = jenisGambar(b);
  if (!jenis) throw new GalatData("Berkas bukan foto (JPG, PNG, atau WebP).");
  const berkas = kunciAman(kx, `lampiran/${kx.usaha_id}/${randomBytes(16).toString("hex")}.${jenis.ext}`);
  const penyimpanan = penyimpananAplikasi();
  await penyimpanan.tulis(berkas, b, jenis.mime);
  catatBerkasTertunda(kx.db, berkas, penyimpanan);
  return { berkas, jenis_mime: jenis.mime, ukuran: b.length };
}

/** Isi berkas lampiran milik usaha konteks. Kunci usaha lain, kunci rusak, atau berkas hilang: TidakDitemukan. */
export async function bacaBerkasLampiran(kx: Konteks, berkas: string): Promise<Uint8Array> {
  const kunci = kunciAman(kx, berkas);
  const isi = await denganPenyimpanan((p) => p.baca(kunci));
  if (!isi) throw new TidakDitemukan("Berkas tidak ditemukan.");
  return isi;
}

/** Menghapus berkas lampiran milik usaha konteks (pembersihan). Berkas yang tidak ada diabaikan. */
export async function hapusBerkasLampiran(kx: Konteks, berkas: string): Promise<void> {
  const kunci = kunciAman(kx, berkas);
  await denganPenyimpanan((p) => p.hapus(kunci));
}
