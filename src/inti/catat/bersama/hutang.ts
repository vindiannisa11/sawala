/**
 * Aturan hutang yang butuh basis data (S0, Kritik 9), dipakai alur DP → hutang (K2) dan perintah hutang (K3):
 * - jumlah awal > 0 (rupiah bulat);
 * - hutang sewa butuh tahun usaha;
 * - transaksi asal ("Buat hutang sisa") harus transaksi hidup berstatus DP yang belum punya hutang hidup lain.
 * Skema isiannya di src/inti/catat/hutang/skema.ts (aman untuk klien).
 */
import { and, eq, isNull, ne } from "drizzle-orm";
import * as A from "@/inti/akses";
import { hutang, transaksi } from "@/inti/skema";
import type { IsianHutang } from "../hutang/skema";

export type BarisHutang = typeof hutang.$inferSelect;

export async function periksaHutang(tkx: A.Konteks, nilai: Partial<IsianHutang>, lama?: BarisHutang | null): Promise<void> {
  const m = { ...(lama ?? {}), ...nilai } as Partial<IsianHutang>;
  if (typeof m.jumlah_awal !== "number" || !Number.isInteger(m.jumlah_awal) || m.jumlah_awal <= 0) {
    throw new A.GalatData("Jumlah hutang harus lebih dari 0.");
  }
  if (m.terkait === "sewa" && !m.tahun_usaha_id) throw new A.GalatData("Hutang sewa harus punya tahun usaha.");
  const asal = m.transaksi_asal_id;
  if (asal && asal !== lama?.transaksi_asal_id) {
    const t = await A.ambil(tkx, transaksi, asal);
    if (!t) throw new A.GalatData("Transaksi asal tidak ditemukan di kebun ini.");
    if (t.status !== "dp") throw new A.GalatData(`Transaksi ${t.no_bukti} bukan pembayaran DP, jadi tidak bisa menjadi asal hutang sisa.`);
    const lain = await A.daftar(tkx, hutang, {
      saring: and(eq(hutang.transaksi_asal_id, asal), isNull(hutang.dihapus_pada), lama?.id ? ne(hutang.id, lama.id) : undefined),
      batas: 1,
    });
    if (lain.length) throw new A.GalatData(`Transaksi ${t.no_bukti} sudah punya hutang sisa (${lain[0].pihak}).`);
  }
}
