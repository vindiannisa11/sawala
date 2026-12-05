/**
 * Kepala halaman laporan (rancangan Tahap 4 §6.1; prototipe TutupBuku :21-29): tombol kembali bulat 44 px ke indeks
 * Laporan, baris kecil "Laporan · {musim}" (13/600), dan judul (22/800). Komponen server.
 */
import Link from "next/link";
import type { ReactNode } from "react";

export function KepalaLaporan({ dasar, judul, musim, aksi }: { dasar: string; judul: ReactNode; musim?: string | null; aksi?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Link
        href={`${dasar}/laporan`}
        aria-label="Kembali ke Laporan"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-garis bg-white text-xl text-tinta no-underline"
      >
        ‹
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[13px] font-semibold text-redup">{musim ? `Laporan · ${musim}` : "Laporan"}</span>
        <h1 className="break-words text-[22px] font-extrabold leading-tight tracking-tight">{judul}</h1>
      </div>
      {aksi}
    </div>
  );
}
