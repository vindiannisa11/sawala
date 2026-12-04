/**
 * Penulis laporan uji kecocokan (Markdown, bahasa Indonesia). HANYA kode uji.
 *
 * Laporan memuat angka kebun dari workbook, jadi hanya ditulis bila diminta lewat variabel lingkungan
 * `SAWALA_TULIS_LAPORAN` (jalur berkas), dan jalur itu harus di luar folder repo, supaya angka kebun tidak ikut
 * tercatat di git. Tanpa variabel itu tidak ada berkas yang ditulis.
 */
import fs from "node:fs";
import path from "node:path";

const AKAR_REPO = path.resolve(import.meta.dirname, "..", "..");

/** Jalur tujuan laporan, atau null bila tidak diminta. Galat bila jalurnya di dalam repo. */
export function jalurLaporanUji(): string | null {
  const env = process.env.SAWALA_TULIS_LAPORAN?.trim();
  if (!env) return null;
  const tujuan = path.resolve(env);
  const rel = path.relative(AKAR_REPO, tujuan);
  if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
    throw new Error(`SAWALA_TULIS_LAPORAN menunjuk ke dalam repo (${tujuan}); laporan memuat angka kebun, tulis di luar repo.`);
  }
  return tujuan;
}

/** Menulis laporan bila diminta; mengembalikan jalur yang ditulis, atau null. */
export function tulisLaporanUji(isi: string): string | null {
  const tujuan = jalurLaporanUji();
  if (!tujuan) return null;
  fs.mkdirSync(path.dirname(tujuan), { recursive: true });
  fs.writeFileSync(tujuan, isi.replace(/\r\n/g, "\n"), "utf8");
  return tujuan;
}
