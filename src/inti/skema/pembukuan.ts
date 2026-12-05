/**
 * RANCANGAN §5.4 Pembukuan. Uang: rupiah bulat (integer). Kuantitas: boleh pecahan (real).
 */
import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, real, index, uniqueIndex, type SQLiteTableExtraConfigValue } from "drizzle-orm/sqlite-core";
import { kunciUsaha, rujukSatuUsaha, tanggal } from "./kolom";
import { kolomUsaha } from "./kolom-usaha";
import { pengguna } from "./akun";
import { unit, siklus, tahun_usaha, sub_kategori, satuan, bahan, pilihan } from "./induk";

export const STATUS_TRANSAKSI = ["lunas", "dp", "kasbon", "belum_bayar", "cicilan_hutang"] as const;
export const SUMBER_DANA = ["kas_pemodal", "dana_operasional"] as const;
/** 'unit' = satu lahan (unit_id terisi); 'umum' = sengaja tidak terikat lahan; 'belum' = belum ditentukan. */
export const LINGKUP_UNIT = ["unit", "umum", "belum"] as const;
export const SATUAN_BELI = ["pakai", "kemasan"] as const;
export const TERKAIT_HUTANG = ["tanah", "sewa", "lainnya"] as const;
export const CARA_JUAL = ["timbang"] as const;
export const CARA_KUANTITAS = ["per_ukuran", "per_unit", "total", "lumpsum"] as const;
/**
 * Pembulatan kuantitas pos cara "per ukuran" (AG-1, ATURAN 10.1):
 * 'atas_per_unit' = bulat-atas tiap lahan (bawaan); 'bulat_total' = tanpa pembulatan per lahan, total dibulatkan ke bilangan terdekat.
 */
export const CARA_PEMBULATAN = ["atas_per_unit", "bulat_total"] as const;
/**
 * Asal pos anggaran (migrasi 0004, rancangan Tahap 5 D-14): 'isian' = diisi pengguna; 'susun' = disusun sekali jalan dari
 * timeline sebuah musim oleh modul (tanpa kaitan hidup; susun ulang menemukan posnya lewat bahan_id).
 */
export const ASAL_POS = ["isian", "susun"] as const;
export const PEMILIK_LAMPIRAN = ["nota", "transaksi", "kegiatan"] as const;

export const nota = sqliteTable(
  "nota",
  {
    ...kolomUsaha(),
    tanggal: tanggal("tanggal").notNull(),
    dibayar_ke: text("dibayar_ke"),
    catatan: text("catatan"),
  },
  (t) => [kunciUsaha("nota", t), index("nota_usaha").on(t.usaha_id)],
);

export const hutang = sqliteTable(
  "hutang",
  {
    ...kolomUsaha(),
    tanggal: tanggal("tanggal").notNull(),
    pihak: text("pihak").notNull(),
    uraian: text("uraian"),
    jumlah_awal: integer("jumlah_awal").notNull(),
    jatuh_tempo: tanggal("jatuh_tempo"),
    terkait: text("terkait", { enum: TERKAIT_HUTANG }).notNull().default("lainnya"),
    tahun_usaha_id: text("tahun_usaha_id"),
    transaksi_asal_id: text("transaksi_asal_id"),
    /** Lahan yang terkait; wajib diisi untuk hutang sewa agar sisa sewa terbagi per lahan (LB-4, PL-22, PL-32). */
    unit_id: text("unit_id"),
    catatan: text("catatan"),
  },
  (t): SQLiteTableExtraConfigValue[] => [
    kunciUsaha("hutang", t),
    index("hutang_usaha").on(t.usaha_id),
    rujukSatuUsaha("hutang_tahun_usaha_fk", t, t.tahun_usaha_id, tahun_usaha),
    rujukSatuUsaha("hutang_unit_fk", t, t.unit_id, unit),
    rujukSatuUsaha("hutang_transaksi_asal_fk", t, t.transaksi_asal_id, transaksi),
  ],
);

export const aset = sqliteTable(
  "aset",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    umur_tahun: real("umur_tahun"),
    catatan: text("catatan"),
  },
  (t) => [kunciUsaha("aset", t), index("aset_usaha").on(t.usaha_id)],
);

