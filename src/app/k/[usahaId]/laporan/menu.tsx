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
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { NamaIkon } from "@/ui/ikon";
import { ButirMenuSamping, GAYA_WADAH_MENU_SAMPING, KelompokMenuSamping } from "@/ui/menu-samping";

export type ButirMenuLaporan = { kunci: string; label: string; href: string | null; tanda: string | null; ikon?: NamaIkon };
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
    <nav aria-label="Menu laporan" className={`hidden ${GAYA_WADAH_MENU_SAMPING} lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto print:hidden`}>
      {kelompok.map((k) => (
        <KelompokMenuSamping key={k.judul} judul={k.judul}>
          {k.butir.map((b) => (
            <ButirMenuSamping key={b.kunci} label={b.label} href={b.href} aktif={!!b.href && diBawah(jalur, b.href)} tanda={b.tanda} ikon={b.ikon} />
          ))}
        </KelompokMenuSamping>
      ))}
    </nav>
  );
}
