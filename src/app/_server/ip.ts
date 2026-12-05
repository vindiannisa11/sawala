/**
 * Alamat IP dan agen pengguna klien (rancangan Tahap 6 D-14; kritik aman A-7, AB-5).
 *
 * - `x-forwarded-for` hanya dipercaya bila `SAWALA_PROXY_TEPERCAYA=1`. Tanpa proxy tepercaya, Next tidak punya alamat
 *   klien yang bisa dipercaya, jadi hasilnya `null` (ember pembatas memakai `tanpa-ip`).
 * - `SAWALA_PROXY_HOP` (bawaan 1) = jumlah proxy tepercaya dari kanan. Hop ke-N dari kanan adalah alamat yang ditambahkan
 *   proxy tepercaya terluar. Hop yang bukan alamat IP sah → `null`.
 * - `src/inti` hanya menerima `ip: string | null` sebagai argumen; berkas ini tidak pernah diimpor dari `src/inti`.
 */
import { isIP } from "node:net";

type Env = Record<string, string | undefined>;
type BacaHeader = { get(nama: string): string | null };

/** Panjang agen pengguna yang disimpan (D-21). */
export const PANJANG_UA = 120;

/** Murni: IP klien dari header permintaan, menurut env. */
export function ipDariHeader(h: BacaHeader, env: Env): string | null {
  if (env.SAWALA_PROXY_TEPERCAYA !== "1") return null;
  const xff = h.get("x-forwarded-for");
  if (!xff) return null;
  const hop = Number(env.SAWALA_PROXY_HOP ?? "1");
  const n = Number.isInteger(hop) && hop >= 1 && hop <= 10 ? hop : 1;
  const daftar = xff
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const calon = daftar[daftar.length - n];
  if (!calon) return null;
  // Bentuk "[::1]:port" atau "1.2.3.4:port" dari beberapa proxy.
  let ip = calon;
  const kurung = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  if (kurung) ip = kurung[1];
  else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":"));
  return isIP(ip) ? ip.toLowerCase() : null;
}

/** Murni: agen pengguna dipotong (tanpa baris baru), atau null. */
export function uaDariHeader(h: BacaHeader): string | null {
  const ua = h.get("user-agent");
  if (!ua) return null;
  const bersih = ua.replace(/[\r\n\t]+/g, " ").trim();
  return bersih ? bersih.slice(0, PANJANG_UA) : null;
}

/** IP dan agen pengguna permintaan yang sedang berjalan (Server Action atau halaman). */
export async function klienKini(): Promise<{ ip: string | null; ua: string | null }> {
  const { headers } = await import("next/headers");
  const h = await headers();
  return { ip: ipDariHeader(h, process.env), ua: uaDariHeader(h) };
}
