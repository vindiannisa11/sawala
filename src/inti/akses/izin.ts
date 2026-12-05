/**
 * Hak akses per peran (RANCANGAN §3.2) dan sakelar visibilitas Pengelola (§3.3).
 * Fungsi murni: menerima peran dan pengaturan, tidak menyentuh basis data.
 */
import type { Peran } from "../skema/akun";

export type SakelarAkses = {
  izin_catat_kas_pemodal: boolean;
  izin_catat_penjualan: boolean;
  izin_ubah_timeline: boolean;
  lihat_semua_transaksi: boolean;
  lihat_laba_bagi_hasil: boolean;
  lihat_neraca_anggaran: boolean;
};

export type Tindakan =
  | "catat_kegiatan"
  | "catat_belanja_dana_operasional"
  | "catat_belanja_pribadi"
  | "catat_kas_pemodal"
  | "catat_penjualan"
  | "ubah_timeline"
  /**
   * Mengisi tanggal tanam, tanggal keluar rambut, varietas, dan catatan pada baris tanam yang SUDAH ada (rancangan Tahap 5
   * D-4, D-5). Membuat atau menghapus baris tanam (lahan ikut musim) tetap `kelola_musim`; peta tindakan tabel modul
   * membatasi `catat_tanam` ke empat kolom itu.
   */
  | "catat_tanam"
  /** Menambah bahan, satuan, dan jenis kegiatan (juga dari formulir catat). */
  | "tambah_daftar_lapangan"
  | "ubah_entri_orang_lain"
  | "kelola_dana_hutang"
  /** Anggaran, lahan, musim, kategori, parameter, fase, jenis kerja, templat timeline, semua daftar pilihan. */
  | "atur_usaha"
  | "kelola_musim"
  | "catat_bagi_hasil"
  | "kelola_anggota"
  | "lihat_riwayat"
  /**
   * Memuat data hitung (src/inti/akses/muat.ts): semua anggota aktif. Mesin hitung butuh seluruh data usaha
   * untuk angka yang benar, termasuk angka yang tampil untuk Pengelola (dana operasional, stok, jadwal).
   * Bagian hasil yang dilihat tetap disaring dengan `bolehLihat` (Tampilan) oleh layar, bukan oleh pemuat.
   */
  | "lihat_laporan"
  /** Menandai transaksi sudah diperiksa di Buku › Transaksi (Tahap 2, K-13). Hanya Pemodal. */
  | "periksa_entri";

const PENGELOLA: Record<Tindakan, boolean | keyof SakelarAkses> = {
  catat_kegiatan: true,
  catat_belanja_dana_operasional: true,
  catat_belanja_pribadi: true,
  catat_kas_pemodal: "izin_catat_kas_pemodal",
  catat_penjualan: "izin_catat_penjualan",
  ubah_timeline: "izin_ubah_timeline",
  catat_tanam: true,
  tambah_daftar_lapangan: true,
  ubah_entri_orang_lain: false,
  kelola_dana_hutang: false,
  atur_usaha: false,
  kelola_musim: false,
  catat_bagi_hasil: false,
  kelola_anggota: false,
  lihat_riwayat: false,
  lihat_laporan: true,
  periksa_entri: false,
};

export function boleh(peran: Peran, sakelar: SakelarAkses, tindakan: Tindakan): boolean {
  if (peran === "pemodal") return true;
  const aturan = PENGELOLA[tindakan];
  return typeof aturan === "boolean" ? aturan : sakelar[aturan] === true;
}

export type Tampilan = "semua_transaksi" | "laba_bagi_hasil" | "neraca_anggaran";

/** Hanya tiga sakelar `lihat_*` yang dibaca, sehingga `Penonton.sakelar` dashboard juga bisa diteruskan. */
export function bolehLihat(
  peran: Peran,
  sakelar: Pick<SakelarAkses, "lihat_semua_transaksi" | "lihat_laba_bagi_hasil" | "lihat_neraca_anggaran">,
  tampilan: Tampilan,
): boolean {
  if (peran === "pemodal") return true;
  switch (tampilan) {
    case "semua_transaksi":
      return sakelar.lihat_semua_transaksi;
    case "laba_bagi_hasil":
      return sakelar.lihat_laba_bagi_hasil;
    case "neraca_anggaran":
      return sakelar.lihat_neraca_anggaran;
  }
}

/** Tiga setelan cepat (§3.3). */
export const SETELAN_CEPAT = {
  operasional_saja: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  termasuk_bagi_hasil: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: false },
  semua_terbuka: { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true },
} as const;
