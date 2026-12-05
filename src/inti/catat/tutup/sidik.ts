/**
 * Sidik tutup buku (rancangan Tahap 4 D-9): mengikat konfirmasi Pemodal pada angka yang ia lihat.
 *
 * sidik = 16 heksa pertama sha256(`tulisAngkaTutupBuku(angka)` + "|" + transaksi_dicakup terurut + "|" + T). Halaman
 * (pratinjau) dan perintah `tutupBukuMusim` (di dalam `tkx`) menghitungnya dari fungsi yang sama; bila berbeda, angka
 * musim berubah sejak halaman dibuka (PESAN_SIDIK_BASI di `src/inti/tampil/laporan/nama.ts`).
 *
 * Himpunan lahan yang dikunci (rancangan Tahap 6 D-28; kritik benar BB-6): bila musim punya catatan keikutsertaan,
 * himpunan terurut `unitDicakupTutup` ikut di-sidik ("|u:" + id terurut), sehingga perubahan keikutsertaan antara
 * pratinjau dan perintah ditolak PESAN_SIDIK_BASI dan Pemodal tidak mengonfirmasi satu hitungan kunci lalu menyimpan
 * himpunan lain. Tanpa himpunan (null) isi sidik sama persis dengan Tahap 4.
 *
 * Hanya server (`node:crypto`); komponen klien tidak mengimpor berkas ini.
 */
import { createHash } from "node:crypto";
import type { AngkaTutupBuku, Id, Tanggal } from "@/inti/hitung/jenis";
import { tulisAngkaTutupBuku } from "@/inti/hitung/simpanan";

/** Bentuk sidik yang diterima isian perintah. */
export const POLA_SIDIK = /^[0-9a-f]{16}$/;

export function sidikTutup(angka: AngkaTutupBuku, dicakup: readonly Id[], T: Tanggal, unit: readonly Id[] | null = null): string {
  // Salinan diurutkan: urutan dicakup dari mesin mengikuti urutan transaksi, sidik tidak boleh bergantung padanya.
  const urut = [...dicakup].sort();
  const lahan = unit ? `|u:${[...unit].sort().join(",")}` : "";
  const isi = `${tulisAngkaTutupBuku(angka)}|${urut.join(",")}|${T}${lahan}`;
  return createHash("sha256").update(isi, "utf8").digest("hex").slice(0, 16);
}
