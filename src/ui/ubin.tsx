/**
 * Ubin angka (§4.1): satu primitif untuk Dashboard (`AngkaUtama`), ringkasan Buku, dan ubin Laporan (Laba, Tenaga
 * kerja). Komponen server dan klien tanpa status.
 *
 * - Label `text-xs font-bold uppercase tracking-wide text-redup` (§2.3, specimen `label-kecil`).
 * - Nilai satu aturan untuk semua ubin: `num text-xl sm:text-[22px] font-extrabold leading-tight tracking-tight` (§2.3);
 *   nilai `—` dirender `BelumAda` (§9).
 * - Keterangan `text-[13px] text-redup`.
 * - `href`: ubin menjadi `<Link>` ber-`IkonPanah` dengan `hover:bg-latar`.
 * - `meter`: jalur `h-1.5` di dasar ubin; nadanya selalu dibarengi teks keterangan (warna bukan satu-satunya arti).
 * - `ragam`: warna nilai `galat` (merah) atau `perhatian` (oker).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { IkonPanah } from "./ikon";
import { nilaiAtauBelumAda } from "./tabel";

export type NadaMeterUbin = "ok" | "perhatian" | "kritis" | "info" | "netral";

const JALUR_METER: Record<NadaMeterUbin, string> = {
  ok: "bg-hijau-muda",
  perhatian: "bg-oker-muda",
  kritis: "bg-merah-muda",
  info: "bg-info-muda",
  netral: "bg-netral-muda",
};

const ISI_METER: Record<NadaMeterUbin, string> = {
  ok: "bg-hijau",
  perhatian: "bg-oker",
  kritis: "bg-merah",
  info: "bg-info-teks",
  netral: "bg-netral-teks",
};

export type MeterUbin = { rasio: number; nada: NadaMeterUbin; label: string };

/** Meter 6 px; rasio dijepit 0..1 (rasio di atas 1 tetap tertulis di keterangan). */
function JalurMeterUbin({ rasio, nada, label }: MeterUbin) {
  const lebar = Number.isFinite(rasio) ? Math.min(1, Math.max(0, rasio)) * 100 : 0;
  return (
    <div role="img" aria-label={label} data-jalur="" className={`mt-auto h-1.5 overflow-hidden rounded-full ${JALUR_METER[nada]}`}>
      {/* data-tanda: isian tetap berwarna di mode kontras tinggi (globals.css). */}
      <div data-tanda="" className={`h-full rounded-full ${ISI_METER[nada]}`} style={{ width: `${lebar}%` }} />
    </div>
  );
}

const WARNA_NILAI = { galat: "text-merah", perhatian: "text-oker-teks" } as const;

export function Ubin({
  judul,
  nilai,
  keterangan,
  ragam,
  href,
  meter,
}: {
  judul: ReactNode;
  nilai: ReactNode;
  keterangan?: ReactNode;
  ragam?: keyof typeof WARNA_NILAI;
  href?: string | null;
  meter?: MeterUbin | null;
}) {
  const isi = (
    <>
      <span className="flex items-start justify-between gap-1">
        <span className="text-xs font-bold uppercase leading-snug tracking-wide text-redup">{judul}</span>
        {href && <IkonPanah className="-mr-1 shrink-0 text-redup" />}
      </span>
      <span className={`num break-words text-xl font-extrabold leading-tight tracking-tight sm:text-[22px]${ragam ? ` ${WARNA_NILAI[ragam]}` : ""}`}>
        {nilaiAtauBelumAda(nilai)}
      </span>
      {keterangan && <span className="text-[13px] leading-snug text-redup">{keterangan}</span>}
      {meter && <JalurMeterUbin {...meter} />}
    </>
  );
  const gaya = "flex h-full min-h-12 min-w-0 flex-col gap-1 rounded-kartu border-2 border-rangka bg-kartu p-3.5";
  if (!href) return <div className={gaya}>{isi}</div>;
  return (
    <Link href={href} className={`${gaya} text-tinta no-underline transition-colors hover:bg-latar`}>
      {isi}
    </Link>
  );
}
