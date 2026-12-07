"use client";
/**
 * Daftar halaman Pustaka dengan saringan judul (rancangan Tahap 5 §6.2; catatan-layar §4.6). Pulau klien kecil: hanya
 * menerima `DtoPustaka["halaman"]` (judul, cuplikan, sumber, href), tidak ada data lain. Saringan tanpa membedakan huruf
 * besar-kecil atas judul; kartu tinggi minimal 72 px.
 */
import Link from "next/link";
import { useId, useState } from "react";
import { GAYA_ISIAN } from "@/ui/dasar";
import type { DtoPustaka } from "@/modul/tanaman/tampil/jenis";

export function SaringPustaka({ halaman }: { halaman: DtoPustaka["halaman"] }) {
  const [cari, setCari] = useState("");
  const id = useId();
  const kunci = cari.trim().toLocaleLowerCase("id");
  const tampil = kunci ? halaman.filter((h) => h.judul.toLocaleLowerCase("id").includes(kunci)) : halaman;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {halaman.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-base font-bold">
            Cari judul
          </label>
          <input
            id={id}
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            className={GAYA_ISIAN}
            autoComplete="off"
          />
        </div>
      )}
      {tampil.length === 0 ? (
        <p className="text-base text-redup" role="status">
          Tidak ada judul yang cocok.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tampil.map((h) => (
            <li key={h.id}>
              <Link
                href={h.href}
                className="flex min-h-[72px] min-w-0 flex-col justify-center gap-0.5 rounded-kartu border-2 border-rangka bg-kartu px-4 py-3 no-underline hover:bg-latar"
              >
                <span className="text-base font-extrabold break-words text-tinta">{h.judul}</span>
                {h.cuplikan && <span className="line-clamp-2 text-sm break-words text-redup">{h.cuplikan}</span>}
                {h.sumber && <span className="text-xs text-redup">Sumber: {h.sumber}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
