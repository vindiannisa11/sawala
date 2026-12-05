/**
 * Jenis data mesin hitung inti (RANCANGAN §6, ATURAN-HITUNG).
 *
 * Masukan: `DataHitung`, potret satu usaha berupa objek biasa. Bentuk barisnya mengikuti kolom basis data
 * (nama kolom sama, id berupa string), sehingga pemuat (src/inti/akses/muat.ts) cukup memetakan baris hidup.
 * Alat uji membangun bentuk yang sama dari workbook Excel.
 *
 * Ketentuan masukan:
 * - Uang dan kuantitas berupa number dan BOLEH pecahan (workbook memuat Rp19.999,5).
 * - `null` berarti belum diketahui (tanda `?` di Excel); dihitung 0 dan dicatat belum lengkap (ATURAN §0).
 * - Tanggal berupa 'YYYY-MM-DD' (WIB). Mesin hitung tidak pernah membaca jam sistem; `opsi.hariIni` adalah masukan.
 * - Urutan larik bermakna. Daftar induk diurutkan menurut `urutan`, lalu urutan pencatatan. Baris data
 *   (transaksi, kegiatan, dana operasional, ...) diurutkan menurut urutan pencatatan. Mode setia memakai urutan ini
 *   sebagai "urutan baris" Excel (misalnya kegiatan terakhir = baris paling bawah, PL-6).
 * - Baris terhapus (dihapus_pada terisi) tidak pernah masuk. Tutup buku yang dibatalkan tidak masuk.
 *
 * Keluaran: satu jenis `Hasil*` per keluarga aturan. Semua dinyatakan di sini agar keluarga aturan yang dikerjakan
 * terpisah bisa saling bergantung lewat jenis yang tetap. Kode aturan ditulis pada komentar tiap ruas.
 */
import type { PeranKategori, JenisAkuntansi, PerlakuanRugi, KEPEMILIKAN_UNIT, JENIS_SIKLUS, STATUS_SIKLUS } from "../skema/induk";
import type {
  STATUS_TRANSAKSI,
  SUMBER_DANA,
  LINGKUP_UNIT,
  SATUAN_BELI,
  TERKAIT_HUTANG,
  CARA_KUANTITAS,
  CARA_PEMBULATAN,
  ASAL_POS,
} from "../skema/pembukuan";
import type { STATUS_KEGIATAN } from "../skema/operasional";

// ===========================================================================
// Dasar
// ===========================================================================

export type Id = string;
/** Tanggal kalender WIB 'YYYY-MM-DD'. */
export type Tanggal = string;

export type KepemilikanUnit = (typeof KEPEMILIKAN_UNIT)[number];
export type JenisSiklus = (typeof JENIS_SIKLUS)[number];
export type StatusSiklus = (typeof STATUS_SIKLUS)[number];
export type StatusTransaksi = (typeof STATUS_TRANSAKSI)[number];
export type SumberDana = (typeof SUMBER_DANA)[number];
export type LingkupUnit = (typeof LINGKUP_UNIT)[number];
export type SatuanBeli = (typeof SATUAN_BELI)[number];
export type TerkaitHutang = (typeof TERKAIT_HUTANG)[number];
export type CaraKuantitas = (typeof CARA_KUANTITAS)[number];
export type CaraPembulatan = (typeof CARA_PEMBULATAN)[number];
export type StatusKegiatan = (typeof STATUS_KEGIATAN)[number];
export type { PeranKategori, JenisAkuntansi, PerlakuanRugi };

/**
 * Opsi hitung.
 * - `hariIni`: tanggal acuan WIB ('YYYY-MM-DD'). Pengganti TODAY() Excel.
 * - `setia`: tiru Excel sepenuhnya (baris "Mode setia" di ATURAN-HITUNG dan bagian 19). Hanya untuk uji kecocokan;
 *   tidak pernah dipakai layar.
 */
export type OpsiHitung = { hariIni: Tanggal; setia: boolean };

// ===========================================================================
// Masukan: DataHitung
// ===========================================================================

/** Ambang sorotan (ATURAN 16.2). Isi awal sama dengan Excel; disimpan di pengaturan_usaha.ambang_sorotan (JSON). */
export type AmbangSorotan = {
  /** SR-1: KRITIS bila jatuh tempo ≤ hariIni + n hari (termasuk lewat). Bawaan 7. */
  hutang_kritis_hari: number;
  /** SR-1: PERHATIAN bila ≤ hariIni + n hari. Bawaan 30. */
  hutang_perhatian_hari: number;
  /** SR-2: KRITIS bila sisa < n × laju belanja (DO-7). Bawaan 3. */
  dana_kritis_kali_laju: number;
  /** SR-2: PERHATIAN bila sisa < n × laju. Bawaan 7. */
  dana_perhatian_kali_laju: number;
  /** SR-8: PERHATIAN bila kegiatan terhitung terakhir lebih dari n hari lalu. Bawaan 1. */
  update_perhatian_hari: number;
  /** SR-8: KRITIS bila lebih dari n hari lalu. Bawaan 3. */
  update_kritis_hari: number;
};

/** pengaturan_usaha (§5.2), hanya parameter hitung. `ambang_sorotan` sudah dibaca dan dilengkapi nilai bawaan. */
export type PengaturanHitung = {
  upah_per_hok: number;
  /** 0..1 */
  porsi_pengelola: number;
  potong_biaya_umum: boolean;
  potong_penyusutan: boolean;
  perlakuan_rugi: PerlakuanRugi;
  /** null: jatah belum diisi (DO-10, DO-11). */
  jatah_pribadi_per_minggu: number | null;
  siklus_per_tahun: number;
  masa_manfaat_persiapan_milik_tahun: number;
  /** Musim berjalan (KL, PR, PL-20..27, PL-32). */
  siklus_berjalan_id: Id | null;
  ambang_sorotan: AmbangSorotan;
};

export type UnitHitung = {
  id: Id;
  kode: string;
  nama: string | null;
  /** null: belum diisi; aturan memperlakukannya sebagai sewa dan mencatatnya belum lengkap (lihat rancang-hitung). */
  kepemilikan: KepemilikanUnit | null;
  /** Luas m² (ukuran unit); null belum diketahui. */
  ukuran: number | null;
  aktif: boolean;
  urutan: number;
};

export type TahunUsahaHitung = { id: Id; nama: string; mulai: Tanggal; akhir: Tanggal };

export type SiklusHitung = {
  id: Id;
  nama: string;
  komoditas: string | null;
  jenis: JenisSiklus;
  tahun_usaha_id: Id;
  tanggung_biaya_bersama: boolean;
  status: StatusSiklus;
  tanggal_buka: Tanggal | null;
  tanggal_tutup: Tanggal | null;
  gagal_panen: boolean;
  urutan: number;
};

