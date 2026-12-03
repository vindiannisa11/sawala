import { text } from "drizzle-orm/sqlite-core";
import { kolomDasar } from "./kolom";
import { usaha } from "./akun";

/** Kolom dasar ditambah kepemilikan usaha (wajib) dan hapus lunak. */
export const kolomUsaha = () => ({
  ...kolomDasar(),
  usaha_id: text("usaha_id")
    .notNull()
    .references(() => usaha.id),
  dihapus_pada: text("dihapus_pada"),
});
