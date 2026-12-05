/**
 * Pemeriksaan konfigurasi saat server mulai (rancangan Tahap 6 D-19, H-8). `register()` dipanggil sekali per server dan
 * harus selesai sebelum server menerima permintaan. Hanya runtime Node dan bukan saat `next build`. Galat → lempar
 * (pesan Indonesia, hanya nama env, tanpa nilai); peringatan → console.warn. Penyangga 503 ada di `src/proxy.ts`.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { periksaKonfigurasi } = await import("./app/_server/konfigurasi");
  // SAWALA_URL_BUILD ditulis harfiah: nilai `env` next.config ditanam saat build lewat ganti-teks (D-18).
  const hasil = periksaKonfigurasi({ ...process.env, SAWALA_URL_BUILD: process.env.SAWALA_URL_BUILD });
  for (const p of hasil.peringatan) console.warn(`[Sawala] Peringatan konfigurasi: ${p}`);
  if (hasil.galat.length) {
    throw new Error(["[Sawala] Konfigurasi produksi belum benar. Server tidak dijalankan:", ...hasil.galat.map((g) => `- ${g}`)].join("\n"));
  }
}
