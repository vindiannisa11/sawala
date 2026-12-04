/**
 * Skema isian Kirim dana operasional (Tahap 2 S12; RANCANGAN §5.4). Aman untuk klien (K-8): hanya zod.
 * Kolom yang boleh ditulis: tanggal, jumlah, uraian, catatan. Kolom lain dibuang.
 */
import { z } from "zod";
import { zRupiahWajib, zTanggalWajib, zTeks } from "../bersama/form";

export const SkemaDana = z.object({
  tanggal: zTanggalWajib("Tanggal"),
  jumlah: zRupiahWajib("Jumlah dana", { lebihDari: 0 }),
  uraian: zTeks("Uraian", 200),
  catatan: zTeks("Catatan", 500),
});

export type IsianDana = z.infer<typeof SkemaDana>;
