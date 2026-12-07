"use client";
/**
 * Penghitung −/+ yang mengapit isian angka yang tetap bisa diketik (misalnya jumlah pekerja, §7.2).
 */
import { useState, type ReactNode } from "react";

function batasi(n: number, min: number, maks: number) {
  return Math.min(maks, Math.max(min, n));
}

export function Penghitung({
  name,
  judul,
  awal = 0,
  min = 0,
  maks = 999,
  langkah = 1,
  onUbah,
  bantuan,
}: {
  name: string;
  judul: ReactNode;
  awal?: number;
  min?: number;
  maks?: number;
  langkah?: number;
  onUbah?: (n: number) => void;
  bantuan?: ReactNode;
}) {
  const [teks, setTeks] = useState(String(awal));
  const n = /^\d+$/.test(teks.trim()) ? Number(teks.trim()) : null;
  const setel = (baru: number) => {
    const b = batasi(baru, min, maks);
    setTeks(String(b));
    onUbah?.(b);
  };
  const tombol =
    "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-rangka bg-white text-2xl font-bold text-tinta hover:bg-latar disabled:opacity-40";
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-base font-bold">{judul}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={tombol} aria-label="Kurangi" disabled={(n ?? min) <= min} onClick={() => setel((n ?? min) - langkah)}>
          −
        </button>
        <input
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={teks}
          aria-label={typeof judul === "string" ? judul : undefined}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d]/g, "");
            setTeks(v);
            if (v !== "") onUbah?.(batasi(Number(v), min, maks));
          }}
          onBlur={() => setel(n ?? min)}
          className="num h-12 w-20 rounded-xl border-2 border-rangka bg-white text-center text-xl font-extrabold text-tinta focus:border-hijau"
        />
        <button type="button" className={tombol} aria-label="Tambah" disabled={(n ?? min) >= maks} onClick={() => setel((n ?? min) + langkah)}>
          +
        </button>
      </div>
      {bantuan && <span className="text-[13px] text-redup">{bantuan}</span>}
    </div>
  );
}
