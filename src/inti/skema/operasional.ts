/**
 * RANCANGAN §5.5 Operasional.
 */
import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { kunciUsaha, rujukSatuUsaha, tanggal } from "./kolom";
import { kolomUsaha } from "./kolom-usaha";
import { unit, jenis_kegiatan, bahan } from "./induk";

export const STATUS_KEGIATAN = ["selesai", "rencana"] as const;

export const kegiatan = sqliteTable(
  "kegiatan",
  {
    ...kolomUsaha(),
    tanggal: tanggal("tanggal").notNull(),
    unit_id: text("unit_id"),
    jenis_kegiatan_id: text("jenis_kegiatan_id"),
    uraian: text("uraian"),
    jumlah_pekerja: integer("jumlah_pekerja"),
    /** Pekerja harian (dibayar per HOK) = Ya. Dipakai TK-4. */
    pekerja_harian: integer("pekerja_harian", { mode: "boolean" }).notNull().default(false),
    porsi_hok: real("porsi_hok"),
    status: text("status", { enum: STATUS_KEGIATAN }).notNull().default("selesai"),
    kondisi: text("kondisi"),
    /** JSON data modul (misalnya cuaca_id). Inti tidak membaca isinya. */
    atribut: text("atribut"),
    /**
     * Rujukan ke baris milik modul (rancangan Tahap 6 D-27), misalnya baris timeline yang dicatat lewat "Catat dari
     * Jadwal". Tanpa kunci tamu: inti tidak mengenal tabel modul; modul memeriksanya lewat `LayarModul.rujukanKegiatan`.
     */
    rujukan_modul: text("rujukan_modul"),
  },
  (t) => [
    kunciUsaha("kegiatan", t),
    index("kegiatan_usaha_tanggal").on(t.usaha_id, t.tanggal),
    index("kegiatan_rujukan_modul").on(t.usaha_id, t.rujukan_modul),
    rujukSatuUsaha("kegiatan_unit_fk", t, t.unit_id, unit),
    rujukSatuUsaha("kegiatan_jenis_fk", t, t.jenis_kegiatan_id, jenis_kegiatan),
  ],
);

export const pemakaian_bahan = sqliteTable(
  "pemakaian_bahan",
  {
    ...kolomUsaha(),
    kegiatan_id: text("kegiatan_id").notNull(),
    bahan_id: text("bahan_id").notNull(),
    /** Dalam satuan pakai bahan. */
    jumlah: real("jumlah"),
  },
  (t) => [
    kunciUsaha("pemakaian_bahan", t),
    index("pemakaian_bahan_kegiatan").on(t.usaha_id, t.kegiatan_id),
    rujukSatuUsaha("pemakaian_bahan_kegiatan_fk", t, t.kegiatan_id, kegiatan),
    rujukSatuUsaha("pemakaian_bahan_bahan_fk", t, t.bahan_id, bahan),
  ],
);
