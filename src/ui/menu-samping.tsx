/**
 * Menu samping laptop (§3.3 butir 2 dan 3, §4.11; keputusan P-3): satu rupa untuk Laporan dan Pengaturan. Komponen
 * server dan klien tanpa status; jalur aktif ditentukan pemanggil (`aktif`).
 *
 * - Wadah `GAYA_WADAH_MENU_SAMPING`: kartu `rounded-kartu border-2 border-rangka bg-kartu p-3`, kelompok `gap-4`.
 * - `KelompokMenuSamping`: label kelompok `text-xs font-bold uppercase tracking-wide text-redup`, butir `gap-0.5`.
 * - `ButirMenuSamping`: `min-h-11 rounded-xl border-2 px-2.5 text-base`. Aktif `border-rangka bg-tinta font-extrabold
 *   text-white` (sama dengan menu bawah, menu atas, dan keping saringan, prinsip 4); lain `border-transparent
 *   font-semibold text-tinta hover:bg-latar`. Tanpa `href`: nonaktif `opacity-60` (§5.5) dengan `Chip netral` berisi
 *   tanda alasannya.
 * - `ikon` (§4.11): `Ikon` 20px tanpa kotak di kiri label, `gap-2.5`; mewarisi putih pada butir aktif, `text-redup` pada
 *   butir lain.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Chip } from "./dasar";
import { Ikon, type NamaIkon } from "./ikon";

export const GAYA_WADAH_MENU_SAMPING = "flex-col gap-4 rounded-kartu border-2 border-rangka bg-kartu p-3";

const GAYA_BUTIR = "flex min-h-11 items-center gap-2.5 rounded-xl border-2 px-2.5 text-base no-underline";

export function KelompokMenuSamping({ judul, children }: { judul: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="px-2 text-xs font-bold uppercase tracking-wide text-redup">{judul}</span>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </div>
  );
}

export function ButirMenuSamping({
  label,
  href,
  aktif = false,
  tanda,
  ikon,
  onClick,
}: {
  label: ReactNode;
  /** Ikon topik butir (§4.11). */
  ikon?: NamaIkon;
  /** Tanpa `href` butir nonaktif. */
  href?: string | null;
  aktif?: boolean;
  /** Alasan butir nonaktif, tampil sebagai `Chip netral`. */
  tanda?: ReactNode;
  onClick?: () => void;
}) {
  if (!href) {
    return (
      <li>
        <span aria-disabled="true" className={`${GAYA_BUTIR} border-transparent font-semibold text-tinta opacity-60`}>
          {ikon && <Ikon nama={ikon} ukuran={20} className="text-redup" />}
          {label}
          {tanda != null && <Chip ragam="netral">{tanda}</Chip>}
        </span>
      </li>
    );
  }
  return (
    <li>
      <Link
        href={href}
        aria-current={aktif ? "page" : undefined}
        onClick={onClick}
        className={`${GAYA_BUTIR} ${aktif ? "border-rangka bg-tinta font-extrabold text-white" : "border-transparent font-semibold text-tinta hover:bg-latar"}`}
      >
        {ikon && <Ikon nama={ikon} ukuran={20} className={aktif ? undefined : "text-redup"} />}
        {label}
      </Link>
    </li>
  );
}
