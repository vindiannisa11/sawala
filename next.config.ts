import type { NextConfig } from "next";

/**
 * Host tepercaya untuk Server Action di balik proxy (rancangan Tahap 6 D-18): hanya host `SAWALA_URL` saat build, tidak
 * pernah wildcard. next.config dibaca saat `next build` dan dibekukan ke keluaran, jadi `SAWALA_URL` wajib ada saat build;
 * pemeriksaan saat start menolak bila `SAWALA_URL_BUILD` berbeda dari `SAWALA_URL` saat berjalan. URL rusak → tidak
 * menambah host apa pun (pemeriksaan start yang melapor).
 */
function hostTepercaya(url: string | undefined): string[] {
  if (!url) return [];
  try {
    const host = new URL(url).host;
    return host ? [host] : [];
  } catch {
    return [];
  }
}

// cacheComponents sengaja tidak dinyalakan: setiap halaman Sawala bergantung pada sesi pengguna,
// dan klien libSQL berkas lokal menjalankan kueri secara sinkron sehingga bisa ikut terpra-render.
const nextConfig: NextConfig = {
  // Tanpa header x-powered-by (rancangan Tahap 6 D-17).
  poweredByHeader: false,
  // Nilai SAWALA_URL saat build, dibandingkan saat start (D-18). Bukan rahasia: hanya alamat situs.
  env: { SAWALA_URL_BUILD: process.env.SAWALA_URL ?? "" },
  // Standalone hanya bila diminta (D-1, catatan-ops §4): checkout penuh tetap jalur utama (drizzle/, scripts/, tsx).
  ...(process.env.SAWALA_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // Folder migrasi ikut dilacak agar `server.js` standalone menemukannya (atau setel SAWALA_MIGRASI_DIR).
  outputFileTracingIncludes: { "/**": ["./drizzle/**"] },
  // Data hidup, cadangan, foto, uji, dan setelan lokal tidak pernah ikut keluaran standalone, walau ada akses berkas
  // dinamis yang membuat pelacak menelusuri seluruh proyek (slice D Tahap 6; lihat juga turbopackIgnore di db.ts).
  outputFileTracingExcludes: { "/**": ["./data/**", "./.claude/**", "./uji/**", "./**/*.db", "./**/*.db-wal", "./**/*.db-shm"] },
  // Saat `npm run dev -- -H 0.0.0.0`, HP di Wi-Fi yang sama membuka lewat IP laptop (jaringan lokal).
  // Tanpa ini server dev menolak aset dev dari asal itu dan halaman tidak hidup. Hanya berlaku di mode dev.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  experimental: {
    // Foto dikirim di Server Action yang sama dengan catatannya (Tahap 2 K-5): paling banyak 3 foto × 2 MB
    // (diperiksa lagi di server, src/inti/akses/berkas.ts) ditambah isian dan overhead multipart.
    serverActions: { bodySizeLimit: "7mb", allowedOrigins: hostTepercaya(process.env.SAWALA_URL) },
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
          // Header statis yang aman untuk http LAN maupun https (D-17). HSTS TIDAK di sini (D-16, proxy.ts).
          // Foto memakai <input capture>, bukan getUserMedia, jadi camera=() aman.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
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
