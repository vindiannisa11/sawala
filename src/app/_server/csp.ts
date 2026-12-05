/**
 * Content-Security-Policy bernonce dan HSTS (rancangan Tahap 6 D-15, D-16; catatan-aman W3; kritik aman A-1, AB-7).
 * Murni: dipakai `src/proxy.ts` dan diuji tanpa server.
 *
 * - Nonce ditaruh di header PERMINTAAN `Content-Security-Policy` (selalu nama itu, juga di mode `laporan`): Next membaca
 *   nonce dari header permintaan itu lalu menempelkannya ke skrip framework (dokumen Next "How nonces work").
 * - `style-src 'self' 'unsafe-inline'` TANPA nonce: nonce di style-src membuat peramban mengabaikan 'unsafe-inline',
 *   sehingga prop `style` React rusak.
 * - `upgrade-insecure-requests` dan HSTS hanya bila situs https (SAWALA_URL https dan bukan mode kuki tidak aman). Di LAN
 *   http arahan itu membuat peramban meminta aset lewat https dan aplikasi tidak termuat. Dibaca saat berjalan, bukan di
 *   next.config `headers()` yang dibekukan saat build.
 * - HSTS tanpa `includeSubDomains` kecuali `SAWALA_HSTS_SUBDOMAIN=1` (AB-7: subdomain http lain milik pemilik tidak rusak).
 * - Dev (`NODE_ENV !== "production"`) menambah 'unsafe-eval' (React dev) dan `ws:` untuk HMR.
 */

type Env = Record<string, string | undefined>;

export type ModusCsp = "tegak" | "laporan";

export const HEADER_CSP = "Content-Security-Policy";
export const HEADER_CSP_LAPORAN = "Content-Security-Policy-Report-Only";

/** `SAWALA_CSP=laporan` → Report-Only; selain itu ditegakkan (bawaan `tegak`). */
export function modusCsp(env: Env): ModusCsp {
  return env.SAWALA_CSP === "laporan" ? "laporan" : "tegak";
}

/** Situs dilayani lewat https: SAWALA_URL https dan kuki tidak dibuat tidak aman. */
export function situsHttps(env: Env): boolean {
  return (env.SAWALA_URL ?? "").startsWith("https://") && env.SAWALA_KUKI_TIDAK_AMAN !== "1";
}

/** Nonce acak per permintaan (base64 dari 16 bita acak). */
export function nonceBaru(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b));
}

export function susunCsp(nonce: string, opsi: { https: boolean; dev: boolean }): string {
  const arahan = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${opsi.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${opsi.dev ? " ws: wss:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (opsi.https) arahan.push("upgrade-insecure-requests");
  return arahan.join("; ");
}

export type HeaderKeamanan = {
  /** Ditambahkan ke header permintaan (Next membaca nonce dari sini). */
  permintaan: [string, string][];
  /** Ditambahkan ke header tanggapan. */
  tanggapan: [string, string][];
};

export function headerKeamanan(nonce: string, env: Env): HeaderKeamanan {
  const https = situsHttps(env);
  const csp = susunCsp(nonce, { https, dev: env.NODE_ENV !== "production" });
  const tanggapan: [string, string][] = [[modusCsp(env) === "laporan" ? HEADER_CSP_LAPORAN : HEADER_CSP, csp]];
  if (https) {
    tanggapan.push(["Strict-Transport-Security", `max-age=31536000${env.SAWALA_HSTS_SUBDOMAIN === "1" ? "; includeSubDomains" : ""}`]);
  }
  return {
    permintaan: [
      [HEADER_CSP, csp],
      ["x-nonce", nonce],
    ],
    tanggapan,
  };
}
