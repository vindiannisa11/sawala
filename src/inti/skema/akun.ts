/**
 * RANCANGAN §5.1 Akun dan keanggotaan.
 */
import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { kolomDasar } from "./kolom";

export const pengguna = sqliteTable(
  "pengguna",
  {
    ...kolomDasar(),
    nama: text("nama").notNull(),
    /** Email (huruf kecil) atau nomor HP dalam bentuk baku 62xxxxxxxxx. Unik. */
    pengenal_masuk: text("pengenal_masuk").notNull(),
    sandi_hash: text("sandi_hash").notNull(),
    admin_situs: integer("admin_situs", { mode: "boolean" }).notNull().default(false),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [uniqueIndex("pengguna_pengenal_masuk").on(t.pengenal_masuk)],
);

export const sesi = sqliteTable(
  "sesi",
  {
    ...kolomDasar(),
    pengguna_id: text("pengguna_id")
      .notNull()
      .references(() => pengguna.id),
    /** sha256 hex dari token acak; token aslinya hanya ada di kuki. */
    token_hash: text("token_hash").notNull(),
    /** Waktu ISO UTC. */
    kedaluwarsa: text("kedaluwarsa").notNull(),
  },
  (t) => [uniqueIndex("sesi_token_hash").on(t.token_hash), index("sesi_pengguna").on(t.pengguna_id)],
);

export const usaha = sqliteTable("usaha", {
  ...kolomDasar(),
  nama: text("nama").notNull(),
  /** Modul jenis usaha. Saat ini hanya 'tanaman'. */
  modul: text("modul").notNull(),
  lokasi: text("lokasi"),
  mulai_pencatatan: text("mulai_pencatatan"),
  diarsipkan: integer("diarsipkan", { mode: "boolean" }).notNull().default(false),
});

export const PERAN = ["pemodal", "pengelola"] as const;
export type Peran = (typeof PERAN)[number];

export const anggota = sqliteTable(
  "anggota",
  {
    ...kolomDasar(),
    usaha_id: text("usaha_id")
      .notNull()
      .references(() => usaha.id),
    pengguna_id: text("pengguna_id")
      .notNull()
      .references(() => pengguna.id),
    peran: text("peran", { enum: PERAN }).notNull(),
    aktif: integer("aktif", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [uniqueIndex("anggota_usaha_pengguna").on(t.usaha_id, t.pengguna_id), index("anggota_pengguna").on(t.pengguna_id)],
);

export const JENIS_UNDANGAN = ["anggota_usaha", "pemodal_baru", "atur_ulang_sandi"] as const;
export type JenisUndangan = (typeof JENIS_UNDANGAN)[number];

export const undangan = sqliteTable(
  "undangan",
  {
    ...kolomDasar(),
    jenis: text("jenis", { enum: JENIS_UNDANGAN }).notNull(),
    /** Untuk anggota_usaha dan atur ulang sandi yang dibuat Pemodal. */
    usaha_id: text("usaha_id").references(() => usaha.id),
    peran: text("peran", { enum: PERAN }),
    /** Untuk atur_ulang_sandi: akun yang sandinya diatur ulang. */
    pengguna_id: text("pengguna_id").references(() => pengguna.id),
    /** Nama yang diusulkan pengundang, mengisi awal formulir daftar. */
    nama_usulan: text("nama_usulan"),
    token_hash: text("token_hash").notNull(),
    kedaluwarsa: text("kedaluwarsa").notNull(),
    dipakai_pada: text("dipakai_pada"),
    dipakai_oleh: text("dipakai_oleh").references(() => pengguna.id),
    dicabut_pada: text("dicabut_pada"),
  },
  (t) => [uniqueIndex("undangan_token_hash").on(t.token_hash), index("undangan_usaha").on(t.usaha_id)],
);

export const AKSI_RIWAYAT = ["buat", "ubah", "hapus", "pulihkan"] as const;

/**
 * Jejak perubahan. `usaha_id` ditambahkan (tidak tertulis di §5.1) agar riwayat bisa disaring
 * per kebun tanpa membocorkan riwayat kebun lain. Kosong untuk perubahan akun di luar kebun.
 */
export const riwayat = sqliteTable(
  "riwayat",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    usaha_id: text("usaha_id").references(() => usaha.id),
    pengguna_id: text("pengguna_id").references(() => pengguna.id),
    waktu: text("waktu")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    tabel: text("tabel").notNull(),
    baris_id: text("baris_id").notNull(),
    aksi: text("aksi", { enum: AKSI_RIWAYAT }).notNull(),
    /** JSON baris sebelum perubahan. */
    sebelum: text("sebelum"),
    /** JSON baris sesudah perubahan. */
    sesudah: text("sesudah"),
  },
  (t) => [index("riwayat_usaha_waktu").on(t.usaha_id, t.waktu), index("riwayat_baris").on(t.tabel, t.baris_id)],
);
