/**
 * Peran warna tanda grafik → kelas Tailwind (rancangan Tahap 3 §5; catatan-grafik §1.1). Kelas ditulis utuh agar
 * terbaca pemindai Tailwind. Warna status (oker, merah, info) tidak pernah menjadi warna seri; satu-satunya
 * pengecualian adalah isian meter anggaran `melebihi` (aturan meter skill dataviz), yang ditangani di komposisinya.
 */
export type WarnaTanda = "seri-1" | "seri-2" | "redam" | "tinta";

export const LATAR_TANDA: Record<WarnaTanda, string> = {
  "seri-1": "bg-seri-1",
  "seri-2": "bg-seri-2",
  redam: "bg-grafik-redam",
  tinta: "bg-tinta",
};

/**
 * Ramp ordinal fase (rancangan Tahap 5 §7.1; token `--color-fase-1..7` di globals.css). Indeks 0 = langkah 1
 * (paling terang). Kelas ditulis utuh agar terbaca pemindai Tailwind 4 (`bg-fase-${n}` tidak akan terbaca).
 */
export const LATAR_FASE = ["bg-fase-1", "bg-fase-2", "bg-fase-3", "bg-fase-4", "bg-fase-5", "bg-fase-6", "bg-fase-7"] as const;

/** Nilai hex ramp fase, sama dengan token CSS (dipakai uji dan validator; komponen memakai `LATAR_FASE`). */
export const HEX_FASE = ["#93c389", "#73af69", "#53944b", "#3a7a36", "#276226", "#174a19", "#0b3310"] as const;

/** Kelas latar ruas fase untuk langkah 1..7; di luar rentang dipotong ke 1..7, bukan angka → langkah 1. */
export function latarFase(langkah: number): (typeof LATAR_FASE)[number] {
  const n = Number.isFinite(langkah) ? Math.min(LATAR_FASE.length, Math.max(1, Math.round(langkah))) : 1;
  return LATAR_FASE[n - 1];
}
