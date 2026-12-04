/**
 * Skema isian Catat penjualan (Tahap 2 S10; RANCANGAN §5.4, ATURAN LB-1, BH-9). Aman untuk klien (K-8): hanya zod.
 * - Lahan dan musim wajib; berat dan harga boleh kosong (penjualan belum lengkap, W-BELUM-LENGKAP).
 * - Potongan per kg ≥ 0 (kosong = 0) dan tidak melebihi harga per kg.
 * - Cara jual hanya "timbang" (keputusan 14); kosong = timbang.
 * Bacaan "Penerimaan bersih" di formulir: `penerimaanPenjualan` dari `@/inti/hitung/indeks` (LB-1 per baris).
 */
import { z } from "zod";
import { CARA_JUAL } from "../../skema/pembukuan";
import { zDesimal, zId, zIdWajib, zRupiah, zTanggalWajib, zTeks } from "../bersama/form";

export const SkemaPenjualan = z
  .object({
    tanggal: zTanggalWajib("Tanggal"),
    unit_id: zIdWajib("lahan"),
    siklus_id: zIdWajib("musim"),
    cara_jual: z.preprocess((v) => (v === undefined || v === null || v === "" ? "timbang" : v), z.enum(CARA_JUAL, "Cara jual tidak sah.")),
    bentuk_id: zId("bentuk hasil"),
    berat_kg: zDesimal("Berat (kg)"),
    harga_per_kg: zRupiah("Harga per kg"),
    potongan_per_kg: zRupiah("Potongan per kg").transform((v) => v ?? 0),
    pembeli: zTeks("Pembeli", 100),
    catatan: zTeks("Catatan", 500),
  })
  .superRefine((v, ctx) => {
    if (v.harga_per_kg != null && v.potongan_per_kg > v.harga_per_kg) {
      ctx.addIssue({ code: "custom", path: ["potongan_per_kg"], message: "Potongan per kg tidak boleh melebihi harga per kg." });
    }
  });

export type IsianPenjualan = z.infer<typeof SkemaPenjualan>;
