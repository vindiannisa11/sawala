/**
 * RANCANGAN §5.6 Modul Tanaman. Modul boleh memakai tabel inti; inti tidak mengimpor modul.
 * Semua isi agronomi (fase, jenis kerja, timeline, templat, pustaka) adalah data yang disunting pengguna.
 */
import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { kunciUsaha, rujukSatuUsaha, tanggal } from "../../../inti/skema/kolom";
import { kolomUsaha } from "../../../inti/skema/kolom-usaha";
import { unit, siklus, bahan } from "../../../inti/skema/induk";
import { SATUAN_BELI } from "../../../inti/skema/pembukuan";

export const CARA_HOK = ["per_tangki", "per_luas", "tidak_dihitung"] as const;

/** Keikutsertaan satu lahan pada satu musim. */
export const tanam = sqliteTable(
  "tanam",
  {
    ...kolomUsaha(),
    siklus_id: text("siklus_id").notNull(),
    unit_id: text("unit_id").notNull(),
    tanggal_tanam: tanggal("tanggal_tanam"),
    tanggal_keluar_rambut: tanggal("tanggal_keluar_rambut"),
    varietas: text("varietas"),
    catatan: text("catatan"),
  },
  (t) => [
    kunciUsaha("tanam", t),
    // Hanya baris hidup (migrasi 0004, rancangan Tahap 5 D-3): lahan yang dikeluarkan dari musim (hapus lunak) boleh
    // diikutkan lagi; dua baris hidup untuk lahan dan musim yang sama tetap ditolak.
    uniqueIndex("tanam_siklus_unit").on(t.usaha_id, t.siklus_id, t.unit_id).where(sql`${t.dihapus_pada} IS NULL`),
    rujukSatuUsaha("tanam_siklus_fk", t, t.siklus_id, siklus),
    rujukSatuUsaha("tanam_unit_fk", t, t.unit_id, unit),
  ],
);

export const parameter_tanam = sqliteTable(
  "parameter_tanam",
  {
    ...kolomUsaha(),
    siklus_id: text("siklus_id").notNull(),
    umur_panen_awal_hst: integer("umur_panen_awal_hst"),
    umur_panen_akhir_hst: integer("umur_panen_akhir_hst"),
    hari_rambut_ke_panen_awal: integer("hari_rambut_ke_panen_awal"),
    hari_rambut_ke_panen_akhir: integer("hari_rambut_ke_panen_akhir"),
    potensi_hasil_min_ton_ha: real("potensi_hasil_min_ton_ha"),
    potensi_hasil_maks_ton_ha: real("potensi_hasil_maks_ton_ha"),
    produktivitas_acuan_ton_ha: real("produktivitas_acuan_ton_ha"),
    harga_jual_acuan_per_kg: integer("harga_jual_acuan_per_kg"),
    harga_jual_proyeksi_per_kg: integer("harga_jual_proyeksi_per_kg"),
    /** JSON number[]: daftar produktivitas (ton/ha) tabel sensitivitas PR-11. Kosong: 4, 6, 8, ..., 24, 25. */
    sensitivitas_produktivitas: text("sensitivitas_produktivitas"),
    /** JSON number[]: daftar harga jual (Rp/kg) tabel sensitivitas PR-11. Kosong: 3.000 sampai 7.000. */
    sensitivitas_harga: text("sensitivitas_harga"),
  },
  (t) => [
    kunciUsaha("parameter_tanam", t),
    uniqueIndex("parameter_tanam_siklus").on(t.usaha_id, t.siklus_id),
    rujukSatuUsaha("parameter_tanam_siklus_fk", t, t.siklus_id, siklus),
  ],
);

