"use client";
/**
 * Daftar halaman Pustaka dengan saringan judul (rancangan Tahap 5 §6.2; catatan-layar §4.6). Pulau klien kecil: hanya
 * menerima `DtoPustaka["halaman"]` (judul, cuplikan, sumber, href), tidak ada data lain. Saringan tanpa membedakan huruf
 * besar-kecil atas judul. Daftar memakai baris menu berikon (`DaftarMenu`/`BarisMenu`, §4.6) setinggi 72 px; hasil
 * saringan kosong memakai `Kosong ikon="cari"` (§4.10).
 */
import { useState } from "react";
import { Isian, Kosong, Label } from "@/ui/dasar";
import { BarisMenu, DaftarMenu } from "@/ui/baris-menu";
import type { DtoPustaka } from "@/modul/tanaman/tampil/jenis";

export function SaringPustaka({ halaman }: { halaman: DtoPustaka["halaman"] }) {
  const [cari, setCari] = useState("");
  const kunci = cari.trim().toLocaleLowerCase("id");
  const tampil = kunci ? halaman.filter((h) => h.judul.toLocaleLowerCase("id").includes(kunci)) : halaman;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {halaman.length > 1 && (
        <Label judul="Cari judul">
          <Isian type="search" value={cari} onChange={(e) => setCari(e.target.value)} autoComplete="off" />
        </Label>
      )}
      {tampil.length === 0 ? (
        <div role="status">
          <Kosong ikon="cari">Tidak ada judul yang cocok dengan pencarian.</Kosong>
        </div>
      ) : (
        <DaftarMenu label="Halaman pustaka">
          {tampil.map((h) => (
            <BarisMenu
              key={h.id}
              ikon="pustaka"
              href={h.href}
              judul={h.judul}
              ringkas={
                h.cuplikan || h.sumber ? (
                  <>
                    {h.cuplikan && <span className="line-clamp-2">{h.cuplikan}</span>}
                    {h.sumber && <span className="block">Sumber: {h.sumber}</span>}
                  </>
                ) : undefined
              }
            />
          ))}
        </DaftarMenu>
      )}
    </div>
  );
}
