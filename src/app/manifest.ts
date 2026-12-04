import type { MetadataRoute } from "next";

/**
 * Manifest PWA (Tahap 2 §6.3), disajikan di /manifest.webmanifest; tag <link rel="manifest"> ditambahkan otomatis.
 * Warna: latar = --color-latar (globals.css), tema = viewport.themeColor (layout.tsx).
 * Catatan: aplikasi hanya bisa dipasang di localhost atau HTTPS (Tahap 6), bukan lewat http LAN.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Sawala",
    short_name: "Sawala",
    description: "Pembukuan usaha tani bagi hasil antara Pemodal dan Pengelola.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F1F2EC",
    theme_color: "#2E6B37",
    icons: [
      { src: "/ikon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/ikon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/ikon/512-maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
