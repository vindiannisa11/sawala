/**
 * Skema isian pembayaran bagi hasil (rancangan Tahap 4 §4.3, D-15). Aman untuk klien (K-8): hanya zod.
 * Kolom yang boleh ditulis: siklus_id, tanggal, jumlah_dibayar, catatan. Kolom lain dibuang.
 */
import { z } from "zod";
import { zIdWajib, zRupiahWajib, zTanggalWajib, zTeks } from "../bersama/form";

export const SkemaBayarBagiHasil = z.object({
  siklus_id: zIdWajib("musim"),
  tanggal: zTanggalWajib("Tanggal"),
  jumlah_dibayar: zRupiahWajib("Jumlah dibayar", { lebihDari: 0 }),
  catatan: zTeks("Catatan", 500),
});
export type IsianBayarBagiHasil = z.infer<typeof SkemaBayarBagiHasil>;

export const SkemaIdBayar = z.object({ id: zIdWajib("pembayaran") });
