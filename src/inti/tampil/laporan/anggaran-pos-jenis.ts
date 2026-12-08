/**
 * Kontrak DTO Pengaturan › Anggaran (rancangan Tahap 4 §5.2, §6.3, D-18; kritik ux S-8, S-9). Milik slice A sesudah
 * rintisan F0.
 *
 * Aman untuk klien (K-8): hanya tipe, daftar kunci, dan teks tampilan; semua impor `import type`.
 */
import type { CaraKuantitas, CaraPembulatan, Id } from "@/inti/hitung/jenis";
import type { Status } from "./jenis";

export type { CaraKuantitas, CaraPembulatan, Status };

export type LahanPos = {
  unit_id: Id;
  kode: string;
  aktif: boolean;
  /** Cara per lahan: lahan ini punya baris (pos berlaku untuknya). Per ukuran: selalu true (lahan aktif). */
  berlaku: boolean;
  /** Per lahan: isian baris; per ukuran: AG-1 dari mesin. null = belum diketahui (atau tidak berlaku). */
  kuantitas: number | null;
};

export type BarisPos = {
  id: Id;
  /** "pos-{id}" (sasaran `hrefAnggaran(…, { pos })`). */
  anchor: string;
  /** null = Umum. */
  siklus_id: Id | null;
  kelompok: string | null;
  uraian: string;
  kategori: string;
  sub_kategori: string;
  sub_kategori_id: Id | null;
  cara: CaraKuantitas;
  cara_label: string;
  satuan: string | null;
  satuan_id: Id | null;
  harga_satuan: number | null;
  kebutuhan_per_1000: number | null;
  cara_pembulatan: CaraPembulatan;
  /** Cara "total": isian kuantitas. */
  kuantitas_isian: number | null;
  /** Cara "lumpsum": isian rupiah. */
  jumlah_isian: number | null;
  /** Per ukuran: lahan aktif dengan AG-1; per lahan: baris yang ada + lahan aktif yang belum berlaku; lainnya: []. */
  per_lahan: LahanPos[];
  /** AG-2 */
  kuantitas_total: number | null;
  /** AG-3 */
  jumlah: number | null;
  belum_diketahui: "harga_kosong" | "kuantitas_kosong" | null;
  /** PESAN_TERKUNCI bila musimnya ditutup (baca saja). */
  terkunci: string | null;
  /**
   * Pos disusun dari timeline (`asal = 'susun'`, rancangan Tahap 5 D-14): cara, satuan, musim, dan kuantitas per lahan
   * dibaca saja di formulir; uraian, kelompok, sub kategori, dan harga tetap bisa diubah.
   */
  dari_timeline: boolean;
};

export type KelompokPos = {
  siklus_id: Id | null;
  /** "Umum (semua tahun)" untuk null. */
  nama: string;
  /** AG-7 kelompok (kode mesin, label Sawala, nada). */
  status: Status;
  /** AG-5 rencana kelompok (Σ jumlah pos yang diketahui). */
  rencana: number;
  banyak_pos: number;
  belum_diketahui: number;
  /** Musim ditutup: pos baca saja dan tidak bisa ditambah. */
  terkunci: boolean;
  baris: BarisPos[];
};

export type PilihanSaring = { nilai: string; label: string; href: string; terpilih: boolean };

export type DtoPosAnggaran = {
  saring: {
    /** Nilai `?musim=` yang sah (id musim, "persiapan", "umum"), atau null = semua. */
    musim: string | null;
    /** `?tahun=`; diabaikan bila `musim` diberikan (ux S-8). */
    tahun: Id | null;
    /** "Semua", "Persiapan" (bila ada), tiap musim produksi, "Umum". */
    pilihan_musim: PilihanSaring[];
    /** "Semua tahun", lalu tiap tahun usaha. */
    pilihan_tahun: PilihanSaring[];
  };
  kelompok: KelompokPos[];
  /** AG-4 seluruh kebun (tidak tersaring). */
  total_rencana: number;
  /** Banyak pos belum diketahui seluruh kebun (tidak tersaring). */
  pos_belum_diketahui: number;
  /** Banyak pos seluruh kebun (tidak tersaring); 0 → halaman kosong "Belum ada pos anggaran". */
  banyak_pos: number;
  pilihan_form: {
    /** label "Kategori › Sub"; sub nonaktif hanya bila dipakai pos. */
    sub_kategori: { id: Id; label: string; aktif: boolean }[];
    /**
     * Umum (id null) lebih dulu, lalu musim menurut urutan; musim ditutup `terkunci` (tidak bisa dipilih). `bagi_lahan`
     * = kalimat pembagian pos tanpa rincian lahan (total, lumpsum) untuk musim itu (`teksBagiLahan`).
     */
    musim: { id: Id | null; nama: string; terkunci: boolean; bagi_lahan: string }[];
    satuan: { id: Id; nama: string; aktif: boolean }[];
    lahan_aktif: { id: Id; kode: string; ukuran: number | null }[];
  };
};
export const KUNCI_DTO_POS_ANGGARAN = [
  "saring",
  "kelompok",
  "total_rencana",
  "pos_belum_diketahui",
  "banyak_pos",
  "pilihan_form",
] as const satisfies readonly (keyof DtoPosAnggaran)[];

