/**
 * Skema lembar "Ambil sisa jatah" (RANCANGAN §7.2, keputusan 27; rancangan Tahap 2 K-14; alur S6). Aman untuk
 * klien (K-8). Jumlah bawaan = DO-11 dan boleh diubah sebelum simpan; kosong berarti pakai DO-11 saat ini.
 */
import { z } from "zod";
import { zRupiah, zTanggal } from "../bersama/form";

export const SkemaJatah = z.object({
  jumlah: zRupiah("Jumlah jatah", { lebihDari: 0 }),
  /** Kosong berarti hari ini. */
  tanggal: zTanggal("Tanggal"),
});

export type IsianJatah = z.infer<typeof SkemaJatah>;