export const transaksi = sqliteTable(
  "transaksi",
  {
    ...kolomUsaha(),
    tanggal: tanggal("tanggal").notNull(),
    /** TR-001 dst.; unik per usaha dan tidak dipakai ulang (baris terhapus tetap ada). */
    no_bukti: text("no_bukti").notNull(),
    nota_id: text("nota_id"),
    sub_kategori_id: text("sub_kategori_id"),
    lingkup_unit: text("lingkup_unit", { enum: LINGKUP_UNIT }).notNull().default("belum"),
    unit_id: text("unit_id"),
    /** Kosong berarti Umum. */
    siklus_id: text("siklus_id"),
    tahun_usaha_id: text("tahun_usaha_id"),
    uraian: text("uraian"),
    satuan_id: text("satuan_id"),
    kuantitas: real("kuantitas"),
    harga_satuan: integer("harga_satuan"),
    /** Rupiah yang benar-benar dibayar. Kosong bila belum diketahui (masuk daftar Lengkapi data). */
    jumlah: integer("jumlah"),
    status: text("status", { enum: STATUS_TRANSAKSI }).notNull().default("lunas"),
    dibayar_ke: text("dibayar_ke"),
    sumber_dana: text("sumber_dana", { enum: SUMBER_DANA }).notNull(),
    bahan_id: text("bahan_id"),
    satuan_beli: text("satuan_beli", { enum: SATUAN_BELI }),
    hutang_id: text("hutang_id"),
    aset_id: text("aset_id"),
    catatan: text("catatan"),
    diperiksa_oleh: text("diperiksa_oleh").references(() => pengguna.id),
    diperiksa_pada: text("diperiksa_pada"),
  },
  (t): SQLiteTableExtraConfigValue[] => [
    kunciUsaha("transaksi", t),
    uniqueIndex("transaksi_no_bukti").on(t.usaha_id, t.no_bukti),
    index("transaksi_usaha_tanggal").on(t.usaha_id, t.tanggal),
    rujukSatuUsaha("transaksi_nota_fk", t, t.nota_id, nota),
    rujukSatuUsaha("transaksi_sub_kategori_fk", t, t.sub_kategori_id, sub_kategori),
    rujukSatuUsaha("transaksi_unit_fk", t, t.unit_id, unit),
    rujukSatuUsaha("transaksi_siklus_fk", t, t.siklus_id, siklus),
    rujukSatuUsaha("transaksi_tahun_usaha_fk", t, t.tahun_usaha_id, tahun_usaha),
    rujukSatuUsaha("transaksi_satuan_fk", t, t.satuan_id, satuan),
    rujukSatuUsaha("transaksi_bahan_fk", t, t.bahan_id, bahan),
    rujukSatuUsaha("transaksi_hutang_fk", t, t.hutang_id, hutang),
    rujukSatuUsaha("transaksi_aset_fk", t, t.aset_id, aset),
  ],
);

export const lampiran = sqliteTable(
  "lampiran",
  {
    ...kolomUsaha(),
    pemilik_jenis: text("pemilik_jenis", { enum: PEMILIK_LAMPIRAN }).notNull(),
    pemilik_id: text("pemilik_id").notNull(),
    /** Jalur relatif di dalam folder data/. Tidak pernah di folder publik. */
    berkas: text("berkas").notNull(),
    jenis_mime: text("jenis_mime"),
    ukuran: integer("ukuran"),
  },
  (t) => [kunciUsaha("lampiran", t), index("lampiran_pemilik").on(t.usaha_id, t.pemilik_jenis, t.pemilik_id)],
);

export const dana_operasional = sqliteTable(
  "dana_operasional",
  {
    ...kolomUsaha(),
    tanggal: tanggal("tanggal").notNull(),
    jumlah: integer("jumlah").notNull(),
    uraian: text("uraian"),
    catatan: text("catatan"),
  },
  (t) => [kunciUsaha("dana_operasional", t), index("dana_operasional_usaha").on(t.usaha_id, t.tanggal)],
);

export const penjualan = sqliteTable(
  "penjualan",
  {
    ...kolomUsaha(),
    tanggal: tanggal("tanggal").notNull(),
    unit_id: text("unit_id"),
    siklus_id: text("siklus_id"),
    cara_jual: text("cara_jual", { enum: CARA_JUAL }).notNull().default("timbang"),
    /** Pilihan dari daftar 'bentuk_hasil'. */
    bentuk_id: text("bentuk_id"),
    berat_kg: real("berat_kg"),
    harga_per_kg: integer("harga_per_kg"),
    potongan_per_kg: integer("potongan_per_kg").notNull().default(0),
    pembeli: text("pembeli"),
    catatan: text("catatan"),
  },
  (t) => [
    kunciUsaha("penjualan", t),
    index("penjualan_usaha").on(t.usaha_id, t.tanggal),
    rujukSatuUsaha("penjualan_unit_fk", t, t.unit_id, unit),
    rujukSatuUsaha("penjualan_siklus_fk", t, t.siklus_id, siklus),
    rujukSatuUsaha("penjualan_bentuk_fk", t, t.bentuk_id, pilihan),
  ],
);

