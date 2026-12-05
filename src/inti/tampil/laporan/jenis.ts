/**
 * Kontrak DTO Laporan (rancangan Tahap 4 §5.2; keputusan kritik: akuntansi W-1, W-2, S-1, S-5, S-11; ux W-2, W-3, S-4,
 * S-9; bocor S-2). Sesudah F0 hanya slice P yang menyunting berkas ini (W-6); slice lain meminta lewat P.
 *
 * Aman untuk klien (K-8): hanya tipe dan daftar kunci, semua impor `import type`.
 *
 * DTO hanya memuat angka, tanggal, kode, label, kalimat Indonesia, id yang diizinkan gerbang, dan href. Bagian yang
 * tergerbang bernilai `null` (bocor W-2: status, panjang larik, dan href ikut). Tidak pernah ada `angka` tutup buku
 * mentah, `*_rinci`, `transaksi_dicakup`, `rincian`, `data`, `inti`, atau `modul` (B-6).
 *
 * Pemetaan setiap sel paritas ke ruas ada di `serah-f0.md` (tabel sel → ruas DTO).
 */
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import type { GrafikAnggaran, GrafikKebutuhan, Nada } from "@/inti/tampil/dashboard/jenis";

export type { Nada };

// ---------------------------------------------------------------------------
// Bersama
// ---------------------------------------------------------------------------

/** Laporan di indeks `/laporan` (D-1, D-3). `stok` menuju `/stok`; `kelayakan` halaman modul (Tahap 5 D-25). */
export type KodeLaporan =
  | "tutup_buku"
  | "laba"
  | "bagi_hasil"
  | "neraca"
  | "anggaran"
  | "kebutuhan_dana"
  | "tenaga_kerja"
  | "stok"
  | "harga_jual"
  | "kelayakan";

/**
 * Status bermakna: `kode` = kode mesin (keterangan BH-6, status NR-6, status AG-7, status musim), sehingga uji paritas
 * bisa memetakan ke `label(…, "excel")`; `label` = label Sawala yang tampil; `nada` untuk ChipStatus.
 */
export type Status = { kode: string; label: string; nada: Nada };

/** Satu baris pernyataan (LB, BH, NR). `nilai` null = tergerbang atau tidak berlaku; `redup` untuk baris 0. */
export type BarisNilai = { kode: string; label: string; nilai: number | null; href: string | null; redup?: boolean };

/** Pilihan musim di PemilihMusim (tautan server dengan aria-current). */
export type PilihanMusim = {
  id: Id;
  nama: string;
  status: "terbuka" | "ditutup" | "rencana";
  tanggal_tutup: Tanggal | null;
  terpilih: boolean;
  href: string;
};

// ---------------------------------------------------------------------------
// Laba per musim (gerbang L)
// ---------------------------------------------------------------------------

export type MusimLaba = {
  siklus_id: Id;
  nama: string;
  ditutup: boolean;
  dari_tutup_buku: boolean;
  /** BH-6 (sementara bila terbuka). */
  status: Status;
  /** LB-1, LB-2, LB-3, LB-4, LB-5, BH-1 (LB-8), BH-2, BH-3; BH-1/BH-2 = 0 dengan catatan bila pengaturannya mati. */
  baris: BarisNilai[];
  panen_kg: number;
  /** LB-6; null bila panen 0 kg. */
  biaya_pokok_per_kg: number | null;
  /** Musim ditandai gagal panen (KD-8); keterangan LB-1 "Gagal panen", bukan "Belum ada penjualan" (walkthrough S-5). */
  gagal_panen: boolean;
  catatan_potong: string | null;
  /** Banyaknya penjualan musim ini tanpa berat atau harga. Pemodal saja; null untuk yang lain. */
  penjualan_belum_lengkap: number | null;
};

