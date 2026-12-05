/**
 * Teks perintah timeline, templat, dan susun pos dari timeline (rancangan Tahap 5 §4.2; catatan-timeline §2.2-§2.3, §7;
 * keputusan kritik cocok S-5, S-6, S-7, ux W-2, bocor S-5). Aman untuk klien (K-8): hanya teks dan fungsi murni.
 *
 * Tidak ada nama fase, bahan, jenis kerja, atau dosis di sini (T-SCAN): nama yang muncul di kalimat selalu data
 * pengguna yang diteruskan pemanggil.
 */

// ---------------------------------------------------------------------------
// Baris timeline
// ---------------------------------------------------------------------------

export const PESAN_MUSIM_TIDAK_ADA = "Musim tidak ditemukan di kebun ini.";
export const PESAN_MUSIM_PERSIAPAN = "Musim persiapan tidak punya timeline tanam. Pilih musim produksi.";
export const PESAN_BARIS_TIDAK_ADA = "Baris timeline tidak ditemukan atau sudah dihapus. Muat ulang halaman.";
export const PESAN_PINDAH_MUSIM = "Baris timeline tidak bisa dipindah ke musim lain. Hapus baris ini lalu tambahkan di musim tujuan.";
export const PESAN_FASE_BUKAN_MUSIM = "Fase itu bukan fase musim ini. Pilih fase dari musim yang sama.";
export const PESAN_FASE_TIDAK_ADA = "Fase tidak ditemukan di kebun ini.";
export const PESAN_BAHAN_TIDAK_ADA = "Bahan tidak ditemukan di kebun ini.";
export const PESAN_JENIS_KERJA_TIDAK_ADA = "Jenis kerja tidak ditemukan di kebun ini.";
export const PESAN_DOSIS_TANPA_BAHAN = "Pilih bahan dulu sebelum mengisi dosis.";
export const PESAN_HST_WAJIB = "Isi HST. Hanya baris di fase panen yang boleh tanpa HST.";

export const pesanBahanNonaktif = (nama: string) => `Bahan ${nama} sudah nonaktif. Pilih bahan lain.`;
export const pesanJenisKerjaNonaktif = (nama: string) => `Jenis kerja ${nama} sudah nonaktif. Pilih jenis kerja lain.`;
export const pesanTanpaKemasan = (nama: string) =>
  `Bahan ${nama} tidak punya kemasan beli, jadi dosis per kemasan tidak bisa dipakai. Pilih satuan pakai.`;

/** Peringatan simpan baris (catatan-timeline §2.2; tetap tersimpan). */
export const PERINGATAN_DOSIS_KOSONG = "Kebutuhan bahan baris ini tidak dihitung karena dosisnya kosong.";
export const peringatanIsiKemasan = (kemasan: string, bahan: string) =>
  `Isi per ${kemasan} ${bahan} belum diketahui, jadi kebutuhannya belum bisa dihitung.`;
export const peringatanPatokanKosong = (jenisKerja: string) => `HOK belum terhitung: patokan ${jenisKerja} belum diisi.`;
export const PERINGATAN_PANEN_GANDA =
  "Musim ini punya lebih dari satu baris panen ber-HST. Umur panen memakai baris panen pertama menurut urutan.";

// ---------------------------------------------------------------------------
// Geser HST dan urutan
// ---------------------------------------------------------------------------

export const PESAN_GESER_BUKAN_MUSIM = "Ada baris yang bukan milik musim ini. Muat ulang halaman lalu pilih lagi.";
export const PESAN_GESER_KEMBAR = "Baris yang sama terpilih dua kali.";
export const pesanGeserKeluar = (kegiatan: string, hst: number, min: number, maks: number) =>
  `Baris ${kegiatan} akan jatuh di HST ${hst}, di luar batas ${min} sampai ${maks}. Kurangi pergeserannya.`;
export const peringatanGeserTanpaHst = (n: number) =>
  n === 1 ? "1 baris tanpa HST tidak digeser." : `${n} baris tanpa HST tidak digeser.`;

const teksKelompokHst = (hst: number | null) => (hst == null ? "kelompok tanpa HST" : `HST ${hst}`);
export const pesanUrutTepiAtas = (hst: number | null) =>
  `Baris ini sudah paling atas di ${teksKelompokHst(hst)}. Ubah HST untuk memindahnya ke hari lain.`;
export const pesanUrutTepiBawah = (hst: number | null) =>
  `Baris ini sudah paling bawah di ${teksKelompokHst(hst)}. Ubah HST untuk memindahnya ke hari lain.`;

// ---------------------------------------------------------------------------
// Pakai templat dan Salin dari musim lain
// ---------------------------------------------------------------------------

