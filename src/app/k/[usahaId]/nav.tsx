"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { gulirKeAktif } from "@/ui/gulir-aktif";

/**
 * `juga`: awalan jalur lain yang menyalakan butir ini (mis. Buku dibuka Pengelola dari Lainnya). Setiap butir menuju
 * halaman yang ada; halaman modul yang tidak berlaku untuk kebun ini tidak dimasukkan ke menu (lihat `layout.tsx`).
 */
export type ButirNav = { label: string; href: string; juga?: string[] };
type Butir = ButirNav;

const diBawah = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

export function NavKebun({ menu, gaya }: { menu: Butir[]; gaya: "atas" | "bawah" }) {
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
        className="order-last -mx-4 flex w-[calc(100%+2rem)] items-stretch gap-1 overflow-x-auto border-t border-garis px-2 data-[sisa-kanan]:[mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)] lg:order-none lg:mx-0 lg:w-auto lg:flex-1 lg:border-t-0 lg:px-0"
      >
        {menu.map((b) => (
          <Link
            key={b.href}
            href={b.href}
            aria-current={aktif(b) ? "page" : undefined}
            className={`inline-flex min-h-12 shrink-0 items-center border-b-[3px] px-3.5 text-[15px] no-underline ${aktif(b) ? "border-hijau font-extrabold text-tinta" : "border-transparent font-semibold text-redup hover:text-tinta"}`}
          >
            {b.label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-10 border-t border-garis bg-white pb-[env(safe-area-inset-bottom)] print:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {menu.map((b) => (
          <li key={b.href}>
            <Link
              href={b.href}
              aria-current={aktif(b) ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center text-xs no-underline ${aktif(b) ? "font-extrabold text-hijau" : "font-semibold text-redup"}`}
            >
              <span className={`mb-1 h-1 w-8 rounded-full ${aktif(b) ? "bg-hijau" : "bg-transparent"}`} aria-hidden />
              {b.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
