"use client";
/**
 * Kerangka Laporan di sisi klien (rancangan Tahap 4 §6.1, D-1, D-3; catatan-layar §2 "Kerangka"; kritik ux S-10).
 *
 * - Laptop (`lg`): grid `[240px_minmax(0,1fr)]` dengan menu kiri lengket tiga kelompok (Musim, Keuangan,
 *   Operasional). Butir yang tergerbang tidak pernah sampai ke sini: layout menyusunnya dari `bolehHalaman`.
 *   Stok saprodi menuju `/stok`; Kelayakan dan proyeksi tautan biasa (Tahap 5 D-25). Butir tanpa href (cabang redup
 *   bertanda) tetap didukung untuk laporan yang belum punya halaman, tetapi saat ini tidak ada.
 * - HP: menu disembunyikan (indeks adalah menunya; halaman anak memakai `KepalaLaporan` dengan tombol kembali).
 * - Indeks `/laporan`: menu dan kolom kirinya tidak dirender sama sekali, karena indeks sudah memuat daftar yang
 *   sama (catatan-layar §4.1 "agar tidak dobel"). Layout server tidak tahu jalur, jadi keputusan ini ada di sini
 *   (`usePathname`); `cacheComponents` mati (next.config), jadi tidak perlu batas Suspense.
 * - Urutan DOM: menu, lalu isi (sama dengan Pengaturan). Isi selalu di elemen yang sama agar halaman anak tidak
 *   dipasang ulang saat kelas grid berganti.
 * - Cetak (Tahap 6 D-23): menu tidak dicetak dan grid jatuh ke satu kolom (A4 mendatar ±1.030 px melewati `lg`).
 *
 * Hanya menerima objek polos (label, href, tanda); tidak mengimpor `@/inti/tampil/laporan` (indeks itu mengekspor
 * ulang pemuat server).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type ButirMenuLaporan = { kunci: string; label: string; href: string | null; tanda: string | null };
export type KelompokMenuLaporan = { judul: string; butir: ButirMenuLaporan[] };

const diBawah = (jalur: string, href: string) => jalur === href || jalur.startsWith(href + "/");

export function KerangkaLaporan({ indeks, kelompok, children }: { indeks: string; kelompok: KelompokMenuLaporan[]; children: ReactNode }) {
  // usePathname bisa null di luar router App (mis. render uji); jalur kosong berarti tidak ada butir aktif.
  const jalur = usePathname() ?? "";
  const denganMenu = kelompok.length > 0 && jalur !== indeks;
  return (
    <div className={denganMenu ? "grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)] print:grid-cols-1" : "flex flex-col"}>
      {denganMenu && <MenuLaporan kelompok={kelompok} jalur={jalur} />}
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </div>
  );
}

function MenuLaporan({ kelompok, jalur }: { kelompok: KelompokMenuLaporan[]; jalur: string }) {
  return (
    <nav aria-label="Menu laporan" className="hidden flex-col gap-4 rounded-kartu border-2 border-rangka bg-white p-3 lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto print:hidden">
      {kelompok.map((k) => (
        <div key={k.judul} className="flex flex-col gap-0.5">
          <span className="px-2 text-[13px] font-bold uppercase tracking-wide text-redup">{k.judul}</span>
          <ul className="flex flex-col gap-0.5">
            {k.butir.map((b) => {
              if (!b.href) {
                return (
                  <li key={b.kunci}>
                    <span aria-disabled="true" className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-transparent px-2.5 text-base font-semibold text-redup/70">
                      {b.label}
                      {b.tanda && <span className="rounded-full border-2 border-rangka bg-latar px-1.5 py-0.5 text-xs font-bold uppercase text-redup">{b.tanda}</span>}
                    </span>
                  </li>
                );
              }
              const aktif = diBawah(jalur, b.href);
              return (
                <li key={b.kunci}>
                  <Link
                    href={b.href}
                    aria-current={aktif ? "page" : undefined}
                    className={`flex min-h-11 items-center rounded-xl border-2 px-2.5 text-base no-underline ${aktif ? "border-rangka bg-hijau-muda font-extrabold text-hijau-teks" : "border-transparent font-semibold text-tinta hover:bg-latar"}`}
                  >
                    {b.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
