/**
 * Tab strip Lahan (rancangan Tahap 5 §6.2; keputusan kritik ux W-4): {Lahan}, Timeline, Jadwal, Pustaka.
 *
 * Komponen server tanpa data, dirender oleh halaman Lahan, Kartu lahan (LH), Timeline (TL), Jadwal, dan Pustaka (JP)
 * di bawah pemilih musim (urutan DOM layar §4), bukan dari layout: layout Next tidak menerima `searchParams`, jadi
 * `?musim=` hanya bisa dibawa dari halaman. Tab Lahan dan Timeline membawa `?musim=` (`hrefTab`). Tab aktif bertanda
 * `aria-current="page"`, digulir ke dalam baris di 375 px, dan tepi yang masih menyimpan tab berpudar (primitif
 * `StripTab`, §3.3 butir 4). Tiap tautan min 48 px.
 * `scroll={false}` tidak dipakai: tiap tab halaman lain, mulai dari atas (dokumen Next `Link`).
 */
import { StripTab } from "@/ui/gulir-aktif";
import { hrefTab, type TabLahan } from "@/modul/tanaman/tampil/tujuan";

const URUTAN: readonly TabLahan[] = ["lahan", "timeline", "jadwal", "pustaka"];

/**
 * `dasar` = `/k/{usaha_id}`; `aktif` = tab halaman ini; `musim` = musim terpilih (dibawa tab Lahan dan Timeline);
 * `labelUnit` = istilah jamak unit modul (bawaan "Lahan").
 */
export function TabLahan({ dasar, aktif, musim = null, labelUnit = "Lahan" }: { dasar: string; aktif: TabLahan; musim?: string | null; labelUnit?: string }) {
  const label: Record<TabLahan, string> = { lahan: labelUnit, timeline: "Timeline", jadwal: "Jadwal", pustaka: "Pustaka" };
  return (
    <StripTab
      label={`Bagian ${labelUnit.toLowerCase()}`}
      tab={URUTAN.map((t) => ({ label: label[t], href: hrefTab(dasar, t, musim), aktif: t === aktif }))}
    />
  );
}
