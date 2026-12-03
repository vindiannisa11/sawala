import type { NextConfig } from "next";

// cacheComponents sengaja tidak dinyalakan: setiap halaman Sawala bergantung pada sesi pengguna,
// dan klien libSQL berkas lokal menjalankan kueri secara sinkron sehingga bisa ikut terpra-render.
const nextConfig: NextConfig = {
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