export type KategoriHitung = { id: Id; nama: string; peran: PeranKategori | null; urutan: number; aktif: boolean };

export type SubKategoriHitung = { id: Id; kategori_id: Id; nama: string; jenis: JenisAkuntansi; urutan: number; aktif: boolean };

export type SatuanHitung = { id: Id; nama: string; tanda_hok: boolean; urutan: number; aktif: boolean };

export type BahanHitung = {
  id: Id;
  nama: string;
  satuan_pakai_id: Id;
  kemasan_beli_id: Id | null;
  /** Isi satu kemasan dalam satuan pakai; null belum diketahui (ST-4 "Isi kemasan ?"). */
  isi_per_kemasan: number | null;
  /** null: pemeriksaan Menipis dilewati. */
  batas_menipis: number | null;
  stok_awal: number;
  urutan: number;
  aktif: boolean;
};

export type JenisKegiatanHitung = { id: Id; nama: string; tanda_olah_lahan: boolean; urutan: number; aktif: boolean };

export type TransaksiHitung = {
  id: Id;
  tanggal: Tanggal;
  no_bukti: string;
  /** null: belum diklasifikasi (KD-6). */
  sub_kategori_id: Id | null;
  lingkup_unit: LingkupUnit;
  /** Terisi bila lingkup_unit = 'unit'. */
  unit_id: Id | null;
  /** null berarti Umum (tidak terikat musim). */
  siklus_id: Id | null;
  tahun_usaha_id: Id | null;
  uraian: string | null;
  satuan_id: Id | null;
  kuantitas: number | null;
  harga_satuan: number | null;
  /** Rupiah dibayar. null: belum diketahui; TX-1 mengisinya dari kuantitas × harga bila keduanya ada. */
  jumlah: number | null;
  status: StatusTransaksi;
  /** Mode setia HT-1 mencocokkan nama ini dengan hutang.pihak. */
  dibayar_ke: string | null;
  sumber_dana: SumberDana;
  bahan_id: Id | null;
  satuan_beli: SatuanBeli | null;
  hutang_id: Id | null;
  aset_id: Id | null;
};

export type DanaOperasionalHitung = { id: Id; tanggal: Tanggal; jumlah: number; uraian: string | null };

export type HutangHitung = {
  id: Id;
  tanggal: Tanggal;
  pihak: string;
  /** Mode setia HT-6 menentukan golongan dari teks ini. */
  uraian: string | null;
  jumlah_awal: number;
  jatuh_tempo: Tanggal | null;
  terkait: TerkaitHutang;
  tahun_usaha_id: Id | null;
  /** Lahan hutang sewa (LB-4, PL-22). */
  unit_id: Id | null;
  transaksi_asal_id: Id | null;
};

export type AsetHitung = { id: Id; nama: string; umur_tahun: number | null };

export type PenjualanHitung = {
  id: Id;
  tanggal: Tanggal;
  unit_id: Id | null;
  siklus_id: Id | null;
  berat_kg: number | null;
  harga_per_kg: number | null;
  potongan_per_kg: number;
};

export type KegiatanHitung = {
  id: Id;
  tanggal: Tanggal;
  unit_id: Id | null;
  /** null: jenis di luar daftar (mode setia: "Sumur"); tidak masuk rekap per jenis Excel (TK-9). */
  jenis_kegiatan_id: Id | null;
  uraian: string | null;
  jumlah_pekerja: number | null;
  pekerja_harian: boolean;
  porsi_hok: number | null;
  status: StatusKegiatan;
  kondisi: string | null;
  /**
   * Rujukan baris modul (rancangan Tahap 6 D-27; misalnya baris timeline). Mesin inti tidak membacanya; dipakai TL-12
   * modul. Opsional agar pembaca workbook dan data uji tidak berubah.
   */
  rujukan_modul?: Id | null;
};

export type PemakaianBahanHitung = { id: Id; kegiatan_id: Id; bahan_id: Id; jumlah: number | null };

export type AnggaranPosHitung = {
  id: Id;
  kelompok: string | null;
  uraian: string;
  satuan_id: Id | null;
  harga_satuan: number | null;
  cara_kuantitas: CaraKuantitas;
  kebutuhan_per_1000: number | null;
  cara_pembulatan: CaraPembulatan;
  /** Cara "total": diisi langsung; null belum diketahui. */
  kuantitas_total: number | null;
  /** Cara "lumpsum": rupiah diisi langsung; null belum diketahui. */
  jumlah: number | null;
  sub_kategori_id: Id | null;
  /** null berarti Umum. */
  siklus_id: Id | null;
  urutan: number;
  /**
   * Bahan pos susun dan asal pos (rancangan Tahap 6 D-31; kritik BB-4): dimuat untuk harga daftar belanja modul, tidak
   * dibaca mesin anggaran. Opsional agar pembaca workbook tidak berubah.
   */
  bahan_id?: Id | null;
  asal?: (typeof ASAL_POS)[number] | null;
};

/**
 * Kuantitas pos per unit (cara "per unit"). Baris tidak ada = tidak berlaku untuk unit itu;
 * baris dengan kuantitas null = belum diketahui (Excel `?`).
 */
export type AnggaranPosUnitHitung = { id: Id; pos_id: Id; unit_id: Id; kuantitas: number | null };

/** Bagian beban persiapan (LB-3) yang diterima sebuah musim dari satu dasar (lahan, siklus persiapan). */
export type RincianBebanPersiapan = { unit_id: Id | null; siklus_persiapan_id: Id; jumlah: number };
/** Bagian sewa (LB-4) yang diterima sebuah musim dari satu dasar (lahan, tahun usaha). unit_id null: sewa tanpa lahan. */
export type RincianBagianSewa = { unit_id: Id | null; tahun_usaha_id: Id; jumlah: number };
/** Bagian sebuah transaksi Biaya Umum yang dibebankan ke musim (LB-8). */
export type RincianBiayaUmum = { transaksi_id: Id; sub_kategori_id: Id | null; jumlah: number };

/** Angka laba sebuah musim (LB-1 sampai LB-6, LB-8), dengan rincian yang diperlukan "dibebankan merata". */
export type AngkaLabaMusim = {
  /** LB-1 */
  penerimaan_bersih: number;
  /** LB-2 */
  bu_langsung: number;
  /** LB-3 */
  beban_persiapan: number;
  /** LB-4 */
  bagian_sewa: number;
  /** LB-5 */
  laba_usahatani: number;
  /** LB-6 */
  panen_kg: number;
  /** LB-6; null bila panen 0. */
  biaya_pokok_per_kg: number | null;
  /** LB-8 */
  biaya_umum_musim: number;
  beban_persiapan_rinci: RincianBebanPersiapan[];
  bagian_sewa_rinci: RincianBagianSewa[];
  biaya_umum_rinci: RincianBiayaUmum[];
};

