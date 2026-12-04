/**
 * Sisi mesin sel oracle PL-20 … PL-27 kelayakan per lahan (dipakai uji/kecocokan/kelayakan-unit.test.ts dan
 * laporan.test.ts).
 *
 * - Kolom C sampai H = lahan aktif ke-1 sampai ke-6 (unit_aktif menurut urutan); kolom tanpa lahan dibandingkan
 *   sebagai kosong. Baris 104 = kode lahan (AL C19).
 * - Sel parameter: C8 = harga jual acuan dan C9 = produktivitas acuan dan C16 = harga jual proyeksi (parameter_tanam
 *   musim berjalan, dipakai mesin lewat HasilProyeksi), C15 = maks(1, n) = IndeksHitung.n.
 * - Sel bersyarat Excel ("" bila N(x)=0) dibandingkan sebagai kosong bila mesin memberi null.
 */
import type { DataHitung, KonteksHitung } from "@/inti/hitung";
import type { DataTanaman, HasilTanaman, KelayakanUnit } from "@/modul/tanaman/hitung";
import { nomorKolom, pecahAlamat, type NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

export const KODE_PL_KELAYAKAN = ["PL-20", "PL-21", "PL-22", "PL-23", "PL-24", "PL-25", "PL-26", "PL-27"];

const KOSONG: NilaiSel = { t: "kosong" };
const angka = (v: number | null | undefined): NilaiSel => (v == null ? KOSONG : { t: "angka", v });

export type JalanPl = { k: KonteksHitung; h: HasilTanaman; data: DataHitung; tanaman: DataTanaman };

function barisUnit(u: KelayakanUnit, baris: number): number | null | undefined {
  switch (baris) {
    case 105:
      return u.rencana_musim;
    case 106:
      return u.bagian_rencana_persiapan;
    case 107:
      return u.bagian_sewa;
    case 108:
      return u.rencana_biaya;
    case 109:
      return u.pos_dilewati;
    case 110:
      return u.realisasi_biaya;
    case 111:
      return u.realisasi_per_rencana;
    case 112:
      return u.estimasi_hasil_kg;
    case 113:
      return u.titik_impas.volume_kg;
    case 114:
      return u.titik_impas.produktivitas_ton_ha;
    case 115:
      return u.titik_impas.rasio_aman;
    case 116:
      return u.estimasi.penerimaan;
    case 117:
      return u.estimasi.laba;
    case 118:
      return u.estimasi.biaya_pokok_per_kg;
    case 119:
      return u.estimasi.rc;
  }
  return undefined;
}

/** Sisi mesin untuk satu sel PL-20..27 (Analisis Lahan); null bila sel tidak dikenal peta ini. */
export function nilaiMesinPlKelayakan(sel: string, j: JalanPl): NilaiSel | null {
  const param = j.tanaman.parameter_tanam.find((x) => x.siklus_id === j.data.pengaturan.siklus_berjalan_id);
  switch (sel) {
    case "C8":
      return angka(param?.harga_jual_acuan_per_kg);
    case "C9":
      return angka(j.h.proyeksi.produktivitas_ton_ha);
    case "C15":
      return angka(j.k.ix.n);
    case "C16":
      return angka(j.h.proyeksi.harga_jual_per_kg);
  }
  const { kolom, baris } = pecahAlamat(sel);
  const i = nomorKolom(kolom) - nomorKolom("C");
  if (i < 0 || i > 5 || baris < 104 || baris > 119) return null;
  const u = j.h.kelayakan_unit.unit[i];
  if (!u) return KOSONG;
  if (baris === 104) {
    const unit = j.data.unit.find((x) => x.id === u.unit_id);
    return unit ? { t: "teks", v: unit.kode } : null;
  }
  const v = barisUnit(u, baris);
  return v === undefined ? null : angka(v);
}

export const PETA_PL_KELAYAKAN: PetaKeluarga = {
  keluarga: "PL kelayakan",
  kode: KODE_PL_KELAYAKAN,
  nilai(j, s) {
    const v =
      s.tab === "Analisis Lahan"
        ? nilaiMesinPlKelayakan(s.sel, { k: j.k, h: j.tanaman, data: j.data.inti, tanaman: j.data.tanaman })
        : null;
    if (!v) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta PL kelayakan.`);
    return v;
  },
};
