"use client";
/**
 * Pemilih Porsi HOK bersama (`½`, `1`, `2`, `Lainnya` + isian desimal opsional). Dipakai Catat/Ubah kegiatan dan lembar
 * Tandai selesai agar isian tenaga kerja seragam (§4.5).
 */
import { useState } from "react";
import { PORSI_HOK_LAZIM } from "@/inti/catat/kegiatan/skema";
import { uraiDesimal } from "@/inti/angka";
import { IsianDesimal } from "./angka";
import { PilihanTombol, type OpsiTombol } from "./pilihan";

/** Pilihan cepat Porsi HOK: nilai memakai koma desimal agar cocok dengan pengurai angka Indonesia. */
export const OPSI_PORSI_HOK: OpsiTombol[] = [
  { nilai: "0,5", label: "½" },
  { nilai: "1", label: "1" },
  { nilai: "2", label: "2" },
  { nilai: "lain", label: "Lainnya" },
];

export function pilihanPorsiAwal(teksAngka: string): { pilih: string; lain: string } {
  if (!teksAngka) return { pilih: "1", lain: "" };
  const n = uraiDesimal(teksAngka);
  if (n === 0.5) return { pilih: "0,5", lain: "" };
  if (n === 1) return { pilih: "1", lain: "" };
  if (n === 2) return { pilih: "2", lain: "" };
  return { pilih: "lain", lain: teksAngka };
}

export function PilihanPorsiHok({
  nilaiAwal = "1",
  onPorsiUbah,
  bantuanPilihan,
  placeholderLain = "Misalnya 1,5",
}: {
  /** Teks angka awal ("0,5", "1", "2", "1,5", atau kosong → bawaan "1"). */
  nilaiAwal?: string;
  onPorsiUbah?: (teks: string) => void;
  bantuanPilihan?: string;
  placeholderLain?: string;
}) {
  const awal = pilihanPorsiAwal(nilaiAwal);
  const [pilih, setPilih] = useState(awal.pilih);
  const [lain, setLain] = useState(awal.lain);
  const nLain = uraiDesimal(lain);

  return (
    <div className="flex flex-col gap-2">
      <PilihanTombol
        name="porsi_pilih"
        judul="Porsi HOK"
        opsi={OPSI_PORSI_HOK}
        nilai={pilih}
        onPilih={(v) => {
          setPilih(v);
          onPorsiUbah?.(v === "lain" ? lain : v);
        }}
        bantuan={pilih !== "lain" ? bantuanPilihan : undefined}
      />
      {pilih === "lain" ? (
        <IsianDesimal
          name="porsi_hok"
          judul="Porsi HOK lainnya"
          awal={awal.lain}
          placeholder={placeholderLain}
          onNilai={(n) => {
            const teks = n == null ? "" : String(n).replace(".", ",");
            setLain(teks);
            onPorsiUbah?.(teks);
          }}
          bantuan={nLain !== null && nLain > PORSI_HOK_LAZIM ? `Lebih dari ${PORSI_HOK_LAZIM}: periksa lagi.` : bantuanPilihan}
        />
      ) : (
        <input type="hidden" name="porsi_hok" value={pilih} />
      )}
    </div>
  );
}