export type DtoLaba = {
  pilihan: PilihanMusim[];
  /** Id musim terpilih (baris lengkapnya ada di `semua`); null bila belum ada musim produksi. */
  terpilih: Id | null;
  /** Semua musim produksi dengan baris lengkap (kritik akuntansi W-1 no. 1; tabel laptop D-26). */
  semua: MusimLaba[];
  total: {
    penerimaan_bersih: number;
    bu_langsung: number;
    beban_persiapan: number;
    bagian_sewa: number;
    /** Σ LB-5 */
    laba_usahatani: number;
    panen_kg: number;
    /** Biaya pokok per kg seluruh musim; null bila panen 0 (Excel M69 kosong). */
    biaya_pokok_per_kg: number | null;
    /** Σ transaksi Biaya Umum. */
    biaya_umum: number;
    /** Biaya Umum yang belum masuk musim mana pun (kritik akuntansi S-11): Σ LB-8 + ini = `biaya_umum`. */
    biaya_umum_belum_bermusim: number;
    /** LB-7 */
    laba_bersih_kebun: number;
  };
  /**
   * Σ biaya_umum_rinci musim terpilih per sub kategori; `href` ke Buku › Transaksi hanya T∧L, bersaring sub, jenis, dan
   * rentang tanggal transaksi yang menyumbang (daftarnya memuat transaksi utuh, jadi bisa lebih besar dari bagian musim).
   */
  biaya_umum_per_sub: { nama: string; jumlah: number; href: string | null }[];
  /** Pemodal, musim terbuka. */
  href_tutup: string | null;
  href_bagi_hasil: string;
};
export const KUNCI_DTO_LABA = [
  "pilihan",
  "terpilih",
  "semua",
  "total",
  "biaya_umum_per_sub",
  "href_tutup",
  "href_bagi_hasil",
] as const satisfies readonly (keyof DtoLaba)[];

// ---------------------------------------------------------------------------
// Bagi hasil (gerbang L)
// ---------------------------------------------------------------------------

export type MusimBagiHasil = {
  siklus_id: Id;
  nama: string;
  ditutup: boolean;
  tanggal_tutup: Tanggal | null;
  /** BH-6; `kode` = KeteranganBagiHasil. */
  status: Status;
  /** LB-5 */
  laba_usahatani: number;
  /** BH-1 */
  bagian_biaya_umum: number;
  /** BH-2 */
  penyusutan: number;
  /** BH-3 */
  laba_musim: number;
  saldo_rugi_awal: number;
  dasar_bagi: number;
  saldo_rugi_akhir: number;
  /** BH-4, BH-5; null selama musim belum ditutup (Excel mengosongkannya). */
  bagian_pengelola: number | null;
  bagian_pemodal: number | null;
  /** BH-7 dan D-7; null selama musim belum ditutup. */
  piutang_dipotong: number | null;
  dibayarkan: number | null;
  dibayar_tunai: number | null;
  sisa: number | null;
  /** |sisa| < 1 (D-15). */
  lunas: boolean | null;
  /** Parameter saat tutup (D-8); null untuk v1 ("Parameter saat tutup tidak tersimpan") atau musim terbuka. */
  parameter: { porsi_pengelola: number; perlakuan_rugi_label: string } | null;
};

export type BarisPembayaran = {
  id: Id;
  tanggal: Tanggal;
  /** Musim pembayaran (permintaan L1: lembar Ubah memilih musim tanpa membaca `hasil.data`). Gerbang = barisnya (L). */
  siklus_id: Id;
  musim: string;
  jumlah: number;
  /** Pemodal saja. */
  catatan: string | null;
};

