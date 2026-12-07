import type { StatusStok } from "@/inti/hitung";
import type { Nada } from "@/inti/tampil/dashboard/jenis";

/**
 * Nada keping status stok (ST-4; §4.4): dirender lewat `ChipStatus`, tidak pernah keping tulisan tangan.
 * `isi_kemasan_kosong` ikut `perhatian` (kuning): oker pucat hanya untuk pesan dan spanduk (§2.4).
 */
export const NADA_STATUS_STOK: Record<StatusStok, Nada> = {
  aman: "ok",
  menipis: "perhatian",
  minus: "kritis",
  isi_kemasan_kosong: "perhatian",
  belum_dibeli: "netral",
};
