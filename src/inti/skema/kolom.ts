/**
 * Kolom bersama (RANCANGAN §5, ketentuan umum).
 *
 * - Setiap tabel: id, dibuat_pada, diubah_pada, dibuat_oleh.
 * - Setiap tabel milik usaha: usaha_id dan dihapus_pada (hapus lunak).
 * - Waktu kejadian disimpan sebagai teks ISO UTC; tanggal kalender sebagai 'YYYY-MM-DD' (WIB).
 */
import { text, uniqueIndex, foreignKey, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";

export const idBaru = () => crypto.randomUUID();
export const waktuSekarang = () => new Date().toISOString();

/** Kolom dasar untuk semua tabel. `dibuat_oleh` boleh kosong untuk baris buatan sistem (isi awal, impor). */
export const kolomDasar = () => ({
  id: text("id").primaryKey().$defaultFn(idBaru),
  dibuat_pada: text("dibuat_pada").notNull().$defaultFn(waktuSekarang),
  diubah_pada: text("diubah_pada").notNull().$defaultFn(waktuSekarang).$onUpdateFn(waktuSekarang),
  dibuat_oleh: text("dibuat_oleh"),
});

/** Kolom tanggal kalender WIB 'YYYY-MM-DD'. */
export const tanggal = (nama: string) => text(nama);

type TabelUsaha = { id: AnySQLiteColumn; usaha_id: AnySQLiteColumn };

/**
 * Indeks unik (usaha_id, id) agar tabel lain bisa merujuk baris ini lewat kunci tamu majemuk.
 * Dengan begitu basis data sendiri menolak rujukan ke baris milik usaha lain.
 */
export const kunciUsaha = (nama: string, t: TabelUsaha) => uniqueIndex(`${nama}_usaha_id_id`).on(t.usaha_id, t.id);

/**
 * Kunci tamu majemuk dalam satu usaha: (usaha_id, kolom) → (target.usaha_id, target.id).
 * Bila kolom bernilai NULL, SQLite tidak memeriksanya (rujukan boleh kosong).
 */
export const rujukSatuUsaha = (
  nama: string,
  t: { usaha_id: AnySQLiteColumn },
  kolom: AnySQLiteColumn,
  target: TabelUsaha,
) =>
  foreignKey({
    name: nama,
    columns: [t.usaha_id, kolom],
    foreignColumns: [target.usaha_id, target.id],
  });
