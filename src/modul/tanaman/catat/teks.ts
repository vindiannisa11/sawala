/**
 * Kalimat tetap perintah tanam, parameter tanam, fase, dan pustaka (rancangan Tahap 5 §4.1; catatan data §4.A-§4.E;
 * keputusan kritik: bocor S-3, S-5; cocok S-9). Murni dan aman untuk klien (K-8): lembar boleh memakai kalimat yang sama.
 *
 * Tidak ada nama fase, bahan, jenis kerja, atau angka tanaman di sini (T-SCAN): nama lahan, musim, fase, dan judul
 * pustaka selalu datang dari data pengguna lewat parameter fungsi.
 */
import type { Tanggal } from "../../../inti/hitung/jenis";
import { tanggalPendek } from "../../../inti/tampil/teks-umum";
import { formatAngka } from "../../../inti/angka";

/** Hari ke depan sesudah hari ini yang memicu W-TANAM-JAUH (pemeriksaan tanggal umum, bukan angka tanaman; cocok S-9). */
export const HARI_TANAM_JAUH = 30;

// --- Musim tujuan (semua perintah bermusim) -----------------------------------------------------------------------

export const PESAN_MUSIM_PERSIAPAN = "Musim persiapan selalu diikuti semua lahan aktif; tidak perlu memilih lahan.";
export const PESAN_PERSIAPAN_PARAMETER = "Musim persiapan tidak punya parameter tanam. Pilih musim produksi.";
export const PESAN_PERSIAPAN_FASE = "Musim persiapan tidak punya fase tanam. Pilih musim produksi.";
export const PESAN_PERSIAPAN_TANAM = "Musim persiapan tidak punya tanggal tanam. Pilih musim produksi.";
export const PESAN_LAHAN_TIDAK_ADA = "Lahan tidak ditemukan di kebun ini.";

// --- Lahan yang ikut musim (aturLahanMusim) ----------------------------------------------------------------------

/** Varian per peran (ux S-4): tanpa `atur_usaha` (Pengelola) tidak diarahkan ke Pengaturan. */
export function pesanLahanNonaktif(kode: string, bolehAtur = true): string {
  return bolehAtur ? `Lahan ${kode} nonaktif. Aktifkan dulu di Pengaturan › Lahan.` : `Lahan ${kode} nonaktif. Minta Pemodal mengaktifkannya bila lahan ini masih dipakai.`;
}

export function pesanKeluarkanBertanggal(kode: string): string {
  return `Lahan ${kode} sudah punya tanggal tanam. Centang Yakin untuk mengeluarkannya dari musim ini.`;
}

export function peringatanIkutPertama(kode: readonly string[]): string {
  return `Biaya bersama musim ini kini hanya dibagi ke ${kode.join(", ")}. Lahan lain tidak lagi menanggung bagian Umum musim ini.`;
}

export const PERINGATAN_IKUT_KOSONG = "Tanpa lahan terpilih, biaya bersama musim ini dibagi ke semua lahan aktif.";

export function peringatanLuasKosong(kode: string): string {
  return `Lahan ${kode} belum punya luas; bagian biaya bersama dan timeline-nya tidak terhitung.`;
}

// --- Tanggal tanam dan keluar rambut (catatTanam, catatKeluarRambut) ---------------------------------------------

/** D-5: Pengelola tidak pernah mengubah keikutsertaan. */
export function pesanBelumIkut(kode: string, bolehIkutkan: boolean): string {
  return bolehIkutkan
    ? `Lahan ${kode} belum ikut musim ini. Ikutkan dulu di halaman Lahan.`
    : `Lahan ${kode} belum ikut musim ini. Minta Pemodal mengikutkannya di halaman Lahan.`;
}

export const PERINGATAN_IKUT_DIBENTUK = "Semua lahan aktif dicatat ikut musim ini. Keikutsertaan bisa diubah di halaman Lahan.";
export const PESAN_RAMBUT_TANPA_TANAM = "Isi tanggal tanam dulu sebelum tanggal keluar rambut.";
export const PESAN_RAMBUT_SEBELUM_TANAM = "Tanggal keluar rambut harus sesudah tanggal tanam.";
/** Bocor S-3 (a): keluar rambut hanya untuk musim berjalan yang dilihat pengguna saat mengetuk. */
export const PESAN_BUKAN_BERJALAN = "Musim ini bukan musim berjalan lagi. Muat ulang halaman lalu catat lagi.";

/** Varian per peran (ux S-4): hanya pelaku `kelola_musim` yang diarahkan ke Pengaturan. */
export function peringatanTanamSebelumBuka(tanam: Tanggal, buka: Tanggal, bolehUbahMusim: boolean): string {
  const saran = bolehUbahMusim
    ? "ubah tanggal buka di Pengaturan › Tahun usaha dan musim bila perlu."
    : "minta Pemodal mengubah tanggal buka musim bila perlu.";
  return `Tanggal tanam ${tanggalPendek(tanam)} sebelum tanggal buka musim ${tanggalPendek(buka)}. Kegiatan sebelum tanggal buka tidak masuk musim ini; ${saran}`;
}

export const PERINGATAN_TANAM_RENCANA = "Musim ini belum dibuka. Tanggal tetap disimpan.";

export function peringatanTanamJauh(): string {
  return `Tanggal tanam lebih dari ${HARI_TANAM_JAUH} hari ke depan; jadwal dihitung dari tanggal ini.`;
}

export function peringatanTanamTumpang(kode: string, musim: string, tanggal: Tanggal): string {
  return `Lahan ${kode} sudah bertanggal tanam ${tanggalPendek(tanggal)} di ${musim}, yang lebih awal dari musim ini. Periksa tanggalnya.`;
}

