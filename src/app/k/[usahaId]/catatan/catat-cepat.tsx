"use client";
import { useState } from "react";
import { Tombol } from "@/ui/dasar";
import { BarisMenu, DaftarMenu } from "@/ui/baris-menu";
import { NADA_TANDA, type KodeTanda, type NamaIkon } from "@/ui/ikon";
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
        <DaftarMenu bingkai={false}>
          {pilihan.map((p) => (
            <BarisMenu key={p.href} rapat judul={p.judul} ringkas={p.keterangan} href={p.href} ikon={p.ikon} nada={NADA_TANDA[p.tanda]} onClick={() => setBuka(false)} />
          ))}
        </DaftarMenu>
      </Lembar>
    </>
  );
}
