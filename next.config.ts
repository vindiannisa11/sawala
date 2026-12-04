import type { NextConfig } from "next";

// cacheComponents sengaja tidak dinyalakan: setiap halaman Sawala bergantung pada sesi pengguna,
// dan klien libSQL berkas lokal menjalankan kueri secara sinkron sehingga bisa ikut terpra-render.
const nextConfig: NextConfig = {
  // Saat `npm run dev -- -H 0.0.0.0`, HP di Wi-Fi yang sama membuka lewat IP laptop (jaringan lokal).
  // Tanpa ini server dev menolak aset dev dari asal itu dan halaman tidak hidup. Hanya berlaku di mode dev.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  experimental: {
    // Foto dikirim di Server Action yang sama dengan catatannya (Tahap 2 K-5): paling banyak 3 foto × 2 MB
    // (diperiksa lagi di server, src/inti/akses/berkas.ts) ditambah isian dan overhead multipart.
    serverActions: { bodySizeLimit: "7mb" },
    // Deteksi luring + kirim ulang otomatis aksi yang gagal karena jaringan; dipakai spanduk luring dan FormDraf.
    // Kiriman ulang aman karena setiap aksi tulis membawa kunci_kirim (buku kiriman_klien, Tahap 2 K-1).
    useOffline: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        // Service worker selalu diambil segar agar versi baru langsung terpasang (Tahap 2 §6.3).
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
