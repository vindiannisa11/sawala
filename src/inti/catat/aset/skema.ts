/**
 * Skema isian perintah aset (Buku › Aset; rancangan Tahap 4 §4.4, D-20; catatan-anggaran-aset §2.5; kritik bocor S-6).
 * Aman untuk klien (K-8): hanya zod dan potongan skema bersama, tanpa lapisan akses.
 *
 * - `nama` wajib, paling banyak 100 huruf (sama dengan pertanyaan aset di Catat belanja).
 * - `umur_tahun` desimal > 0 dan ≤ 100, atau kosong (AS-2 null: "Umur pakai kosong", L-27). Koma desimal diterima.
 * - `catatan` paling banyak 500 huruf (hanya terlihat Pemodal).
 * - Daftar transaksi paling banyak 500 id per kiriman (sama dengan batas per_halaman daftarTransaksiTerlihat), dibuat
 *   unik oleh perintah.
 * Semua skema `.strict()`: Server Action memilih kolomnya sendiri sebelum memanggil perintah.
 */
import { z } from "zod";
import { zDesimal, zId, zIdWajib, zTeks, zTeksWajib } from "../bersama/form";

/** Paling banyak transaksi per kiriman Tautkan / Jadikan aset baru. */
export const BATAS_TAUTKAN = 500;

/** Umur pakai terpanjang yang diterima (tahun). */
export const UMUR_MAKS = 100;

const zIdTransaksi = z.string("Transaksi tidak sah.").trim().min(1, "Transaksi tidak sah.").max(100, "Transaksi tidak sah.");

/** Larik id transaksi (satu teks juga diterima); kosong → []. */
function zDaftarTransaksi(wajib: boolean) {
  const larik = z
    .array(zIdTransaksi, "Daftar transaksi tidak sah.")
    .max(BATAS_TAUTKAN, `Paling banyak ${BATAS_TAUTKAN} transaksi sekaligus.`);
  return z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? [] : Array.isArray(v) ? v : [v]),
    wajib ? larik.min(1, "Pilih transaksi yang ditautkan.") : larik,
  );
}

const kolomAset = {
  nama: zTeksWajib("Nama aset", 100),
  umur_tahun: zDesimal("Umur pakai", { lebihDari: 0, maks: UMUR_MAKS }),
  catatan: zTeks("Catatan", 500),
};

/** Buat aset (Jadikan aset baru): opsional langsung menautkan transaksi dalam kiriman yang sama (bocor S-6). */
export const SkemaBuatAset = z
  .object({
    ...kolomAset,
    transaksi_ids: zDaftarTransaksi(false),
  })
  .strict();

/** Ubah aset: id + kolom yang sama. Kolom yang tidak dikirim tetap seperti semula (diisi perintah dari baris lama). */
export const SkemaUbahAset = z
  .object({
    id: zIdWajib("aset"),
    ...kolomAset,
  })
  .strict();

/** Tautkan (aset_id terisi) atau lepas (aset_id kosong) beberapa transaksi. */
export const SkemaTautkanAset = z
  .object({
    aset_id: zId("aset"),
    transaksi_ids: zDaftarTransaksi(true),
  })
  .strict();

export const SkemaHapusAset = z.object({ id: zIdWajib("aset") }).strict();

export type IsianBuatAset = z.infer<typeof SkemaBuatAset>;
export type IsianUbahAset = z.infer<typeof SkemaUbahAset>;
export type IsianTautkanAset = z.infer<typeof SkemaTautkanAset>;