/** Kode keterangan bagi hasil (BH-6). Label di label.ts. */
export type KeteranganBagiHasil =
  | "belum_ditutup"
  | "rugi_dibawa"
  | "rugi_ditanggung_pemodal"
  | "rugi_dibagi_porsi"
  | "laba_menutup_rugi"
  | "siap_dibagi";

/** Angka bagi hasil sebuah musim (BH-1 sampai BH-8). Ruas piutang null untuk musim yang belum ditutup. */
export type AngkaBagiHasilMusim = {
  /** BH-1 */
  bagian_biaya_umum: number;
  /** BH-2 */
  penyusutan: number;
  /** BH-3 */
  laba_musim: number;
  /** BH-8 */
  saldo_rugi_awal: number;
  /** BH-8 */
  dasar_bagi: number;
  /** BH-8 */
  saldo_rugi_akhir: number;
  /** BH-4 */
  bagian_pengelola: number;
  /** BH-5 */
  bagian_pemodal: number;
  /** BH-6 */
  keterangan: KeteranganBagiHasil;
  /** BH-7: saldo piutang Pengelola pada tanggal tutup. */
  saldo_piutang: number | null;
  /** BH-7 */
  piutang_dipotong: number | null;
  /** BH-7 */
  dibayarkan: number | null;
  /** BH-7: dibawa ke musim berikutnya. */
  saldo_piutang_sesudah: number | null;
};

/** Parameter bagi hasil yang berlaku saat musim ditutup (BH-9 versi 2; rancangan Tahap 4 D-8). */
export type ParameterTutupBuku = {
  porsi_pengelola: number;
  potong_biaya_umum: boolean;
  potong_penyusutan: boolean;
  perlakuan_rugi: PerlakuanRugi;
  siklus_per_tahun: number;
};

/** tutup_buku.angka versi 1 (tanpa parameter). Hanya dibaca; penulis selalu menulis versi 2. */
export type AngkaTutupBukuV1 = { versi: 1; laba: AngkaLabaMusim; bagi_hasil: AngkaBagiHasilMusim };
/** tutup_buku.angka versi 2: versi 1 ditambah parameter bagi hasil saat tutup (D-8). */
export type AngkaTutupBukuV2 = { versi: 2; laba: AngkaLabaMusim; bagi_hasil: AngkaBagiHasilMusim; parameter: ParameterTutupBuku };
/**
 * Isi kolom tutup_buku.angka (BH-9). Dibaca dan diperiksa oleh simpanan.ts. Versi 1 dibaca apa adanya (tanpa
 * peningkatan); mesin hanya memakai `laba` dan `bagi_hasil`, yang sama di kedua versi.
 */
export type AngkaTutupBuku = AngkaTutupBukuV1 | AngkaTutupBukuV2;

/** tutup_buku yang berlaku (belum dibatalkan). */
export type TutupBukuHitung = {
  id: Id;
  siklus_id: Id;
  tanggal_tutup: Tanggal;
  angka: AngkaTutupBuku;
  /** Transaksi yang angkanya (seluruh atau sebagian) masuk musim ini; entrinya terkunci. */
  transaksi_dicakup: Id[];
  /**
   * Lahan yang ikut musim saat ditutup (rancangan Tahap 6 D-28): kunci kegiatan per lahan. null/tidak ada = kunci
   * menurut tanggal saja (baris lama). Tidak dibaca mesin hitung.
   */
  unit_dicakup?: Id[] | null;
};

export type PembayaranBagiHasilHitung = { id: Id; tanggal: Tanggal; siklus_id: Id; jumlah_dibayar: number };

/**
 * Masukan generik dari modul jenis usaha. Inti tidak mengenal tanaman; modul mengisinya dari datanya sendiri
 * (Tanaman: baris `tanam`). Lihat HitungModul di src/inti/kontrak/modul.ts.
 */
export type MasukanModul = {
  /**
   * Unit yang ikut tiap siklus (PL-32, PL-33, PL-24: pos tanpa rincian per unit dan BU berlahan Umum dibagi ke unit
   * yang ikut menurut luasnya; pembagianBersamaSiklus).
   * null, atau siklus produksi tanpa satu pun baris: semua unit aktif dianggap ikut siklus itu.
   */
  keikutsertaan: { siklus_id: Id; unit_id: Id }[] | null;
  /** SR-7: unit aktif yang belum dimulai pada siklus berjalan (Tanaman: tanpa tanggal tanam). null: sorotan OK. */
  unit_belum_mulai: Id[] | null;
};

export const MASUKAN_MODUL_KOSONG: MasukanModul = { keikutsertaan: null, unit_belum_mulai: null };

/** Potret satu usaha untuk mesin hitung. */
export type DataHitung = {
  usaha_id: Id;
  pengaturan: PengaturanHitung;
  unit: UnitHitung[];
  tahun_usaha: TahunUsahaHitung[];
  siklus: SiklusHitung[];
  kategori: KategoriHitung[];
  sub_kategori: SubKategoriHitung[];
  satuan: SatuanHitung[];
  bahan: BahanHitung[];
  jenis_kegiatan: JenisKegiatanHitung[];
  transaksi: TransaksiHitung[];
  dana_operasional: DanaOperasionalHitung[];
  hutang: HutangHitung[];
  aset: AsetHitung[];
  penjualan: PenjualanHitung[];
  kegiatan: KegiatanHitung[];
  pemakaian_bahan: PemakaianBahanHitung[];
  anggaran_pos: AnggaranPosHitung[];
  anggaran_pos_unit: AnggaranPosUnitHitung[];
  tutup_buku: TutupBukuHitung[];
  pembayaran_bagi_hasil: PembayaranBagiHasilHitung[];
  masukan_modul: MasukanModul;
};

// ===========================================================================
// Indeks: turunan baris yang dipakai semua keluarga (dibangun indeks.ts)
// ===========================================================================

/** Transaksi beserta TX-1 dan TX-2. */
export type TransaksiTerklasifikasi = TransaksiHitung & {
  /** TX-1: jumlah, atau kuantitas × harga satuan bila jumlah kosong dan keduanya terisi; 0 bila tetap tak diketahui. */
  nilai: number;
  nilai_diketahui: boolean;
  /** TX-2 */
  kategori_id: Id | null;
  /** TX-2; null bila sub kategori kosong atau tidak ditemukan. */
  jenis: JenisAkuntansi | null;
  peran: PeranKategori | null;
};

