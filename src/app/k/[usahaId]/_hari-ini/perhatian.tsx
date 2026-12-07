"use client";
/**
 * Kartu "Perlu perhatian" (prototipe Hari ini; alur S1): peringatan dari server (stok menipis/minus/isi kemasan,
 * jatah lewat) ditambah draf di HP yang belum terkirim atau ditolak (hanya klien yang bisa membaca IndexedDB).
 * Tidak tampil bila tidak ada apa pun.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { PerhatianHariIni } from "@/inti/tampil/hari-ini";
import { useJumlahDraf } from "@/ui/draf/pakai-draf";

export function PerluPerhatian({ usahaId, penggunaId, perhatian }: { usahaId: string; penggunaId: string; perhatian: PerhatianHariIni[] }) {
  const draf = useJumlahDraf(usahaId, penggunaId);
  const baris: { kunci: string; teks: ReactNode; berat: "kritis" | "perhatian" }[] = perhatian.map((p, i) => ({ kunci: `${p.kode}-${i}`, teks: p.teks, berat: p.berat }));
  if (draf?.ditolak) {
    baris.unshift({
      kunci: "draf-ditolak",
      berat: "kritis",
      teks: (
        <>
          {draf.ditolak} catatan ditolak server dan perlu diperbaiki.{" "}
          <Link href={`/k/${usahaId}/catatan`} className="font-bold underline">
            Lihat
          </Link>
        </>
      ),
    });
  }
  if (draf?.menunggu) {
    baris.unshift({
      kunci: "draf-menunggu",
      berat: "perhatian",
      teks: (
        <>
          {draf.menunggu} catatan belum terkirim, tersimpan di HP.{" "}
          <Link href={`/k/${usahaId}/catatan`} className="font-bold underline">
            Lihat
          </Link>
        </>
      ),
    });
  }
  if (!baris.length) return null;
  return (
    <section className="flex flex-col gap-2 rounded-kartu border-2 border-rangka bg-oker-muda px-4 py-3">
      <h2 className="flex items-center gap-2 text-base font-extrabold leading-tight text-tinta sm:text-lg">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
          <path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
        </svg>
        Perlu perhatian
      </h2>
      <ul className="flex flex-col gap-1.5">
        {baris.map((b) => (
          <li key={b.kunci} className={`flex items-start gap-2.5 text-sm leading-snug sm:text-[15px] ${b.berat === "kritis" ? "font-bold text-merah" : "font-semibold text-oker-teks"}`}>
            <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
            <span>{b.teks}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