export const fase_tanam = sqliteTable(
  "fase_tanam",
  {
    ...kolomUsaha(),
    siklus_id: text("siklus_id").notNull(),
    nama: text("nama").notNull(),
    /** Kosong untuk fase yang hanya label timeline (misalnya Pra-tanam). */
    hst_mulai: integer("hst_mulai"),
    tanda_panen: integer("tanda_panen", { mode: "boolean" }).notNull().default(false),
    /**
     * Fase saat tombol "Catat keluar rambut" muncul (rancangan Tahap 5 D-16; paling banyak satu per musim, diperiksa
     * perintah fase). Penanda data, bukan nama: modul tanpa konsep keluar rambut tidak menandai fase mana pun.
     */
    tanda_rambut: integer("tanda_rambut", { mode: "boolean" }).notNull().default(false),
    urutan: integer("urutan").notNull().default(0),
  },
  (t) => [
    kunciUsaha("fase_tanam", t),
    index("fase_tanam_siklus").on(t.usaha_id, t.siklus_id),
    rujukSatuUsaha("fase_tanam_siklus_fk", t, t.siklus_id, siklus),
  ],
);

export const jenis_kerja = sqliteTable(
  "jenis_kerja",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    cara_hok: text("cara_hok", { enum: CARA_HOK }).notNull().default("tidak_dihitung"),
    tangki_per_orang_per_hok: real("tangki_per_orang_per_hok"),
    tangki_per_1000: real("tangki_per_1000"),
    hok_per_1000: real("hok_per_1000"),
    urutan: integer("urutan").notNull().default(0),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [kunciUsaha("jenis_kerja", t), index("jenis_kerja_usaha").on(t.usaha_id)],
);

export const timeline = sqliteTable(
  "timeline",
  {
    ...kolomUsaha(),
    siklus_id: text("siklus_id").notNull(),
    urutan: integer("urutan").notNull().default(0),
    hst: integer("hst"),
    fase_id: text("fase_id"),
    kegiatan: text("kegiatan"),
    bahan_id: text("bahan_id"),
    dosis_per_1000: real("dosis_per_1000"),
    /** Satuan dosis: satuan pakai bahan, atau kemasan beli (dikalikan isi per kemasan, TL-7). */
    satuan_dosis: text("satuan_dosis", { enum: SATUAN_BELI }).notNull().default("pakai"),
    tangki_per_1000: real("tangki_per_1000"),
    jenis_kerja_id: text("jenis_kerja_id"),
    cara_aplikasi: text("cara_aplikasi"),
  },
  (t) => [
    kunciUsaha("timeline", t),
    index("timeline_siklus").on(t.usaha_id, t.siklus_id),
    rujukSatuUsaha("timeline_siklus_fk", t, t.siklus_id, siklus),
    rujukSatuUsaha("timeline_fase_fk", t, t.fase_id, fase_tanam),
    rujukSatuUsaha("timeline_bahan_fk", t, t.bahan_id, bahan),
    rujukSatuUsaha("timeline_jenis_kerja_fk", t, t.jenis_kerja_id, jenis_kerja),
  ],
);

/**
 * Pasangan (baris timeline, lahan) yang ditandai "Tidak dikerjakan" (rancangan Tahap 6 D-27): tidak lagi masuk daftar
 * Terlewat (TL-12). Jenis "bermusim" (kunci musim Tahap 5 D-7). Batalkan = hapus lunak; indeks unik hanya baris hidup,
 * sehingga pasangan yang sama boleh ditandai lagi sesudah dibatalkan.
 */
export const jadwal_abaikan = sqliteTable(
  "jadwal_abaikan",
  {
    ...kolomUsaha(),
    siklus_id: text("siklus_id").notNull(),
    timeline_id: text("timeline_id").notNull(),
    unit_id: text("unit_id").notNull(),
    alasan: text("alasan"),
  },
  (t) => [
    kunciUsaha("jadwal_abaikan", t),
    uniqueIndex("jadwal_abaikan_pasangan").on(t.usaha_id, t.timeline_id, t.unit_id).where(sql`${t.dihapus_pada} IS NULL`),
    rujukSatuUsaha("jadwal_abaikan_siklus_fk", t, t.siklus_id, siklus),
    rujukSatuUsaha("jadwal_abaikan_timeline_fk", t, t.timeline_id, timeline),
    rujukSatuUsaha("jadwal_abaikan_unit_fk", t, t.unit_id, unit),
  ],
);

