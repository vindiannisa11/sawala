/**
 * Kolom per minggu (komponen server; catatan-grafik §2 "Tanda", §5). Dipasang di dalam `BidangPlot`.
 *
 * - Batang paling tebal 24 px (`min(24px, x%)`), ujung data membulat 4 px, alas persegi, tumbuh dari satu garis dasar.
 * - Batang dalam satu pita dipisah celah 2 px warna permukaan (flex `gap`), tanpa stroke.
 * - Acuan per slot (garis jatah DO-10) melintang hanya di slot batangnya, ±4 px kiri-kanan, padat 2 px tinta.
 * - Label nilai di atas tutup batang, tidak pernah dipotong.
 * Semua tanda membawa `data-tanda` (aturan `forced-colors` F0).
 */
import type { KelompokPita } from "./skala";
import { LATAR_TANDA, type WarnaTanda } from "./warna";

export type BatangSeri = {
  warna: WarnaTanda;
  /** Tinggi dalam persen puncak skala; 0 = tanpa batang. */
  tinggi: number;
  /** Label langsung di atas tutup batang (dipakai hemat). */
  label?: string | null;
  /** Garis acuan melintang slot ini, persen puncak skala. */
  acuan?: number | null;
};

export function KolomMinggu({ kelompok, minggu }: { kelompok: KelompokPita; minggu: readonly (readonly BatangSeri[])[] }) {
  return (
    <>
      {minggu.map((seri, i) => {
        const p = kelompok.pita[i];
        if (!p) return null;
        return (
          <div key={i} className="absolute inset-y-0 flex items-end justify-center gap-[2px]" style={{ left: `${p.kiri}%`, width: `${p.lebar}%` }}>
            {seri.map((b, j) => (
              <div key={j} className="relative h-full flex-none" style={{ width: `min(24px, ${kelompok.lebarSeri}%)` }}>
                {b.tinggi > 0 && (
                  <div
                    data-tanda=""
                    className={`absolute inset-x-0 bottom-0 rounded-t-[4px] ${LATAR_TANDA[b.warna]}`}
                    style={{ height: `max(1px, ${b.tinggi}%)` }}
                  />
                )}
                {b.acuan != null && (
                  <div data-tanda="" className="absolute -inset-x-1 h-0.5 translate-y-1/2 bg-tinta" style={{ bottom: `${b.acuan}%` }} />
                )}
                {b.label && (
                  <span
                    className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-bold leading-none text-tinta"
                    style={{ bottom: `calc(${b.tinggi}% + 4px)` }}
                  >
                    {b.label}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
