/**
 * Kontrol saringan konteks (§3.3 butir 5): keping saringan, kontrol bersegmen, dan sakelar tautan. Satu sumber untuk
 * Catatan, Buku › Transaksi, Jadwal, Timeline, pemilih musim Laporan, saringan pos Anggaran di Pengaturan, dan segmen
 * radio formulir belanja. Komponen tanpa status: bisa dipakai komponen server maupun klien.
 *
 * Warna aktif menurut prinsip 4: keping, segmen tautan, dan sakelar menandai *apa yang ditampilkan* (`bg-tinta`, sakelar
 * `bg-hijau` sebagai keadaan nyala); segmen radio menandai *nilai formulir* (`bg-hijau`). Tanpa bayangan.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { NavGulir } from "./gulir-aktif";

// ---------------------------------------------------------------------------
// Keping saringan
// ---------------------------------------------------------------------------

/**
 * Satu keping tautan saringan: `min-h-11 rounded-full border-2 border-rangka px-4 text-sm`, aktif `bg-tinta font-bold
 * text-white` dengan `aria-current="page"`. `sub`: label status sekunder (mis. *Ditutup*, *Sementara* di pemilih musim).
 * `scroll={false}` untuk pemilih yang tetap di halaman yang sama (posisi gulir tetap).
 */
export function KepingSaring({ href, aktif, scroll, sub, children }: { href: string; aktif: boolean; scroll?: boolean; sub?: ReactNode; children: ReactNode }) {
  return (
    <Link
      href={href}
      scroll={scroll}
      aria-current={aktif ? "page" : undefined}
      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full border-2 border-rangka px-4 text-sm no-underline ${
        aktif ? "bg-tinta font-bold text-white" : "bg-white font-semibold text-tinta hover:bg-latar"
      }`}
    >
      {sub ? (
        <>
          <span>{children}</span>
          <span className={`text-xs font-semibold ${aktif ? "text-white/85" : "text-redup"}`}>{sub}</span>
        </>
      ) : (
        children
      )}
    </Link>
  );
}

/**
 * Baris keping saringan. Keping aktif digulir ke dalam layar (`NavGulir`), tidak dicetak.
 * - Tanpa `judul`: baris `.gulir-keping` selebar layar di HP (tepi memudar lewat CSS), membungkus dari `sm`.
 * - Dengan `judul` (mis. *Pos*, *Tanggal untuk*): label `text-sm font-bold text-redup` di kiri dan strip bergulir
 *   `NavGulir pudar` di kanannya.
 */
export function BarisKepingSaring({ label, kunci, judul, children }: { label: string; kunci: string | null; judul?: ReactNode; children: ReactNode }) {
  if (judul == null) {
    return (
      <NavGulir label={label} kunci={kunci} className="gulir-keping -mx-4 flex gap-2 px-4 print:hidden sm:mx-0 sm:flex-wrap sm:px-0">
        {children}
      </NavGulir>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-2 print:hidden">
      <span className="shrink-0 text-sm font-bold text-redup">{judul}</span>
      <NavGulir label={label} kunci={kunci} pudar className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </NavGulir>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kontrol bersegmen
// ---------------------------------------------------------------------------

const GAYA_WADAH_SEGMEN = "flex gap-1 rounded-tombol border-2 border-rangka bg-white p-1";
const GAYA_BUTIR_SEGMEN = "flex min-h-11 items-center justify-center rounded-dalam px-1 text-center text-base leading-tight";

/** Segmen tautan untuk rentang yang ditampilkan (Catatan: *Hari ini*, *7 hari*, ...): wadah `<nav>`. */
export function SegmenTautan({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className={GAYA_WADAH_SEGMEN}>
      {children}
    </nav>
  );
}

/** Satu butir segmen tautan; aktif `bg-tinta font-extrabold text-white` dengan `aria-current`. */
export function ButirSegmen({ href, aktif, children }: { href: string; aktif: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={aktif ? "true" : undefined}
      className={`${GAYA_BUTIR_SEGMEN} flex-1 no-underline ${aktif ? "bg-tinta font-extrabold text-white" : "font-bold text-tinta hover:bg-latar"}`}
    >
      {children}
    </Link>
  );
}

/**
 * Segmen radio untuk nilai formulir (`<fieldset>` + radio `sr-only`), terkendali lewat `nilai` + `onPilih`. Terpilih
 * `bg-hijau text-white`; tinggi dan ukuran huruf sama dengan segmen tautan.
 */
export function SegmenRadio({
  legenda,
  name,
  nilai,
  opsi,
  onPilih,
}: {
  legenda: string;
  name: string;
  nilai: string;
  opsi: readonly { nilai: string; label: ReactNode }[];
  onPilih: (v: string) => void;
}) {
  return (
    <fieldset className={GAYA_WADAH_SEGMEN}>
      <legend className="sr-only">{legenda}</legend>
      {opsi.map((o) => (
        <label key={o.nilai} className="flex-1 cursor-pointer">
          <input type="radio" name={name} value={o.nilai} checked={nilai === o.nilai} onChange={() => onPilih(o.nilai)} className="peer sr-only" />
          <span
            className={`${GAYA_BUTIR_SEGMEN} font-bold text-tinta hover:bg-latar peer-checked:bg-hijau peer-checked:text-white peer-checked:hover:bg-hijau-tua peer-focus-visible:ring-[3px] peer-focus-visible:ring-fokus`}
          >
            {o.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Sakelar tautan
// ---------------------------------------------------------------------------

/**
 * Sakelar berupa tautan (`role="switch"`, `aria-checked`): lintasan `h-7 w-12 rounded-full border-2 border-rangka`
 * (`bg-hijau` nyala, `bg-netral-muda` mati) dan knop `h-5 w-5` putih, lalu labelnya. Mengetuknya membuka `href`
 * (keadaan sebaliknya di query string), jadi tetap berfungsi tanpa JavaScript.
 */
export function SakelarTautan({ href, nyala, children }: { href: string; nyala: boolean; children: ReactNode }) {
  return (
    <Link href={href} role="switch" aria-checked={nyala} className="flex min-h-11 items-center gap-3 self-start rounded-xl px-1 text-base font-semibold text-tinta no-underline">
      <span className={`relative h-7 w-12 shrink-0 rounded-full border-2 border-rangka transition-colors ${nyala ? "bg-hijau" : "bg-netral-muda"}`} aria-hidden>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full border-2 border-rangka bg-white transition-all ${nyala ? "left-[22px]" : "left-0.5"}`} />
      </span>
      {children}
    </Link>
  );
}
