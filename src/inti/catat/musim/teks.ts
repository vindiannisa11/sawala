/**
 * Kalimat tetap perintah musim, tutup buku, dan pembayaran bagi hasil milik slice K (rancangan Tahap 4 D-13..D-17;
 * kritik ux W-1). Murni dan aman untuk klien (K-8). Kalimat bersama Laporan tetap di `src/inti/tampil/laporan/nama.ts`
 * dan `teks.ts`; kalimat di sini belum ada di sana (diminta dipindah lewat serah-k).
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import { tanggalPendek } from "@/inti/tampil/teks-umum";

// --- Buka musim (D-16, D-17; ux W-1) ------------------------------------------

/** Judul lembar konfirmasi Buka musim. */
export function teksBukaJudul(musim: string, tanggal: Tanggal | null): string {
  return tanggal ? `Buka ${musim} per ${tanggalPendek(tanggal)}?` : `Buka ${musim}?`;
}

/** Isi lembar konfirmasi Buka musim (ux W-1): membuka tidak bisa dikembalikan ke Rencana. */
export function teksBukaIsi(tanggal: Tanggal | null): string {
  const sejak = tanggal ? tanggalPendek(tanggal) : "tanggal buka";
  return `Biaya umum sejak ${sejak} mulai ikut dibebankan ke musim ini. Status tidak bisa dikembalikan ke Rencana. Tanggal buka masih bisa diubah sampai musim ditutup.`;
}

export const TEKS_BUKA_PERSIAPAN = "Musim persiapan menampung biaya olah lahan awal; musim ini tidak menjadi musim berjalan.";
export const TEKS_UBAH_TANGGAL_BUKA =
  "Biaya umum dibebankan ke musim ini mulai tanggal buka. Tanggal buka masih bisa diubah sampai musim ditutup.";
export const TEKS_TOMBOL_BUKA = { buka: "Buka musim", ubah: "Ubah tanggal buka", ya: "Ya, buka musim", simpan: "Simpan tanggal buka", lihat: "Lihat tutup buku ›" } as const;

export function teksJadikanBerjalanBuka(musim: string): string {
  return `Jadikan ${musim} musim berjalan`;
}

/** Peringatan (tidak menghalangi) Buka musim. */
export function peringatanBukaJauh(): string {
  return "Tanggal buka lebih dari 30 hari ke depan.";
}

export function peringatanBukaLuarTahun(tahun: string, mulai: Tanggal, akhir: Tanggal): string {
  return `Tanggal buka di luar tahun usaha ${tahun} (${tanggalPendek(mulai)}–${tanggalPendek(akhir)}).`;
}

/** D-17: musim produksi lain yang lebih awal masih terbuka (kunci kegiatan menurut tanggal). */
export function peringatanBukaTumpang(musim: string): string {
  return `Kegiatan bertanggal sampai ${musim} ditutup ikut terkunci saat musim itu ditutup.`;
}

/** D-17: jendela musim ini dimulai sebelum tanggal tutup musim yang sudah ditutup. */
export function peringatanBukaSebelumTutup(musim: string, tanggal_tutup: Tanggal): string {
  return `Kegiatan bertanggal sampai ${tanggalPendek(tanggal_tutup)} sudah terkunci oleh tutup buku ${musim}.`;
}

export function pesanBukaBerhasil(tanggal: Tanggal): string {
  return `Musim dibuka per ${tanggalPendek(tanggal)}.`;
}

export function pesanUbahTanggalBuka(tanggal: Tanggal): string {
  return `Tanggal buka diubah menjadi ${tanggalPendek(tanggal)}.`;
}

// --- Gagal panen (D-13) ---------------------------------------------------------

export const PESAN_GAGAL_PANEN_BUKAN_PRODUKSI = "Hanya musim produksi yang bisa ditandai gagal panen.";
export const PESAN_GAGAL_PANEN_BELUM_DIBUKA = "Musim ini belum dibuka. Buka musim dulu sebelum menandai gagal panen.";
export const PERINGATAN_GAGAL_PANEN_ADA_JUAL = "Musim ini sudah punya penjualan; penerimaannya tetap dihitung.";

// --- Tutup buku (D-9, D-14; ux W-2) ----------------------------------------------

export const PESAN_BERJALAN_TIDAK_SAH = "Musim berjalan yang dipilih harus musim produksi lain yang sedang terbuka di kebun ini.";
export const PESAN_SUDAH_DIBATALKAN = "Tutup buku ini sudah dibatalkan.";

export function pesanBatalBerhasil(musim: string): string {
  return `Tutup buku ${musim} dibatalkan. Angka musim ini dihitung ulang dari data sekarang.`;
}

// --- Pembayaran bagi hasil (D-15) -----------------------------------------------

export const PESAN_BAYAR_TIDAK_ADA = "Tidak ada bagi hasil yang harus dibayarkan untuk musim ini.";
export const PESAN_BAYAR_SESUDAH_HARI_INI = "Tanggal pembayaran tidak boleh sesudah hari ini.";
export const PESAN_BAYAR_SUDAH_DIHAPUS = "Pembayaran ini sudah dihapus sebelumnya.";

export function pesanBayarSebelumTutup(tanggal_tutup: Tanggal): string {
  return `Tanggal pembayaran tidak boleh sebelum tanggal tutup buku (${tanggalPendek(tanggal_tutup)}).`;
}

/** Pesan kiriman ulang (kunci sama) yang tidak menulis lagi. */
export const PESAN_SUDAH_TERSIMPAN = "Perubahan ini sudah tersimpan sebelumnya.";
