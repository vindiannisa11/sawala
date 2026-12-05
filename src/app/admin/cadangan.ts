/**
 * Kartu "Cadangan terakhir" di /admin (rancangan Tahap 6 D-3, §5.2 butir 4; kritik ux S-2). Murni, diuji
 * `uji/tampil/admin-layar.test.ts`.
 *
 * - URL basis data bukan `file:` (jalur B, libSQL terkelola): cadangan dikelola penyedia, tanpa chip merah. URL-nya
 *   tidak pernah ditampilkan.
 * - `terakhir.json` tidak ada atau folder cadangan tidak disetel: "Belum ada cadangan".
 * - Status tidak terbaca (galat baca): teks netral, bukan merah (bukan bukti cadangan basi).
 * - Lebih dari 36 jam sejak cadangan terakhir: chip merah.
 */
import type { StatusCadangan } from "@/inti/akses";
import { saatCetakWib } from "@/inti/waktu";

/** Batas umur cadangan sebelum diberi tanda merah (cadangan harian 21.00 WIB + kelonggaran). */
export const BATAS_BASI_JAM = 36;

export type KartuCadangan =
  | { jenis: "penyedia" }
  | { jenis: "belum" }
  | { jenis: "tidak_terbaca" }
  | { jenis: "ada"; dibuat_wib: string; basi: boolean; gagal: boolean };

export function kartuCadangan(urlDb: string, status: StatusCadangan | "galat", kiniMs: number): KartuCadangan {
  if (!urlDb.startsWith("file:")) return { jenis: "penyedia" };
  if (status === "galat") return { jenis: "tidak_terbaca" };
  if (!status) return { jenis: "belum" };
  return {
    jenis: "ada",
    dibuat_wib: saatCetakWib(new Date(status.waktu_ms)),
    basi: kiniMs - status.waktu_ms > BATAS_BASI_JAM * 60 * 60 * 1000,
    gagal: !status.ok,
  };
}
