"use client";
/**
 * Galat di tata letak akar (rancangan Tahap 6 D-22 N4, H-11). Menggantikan layout akar, jadi punya `<html>`/`<body>`
 * sendiri dan tidak mendapat gaya global; gayanya ditulis langsung. Hanya `digest`, tidak pernah `error.message`.
 */
import { kodeGalat } from "./kode-galat";

export default function GalatGlobal({ error, retry }: { error: unknown; retry?: () => void }) {
  const kode = kodeGalat(error);
  return (
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "32px 16px", color: "#1f2a1f", background: "#f7f6f1" }}>
        <title>Terjadi kesalahan · Sawala</title>
        <main style={{ maxWidth: 560, margin: "0 auto", display: "flex", flexDirection: "column", gap: 12 }}>
          <h1 style={{ fontSize: 22, margin: 0 }}>Terjadi kesalahan</h1>
          <p style={{ fontSize: 15, margin: 0 }}>Sawala tidak bisa ditampilkan. Coba lagi sebentar. Catatan yang belum terkirim tetap tersimpan di HP.</p>
          {kode && <p style={{ fontSize: 14, margin: 0, color: "#5b6b5b" }}>Kode laporan: {kode}</p>}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {retry && (
              <button type="button" onClick={() => retry()} style={{ minHeight: 44, padding: "0 16px", fontSize: 15, fontWeight: 700, borderRadius: 10 }}>
                Coba lagi
              </button>
            )}
            {/* Tautan biasa: router aplikasi mungkin ikut rusak. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", fontSize: 15, fontWeight: 700 }}>
              Ke beranda
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
