/**
 * Tab strip Lahan (rancangan Tahap 5 §6.2; keputusan kritik ux W-4): {Lahan} · Timeline · Jadwal · Pustaka.
 *
 * Komponen server tanpa data, dirender oleh halaman Lahan, Kartu lahan (LH), Timeline (TL), Jadwal, dan Pustaka (JP)
 * di bawah pemilih musim (urutan DOM layar §4), bukan dari layout: layout Next tidak menerima `searchParams`, jadi
 * `?musim=` hanya bisa dibawa dari halaman. Tab Lahan dan Timeline membawa `?musim=` (`hrefTab`). Tab aktif bertanda
 * `aria-current="page"` dan digulir ke dalam baris di 375 px (`NavGulir`). Tiap tautan min 48 px.
 * `scroll={false}` tidak dipakai: tiap tab halaman lain, mulai dari atas (dokumen Next `Link`).
 */
import Link from "next/link";
import { NavGulir } from "@/ui/gulir-aktif";
import { hrefTab, type TabLahan } from "@/modul/tanaman/tampil/tujuan";

const URUTAN: readonly TabLahan[] = ["lahan", "timeline", "jadwal", "pustaka"];

/**
 * `dasar` = `/k/{usaha_id}`; `aktif` = tab halaman ini; `musim` = musim terpilih (dibawa tab Lahan dan Timeline);
 * `labelUnit` = istilah jamak unit modul (bawaan "Lahan").
 */
export function TabLahan({ dasar, aktif, musim = null, labelUnit = "Lahan" }: { dasar: string; aktif: TabLahan; musim?: string | null; labelUnit?: string }) {
  const label: Record<TabLahan, string> = { lahan: labelUnit, timeline: "Timeline", jadwal: "Jadwal", pustaka: "Pustaka" };
  return (
    <NavGulir
      label={`Bagian ${labelUnit.toLowerCase()}`}
      kunci={aktif}
      className="-mx-4 flex gap-1 overflow-x-auto overflow-y-hidden px-4 shadow-[inset_0_-2px_0_var(--color-garis)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0"
    >
      {URUTAN.map((t) => {
        const ini = t === aktif;
        return (
          <Link
            key={t}
            href={hrefTab(dasar, t, musim)}
            aria-current={ini ? "page" : undefined}
            className={`inline-flex min-h-12 shrink-0 items-center border-b-[3px] px-3 text-base no-underline ${
              ini ? "border-hijau font-extrabold text-tinta" : "border-transparent font-semibold text-redup hover:text-tinta"
            }`}
          >
            {label[t]}
          </Link>
        );
      })}
    </NavGulir>
  );
}