export type DtoBagiHasil = {
  /** "40 : 60" (pengaturan sekarang). */
  judul_porsi: string;
  perlakuan_label: string;
  /** Pengaturan sekarang (Dash B74). */
  parameter: { porsi_pengelola: number; potong_biaya_umum: boolean; potong_penyusutan: boolean; perlakuan_rugi: string };
  kini: { hutang_bagi_hasil: number; saldo_rugi: number; saldo_piutang: number };
  musim: MusimBagiHasil[];
  /** Jumlah musim ditutup (Dash E80:J80; kritik akuntansi W-1 no. 2). */
  total_ditutup: {
    laba_usahatani: number;
    bagian_biaya_umum: number;
    penyusutan: number;
    laba_musim: number;
    bagian_pengelola: number;
    bagian_pemodal: number;
  };
  /** Penyelesaian BH-7 seluruh musim ditutup (Dash I81, I82:J82); null bila belum ada musim ditutup. */
  penyelesaian: { piutang_dipotong: number; dibayarkan: number; bagian_pemodal: number } | null;
  pembayaran: BarisPembayaran[];
  /** Kalimat bila belum ada musim ditutup (bercabang peran, kritik ux S-9); null bila ada. */
  kosong: string | null;
  /** Pemodal saja. */
  bayar: { boleh: boolean; pilihan: { siklus_id: Id; nama: string; sisa_bulat: number; tanggal_min: Tanggal }[] } | null;
};
export const KUNCI_DTO_BAGI_HASIL = [
  "judul_porsi",
  "perlakuan_label",
  "parameter",
  "kini",
  "musim",
  "total_ditutup",
  "penyelesaian",
  "pembayaran",
  "kosong",
  "bayar",
] as const satisfies readonly (keyof DtoBagiHasil)[];

// ---------------------------------------------------------------------------
// Neraca (aset N; pasiva N∧L, D-4)
// ---------------------------------------------------------------------------

export type KelompokAsetNeraca = {
  kelompok: "lancar" | "tetap" | "lain";
  judul: string;
  baris: (BarisNilai & { porsi: number | null })[];
  subtotal: number;
  /** Porsi subtotal terhadap total aset (NS F11, F18, F19; kritik akuntansi W-1 no. 3). */
  porsi_subtotal: number | null;
};

export type KelompokPasivaNeraca = { kelompok: "kewajiban" | "ekuitas"; judul: string; baris: BarisNilai[]; subtotal: number };

export type DtoNeraca = {
  /** NR-6; `kode` = StatusNeraca. */
  status: Status;
  /** Gerbang pasiva (N∧L). */
  selisih: number | null;
  total_aset: number;
  /** Porsi total aset (NS F20). */
  porsi_total: number | null;
  aset: KelompokAsetNeraca[];
  /** N∧L (D-4, B-3); null tanpa L. */
  pasiva: KelompokPasivaNeraca[] | null;
  total_pasiva: number | null;
  catatan: string;
};
export const KUNCI_DTO_NERACA = [
  "status",
  "selisih",
  "total_aset",
  "porsi_total",
  "aset",
  "pasiva",
  "total_pasiva",
  "catatan",
] as const satisfies readonly (keyof DtoNeraca)[];

// ---------------------------------------------------------------------------
// Anggaran vs realisasi (N)
// ---------------------------------------------------------------------------

/** Angka satu baris anggaran (AG-5, AG-6); `rasio` null bila rencana 0 (Excel kosong). */
export type AngkaAnggaran = {
  rencana: number;
  realisasi: number;
  selisih: number;
  rasio: number | null;
  /** AG-7; `kode` = StatusAnggaran. */
  status: Status;
  /** "Pos Rencana ?" (AvR kolom H). */
  pos_belum_diketahui: number;
};

