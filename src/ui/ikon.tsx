/**
 * Ikon garis 24 px (goresan 2, ujung bulat) untuk menu bawah dan tanda jenis catatan. Hiasan saja (`aria-hidden`):
 * label teks selalu ada di sampingnya atau sebagai teks khusus pembaca layar.
 */
import type { ReactNode } from "react";

export type NamaIkon =
  | "hari-ini"
  | "catatan"
  | "stok"
  | "jadwal"
  | "lainnya"
  | "laporan"
  | "pengaturan"
  | "kegiatan"
  | "belanja"
  | "pribadi"
  | "penjualan";

const JALUR: Record<NamaIkon, ReactNode> = {
  "hari-ini": (
    <>
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6 10v10h4.5v-5.5h3V20H18V10" />
    </>
  ),
  catatan: (
    <>
      <path d="M8 4.5h8a2 2 0 0 1 2 2V19a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6.5a2 2 0 0 1 2-2Z" />
      <path d="M9.5 9.5h5M9.5 13h5M9.5 16.5h3" />
    </>
  ),
  stok: (
    <>
      <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" />
      <path d="M4 8l8 4.5L20 8M12 12.5v8" />
    </>
  ),
  jadwal: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  lainnya: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </>
  ),
  laporan: (
    <>
      <path d="M4 19.5h16" />
      <rect x="5.5" y="11" width="3.2" height="8.5" rx="0.8" />
      <rect x="10.4" y="5.5" width="3.2" height="14" rx="0.8" />
      <rect x="15.3" y="8.5" width="3.2" height="11" rx="0.8" />
    </>
  ),
  pengaturan: (
    <>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  kegiatan: (
    <>
      <path d="M12 20v-8" />
      <path d="M12 12c0-3.5-2.5-6-7-6 0 4 2.5 6.5 7 6Z" />
      <path d="M12 14.5c0-3 2.2-5 6.5-5 0 3.5-2.2 5.5-6.5 5Z" />
    </>
  ),
  belanja: (
    <>
      <path d="M3.5 5h2.2l2 10.5h9.6l1.9-7.5H7" />
      <circle cx="9.5" cy="19" r="1.3" />
      <circle cx="16.5" cy="19" r="1.3" />
    </>
  ),
  pribadi: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.6-3.8 3.3-6 7-6s6.4 2.2 7 6" />
    </>
  ),
  penjualan: (
    <>
      <path d="M12 4v16M6 20h12" />
      <path d="M5 7.5h14" />
      <path d="M5 7.5 2.8 13a2.6 2.6 0 0 0 4.4 0L5 7.5ZM19 7.5 16.8 13a2.6 2.6 0 0 0 4.4 0L19 7.5Z" />
    </>
  ),
};

export function Ikon({ nama, ukuran = 24, className }: { nama: NamaIkon; ukuran?: number; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={ukuran} height={ukuran} className={className ? `shrink-0 ${className}` : "shrink-0"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {JALUR[nama]}
    </svg>
  );
}

const IKON_TANDA = { KEG: "kegiatan", BLJ: "belanja", PRB: "pribadi", JUAL: "penjualan" } as const;
const NAMA_TANDA = { KEG: "Kegiatan", BLJ: "Belanja", PRB: "Belanja pribadi", JUAL: "Penjualan" } as const;

export type KodeTanda = keyof typeof IKON_TANDA;

/** Warna latar lembut dan warna garis ikon jenis catatan; dipakai seragam di Hari ini, Catatan, dan Kasbon. */
export const GAYA_TANDA: Record<KodeTanda, string> = {
  KEG: "border-2 border-rangka bg-hijau-muda text-hijau-teks",
  BLJ: "border-2 border-rangka bg-info-muda text-info-teks",
  PRB: "border-2 border-rangka bg-oker-muda text-oker-teks",
  JUAL: "border-2 border-rangka bg-netral-muda text-netral-teks",
};

/** Tanda jenis catatan sebagai ikon; kode lamanya (KEG, BLJ, PRB, JUAL) tetap ada sebagai teks pembaca layar. */
export function IkonTanda({ tanda, ukuran = 22 }: { tanda: KodeTanda; ukuran?: number }) {
  return (
    <>
      <Ikon nama={IKON_TANDA[tanda]} ukuran={ukuran} />
      <span className="sr-only" title={NAMA_TANDA[tanda]}>
        {tanda}
      </span>
    </>
  );
}

/** Panah kanan (›) penanda baris tautan yang bisa diketuk. */
export function IkonPanah({ className = "flex-none text-redup" }: { className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Panah bawah (▾) penanda bagian `<details>` yang bisa dibuka/tutup (putar dengan `group-open:rotate-180`). */
export function IkonBuka({ className = "flex-none text-tinta transition-transform group-open:rotate-180" }: { className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
