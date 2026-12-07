"use client";
/**
 * Isian rupiah dan desimal untuk HP (Tahap 2 §5): type="text" dengan papan angka, dan gema hasil urai di bawahnya
 * ("Rp 1.250.000", "Terisi: 1,5 kg") agar salah tafsir langsung terlihat. Penguraian memakai src/inti/angka.ts, sama
 * dengan server.
 */
import { useState, type ReactNode } from "react";
import { formatAngka, formatRupiah, uraiDesimal, uraiRupiah } from "@/inti/angka";
import { Isian, Label } from "./dasar";
import { useGalatIsian } from "./galat-isian";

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
  /**
   * Galat isian ini dari server atau pemeriksaan formulir (§5.5): menggantikan gema dan bantuan dengan kalimat merah yang
   * menyebut cara memperbaikinya, dan memasang `aria-invalid` + `aria-describedby` pada isian.
   */
  galat?: ReactNode;
};

const GAYA_BESAR = "min-h-14 border-2 text-2xl font-extrabold num";

/**
 * Gema lalu bantuan sebagai kalimat berikutnya, tanpa pemisah (§4.3, §9): gema yang belum berakhir titik ("Rp 25.000",
 * "Terisi: 1,5 kg") diberi titik.
 */
function gabungBantuan(gema: string, bantuan?: ReactNode) {
  if (!bantuan) return gema;
  return (
    <>
      {gema.endsWith(".") ? gema : `${gema}.`} {bantuan}
    </>
  );
}

/** Isian rupiah bulat. Gema: "Rp 1.250.000". */
export function IsianRupiah({ name, judul, awal = "", bantuan, wajib, bolehKosong, placeholder, besar, onNilai, id, disabled, galat }: DasarIsianAngka) {
  const [teks, setTeks] = useState(awal);
  const { galat: galatForm, idGalat } = useGalatIsian(name);
  const n = uraiRupiah(teks);
  const kosong = teks.trim() === "";
  const gema = kosong ? (bolehKosong ? "Kosong: belum diisi." : "Isi angka rupiah bulat, misalnya 25.000.") : n === null ? "Isi angka rupiah bulat, misalnya 25.000." : formatRupiah(n);
  // Teks yang tak terbaca sebagai angka adalah galat isian (§5.5): gemanya sudah menyebut cara memperbaikinya.
  const galatTampil = galat ?? (n === null && !kosong ? gema : galatForm);
  return (
    <Label judul={judul} wajib={wajib ?? !bolehKosong} bantuan={gabungBantuan(gema, bantuan)} galat={galatTampil} idGalat={idGalat}>
      <Isian
        id={id}
        idGalat={galatTampil ? idGalat : undefined}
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
export function IsianDesimal({ name, judul, awal = "", bantuan, wajib, bolehKosong, placeholder, besar, onNilai, id, disabled, satuan, galat }: DasarIsianAngka & { satuan?: string }) {
  const [teks, setTeks] = useState(awal);
  const { galat: galatForm, idGalat } = useGalatIsian(name);
  const n = uraiDesimal(teks);
  const kosong = teks.trim() === "";
  const gema = kosong
    ? bolehKosong
      ? "Kosong: belum diisi."
      : "Isi angka, misalnya 1,5."
    : n === null
      ? "Isi angka, misalnya 1,5."
      : teksGemaDesimal(n, satuan);
  const galatTampil = galat ?? (n === null && !kosong ? gema : galatForm);
  return (
    <Label judul={judul} wajib={wajib ?? !bolehKosong} bantuan={gabungBantuan(gema, bantuan)} galat={galatTampil} idGalat={idGalat}>
      <Isian
        id={id}
        idGalat={galatTampil ? idGalat : undefined}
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
