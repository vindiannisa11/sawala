"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IkonBuka, type NamaIkon } from "@/ui/ikon";
import { ButirMenuSamping, GAYA_WADAH_MENU_SAMPING, KelompokMenuSamping } from "@/ui/menu-samping";

type Kelompok = { judul: string; butir: { label: string; href: string; ikon?: NamaIkon }[] };

const sedangAktif = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

function DaftarKelompok({ kelompok, jalur, onPilih }: { kelompok: Kelompok[]; jalur: string; onPilih?: () => void }) {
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
 * Isyarat gulir menu samping (§3.3, L3): selama masih ada butir di bawah tepi wadah, tepi bawahnya memudar
 * (`data-sisa-bawah`, pola `WadahGulirTabel`). Tanpa JS menu tetap bergulir biasa.
 */
function useSisaBawah() {
  const ref = useRef<HTMLDivElement>(null);
  const [sisa, setSisa] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cek = () => setSisa(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
    cek();
    el.addEventListener("scroll", cek, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(cek);
    ro?.observe(el);
    window.addEventListener("resize", cek);
    return () => {
      el.removeEventListener("scroll", cek);
      ro?.disconnect();
      window.removeEventListener("resize", cek);
    };
  }, []);
  return [ref, sisa] as const;
}

export function MenuPengaturan({ kelompok }: { kelompok: Kelompok[] }) {
  const jalur = usePathname();
  const refLaci = useRef<HTMLDetailsElement>(null);
  const [refGulir, sisaBawah] = useSisaBawah();
  const aktif = kelompok.flatMap((k) => k.butir).find((b) => sedangAktif(jalur, b.href));
  // Butir aktif di dasar menu (Cuaca, Bentuk hasil) digulir ke dalam wadah, supaya tidak tersembunyi di balik pudar
  // tepi. Hanya `scrollTop` wadah yang diubah; halaman tidak ikut bergulir.
  useEffect(() => {
    const wadah = refGulir.current;
    const butir = wadah?.querySelector<HTMLElement>("[aria-current]");
    if (!wadah || !butir) return;
    const w = wadah.getBoundingClientRect();
    const b = butir.getBoundingClientRect();
    if (b.top < w.top) wadah.scrollBy({ top: b.top - w.top - 12 });
    else if (b.bottom > w.bottom - 56) wadah.scrollBy({ top: b.bottom - w.bottom + 56 });
  }, [jalur, refGulir]);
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
        className={`hidden ${GAYA_WADAH_MENU_SAMPING} lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-hidden lg:p-0`}
      >
        <div
          ref={refGulir}
          data-sisa-bawah={sisaBawah ? "" : undefined}
          className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3 data-[sisa-bawah]:[mask-image:linear-gradient(to_bottom,#000_calc(100%-3rem),transparent)]"
        >
          <DaftarKelompok kelompok={kelompok} jalur={jalur} />
        </div>
      </nav>
    </>
  );
}
