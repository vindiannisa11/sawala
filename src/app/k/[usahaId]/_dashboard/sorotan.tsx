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
import { IkonStatus } from "@/ui/grafik/ikon-status";
import { IkonBuka, IkonPanah } from "@/ui/ikon";

const ID_SOROTAN = "sorotan" satisfies JangkarDashboard;

export function BarisSorotan({ s }: { s: SorotanDash }) {
  const isi = (
    <>
      <span className="mt-0.5 shrink-0">
        <IkonStatus nada={nadaSorotan(s.status)} label={s.status_label} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-extrabold leading-snug">{s.judul}</span>
        <span className="text-[13px] leading-snug text-redup">{s.keterangan}</span>
      </span>
      {s.href && <IkonPanah className="mt-1 shrink-0 text-redup" />}
    </>
  );
  const gaya = "flex min-h-12 items-start gap-2.5 py-2.5";
  return (
    <li className="border-t border-garis first:border-t-0 lg:[&:nth-child(2)]:border-t-0">
      {s.href ? (
        <Link href={s.href} className={`${gaya} -mx-2 rounded-xl px-2 text-tinta no-underline hover:bg-latar/70`}>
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
    <section id={ID_SOROTAN} aria-labelledby="judul-sorotan" className="min-w-0 scroll-mt-4 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <details open={ringkasan.kritis > 0} className="group/sorotan">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2.5 [&::-webkit-details-marker]:hidden">
          <span id="judul-sorotan" role="heading" aria-level={2} className="text-lg font-extrabold leading-tight">
            Sorotan dan peringatan
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {sorotan.length > 0 && <ChipStatus nada={nadaRingkasan(ringkasan)} label={ringkasan.teks} />}
            <IkonBuka className="shrink-0 text-redup transition-transform group-open/sorotan:rotate-180" />
          </span>
        </summary>
        <div className="mt-3 flex flex-col gap-2 border-t border-garis pt-1">
          {sorotan.length === 0 ? (
            <p className="py-1 text-sm text-redup">Belum ada indikator yang bisa ditampilkan.</p>
          ) : (
            <>
              {terbuka.length > 0 && (
                <ul className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
                  {terbuka.map((s) => (
                    <BarisSorotan key={s.kode} s={s} />
                  ))}
                </ul>
              )}
              {ok.length > 0 && (
                <details className={`group/ok ${terbuka.length > 0 ? "border-t border-garis pt-1" : ""}`}>
                  <summary className="-my-1 inline-flex min-h-11 w-full cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-hijau-teks hover:underline [&::-webkit-details-marker]:hidden">
                    <span>{ok.length} indikator OK</span>
                    <IkonPanah className="shrink-0 text-redup transition-transform group-open/ok:rotate-90" />
                  </summary>
                  <ul className="mt-1 grid grid-cols-1 gap-x-6 border-t border-garis pt-1 lg:grid-cols-2">
                    {ok.map((s) => (
                      <BarisSorotan key={s.kode} s={s} />
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </div>
      </details>
    </section>
  );
}
