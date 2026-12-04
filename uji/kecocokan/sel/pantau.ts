/**
 * Sisi mesin sel oracle pantau lahan PL-1 … PL-8 (dipakai uji/kecocokan/pantau.test.ts dan laporan.test.ts).
 *
 * Kolom C sampai H Analisis Lahan = lahan ke-1 sampai ke-6 di Daftar J2:J7 yang luasnya terisi; kolom ke-i = unit
 * pantau ke-i (unit_aktif menurut urutan); kolom tanpa unit dibandingkan sebagai kosong. I21 = luas total.
 */
import type { DataHitung, Tanggal } from "@/inti/hitung";
import { labelTanaman, type DataTanaman, type HasilPantau, type PantauUnit } from "@/modul/tanaman/hitung";
import { nomorKolom, pecahAlamat, type NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

export const KODE_PL_PANTAU = ["PL-1", "PL-2", "PL-4", "PL-5", "PL-6", "PL-7", "PL-8"];

const KOSONG: NilaiSel = { t: "kosong" };
const angka = (v: number | null | undefined): NilaiSel => (v == null ? KOSONG : { t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });
const tanggal = (v: Tanggal): NilaiSel => ({ t: "tanggal", v });

/** Kepemilikan seperti teks Daftar K (tidak ada label inti untuk ini). */
const TEKS_KEPEMILIKAN = { milik: "Milik", sewa: "Sewa" } as const;

/** AL C25: label Excel; kode 'fase' memakai nama fase dari data, 'panen' nama fase bertanda panen bila ada. */
export function teksFase(u: PantauUnit, d: DataTanaman): string {
  const nama = u.fase.fase_id ? d.fase_tanam.find((f) => f.id === u.fase.fase_id)?.nama : undefined;
  if (u.fase.kode === "fase") return nama ?? "";
  if (u.fase.kode === "panen") return nama ?? labelTanaman("fase", "panen", "excel");
  return labelTanaman("fase", u.fase.kode, "excel");
}

/** AL C28: Excel menulis "sedang panen" dan "lewat" dengan huruf kecil. */
function selHariMenuju(u: PantauUnit): NilaiSel {
  switch (u.panen.status) {
    case "menuju_panen":
      return angka(u.panen.hari_menuju);
    case "sedang_panen":
      return teks("sedang panen");
    case "lewat":
      return teks("lewat");
    default:
      return KOSONG;
  }
}

/** Nilai mesin untuk satu sel PL; null bila sel tidak dikenal peta ini (uji gagal). */
export function nilaiMesinPantau(sel: string, h: HasilPantau, data: DataHitung, d: DataTanaman, luasTotal: number): NilaiSel | null {
  if (sel === "I21") return angka(luasTotal);
  const { kolom, baris } = pecahAlamat(sel);
  const i = nomorKolom(kolom) - nomorKolom("C");
  if (i < 0 || i > 5 || baris < 19 || baris > 33) return null;
  const u = h.unit[i];
  if (!u) return KOSONG;
  const unit = data.unit.find((x) => x.id === u.unit_id);
  if (!unit) return null;
  const kTerakhir = u.kegiatan_terakhir ? data.kegiatan.find((x) => x.id === u.kegiatan_terakhir?.kegiatan_id) : undefined;
  switch (baris) {
    case 19:
      return teks(unit.kode);
    case 20:
      return unit.kepemilikan ? teks(TEKS_KEPEMILIKAN[unit.kepemilikan]) : KOSONG;
    case 21:
      return angka(unit.ukuran);
    case 22:
      return angka(u.porsi_luas);
    case 23:
      return u.tanggal_tanam ? tanggal(u.tanggal_tanam) : teks("?");
    case 24:
      return angka(u.hst);
    case 25:
      return teks(teksFase(u, d));
    case 26:
      return u.panen.mulai ? tanggal(u.panen.mulai) : KOSONG;
    case 27:
      return u.panen.selesai ? tanggal(u.panen.selesai) : KOSONG;
    case 28:
      return selHariMenuju(u);
    case 29:
      return u.kegiatan_terakhir ? tanggal(u.kegiatan_terakhir.tanggal) : teks("-");
    case 30:
      if (!kTerakhir) return teks("-");
      return teks(`${kTerakhir.uraian ?? ""}${kTerakhir.kondisi ? ` · ${kTerakhir.kondisi}` : ""}`);
    case 31:
      return angka(u.orang_hok);
    case 32:
      return angka(u.orang_hok_per_1000);
    case 33:
      return angka(u.rencana_belum_selesai);
  }
  return null;
}

export const PETA_PL_PANTAU: PetaKeluarga = {
  keluarga: "PL pantau",
  kode: KODE_PL_PANTAU,
  nilai(j, s) {
    const v = s.tab === "Analisis Lahan" ? nilaiMesinPantau(s.sel, j.tanaman.pantau, j.data.inti, j.data.tanaman, j.k.ix.luas_total) : null;
    if (!v) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta PL pantau.`);
    return v;
  },
};
