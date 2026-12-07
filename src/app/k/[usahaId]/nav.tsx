"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { gulirKeAktif } from "@/ui/gulir-aktif";
import { Ikon, type NamaIkon } from "@/ui/ikon";

/**
 * `juga`: awalan jalur lain yang menyalakan butir ini (mis. Buku dibuka Pengelola dari Lainnya). Setiap butir menuju
 * halaman yang ada; halaman modul yang tidak berlaku untuk kebun ini tidak dimasukkan ke menu (lihat `layout.tsx`).
 */
export type ButirNav = { label: string; href: string; juga?: string[]; ikon?: NamaIkon };
type Butir = ButirNav;

const diBawah = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

export function NavKebun({ menu, gaya, className }: { menu: Butir[]; gaya: "atas" | "bawah"; className?: string }) {
  const jalur = usePathname();
  // Butir pertama (Hari ini / Dashboard) adalah akar kebun: menyala tepat di akar, atau di bawah salah satu `juga`
  // (mis. Dashboard di /lengkapi; kritik ux W-2), tidak di setiap jalur di bawah akar.
  const diJuga = (b: Butir) => !!b.juga?.some((h) => diBawah(jalur, h));
  const aktif = (b: Butir) => (b === menu[0] ? jalur === b.href || diJuga(b) : diBawah(jalur, b.href) || diJuga(b));

  // Temuan walkthrough S-7 (nav atas di layar sempit): butir aktif digulir ke dalam pandangan, dan tepi kanan memudar
  // selama masih ada butir di kanan (tanda bisa digulir). Struktur nav tidak berubah; tanpa JS tampilannya seperti dulu.
  const refNav = useRef<HTMLElement>(null);
  const [sisaKanan, setSisaKanan] = useState(false);
  useEffect(() => {
    const el = refNav.current;
    if (gaya !== "atas" || !el) return;
    gulirKeAktif(el);
    const cek = () => setSisaKanan(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    cek();
    el.addEventListener("scroll", cek, { passive: true });
    window.addEventListener("resize", cek);
    return () => {
      el.removeEventListener("scroll", cek);
      window.removeEventListener("resize", cek);
    };
  }, [gaya, jalur]);

  if (gaya === "atas") {
    return (
      <nav
        ref={refNav}
        aria-label="Menu utama"
        data-sisa-kanan={sisaKanan ? "" : undefined}
        className={`order-last -mx-4 flex w-[calc(100%+2rem)] items-center gap-1.5 overflow-x-auto border-t-2 border-rangka px-2 py-1.5 data-[sisa-kanan]:[mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)] lg:order-none lg:mx-0 lg:w-auto lg:flex-1 lg:border-t-0 lg:px-0 lg:py-0${className ? ` ${className}` : ""}`}
      >
        {menu.map((b) => (
          <Link
            key={b.href}
            href={b.href}
            aria-current={aktif(b) ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-[10px] px-3.5 text-base font-bold no-underline ${aktif(b) ? "bg-tinta text-white" : "text-tinta hover:bg-latar"}`}
          >
            {b.label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav
      aria-label="Menu utama"
      className={`fixed inset-x-0 bottom-0 z-10 border-t-2 border-rangka bg-white px-1.5 pb-[env(safe-area-inset-bottom)] print:hidden${className ? ` ${className}` : ""}`}
    >
      <ul className="mx-auto flex h-16 max-w-md items-center gap-1">
        {menu.map((b) => (
          <li key={b.href} className="min-w-0 flex-1">
            <Link
              href={b.href}
              aria-current={aktif(b) ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold leading-tight tracking-tight no-underline sm:text-xs ${aktif(b) ? "bg-tinta text-white" : "text-tinta"}`}
            >
              {b.ikon && <Ikon nama={b.ikon} ukuran={22} />}
              <span className="max-w-full truncate">{b.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
