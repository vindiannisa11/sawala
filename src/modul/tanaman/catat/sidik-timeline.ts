/**
 * Sidik timeline satu musim (rancangan Tahap 5 §4.2; keputusan kritik ux W-3): mengikat "Ganti" pada Pakai templat
 * dan Salin dari musim lain dengan baris timeline yang dilihat pengguna saat lembar dibuka.
 *
 * sidik = 16 heksa pertama sha256 atas baris timeline HIDUP musim itu, diurutkan menurut id, masing-masing
 * "{id}:{diubah_pada}", dipisah "|". Halaman (`M/tampil/muat.ts`, `DtoTimeline.sidik`) dan perintah (`terapkanTemplat`,
 * `salinTimeline`, di dalam `tkx`) memanggil fungsi yang sama; bila berbeda, timeline berubah sejak halaman dibuka.
 * Musim tanpa baris tetap punya sidik (sha dari teks kosong).
 *
 * Hanya server (`node:crypto`, lapisan akses); komponen klien tidak mengimpor berkas ini.
 */
import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import * as A from "../../../inti/akses";
import { timeline } from "../skema";

/** Bentuk sidik yang diterima isian perintah. */
export const POLA_SIDIK_TIMELINE = /^[0-9a-f]{16}$/;

/** Sidik dari pasangan (id, diubah_pada) baris hidup. Fungsi murni; urutan masukan tidak berpengaruh. */
export function sidikDariBaris(baris: readonly { id: string; diubah_pada: string }[]): string {
  const isi = [...baris]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((b) => `${b.id}:${b.diubah_pada}`)
    .join("|");
  return createHash("sha256").update(isi, "utf8").digest("hex").slice(0, 16);
}

/** Sidik timeline musim `siklus_id` milik kebun konteks (baris hidup saja, lewat `A.daftar`). */
export async function sidikTimeline(kx: A.Konteks, siklus_id: string): Promise<string> {
  const baris = await A.daftar(kx, timeline, { saring: eq(timeline.siklus_id, siklus_id) });
  return sidikDariBaris(baris.map((b) => ({ id: b.id, diubah_pada: b.diubah_pada })));
}
