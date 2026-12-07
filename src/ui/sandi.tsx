"use client";
/**
 * Kolom kata sandi dengan tombol lihat/sembunyikan (target sentuh 44×44 px, ikon SVG garis).
 * Memakai gaya dasar `GAYA_ISIAN` sehingga seragam dengan `<Isian>` lainnya.
 */
import { useState, type ComponentProps } from "react";
import { GAYA_ISIAN } from "./dasar";

export function IsianSandi({ className, ...p }: Omit<ComponentProps<"input">, "type">) {
  const [tampil, setTampil] = useState(false);
  return (
    <div className="relative flex items-center">
      <input
        {...p}
        type={tampil ? "text" : "password"}
        className={`${GAYA_ISIAN} pr-14${className ? ` ${className}` : ""}`}
      />
      <button
        type="button"
        onClick={() => setTampil((v) => !v)}
        aria-label={tampil ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
        aria-pressed={tampil}
        className="absolute right-1.5 inline-flex h-11 w-11 items-center justify-center rounded-xl text-redup hover:bg-latar hover:text-tinta"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {tampil ? (
            <>
              <path d="M3 3l18 18" />
              <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
              <path d="M9.9 5.1A10.4 10.4 0 0 1 12 5c5 0 9.3 3.1 11 7a11.7 11.7 0 0 1-3.3 4.3" />
              <path d="M6.6 6.6A11.8 11.8 0 0 0 1 12c1.7 3.9 6 7 11 7a10.6 10.6 0 0 0 4-.8" />
            </>
          ) : (
            <>
              <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
