"use client";
/**
 * Mendaftarkan service worker `/sw.js` (Tahap 2 §6.3). Hanya di produksi, atau di dev bila NEXT_PUBLIC_SAWALA_SW=1
 * (di dev SW mengganggu pemuatan ulang). Di http LAN (`http://192.168.x.x`) `navigator.serviceWorker` tidak ada,
 * jadi komponen ini diam saja. Di dev tanpa sakelar, SW yang pernah terpasang dari uji produksi di localhost dilepas.
 */
import { useEffect } from "react";

const AKTIF = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_SAWALA_SW === "1";

export function DaftarSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (AKTIF) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
      return;
    }
    navigator.serviceWorker
      .getRegistrations()
      .then((daftar) => daftar.forEach((r) => r.active?.scriptURL.endsWith("/sw.js") && r.unregister()))
      .catch(() => {});
  }, []);
  return null;
}
