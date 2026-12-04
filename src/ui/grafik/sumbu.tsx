/**
 * Sumbu dan bidang plot (komponen server; catatan-grafik §2 "Tick y", "Label minggu").
 *
 * - Satu sumbu y per panel; tick rapi dari `tickRapi`, format ringkas Indonesia satu gaya per sumbu, `.num` 12 px
 *   redup. Gridline 1 px `grafik-grid`, garis dasar 1 px `grafik-sumbu`, keduanya padat.
 * - Label minggu = Senin AK-1 ("9 Nov"); tahun pada label pertama dan saat berganti; minggu berjalan diberi teks kecil
 *   "berjalan". Pada wadah < 24rem (`@max-sm:`) label ganjil (dihitung dari yang terbaru) disembunyikan; label genap
 *   yang tersisa mendapat tahunnya sendiri bila label bertahun ikut tersembunyi. Tooltip dan tabel memuat semuanya.
 * - Teks berupa HTML berukuran px asli, tidak pernah ikut diskalakan.
 */
import type { ReactNode } from "react";
import type { Tanggal } from "@/inti/hitung/jenis";
import { bagianLabelMinggu, formatSumbu, persenDari, type SkalaRapi } from "./skala";

/** Kisi bersama: kolom tick 2,75rem + kolom plot. Baris di bawah plot memakai kisi yang sama agar pita sejajar. */
export const KISI_PLOT = "grid grid-cols-[2.75rem_minmax(0,1fr)]";

/**
 * Satu panel plot: kolom tick di kiri dan bidang plot `data-plot` (dibaca PelacakMinggu untuk menghitung pita).
 * Ruang 1,25rem di atas plot menampung label ujung batang/garis acuan tanpa terpotong.
 */
export function BidangPlot({
  skala,
  tinggi,
  jenis = "batang",
  children,
}: {
  skala: SkalaRapi;
  tinggi: number;
  jenis?: "batang" | "garis";
  children?: ReactNode;
}) {
  return (
    <div className={`${KISI_PLOT} pt-5`} aria-hidden="true">
      <div className="relative" style={{ height: tinggi }}>
        {skala.tick.map((t) => (
          <span
            key={t}
            className="num absolute right-2 translate-y-1/2 whitespace-nowrap text-xs leading-none text-redup"
            style={{ bottom: `${persenDari(t, skala.maks)}%` }}
          >
            {formatSumbu(t)}
          </span>
        ))}
      </div>
      <div data-plot={jenis} className="relative" style={{ height: tinggi }}>
        {skala.tick
          .filter((t) => t > 0)
          .map((t) => (
            <div key={t} className="absolute inset-x-0 h-px bg-grafik-grid" style={{ bottom: `${persenDari(t, skala.maks)}%` }} />
          ))}
        <div className="absolute inset-x-0 bottom-0 h-px bg-grafik-sumbu" />
        {children}
      </div>
    </div>
  );
}

/** Baris di bawah plot (label minggu, ikon status), sejajar dengan pita. */
export function BarisPita({ n, children, className, ...p }: { n: number; children: ReactNode; className?: string; "data-baris"?: string }) {
  return (
    <div className={KISI_PLOT} {...p}>
      <div />
      <div className={`grid ${className ?? ""}`} style={{ gridTemplateColumns: `repeat(${Math.max(1, n)}, minmax(0, 1fr))` }}>
        {children}
      </div>
    </div>
  );
}

type LabelPita = { tanggal: string; tahun: string | null };

/** Label tiap minggu untuk dua lebar: lebar (semua label) dan sempit (hanya label genap dari yang terbaru). */
export function labelPita(minggu: readonly Tanggal[]): { lebar: LabelPita[]; sempit: (LabelPita | null)[] } {
  const n = minggu.length;
  const lebar = minggu.map((m, i) => bagianLabelMinggu(m, i ? minggu[i - 1] : null));
  let sebelumnya: Tanggal | null = null;
  const sempit = minggu.map((m, i) => {
    if ((n - 1 - i) % 2 === 1) return null;
    const b = bagianLabelMinggu(m, sebelumnya);
    sebelumnya = m;
    return b;
  });
  return { lebar, sempit };
}

function TeksLabel({ l }: { l: LabelPita }) {
  return (
    <>
      <span className="block">{l.tanggal}</span>
      {l.tahun && <span className="block">{l.tahun}</span>}
    </>
  );
}

/** Label minggu di bawah plot. `aria-hidden`: data yang sama dibaca dari tabel dan nama grup grafik. */
export function SumbuMinggu({ minggu }: { minggu: readonly { minggu: Tanggal; berjalan: boolean }[] }) {
  const n = minggu.length;
  const { lebar, sempit } = labelPita(minggu.map((m) => m.minggu));
  return (
    <div aria-hidden="true">
      <BarisPita n={n} className="pt-1.5 text-center text-xs leading-tight text-redup">
        {minggu.map((m, i) => {
          const ganjil = (n - 1 - i) % 2 === 1;
          const s = sempit[i];
          const sama = !s || (s.tanggal === lebar[i].tanggal && s.tahun === lebar[i].tahun);
          return (
            <div key={m.minggu} className={`whitespace-nowrap ${ganjil ? "@max-sm:invisible" : ""}`}>
              {sama ? (
                <TeksLabel l={lebar[i]} />
              ) : (
                <>
                  <span className="block @max-sm:hidden">
                    <TeksLabel l={lebar[i]} />
                  </span>
                  <span className="hidden @max-sm:block">
                    <TeksLabel l={s} />
                  </span>
                </>
              )}
              {m.berjalan && <span className="block text-[11px] font-bold text-tinta">berjalan</span>}
            </div>
          );
        })}
      </BarisPita>
    </div>
  );
}