/** Kegiatan beserta TK-1 dan posisi pencatatannya (0, 1, 2, ... menurut urutan larik). */
export type KegiatanTerindeks = KegiatanHitung & { orang_hok: number | null; urutan_catat: number };

/** Penjualan beserta penerimaan per baris (dasar LB-1, AK-2, AK-3). */
export type PenjualanTerindeks = PenjualanHitung & {
  /** berat × harga; 0 bila salah satunya kosong. */
  penerimaan_kotor: number;
  /** berat × harga − berat × potongan. */
  penerimaan_bersih: number;
};

export type IndeksHitung = {
  unit: Map<Id, UnitHitung>;
  tahun_usaha: Map<Id, TahunUsahaHitung>;
  siklus: Map<Id, SiklusHitung>;
  kategori: Map<Id, KategoriHitung>;
  sub_kategori: Map<Id, SubKategoriHitung>;
  satuan: Map<Id, SatuanHitung>;
  bahan: Map<Id, BahanHitung>;
  jenis_kegiatan: Map<Id, JenisKegiatanHitung>;
  hutang: Map<Id, HutangHitung>;
  aset: Map<Id, AsetHitung>;
  anggaran_pos: Map<Id, AnggaranPosHitung>;
  /** Urutan sama dengan data.transaksi. */
  transaksi: TransaksiTerklasifikasi[];
  /** Semua kegiatan, urutan pencatatan. */
  kegiatan: KegiatanTerindeks[];
  /** Kegiatan terhitung: status selesai (ATURAN §0). */
  kegiatan_terhitung: KegiatanTerindeks[];
  penjualan: PenjualanTerindeks[];
  /** Unit aktif menurut urutan. */
  unit_aktif: UnitHitung[];
  /** Σ luas unit aktif (luas kosong dihitung 0). */
  luas_total: number;
  /** Porsi luas unit aktif; unit tidak aktif tidak ada di peta (porsi 0). */
  porsi_luas: Map<Id, number>;
  /** Semua siklus berurutan: tahun_usaha.mulai, urutan, tanggal_buka, lalu urutan larik. */
  siklus_urut: SiklusHitung[];
  /** Siklus berjenis produksi, berurutan. */
  musim_produksi: SiklusHitung[];
  /** Musim penanggung: produksi dan tanggung_biaya_bersama, berurutan. */
  musim_penanggung: SiklusHitung[];
  /** maks(1, banyaknya musim penanggung): pembagi n mode setia (AL C15). */
  n: number;
  /** Tutup buku berlaku per siklus. */
  tutup_buku: Map<Id, TutupBukuHitung>;
  /** Unit yang ikut tiap siklus (MasukanModul.keikutsertaan; siklus produksi tanpa baris: semua unit aktif). */
  unit_ikut: Map<Id, Id[]>;
};

/** Satu-satunya argumen pertama setiap fungsi keluarga aturan. */
export type KonteksHitung = { data: DataHitung; opsi: OpsiHitung; ix: IndeksHitung };

// ===========================================================================
// Kode status (label di label.ts: LABEL_EXCEL dan LABEL_SAWALA)
// ===========================================================================

/** DO-4 */
export type StatusKiriman = "lunas" | "berjalan";
/** DO-10 */
export type StatusJatah = "dalam_jatah" | "melebihi_jatah" | "jatah_kosong";
/** HT-3 */
export type StatusHutang = "lunas" | "dicicil" | "belum_bayar";
/** ST-4 */
export type StatusStok = "isi_kemasan_kosong" | "belum_dibeli" | "minus" | "menipis" | "aman";
/** AG-7, PL-19, PL-30, PL-33 */
export type StatusAnggaran =
  | "piutang"
  | "rencana_belum_lengkap"
  | "tidak_dianggarkan"
  | "belum_terealisasi"
  | "nihil"
  | "melebihi"
  | "sesuai"
  | "hampir_habis"
  | "dalam_rencana";
/** AG-9 */
export type StatusBelumDiklasifikasi = "perlu_diklasifikasi" | "belum_dirinci" | "nihil";
/** SR-1 sampai SR-10 */
export type StatusSorotan = "kritis" | "perhatian" | "ok" | "info";
/** KD-1 sampai KD-10, PL-31 */
export type StatusKontrol = "ok" | "cek";
/** NR-6 */
export type StatusNeraca = "seimbang" | "selisih";

// ===========================================================================
// Keluaran per keluarga
// ===========================================================================

// --- TX (transaksi.ts) ------------------------------------------------------

export type HasilTransaksi = {
  /** TX-3 */
  per_jenis: Record<JenisAkuntansi, number>;
  /** Σ transaksi tanpa jenis (sub kategori kosong atau tak dikenal). */
  tanpa_jenis: number;
  /** TX-4 */
  total: number;
  /** TX-5 */
  dana_tertanam: number;
  /** TX-6: porsi tiap jenis dan sisa dana operasional terhadap TX-5; null bila TX-5 = 0. */
  porsi_per_jenis: Record<JenisAkuntansi, number | null>;
  porsi_sisa_dana_operasional: number | null;
  /** Transaksi yang jumlahnya belum diketahui (SR-10, daftar Lengkapi data). */
  belum_diketahui: Id[];
};

// --- DO (dana.ts) -----------------------------------------------------------

export type KirimanDana = {
  dana_operasional_id: Id;
  tanggal: Tanggal;
  jumlah: number;
  /** DO-4 */
  terpakai: number;
  sisa: number;
  status: StatusKiriman;
};

export type DanaMingguan = {
  /** Senin awal minggu (AK-1). */
  minggu: Tanggal;
  kebun: number;
  pribadi: number;
  /** pribadi ÷ (kebun + pribadi); null bila tidak ada belanja. */
  persen_pribadi: number | null;
  /** null bila tidak ada belanja minggu itu. */
  status: StatusJatah | null;
};