export const PESAN_SIDIK_TIMELINE = "Timeline musim ini berubah sejak lembar dibuka. Muat ulang halaman lalu coba lagi.";
export const PESAN_TEMPLAT_TIDAK_ADA = "Templat tidak ditemukan atau sudah dihapus.";
export const PESAN_TEMPLAT_ARSIP = "Templat ini sudah diarsipkan. Pulihkan dulu dari arsip di Pengaturan › Agronomi › Templat timeline.";
/** Varian per peran (ux S-4): Pengelola tidak membuka Pengaturan. */
export const pesanTemplatArsip = (bolehAtur: boolean) =>
  bolehAtur ? PESAN_TEMPLAT_ARSIP : "Templat ini sudah diarsipkan. Minta Pemodal memulihkannya bila masih dipakai.";
export const PESAN_TEMPLAT_KOSONG = "Templat ini belum punya baris.";
export const PESAN_SUMBER_TIDAK_ADA = "Musim sumber tidak ditemukan di kebun ini.";
export const PESAN_SUMBER_KOSONG = "Musim sumber belum punya timeline.";
export const PESAN_SUMBER_SAMA = "Musim sumber dan musim tujuan harus berbeda.";

export const peringatanFaseTanpaPadanan = (nama: string[]) =>
  `Fase berikut tidak ada di musim ini: ${nama.join(", ")}. Baris tetap dibuat tanpa fase.`;
export const peringatanFaseDitambah = (nama: string[]) => `Fase ditambahkan ke musim ini: ${nama.join(", ")}.`;
export const peringatanFaseTandaDilepas = (nama: string, tanda: "panen" | "rambut") =>
  tanda === "panen"
    ? `Fase ${nama} ditambahkan tanpa tanda panen karena musim ini sudah punya fase panen.`
    : `Fase ${nama} ditambahkan tanpa tanda keluar rambut karena musim ini sudah punya fase bertanda itu.`;
export const peringatanFaseHstBentrok = (nama: string) =>
  `Fase ${nama} ditambahkan tanpa HST mulai karena HST mulainya sama dengan fase lain di musim ini.`;
/** Baris sumber tanpa HST hanya sah di fase panen; tanpa fase panen di musim tujuan baris itu tidak ditulis. */
export const peringatanPanenTanpaHstDilewati = (n: number) =>
  `${n} baris tanpa HST tidak disalin karena musim ini tidak punya fase panen. Tandai satu fase sebagai fase panen, atau tambahkan barisnya dengan HST.`;
export const PERINGATAN_PARAMETER_DIISI ="Parameter tanam musim ini diisi dari sumber karena musim ini belum punya parameter.";
/** Susun ulang "ganti": catatan dan tanda "Tidak dikerjakan" yang barisnya tidak punya padanan tunggal (HST, bahan, kegiatan). */
export const peringatanKaitanLepas = (n: number) =>
  `${n} kaitan catatan atau tanda "Tidak dikerjakan" tidak menemukan baris baru yang sama (HST, bahan, dan kegiatan). Kaitan itu dilepas; periksa Jadwal › Terlewat.`;

export const peringatanBahanHilang = (n: number) =>
  n === 1
    ? "1 baris memakai bahan yang sudah dihapus. Baris tetap dibuat tanpa bahan."
    : `${n} baris memakai bahan yang sudah dihapus. Baris tetap dibuat tanpa bahan.`;
export const peringatanJenisKerjaHilang = (n: number) =>
  n === 1
    ? "1 baris memakai jenis kerja yang sudah dihapus. Baris tetap dibuat tanpa jenis kerja."
    : `${n} baris memakai jenis kerja yang sudah dihapus. Baris tetap dibuat tanpa jenis kerja.`;

// ---------------------------------------------------------------------------
// Templat
// ---------------------------------------------------------------------------