// ---------------------------------------------------------------------------
// Teks tampilan (D-22: teks UI di tampil, bukan label mesin)
// ---------------------------------------------------------------------------

/** Label cara menghitung kuantitas (empat tombol di lembar pos). */
export const NAMA_CARA: Readonly<Record<CaraKuantitas, string>> = {
  per_ukuran: "Per ukuran",
  per_unit: "Per lahan",
  total: "Total",
  lumpsum: "Jumlah langsung",
};

/** Keterangan singkat tiap cara (di bawah tombol). */
export const KETERANGAN_CARA: Readonly<Record<CaraKuantitas, string>> = {
  per_ukuran: "Kebutuhan per 1.000 m² × luas tiap lahan aktif.",
  per_unit: "Kuantitas diisi untuk tiap lahan.",
  total: "Satu kuantitas untuk seluruh kebun.",
  lumpsum: "Rupiah diisi langsung, tanpa kuantitas dan harga."
};

export const NAMA_PEMBULATAN: Readonly<Record<CaraPembulatan, string>> = {
  atas_per_unit: "Bulatkan ke atas per lahan",
  bulat_total: "Bulatkan totalnya saja",
};

export const NAMA_KELOMPOK_UMUM = "Umum (semua tahun)";
export const NAMA_SARING_SEMUA = "Semua";
export const NAMA_SARING_PERSIAPAN = "Persiapan";
export const NAMA_SARING_UMUM = "Umum";
export const NAMA_SARING_SEMUA_TAHUN = "Semua tahun";

/** Pos tanpa rincian lahan pada Umum, atau pada musim yang belum mencatat lahan yang ikut (kritik ux S-9 Tahap 4). */
export const TEKS_BAGI_LAHAN = "Dibagi ke semua lahan aktif menurut luasnya.";
/**
 * Pos tanpa rincian lahan pada musim yang mencatat lahan yang ikut (rancangan Tahap 5 §6.3): rencana dibagi ke lahan
 * yang ikut musim itu menurut luasnya, sama dengan pembagian mesin (PL-33, `pembagianBersamaSiklus`).
 */
export const TEKS_BAGI_LAHAN_IKUT = "Dibagi ke lahan yang ikut musim menurut luasnya.";

/** Kalimat pembagian untuk satu musim; `berlahan` = musim itu punya catatan lahan yang ikut. */
export function teksBagiLahan(berlahan: boolean): string {
  return berlahan ? TEKS_BAGI_LAHAN_IKUT : TEKS_BAGI_LAHAN;
}

/**
 * Pos susun dari timeline (rancangan Tahap 5 D-14). Sama persis dengan PESAN_POS_SUSUN di `catat/anggaran/anggaran.ts`
 * (uji menegaskan kesamaannya); tidak diimpor agar berkas ini tetap aman untuk klien.
 */
export const TEKS_POS_SUSUN = "Diatur dari timeline. Ubah dosis di timeline lalu susun ulang.";
export const LABEL_DARI_TIMELINE = "Dari timeline";
export const TEKS_LEPAS_TIMELINE =
  "Pos ini menjadi pos biasa: kuantitas, harga, dan sub kategorinya tetap, lalu bisa diubah di sini. Susun ulang dari timeline tidak lagi memperbaruinya.";
export const TEKS_POS_KOSONG = "Belum ada pos anggaran. Tambahkan pos pertama.";
export const TEKS_KELOMPOK_KOSONG = "Belum ada pos di sini.";
/** Kritik ux S-9: kebun "mulai kosong" belum punya sub kategori, padahal sub kategori wajib (D-18). */
export const TEKS_TANPA_SUB_KATEGORI = "Buat kategori dan sub kategori dulu di Pengaturan › Daftar pilihan.";
export const TEKS_BELUM_DIKETAHUI: Readonly<Record<NonNullable<BarisPos["belum_diketahui"]>, string>> = {
  harga_kosong: "Harga belum diisi",
  kuantitas_kosong: "Kuantitas belum diketahui",
};