export type DtoLaporanAnggaran = {
  ringkas: AngkaAnggaran & { persen_bu: number | null };
  /** = dashboard `potongAnggaran` (per kategori). */
  kategori: GrafikAnggaran;
  per_musim: (AngkaAnggaran & { siklus_id: Id | null; nama: string; banyak_pos: number })[];
  /** Baris Total AvR 7. */
  per_musim_total: AngkaAnggaran & { banyak_pos: number };
  /** AG-8 "Lima sub kategori paling melebihi rencana"; `href` ke Buku › Transaksi hanya T∧N. */
  paling_melebihi: { nama: string; kategori: string; rencana: number; realisasi: number; lebih: number; href: string | null }[];
  /**
   * Temuan walkthrough Tahap 6 W-2: sub kategori AG-6 yang realisasinya melebihi rencana tetapi dikecualikan AG-8 karena
   * rencananya belum lengkap (status `rencana_belum_lengkap`), terbesar dulu. Hanya untuk kalimat jujur di kartu AG-8;
   * angka mesin tidak berubah. `rasio` null bila rencana 0.
   */
  melebihi_belum_lengkap: { nama: string; kategori: string; rasio: number | null; lebih: number }[];
  /** AG-6 per kategori beserta sub-nya (AvR baris "Total {kategori}" dan baris sub). */
  per_sub: (AngkaAnggaran & {
    kategori: string;
    bertanda: boolean;
    baris: (AngkaAnggaran & { nama: string; href: string | null })[];
  })[];
  /** AG-9 (AvR 54, Dash 37): tanpa rasio. */
  belum_diklasifikasi: { rencana: number; realisasi: number; selisih: number; status: Status } | null;
  /**
   * Pemilih musim kartu "Per sub kategori" (rancangan Tahap 6 D-30): "Semua musim" (bawaan, = `per_sub` AG-6), setiap
   * musim AG-5, lalu "Umum". Tautan server `?musim=` (id | "umum").
   */
  pilihan_musim_sub: PilihanMusimSub[];
  /** Pilihan aktif sebagai teks ("Semua musim" / nama musim / "Umum"); tercetak walau pemilih disembunyikan (kritik ux W-7). */
  judul_musim_sub: string;
  /** AG-12 untuk musim terpilih; null bila "Semua musim" (kartu memakai `per_sub`). */
  per_musim_sub: AnggaranMusimSub | null;
  /** Pemodal: `hrefAnggaran`. */
  href_ubah: string | null;
};
export const KUNCI_DTO_ANGGARAN = [
  "ringkas",
  "kategori",
  "per_musim",
  "per_musim_total",
  "paling_melebihi",
  "melebihi_belum_lengkap",
  "per_sub",
  "belum_diklasifikasi",
  "pilihan_musim_sub",
  "judul_musim_sub",
  "per_musim_sub",
  "href_ubah",
] as const satisfies readonly (keyof DtoLaporanAnggaran)[];

/** Satu pilihan pemilih musim kartu sub kategori; `id` null = "Semua musim". */
export type PilihanMusimSub = { id: Id | "umum" | null; nama: string; terpilih: boolean; href: string };

/**
 * AG-12 satu musim (atau Umum): baris sub kategori per kategori dalam urutan AG-6, tanpa subtotal kategori (AG-12 tidak
 * memberi status per kategori per musim, dan proyektor tidak menghitung ulang AG-7). `total` = baris AG-5 musim itu;
 * `belum_diklasifikasi` = bagian AG-5 yang tidak masuk sub kategori terdaftar (kritik benar BB-10), null bila 0.
 * `href` baris ke Buku › Transaksi bersaring sub dan musim hanya T∧N.
 */
export type AnggaranMusimSub = {
  total: AngkaAnggaran;
  kelompok: { kategori: string; baris: (AngkaAnggaran & { nama: string; href: string | null })[] }[];
  belum_diklasifikasi: { rencana: number; realisasi: number; selisih: number; pos_belum_diketahui: number } | null;
};

// ---------------------------------------------------------------------------
// Tenaga kerja (halaman T; bagian kegiatan selalu)
// ---------------------------------------------------------------------------

export type DtoTenagaKerja = {
  kegiatan: {
    /** TK-2 */
    awal: Tanggal | null;
    /** TK-3 */
    orang_hok: number;
    /** TK-4 */
    harian: number;
    hari_kerja: number;
    /** TK-11 */
    olah_per_1000: number | null;
    /** TK-9 */
    /** `tanpa_jenis`: baris kegiatan tanpa jenis (permintaan G P-1; grafik menaruhnya terakhir, bukan menurut nama). */
    per_jenis: { nama: string; orang_hok: number; porsi: number | null; tanpa_jenis: boolean }[];
    /** TK-9 Σ (Dash K137). */
    total_per_jenis: number;
    /** `tanpa_lahan`: baris kegiatan tanpa lahan. */
    per_lahan: { kode: string; orang_hok: number; tanpa_lahan: boolean }[];
  };
  /** T. TK-10, TK-5, TK-6, TK-7, TK-8. */
  upah: { per_orang_hok: number | null; hok_dalam: number; hok_sebelum: number; belum_dibayar: number; perkiraan: number; href: string } | null;
  /** T. TK-12. */
  kasbon: { banyak: number; total: number; tertua: Tanggal | null; href: string } | null;
};
export const KUNCI_DTO_TENAGA_KERJA = ["kegiatan", "upah", "kasbon"] as const satisfies readonly (keyof DtoTenagaKerja)[];