export const templat_timeline = sqliteTable(
  "templat_timeline",
  {
    ...kolomUsaha(),
    nama: text("nama").notNull(),
    komoditas: text("komoditas"),
    keterangan: text("keterangan"),
    /**
     * Kode isi awal asal templat (misalnya kode pilihan isi awal), atau kosong untuk templat buatan pengguna. Dipakai
     * "Tambahkan isi awal" agar tidak menggandakan templat tanpa mencocokkan nama (rancangan Tahap 5 D-3, D-26).
     */
    kode_asal: text("kode_asal"),
    /** Arsip (tidak tampil di pilihan Pakai templat), bukan dihapus (keputusan pemilik 17: Tabel B sebagai arsip). */
    diarsipkan: integer("diarsipkan", { mode: "boolean" }).notNull().default(false),
    /**
     * Parameter agronomi yang dibawa templat (RANCANGAN §5.6, §7.4): disalin ke parameter_tanam musim yang memakai
     * templat bila musim itu belum punya parameter. Produktivitas, harga, dan daftar sensitivitas bukan data templat.
     */
    umur_panen_awal_hst: integer("umur_panen_awal_hst"),
    umur_panen_akhir_hst: integer("umur_panen_akhir_hst"),
    hari_rambut_ke_panen_awal: integer("hari_rambut_ke_panen_awal"),
    hari_rambut_ke_panen_akhir: integer("hari_rambut_ke_panen_akhir"),
    potensi_hasil_min_ton_ha: real("potensi_hasil_min_ton_ha"),
    potensi_hasil_maks_ton_ha: real("potensi_hasil_maks_ton_ha"),
  },
  (t) => [kunciUsaha("templat_timeline", t), index("templat_timeline_usaha").on(t.usaha_id)],
);

/**
 * Fase yang dibawa templat (rancangan Tahap 5 D-3). fase_tanam wajib bermusim, sedangkan templat tidak; Pakai templat
 * menyalin fase ini ke musim tujuan (menurut nama, tanpa membedakan huruf besar) bila pelakunya boleh mengatur usaha.
 */
export const templat_fase = sqliteTable(
  "templat_fase",
  {
    ...kolomUsaha(),
    templat_id: text("templat_id").notNull(),
    nama: text("nama").notNull(),
    hst_mulai: integer("hst_mulai"),
    tanda_panen: integer("tanda_panen", { mode: "boolean" }).notNull().default(false),
    tanda_rambut: integer("tanda_rambut", { mode: "boolean" }).notNull().default(false),
    urutan: integer("urutan").notNull().default(0),
  },
  (t) => [
    kunciUsaha("templat_fase", t),
    index("templat_fase_templat").on(t.usaha_id, t.templat_id),
    rujukSatuUsaha("templat_fase_templat_fk", t, t.templat_id, templat_timeline),
  ],
);

export const templat_timeline_baris = sqliteTable(
  "templat_timeline_baris",
  {
    ...kolomUsaha(),
    templat_id: text("templat_id").notNull(),
    urutan: integer("urutan").notNull().default(0),
    hst: integer("hst"),
    /** Templat tidak terikat musim, sehingga fase disimpan sebagai nama. */
    fase_nama: text("fase_nama"),
    kegiatan: text("kegiatan"),
    bahan_id: text("bahan_id"),
    dosis_per_1000: real("dosis_per_1000"),
    satuan_dosis: text("satuan_dosis", { enum: SATUAN_BELI }).notNull().default("pakai"),
    tangki_per_1000: real("tangki_per_1000"),
    jenis_kerja_id: text("jenis_kerja_id"),
    cara_aplikasi: text("cara_aplikasi"),
    sumber: text("sumber"),
  },
  (t) => [
    kunciUsaha("templat_timeline_baris", t),
    index("templat_timeline_baris_templat").on(t.usaha_id, t.templat_id),
    rujukSatuUsaha("templat_baris_templat_fk", t, t.templat_id, templat_timeline),
    rujukSatuUsaha("templat_baris_bahan_fk", t, t.bahan_id, bahan),
    rujukSatuUsaha("templat_baris_jenis_kerja_fk", t, t.jenis_kerja_id, jenis_kerja),
  ],
);

export const pustaka = sqliteTable(
  "pustaka",
  {
    ...kolomUsaha(),
    judul: text("judul").notNull(),
    isi: text("isi").notNull(),
    sumber: text("sumber"),
  },
  (t) => [kunciUsaha("pustaka", t), index("pustaka_usaha").on(t.usaha_id)],
);