export const PESAN_SUMBER_TEMPLAT_TIDAK_ADA = "Musim tidak ditemukan di kebun ini.";
export const PESAN_SUMBER_TEMPLAT_KOSONG = "Musim ini belum punya timeline, jadi belum bisa disimpan sebagai templat.";
export const pesanTemplatKembar = (nama: string) => `Templat bernama ${nama} sudah ada. Pakai nama lain.`;
export const PESAN_BARIS_TEMPLAT_TIDAK_ADA = "Baris templat tidak ditemukan atau sudah dihapus. Muat ulang halaman.";
export const PESAN_FASE_TEMPLAT_TIDAK_ADA = "Fase templat tidak ditemukan atau sudah dihapus. Muat ulang halaman.";
export const PESAN_PINDAH_TEMPLAT = "Baris templat tidak bisa dipindah ke templat lain.";
export const pesanFaseTemplatKembar = (nama: string) => `Fase ${nama} sudah ada di templat ini.`;
export const PESAN_FASE_PANEN_GANDA = "Templat ini sudah punya fase panen. Lepas tandanya dulu dari fase itu.";
export const PESAN_FASE_PANEN_DAN_RAMBUT = "Fase panen tidak bisa sekaligus menjadi penanda keluar rambut.";
export const PESAN_FASE_RAMBUT_GANDA ="Templat ini sudah punya fase bertanda keluar rambut. Lepas tandanya dulu dari fase itu.";
export const pesanFaseHstKembar = (nama: string) => `HST mulai sama dengan fase ${nama}. Pakai HST mulai lain.`;
export const PERINGATAN_FASE_PANEN_HST = "HST mulai fase panen dikosongkan: mulai panen mengikuti umur panen di parameter.";
export const pesanFaseTemplatDipakai = (n: number) =>
  `Fase ini dipakai ${n} baris templat. Ganti fasenya dulu di baris tersebut.`;
/** Tanda panen tidak boleh dilepas selama baris tanpa HST masih memakainya (HST hanya boleh kosong di fase panen). */
export const pesanFaseTemplatPanenDipakai = (n: number) =>
  `Fase ini dipakai ${n} baris templat tanpa HST. Isi HST baris itu dulu sebelum melepas tanda panen.`;
export const sumberMusim = (nama: string) => `Musim ${nama}`;
export const namaSalinan = (nama: string) => `${nama} (salinan)`;

// ---------------------------------------------------------------------------
// Susun pos anggaran dari timeline (D-14, cocok S-5/S-6/S-7)
// ---------------------------------------------------------------------------

export const PESAN_SIDIK_SUSUN = "Timeline atau anggaran berubah sejak pratinjau dibuka. Muat ulang pratinjau.";
export const PESAN_SUSUN_PERSIAPAN = "Musim persiapan tidak disusun dari timeline. Pilih musim produksi.";
export const PESAN_SUSUN_PILIHAN_ASING = "Ada bahan pilihan yang tidak ada di pratinjau. Muat ulang pratinjau.";
export const PESAN_SUSUN_PILIHAN_KEMBAR = "Bahan yang sama dipilih dua kali.";
export const pesanSusunTanpaSub = (bahan: string) => `Pilih sub kategori untuk pos ${bahan}.`;
export const PESAN_TAUTKAN_TIDAK_SAH =
  "Pos yang ditautkan harus pos isian yang masih ada di musim ini dengan sub kategori yang sama. Muat ulang pratinjau.";
export const PESAN_TAUTKAN_KEMBAR = "Satu pos isian hanya bisa ditautkan ke satu bahan.";
export const pesanTautkanSatuan = (bahan: string) =>
  `Satuan pos yang ditautkan berbeda dengan satuan ${bahan} di timeline. Pilih Buat pos baru, atau samakan satuan pos itu dulu.`;

export const alasanDosisKosong = (bahan: string) => `Dosis ${bahan} di timeline belum diisi.`;
export const alasanIsiKemasan = (bahan: string) =>
  `Isi kemasan ${bahan} belum diketahui, padahal sebagian dosisnya per kemasan dan sebagian per satuan pakai.`;
export const ALASAN_TANPA_LAHAN = "Belum ada lahan aktif yang ikut musim ini.";
export const ALASAN_TIDAK_LAGI = "Bahan ini tidak lagi dipakai di timeline musim ini.";
export const ALASAN_BAHAN_DIHAPUS = "Bahan pos ini sudah dihapus dari daftar bahan.";
export const CATATAN_POS_TETAP = "Pos yang sudah ada tidak diubah.";
export const peringatanSusunBelum = (n: number) =>
  n === 1
    ? "1 pos yang disusun tercatat belum diketahui sampai harga dan kuantitasnya lengkap."
    : `${n} pos yang disusun tercatat belum diketahui sampai harga dan kuantitasnya lengkap.`;
export const PESAN_SUSUN_TANPA_PERUBAHAN = "Pos anggaran sudah sesuai timeline. Tidak ada yang diubah.";

/** Kalimat dasar kuantitas per lahan di pratinjau (rancangan §6.2 Lembar Susun pos). */
export function teksLahanSusun(kode: string[], semuaAktif: boolean): string {
  if (kode.length === 0) return ALASAN_TANPA_LAHAN;
  if (semuaAktif) return `Musim ini belum memilih lahan yang ikut, jadi kuantitas diisi untuk semua lahan aktif: ${kode.join(", ")}.`;
  return `Musim ini diikuti ${kode.join(", ")}, jadi kuantitas diisi per lahan yang ikut.`;
}
