/**
 * Nama dan kalimat tetap Laporan (rancangan Tahap 4 D-22; keputusan kritik: ux W-3, S-2, S-4, S-9; akuntansi S-5).
 *
 * Copy layar ada di sini, bukan di `label.ts` mesin. Kalimat yang memuat angka disusun di `teks.ts` dari potongan
 * di sini. Aman untuk klien (K-8).
 */
import type { HasilSusunTutupBuku } from "@/inti/hitung/jenis";
import type { KodePeriksa } from "@/inti/catat/tutup/periksa";
import type { HalamanLaporan } from "./gerbang";
import type { KelompokLaporan, KodeLaporan } from "./jenis";

// ---------------------------------------------------------------------------
// Indeks dan halaman
// ---------------------------------------------------------------------------

export const NAMA_LAPORAN: Readonly<Record<KodeLaporan, string>> = {
  tutup_buku: "Tutup buku musim",
  laba: "Laba per musim",
  bagi_hasil: "Bagi hasil",
  neraca: "Neraca",
  anggaran: "Anggaran vs realisasi",
  kebutuhan_dana: "Kebutuhan dana",
  tenaga_kerja: "Tenaga kerja",
  stok: "Stok saprodi",
  harga_jual: "Riwayat harga jual",
  kelayakan: "Kelayakan dan proyeksi",
};

export const KELOMPOK_LAPORAN: Readonly<Record<KodeLaporan, KelompokLaporan>> = {
  tutup_buku: "Musim",
  laba: "Musim",
  bagi_hasil: "Musim",
  neraca: "Keuangan",
  anggaran: "Keuangan",
  kebutuhan_dana: "Keuangan",
  tenaga_kerja: "Operasional",
  stok: "Operasional",
  harga_jual: "Operasional",
  kelayakan: "Operasional",
};

export const URUTAN_KELOMPOK: readonly KelompokLaporan[] = ["Musim", "Keuangan", "Operasional"];

/**
 * Baris indeks Kelayakan bila modul tidak memberi kalimat (kait `ringkasLaporan` kosong, misalnya tanpa musim berjalan).
 * Kalimat berangka datang dari modul (rancangan Tahap 5 D-25).
 */
export const TEKS_INDEKS_KELAYAKAN_KOSONG = "Belum ada musim berjalan";

/**
 * Laporan › Kelayakan untuk penonton N tanpa L (rancangan Tahap 5 §6.2): pengganti baris PR-9 (bagian bagi hasil),
 * PR-10 (balik modal), dan KL-6 (R/C realisasi), yang bergerbang N∧L.
 */
export const TEKS_KELAYAKAN_TANPA_L =
  "Bagian Pengelola dan Pemodal, lama balik modal, dan R/C realisasi hanya terbuka bila Pemodal mengizinkan \"melihat laba per musim dan bagi hasil\".";

/** Kalimat kartu tertutup per halaman (sakelar disebut dengan judul di Pengaturan › Anggota). */
export const TEKS_TERTUTUP: Readonly<Record<HalamanLaporan, string>> = {
  tutup_buku: "Tutup buku hanya dilakukan Pemodal.",
  laba: "Laba per musim hanya terbuka bila Pemodal mengizinkan \"melihat laba per musim dan bagi hasil\".",
  bagi_hasil: "Bagi hasil hanya terbuka bila Pemodal mengizinkan \"melihat laba per musim dan bagi hasil\".",
  harga_jual: "Riwayat harga jual hanya terbuka bila Pemodal mengizinkan \"melihat laba per musim dan bagi hasil\".",
  neraca: "Neraca hanya terbuka bila Pemodal mengizinkan \"melihat neraca, investasi, anggaran, dan proyeksi\".",
  anggaran: "Anggaran vs realisasi hanya terbuka bila Pemodal mengizinkan \"melihat neraca, investasi, anggaran, dan proyeksi\".",
  kebutuhan_dana: "Kebutuhan dana hanya terbuka bila Pemodal mengizinkan \"melihat neraca, investasi, anggaran, dan proyeksi\".",
  aset: "Daftar aset hanya terbuka bila Pemodal mengizinkan \"melihat neraca, investasi, anggaran, dan proyeksi\".",
  kelayakan: "Kelayakan dan proyeksi hanya terbuka bila Pemodal mengizinkan \"melihat neraca, investasi, anggaran, dan proyeksi\".",
  tenaga_kerja:
    "Laporan tenaga kerja memuat upah dan kasbon pekerja, jadi hanya terbuka bila Pemodal mengizinkan \"melihat seluruh transaksi, termasuk pembayaran Kas Pemodal\". Kegiatan Anda tetap ada di Buku › Kegiatan.",
  stok: "Stok saprodi belum bisa dibuka.",
};

