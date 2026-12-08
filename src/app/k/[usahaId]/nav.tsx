"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { gulirTegakKeAktif, KELAS_PUDAR_BAWAH, useSisaBawah } from "@/ui/gulir-aktif";
import { Ikon, type NamaIkon } from "@/ui/ikon";
import { ButirMenuSamping, KelompokMenuSamping } from "@/ui/menu-samping";

export type ButirSubNav = {
  kunci?: string;
  label: string;
  href: string | null;
  tanda?: string | null;
  ikon?: NamaIkon;
};

export type KelompokSubNav = {
  judul: string;
  butir: readonly ButirSubNav[];
};

/**
 * `juga`: awalan jalur lain yang menyalakan butir ini (mis. Buku dibuka Pengelola dari Lainnya). Setiap butir utama
 * menuju halaman yang ada; halaman modul yang tidak berlaku untuk kebun ini tidak dimasukkan ke menu (`layout.tsx`).
 * `sub`: kelompok sub-menu yang dibuka di bawah butir induk di sidebar laptop saat bagian itu sedang aktif.
 */
export type ButirNav = {
  label: string;
  href: string;
  juga?: string[];
  ikon?: NamaIkon;
  sub?: readonly KelompokSubNav[];
  hanyaSubDi?: readonly string[];
};
type Butir = ButirNav;

const diBawah = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

export function NavKebun({ menu, gaya, className }: { menu: Butir[]; gaya: "samping" | "bawah"; className?: string }) {
  const jalur = usePathname() ?? "";
  const refSamping = useRef<HTMLElement>(null);
  // Butir pertama (Hari ini / Dashboard) adalah akar kebun: menyala tepat di akar, atau di bawah salah satu `juga`
  // (mis. Dashboard di /lengkapi; kritik ux W-2), tidak di setiap jalur di bawah akar.
  const diJuga = (b: Butir) => !!b.juga?.some((h) => diBawah(jalur, h));
  const seksiAktif = (b: Butir) => (b === menu[0] ? jalur === b.href || diJuga(b) : diBawah(jalur, b.href) || diJuga(b));

  // Sidebar laptop bergulir sendiri: geser butir `[aria-current]` ke dalam pandangan dulu, lalu ukur pudar tepi bawah.
  useEffect(() => {
    if (gaya === "samping") gulirTegakKeAktif(refSamping.current);
  }, [gaya, jalur]);
  const sisaBawah = useSisaBawah(refSamping, gaya === "samping", jalur);

  if (gaya === "samping") {
    return (
      <nav
        aria-label="Menu utama"
        ref={refSamping}
        data-sisa-bawah={sisaBawah ? "" : undefined}
        className={`flex flex-col overflow-y-auto p-3 ${KELAS_PUDAR_BAWAH}${className ? ` ${className}` : ""}`}
      >
        <ul className="flex flex-col gap-1">
          {menu.map((b) => {
            const aktifSeksi = seksiAktif(b);
            const bolehSub = !b.hanyaSubDi || b.hanyaSubDi.some((h) => diBawah(jalur, h));
            const tampilSub = aktifSeksi && bolehSub && !!b.sub && b.sub.length > 0;
            const adaSubAktif = tampilSub && b.sub!.some((k) => k.butir.some((sb) => !!sb.href && diBawah(jalur, sb.href)));
            return (
              <ButirMenuSamping
                key={b.href}
                label={b.label}
                href={b.href}
                ikon={b.ikon}
                aktif={aktifSeksi && !adaSubAktif}
                indukAktif={aktifSeksi && adaSubAktif}
              >
                {tampilSub && (
                  <div className="mt-1.5 mb-1 ml-2.5 flex flex-col gap-3 border-l-2 border-garis pl-2">
                    {b.sub!.map((k) => (
                      <KelompokMenuSamping key={k.judul} judul={k.judul}>
                        {k.butir.map((sb) => (
                          <ButirMenuSamping
                            key={sb.kunci ?? sb.href ?? sb.label}
                            label={sb.label}
                            href={sb.href}
                            ikon={sb.ikon}
                            tanda={sb.tanda}
                            aktif={!!sb.href && diBawah(jalur, sb.href)}
                          />
                        ))}
                      </KelompokMenuSamping>
                    ))}
                  </div>
                )}
              </ButirMenuSamping>
            );
          })}
        </ul>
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
              aria-current={seksiAktif(b) ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold leading-tight tracking-tight no-underline sm:text-xs ${seksiAktif(b) ? "bg-tinta text-white" : "text-tinta"}`}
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
