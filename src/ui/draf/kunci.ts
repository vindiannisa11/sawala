/**
 * Kunci kiriman draf (Tahap 2 K-6). Aman di klien dan di server: tanpa impor apa pun.
 *
 * `crypto.randomUUID` tidak ada di http LAN (`http://192.168.x.x` bukan secure context), jadi kunci dibuat dari
 * `crypto.getRandomValues`: 16 bait acak = 32 huruf heksadesimal kecil. Server memeriksa bentuk yang sama
 * (`POLA_KUNCI` di src/inti/catat/bersama/kirim.ts; uji/draf.test.ts memastikan keduanya sama).
 */

export const POLA_KUNCI_DRAF = /^[0-9a-f]{32}$/;

/** Kunci baru, dibuat SEKALI per draf (bukan per percobaan kirim). */
export function kunciBaru(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function kunciSah(nilai: unknown): nilai is string {
  return typeof nilai === "string" && POLA_KUNCI_DRAF.test(nilai);
}
