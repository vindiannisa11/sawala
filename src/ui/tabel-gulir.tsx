"use client";
/**
 * Wadah gulir tabel lebar (§3.4 butir 2): `div.overflow-x-auto` yang memudarkan tepi kanannya selama masih ada kolom
 * di kanan (`data-sisa-kanan`). Pengukur dan kelas pudar satu sumber dengan strip mendatar (`useSisaTepi`,
 * `KELAS_PUDAR_TEPI` di `./gulir-aktif`). Hanya tepi kanan yang ditandai: kolom pertama lengket (`KOLOM_LENGKET`) di kiri
 * tidak ikut pudar. Tanpa JS tabel tetap bergulir biasa. Dipakai lewat `Tabel lebar` (`./tabel`) dan `TabelGrafik`.
 */
import { useRef, type ReactNode } from "react";
import { KELAS_PUDAR_TEPI, atributSisaTepi, useSisaTepi } from "./gulir-aktif";

export function WadahGulirTabel({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { kanan } = useSisaTepi(ref);
  return (
    <div ref={ref} {...atributSisaTepi({ kiri: false, kanan })} className={`relative overflow-x-auto ${KELAS_PUDAR_TEPI}${className ? ` ${className}` : ""}`}>
      {children}
    </div>
  );
}
