"use client";
/**
 * Tab Buku (Transaksi · Dana operasional · Hutang · Penjualan · Kegiatan · Aset; RANCANGAN §7.3, Tahap 4 D-20). Hanya
 * tab yang boleh dibuka pengguna yang dikirim ke sini (§6.0, daftar dari `buku/layout.tsx`); tab tertutup tidak
 * dirender.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { gulirKeAktif } from "@/ui/gulir-aktif";

export function TabBuku({ tab }: { tab: { label: string; href: string }[] }) {
  const jalur = usePathname();
  const ref = useRef<HTMLElement>(null);
  // Tab aktif digulir ke dalam baris di 375 px (walkthrough S-2: tab "Aset" di ujung kanan tidak terlihat).
  useEffect(() => {
    gulirKeAktif(ref.current);
  }, [jalur]);
  return (
    <nav
      ref={ref}
      aria-label="Bagian buku"
      className="-mx-4 flex gap-1 overflow-x-auto overflow-y-hidden px-4 shadow-[inset_0_-2px_0_var(--color-garis)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0"
    >
      {tab.map((t) => {
        const aktif = jalur === t.href || jalur.startsWith(t.href + "/");
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={aktif ? "page" : undefined}
            className={`inline-flex min-h-12 shrink-0 items-center border-b-[3px] px-3 text-base no-underline ${
              aktif ? "border-hijau font-extrabold text-tinta" : "border-transparent font-semibold text-redup hover:text-tinta"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
