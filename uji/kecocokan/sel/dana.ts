/**
 * Sisi mesin sel oracle keluarga DO (dipakai uji/kecocokan/dana.test.ts dan laporan.test.ts).
 *
 * - DO-1 K53 diterima; DO-2 K54 dibelanjakan; DO-3 K57 sisa, K60 talangan.
 * - DO-5 E10, G16 sisa_bersih (Σ G − talangan); E46 sisa_kiriman (Σ G tanpa talangan; rumusnya tidak memotong M5).
 * - DO-6 K55 belanja_kebun, K56 belanja_pribadi; DO-7 K58; DO-8 K59; DO-9 I16.
 * - DO-10 baris 195..202 = per_minggu[0..7]: B minggu, C kebun, D pribadi, E persen_pribadi, F label Excel status
 *   (kosong bila null). Baris 203 = Σ per_minggu (SUM(C195:C202)), E203 = D ÷ (C + D).
 */
import { label, type HasilDana } from "@/inti/hitung";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { JalurMesin, SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

/** Sisi mesin PETA_SEL untuk kode DO (diisi di sini, bukan di peta-sel.ts). */
export const MESIN_DO: Record<string, JalurMesin> = {
  "DO-1": { modul: "inti", jalur: "dana.diterima" },
  "DO-2": { modul: "inti", jalur: "dana.dibelanjakan" },
  "DO-3": { modul: "inti", jalur: "dana.sisa, dana.talangan" },
  "DO-5": { modul: "inti", jalur: "dana.sisa_bersih, dana.sisa_kiriman" },
  "DO-6": { modul: "inti", jalur: "dana.belanja_kebun, dana.belanja_pribadi" },
  "DO-7": { modul: "inti", jalur: "dana.laju_per_hari" },
  "DO-8": { modul: "inti", jalur: "dana.perkiraan_cukup_hari" },
  "DO-9": { modul: "inti", jalur: "dana.persen_terpakai" },
  "DO-10": { modul: "inti", jalur: "dana.per_minggu" },
};
export const KODE_DO = Object.keys(MESIN_DO);

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const angkaAtauKosong = (v: number | null): NilaiSel => (v == null ? KOSONG : angka(v));
const teks = (v: string | null | undefined): NilaiSel => (v == null || v === "" ? KOSONG : { t: "teks", v });

function pisahSel(sel: string): { kolom: string; baris: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(sel);
  if (!m) throw new Error(`Alamat sel tidak sah: ${sel}`);
  return { kolom: m[1], baris: Number(m[2]) };
}

/** Nilai mesin untuk satu sel peta DO. Galat bila sel tidak dikenal, supaya tidak ada sel yang terlewat diam-diam. */
export function nilaiMesinDo(h: HasilDana, s: SelPeta): NilaiSel {
  if (s.tab !== "Dashboard") throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta DO.`);
  const tetap: Record<string, number | null> = {
    K53: h.diterima,
    K54: h.dibelanjakan,
    K57: h.sisa,
    K60: h.talangan,
    E10: h.sisa_bersih,
    G16: h.sisa_bersih,
    E46: h.sisa_kiriman,
    K55: h.belanja_kebun,
    K56: h.belanja_pribadi,
    K58: h.laju_per_hari,
    K59: h.perkiraan_cukup_hari,
    I16: h.persen_terpakai,
  };
  if (s.sel in tetap) return angkaAtauKosong(tetap[s.sel]);

  const { kolom, baris } = pisahSel(s.sel);
  if (baris === 203) {
    const kebun = h.per_minggu.reduce((x, m) => x + m.kebun, 0);
    const pribadi = h.per_minggu.reduce((x, m) => x + m.pribadi, 0);
    if (kolom === "C") return angka(kebun);
    if (kolom === "D") return angka(pribadi);
    if (kolom === "E") return kebun + pribadi === 0 ? KOSONG : angka(pribadi / (kebun + pribadi));
  }
  if (baris >= 195 && baris <= 202) {
    const m = h.per_minggu[baris - 195];
    if (!m) return KOSONG;
    switch (kolom) {
      case "B":
        return { t: "tanggal", v: m.minggu };
      case "C":
        return angka(m.kebun);
      case "D":
        return angka(m.pribadi);
      case "E":
        return angkaAtauKosong(m.persen_pribadi);
      case "F":
        return teks(m.status == null ? null : label("status_jatah", m.status, "excel"));
    }
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta DO.`);
}

export const PETA_DO: PetaKeluarga = { keluarga: "DO", kode: KODE_DO, nilai: (j, s) => nilaiMesinDo(j.inti.dana, s) };