export type HasilDana = {
  /** DO-1 */
  diterima: number;
  /** DO-2 */
  dibelanjakan: number;
  /** DO-3 */
  sisa: number;
  /** DO-3 */
  talangan: number;
  /** DO-4, urutan pemakaian (Sawala: tanggal; setia: urutan baris). */
  kiriman: KirimanDana[];
  /** Σ sisa tiap kiriman (TX-5, NR-1.1, DN-5, SR-2). */
  sisa_kiriman: number;
  /** Σ terpakai tiap kiriman. */
  terpakai_kiriman: number;
  /** DO-5 */
  sisa_bersih: number;
  /** DO-6 */
  belanja_kebun: number;
  belanja_pribadi: number;
  /** DO-7; 0 bila belum ada kiriman. */
  laju_per_hari: number;
  /** DO-8; 0 bila laju 0. */
  perkiraan_cukup_hari: number;
  /** DO-9; null bila DO-1 = 0. */
  persen_terpakai: number | null;
  /** DO-10 */
  per_minggu: DanaMingguan[];
  /** DO-11; null bila jatah kosong (tombol tidak aktif). */
  sisa_jatah_minggu_ini: number | null;
};

// --- HT (hutang.ts) ---------------------------------------------------------

export type RincianHutang = {
  hutang_id: Id;
  /** HT-1 */
  dibayar: number;
  /** HT-2 */
  sisa: number;
  /** HT-3 */
  status: StatusHutang;
  /** HT-6 (setia: dari teks uraian). */
  golongan: TerkaitHutang;
  jatuh_tempo: Tanggal | null;
  unit_id: Id | null;
  tahun_usaha_id: Id | null;
};

export type HasilHutang = {
  hutang: RincianHutang[];
  /** HT-4: Σ sisa positif (Sawala, ATURAN 19 no. 26); setia: Σ sisa bertanda. */
  total_sisa: number;
  /** HT-5 */
  jatuh_tempo_terdekat: Tanggal | null;
  /** Banyaknya hutang bersisa tanpa jatuh tempo (keterangan KA-5). */
  banyak_tanpa_jatuh_tempo: number;
  /** Σ sisa per golongan (NR-1.3, NR-2.1, NR-3, NR-4.1 sampai NR-4.3). */
  sisa_per_golongan: Record<TerkaitHutang, number>;
};

// --- ST (stok.ts) -----------------------------------------------------------

export type StokBahan = {
  bahan_id: Id;
  /** ST-1 */
  dibeli: number;
  /** ST-2 */
  dipakai: number;
  /** ST-3 */
  sisa: number;
  /** ST-4 */
  status: StatusStok;
  /** Ada pembelian dalam kemasan sementara isi per kemasan belum diketahui. */
  kemasan_tanpa_isi: boolean;
};

export type HasilStok = {
  /** Urutan data.bahan. Mode setia: kartu stok Excel hanya 6 bahan pertama (SR-6 yang membatasi). */
  bahan: StokBahan[];
  /** ST-5; unit_id null untuk kegiatan tanpa lahan. */
  pemakaian_per_unit: { unit_id: Id | null; bahan_id: Id; jumlah: number }[];
};

// --- TK (tenaga-kerja.ts) ---------------------------------------------------

export type HasilTenagaKerja = {
  /** TK-2 */
  awal_periode: Tanggal | null;
  /** TK-3 */
  orang_hok_tercatat: number;
  /** TK-4 */
  orang_hok_harian: number;
  /** TK-5 */
  hok_dibayar_dalam_periode: number;
  /** TK-6 */
  hok_dibayar_sebelum_periode: number;
  /** TK-7 */
  belum_dibayar: number;
  /** TK-8 */
  perkiraan_upah_belum_dicatat: number;
  /**
   * TK-9, urutan daftar jenis kegiatan. Sawala menambah baris jenis_kegiatan_id null (kegiatan tanpa jenis) bila ada,
   * sehingga jumlahnya sama dengan TK-3; mode setia tidak (19 #4).
   */
  per_jenis: { jenis_kegiatan_id: Id | null; orang_hok: number; porsi: number | null }[];
  total_per_jenis: number;
  /** TK-10; null bila TK-4 = 0. */
  upah_per_orang_hok: number | null;
  /** TK-11; null bila luas total 0. */
  olah_lahan_per_1000: number | null;
  /** TK-12 */
  kasbon: { jumlah: number; banyak: number; tertua: Tanggal | null };
  /** TK-13 */
  hari_kerja: number;
  /** Σ TK-1 kegiatan terhitung per unit (PL-7); unit_id null untuk kegiatan tanpa lahan. */
  orang_hok_per_unit: { unit_id: Id | null; orang_hok: number }[];
};

// --- AS (aset.ts) -----------------------------------------------------------

export type PenyusutanAset = {
  aset_id: Id;
  /** AS-1 */
  nilai_perolehan: number;
  umur_tahun: number | null;
  /** AS-2; null bila umur kosong atau 0. */
  penyusutan_per_musim: number | null;
  /** Tanggal paling awal transaksi yang tertaut ke aset itu; null bila tidak ada transaksi. */
  tanggal_perolehan: Tanggal | null;
  /**
   * Musim selesai yang dihitung AS-4 aset ini. Sawala (19 #24): musim ditutup dengan tanggal tutup ≥ tanggal
   * perolehan (0 bila tanggal perolehan null). Mode setia: semua musim selesai.
   */
  musim_selesai: number;
  /** AS-4 per aset; Sawala dibatasi nilai perolehan (19 #9) dan hanya musim sesudah perolehan (19 #24). */
  akumulasi: number;
};

export type HasilAset = {
  aset: PenyusutanAset[];
  /** AS-3 */
  penyusutan_per_musim: number;
  /** Banyaknya musim produksi yang ditutup. */
  musim_selesai: number;
  /** AS-4 */
  akumulasi: number;
  /** Aset tanpa transaksi tertaut: tanggal perolehan belum diketahui (Sawala: akumulasi 0). Diisi di kedua mode. */
  tanpa_tanggal_perolehan: Id[];
};

// --- AG (anggaran.ts) -------------------------------------------------------

export type PosTerhitung = {
  pos_id: Id;
  siklus_id: Id | null;
  sub_kategori_id: Id | null;
  kategori_id: Id | null;
  jenis: JenisAkuntansi | null;
  peran: PeranKategori | null;
  harga_satuan: number | null;
  /** AG-1: per unit; kunci tidak ada = tidak berlaku; null = belum diketahui. Kosong untuk cara total dan lumpsum. */
  kuantitas_per_unit: Record<Id, number | null>;
  /** AG-2; null belum diketahui. */
  kuantitas_total: number | null;
  /** AG-3; null belum diketahui. */
  jumlah: number | null;
};

/** Satu baris rencana dibanding realisasi (AG-5, AG-6). */
export type BarisRencanaRealisasi = {
  rencana: number;
  realisasi: number;
  /** rencana − realisasi */
  selisih: number;
  /** realisasi ÷ rencana; null bila rencana 0. */
  persen: number | null;
  /** Banyaknya pos yang jumlahnya belum diketahui. */
  pos_belum_diketahui: number;
  /** AG-7 */
  status: StatusAnggaran;
};

