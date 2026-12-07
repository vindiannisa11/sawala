"use client";
/**
 * Tombol "Cetak / Simpan PDF" dan pendengar cetak (rancangan Tahap 6 D-23; catatan-cetak §4). Dipasang di slot `aksi`
 * `KepalaLaporan`, hanya di cabang halaman yang terbuka (DTO tersedia), tidak pernah di `KartuLaporanTertutup`.
 *
 * `beforeprint`: buka setiap `details` tertutup di `<main>` (ditandai `data-dibuka-cetak`) dan isi `[data-jam-cetak]`
 * dengan saat cetak WIB. `afterprint`: tutup lagi yang tadi dibuka. Karena tombol ada di setiap halaman yang bisa
 * dicetak, Ctrl+P di halaman itu juga tertangani.
 */
import { useEffect } from "react";
import { Tombol } from "./dasar";
import { saatCetakWib } from "@/inti/waktu";

const TANDA_DIBUKA = "data-dibuka-cetak";

function sebelumCetak() {
  for (const d of document.querySelectorAll<HTMLDetailsElement>("main details:not([open])")) {
    d.setAttribute(TANDA_DIBUKA, "");
    d.open = true;
  }
  const saat = saatCetakWib();
  for (const el of document.querySelectorAll<HTMLElement>("[data-jam-cetak]")) el.textContent = saat;
}

function sesudahCetak() {
  for (const d of document.querySelectorAll<HTMLDetailsElement>(`details[${TANDA_DIBUKA}]`)) {
    d.removeAttribute(TANDA_DIBUKA);
    d.open = false;
  }
}

/** Pendengar cetak tanpa tombol (untuk halaman yang memasang tombolnya sendiri). */
export function usePendengarCetak() {
  useEffect(() => {
    window.addEventListener("beforeprint", sebelumCetak);
    window.addEventListener("afterprint", sesudahCetak);
    return () => {
      window.removeEventListener("beforeprint", sebelumCetak);
      window.removeEventListener("afterprint", sesudahCetak);
    };
  }, []);
}

export function TombolCetak({ className }: { className?: string }) {
  usePendengarCetak();
  return (
    <Tombol type="button" ragam="kedua" ukuran="padat" onClick={() => window.print()} className={`shrink-0 print:hidden${className ? ` ${className}` : ""}`}>
      Cetak / Simpan PDF
    </Tombol>
  );
}
