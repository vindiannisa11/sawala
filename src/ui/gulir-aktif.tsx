"use client";
/**
 * Baris dan daftar navigasi yang bergulir sendiri:
 * - Mendatar (375 px: pemilih musim Laporan, tab Buku dan Lahan, keping saringan): butir aktif (`aria-current`) digulir
 *   ke dalam layar saat dimuat (`gulirKeAktif`, hanya `scrollLeft`). Pudar tepi `NavGulir pudar` memakai `useSisaTepi` +
 *   `KELAS_PUDAR_TEPI` (satu sumber bersama `WadahGulirTabel`). `StripTab` merender strip tab sekunder (Buku, Lahan).
 * - Tegak (sidebar utama laptop 248 px): butir aktif (`aria-current`) digulir ke dalam wadah (`gulirTegakKeAktif`, hanya
 *   `scrollTop`), dan tepi bawah memudar (`useSisaBawah` + `KELAS_PUDAR_BAWAH`) selama masih ada butir di bawah.
 *
 * Halaman tidak ikut bergulir dan fokus tidak berpindah (bukan `scrollIntoView`). Tanpa JS tetap berfungsi biasa.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

/** Jarak butir aktif dari tepi kiri wadah sesudah digulir: sama dengan padding 1rem baris `.gulir-keping`. */
const TEPI = 16;

/** Geser `wadah` mendatar agar butir `[aria-current]` di dalamnya terlihat penuh (rata kiri bila terpotong). */
export function gulirKeAktif(wadah: HTMLElement | null): void {
  const aktif = wadah?.querySelector<HTMLElement>("[aria-current]");
  if (!wadah || !aktif) return;
  const w = wadah.getBoundingClientRect();
  const a = aktif.getBoundingClientRect();
  if (a.left >= w.left && a.right <= w.right) return;
  // Rata kiri di belakang padding wadah (bukan ke tengah): butir aktif utuh dan butir berikutnya mengintip di kanan.
  wadah.scrollLeft += a.left - w.left - TEPI;
}

/** Kelas pudar tepi: hanya menyala lewat atribut data yang dipasang klien; tidak dicetak. */
export const KELAS_PUDAR_TEPI =
  "data-[sisa-kanan]:[mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)] data-[sisa-kiri]:[mask-image:linear-gradient(to_left,#000_calc(100%-3rem),transparent)] data-[sisa-kiri]:data-[sisa-kanan]:[mask-image:linear-gradient(to_right,transparent,#000_3rem,#000_calc(100%-3rem),transparent)] print:[mask-image:none]";

export type SisaTepi = { kiri: boolean; kanan: boolean };

/**
 * Pengukur pudar tepi bersama (satu sumber untuk `NavGulir pudar`, `NavKebun` atas, dan `WadahGulirTabel`): apakah
 * wadah `ref` masih menyimpan isi di luar tepi kiri/kanannya. Diukur ulang saat digulir, saat jendela berubah ukuran,
 * dan saat ukuran wadah berubah (`ResizeObserver`). `aktif = false`: tidak mengukur. `kunci`: ukur ulang bila isi
 * berganti. Sebelum diukur (SSR) keduanya `false`, jadi tidak ada tanda tepi.
 */
export function useSisaTepi(ref: RefObject<HTMLElement | null>, aktif = true, kunci?: unknown): SisaTepi {
  const [sisa, setSisa] = useState<SisaTepi>({ kiri: false, kanan: false });
  useEffect(() => {
    const el = ref.current;
    if (!el || !aktif) return;
    const cek = () => {
      const kiri = el.scrollLeft > 1;
      const kanan = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setSisa((s) => (s.kiri === kiri && s.kanan === kanan ? s : { kiri, kanan }));
    };
    cek();
    el.addEventListener("scroll", cek, { passive: true });
    window.addEventListener("resize", cek);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(cek);
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", cek);
      window.removeEventListener("resize", cek);
      ro?.disconnect();
    };
  }, [ref, aktif, kunci]);
  return sisa;
}

/** Atribut data tanda tepi untuk `KELAS_PUDAR_TEPI` (tidak dipasang selama belum ada isi di luar tepi itu). */
export function atributSisaTepi(sisa: SisaTepi): { "data-sisa-kiri"?: ""; "data-sisa-kanan"?: "" } {
  return { "data-sisa-kiri": sisa.kiri ? "" : undefined, "data-sisa-kanan": sisa.kanan ? "" : undefined };
}

