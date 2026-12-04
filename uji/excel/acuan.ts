/**
 * Oracle paritas: nilai tersimpan (cache) setiap sel berumus di empat tab laporan workbook, dibaca saat uji berjalan.
 *
 * Tidak ada angka kebun yang disimpan di repo: semua nilai acuan datang dari workbook (lihat lokasi.ts). Peta sel
 * ke aturan ada di peta-sel.ts (alamat dan label saja).
 *
 * Nilai yang bergantung pada TODAY() hanya sah untuk hariIni = 2026-12-02 (HARI_INI_WORKBOOK), tanggal workbook
 * terakhir dihitung dan disimpan.
 */
import { muatBuku, lembar, setiapSel, selBerumus, nilaiHasil, type NilaiSel } from "./buku";

export const TAB_ACUAN = ["Dashboard", "Analisis Lahan", "Neraca & Stok Saprodi", "Anggaran vs Realisasi"] as const;
export type TabAcuan = (typeof TAB_ACUAN)[number];

export type SelAcuan = {
  tab: TabAcuan;
  sel: string;
  /** Nilai tersimpan Excel. Teks kosong ("") dinormalkan menjadi kosong. */
  nilai: NilaiSel;
  /** Teks rumus (untuk pesan galat dan pemeriksaan kelengkapan peta). */
  rumus: string;
};

/** Kunci peta: "Tab!Sel", misalnya "Dashboard!B6". */
export function kunciSel(tab: string, sel: string): string {
  return `${tab}!${sel}`;
}

/** Semua sel berumus (bukan sel gabungan) di empat tab acuan, beserta nilai tersimpannya. */
export async function bacaAcuan(jalur: string): Promise<Map<string, SelAcuan>> {
  const buku = await muatBuku(jalur);
  const hasil = new Map<string, SelAcuan>();
  for (const tab of TAB_ACUAN) {
    const ws = lembar(buku, tab);
    setiapSel(ws, (alamat, sel) => {
      if (!selBerumus(sel)) return;
      hasil.set(kunciSel(tab, alamat), { tab, sel: alamat, nilai: nilaiHasil(sel), rumus: sel.formula ?? "" });
    });
  }
  return hasil;
}

/** Nilai satu sel acuan; galat bila sel itu bukan sel berumus di tab acuan. */
export function nilaiAcuan(acuan: Map<string, SelAcuan>, tab: TabAcuan, sel: string): NilaiSel {
  const s = acuan.get(kunciSel(tab, sel));
  if (!s) throw new Error(`Sel acuan ${tab}!${sel} tidak berumus atau tidak ada.`);
  return s.nilai;
}

/** Nilai sel acuan sebagai angka (galat bila bukan angka). */
export function angkaAcuan(acuan: Map<string, SelAcuan>, tab: TabAcuan, sel: string): number {
  const n = nilaiAcuan(acuan, tab, sel);
  if (n.t !== "angka") throw new Error(`Sel acuan ${tab}!${sel} bukan angka (${n.t}).`);
  return n.v;
}