// ---------------------------------------------------------------------------
// Kebutuhan dana (N)
// ---------------------------------------------------------------------------

export type DtoLaporanKebutuhan = {
  /** = dashboard `potongKebutuhan`. */
  grafik: GrafikKebutuhan;
  /** DN-1: hanya hutang dengan sisa > 0 dan jatuh tempo ≤ hariIni + 30 (keputusan 25; kritik akuntansi W-3). */
  hutang_30: { pihak: string; jatuh_tempo: Tanggal; sisa: number; href: string }[];
  sisa_tk: { nama: string; nilai: number }[];
  sisa_saprodi: { nama: string; nilai: number }[];
  laju_per_hari: number | null;
  /** Pemodal. */
  boleh_kirim: boolean;
};
export const KUNCI_DTO_KEBUTUHAN = [
  "grafik",
  "hutang_30",
  "sisa_tk",
  "sisa_saprodi",
  "laju_per_hari",
  "boleh_kirim",
] as const satisfies readonly (keyof DtoLaporanKebutuhan)[];

// ---------------------------------------------------------------------------
// Riwayat harga jual (L)
// ---------------------------------------------------------------------------

export type DtoHargaJual = {
  /** Satu baris per musim produksi, termasuk berat 0 (nilai null; layar menyaring sendiri; kritik akuntansi W-1 no. 5). */
  musim: {
    siklus_id: Id;
    nama: string;
    berat_kg: number;
    rata_rata: number | null;
    tertinggi: number | null;
    terendah: number | null;
    bersih_per_kg: number | null;
    /** Buku › Penjualan (gerbang L, sama dengan `buku/akses.ts`). */
    href: string | null;
  }[];
  /** Σ berat semua musim 0 (Dash H198). */
  belum_ada_penjualan: boolean;
};
export const KUNCI_DTO_HARGA_JUAL = ["musim", "belum_ada_penjualan"] as const satisfies readonly (keyof DtoHargaJual)[];

// ---------------------------------------------------------------------------
// Tutup buku (Pemodal; DTO seluruhnya null untuk Pengelola)
// ---------------------------------------------------------------------------

export type ButirPeriksaDto = {
  kode: string;
  tingkat: "wajib" | "saran" | "info";
  lulus: boolean;
  judul: string;
  /** Keterangan (juga untuk butir lulus, kritik ux S-2). */
  ket: string | null;
  href: string | null;
};