/**
 * Pilihan bawaan pemilih musim yang mencakup semua musim (Laporan › Anggaran kartu sub kategori, Tahap 6 D-30). Juga
 * label kop/kepala cetak untuk laporan yang mencakup semua musim (catatan-cetak §4; kritik ux S-6).
 */
export const TEKS_SEMUA_MUSIM = "Semua musim";

/** Indeks untuk Pengelola tanpa satu pun laporan terbuka. */
export const TEKS_INDEKS_KOSONG = "Belum ada laporan yang dibuka Pemodal untuk Anda.";

// ---------------------------------------------------------------------------
// Pos pernyataan (ATURAN §6, §7, §9 kolom "Pos")
// ---------------------------------------------------------------------------

export type KodeLb = "LB-1" | "LB-2" | "LB-3" | "LB-4" | "LB-5" | "LB-6" | "LB-7" | "LB-8";
export type KodeBh = "BH-1" | "BH-2" | "BH-3" | "BH-4" | "BH-5" | "BH-6" | "BH-7" | "BH-8" | "BH-9";

export const NAMA_LB: Readonly<Record<KodeLb, string>> = {
  "LB-1": "Penerimaan bersih",
  "LB-2": "Biaya usahatani langsung",
  "LB-3": "Beban persiapan",
  "LB-4": "Bagian sewa",
  "LB-5": "Laba usahatani",
  "LB-6": "Panen dan biaya pokok",
  "LB-7": "Laba bersih kebun",
  "LB-8": "Biaya umum musim",
};

export const NAMA_BH: Readonly<Record<KodeBh, string>> = {
  "BH-1": "Bagian biaya umum",
  "BH-2": "Penyusutan alat",
  "BH-3": "Laba musim",
  "BH-4": "Bagian Pengelola",
  "BH-5": "Bagian Pemodal",
  "BH-6": "Keterangan",
  "BH-7": "Dibayarkan ke Pengelola",
  "BH-8": "Rugi dibawa dan dasar bagi",
  "BH-9": "Tutup buku musim",
};

/** Baris BH-7 dan D-7 di kartu bagi hasil. */
export const NAMA_BAYAR = {
  piutang_dipotong: "Dipotong piutang Pengelola",
  dibayarkan: "Dibayarkan ke Pengelola",
  dibayar_tunai: "Sudah dibayar tunai",
  sisa: "Sisa",
  lunas: "Lunas",
  saldo_rugi_awal: "Saldo rugi awal",
  dasar_bagi: "Dasar bagi",
  saldo_rugi_akhir: "Saldo rugi dibawa",
  hutang_bagi_hasil: "Hutang bagi hasil ke Pengelola",
  saldo_rugi: "Saldo rugi dibawa",
  saldo_piutang: "Saldo piutang Pengelola",
} as const;

export type KodePosNeraca =
  | "NR-1.1"
  | "NR-1.2"
  | "NR-1.3"
  | "NR-1.4"
  | "NR-1"
  | "NR-2.1"
  | "NR-2.2"
  | "NR-2.3"
  | "NR-2.4"
  | "NR-2.5"
  | "NR-2"
  | "NR-3"
  | "NR-4.1"
  | "NR-4.2"
  | "NR-4.3"
  | "NR-4.4"
  | "NR-4"
  | "NR-5.1"
  | "NR-5.2"
  | "NR-5.3"
  | "NR-5.4"
  | "NR-5.5"
  | "NR-5.6"
  | "NR-5"
  | "NR-6";

