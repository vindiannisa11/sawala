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
import { GAYA_BUTIR_PESAN, Pesan } from "@/ui/dasar";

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
          <Link href={`/k/${usahaId}/catatan`} className="font-bold underline underline-offset-2">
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
          {draf.menunggu} catatan belum terkirim. Tersimpan di HP, menunggu dikirim.{" "}
          <Link href={`/k/${usahaId}/catatan`} className="font-bold underline underline-offset-2">
            Lihat
          </Link>
        </>
      ),
    });
  }
  if (!baris.length) return null;
  // Blok perhatian berjudul (§4.4). Baris kritis tetap merah tebal agar terbedakan dari peringatan biasa.
  return (
    <Pesan ragam="perhatian" judul="Perlu perhatian" tingkatJudul={2}>
      <ul className={GAYA_BUTIR_PESAN}>
        {baris.map((b) => (
          <li key={b.kunci} className={b.berat === "kritis" ? "font-bold text-merah" : undefined}>
            {b.teks}
          </li>
        ))}
      </ul>
    </Pesan>
  );
}
