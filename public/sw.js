/*
 * Service worker Sawala (Tahap 2 §6.3), ditulis tangan. Naikkan VERSI setiap kali berkas ini berubah.
 *
 * - Precache: halaman luring statis dan ikon.
 * - Navigasi: jaringan dulu; bila gagal → /luring.html.
 * - /_next/static/ (bernama hash, tidak pernah berubah isi): cache dulu.
 * - Selain itu TIDAK pernah di-cache: halaman /k/*, foto lampiran, data RSC, manifest, dan semua POST
 *   (Server Action). Data kebun basi, privasi di HP bersama, dan id Server Action berganti tiap rilis.
 * Draf luring disimpan formulir di IndexedDB, bukan oleh SW.
 */
const VERSI = "sawala-v2";
const CACHE_AWAL = `${VERSI}-awal`;
const CACHE_STATIS = `${VERSI}-statis`;
const AWAL = ["/luring.html", "/ikon/192", "/ikon/512"];
const MAKS_STATIS = 300;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_AWAL).then((c) => c.addAll(AWAL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE_AWAL && k !== CACHE_STATIS) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

async function rapikanStatis(c) {
  const kunci = await c.keys();
  for (let i = 0; i < kunci.length - MAKS_STATIS; i++) await c.delete(kunci[i]);
}

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;

  if (r.mode === "navigate") {
    e.respondWith(
      fetch(r).catch(async () => (await caches.match("/luring.html", { cacheName: CACHE_AWAL })) || Response.error()),
    );
    return;
  }

  if (u.pathname.startsWith("/_next/static/")) {
    e.respondWith(
      (async () => {
        const ada = await caches.match(r, { cacheName: CACHE_STATIS });
        if (ada) return ada;
        const res = await fetch(r);
        if (res.ok) {
          const salinan = res.clone();
          e.waitUntil(
            caches.open(CACHE_STATIS).then(async (c) => {
              await c.put(r, salinan);
              await rapikanStatis(c);
            }),
          );
        }
        return res;
      })(),
    );
  }
  // Selain itu: lewat apa adanya, tanpa cache.
});
