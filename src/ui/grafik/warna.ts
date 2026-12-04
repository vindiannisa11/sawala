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