/** Kelas pudar tepi bawah untuk menu/sidebar tegak: hanya menyala saat `data-sisa-bawah` dipasang klien; tidak dicetak. */
export const KELAS_PUDAR_BAWAH =
  "data-[sisa-bawah]:[mask-image:linear-gradient(to_bottom,#000_calc(100%-3rem),transparent)] print:[mask-image:none]";

/** Geser `wadah` tegak agar butir `[aria-current]` terlihat penuh dan tidak tersembunyi di balik pudar tepi bawah. */
export function gulirTegakKeAktif(wadah: HTMLElement | null): void {
  const butir = wadah?.querySelector<HTMLElement>("[aria-current]");
  if (!wadah || !butir) return;
  const w = wadah.getBoundingClientRect();
  const b = butir.getBoundingClientRect();
  if (b.top < w.top + 12) wadah.scrollTop += b.top - w.top - 12;
  else if (b.bottom > w.bottom - 56) wadah.scrollTop += b.bottom - w.bottom + 56;
}

/**
 * Pengukur pudar tepi bawah bersama (sidebar tegak): bernilai `true` selama masih ada isi di bawah tepi wadah `ref`.
 * Diukur ulang saat digulir, jendela berubah ukuran, ukuran wadah/isi berubah (`ResizeObserver`), atau `kunci` berganti.
 * Sebelum diukur (SSR) bernilai `false`.
 */
export function useSisaBawah(ref: RefObject<HTMLElement | null>, aktif = true, kunci?: unknown): boolean {
  const [sisa, setSisa] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !aktif) return;
    const cek = () => setSisa(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
    cek();
    el.addEventListener("scroll", cek, { passive: true });
    window.addEventListener("resize", cek);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(cek);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", cek);
      window.removeEventListener("resize", cek);
      ro?.disconnect();
    };
  }, [ref, aktif, kunci]);
  return sisa;
}

/**
 * `<nav>` bergulir mendatar yang menggulir butir aktifnya ke dalam layar. `kunci`: berubah bila butir aktif berganti
 * (navigasi klien memakai ulang komponen ini). `pudar`: tepi yang masih menyimpan butir di luar layar memudar.
 * Sebelum diukur (SSR) tidak ada tanda tepi.
 */
export function NavGulir({
  label,
  className,
  kunci,
  pudar = false,
  children,
}: {
  label: string;
  className?: string;
  kunci?: string | null;
  pudar?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  // Gulir butir aktif dulu (efek ini dideklarasikan sebelum pengukur), baru tepi diukur.
  useEffect(() => {
    gulirKeAktif(ref.current);
  }, [ref, kunci]);
  const sisa = useSisaTepi(ref, pudar, kunci);
  const kelas = pudar ? `${className ?? ""} ${KELAS_PUDAR_TEPI}`.trim() : className;
  return (
    <nav
      ref={ref}
      aria-label={label}
      {...(pudar ? atributSisaTepi(sisa) : {})}
      className={kelas}
    >
      {children}
    </nav>
  );
}

export type ButirTab = { label: string; href: string; aktif: boolean };

/**
 * Strip tab sekunder (§3.3 butir 4: `TabBuku`, `TabLahan`): baris mendatar beralas garis, tautan `min-h-12`, tab aktif
 * bergaris hijau `3px` dan `aria-current="page"`, digulir ke dalam layar dan berpudar tepi lewat `NavGulir pudar`.
 */
export function StripTab({ label, tab }: { label: string; tab: readonly ButirTab[] }) {
  return (
    <NavGulir
      label={label}
      kunci={tab.find((t) => t.aktif)?.href ?? null}
      pudar
      className="-mx-4 flex gap-1 overflow-x-auto overflow-y-hidden px-4 shadow-[inset_0_-2px_0_var(--color-garis)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0"
    >
      {tab.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.aktif ? "page" : undefined}
          className={`inline-flex min-h-12 shrink-0 items-center border-b-[3px] px-3 text-base no-underline ${
            t.aktif ? "border-hijau font-extrabold text-tinta" : "border-transparent font-semibold text-redup hover:text-tinta"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </NavGulir>
  );
}
