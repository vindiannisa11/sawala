"use client";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { IkonBuka } from "@/ui/ikon";
import { ButirMenuSamping, KelompokMenuSamping } from "@/ui/menu-samping";
import type { KelompokMenuPengaturan } from "./daftar-menu";

const sedangAktif = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

function DaftarKelompok({
  kelompok,
  jalur,
  onPilih,
}: {
  kelompok: readonly KelompokMenuPengaturan[];
  jalur: string;
  onPilih?: () => void;
}) {
  return (
    <>
      {kelompok.map((k) => (
        <KelompokMenuSamping key={k.judul} judul={k.judul}>
          {k.butir.map((b) => (
            <ButirMenuSamping key={b.href} label={b.label} href={b.href} ikon={b.ikon} aktif={sedangAktif(jalur, b.href)} onClick={onPilih} />
          ))}
        </KelompokMenuSamping>
      ))}
    </>
  );
}

/**
 * Lipatan "Menu pengaturan" di bawah `lg` (DESIGN-SYSTEM §3.3 butir 3). Dari `lg`, daftar yang sama (`daftarMenuPengaturan`)
 * ditampilkan langsung sebagai sub-menu di sidebar utama (`TataLetakKebun`), sehingga menu samping halaman tidak dirender ganda.
 */
export function MenuPengaturan({ kelompok }: { kelompok: readonly KelompokMenuPengaturan[] }) {
  const jalur = usePathname() ?? "";
  const refLaci = useRef<HTMLDetailsElement>(null);
  const aktif = kelompok.flatMap((k) => k.butir).find((b) => sedangAktif(jalur, b.href));
  const tutupLaci = () => {
    if (refLaci.current) refLaci.current.open = false;
  };

  return (
    <details ref={refLaci} className="group rounded-kartu border-2 border-rangka bg-kartu px-4 py-1 lg:hidden print:hidden">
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
  );
}
