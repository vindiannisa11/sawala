/**
 * Wadah grafik (komponen server; catatan-grafik §2 "Wadah"): kartu → `<figure>` berisi judul, keterangan, legenda,
 * plot, ringkasan, lalu tabel "Lihat sebagai tabel". Tinggi kartu tumbuh mengikuti isi; tinggi tetap hanya pada plot.
 *
 * Kelas `grafik` mengaktifkan aturan F0 di globals.css (outline fokus tinta). Aturan `forced-colors` pada
 * `[data-tanda]`/`[data-jalur]` berlaku di mana pun, juga di luar kartu grafik.
 * `@container` dipasang di sini sehingga semua kelas `@max-sm:`/`@xl:` di dalamnya mengikuti lebar kartu, bukan
 * lebar layar (kartu bisa setengah lebar di laptop).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { IkonBuka } from "../ikon";
import { BukaSaatJangkar } from "../buka-jangkar";

/** Teks tautan kartu Dashboard ke halaman Laporan yang memuat grafik yang sama (catatan-layar §5.1, §6 no. 18). */
export const TEKS_LAPORAN_LENGKAP = "Laporan lengkap ›";

export function GrafikKartu({
  id,
  judul,
  keterangan,
  aksi,
  sisipan,
  legenda,
  ringkasan,
  tabel,
  tautan,
  lipat = false,
  children,
}: {
  /** Jangkar bagian (JANGKAR_DASHBOARD); null = tanpa id (pemanggil yang memasangnya). */
  id?: string | null;
  judul: ReactNode;
  keterangan?: ReactNode;
  /** Tindakan/tautan di kanan atas kepala kartu (mis. "Lahan ›"). */
  aksi?: ReactNode;
  /** Isi tambahan di bawah judul, sebelum legenda (mis. meter dari layar). */
  sisipan?: ReactNode;
  legenda?: ReactNode;
  ringkasan?: ReactNode;
  tabel?: ReactNode;
  /**
   * Tautan lanjutan di kaki kartu, sesudah tabel (Tahap 4: "Laporan lengkap ›" dari Dashboard). Pemanggil memberi href
   * hanya bila rutenya ada dan terbuka bagi penonton (S-10, W-2); null/tidak diberikan = tanpa elemen apa pun.
   */
  tautan?: { href: string; teks: string } | null;
  /**
   * Kartu lipat tertutup bawaan (§4.9; keputusan P-4: grafik Dashboard di luar dua grafik utama). Kartu menjadi
   * `<details>` ber-`id` sendiri, judul di `summary` dengan `IkonBuka`, isi di bawahnya. Lipatan terbuka saat cetak (§8).
   * Bila ber-`id`, `BukaSaatJangkar` membukanya saat pengguna mengikuti tautan `#id` (ubin, sorotan).
   */
  lipat?: boolean;
  children?: ReactNode;
}) {
  const kakiTautan = tautan && (
    <Link href={tautan.href} className="-mb-1.5 -mt-1 inline-flex min-h-11 items-center self-start border-t border-garis pt-1 text-sm font-bold text-hijau-teks no-underline hover:underline print:hidden">
      {tautan.teks}
    </Link>
  );
  if (lipat) {
    return (
      <details id={id ?? undefined} className="grafik @container group min-w-0 rounded-kartu border-2 border-rangka bg-kartu px-4 sm:px-5">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
          <h2 className="text-lg font-extrabold leading-tight">{judul}</h2>
          <IkonBuka />
        </summary>
        {/* Tautan `#id` (ubin, sorotan) membuka lipatan ini lebih dulu (`ui/buka-jangkar.tsx`). */}
        {id && <BukaSaatJangkar id={id} />}
        <div className="flex min-w-0 flex-col gap-3 pb-4">
          <figure className="m-0 flex min-w-0 flex-col gap-3">
            {(keterangan || aksi) && (
              <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-redup">
                {keterangan && <div>{keterangan}</div>}
                {aksi}
              </figcaption>
            )}
            {sisipan}
            {legenda}
            {children}
            {ringkasan && <div className="flex flex-col gap-1.5 text-sm">{ringkasan}</div>}
          </figure>
          {tabel}
          {kakiTautan}
        </div>
      </details>
    );
  }
  return (
    <section id={id ?? undefined} className="grafik @container flex min-w-0 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <figure className="m-0 flex min-w-0 flex-col gap-3">
        <figcaption className="flex flex-col gap-0.5">
          {aksi ? (
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-extrabold leading-tight">{judul}</h2>
              {aksi}
            </div>
          ) : (
            <h2 className="text-lg font-extrabold leading-tight">{judul}</h2>
          )}
          {keterangan && <div className="text-sm text-redup">{keterangan}</div>}
        </figcaption>
        {sisipan}
        {legenda}
        {children}
        {ringkasan && <div className="flex flex-col gap-1.5 text-sm">{ringkasan}</div>}
      </figure>
      {tabel}
      {kakiTautan}
    </section>
  );
}

/** Judul panel kedua di dalam satu kartu (mis. "Biaya kumulatif dibanding rencana"). */
export function JudulPanel({ children, keterangan }: { children: ReactNode; keterangan?: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 pt-2">
      <h3 className="text-sm font-extrabold">{children}</h3>
      {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
    </div>
  );
}
