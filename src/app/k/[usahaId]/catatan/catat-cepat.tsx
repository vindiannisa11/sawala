"use client";
import Link from "next/link";
import { useState } from "react";
import { Tombol } from "@/ui/dasar";
import { GAYA_TANDA, Ikon, IkonPanah, type KodeTanda, type NamaIkon } from "@/ui/ikon";
import { Lembar } from "@/ui/lembar";

type PilihanCatat = {
  href: string;
  judul: string;
  keterangan: string;
  tanda: KodeTanda;
  ikon: NamaIkon;
};

/** Pintasan "+ Catat" di kepala halaman Catatan: membuka lembar pilihan jenis catatan baru. */
export function TombolCatatCepat({ usahaId, bolehPenjualan }: { usahaId: string; bolehPenjualan: boolean }) {
  const [buka, setBuka] = useState(false);
  const pilihan: PilihanCatat[] = [
    {
      href: `/k/${usahaId}/catatan/kegiatan`,
      judul: "Catat kegiatan",
      keterangan: "Pekerjaan lapangan, pekerja, dan pemakaian bahan",
      tanda: "KEG",
      ikon: "kegiatan",
    },
    {
      href: `/k/${usahaId}/catatan/belanja`,
      judul: "Catat belanja",
      keterangan: "Belanja kebun, upah, atau belanja pribadi",
      tanda: "BLJ",
      ikon: "belanja",
    },
    ...(bolehPenjualan
      ? [
          {
            href: `/k/${usahaId}/catatan/penjualan`,
            judul: "Catat penjualan",
            keterangan: "Hasil panen yang dijual: berat, harga, dan pembeli",
            tanda: "JUAL" as const,
            ikon: "penjualan" as const,
          },
        ]
      : []),
  ];

  return (
    <>
      <Tombol type="button" ukuran="padat" onClick={() => setBuka(true)}>
        + Catat
      </Tombol>
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul="Catat baru">
        <ul className="-mx-2 flex flex-col divide-y divide-garis">
          {pilihan.map((p) => (
            <li key={p.href}>
              <Link
                href={p.href}
                onClick={() => setBuka(false)}
                className="flex min-h-[72px] items-center gap-3 rounded-xl px-2 py-3 no-underline hover:bg-latar"
              >
                <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${GAYA_TANDA[p.tanda]}`}>
                  <Ikon nama={p.ikon} ukuran={20} />
                </span>
                <span className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="text-base font-extrabold text-tinta">{p.judul}</span>
                  <span className="text-[13px] leading-snug text-redup">{p.keterangan}</span>
                </span>
                <IkonPanah />
              </Link>
            </li>
          ))}
        </ul>
      </Lembar>
    </>
  );
}
