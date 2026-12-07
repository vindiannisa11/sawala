"use client";
/**
 * Baris pemilih yang bergulir mendatar di 375 px (pemilih musim Laporan, tab Buku): butir aktif (`aria-current`)
 * digulir ke dalam layar saat dimuat (walkthrough S-2). Hanya `scrollLeft` wadah itu sendiri yang diubah: halaman tidak
 * bergulir tegak dan fokus tidak berpindah (bukan `scrollIntoView`). Tanpa JS baris tetap berfungsi seperti biasa.
 */
import { useEffect, useRef, type ReactNode } from "react";

/** Geser `wadah` mendatar agar butir `[aria-current]` di dalamnya terlihat penuh (rata kiri bila terpotong). */
/** Jarak butir aktif dari tepi kiri wadah sesudah digulir: sama dengan padding 1rem baris `.gulir-keping`. */
const TEPI = 16;

export function gulirKeAktif(wadah: HTMLElement | null): void {
  const aktif = wadah?.querySelector<HTMLElement>("[aria-current]");
  if (!wadah || !aktif) return;
  const w = wadah.getBoundingClientRect();
  const a = aktif.getBoundingClientRect();
  if (a.left >= w.left && a.right <= w.right) return;
  // Rata kiri di belakang padding wadah (bukan ke tengah): butir aktif utuh dan butir berikutnya mengintip di kanan.
  wadah.scrollLeft += a.left - w.left - TEPI;
}

/**
 * `<nav>` bergulir mendatar yang menggulir butir aktifnya ke dalam layar. `kunci`: berubah bila butir aktif berganti
 * (navigasi klien memakai ulang komponen ini).
 */
export function NavGulir({ label, className, kunci, children }: { label: string; className?: string; kunci?: string | null; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    gulirKeAktif(ref.current);
  }, [kunci]);
  return (
    <nav ref={ref} aria-label={label} className={className}>
      {children}
    </nav>
  );
}
