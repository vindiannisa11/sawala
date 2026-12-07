/**
 * Kepala halaman laporan (rancangan Tahap 4 §6.1; prototipe TutupBuku :21-29): tombol kembali bulat 44 px ke indeks
 * Laporan, baris kecil "Laporan, {musim}" (13/600; jejak induk tanpa pemisah, §9), dan judul (22/800). Komponen server.
 *
 * Cetak (rancangan Tahap 6 D-23, §5.2 Print): `cetak` memasang `TombolCetak` dan petunjuk "Header dan footer" di baris
 * sendiri di bawah judul (layar saja, `print:hidden`). Halaman hanya mengisinya di cabang terbuka (DTO tersedia), tidak
 * pernah di cabang `KartuLaporanTertutup`. Baris sendiri, bukan slot `aksi`: di 375 px tombol kembali + tombol cetak
 * dalam satu baris menyisakan judul sekitar 90 px. Tombol kembali tidak dicetak; judul dan baris musim tercetak tepat
 * di bawah kop.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { PETUNJUK_CETAK } from "@/inti/tampil/teks-umum";
import { TombolCetak } from "@/ui/cetak";

export function KepalaLaporan({
  dasar,
  judul,
  musim,
  aksi,
  cetak = false,
}: {
  dasar: string;
  judul: ReactNode;
  musim?: string | null;
  aksi?: ReactNode;
  /** Tombol "Cetak / Simpan PDF" (hanya cabang terbuka). */
  cetak?: boolean;
}) {
  const kepala = (
    <div className="flex items-center gap-3">
      <Link
        href={`${dasar}/laporan`}
        aria-label="Kembali ke Laporan"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl text-tinta no-underline hover:bg-latar print:hidden"
      >
        ‹
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[13px] font-semibold text-redup">{musim ? `Laporan, ${musim}` : "Laporan"}</span>
        <h1 className="break-words text-[22px] font-extrabold leading-tight tracking-tight">{judul}</h1>
      </div>
      {aksi}
    </div>
  );
  if (!cetak) return kepala;
  return (
    <div className="flex flex-col gap-2">
      {kepala}
      <BarisCetak />
    </div>
  );
}

/** Tombol cetak + petunjuk kecil (layar saja). Dipakai juga oleh halaman Stok. */
export function BarisCetak() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 print:hidden">
      <TombolCetak />
      <span className="min-w-0 flex-1 basis-56 text-xs text-redup">{PETUNJUK_CETAK}</span>
    </div>
  );
}
