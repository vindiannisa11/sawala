/**
 * Buku kiriman klien (Tahap 2, K-1): satu baris per kiriman formulir yang sudah tersimpan, agar kiriman ulang
 * (draf HP, ketukan ganda, ulang otomatis saat koneksi kembali) hanya menulis sekali.
 *
 * Bukan tabel data usaha: tanpa hapus lunak dan tanpa riwayat, tidak didaftarkan ke `daftarkanTabelUsaha`.
 * Hanya ditulis dan dibaca oleh src/inti/akses/kirim.ts. Kunci berlaku per usaha DAN per pengguna, sehingga
 * pengguna lain tidak pernah bisa membaca `hasil` milik orang lain.
 */
import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { idBaru, waktuSekarang } from "./kolom";
import { usaha, pengguna } from "./akun";

export const kiriman_klien = sqliteTable(
  "kiriman_klien",
  {
    id: text("id").primaryKey().$defaultFn(idBaru),
    usaha_id: text("usaha_id")
      .notNull()
      .references(() => usaha.id),
    pengguna_id: text("pengguna_id")
      .notNull()
      .references(() => pengguna.id),
    /** 32 heks acak dari HP, dibuat saat formulir dibuka. */
    kunci: text("kunci").notNull(),
    /** Jenis kiriman, misalnya "kegiatan" atau "belanja". */
    jenis: text("jenis").notNull(),
    /** JSON: id baris yang ditulis kiriman ini (dikembalikan apa adanya saat kiriman diulang). */
    hasil: text("hasil").notNull(),
    dibuat_pada: text("dibuat_pada").notNull().$defaultFn(waktuSekarang),
  },
  (t) => [uniqueIndex("kiriman_klien_kunci").on(t.usaha_id, t.pengguna_id, t.kunci)],
);