export const anggaran_pos = sqliteTable(
  "anggaran_pos",
  {
    ...kolomUsaha(),
    kelompok: text("kelompok"),
    uraian: text("uraian").notNull(),
    satuan_id: text("satuan_id"),
    harga_satuan: integer("harga_satuan"),
    cara_kuantitas: text("cara_kuantitas", { enum: CARA_KUANTITAS }).notNull(),
    kebutuhan_per_1000: real("kebutuhan_per_1000"),
    /** Pembulatan kuantitas per lahan untuk cara "per ukuran" (AG-1). Kolom lama `pembulatan` (kelipatan) dihapus: tidak dipakai aturan mana pun. */
    cara_pembulatan: text("cara_pembulatan", { enum: CARA_PEMBULATAN }).notNull().default("atas_per_unit"),
    kuantitas_total: real("kuantitas_total"),
    /** Untuk cara lumpsum: rupiah diisi langsung. */
    jumlah: integer("jumlah"),
    sub_kategori_id: text("sub_kategori_id"),
    siklus_id: text("siklus_id"),
    urutan: integer("urutan").notNull().default(0),
    asal: text("asal", { enum: ASAL_POS }).notNull().default("isian"),
    /**
     * Bahan pos yang disusun dari timeline (asal 'susun'); kosong untuk pos isian. Sengaja TANPA kunci tamu: rujukan
     * majemuk (rujukSatuUsaha) membuat drizzle-kit membangun ulang tabel ini (migrasi 0004 hanya menambah kolom). Perintah
     * susun memeriksa bahwa bahan itu milik kebun ini di dalam transaksi tulis; mesin hitung tidak membaca kolom ini.
     */
    bahan_id: text("bahan_id"),
  },
  (t) => [
    kunciUsaha("anggaran_pos", t),
    index("anggaran_pos_usaha").on(t.usaha_id),
    // Satu pos susun hidup per (musim, bahan): penahan susun ulang yang idempoten (migrasi 0004).
    uniqueIndex("anggaran_pos_susun")
      .on(t.usaha_id, t.siklus_id, t.bahan_id)
      .where(sql`${t.asal} = 'susun' AND ${t.dihapus_pada} IS NULL`),
    rujukSatuUsaha("anggaran_pos_satuan_fk", t, t.satuan_id, satuan),
    rujukSatuUsaha("anggaran_pos_sub_kategori_fk", t, t.sub_kategori_id, sub_kategori),
    rujukSatuUsaha("anggaran_pos_siklus_fk", t, t.siklus_id, siklus),
  ],
);

export const anggaran_pos_unit = sqliteTable(
  "anggaran_pos_unit",
  {
    ...kolomUsaha(),
    pos_id: text("pos_id").notNull(),
    unit_id: text("unit_id").notNull(),
    kuantitas: real("kuantitas"),
  },
  (t) => [
    kunciUsaha("anggaran_pos_unit", t),
    // Hanya baris hidup (migrasi 0003, rancangan Tahap 4 D-19): lahan yang dilepas dari pos boleh ditambahkan lagi.
    uniqueIndex("anggaran_pos_unit_pos_unit").on(t.pos_id, t.unit_id).where(sql`${t.dihapus_pada} IS NULL`),
    rujukSatuUsaha("anggaran_pos_unit_pos_fk", t, t.pos_id, anggaran_pos),
    rujukSatuUsaha("anggaran_pos_unit_unit_fk", t, t.unit_id, unit),
  ],
);

export const tutup_buku = sqliteTable(
  "tutup_buku",
  {
    ...kolomUsaha(),
    siklus_id: text("siklus_id").notNull(),
    tanggal_tutup: tanggal("tanggal_tutup").notNull(),
    /** JSON: LB-1..LB-6, LB-8, BH-1..BH-8, saldo piutang, piutang dipotong. */
    angka: text("angka").notNull(),
    /** JSON: daftar id transaksi yang dicakup. */
    transaksi_dicakup: text("transaksi_dicakup").notNull(),
    /**
     * JSON string[]: lahan yang ikut musim saat tutup buku (rancangan Tahap 6 D-28), untuk kunci kegiatan per lahan.
     * Kosong (baris lama) = kunci menurut tanggal saja. Bukan bagian sidik (bukan uang).
     */
    unit_dicakup: text("unit_dicakup"),
    ditutup_oleh: text("ditutup_oleh").references(() => pengguna.id),
    dibatalkan_pada: text("dibatalkan_pada"),
    dibatalkan_oleh: text("dibatalkan_oleh").references(() => pengguna.id),
  },
  (t) => [
    kunciUsaha("tutup_buku", t),
    index("tutup_buku_siklus").on(t.usaha_id, t.siklus_id),
    // Paling banyak satu tutup buku berlaku per musim (migrasi 0003, D-19): penahan kiriman ganda di bawah perintah.
    uniqueIndex("tutup_buku_berlaku")
      .on(t.usaha_id, t.siklus_id)
      .where(sql`${t.dibatalkan_pada} IS NULL AND ${t.dihapus_pada} IS NULL`),
    rujukSatuUsaha("tutup_buku_siklus_fk", t, t.siklus_id, siklus),
  ],
);

export const pembayaran_bagi_hasil = sqliteTable(
  "pembayaran_bagi_hasil",
  {
    ...kolomUsaha(),
    tanggal: tanggal("tanggal").notNull(),
    siklus_id: text("siklus_id").notNull(),
    jumlah_dibayar: integer("jumlah_dibayar").notNull(),
    catatan: text("catatan"),
  },
  (t) => [
    kunciUsaha("pembayaran_bagi_hasil", t),
    index("pembayaran_bagi_hasil_siklus").on(t.usaha_id, t.siklus_id),
    rujukSatuUsaha("pembayaran_bagi_hasil_siklus_fk", t, t.siklus_id, siklus),
  ],
);
