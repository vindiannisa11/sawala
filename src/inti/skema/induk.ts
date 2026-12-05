/**
 * RANCANGAN §5.2 Pengaturan usaha dan §5.3 Data induk.
 *
 * Semua isi daftar adalah data milik kebun. Kode tidak pernah memeriksa nama tertentu;
 * perlakuan khusus dikenali dari kolom seperti `kategori.peran`, `sub_kategori.jenis`, `satuan.tanda_hok`.
 */
import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { kolomDasar, kunciUsaha, rujukSatuUsaha, tanggal } from "./kolom";
import { kolomUsaha } from "./kolom-usaha";
import { usaha } from "./akun";

// ---------------------------------------------------------------------------
// Pilihan yang menentukan cara menghitung (satu-satunya yang tetap di kode, §5.3)
// ---------------------------------------------------------------------------

export const PERAN_KATEGORI = [
  "tanah",
  "tenaga_kerja",
  "saprodi",
  "alat",
  "infrastruktur",
  "sewa",
  "kasbon_pengelola",
] as const;
export type PeranKategori = (typeof PERAN_KATEGORI)[number];

export const JENIS_AKUNTANSI = ["investasi", "biaya_usahatani", "biaya_umum", "piutang_pengelola"] as const;
export type JenisAkuntansi = (typeof JENIS_AKUNTANSI)[number];

export const PERLAKUAN_RUGI = ["dibawa", "ditanggung_pemodal", "dibagi_porsi"] as const;
export type PerlakuanRugi = (typeof PERLAKUAN_RUGI)[number];

export const KEPEMILIKAN_UNIT = ["milik", "sewa"] as const;
export const JENIS_SIKLUS = ["persiapan", "produksi"] as const;
export const STATUS_SIKLUS = ["rencana", "terbuka", "ditutup"] as const;

// ---------------------------------------------------------------------------
// §5.2 Pengaturan usaha (satu baris per usaha)
// ---------------------------------------------------------------------------

export const pengaturan_usaha = sqliteTable(
  "pengaturan_usaha",
  {
    ...kolomDasar(),
    usaha_id: text("usaha_id")
      .notNull()
      .references(() => usaha.id),
    upah_per_hok: integer("upah_per_hok").notNull().default(100000),
    /** Porsi bagi hasil Pengelola, 0..1. */
    porsi_pengelola: real("porsi_pengelola").notNull().default(0.5),
    potong_biaya_umum: integer("potong_biaya_umum", { mode: "boolean" }).notNull().default(true),
    potong_penyusutan: integer("potong_penyusutan", { mode: "boolean" }).notNull().default(true),
    perlakuan_rugi: text("perlakuan_rugi", { enum: PERLAKUAN_RUGI }).notNull().default("dibawa"),
    /** Kosong berarti jatah belum diisi: DO-10 berstatus "Jatah belum diisi" dan tombol jatah (DO-11) tidak aktif. */
    jatah_pribadi_per_minggu: integer("jatah_pribadi_per_minggu").default(400000),
    siklus_per_tahun: integer("siklus_per_tahun").notNull().default(3),
    masa_manfaat_persiapan_milik_tahun: integer("masa_manfaat_persiapan_milik_tahun").notNull().default(5),
    siklus_berjalan_id: text("siklus_berjalan_id"),
    /** JSON: ambang KRITIS dan PERHATIAN tiap sorotan. Kosong berarti nilai bawaan ATURAN-HITUNG. */
    ambang_sorotan: text("ambang_sorotan"),
    // Enam sakelar akses Pengelola (§3.2, §3.3)
    izin_catat_kas_pemodal: integer("izin_catat_kas_pemodal", { mode: "boolean" }).notNull().default(false),
    izin_catat_penjualan: integer("izin_catat_penjualan", { mode: "boolean" }).notNull().default(true),
    izin_ubah_timeline: integer("izin_ubah_timeline", { mode: "boolean" }).notNull().default(true),
    lihat_semua_transaksi: integer("lihat_semua_transaksi", { mode: "boolean" }).notNull().default(false),
    lihat_laba_bagi_hasil: integer("lihat_laba_bagi_hasil", { mode: "boolean" }).notNull().default(false),
    lihat_neraca_anggaran: integer("lihat_neraca_anggaran", { mode: "boolean" }).notNull().default(false),
    /**
     * Saat Pemodal terakhir menyimpan halaman Parameter (rancangan Tahap 6 D-9; kritik BB-1/W-1). Hanya diisi lewat
     * `ubahPengaturanUsaha(kx, nilai, { parameterDiperiksa: true })`, tidak oleh simpan ambang, sakelar akses, atau
     * buka musim. Kosong = langkah persiapan "Parameter dan bagi hasil" belum selesai. Nilai bawaan kolom di atas tetap.
     */
    parameter_diperiksa_pada: text("parameter_diperiksa_pada"),
  },
  (t) => [
    uniqueIndex("pengaturan_usaha_usaha").on(t.usaha_id),
    rujukSatuUsaha("pengaturan_siklus_berjalan_fk", t, t.siklus_berjalan_id, siklus),
  ],
);

// ---------------------------------------------------------------------------
// §5.3 Data induk
// ---------------------------------------------------------------------------

