/**
 * Sisi mesin sel oracle keluarga LB (dipakai uji/kecocokan/laba.test.ts dan laporan.test.ts).
 *
 * Baris 65 + i = musim produksi ke-i:
 * - Dashboard B65:B67 = nama musim (LB-1, label baris).
 * - G = LB-1 penerimaan_bersih; H = LB-2 bu_langsung; I = LB-3 beban_persiapan; J = LB-4 bagian_sewa;
 *   K = LB-5 laba_usahatani; L = LB-6 panen_kg; M = LB-6 biaya_pokok_per_kg (kosong bila null).
 * - Baris 69 = HasilLaba.total; M69 = (H69 + I69 + J69) ÷ L69, kosong bila panen total 0 (rumus Excel yang sama).
 * - K70 = −biaya_umum_total; K71 = LB-7 laba_bersih_kebun.
 * - Bagi Hasil E76:E78 = LB-5 bila musim ditutup, selain itu kosong; E80 = Σ LB-5 musim ditutup.
 */
import { jumlahDari, type HasilLaba, type KonteksHitung } from "@/inti/hitung";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_LB = ["LB-1", "LB-2", "LB-3", "LB-4", "LB-5", "LB-6", "LB-7"];
const BARIS_MUSIM_PERTAMA = 65;
const BARIS_BAGI_HASIL_PERTAMA = 76;

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const angkaAtauKosong = (v: number | null): NilaiSel => (v == null ? KOSONG : angka(v));

export function nilaiMesinLb(k: KonteksHitung, h: HasilLaba, s: SelPeta): NilaiSel {
  if (s.tab !== "Dashboard") throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta LB.`);
  const [, kolom, b] = /^([A-Z]+)(\d+)$/.exec(s.sel)!;
  const baris = Number(b);
  if (baris === 69) {
    const t = h.total;
    switch (kolom) {
      case "G":
        return angka(t.penerimaan_bersih);
      case "H":
        return angka(t.bu_langsung);
      case "I":
        return angka(t.beban_persiapan);
      case "J":
        return angka(t.bagian_sewa);
      case "K":
        return angka(t.laba_usahatani);
      case "L":
        return angka(t.panen_kg);
      case "M":
        return t.panen_kg > 0 ? angka((t.bu_langsung + t.beban_persiapan + t.bagian_sewa) / t.panen_kg) : KOSONG;
    }
  }
  if (s.sel === "K70") return angka(-h.biaya_umum_total);
  if (s.sel === "K71") return angka(h.laba_bersih_kebun);
  if (s.sel === "E80") return angka(jumlahDari(h.musim, (m) => (m.ditutup ? m.laba_usahatani : 0)));
  if (kolom === "E" && baris >= BARIS_BAGI_HASIL_PERTAMA) {
    const m = h.musim[baris - BARIS_BAGI_HASIL_PERTAMA];
    return m && m.ditutup ? angka(m.laba_usahatani) : KOSONG;
  }
  const m = h.musim[baris - BARIS_MUSIM_PERTAMA];
  if (!m) return KOSONG;
  switch (kolom) {
    case "B":
      return { t: "teks", v: k.ix.siklus.get(m.siklus_id)!.nama };
    case "G":
      return angka(m.penerimaan_bersih);
    case "H":
      return angka(m.bu_langsung);
    case "I":
      return angka(m.beban_persiapan);
    case "J":
      return angka(m.bagian_sewa);
    case "K":
      return angka(m.laba_usahatani);
    case "L":
      return angka(m.panen_kg);
    case "M":
      return angkaAtauKosong(m.biaya_pokok_per_kg);
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta LB.`);
}

export const PETA_LB: PetaKeluarga = { keluarga: "LB", kode: KODE_LB, nilai: (j, s) => nilaiMesinLb(j.k, j.inti.laba, s) };
