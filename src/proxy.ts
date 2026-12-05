/**
 * Proxy Next (rancangan Tahap 6 D-15, D-16, H-5; kritik aman A-1, AB-2). TIDAK melakukan otorisasi: itu tetap di setiap
 * halaman dan Server Action (src/app/_server/sesi.ts).
 *
 * - Nonce per permintaan; CSP bernonce di header PERMINTAAN (Next menempelkan nonce ke skripnya dari sana) dan di header
 *   tanggapan (`-Report-Only` bila `SAWALA_CSP=laporan`). HSTS dan `upgrade-insecure-requests` hanya bila situs https,
 *   dibaca saat berjalan.
 * - Penyangga gagal-tertutup (AB-2): bila pemeriksaan konfigurasi produksi gagal, setiap permintaan dijawab 503,
 *   seandainya galat dari `instrumentation.register()` tidak menghentikan proses.
 * - Matcher mengecualikan aset statis, ikon, service worker, halaman luring, manifest, `/sehat`, dan rute foto
 *   (`/k/<id>/lampiran/...` punya CSP sendiri). Prefetch `next/link` dilewati (dokumen Next CSP).
 */
import { NextResponse, type NextRequest } from "next/server";
import { headerKeamanan, nonceBaru } from "./app/_server/csp";
import { periksaKonfigurasi } from "./app/_server/konfigurasi";

let konfigurasiGagal: boolean | null = null;

function cekKonfigurasi(): boolean {
  if (konfigurasiGagal === null) {
    // SAWALA_URL_BUILD ditulis harfiah: nilai `env` next.config ditanam saat build lewat ganti-teks.
    konfigurasiGagal = periksaKonfigurasi({ ...process.env, SAWALA_URL_BUILD: process.env.SAWALA_URL_BUILD }).galat.length > 0;
  }
  return konfigurasiGagal;
}

export function proxy(request: NextRequest) {
  if (cekKonfigurasi()) {
    return new NextResponse("Konfigurasi server belum benar. Hubungi admin situs.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  const h = headerKeamanan(nonceBaru(), process.env);
  const permintaan = new Headers(request.headers);
  for (const [k, v] of h.permintaan) permintaan.set(k, v);
  const tanggapan = NextResponse.next({ request: { headers: permintaan } });
  for (const [k, v] of h.tanggapan) tanggapan.headers.set(k, v);
  return tanggapan;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|ikon|sw\\.js|luring\\.html|manifest\\.webmanifest|favicon\\.ico|sehat|k/[^/]+/lampiran/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
