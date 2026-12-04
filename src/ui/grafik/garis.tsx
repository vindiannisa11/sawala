/**
 * Garis kumulatif (komponen server; catatan-grafik §3.1, §5). Satu `<svg viewBox="0 0 100 100"
 * preserveAspectRatio="none">` mengisi plot; garis 2 px tidak ikut diskalakan (`vector-effect: non-scaling-stroke`),
 * sambungan dan ujung membulat, isian area 10 %. Titik ujung 8 px berupa `<span>` HTML (lingkaran tetap bulat) dengan
 * cincin 2 px warna permukaan. Satu minggu saja: titik tanpa garis.
 */
import type { BentukGaris } from "./skala";

export function GarisKumulatif({ bentuk }: { bentuk: BentukGaris }) {
  const ujung = bentuk.titik[bentuk.titik.length - 1];
  return (
    <>
      {bentuk.points && (
        <svg
          data-tanda=""
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible text-seri-1"
        >
          <polygon points={bentuk.luas} fill="currentColor" fillOpacity={0.1} stroke="none" />
          <polyline
            points={bentuk.points}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {ujung && (
        <span
          data-tanda=""
          className="absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-seri-1"
          style={{ left: `${ujung.x}%`, bottom: `${ujung.y}%`, boxShadow: "0 0 0 2px var(--color-kartu)" }}
        />
      )}
    </>
  );
}
