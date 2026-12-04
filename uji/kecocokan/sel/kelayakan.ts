/** Sisi mesin sel oracle keluarga KL, Dashboard F86:F92 (dipakai uji/kecocokan/kelayakan.test.ts dan laporan.test.ts). */
import type { HasilKelayakan } from "@/modul/tanaman/hitung";
import type { NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

export const KODE_KL = ["KL-1", "KL-2", "KL-3", "KL-4", "KL-5", "KL-6"];

const KOSONG: NilaiSel = { t: "kosong" };
const angka = (v: number | null | undefined): NilaiSel => (v == null ? KOSONG : { t: "angka", v });

/** Sisi mesin untuk satu sel KL (Dashboard); null bila sel tidak dikenal peta ini. */
export function nilaiMesinKl(sel: string, h: HasilKelayakan): NilaiSel | null {
  switch (sel) {
    case "F86":
      return angka(h.luas_ha);
    case "F87":
      return angka(h.perkiraan_biaya);
    case "F88":
      return angka(h.biaya_per_ha);
    case "F90":
      return angka(h.impas_volume_kg);
    case "F91":
      return angka(h.impas_produktivitas_ton_ha);
    case "F92":
      return angka(h.rc_realisasi);
  }
  return null;
}

export const PETA_KL: PetaKeluarga = {
  keluarga: "KL",
  kode: KODE_KL,
  nilai(j, s) {
    const v = s.tab === "Dashboard" ? nilaiMesinKl(s.sel, j.tanaman.kelayakan) : null;
    if (!v) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta KL.`);
    return v;
  },
};
