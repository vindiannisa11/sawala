"use client";
/**
 * Isian rupiah dan desimal untuk HP (Tahap 2 §5): type="text" dengan papan angka, dan gema hasil urai di bawahnya
 * ("Rp 1.250.000", "Terisi: 1,5 kg") agar salah tafsir langsung terlihat. Penguraian memakai src/inti/angka.ts, sama
 * dengan server.
 */
import { useState, type ReactNode } from "react";
import { formatAngka, formatRupiah, uraiDesimal, uraiRupiah } from "@/inti/angka";
import { Isian, Label } from "./dasar";

type DasarIsianAngka = {
  name: string;
  judul: ReactNode;
  /** Nilai awal (teks apa adanya). */
  awal?: string;
  /** Keterangan tambahan sesudah gema. */
  bantuan?: ReactNode;
  wajib?: boolean;
  /** Isian boleh dikosongkan (disimpan sebagai belum diisi). */
  bolehKosong?: boolean;
  placeholder?: string;
  /** Isian besar (misalnya "Jumlah dibayar"): tinggi 56 px, huruf 24 px tebal. */
  besar?: boolean;
  /** Dipanggil setiap ketikan dengan nilai terurai (null bila kosong atau tak terbaca). */
  onNilai?: (n: number | null) => void;
  id?: string;
  disabled?: boolean;
};

const GAYA_BESAR = "min-h-14 border-2 text-2xl font-extrabold num";

function gabungBantuan(gema: ReactNode, bantuan?: ReactNode) {
  return bantuan ? (
    <>
      {gema} · {bantuan}
    </>
  ) : (
    gema
  );
}

/** Isian rupiah bulat. Gema: "Rp 1.250.000". */
export function IsianRupiah({ name, judul, awal = "", bantuan, wajib, bolehKosong, placeholder, besar, onNilai, id, disabled }: DasarIsianAngka) {
  const [teks, setTeks] = useState(awal);
  const n = uraiRupiah(teks);
  const kosong = teks.trim() === "";
  const gema = kosong ? (bolehKosong ? "Kosong: belum diisi." : "Isi angka rupiah bulat, misalnya 25.000.") : n === null ? "Isi angka rupiah bulat, misalnya 25.000." : formatRupiah(n);
  return (
    <Label judul={judul} wajib={wajib ?? !bolehKosong} bantuan={gabungBantuan(<span className={n === null && !kosong ? "text-merah" : undefined}>{gema}</span>, bantuan)}>
      <Isian
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="next"
        placeholder={placeholder}
        required={wajib ?? !bolehKosong}
        disabled={disabled}
        defaultValue={awal}
        className={besar ? GAYA_BESAR : "num"}
        onChange={(e) => {
          setTeks(e.target.value);
          onNilai?.(uraiRupiah(e.target.value));
        }}
      />
    </Label>
  );
}

/**
 * Gema hasil urai isian desimal: "Terisi: 1,5 kg" (temuan walkthrough S-4: awalan "=" janggal di bawah isian yang
 * angkanya sama; kata "Terisi" tetap menunjukkan cara angka itu dibaca, misalnya "1.5" → 15).
 */
export function teksGemaDesimal(n: number, satuan?: string | null): string {
  return `Terisi: ${formatAngka(n, 3)}${satuan ? ` ${satuan}` : ""}`;
}

/** Isian bilangan desimal (koma = desimal). Gema: "Terisi: 1,5 kg". */
export function IsianDesimal({ name, judul, awal = "", bantuan, wajib, bolehKosong, placeholder, besar, onNilai, id, disabled, satuan }: DasarIsianAngka & { satuan?: string }) {
  const [teks, setTeks] = useState(awal);
  const n = uraiDesimal(teks);
  const kosong = teks.trim() === "";
  const gema = kosong
    ? bolehKosong
      ? "Kosong: belum diisi."
      : "Isi angka, misalnya 1,5."
    : n === null
      ? "Isi angka, misalnya 1,5."
      : teksGemaDesimal(n, satuan);
  return (
    <Label judul={judul} wajib={wajib ?? !bolehKosong} bantuan={gabungBantuan(<span className={n === null && !kosong ? "text-merah" : undefined}>{gema}</span>, bantuan)}>
      <Isian
        id={id}
        name={name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="next"
        placeholder={placeholder}
        required={wajib ?? !bolehKosong}
        disabled={disabled}
        defaultValue={awal}
        className={besar ? GAYA_BESAR : "num"}
        onChange={(e) => {
          setTeks(e.target.value);
          onNilai?.(uraiDesimal(e.target.value));
        }}
      />
    </Label>
  );
}
