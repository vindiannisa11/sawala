"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { IkonBuka } from "@/ui/ikon";

type Kelompok = { judul: string; butir: { label: string; href: string }[] };

const sedangAktif = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

function DaftarKelompok({ kelompok, jalur, onPilih }: { kelompok: Kelompok[]; jalur: string; onPilih?: () => void }) {
  return (
    <>
      {kelompok.map((k) => (
        <div key={k.judul} className="flex flex-col gap-0.5">
          <span className="px-2 text-[13px] font-bold uppercase tracking-wide text-redup">{k.judul}</span>
          <ul className="flex flex-col gap-1">
            {k.butir.map((b) => {
              const kini = sedangAktif(jalur, b.href);
              return (
                <li key={b.href}>
                  <Link
                    href={b.href}
                    aria-current={kini ? "page" : undefined}
                    onClick={onPilih}
                    className={`flex min-h-11 items-center rounded-xl border-2 px-2.5 text-base no-underline ${kini ? "border-rangka bg-hijau-muda font-extrabold text-hijau-teks" : "border-transparent font-semibold text-tinta hover:bg-latar"}`}
                  >
                    {b.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}

export function MenuPengaturan({ kelompok }: { kelompok: Kelompok[] }) {
  const jalur = usePathname();
  const refLaci = useRef<HTMLDetailsElement>(null);
  const aktif = kelompok.flatMap((k) => k.butir).find((b) => sedangAktif(jalur, b.href));
  const tutupLaci = () => {
    if (refLaci.current) refLaci.current.open = false;
  };

  return (
    <>
      <details ref={refLaci} className="group rounded-kartu border-2 border-rangka bg-white px-4 py-1 lg:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 py-1.5 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-col">
            <span className={aktif ? "text-xs font-bold uppercase tracking-wide text-redup" : "text-base font-extrabold text-tinta"}>
              Menu pengaturan
            </span>
            {aktif && <span className="truncate text-base font-extrabold text-tinta">{aktif.label}</span>}
          </span>
          <IkonBuka />
        </summary>
        <nav aria-label="Menu pengaturan" className="flex flex-col gap-4 border-t border-garis pb-3 pt-3">
          <DaftarKelompok kelompok={kelompok} jalur={jalur} onPilih={tutupLaci} />
        </nav>
      </details>

      <nav
        aria-label="Menu pengaturan"
        className="hidden flex-col gap-4 rounded-kartu border-2 border-rangka bg-white p-3 lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto"
      >
        <DaftarKelompok kelompok={kelompok} jalur={jalur} />
      </nav>
    </>
  );
}
