/**
 * Skema isian Buka musim dan Tandai gagal panen (rancangan Tahap 4 §4.1, D-13, D-16). Aman untuk klien (K-8): hanya zod.
 * Kolom lain di isian dibuang (pola Tahap 2: FormData juga membawa kolom kiriman).
 */
import { z } from "zod";
import { zBool, zIdWajib, zTanggalWajib } from "../bersama/form";

/**
 * Centang opsional: tidak dikirim atau kosong → undefined (perintah memakai bawaannya sendiri); "ya"/"on"/"1"/"true"
 * → true; teks lain ("tidak") → false.
 */
export const zPilihanOpsional = z.preprocess((v) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const t = v.trim().toLowerCase();
    return t === "" ? undefined : ["on", "1", "true", "ya"].includes(t);
  }
  return v;
}, z.boolean("Pilihan musim berjalan tidak sah.").optional());

export const SkemaBukaMusim = z.object({
  siklus_id: zIdWajib("musim"),
  tanggal_buka: zTanggalWajib("Tanggal buka"),
  /** Kosong: ya bila musim berjalan kosong atau menunjuk musim yang sudah ditutup (D-16). Musim persiapan: diabaikan. */
  jadikan_berjalan: zPilihanOpsional,
});
export type IsianBukaMusim = z.infer<typeof SkemaBukaMusim>;

export const SkemaGagalPanen = z.object({
  siklus_id: zIdWajib("musim"),
  gagal_panen: zBool(),
});
export type IsianGagalPanen = z.infer<typeof SkemaGagalPanen>;