/** Unit produksi (di Modul Tanaman: lahan). */
export const unit = sqliteTable(
  "unit",
  {
    ...kolomUsaha(),
    kode: text("kode").notNull(),
    nama: text("nama"),
    kepemilikan: text("kepemilikan", { enum: KEPEMILIKAN_UNIT }),
    /** Ukuran unit; untuk lahan: luas m². */
    ukuran: real("ukuran"),
    sumber_air: text("sumber_air"),
    keterangan: text("keterangan"),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [kunciUsaha("unit", t), index("unit_usaha").on(t.usaha_id)],
);

export const tahun_usaha = sqliteTable(
  "tahun_usaha",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    mulai: tanggal("mulai").notNull(),
    akhir: tanggal("akhir").notNull(),
  },
  (t) => [kunciUsaha("tahun_usaha", t), index("tahun_usaha_usaha").on(t.usaha_id)],
);

/** Siklus (di Modul Tanaman: musim). */
export const siklus = sqliteTable(
  "siklus",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    komoditas: text("komoditas"),
    jenis: text("jenis", { enum: JENIS_SIKLUS }).notNull().default("produksi"),
    tahun_usaha_id: text("tahun_usaha_id").notNull(),
    tanggung_biaya_bersama: integer("tanggung_biaya_bersama", { mode: "boolean" }).notNull().default(true),
    status: text("status", { enum: STATUS_SIKLUS }).notNull().default("rencana"),
    tanggal_buka: tanggal("tanggal_buka"),
    tanggal_tutup: tanggal("tanggal_tutup"),
    gagal_panen: integer("gagal_panen", { mode: "boolean" }).notNull().default(false),
    urutan: integer("urutan").notNull().default(0),
  },
  (t) => [
    kunciUsaha("siklus", t),
    index("siklus_usaha").on(t.usaha_id),
    rujukSatuUsaha("siklus_tahun_usaha_fk", t, t.tahun_usaha_id, tahun_usaha),
  ],
);

export const kategori = sqliteTable(
  "kategori",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    /** Peran dalam aturan hitung; kosong berarti tanpa peran. */
    peran: text("peran", { enum: PERAN_KATEGORI }),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [kunciUsaha("kategori", t), index("kategori_usaha").on(t.usaha_id)],
);

export const sub_kategori = sqliteTable(
  "sub_kategori",
  {
    ...kolomUsaha(),
    kategori_id: text("kategori_id").notNull(),
    nama: text("nama").notNull(),
    jenis: text("jenis", { enum: JENIS_AKUNTANSI }).notNull(),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
    /**
     * Sub kategori tombol "Ambil sisa jatah" (Tahap 2, K-3). Paling banyak satu baris hidup bertanda per kebun, dan
     * hanya pada sub berjenis piutang_pengelola di kategori berperan kasbon_pengelola. Diperiksa lapisan akses.
     */
    tanda_jatah: integer("tanda_jatah", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [
    kunciUsaha("sub_kategori", t),
    index("sub_kategori_usaha").on(t.usaha_id),
    rujukSatuUsaha("sub_kategori_kategori_fk", t, t.kategori_id, kategori),
  ],
);

export const satuan = sqliteTable(
  "satuan",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    /** Satuan upah harian (HOK): dipakai rekonsiliasi tenaga kerja. */
    tanda_hok: integer("tanda_hok", { mode: "boolean" }).notNull().default(false),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [kunciUsaha("satuan", t), index("satuan_usaha").on(t.usaha_id)],
);

export const bahan = sqliteTable(
  "bahan",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    satuan_pakai_id: text("satuan_pakai_id").notNull(),
    kemasan_beli_id: text("kemasan_beli_id"),
    /** Isi satu kemasan dalam satuan pakai; kosong bila belum diketahui. */
    isi_per_kemasan: real("isi_per_kemasan"),
    batas_menipis: real("batas_menipis"),
    stok_awal: real("stok_awal").notNull().default(0),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    kunciUsaha("bahan", t),
    index("bahan_usaha").on(t.usaha_id),
    rujukSatuUsaha("bahan_satuan_pakai_fk", t, t.satuan_pakai_id, satuan),
    rujukSatuUsaha("bahan_kemasan_beli_fk", t, t.kemasan_beli_id, satuan),
  ],
);

export const jenis_kegiatan = sqliteTable(
  "jenis_kegiatan",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    /** Saran sub kategori saat mencatat upah kegiatan ini. */
    sub_kategori_upah_id: text("sub_kategori_upah_id"),
    tanda_olah_lahan: integer("tanda_olah_lahan", { mode: "boolean" }).notNull().default(false),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    kunciUsaha("jenis_kegiatan", t),
    index("jenis_kegiatan_usaha").on(t.usaha_id),
    rujukSatuUsaha("jenis_kegiatan_sub_kategori_fk", t, t.sub_kategori_upah_id, sub_kategori),
  ],
);

/** Daftar pilihan berupa label saja. `daftar` misalnya 'cuaca' atau 'bentuk_hasil'. */
export const pilihan = sqliteTable(
  "pilihan",
  {
    ...kolomUsaha(),
    daftar: text("daftar").notNull(),
    nama: text("nama").notNull(),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [kunciUsaha("pilihan", t), index("pilihan_usaha_daftar").on(t.usaha_id, t.daftar)],
);
