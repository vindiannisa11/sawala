/**
 * Sisi mesin sel oracle keluarga PR, Dashboard F109:F124, H120 dan tabel sensitivitas I108:M119 (dipakai
 * uji/kecocokan/proyeksi.test.ts dan laporan.test.ts).
 */
import { bulat, type DataHitung } from "@/inti/hitung";
import type { DataTanaman, HasilTanaman } from "@/modul/tanaman/hitung";
import { nomorKolom, pecahAlamat, type NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

export const KODE_PR = ["PR-1", "PR-2", "PR-3", "PR-4", "PR-5", "PR-6", "PR-7", "PR-8", "PR-9", "PR-10", "PR-11"];

const KOSONG: NilaiSel = { t: "kosong" };
const STRIP: NilaiSel = { t: "teks", v: "-" };
const angka = (v: number | null | undefined): NilaiSel => (v == null ? KOSONG : { t: "angka", v });
const angkaAtauStrip = (v: number | null | undefined): NilaiSel => (v == null ? STRIP : { t: "angka", v });

/** TEXT(x, "0.0") dengan lokal id-ID: bilangan bulat (ROUND), paling sedikit dua digit, ribuan dipisah titik. */
export function teksNolTitikNolIdId(x: number): string {
  const n = bulat(x);
  const digit = String(Math.abs(n)).padStart(2, "0");
  const berkelompok = digit.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}${berkelompok}`;
}

/** Angka mentah yang disambung dengan & di Excel (format General); hanya bilangan bulat yang didukung peta ini. */
function teksUmum(x: number): string {
  if (!Number.isInteger(x)) throw new Error(`Peta H120 perlu diperluas untuk harga acuan pecahan (${x}).`);
  return String(x);
}

/** Sisi mesin untuk satu sel PR (Dashboard); null bila sel tidak dikenal peta ini. */
export function nilaiMesinPr(sel: string, h: HasilTanaman, hargaAcuan: number | null): NilaiSel | null {
  const p = h.proyeksi;
  const kl = h.kelayakan;
  const adaVolume = p.produktivitas_ton_ha != null;
  const adaPenerimaan = adaVolume && p.harga_jual_per_kg != null;
  switch (sel) {
    case "F109":
      return angka(kl.luas_ha);
    case "F111":
      return adaVolume ? angka(p.volume_kg) : STRIP;
    case "F113":
      return adaPenerimaan ? angka(p.penerimaan) : STRIP;
    case "F114":
      return angka(kl.perkiraan_biaya);
    case "F115":
      return angka(p.biaya_umum_musim);
    case "F116":
      return angka(p.penyusutan);
    case "F117":
      return adaPenerimaan ? angka(p.laba) : STRIP;
    case "F118":
      return angkaAtauStrip(p.margin);
    case "F119":
      return angkaAtauStrip(p.rc);
    case "F120":
      return angkaAtauStrip(p.biaya_pokok_per_kg);
    case "F121":
      return angkaAtauStrip(p.impas_produktivitas_ton_ha);
    case "F122":
      return adaPenerimaan ? angka(p.bagian_pengelola) : STRIP;
    case "F123":
      return adaPenerimaan ? angka(p.bagian_pemodal) : STRIP;
    case "F124":
      return angkaAtauStrip(p.balik_modal_musim);
    case "H120": {
      if (hargaAcuan == null) return null;
      const impas = p.impas_produktivitas_ton_ha == null ? "-" : teksNolTitikNolIdId(p.impas_produktivitas_ton_ha);
      return {
        t: "teks",
        v: `Dalam juta rupiah. Titik impas pada harga acuan Rp${teksUmum(hargaAcuan)}/kg: ${impas} ton/ha. Hijau = untung, merah = rugi.`,
      };
    }
  }
  const { kolom, baris } = pecahAlamat(sel);
  const i = baris - 108;
  const j = nomorKolom(kolom) - nomorKolom("I");
  if (i < 0 || i > 11 || j < 0 || j > 4) return null;
  return angka(p.sensitivitas.laba[i]?.[j]);
}

/** Harga jual acuan musim berjalan (parameter_tanam). */
export function hargaAcuanMusimBerjalan(data: DataHitung, tanaman: DataTanaman): number | null {
  return tanaman.parameter_tanam.find((x) => x.siklus_id === data.pengaturan.siklus_berjalan_id)?.harga_jual_acuan_per_kg ?? null;
}

export const PETA_PR: PetaKeluarga = {
  keluarga: "PR",
  kode: KODE_PR,
  nilai(j, s) {
    const v = s.tab === "Dashboard" ? nilaiMesinPr(s.sel, j.tanaman, hargaAcuanMusimBerjalan(j.data.inti, j.data.tanaman)) : null;
    if (!v) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta PR.`);
    return v;
  },
};
