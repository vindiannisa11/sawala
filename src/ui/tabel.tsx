/**
 * Tabel data satu anatomi (§4.7) untuk semua tabel di luar grafik. Kembaran tabel grafik tetap `TabelGrafik` (§7.3).
 *
 * Kelas sel ditaruh langsung pada tiap sel (bukan varian turunan `[&_td]:`), supaya kelas tambahan seperti `pl-5`
 * pada baris anak tetap menang. Dua kepadatan: `lapang` (5 kolom atau kurang, tabel ringkasan utama) dan `padat`
 * (6 kolom lebih, tabel pendamping).
 *
 * Contoh:
 * ```tsx
 * <Tabel judul="Anggaran per kategori">
 *   <thead><tr className={TR_KEPALA}><th scope="col" className={SEL}>Kategori</th><th scope="col" className={SEL_ANGKA}>Sisa</th></tr></thead>
 *   <tbody><tr className={TR_BARIS}><th scope="row" className={SEL_LABEL}>Pupuk</th><td className={SEL_ANGKA}>Rp 800.000</td></tr></tbody>
 * </Tabel>
 * ```
 */
import type { ReactNode } from "react";
import { WadahGulirTabel } from "./tabel-gulir";

export type Kepadatan = "lapang" | "padat";

/** Jarak sel per kepadatan. */
export const JARAK_SEL: Record<Kepadatan, string> = { lapang: "px-3 py-2", padat: "px-2 py-1.5" };

/** Sel teks rata kiri (lapang). Kepala kolom `th scope="col"` ditebalkan oleh `TR_KEPALA`. */
export const SEL = `${JARAK_SEL.lapang} text-left`;
/** Sel angka: `.num` rata kanan tanpa patah baris; kepala kolom angka juga memakai kelas ini. */
export const SEL_ANGKA = `${JARAK_SEL.lapang} num text-right whitespace-nowrap`;
/** Kepala baris `th scope="row"`: kolom pertama, `font-semibold`. */
export const SEL_LABEL = `${SEL} font-semibold`;

/** Sel padat (tabel 6 kolom lebih atau tabel pendamping). */
export const SEL_PADAT = `${JARAK_SEL.padat} text-left`;
export const SEL_ANGKA_PADAT = `${JARAK_SEL.padat} num text-right whitespace-nowrap`;
export const SEL_LABEL_PADAT = `${SEL_PADAT} font-semibold`;

/** Kelas sel menurut kepadatan, untuk tabel yang kepadatannya dipilih pemanggil. */
export function kelasSel(kepadatan: Kepadatan = "lapang", jenis: "teks" | "angka" | "label" = "teks") {
  const dasar = jenis === "angka" ? `${JARAK_SEL[kepadatan]} num text-right whitespace-nowrap` : `${JARAK_SEL[kepadatan]} text-left`;
  return jenis === "label" ? `${dasar} font-semibold` : dasar;
}

/** Kolom pertama yang tetap terlihat saat tabel lebar digulir (§3.4): di atas sel lain (`z-10`), berlatar kartu. */
export const KOLOM_LENGKET = "sticky left-0 z-10 bg-kartu";

/** Baris kepala: garis rangka di bawah, kepala kolom tebal. */
export const TR_KEPALA = "border-b-2 border-rangka font-bold";
/** Baris isi: garis tipis di bawah. */
export const TR_BARIS = "border-b border-garis";
/** Baris jumlah di `<tfoot>`: garis rangka di atas, huruf `extrabold`. */
export const TR_JUMLAH = "border-t-2 border-rangka font-extrabold";
/** Baris golongan: latar `latar`, kepala `th scope="rowgroup"` `font-extrabold`; baris anaknya memberi `pl-5` pada sel pertama. */
export const TR_GOLONGAN = "border-b border-garis bg-latar font-extrabold";
/** Sel pertama baris anak di bawah golongan. */
export const SEL_ANAK = "pl-5";

/** Keadaan sel (§4.7). */
export const SEL_NIHIL = "text-redup";
export const SEL_MINUS = "text-merah";
export const SEL_TERPILIH = "bg-latar";
/** Sub-baris di dalam sel (*≈ 3 kemasan*). */
export const SUB_SEL = "block text-xs font-normal text-redup";

/** Nilai belum ada (§9): `—` dengan teks pembaca layar *belum ada data*. */
export function BelumAda() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">belum ada data</span>
    </>
  );
}

/**
 * Wadah tabel: `div.overflow-x-auto` berisi `<table class="w-full border-collapse text-sm">` dengan `<caption>` khusus
 * pembaca layar. Isi (`thead`, `tbody`, `tfoot`) dari pemanggil dengan kelas di atas. `lebar` (tabel yang bisa meluap
 * di HP: 7 kolom lebih, atau 5 kolom lebih yang belum punya rupa HP, §3.4 butir 2): wadah memudarkan tepi kanan selama
 * masih ada kolom di kanan (`WadahGulirTabel`). Tabel 4 kolom atau kurang tidak memakainya.
 *
 * `hp` (tabel 5 kolom lebih, §3.5 butir 2): rupa HP berisi data yang sama (kartu atau daftar). Di bawah `lg` hanya rupa
 * itu yang tampil (`lg:hidden print:hidden`); tabelnya tampil dari `lg` dan saat dicetak (`hidden lg:block print:block`).
 * `className` tetap untuk wadah tabel.
 */
export function Tabel({
  judul,
  children,
  className,
  lebar = false,
  hp,
}: {
  judul: ReactNode;
  children: ReactNode;
  className?: string;
  lebar?: boolean;
  hp?: ReactNode;
}) {
  const isi = (
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">{judul}</caption>
      {children}
    </table>
  );
  const kelas = hp ? `hidden lg:block print:block${className ? ` ${className}` : ""}` : className;
  const wadah = lebar ? (
    <WadahGulirTabel className={kelas}>{isi}</WadahGulirTabel>
  ) : (
    <div className={kelas ? `overflow-x-auto ${kelas}` : "overflow-x-auto"}>{isi}</div>
  );
  if (!hp) return wadah;
  return (
    <>
      <div className="lg:hidden print:hidden">{hp}</div>
      {wadah}
    </>
  );
}

/**
 * Nilai sel atau rincian (§9 butir 9): teks `—` (mis. `formatRupiah(null)`) dirender sebagai `BelumAda`, sehingga tanda
 * pisah selalu disertai *belum ada data* untuk pembaca layar. Nilai lain apa adanya.
 */
export function nilaiAtauBelumAda(nilai: ReactNode): ReactNode {
  return nilai === "—" ? <BelumAda /> : nilai;
}
