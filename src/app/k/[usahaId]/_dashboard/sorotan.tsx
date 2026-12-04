/**
 * Dashboard › Sorotan dan peringatan (ATURAN §16.2; rancangan Tahap 3 §4.2, D-7; kritik ux S-5).
 * Komponen server; hanya menerima bagian DTO `sorotan` dan `ringkasan`.
 *
 * - Urutan dari proyektor: KRITIS, PERHATIAN, INFO, OK, lalu kode.
 * - Tiap baris tautan ≥ 48 px ke datanya: keping status (ikon + label, lebar minimum 84 px), judul, keterangan,
 *   chevron. Sorotan tanpa sasaran tampil tanpa chevron.
 * - Di bawah `lg`, sorotan berstatus OK dilipat ke `<details>` "{n} indikator OK" (ux S-5). `<details>` tidak bisa
 *   dipaksa terbuka lewat CSS, jadi baris OK dirender dua kali: sekali di dalam `<details>` (`lg:hidden`) dan sekali
 *   sebagai daftar biasa (`hidden lg:block`). `display:none` mengeluarkan salinan yang tersembunyi dari pohon
 *   aksesibilitas.
 */
import Link from "next/link";
import type { DtoDashboard, Nada, SorotanDash } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { nadaSorotan } from "@/inti/tampil/dashboard/teks";
import { ChipStatus } from "@/ui/dasar";

const ID_SOROTAN = "sorotan" satisfies JangkarDashboard;

function Chevron() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" width="16" height="16" className="shrink-0 text-redup" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3.5L10.5 8 6 12.5" />
    </svg>
  );
}

export function BarisSorotan({ s }: { s: SorotanDash }) {
  const isi = (
    <>
      <ChipStatus nada={nadaSorotan(s.status)} label={s.status_label} lebarMin={84} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[13px] font-bold leading-snug">{s.judul}</span>
        <span className="text-xs leading-snug text-redup">{s.keterangan}</span>
      </span>
      {s.href && <Chevron />}
    </>
  );
  const gaya = "flex min-h-12 items-start gap-3 py-2.5";
  return (
    <li className="border-t border-grafik-grid first:border-t-0">
      {s.href ? (
        <Link href={s.href} className={`${gaya} -mx-2 rounded-[10px] px-2 text-tinta no-underline hover:bg-latar`}>
          {isi}
        </Link>
      ) : (
        <div className={gaya}>{isi}</div>
      )}
    </li>
  );
}

function nadaRingkasan(r: DtoDashboard["ringkasan"]): Nada {
  if (r.kritis > 0) return "kritis";
  if (r.perhatian > 0) return "perhatian";
  return "ok";
}

export function KartuSorotan({ sorotan, ringkasan }: { sorotan: SorotanDash[]; ringkasan: DtoDashboard["ringkasan"] }) {
  const terbuka = sorotan.filter((s) => s.status !== "ok");
  const ok = sorotan.filter((s) => s.status === "ok");
  return (
    <section id={ID_SOROTAN} aria-labelledby="judul-sorotan" className="flex min-w-0 scroll-mt-4 flex-col gap-2 rounded-kartu border border-garis bg-kartu p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="judul-sorotan" className="text-base font-extrabold">
          Sorotan dan peringatan
        </h2>
        {sorotan.length > 0 && <ChipStatus nada={nadaRingkasan(ringkasan)} label={ringkasan.teks} />}
      </div>
      {sorotan.length === 0 ? (
        <p className="text-sm text-redup">Belum ada indikator yang bisa ditampilkan.</p>
      ) : (
        <>
          {terbuka.length > 0 && (
            <ul className="flex flex-col">
              {terbuka.map((s) => (
                <BarisSorotan key={s.kode} s={s} />
              ))}
            </ul>
          )}
          {ok.length > 0 && (
            <>
              <details className={`group lg:hidden ${terbuka.length > 0 ? "border-t border-grafik-grid" : ""}`}>
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-hijau-teks">
                  <span>{ok.length} indikator OK</span>
                  <span aria-hidden="true" className="text-redup transition-transform group-open:rotate-90">
                    ›
                  </span>
                </summary>
                <ul className="flex flex-col">
                  {ok.map((s) => (
                    <BarisSorotan key={s.kode} s={s} />
                  ))}
                </ul>
              </details>
              <ul className={`hidden flex-col lg:flex ${terbuka.length > 0 ? "border-t border-grafik-grid" : ""}`}>
                {ok.map((s) => (
                  <BarisSorotan key={s.kode} s={s} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
