/**
 * Sisi mesin sel oracle keluarga TK (dipakai uji/kecocokan/tenaga-kerja.test.ts dan laporan.test.ts).
 * Neraca D49:D55; Dashboard H128:L136 (TK-9), K137:K139, G18, I18, J18, J22. Teks J18 dan J22 disusun mengikuti
 * rumus Excel (tanggal dd/mm/yyyy, angka General id-ID).
 */
import { selisihHari, type DataHitung, type HasilTenagaKerja } from "@/inti/hitung";
import { pecahAlamat, type NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

/** Angka dirangkai ke teks oleh Excel (format General, id-ID): 15 angka penting, koma desimal. */
function teksUmumExcel(x: number): string {
  return String(Number(x.toPrecision(15))).replace(".", ",");
}

/** TEXT(tanggal, "dd/mm/yyyy"). */
function teksTanggal(t: string): string {
  const [y, m, d] = t.split("-");
  return `${d}/${m}/${y}`;
}

/** Dashboard J18 (TK-12, rumus Excel). */
function teksKasbon(h: HasilTenagaKerja, hariIni: string): string {
  if (h.kasbon.banyak === 0 || !h.kasbon.tertua) return "Tidak ada kasbon upah yang masih terbuka";
  const umur = selisihHari(h.kasbon.tertua, hariIni);
  return `${h.kasbon.banyak} kasbon terbuka, tertua sejak ${teksTanggal(h.kasbon.tertua)} (${umur} hari); ubah jadi Lunas bila pekerjaan selesai`;
}

/** Dashboard J22 (TK-3 dan TK-13, rumus Excel). */
function teksHariKerja(h: HasilTenagaKerja): string {
  return `${teksUmumExcel(h.orang_hok_tercatat)} orang-HOK tercatat dalam ${h.hari_kerja} hari kerja`;
}

const angka = (v: number | null): NilaiSel => (v == null ? { t: "kosong" } : { t: "angka", v });
const teks = (v: string | null | undefined): NilaiSel => (v ? { t: "teks", v } : { t: "kosong" });

/** Nilai mesin untuk satu sel TK; null bila sel tidak dikenal peta ini (uji gagal). */
export function nilaiMesinTk(tab: string, sel: string, h: HasilTenagaKerja, d: DataHitung, hariIni: string): NilaiSel | null {
  const { kolom, baris } = pecahAlamat(sel);
  if (tab === "Neraca & Stok Saprodi") {
    switch (sel) {
      case "D49":
        return h.awal_periode ? { t: "tanggal", v: h.awal_periode } : { t: "kosong" };
      case "D50":
        return angka(h.orang_hok_tercatat);
      case "D51":
        return angka(h.orang_hok_harian);
      case "D52":
        return angka(h.hok_dibayar_dalam_periode);
      case "D53":
        return angka(h.hok_dibayar_sebelum_periode);
      case "D54":
        return angka(h.belum_dibayar);
      case "D55":
        return angka(h.perkiraan_upah_belum_dicatat);
    }
    return null;
  }
  if (tab !== "Dashboard") return null;
  // TK-9: baris 128..136 = baris per_jenis ke-0..8 (urutan daftar jenis kegiatan).
  if (baris >= 128 && baris <= 136) {
    const b = h.per_jenis[baris - 128];
    if (kolom === "H") return teks(b ? d.jenis_kegiatan.find((j) => j.id === b.jenis_kegiatan_id)?.nama : null);
    if (kolom === "K") return b ? angka(b.orang_hok) : { t: "kosong" };
    // Excel IFERROR(...;0): porsi kosong (total 0) tampil 0.
    if (kolom === "L") return b ? angka(b.porsi ?? 0) : { t: "kosong" };
    return null;
  }
  switch (sel) {
    case "K137":
      return angka(h.total_per_jenis);
    case "K138":
      return angka(h.upah_per_orang_hok ?? 0); // Excel IFERROR → 0
    case "K139":
      return angka(h.olah_lahan_per_1000 ?? 0); // Excel IFERROR → 0
    case "G18":
      return angka(h.kasbon.jumlah);
    case "I18":
      return angka(h.kasbon.banyak);
    case "J18":
      return teks(teksKasbon(h, hariIni));
    case "J22":
      return teks(teksHariKerja(h));
  }
  return null;
}

export const PETA_TK: PetaKeluarga = {
  keluarga: "TK",
  kode: ["TK-2", "TK-3", "TK-4", "TK-5", "TK-6", "TK-7", "TK-8", "TK-9", "TK-10", "TK-11", "TK-12", "TK-13"],
  nilai(j, s) {
    const v = nilaiMesinTk(s.tab, s.sel, j.inti.tenaga_kerja, j.data.inti, j.k.opsi.hariIni);
    if (!v) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta TK.`);
    return v;
  },
};
