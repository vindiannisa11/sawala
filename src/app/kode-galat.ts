/**
 * Kode laporan galat untuk `error.tsx` dan `global-error.tsx` (rancangan Tahap 6 N4, H-11): hanya `digest`, tidak pernah
 * `message`. Murni, aman untuk klien.
 */
export function kodeGalat(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "digest" in error) {
    const d = (error as { digest?: unknown }).digest;
    if (typeof d === "string" && /^[\w-]{1,64}$/.test(d)) return d;
  }
  return null;
}
