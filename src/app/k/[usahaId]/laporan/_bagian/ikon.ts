/**
 * Ikon dan nada tiap laporan (§4.11): satu ikon per laporan; neraca memakai `penjualan`, kebutuhan dana memakai
 * `dana`. Dipakai indeks Laporan (`BarisMenu`) dan menu samping laptop (`ButirMenuSamping`).
 */
import type { KodeLaporan } from "@/inti/tampil/laporan/jenis";
import type { NadaKotak, NamaIkon } from "@/ui/ikon";

export const IKON_LAPORAN: Readonly<Record<KodeLaporan, NamaIkon>> = {
  tutup_buku: "tutup-buku",
  laba: "laba",
  bagi_hasil: "bagi-hasil",
  neraca: "penjualan",
  anggaran: "anggaran",
  kebutuhan_dana: "dana",
  tenaga_kerja: "tenaga-kerja",
  stok: "stok",
  harga_jual: "harga-jual",
  kelayakan: "kelayakan",
};

/**
 * Nada kotak ikon (§4.11): laporan bertopik pembukuan memakai `hijau` (bawaan), termasuk neraca walau ikonnya
 * `penjualan`; Kelayakan dan proyeksi memakai `info` (proyeksi).
 */
export const NADA_LAPORAN: Readonly<Partial<Record<KodeLaporan, NadaKotak>>> = { kelayakan: "info" };