export type HasilAnggaran = {
  pos: PosTerhitung[];
  /** AG-4 */
  total_rencana: number;
  pos_belum_diketahui: number;
  /** AG-5: per siklus (null = Umum), urutan siklus lalu Umum. */
  per_musim: (BarisRencanaRealisasi & { siklus_id: Id | null; banyak_pos: number })[];
  /** AG-6 */
  per_kategori: (BarisRencanaRealisasi & { kategori_id: Id })[];
  per_sub_kategori: (BarisRencanaRealisasi & { kategori_id: Id; sub_kategori_id: Id })[];
  /** AG-8: paling banyak lima. */
  paling_melebihi: { sub_kategori_id: Id; kategori_id: Id; rencana: number; realisasi: number; lebih: number }[];
  /** AG-9 */
  belum_diklasifikasi: { rencana: number; realisasi: number; selisih: number; persen: number | null; status: StatusBelumDiklasifikasi };
  /** Baris Total (rencana AG-4, realisasi TX-4). */
  total: BarisRencanaRealisasi;
  /** AG-10; null bila rencana Tenaga Kerja + Saprodi + Sewa = 0. */
  persen_bu_dari_rencana: number | null;
  /** AG-11 */
  kumulatif_mingguan: { minggu: Tanggal; kumulatif: number; persen: number | null }[];
  /**
   * AG-12: rencana dibanding realisasi per (musim, sub kategori). Musim seperti AG-5 (rujukan tak dikenal = Umum, null);
   * urutan musim AG-5, lalu urutan baris AG-6. Hanya pasangan yang punya pos atau realisasi. Σ per sub atas semua musim
   * = baris AG-6 sub itu.
   */
  per_musim_sub: (BarisRencanaRealisasi & { siklus_id: Id | null; kategori_id: Id; sub_kategori_id: Id })[];
  /**
   * AG-12 (kritik BB-10): bagian tiap musim AG-5 yang tidak masuk sub kategori terdaftar (pos dan transaksi tanpa sub
   * kategori yang dikenal), sehingga Σ per_musim_sub musim itu + baris ini = baris AG-5 musim itu. Semua musim AG-5.
   */
  per_musim_belum_diklasifikasi: { siklus_id: Id | null; rencana: number; realisasi: number; pos_belum_diketahui: number }[];
};

// --- AK (arus-kas.ts) -------------------------------------------------------

export type HasilArusKas = {
  /** AK-1, AK-2 */
  minggu: { minggu: Tanggal; keluar: number; masuk: number; kumulatif: number }[];
  /** AK-3 per musim produksi; null bila berat 0. */
  harga_jual: {
    siklus_id: Id;
    berat_kg: number;
    rata_rata: number | null;
    tertinggi: number | null;
    terendah: number | null;
    bersih_per_kg: number | null;
  }[];
};

// --- LB (laba.ts) -----------------------------------------------------------

export type LabaMusim = AngkaLabaMusim & {
  siklus_id: Id;
  penanggung: boolean;
  ditutup: boolean;
  /** true bila angkanya diambil dari tutup_buku (Sawala). Mode setia selalu menghitung ulang. */
  dari_tutup_buku: boolean;
};

/** Pembagi LB-3 per dasar (PL-21 memakainya). */
export type PembagiPersiapan = {
  unit_id: Id | null;
  siklus_persiapan_id: Id;
  /** Kepemilikan yang dipakai (null di data diperlakukan sewa). */
  kepemilikan: KepemilikanUnit;
  dasar: number;
  /** Lahan sewa: banyaknya musim penanggung pada tahun usaha itu; lahan milik: masa manfaat × siklus per tahun. */
  pembagi: number;
};

export type HasilLaba = {
  /** Satu baris per musim produksi, berurutan. */
  musim: LabaMusim[];
  total: { penerimaan_bersih: number; bu_langsung: number; beban_persiapan: number; bagian_sewa: number; laba_usahatani: number; panen_kg: number };
  /** Σ transaksi berjenis Biaya Umum. */
  biaya_umum_total: number;
  /** LB-7 */
  laba_bersih_kebun: number;
  pembagi_persiapan: PembagiPersiapan[];
  /** Bahan KD-4: biaya yang tidak terbebankan ke musim mana pun. */
  tak_terbebankan: {
    /** Transaksi BU tanpa musim yang bukan Sewa. */
    bu_tanpa_musim: Id[];
    /** Transaksi atau hutang sewa tanpa tahun usaha. */
    sewa_tanpa_tahun: { transaksi: Id[]; hutang: Id[] };
    /** Sisa dasar persiapan lahan sewa yang semua musim penanggungnya sudah ditutup. */
    sisa_persiapan: { unit_id: Id | null; siklus_persiapan_id: Id; jumlah: number }[];
    /** Sisa sewa pada tahun usaha yang semua musim penanggungnya sudah ditutup. */
    sisa_sewa: { unit_id: Id | null; tahun_usaha_id: Id; jumlah: number }[];
    /** Biaya Umum yang belum punya musim tujuan (LB-8). */
    biaya_umum_tanpa_tujuan: Id[];
  };
  /**
   * Dasar persiapan lahan sewa dan dasar sewa pada tahun usaha yang belum punya musim penanggung dan belum berakhir
   * (akhir ≥ hariIni), misalnya sewa tahun depan yang dibayar di muka: menunggu musimnya dibuat, bukan KD-4 (hanya
   * Sawala). Tahun usaha yang sudah berakhir tanpa musim penanggung tetap masuk tak_terbebankan.
   */
  menunggu_musim: {
    persiapan: { unit_id: Id | null; siklus_persiapan_id: Id; jumlah: number }[];
    sewa: { unit_id: Id | null; tahun_usaha_id: Id; jumlah: number }[];
  };
  /**
   * Penjualan yang berat atau harganya belum diketahui: dihitung 0 dan dicatat belum lengkap (ATURAN §0; LB-1).
   * BH-9 menolak tutup buku musim yang masih punya penjualan di daftar ini.
   */
  penjualan_belum_lengkap: Id[];
};

// --- PL biaya (biaya-unit.ts) ----------------------------------------------

