/**
 * Sistem ikon (§4.11): ikon garis 24 px (goresan 2, ujung bulat), 38 nama dengan satu makna per nama, `KotakIkon`
 * (kotak berbingkai bernada), tanda jenis catatan, `IkonKunci`, `IkonPanah`, dan `IkonBuka`. Hiasan saja
 * (`aria-hidden`): label teks selalu ada di sampingnya atau sebagai teks khusus pembaca layar. Berkas halaman tidak
 * menulis `<svg>` sendiri. Jalur ikon sama dengan bagian Ikon di `docs/DESIGN-SYSTEM.html`.
 *
 * Modul ini tidak mengimpor `dasar.tsx` (`Kosong` di sana mengimpor `KotakIkon` dari sini).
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
  | "penjualan"
  // Buku
  | "buku"
  | "kasbon"
  | "dana"
  | "hutang"
  | "aset"
  // Laporan
  | "tutup-buku"
  | "laba"
  | "bagi-hasil"
  | "anggaran"
  | "tenaga-kerja"
  | "harga-jual"
  | "kelayakan"
  // Budidaya
  | "lahan"
  | "timeline"
  | "pustaka"
  | "musim"
  // Pengaturan dan orang
  | "kebun"
  | "daftar"
  | "ambang"
  | "anggota"
  | "riwayat"
  | "akun"
  | "kunci"
  // Keadaan dan aksi
  | "kosong"
  | "cari"
  | "sinyal"
  | "tambah";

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
  kunci: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2" />,
  kasbon: <path d="M3 7h18v12H3zM3 11h18M16 15h2" />,
  dana: <path d="M12 3v18M17 7H9.5a3 3 0 000 6h5a3 3 0 010 6H7" />,
  hutang: <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />,
  buku: <path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H19v13H6.5A1.5 1.5 0 0 0 5 18.5v-13ZM5 18.5A1.5 1.5 0 0 0 6.5 20H19M9 8h6" />,
  aset: <path d="M14.5 6.5a4 4 0 0 0 4.9 4.9L11 19.8a2 2 0 0 1-2.8-2.8l8.4-8.4M17 4l-2.5 2.5" />,
  "tutup-buku": <path d="M5 4h14v16H5zM9 12l2 2 4-4" />,
  laba: <path d="M4 19l5-6 4 3 7-9M15 7h5v5" />,
  "bagi-hasil": <path d="M12 3v18M5 8h14M7 8l-3 6h6zM17 8l-3 6h6z" />,
  anggaran: <path d="M12 4a8 8 0 1 0 8 8h-8V4ZM15.5 3.6A8 8 0 0 1 20.4 8.5h-4.9V3.6Z" />,
  "tenaga-kerja": <path d="M9 7a3 3 0 106 0 3 3 0 00-6 0M5 21v-2a5 5 0 015-5h4a5 5 0 015 5v2" />,
  "harga-jual": <path d="M4 4h7l9 9-7 7-9-9V4ZM8 8v.1" />,
  kelayakan: <path d="M4 20h16M6 16l4-5 3 3 5-7" />,
  lahan: <path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2V6ZM9 4v14M15 6v14" />,
  timeline: <path d="M4 7h9M4 12h13M4 17h6M16 7v.1M20 12v.1M13 17v.1" />,
  pustaka: <path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2ZM12 6.5v13" />,
  anggota: <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.5 19c.4-3 2.5-5 5.5-5s5.1 2 5.5 5M16 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.7.7 2.8 2.3 3 4.7" />,
  musim: <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />,
  riwayat: <path d="M4 12a8 8 0 1 0 2.5-5.8M4 5v4h4M12 8v4.5l3 1.5" />,
  kebun: <path d="M3 20h18M6 20v-6l6-5 6 5v6M10 20v-4h4v4M12 9V4M12 4c2 0 3 1 3 2.5" />,
  daftar: <path d="M9 6h11M9 12h11M9 18h11M4.5 6v.1M4.5 12v.1M4.5 18v.1" />,
  ambang: <path d="M12 4 3 19.5h18L12 4ZM12 10v4.5M12 17v.1" />,
  akun: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.7-3.6 3.6-5.5 7.5-5.5s6.8 1.9 7.5 5.5" />,
  kosong: <path d="M4 13.5 6.5 5h11l2.5 8.5V19H4v-5.5ZM4 13.5h4.5a3.5 3.5 0 0 0 7 0H20" />,
  cari: <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20" />,
  sinyal: <path d="M4 19v-2M9 19v-5M14 19v-8M19 19V5M3 4l18 17" />,
  tambah: <path d="M12 5v14M5 12h14" />,
};

export function Ikon({ nama, ukuran = 24, className }: { nama: NamaIkon; ukuran?: number; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={ukuran} height={ukuran} className={className ? `shrink-0 ${className}` : "shrink-0"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {JALUR[nama]}
    </svg>
  );
}

/** Nada kotak ikon (§4.11): warna mengikuti makna, bukan selera per halaman. Empat pertama sama dengan `GAYA_TANDA`. */
export type NadaKotak = "hijau" | "info" | "oker" | "netral" | "merah" | "redup";

export const NADA_KOTAK: Record<NadaKotak, string> = {
  hijau: "bg-hijau-muda text-hijau-teks",
  info: "bg-info-muda text-info-teks",
  oker: "bg-oker-muda text-oker-teks",
  netral: "bg-netral-muda text-netral-teks",
  merah: "bg-merah-muda text-merah",
  redup: "bg-latar text-redup",
};

/**
 * Kotak ikon (§4.11): `40px` `rounded-xl` berbingkai `border-2 border-rangka` berisi `Ikon` `22px`; `kecil` menjadi
 * `32px` `rounded-dalam` berisi ikon `18px`. Dipakai baris menu berikon, judul kartu dan halaman, serta `Kosong`.
 */
export function KotakIkon({ nama, nada = "hijau", kecil = false, className }: { nama: NamaIkon; nada?: NadaKotak; kecil?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex flex-none items-center justify-center border-2 border-rangka ${kecil ? "h-8 w-8 rounded-dalam" : "h-10 w-10 rounded-xl"} ${NADA_KOTAK[nada]}${className ? ` ${className}` : ""}`}
    >
      <Ikon nama={nama} ukuran={kecil ? 18 : 22} />
    </span>
  );
}

/**
 * Tanda terkunci (§4.4, §4.10): ikon `kunci` `14px` untuk entri pada musim yang bukunya sudah ditutup. Tanpa `label`
 * hanya ikon dengan teks pembaca layar *Terkunci*; dengan `label` teks itu tampil di samping ikon (tidak diulang).
 */
export function IkonKunci({ label }: { label?: string }) {
  return (
    <span title="Musim sudah ditutup bukunya" className={`inline-flex items-center text-redup${label ? " gap-1 text-[13px] font-bold" : ""}`}>
      <Ikon nama="kunci" ukuran={14} />
      {label ? label : <span className="sr-only">Terkunci</span>}
    </span>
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

/** Nada `KotakIkon` dan nama ikon per jenis catatan, untuk baris menu yang mewakili jenis catatan (pilihan `+ Catat`). */
export const NADA_TANDA: Record<KodeTanda, NadaKotak> = { KEG: "hijau", BLJ: "info", PRB: "oker", JUAL: "netral" };
export const NAMA_IKON_TANDA: Record<KodeTanda, NamaIkon> = IKON_TANDA;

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

/** Centang `20×20` (`strokeWidth="2.4"`) di dalam tombol ikon bulat centang periksa (`TombolIkon ditekan`, §4.2). */
export function IkonCentang() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  );
}
