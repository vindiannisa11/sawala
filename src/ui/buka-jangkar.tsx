"use client";
/**
 * Pembuka kartu lipat ber-jangkar (`GrafikKartu lipat`, §4.9, §7.1). Kartu lipat adalah `<details>` ber-`id` yang
 * tertutup bawaan; tautan `#id` (ubin *Dana perlu disiapkan*, sorotan SR-9) harus mendaratkan pengguna di grafik yang
 * terbuka, bukan di judul kartu tertutup.
 *
 * `Link` Next memperbarui URL lewat `pushState` lalu menggulir sendiri, jadi `hashchange` tidak terpicu dan peramban
 * tidak menjalankan pembukaan `<details>` bawaan navigasi fragmen. Karena itu pembuka mendengar `click` fase tangkap di
 * `document` (jalan utama), ditambah `hashchange` dan pemeriksaan saat dipasang untuk muat langsung dan maju/mundur.
 */
import { useEffect } from "react";

/** `hash` ("#kebutuhan", boleh ter-encode) menunjuk `id`? */
export function cocokJangkar(hash: string, id: string): boolean {
  if (!hash.startsWith("#")) return false;
  try {
    return decodeURIComponent(hash.slice(1)) === id;
  } catch {
    return hash.slice(1) === id;
  }
}

type Lingkungan = {
  location: { href: string; hash: string; pathname: string };
  window: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  document: Pick<EventTarget, "addEventListener" | "removeEventListener">;
};

/**
 * Pasang pendengar yang menyetel `open` pada `lipat` bila navigasi menuju `#id` di halaman yang sama. Murni terhadap
 * lingkungan (diuji tanpa DOM di `uji/grafik/buka-jangkar.test.ts`). Di luar `ui/grafik` karena berkas klien di sana dibatasi pada `pelacak.tsx`. Mengembalikan pembersih.
 */
export function pasangBukaJangkar(lipat: { open: boolean }, id: string, l: Lingkungan): () => void {
  const buka = () => {
    lipat.open = true;
  };
  const cekHash = () => {
    if (cocokJangkar(l.location.hash, id)) buka();
  };
  const klik = (e: Event) => {
    const t = e.target as { closest?: (s: string) => unknown } | null;
    const a = t?.closest?.("a[href]") as { getAttribute(n: string): string | null } | null | undefined;
    const href = a?.getAttribute("href");
    if (!href) return;
    let url: URL;
    try {
      url = new URL(href, l.location.href);
    } catch {
      return;
    }
    if (url.pathname === l.location.pathname && cocokJangkar(url.hash, id)) buka();
  };
  cekHash();
  l.window.addEventListener("hashchange", cekHash);
  l.document.addEventListener("click", klik, true);
  return () => {
    l.window.removeEventListener("hashchange", cekHash);
    l.document.removeEventListener("click", klik, true);
  };
}

/** Dirender di dalam `<details id>`; tidak menghasilkan markup. */
export function BukaSaatJangkar({ id }: { id: string }) {
  useEffect(() => {
    const el = document.getElementById(id);
    if (!(el instanceof HTMLDetailsElement)) return;
    return pasangBukaJangkar(el, id, { location: window.location, window, document });
  }, [id]);
  return null;
}