export type BiayaUnit = {
  unit_id: Id;
  luas: number | null;
  porsi_luas: number;
  /** PL-9: kategori_id → jumlah. */
  per_kategori: Record<Id, number>;
  total_semua_kategori: number;
  /** PL-10; null bila luas kosong. */
  per_1000: number | null;
  /** PL-11 */
  bu_langsung: number;
  /** PL-11 per siklus (null = Umum), termasuk siklus persiapan. */
  bu_langsung_per_siklus: { siklus_id: Id | null; jumlah: number }[];
  /** PL-12 */
  bu_bersama: number;
  /** PL-13 */
  bu_total: number;
  bu_per_1000: number | null;
  porsi_bu_kebun: number | null;
  /** PL-14 */
  biaya_umum_langsung: number;
  biaya_umum_bersama: number;
  /** PL-15 */
  investasi_langsung: number;
  /** PL-16 */
  rencana_bu: number;
  /** PL-17 */
  pos_belum_diketahui: number;
  /** PL-18 (realisasi = bu_total) */
  selisih: number;
  persen: number | null;
  rencana_per_1000: number | null;
  /** PL-19 */
  status: StatusAnggaran;
};

/** PL-33: satu lahan, satu musim, satu sub kategori BU. */
export type RencanaRealisasiUnitMusim = {
  unit_id: Id;
  siklus_id: Id;
  sub_kategori_id: Id;
  rencana: number;
  /** Banyaknya pos yang kuantitas lahannya belum diketahui (dihitung 0). */
  pos_belum_diketahui: number;
  realisasi_langsung: number;
  realisasi_bersama: number;
  realisasi: number;
  selisih: number;
  persen: number | null;
  status: StatusAnggaran;
};

export type HasilBiayaUnit = {
  /** Unit aktif, ditambah unit tidak aktif yang punya transaksi. */
  unit: BiayaUnit[];
  /** PL-9 kolom Umum dan belum ditentukan. */
  umum: { per_kategori: Record<Id, number>; total: number };
  belum_ditentukan: { per_kategori: Record<Id, number>; total: number };
  /** Σ transaksi BU berlahan Umum (dasar PL-12). */
  bu_umum: number;
  /**
   * Kolom Umum yang belum dibagi (AL kolom I): BU berlahan Umum per siklus (PL-11; urutan siklus lalu Umum),
   * Σ Biaya Umum berlahan Umum (dasar PL-14 bersama), Σ Investasi berlahan Umum (PL-15, tidak dibagi).
   */
  umum_rinci: { bu_per_siklus: { siklus_id: Id | null; jumlah: number }[]; biaya_umum: number; investasi: number };
  /** PL-16: Σ jumlah pos Tenaga Kerja, Saprodi, Sewa tanpa rincian lahan (AL I92); tidak masuk rencana lahan mana pun. */
  rencana_bu_tanpa_rincian: number;
  /** PL-33 */
  rencana_realisasi_musim: RencanaRealisasiUnitMusim[];
};

/** PL-28 sampai PL-31 untuk satu lahan terpilih. */
export type KartuUnit = {
  unit_id: Id;
  baris: {
    sub_kategori_id: Id;
    kategori_id: Id;
    /** PL-28; null bila ada kuantitas yang belum diketahui. */
    rencana: number | null;
    /** PL-29 */
    langsung: number;
    bersama: number;
    total: number;
    /** PL-30 */
    selisih: number | null;
    persen: number | null;
    status: StatusAnggaran;
  }[];
  jumlah: { rencana: number; pos_belum_diketahui: number; langsung: number; bersama: number; total: number };
  /** PL-31 */
  kontrol: StatusKontrol;
};

/** PL-32 untuk satu musim (bawaan: musim berjalan). */
export type HasilPerkiraanBiaya = {
  siklus_id: Id | null;
  unit: {
    unit_id: Id;
    per_sub_kategori: { sub_kategori_id: Id; rencana: number; realisasi: number; perkiraan: number }[];
    /** true bila lahan ikut musim itu (ix.unit_ikut; KL-2 menjumlah hanya lahan ini). */
    ikut: boolean;
    /** Banyaknya pos rencana yang kuantitas lahannya belum diketahui (dihitung 0; catatan §13.6, seperti PL-17). */
    pos_belum_diketahui: number;
    /** Σ maks(rencana, realisasi) per sub kategori BU. */
    bu_perkiraan: number;
    /** LB-3 untuk lahan itu pada musim tersebut. */
    beban_persiapan: number;
    /** LB-4 untuk lahan itu pada musim tersebut. */
    bagian_sewa: number;
    /** PL-32 */
    perkiraan_biaya_akhir: number;
  }[];
};

// --- DN (kebutuhan-dana.ts) -------------------------------------------------

export type HasilKebutuhanDana = {
  /** DN-1 */
  hutang_30_hari: number;
  /** DN-2 */
  sisa_rencana_tenaga_kerja: number;
  /** DN-3 */
  sisa_rencana_saprodi: number;
  /** DN-4 */
  operasional_30_hari: number;
  /** DN-5 (negatif) */
  dikurangi_sisa_dana: number;
  /** DN-6 */
  perlu_disiapkan: number;
};

// --- BH (bagi-hasil.ts) -----------------------------------------------------

/**
 * Baris BH per musim. Ruas tambahan (rancangan Tahap 4 D-7) hidup, tidak pernah disimpan di tutup_buku.angka:
 * - `tanggal_tutup`: tanggal tutup musim ditutup (tutup buku, lalu siklus.tanggal_tutup, lalu hariIni); null bila terbuka;
 * - `dibayar_tunai`: Σ pembayaran bagi hasil hidup yang menunjuk musim ini; null bila terbuka;
 * - `sisa_dibayar`: BH-4 − piutang dipotong − dibayar_tunai (= dibayarkan − dibayar_tunai); null bila terbuka.
 * Mode setia: ketiganya null.
 */
export type BagiHasilMusim = AngkaBagiHasilMusim & {
  siklus_id: Id;
  ditutup: boolean;
  dari_tutup_buku: boolean;
  tanggal_tutup: Tanggal | null;
  dibayar_tunai: number | null;
  sisa_dibayar: number | null;
};

export type HasilBagiHasil = {
  /** Musim produksi: yang ditutup menurut tanggal tutup, lalu yang terbuka menurut urutan. */
  musim: BagiHasilMusim[];
  /** Jumlah musim ditutup (Dashboard baris 80). */
  total_ditutup: {
    laba_usahatani: number;
    bagian_biaya_umum: number;
    penyusutan: number;
    laba_musim: number;
    bagian_pengelola: number;
    bagian_pemodal: number;
  };
  piutang_dipotong_total: number;
  dibayar_tunai_total: number;
  /**
   * Σ pembayaran bagi hasil yang menunjuk musim yang tidak ditutup (misalnya sesudah tutup buku dibatalkan; D-7).
   * Invarian: hutang_bagi_hasil = Σ sisa_dibayar musim ditutup − dibayar_tanpa_tutup. Mode setia: 0.
   */
  dibayar_tanpa_tutup: number;
  /** Σ BH-4 ditutup − Σ piutang dipotong − Σ dibayar tunai (NR-4.4). */
  hutang_bagi_hasil: number;
  /** Saldo rugi dibawa saat ini (PR-9). */
  saldo_rugi_kini: number;
  /** Saldo piutang Pengelola yang belum terpotong sampai hariIni. */
  saldo_piutang_kini: number;
  /** BH-7 mode setia: Σ BH-4 musim selesai − seluruh piutang. null di luar mode setia. */
  setia_penyelesaian: { bagian_pengelola: number; piutang: number; dibayarkan: number } | null;
};

