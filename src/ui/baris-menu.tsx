/**
 * Baris menu berikon (§4.6, §4.11): satu primitif untuk menu Lainnya, indeks Laporan, pilihan lembar `+ Catat`, dan
 * indeks Pengaturan/Agronomi/Daftar. Komponen server dan klien (tanpa status); `onClick` diteruskan ke tautan.
 *
 * Anatomi: `flex min-h-[72px] items-center gap-3 px-4 py-3`, `KotakIkon` `40px`, judul `text-base font-extrabold`,
 * ringkas `text-[13px] text-redup`, `IkonPanah`. Nonaktif (tanpa `href`): `aria-disabled`, kotak `redup`, judul
 * redup, `Chip netral` berisi alasan, tanpa panah.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Chip } from "./dasar";
import { IkonPanah, KotakIkon, type NadaKotak, type NamaIkon } from "./ikon";

/**
 * Wadah daftar menu: `ul overflow-hidden rounded-kartu border-2 border-rangka bg-kartu py-1`, baris dipisah `divide-y divide-garis`.
 * `bingkai={false}` untuk daftar di dalam `Lembar` (tanpa kartu; baris memakai `rapat`).
 */
export function DaftarMenu({ children, label, bingkai = true }: { children: ReactNode; label?: string; bingkai?: boolean }) {
  return (
    <ul aria-label={label} className={bingkai ? "flex flex-col divide-y divide-garis overflow-hidden rounded-kartu border-2 border-rangka bg-kartu py-1" : "-mx-2 flex flex-col divide-y divide-garis"}>
      {children}
    </ul>
  );
}

export function BarisMenu({
  judul,
  ringkas,
  ikon,
  nada = "hijau",
  href,
  alasan,
  onClick,
  rapat = false,
  title,
}: {
  judul: ReactNode;
  ringkas?: ReactNode;
  ikon: NamaIkon;
  /** Nada kotak ikon menurut makna (§4.11). Diabaikan saat nonaktif (selalu `redup`). */
  nada?: NadaKotak;
  /** Tanpa `href` baris nonaktif. */
  href?: string | null;
  /** Alasan baris nonaktif, tampil sebagai `Chip netral`. */
  alasan?: ReactNode;
  onClick?: () => void;
  /** Di dalam `Lembar`: jarak tepi `px-2` dan sudut membulat (dipasangkan dengan `DaftarMenu bingkai={false}`). */
  rapat?: boolean;
  title?: string;
}) {
  const hidup = href != null;
  const isi = (
    <>
      <KotakIkon nama={ikon} nada={hidup ? nada : "redup"} />
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className={`break-words text-base font-extrabold ${hidup ? "text-tinta" : "text-redup"}`}>{judul}</span>
        {ringkas != null && <span className="break-words text-[13px] leading-snug text-redup">{ringkas}</span>}
      </span>
      {!hidup && alasan != null && <Chip ragam="netral">{alasan}</Chip>}
      {hidup && <IkonPanah />}
    </>
  );
  const gaya = `flex min-h-[72px] items-center gap-3 py-3 no-underline ${rapat ? "rounded-xl px-2" : "px-4"}`;
  return (
    <li>
      {hidup ? (
        <Link href={href} onClick={onClick} title={title} className={`${gaya} hover:bg-latar`}>
          {isi}
        </Link>
      ) : (
        <span className={gaya} aria-disabled="true" title={title}>
          {isi}
        </span>
      )}
    </li>
  );
}
