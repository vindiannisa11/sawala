/**
 * Gerbang visibilitas Laporan (rancangan Tahap 4 §5.3, D-2, D-3, D-4, D-5; catatan-akses §2-§3; kritik bocor S-1, S-2).
 *
 * Satu tabel per tingkat, memakai ulang `Syarat`/`bolehSyarat` Dashboard (`dashboard/gerbang.ts`) sehingga Dashboard
 * dan Laporan tidak bisa berbeda aturan:
 * - `GERBANG_HALAMAN`: halaman laporan (dan tab Buku › Aset). Menu Lainnya dan indeks `/laporan` dibangun dari tabel
 *   ini lewat `daftarLaporan`, halaman memeriksa gerbangnya sendiri (layout tidak melindungi anak).
 * - `GERBANG_LAPORAN`: elemen di dalam halaman. L dan N membuka agregat per musim/kategori; T membuka identitas baris
 *   (id, nomor bukti, uraian, tautan ke Buku › Transaksi) dan sumbu mingguan (D-2). Href mewarisi gerbang tujuannya
 *   (B-9); banyak, status, dan panjang larik mewarisi gerbang sumbernya (bocor W-2 Tahap 3).
 *
 * Murni dan aman untuk klien (hanya `import type` selain bolehSyarat).
 */
import { bolehSyarat, type Syarat } from "@/inti/tampil/dashboard/gerbang";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import type { KodeLaporan } from "./jenis";

export type { Syarat };

/** Halaman: laporan di indeks ditambah tab Buku › Aset (baca). */
export type HalamanLaporan = KodeLaporan | "aset";

/** D-3: Laba, Bagi hasil, Harga jual = L; Neraca, Anggaran, Kebutuhan dana, Aset = N; Tenaga kerja = T; Tutup buku = Pemodal. */
export const GERBANG_HALAMAN: Readonly<Record<HalamanLaporan, Syarat>> = {
  tutup_buku: "pemodal",
  laba: { semua: ["L"] },
  bagi_hasil: { semua: ["L"] },
  neraca: { semua: ["N"] },
  anggaran: { semua: ["N"] },
  kebutuhan_dana: { semua: ["N"] },
  tenaga_kerja: { semua: ["T"] },
  stok: "selalu",
  harga_jual: { semua: ["L"] },
  /**
   * Kelayakan dan proyeksi (rancangan Tahap 5 D-25) mengikuti sakelar "neraca, investasi, anggaran, dan proyeksi".
   * Halamannya milik modul (`/laporan/kelayakan`); elemen di dalamnya bergerbang `GERBANG_TANAMAN`.
   */
  kelayakan: { semua: ["N"] },
  aset: { semua: ["N"] },
};

/** Elemen di dalam halaman (§5.3). */
export type ElemenLaporan =
  | "laba"
  | "laba.penjualan_belum_lengkap"
  /** Tautan laba ke Buku › Transaksi (biaya umum per sub). */
  | "laba.href_buku"
  | "laba.href_tutup"
  | "bagi_hasil"
  | "bagi_hasil.pembayaran"
  | "bagi_hasil.catatan"
  | "bagi_hasil.bayar"
  /** Baris "Dipotong dari bagi hasil {musim}" di Kasbon pribadi (D-5; B-1 diterima). */
  | "kasbon.dipotong"
  | "musim.status"
  | "neraca.aset"
  | "neraca.status"
  /** Kewajiban, ekuitas, selisih, total pasiva (D-4, B-3). */
  | "neraca.pasiva"
  | "aset"
  | "aset.transaksi_lain"
  | "aset.catatan"
  | "aset.belum_terkait"
  | "aset.boleh_ubah"
  | "aset.penyusutan_dipotong_bagi_hasil"
  | "anggaran"
  | "anggaran.href_buku"
  | "anggaran.href_ubah"
  | "kebutuhan"
  | "kebutuhan.boleh_kirim"
  | "tk.kegiatan"
  | "tk.upah"
  | "tk.kasbon"
  | "harga_jual"
  /** Buku › Penjualan (= `buku/akses.ts`). */
  | "harga_jual.href"
  | "tutup_buku";

export const GERBANG_LAPORAN: Readonly<Record<ElemenLaporan, Syarat>> = {
  laba: { semua: ["L"] },
  "laba.penjualan_belum_lengkap": "pemodal",
  "laba.href_buku": { semua: ["T", "L"] },
  "laba.href_tutup": "pemodal",
  bagi_hasil: { semua: ["L"] },
  "bagi_hasil.pembayaran": { semua: ["L"] },
  "bagi_hasil.catatan": "pemodal",
  "bagi_hasil.bayar": "pemodal",
  "kasbon.dipotong": "selalu",
  "musim.status": "selalu",
  "neraca.aset": { semua: ["N"] },
  "neraca.status": { semua: ["N"] },
  "neraca.pasiva": { semua: ["N", "L"] },
  aset: { semua: ["N"] },
  // Kritik bocor S-2: banyaknya baris Kas Pemodal tertaut yang tersembunyi mewarisi gerbang barisnya (T).
  "aset.transaksi_lain": { semua: ["T"] },
  "aset.catatan": "pemodal",
  "aset.belum_terkait": "pemodal",
  "aset.boleh_ubah": "pemodal",
  "aset.penyusutan_dipotong_bagi_hasil": "pemodal",
  anggaran: { semua: ["N"] },
  "anggaran.href_buku": { semua: ["T", "N"] },
  "anggaran.href_ubah": "pemodal",
  kebutuhan: { semua: ["N"] },
  "kebutuhan.boleh_kirim": "pemodal",
  "tk.kegiatan": "selalu",
  "tk.upah": { semua: ["T"] },
  "tk.kasbon": { semua: ["T"] },
  harga_jual: { semua: ["L"] },
  "harga_jual.href": { semua: ["L"] },
  tutup_buku: "pemodal",
};

type PenontonGerbang = Pick<Penonton, "peran" | "sakelar">;

/** Halaman laporan (atau tab Buku › Aset) terbuka bagi penonton ini. */
export function bolehHalaman(p: PenontonGerbang, kode: HalamanLaporan): boolean {
  return bolehSyarat(p, GERBANG_HALAMAN[kode]);
}

/** Elemen laporan (beserta status, banyak, dan href turunannya) boleh sampai ke DTO penonton ini. */
export function bolehLaporan(p: PenontonGerbang, kode: ElemenLaporan): boolean {
  return bolehSyarat(p, GERBANG_LAPORAN[kode]);
}

/** Urutan indeks: kelompok Musim, Keuangan, Operasional (layar §4.1). */
export const URUTAN_LAPORAN: readonly KodeLaporan[] = [
  "tutup_buku",
  "laba",
  "bagi_hasil",
  "neraca",
  "anggaran",
  "kebutuhan_dana",
  "tenaga_kerja",
  "stok",
  "harga_jual",
  "kelayakan",
];

/**
 * Laporan yang halamannya terbuka bagi penonton (D-3), urut indeks, TANPA `stok` (selalu ada, tidak menghitung untuk
 * menampilkan baris Lainnya). Kelayakan ikut sejak Tahap 5 (D-25): halaman N yang sungguhan. Kosong → baris Laporan di
 * Lainnya tersembunyi.
 */
export function daftarLaporan(p: PenontonGerbang): KodeLaporan[] {
  return URUTAN_LAPORAN.filter((k) => k !== "stok" && bolehHalaman(p, k));
}