/** BH-9: angka yang disimpan saat tutup buku (selalu versi 2), atau alasan tidak bisa ditutup. */
export type HasilSusunTutupBuku =
  | { boleh: true; angka: AngkaTutupBukuV2; transaksi_dicakup: Id[] }
  | {
      boleh: false;
      alasan: "bukan_musim_produksi" | "sudah_ditutup" | "musim_sebelumnya_terbuka" | "penjualan_belum_lengkap" | "belum_ada_penjualan";
    };

// --- NR (neraca.ts) ---------------------------------------------------------

export type HasilNeraca = {
  /** NR-1.1 */ kas_dana_operasional: number;
  /** NR-1.2 */ piutang_pengelola: number;
  /** NR-1.3 */ sewa_dibayar_di_muka: number;
  /** NR-1.4 */ biaya_tanaman_dalam_proses: number;
  /** NR-1 */ aset_lancar: number;
  /** NR-2.1 */ tanah: number;
  /** NR-2.2 */ alat: number;
  /** NR-2.3 */ infrastruktur: number;
  /** NR-2.4 */ investasi_lainnya: number;
  /** NR-2.5 (negatif) */ akumulasi_penyusutan: number;
  /** NR-2 */ aset_tetap: number;
  /** NR-3 */ aset_lain_dari_hutang: number;
  total_aset: number;
  /** NR-4.1 */ hutang_tanah: number;
  /** NR-4.2 */ hutang_sewa: number;
  /** NR-4.3 */ hutang_lainnya: number;
  /** NR-4.4 */ hutang_bagi_hasil: number;
  /** NR-4 */ kewajiban: number;
  /** NR-5.1 */ modal_disetor: number;
  /** NR-5.2 */ penerimaan_panen: number;
  /** NR-5.3 (negatif) */ panen_diserahkan: number;
  /** NR-5.4 (negatif) */ biaya_pokok_musim_selesai: number;
  /** NR-5.5 (negatif) */ beban_umum_dan_penyusutan: number;
  /** NR-5.6 (negatif) */ bagian_laba_pengelola: number;
  /** NR-5 */ ekuitas: number;
  /** total aset − (kewajiban + ekuitas) */
  selisih: number;
  /** NR-6: seimbang bila |selisih| < 1. */
  status: StatusNeraca;
  /** Ekuitas ÷ total aset (KA-2); null bila total aset 0. */
  persen_ekuitas: number | null;
};

// --- KD (kontrol.ts) --------------------------------------------------------

export type KodeKontrol = "KD-1" | "KD-2" | "KD-3" | "KD-4" | "KD-5" | "KD-6" | "KD-7" | "KD-8" | "KD-9" | "KD-10";

export type HasilKontrol = {
  /** KD-1 sampai KD-10, berurutan. */
  kontrol: { kode: KodeKontrol; status: StatusKontrol; selisih: number | null; rincian: Id[] }[];
  ada_cek: boolean;
};

// --- KA (kartu.ts) ----------------------------------------------------------

export type HasilKartu = {
  /** KA-1 */ dana_tertanam: { nilai: number };
  /** KA-2 */ nilai_aset: { nilai: number; persen_ekuitas: number | null; status_neraca: StatusNeraca };
  /** KA-3 */ biaya_usahatani: { nilai: number; persen_dari_rencana: number | null };
  /** KA-4 */ biaya_umum: { nilai: number };
  /** KA-5 */ hutang_tersisa: { nilai: number; jatuh_tempo_terdekat: Tanggal | null; banyak_tanpa_jatuh_tempo: number };
  /** KA-6; cukup_hari = DO-8 (dibulatkan saat tampil), talangan > 0 menggantikan keterangan. */
  sisa_dana_operasional: { nilai: number; cukup_hari: number; talangan: number };
  /** KA-7 */ piutang_pengelola: { nilai: number };
  /** KA-8 */ upah_belum_dicatat: { nilai: number; orang_hok: number };
};

// --- SR (sorotan.ts) --------------------------------------------------------

export type KodeSorotan = "SR-1" | "SR-2" | "SR-3" | "SR-4" | "SR-5" | "SR-6" | "SR-7" | "SR-8" | "SR-9" | "SR-10";

export type Sorotan = {
  kode: KodeSorotan;
  status: StatusSorotan;
  /** Angka utama (kolom Nilai Excel); tanggal untuk SR-8. */
  nilai: number | Tanggal | null;
  /** Angka pendukung (kolom Pendukung Excel). */
  pendukung: number | Tanggal | null;
  /** Id baris yang disorot (bahan, unit, hutang, transaksi). */
  rincian: Id[];
  /** Hitungan bernama untuk keterangan, misalnya SR-5 { melebihi: 2, tidak_dianggarkan: 5, pos_belum_diketahui: 1 }. */
  hitungan: Record<string, number>;
};

export type HasilSorotan = {
  /** SR-1 sampai SR-10, berurutan. */
  sorotan: Sorotan[];
  /** Baris ringkasan di atas dashboard. */
  ringkasan: { kritis: number; perhatian: number };
};

// --- Semua -----------------------------------------------------------------

/** Hasil mesin hitung inti (mesin.ts). */
export type HasilHitungInti = {
  transaksi: HasilTransaksi;
  dana: HasilDana;
  hutang: HasilHutang;
  stok: HasilStok;
  tenaga_kerja: HasilTenagaKerja;
  aset: HasilAset;
  anggaran: HasilAnggaran;
  arus_kas: HasilArusKas;
  laba: HasilLaba;
  biaya_unit: HasilBiayaUnit;
  kebutuhan_dana: HasilKebutuhanDana;
  perkiraan_biaya: HasilPerkiraanBiaya;
  bagi_hasil: HasilBagiHasil;
  neraca: HasilNeraca;
  kontrol: HasilKontrol;
  kartu: HasilKartu;
  sorotan: HasilSorotan;
};