/** ATURAN §9 kolom "Pos". */
export const NAMA_POS_NERACA: Readonly<Record<KodePosNeraca, string>> = {
  "NR-1.1": "Kas dana operasional di Pengelola",
  "NR-1.2": "Piutang Pengelola",
  "NR-1.3": "Sewa lahan dibayar di muka",
  "NR-1.4": "Biaya tanaman dalam proses",
  "NR-1": "Aset lancar",
  "NR-2.1": "Tanah",
  "NR-2.2": "Alat pertanian dan kendaraan",
  "NR-2.3": "Infrastruktur",
  "NR-2.4": "Investasi lainnya",
  "NR-2.5": "Akumulasi penyusutan",
  "NR-2": "Aset tetap",
  "NR-3": "Aset lain dari hutang lainnya",
  "NR-4.1": "Hutang pembelian tanah",
  "NR-4.2": "Hutang sewa lahan",
  "NR-4.3": "Hutang lainnya",
  "NR-4.4": "Hutang bagi hasil ke Pengelola",
  "NR-4": "Kewajiban",
  "NR-5.1": "Modal disetor Pemodal",
  "NR-5.2": "Penerimaan bersih hasil panen",
  "NR-5.3": "Hasil panen diserahkan ke Pemodal",
  "NR-5.4": "Biaya pokok musim selesai",
  "NR-5.5": "Beban umum dan penyusutan",
  "NR-5.6": "Bagian laba Pengelola",
  "NR-5": "Ekuitas",
  "NR-6": "Kontrol neraca",
};

export const TEKS_TOTAL_ASET = "Total aset";
export const TEKS_TOTAL_PASIVA = "Total kewajiban dan ekuitas";
// Tanpa kode internal di kalimat tampil (walkthrough S-4): NR-5.2 dan NR-5.3 disebut dengan namanya.
export const TEKS_CATATAN_NERACA =
  "Hasil panen dianggap langsung diterima Pemodal: penerimaan bersih hasil panen dan hasil panen yang diserahkan ke Pemodal saling meniadakan.";
export const TEKS_NERACA_TANPA_L =
  "Sisi kewajiban dan ekuitas terbuka bila Pemodal juga mengizinkan \"melihat laba per musim dan bagi hasil\".";

// ---------------------------------------------------------------------------
// Tutup buku
// ---------------------------------------------------------------------------

export type AlasanTolakTutup = Extract<HasilSusunTutupBuku, { boleh: false }>["alasan"];

/** Pesan Indonesia untuk setiap alasan penolakan BH-9. */
export const TEKS_ALASAN_TUTUP: Readonly<Record<AlasanTolakTutup, string>> = {
  bukan_musim_produksi: "Hanya musim produksi yang bisa ditutup bukunya.",
  sudah_ditutup: "Musim ini sudah ditutup bukunya.",
  musim_sebelumnya_terbuka: "Musim produksi sebelumnya belum ditutup. Tutup musim itu dulu.",
  penjualan_belum_lengkap: "Masih ada penjualan musim ini tanpa berat atau harga. Lengkapi dulu.",
  belum_ada_penjualan: "Belum ada penjualan musim ini. Catat penjualan atau tandai gagal panen.",
};

/** Judul netral tiap butir pemeriksaan (kalimat beserta angkanya: `teksPeriksa` di teks.ts). */
export const JUDUL_PERIKSA: Readonly<Record<KodePeriksa, string>> = {
  "P-1": "Musim dibuka",
  "P-2": "Musim sebelumnya ditutup",
  "P-3": "Penjualan",
  "P-4": "Penjualan lengkap",
  "P-5": "Tanggal tutup",
  "P-6": "Kasbon upah",
  "P-7": "Sub kategori transaksi musim ini",
  "S-1": "Kontrol data dan neraca",
  "S-2": "Entri diperiksa",
  "S-3": "Semua lahan sudah dipanen",
  "S-4": "Data musim ini lengkap",
  "S-5": "Kegiatan rencana",
  "S-6": "Upah yang belum dicatat",
  "S-7": "Saldo piutang Pengelola",
  "S-8": "Biaya yang belum punya musim",
  "S-9": "Perlakuan rugi dan porsi",
  "S-10": "Musim penanggung di tahun usaha ini",
  "I-1": "Sesudah tanggal tutup",
  "I-2": "Kegiatan ikut terkunci",
};

