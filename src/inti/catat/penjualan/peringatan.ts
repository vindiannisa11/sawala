/**
 * Peringatan Catat penjualan (RANCANGAN §8.2, tidak pernah menghalangi simpan). Fungsi murni.
 * - W-BELUM-LENGKAP: berat atau harga kosong. Penjualan itu dihitung 0 di LB-1 dan menghalangi tutup buku (BH-9).
 * - W-GANDA-JUAL: sudah ada penjualan lain dengan tanggal, lahan, dan berat yang sama.
 */
import type { Peringatan } from "../bersama/hasil";

export function peringatanBelumLengkap(n: { berat_kg: number | null; harga_per_kg: number | null }): Peringatan[] {
  if (n.berat_kg != null && n.harga_per_kg != null) return [];
  return [
    {
      kode: "W-BELUM-LENGKAP",
      pesan: "Penjualan belum lengkap (berat atau harga kosong); dihitung 0 dan musim tidak bisa ditutup sampai dilengkapi.",
    },
  ];
}

export function peringatanGandaJual(adaSerupa: boolean): Peringatan[] {
  return adaSerupa ? [{ kode: "W-GANDA-JUAL", pesan: "Mungkin entri ganda: sudah ada penjualan dengan tanggal, lahan, dan berat yang sama." }] : [];
}
