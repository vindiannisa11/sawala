"use client";
/**
 * Satu-satunya stepper (§4.3 butir 4): tombol −/+ yang mengapit isian bilangan bulat yang tetap bisa diketik (jumlah
 * pekerja, pergeseran hari). Bilangan negatif diterima bila `min` di bawah 0. Tanpa `nilai` komponen mengatur
 * keadaannya sendiri (mulai dari `awal`); dengan `nilai` + `onUbah` nilainya dikendalikan pemanggil.
 */
import { useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

function batasi(n: number, min: number, maks: number) {
  return Math.min(maks, Math.max(min, n));
}

export function Penghitung({
  name,
  judul,
  awal = 0,
  nilai,
  min = 0,
  maks = 999,
  langkah = 1,
  onUbah,
  bantuan,
  labelKurang = "Kurangi",
  labelTambah = "Tambah",
}: {
  name: string;
  judul: ReactNode;
  awal?: number;
  /** Nilai terkendali; pemanggil memperbaruinya lewat `onUbah`. */
  nilai?: number;
  min?: number;
  maks?: number;
  langkah?: number;
  onUbah?: (n: number) => void;
  bantuan?: ReactNode;
  /** `aria-label` tombol −/+, mis. "Kurangi satu hari". */
  labelKurang?: string;
  labelTambah?: string;
}) {
  const negatif = min < 0;
  const [teks, setTeks] = useState(String(nilai ?? awal));
  const [nilaiLalu, setNilaiLalu] = useState(nilai);
  // Nilai terkendali berubah dari luar (mis. disetel ulang sesudah simpan): isian mengikutinya.
  if (nilai !== nilaiLalu) {
    setNilaiLalu(nilai);
    if (nilai !== undefined && String(nilai) !== teks) setTeks(String(nilai));
  }
  const t = teks.trim();
  const n = (negatif ? /^-?\d+$/ : /^\d+$/).test(t) ? Number(t) : null;
  const setel = (baru: number) => {
    const b = batasi(baru, min, maks);
    setTeks(String(b));
    onUbah?.(b);
  };
  const tombol =
    "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-rangka bg-white text-2xl font-bold text-tinta not-disabled:hover:bg-latar disabled:cursor-not-allowed disabled:opacity-60";
  const dasar = n ?? (min > 0 ? min : Math.min(Math.max(0, min), maks));
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-base font-bold">{judul}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={tombol} aria-label={labelKurang} disabled={dasar <= min} onClick={() => setel(dasar - langkah)}>
          −
        </button>
        <input
          name={name}
          type="text"
          inputMode={negatif ? "text" : "numeric"}
          autoComplete="off"
          value={teks}
          aria-label={typeof judul === "string" ? judul : undefined}
          onChange={(e) => {
            const v = e.target.value.replace(negatif ? /[^\d-]|(?!^)-/g : /[^\d]/g, "");
            setTeks(v);
            if (/^-?\d+$/.test(v)) onUbah?.(batasi(Number(v), min, maks));
          }}
          onBlur={() => setel(dasar)}
          onKeyDown={(e) => {
            // Enter memicu kiriman implisit yang membaca isian DOM saat itu juga: normalkan dulu ("-", kosong, di luar
            // batas) secara sinkron agar yang terkirim sama dengan yang tampil dan pemanggil sempat menonaktifkan kirim.
            if (e.key === "Enter") flushSync(() => setel(dasar));
          }}
          className="num h-12 w-20 rounded-xl border-2 border-rangka bg-white text-center text-xl font-extrabold text-tinta focus:border-hijau"
        />
        <button type="button" className={tombol} aria-label={labelTambah} disabled={dasar >= maks} onClick={() => setel(dasar + langkah)}>
          +
        </button>
      </div>
      {bantuan && <span className="text-[13px] text-redup">{bantuan}</span>}
    </div>
  );
}
