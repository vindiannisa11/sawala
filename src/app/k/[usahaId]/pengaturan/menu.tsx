"use client";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { IkonBuka } from "@/ui/ikon";
import { ButirMenuSamping, GAYA_WADAH_MENU_SAMPING, KelompokMenuSamping } from "@/ui/menu-samping";

type Kelompok = { judul: string; butir: { label: string; href: string }[] };

const sedangAktif = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

function DaftarKelompok({ kelompok, jalur, onPilih }: { kelompok: Kelompok[]; jalur: string; onPilih?: () => void }) {
  return (
    <>
      {kelompok.map((k) => (
        <KelompokMenuSamping key={k.judul} judul={k.judul}>
          {k.butir.map((b) => (
            <ButirMenuSamping key={b.href} label={b.label} href={b.href} aktif={sedangAktif(jalur, b.href)} onClick={onPilih} />
          ))}
        </KelompokMenuSamping>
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
      <details ref={refLaci} className="group rounded-kartu border-2 border-rangka bg-kartu px-4 py-1 lg:hidden">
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
        className={`hidden ${GAYA_WADAH_MENU_SAMPING} lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto`}
      >
        <DaftarKelompok kelompok={kelompok} jalur={jalur} />
      </nav>
    </>
  );
}
