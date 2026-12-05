/**
 * Sidik pratinjau Susun pos dari timeline (rancangan Tahap 5 §4.2): 16 heksa pertama sha256 atas `isiSidikSusun`.
 * Halaman (`susun-muat.ts`) dan perintah (`susunAnggaranDariTimeline`, di dalam `tkx`) memanggil fungsi yang sama atas
 * pratinjau yang dihitung dari data yang sama; bila berbeda, timeline atau anggaran berubah sejak pratinjau dibuka.
 *
 * Hanya server (`node:crypto`).
 */
import "server-only";
import { createHash } from "node:crypto";
import { isiSidikSusun, type PratinjauSusun } from "./susun-pratinjau";

export function sidikSusun(p: PratinjauSusun): string {
  return createHash("sha256").update(isiSidikSusun(p), "utf8").digest("hex").slice(0, 16);
}
