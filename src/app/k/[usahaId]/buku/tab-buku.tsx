"use client";
/**
 * Tab Buku (Transaksi, Dana operasional, Hutang, Penjualan, Kegiatan, Aset; RANCANGAN §7.3, Tahap 4 D-20). Hanya
 * tab yang boleh dibuka pengguna yang dikirim ke sini (§6.0, daftar dari `buku/layout.tsx`); tab tertutup tidak
 * dirender.
 *
 * Strip tab §3.3 butir 4: tab aktif digulir ke dalam baris, dan tepi yang masih menyimpan tab di luar layar memudar
 * (`data-sisa-kiri`/`data-sisa-kanan`, sama dengan `NavKebun` atas), sehingga teks tab tidak terpotong mentah.
 * Tanpa JS strip tetap bergulir seperti biasa.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { gulirKeAktif } from "@/ui/gulir-aktif";

const PUDAR = {
  kanan: "[mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)]",
  kiri: "[mask-image:linear-gradient(to_left,#000_calc(100%-3rem),transparent)]",
  keduanya: "[mask-image:linear-gradient(to_right,transparent,#000_3rem,#000_calc(100%-3rem),transparent)]",
} as const;

export function TabBuku({ tab }: { tab: { label: string; href: string }[] }) {
  const jalur = usePathname();
  const ref = useRef<HTMLElement>(null);
  const [sisa, setSisa] = useState<{ kiri: boolean; kanan: boolean }>({ kiri: false, kanan: false });
  // Tab aktif digulir ke dalam baris di 375 px (walkthrough S-2: tab "Aset" di ujung kanan tidak terlihat).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    gulirKeAktif(el);
    const cek = () => {
      const kiri = el.scrollLeft > 1;
      const kanan = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setSisa((s) => (s.kiri === kiri && s.kanan === kanan ? s : { kiri, kanan }));
    };
    cek();
    el.addEventListener("scroll", cek, { passive: true });
    window.addEventListener("resize", cek);
    return () => {
      el.removeEventListener("scroll", cek);
      window.removeEventListener("resize", cek);
    };
  }, [jalur]);
  const pudar = sisa.kiri && sisa.kanan ? PUDAR.keduanya : sisa.kanan ? PUDAR.kanan : sisa.kiri ? PUDAR.kiri : "";
  return (
    <nav
      ref={ref}
      aria-label="Bagian buku"
      data-sisa-kiri={sisa.kiri ? "" : undefined}
      data-sisa-kanan={sisa.kanan ? "" : undefined}
      className={`-mx-4 flex gap-1 overflow-x-auto overflow-y-hidden px-4 shadow-[inset_0_-2px_0_var(--color-garis)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0 ${pudar}`}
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
