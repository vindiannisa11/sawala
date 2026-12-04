"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** `juga`: awalan jalur lain yang menyalakan butir ini (mis. Buku dibuka Pengelola dari Lainnya). */
export type ButirNav = { label: string; href: string; siap: boolean; juga?: string[] };
type Butir = ButirNav;

const diBawah = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

export function NavKebun({ menu, gaya }: { menu: Butir[]; gaya: "atas" | "bawah" }) {
  const jalur = usePathname();
  // Butir pertama (Hari ini / Dashboard) adalah akar kebun: menyala tepat di akar, atau di bawah salah satu `juga`
  // (mis. Dashboard di /lengkapi; kritik ux W-2), tidak di setiap jalur di bawah akar.
  const diJuga = (b: Butir) => !!b.juga?.some((h) => diBawah(jalur, h));
  const aktif = (b: Butir) => (b === menu[0] ? jalur === b.href || diJuga(b) : diBawah(jalur, b.href) || diJuga(b));
  if (gaya === "atas") {
    return (
      <nav aria-label="Menu utama" className="order-last -mx-4 flex w-[calc(100%+2rem)] items-stretch gap-1 overflow-x-auto border-t border-garis px-2 lg:order-none lg:mx-0 lg:w-auto lg:flex-1 lg:border-t-0 lg:px-0">
        {menu.map((b) =>
          b.siap ? (
            <Link
              key={b.href}
              href={b.href}
              aria-current={aktif(b) ? "page" : undefined}
              className={`inline-flex min-h-12 shrink-0 items-center border-b-[3px] px-3.5 text-[15px] no-underline ${aktif(b) ? "border-hijau font-extrabold text-tinta" : "border-transparent font-semibold text-redup hover:text-tinta"}`}
            >
              {b.label}
            </Link>
          ) : (
            <span key={b.href} className="inline-flex min-h-12 shrink-0 items-center gap-1.5 border-b-[3px] border-transparent px-3.5 text-[15px] font-semibold text-redup/60" title="Dikerjakan di tahap berikutnya">
              {b.label}
              <span className="rounded-full bg-latar px-1.5 text-[10px] font-bold uppercase">segera</span>
            </span>
          ),
        )}
      </nav>
    );
  }
  return (
    <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-10 border-t border-garis bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {menu.map((b) => (
          <li key={b.href}>
            {b.siap ? (
              <Link
                href={b.href}
                aria-current={aktif(b) ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center text-xs no-underline ${aktif(b) ? "font-extrabold text-hijau" : "font-semibold text-redup"}`}
              >
                <span className={`mb-1 h-1 w-8 rounded-full ${aktif(b) ? "bg-hijau" : "bg-transparent"}`} aria-hidden />
                {b.label}
              </Link>
            ) : (
              <span className="flex min-h-16 flex-col items-center justify-center text-xs font-semibold text-redup/50" title="Dikerjakan di tahap berikutnya">
                <span className="mb-1 h-1 w-8" aria-hidden />
                {b.label}
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