export const PERINGATAN_TANAM_KOSONGKAN = "HST, fase, dan jadwal lahan ini menjadi belum diketahui.";
export const PERINGATAN_RAMBUT_DEPAN = "Tanggal keluar rambut sesudah hari ini.";

/** Cocok S-9: jendela dari parameter efektif musim itu (umur panen dan hari rambut ke panen), bukan ambang tetap. */
export function peringatanRambutMeleset(hst: number, awal: number, akhir: number): string {
  return `Keluar rambut tercatat pada ${formatAngka(hst, 0)} HST, di luar rentang wajar ${formatAngka(awal, 0)}–${formatAngka(akhir, 0)} HST menurut umur panen dan hari rambut ke panen musim ini. Periksa tanggalnya.`;
}

// --- Parameter tanam -------------------------------------------------------------------------------------------

export const PESAN_UMUR_TERBALIK = "Umur panen akhir tidak boleh lebih kecil dari umur panen awal.";
export const PESAN_RAMBUT_TERBALIK = "Hari rambut ke panen akhir tidak boleh lebih kecil dari yang awal.";
export const PESAN_POTENSI_TERBALIK = "Potensi hasil maksimum tidak boleh lebih kecil dari minimumnya.";
export const PESAN_PARAMETER_SUDAH_ADA = "Musim ini sudah punya parameter; ubah langsung.";
export const PESAN_SUMBER_TANPA_PARAMETER = "Musim sumber belum punya parameter tanam.";
export const PESAN_TEMPLAT_TANPA_PARAMETER = "Templat ini belum punya parameter tanam.";
export const PESAN_SALIN_SATU_SUMBER = "Pilih satu sumber: musim lain atau templat.";
export const PESAN_SALIN_SAMA = "Musim sumber dan musim tujuan harus berbeda.";

export function pesanDaftarTidakSah(label: string): string {
  return `${label} harus angka dipisah titik koma, misalnya 4; 6; 8.`;
}

export function pesanDaftarKembar(label: string): string {
  return `${label} memuat angka yang sama dua kali.`;
}

export function pesanDaftarBanyak(label: string, maks: number): string {
  return `${label} paling banyak ${formatAngka(maks, 0)} angka.`;
}

export const PERINGATAN_PARAM_BUKAN_BERJALAN =
  "Kelayakan dan proyeksi memakai musim berjalan; parameter ini dipakai bila musim ini dijadikan musim berjalan.";

export function peringatanParamPanenTimeline(hst: number): string {
  return `Baris panen di timeline (HST ${formatAngka(hst, 0)}) didahulukan daripada umur panen awal.`;
}

// --- Fase -----------------------------------------------------------------------------------------------------

export const PESAN_FASE_KEMBAR = "Fase dengan nama itu sudah ada di musim ini.";

export function pesanFasePanenKedua(nama: string): string {
  return `Musim ini sudah punya fase panen: ${nama}. Lepas tandanya dulu.`;
}

export function pesanFaseRambutKedua(nama: string): string {
  return `Musim ini sudah punya fase penanda keluar rambut: ${nama}. Lepas tandanya dulu.`;
}

export const PESAN_FASE_PANEN_RAMBUT = "Fase panen tidak bisa sekaligus menjadi penanda keluar rambut.";

export function pesanFaseHstSama(nama: string, hst: number): string {
  return `Fase ${nama} juga mulai di HST ${formatAngka(hst, 0)}.`;
}

export function pesanFaseDipakai(n: number): string {
  return `Fase ini dipakai ${formatAngka(n, 0)} baris timeline. Ganti fasenya dulu di Timeline.`;
}

/** Tanda panen tidak boleh dilepas selama baris timeline tanpa HST memakainya (HST hanya boleh kosong di fase panen). */
export function pesanFasePanenDipakai(n: number): string {
  return `Fase ini dipakai ${formatAngka(n, 0)} baris panen tanpa HST. Isi HST-nya dulu di Timeline sebelum melepas tanda panen.`;
}

export const PESAN_FASE_TIDAK_ADA = "Fase tidak ditemukan atau sudah dihapus. Muat ulang halaman.";
export const PESAN_URUT_FASE_BERUBAH = "Daftar fase musim ini sudah berubah. Muat ulang halaman lalu urutkan lagi.";
export const PESAN_FASE_SUDAH_ADA = "Musim ini sudah punya fase.";
export const PESAN_SUMBER_TANPA_FASE = "Musim sumber belum punya fase.";
export const PESAN_TEMPLAT_TANPA_FASE = "Templat ini belum punya fase.";
export const PERINGATAN_FASE_PANEN_HST = "Fase panen mengikuti umur panen di Parameter tanam; HST mulai dikosongkan.";

export function peringatanFaseLewatPanen(nama: string, hst: number, umurAwal: number): string {
  return `Fase ${nama} mulai di HST ${formatAngka(hst, 0)}, tidak sebelum umur panen awal (${formatAngka(umurAwal, 0)} HST), sehingga tidak pernah tampil sebagai fase lahan.`;
}

export const PERINGATAN_FASE_TANPA_PANEN = "Musim ini belum punya fase bertanda panen.";

// --- Pustaka --------------------------------------------------------------------------------------------------

export const PESAN_PUSTAKA_KEMBAR = "Halaman pustaka dengan judul itu sudah ada.";
export const PESAN_PUSTAKA_TIDAK_ADA = "Halaman pustaka tidak ditemukan atau sudah dihapus. Muat ulang halaman.";