export type DtoTutupBuku = {
  pilihan: (PilihanMusim & { menunggu: string | null })[];
  /** "rencana": musim terpilih belum dibuka (status rencana); hanya `pilihan` dan `musim` terisi, tanpa formulir/gagal panen. */
  mode: "kosong" | "rencana" | "terbuka" | "ditutup";
  musim: { id: Id; nama: string; tanggal_buka: Tanggal | null } | null;
  periksa: ButirPeriksaDto[];
  boleh_tutup: boolean;
  /**
   * Mode "terbuka" dengan `boleh_tutup`: disusun HANYA dari `pratinjau.hasil.angka` (yang di-sidik; kritik akuntansi
   * W-2). Bila ada butir wajib gagal: angka hidup berlabel sementara tanpa ruas BH-7, atau null.
   */
  laba: MusimLaba | null;
  bagi_hasil: MusimBagiHasil | null;
  /** "Bila musim ini rugi" (hanya bila dasar bagi < 0). */
  bila_rugi: string | null;
  formulir: {
    tanggal: Tanggal;
    min: Tanggal;
    max: Tanggal;
    sidik: string;
    /** Kritik ux W-2: musim produksi terbuka paling awal sesudahnya, bila musim yang ditutup adalah musim berjalan. */
    berjalan_baru: { id: Id; nama: string } | null;
  } | null;
  gagal_panen: { tampil: boolean; nilai: boolean } | null;
  /** Lembar konfirmasi (kritik ux W-3): angka dari pratinjau dan banyaknya baris yang ikut terkunci. */
  konfirmasi: {
    tanggal: Tanggal;
    laba_musim: number;
    bagian_pengelola: number;
    piutang_dipotong: number;
    dibayarkan: number;
    banyak_transaksi: number;
    banyak_biaya_umum: number;
    banyak_kasbon_pribadi: number;
    banyak_kegiatan: number;
    gagal_panen: boolean;
  } | null;
  ditutup: {
    tutup_buku_id: Id;
    tanggal: Tanggal;
    /** Nama anggota atau "Mantan anggota". */
    oleh: string;
    boleh_batal: boolean;
    alasan_tidak_batal: string | null;
    /**
     * Entri yang bisa diubah lagi bila dibatalkan (kritik ux S-4 `teksBatalIsi`): transaksi dicakup atau bermusim ini,
     * penjualan musim ini, dan kegiatan bertanggal [buka, tutup]; tanpa baris yang tetap terkunci tutup buku berlaku lain
     * (temuan walkthrough W-2). Permintaan L1.
     */
    banyak_entri: number;
    /** `hrefLaporan(dasar, "bagi_hasil", { bayar: siklus_id })` (kritik ux S-4). */
    href_bayar: string | null;
    /** `/pengaturan/musim#musim-{id}` (kritik ux S-4). */
    href_buka_berikutnya: string | null;
    /** Kritik ux W-2: musim berjalan masih menunjuk musim tertutup. */
    peringatan_berjalan: string | null;
  } | null;
};
export const KUNCI_DTO_TUTUP_BUKU = [
  "pilihan",
  "mode",
  "musim",
  "periksa",
  "boleh_tutup",
  "laba",
  "bagi_hasil",
  "bila_rugi",
  "formulir",
  "gagal_panen",
  "konfirmasi",
  "ditutup",
] as const satisfies readonly (keyof DtoTutupBuku)[];

// ---------------------------------------------------------------------------
// Indeks /laporan
// ---------------------------------------------------------------------------

export type KelompokLaporan = "Musim" | "Keuangan" | "Operasional";

export type DtoIndeksLaporan = {
  kelompok: {
    judul: KelompokLaporan;
    butir: { kode: KodeLaporan; judul: string; ringkas: string; href: string | null; tanda: string | null }[];
  }[];
};
export const KUNCI_DTO_INDEKS = ["kelompok"] as const satisfies readonly (keyof DtoIndeksLaporan)[];

/** true bila daftar kunci memuat SEMUA kunci DTO (satisfies di atas hanya menjamin bagian). */
type KunciLengkap<T, K extends readonly PropertyKey[]> = [Exclude<keyof T, K[number]>] extends [never] ? true : false;

/** Pemeriksa waktu kompilasi: ruas DTO baru tanpa kunci di KUNCI_DTO_* membuat tsc gagal di sini. */
export const KUNCI_DTO_LENGKAP: [
  KunciLengkap<DtoLaba, typeof KUNCI_DTO_LABA>,
  KunciLengkap<DtoBagiHasil, typeof KUNCI_DTO_BAGI_HASIL>,
  KunciLengkap<DtoNeraca, typeof KUNCI_DTO_NERACA>,
  KunciLengkap<DtoLaporanAnggaran, typeof KUNCI_DTO_ANGGARAN>,
  KunciLengkap<DtoTenagaKerja, typeof KUNCI_DTO_TENAGA_KERJA>,
  KunciLengkap<DtoLaporanKebutuhan, typeof KUNCI_DTO_KEBUTUHAN>,
  KunciLengkap<DtoHargaJual, typeof KUNCI_DTO_HARGA_JUAL>,
  KunciLengkap<DtoTutupBuku, typeof KUNCI_DTO_TUTUP_BUKU>,
  KunciLengkap<DtoIndeksLaporan, typeof KUNCI_DTO_INDEKS>,
] = [true, true, true, true, true, true, true, true, true];
