/**
 * Lokasi workbook acuan untuk uji kecocokan (paritas) mesin hitung.
 *
 * Workbook TIDAK masuk repo: berisi data kebun. Uji membacanya dari mesin pengembang saat uji berjalan.
 * - `SAWALA_EXCEL_ACUAN`: jalur workbook. Bawaan: berkas di folder Unduhan pemilik.
 * - `SAWALA_LEWATI_ACUAN=1`: bila workbook tidak ada, uji paritas dilewati (dengan peringatan di konsol).
 *   Tanpa ini, workbook yang hilang membuat uji GAGAL, supaya paritas tidak diam-diam tidak berjalan.
 *
 * Workbook dianggap tidak tepercaya: hanya dibaca sebagai data lewat exceljs (tanpa makro), dan hanya oleh kode uji.
 */
import { existsSync } from "node:fs";

export const JALUR_ACUAN_BAWAAN = "C:/Users/hp483/Downloads/Keuangan_Kebun_Gantar_2026-2027_rev021226_1.xlsx";

export const HARI_INI_WORKBOOK = "2026-12-02";

export function jalurAcuan(): string {
  const env = process.env.SAWALA_EXCEL_ACUAN?.trim();
  return env ? env : JALUR_ACUAN_BAWAAN;
}

export type StatusAcuan =
  | { ada: true; jalur: string }
  | { ada: false; jalur: string; lewati: boolean; pesan: string };

/** Memeriksa keberadaan workbook acuan dan keputusan lewati (tanpa efek samping). */
export function periksaAcuan(): StatusAcuan {
  const jalur = jalurAcuan();
  if (existsSync(jalur)) return { ada: true, jalur };
  const lewati = process.env.SAWALA_LEWATI_ACUAN === "1";
  const pesan =
    `Workbook acuan tidak ditemukan di "${jalur}". Uji kecocokan dengan Excel membutuhkannya. ` +
    `Atur SAWALA_EXCEL_ACUAN ke jalur workbook, atau atur SAWALA_LEWATI_ACUAN=1 untuk melewati uji ini secara sadar.`;
  return { ada: false, jalur, lewati, pesan };
}

/**
 * Dipanggil dari dalam sebuah uji (supaya keluaran konsol tampil di laporan vitest):
 * - workbook ada: tidak berbuat apa-apa;
 * - workbook hilang dan SAWALA_LEWATI_ACUAN=1: console.warn, uji paritas dilewati;
 * - workbook hilang tanpa SAWALA_LEWATI_ACUAN: galat dengan pesan berbahasa Indonesia (uji GAGAL).
 */
export function pastikanAcuan(status: StatusAcuan): void {
  if (status.ada) return;
  if (status.lewati) {
    console.warn(`PERINGATAN: uji kecocokan Excel TIDAK dijalankan (SAWALA_LEWATI_ACUAN=1). ${status.pesan}`);
    return;
  }
  throw new Error(status.pesan);
}
