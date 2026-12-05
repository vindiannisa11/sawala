/**
 * Skema isian Tutup buku musim dan Batalkan tutup buku (rancangan Tahap 4 §4.1, D-9, D-14; kritik ux W-2). Aman untuk
 * klien (K-8): hanya zod. Pola sidik ditulis ulang di sini (bukan diimpor dari `sidik.ts`, yang memakai `node:crypto`).
 */
import { z } from "zod";
import { zId, zIdWajib, zTanggalWajib } from "../bersama/form";

const PESAN_SIDIK = "Pratinjau tutup buku tidak sah. Muat ulang halaman lalu tutup lagi.";

export const SkemaTutupBuku = z.object({
  siklus_id: zIdWajib("musim"),
  tanggal_tutup: zTanggalWajib("Tanggal tutup"),
  /** Sidik pratinjau yang dilihat Pemodal (D-9). */
  sidik: z.string(PESAN_SIDIK).regex(/^[0-9a-f]{16}$/, PESAN_SIDIK),
  /** Musim produksi terbuka yang dijadikan musim berjalan dalam kiriman yang sama (ux W-2); kosong = tidak diubah. */
  berjalan_baru: zId("musim berjalan"),
});
export type IsianTutupBuku = z.infer<typeof SkemaTutupBuku>;

export const SkemaBatalTutupBuku = z.object({
  tutup_buku_id: zIdWajib("tutup buku"),
});
export type IsianBatalTutupBuku = z.infer<typeof SkemaBatalTutupBuku>;
