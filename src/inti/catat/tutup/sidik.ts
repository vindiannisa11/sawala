/**
 * Sidik tutup buku (rancangan Tahap 4 D-9): mengikat konfirmasi Pemodal pada angka yang ia lihat.
 *
 * sidik = 16 heksa pertama sha256(`tulisAngkaTutupBuku(angka)` + "|" + transaksi_dicakup terurut + "|" + T). Halaman
 * (pratinjau) dan perintah `tutupBukuMusim` (di dalam `tkx`) menghitungnya dari fungsi yang sama; bila berbeda, angka
 * musim berubah sejak halaman dibuka (PESAN_SIDIK_BASI di `src/inti/tampil/laporan/nama.ts`).
 *
 * Hanya server (`node:crypto`); komponen klien tidak mengimpor berkas ini.
 */
import { createHash } from "node:crypto";
import type { AngkaTutupBuku, Id, Tanggal } from "@/inti/hitung/jenis";
import { tulisAngkaTutupBuku } from "@/inti/hitung/simpanan";

/** Bentuk sidik yang diterima isian perintah. */
export const POLA_SIDIK = /^[0-9a-f]{16}$/;

export function sidikTutup(angka: AngkaTutupBuku, dicakup: readonly Id[], T: Tanggal): string {
  // Salinan diurutkan: urutan dicakup dari mesin mengikuti urutan transaksi, sidik tidak boleh bergantung padanya.
  const urut = [...dicakup].sort();
  const isi = `${tulisAngkaTutupBuku(angka)}|${urut.join(",")}|${T}`;
  return createHash("sha256").update(isi, "utf8").digest("hex").slice(0, 16);
}
