/**
 * Legenda (komponen server; catatan-grafik §2 "Legenda"): hanya bila seri ≥ 2 atau ada garis acuan. Bentuk kunci
 * sama dengan tandanya: kotak untuk batang, garis pendek untuk garis dan acuan. Teks memakai warna teks, bukan warna
 * seri.
 */
import { LATAR_TANDA, type WarnaTanda } from "./warna";

/**
 * `tegak` = garis tegak pendek (penanda "Hari ini" dan titik impas, Tahap 5 §7.1, §7.3); `titik` = bulatan 8 px
 * bercincin permukaan (titik kegiatan timeline).
 */
export type ButirLegenda = { bentuk: "kotak" | "garis" | "tegak" | "titik"; warna: WarnaTanda; teks: string };

const BENTUK_KUNCI: Record<ButirLegenda["bentuk"], string> = {
  kotak: "size-2.5 rounded-[3px]",
  garis: "h-0.5 w-4 rounded-full",
  tegak: "h-3 w-0.5",
  titik: "size-2.5 rounded-full ring-2 ring-kartu",
};

export function Legenda({ butir }: { butir: readonly ButirLegenda[] }) {
  if (!butir.length) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-redup">
      {butir.map((b) => (
        <li key={b.teks} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            data-tanda=""
            className={`inline-block shrink-0 ${LATAR_TANDA[b.warna]} ${BENTUK_KUNCI[b.bentuk]}`}
          />
          <span>{b.teks}</span>
        </li>
      ))}
    </ul>
  );
}