/** D-9 */
export const PESAN_SIDIK_BASI = "Angka musim ini berubah sejak halaman dibuka. Periksa angka terbaru lalu tutup lagi.";
/** D-14 */
export const PESAN_BATAL_BUKAN_TERAKHIR = "Hanya tutup buku musim yang ditutup paling akhir yang bisa dibatalkan.";
/** D-15 */
export const PESAN_BAYAR_TANPA_TUTUP = "Bagi hasil hanya bisa dibayar untuk musim yang sudah ditutup bukunya.";
export const PESAN_BAYAR_LUNAS = "Bagi hasil musim ini sudah lunas.";
export const PESAN_UANG_MUKA = "Uang muka bagi hasil dicatat sebagai kasbon pribadi.";

/** Kotak oker "Sesudah ditutup" (kritik ux W-3, menggantikan teks prototipe). */
export const TEKS_SESUDAH_DITUTUP =
  "Angka di atas disimpan dan tidak berubah lagi. Entri yang dicakup terkunci. Pemodal bisa membatalkan tutup buku musim yang ditutup paling akhir, selama pembayaran bagi hasilnya belum dicatat.";
/** Musim terbuka di Tutup buku: status *Sementara* sudah ada di pemilih musim (§4.10), kalimat ini tidak mengulangnya. */
export const TEKS_ANGKA_SEMENTARA = "Angka di bawah masih bisa berubah. Sesudah musim ditutup, angka ini disimpan dan tidak berubah lagi.";
export const TEKS_CATATAN_PIUTANG =
  "Piutang yang dipotong adalah saldo pada tanggal tutup. Pembayaran tunainya dicatat terpisah di Laporan › Bagi hasil.";
export const TEKS_GAGAL_PANEN_KONFIRMASI = "Musim ini ditandai gagal panen; penerimaan dihitung Rp 0.";
/** Baris kelompok saran saat tidak ada saran dan tidak ada butir wajib gagal; tanda ✓ dirender sebagai ikon aria-hidden. */
export const TEKS_TANPA_CATATAN = "Tidak ada catatan yang perlu dibereskan";
/** Kartu "Biaya umum musim ini per sub kategori": tautan membuka transaksi utuh, bukan bagian musim. */
export const TEKS_LABA_PER_SUB_TAUTAN =
  "Tautan membuka transaksi utuh di rentang tanggalnya. Biaya yang dibagi dengan musim lain tampil penuh, jadi jumlahnya bisa lebih besar.";
export const TEKS_PARAMETER_TIDAK_TERSIMPAN = "Parameter saat tutup tidak tersimpan";
export const TEKS_TOMBOL_GAGAL_PANEN = { tandai: "Tandai gagal panen", batal: "Batalkan tanda gagal panen" } as const;
export const TEKS_BATAL_TUTUP = {
  tombol: "Batalkan tutup buku",
  ya: "Ya, batalkan tutup buku",
  isi: "Angka musim ini akan dihitung ulang dari data sekarang dan entrinya bisa diubah lagi.",
} as const;
export const TEKS_P6_CARA_LUNAS = "Tandai lunas di Hari ini Pengelola, atau ubah statusnya di Buku › Transaksi";

// ---------------------------------------------------------------------------
// Kosong
// ---------------------------------------------------------------------------

export const TEKS_KOSONG = {
  laba: "Belum ada musim produksi. Buka musim di Pengaturan › Tahun usaha dan musim.",
  tutup_buku: "Tidak ada musim yang bisa ditutup. Buka musim di Pengaturan › Tahun usaha dan musim.",
  neraca: "Belum ada transaksi. Neraca terisi setelah pembayaran pertama dicatat.",
  anggaran: "Anggaran belum diisi.",
  tenaga_kerja: "Belum ada kegiatan tercatat.",
  harga_jual: "Belum ada penjualan. Harga jual tampil setelah panen pertama dicatat.",
  aset: "Belum ada aset. Aset dibuat saat mencatat pembelian Alat atau Infrastruktur.",
  pos_anggaran: "Belum ada pos anggaran. Tambahkan pos pertama.",
  pos_tanpa_sub: "Buat kategori dan sub kategori dulu di Pengaturan › Daftar pilihan.",
  bagi_hasil_pemodal: "Bagi hasil menjadi tetap saat musim ditutup. Tutup buku di Laporan › Tutup buku musim.",
  bagi_hasil_pengelola: "Bagi hasil menjadi tetap saat Pemodal menutup buku musim.",
  bayar_tanpa_sisa: "Tidak ada bagi hasil yang belum dibayar",
} as const;
