import { hrefAgronomi } from "@/modul/tanaman/tampil/tujuan";
import type { NamaIkon } from "@/ui/ikon";

export type ButirMenuPengaturan = { label: string; href: string; ikon?: NamaIkon };
export type KelompokMenuPengaturan = { judul: string; butir: ButirMenuPengaturan[] };

/**
 * Sumber tunggal daftar sub-menu Pengaturan: dibaca bersama oleh sidebar laptop di `TataLetakKebun` dan lipatan
 * "Menu pengaturan" di bawah `lg` (`MenuPengaturan`).
 *
 * Rancangan Tahap 5 §6.2 "Pengaturan › Agronomi": kelompok sesudah "Kebun", hanya untuk kebun bermodul tanaman.
 * Butir "Parameter" (inti) tetap bernama "Parameter" (kritik ux W-11).
 */
export function daftarMenuPengaturan(usahaId: string, modul: string | null | undefined): KelompokMenuPengaturan[] {
  const dasar = `/k/${usahaId}`;
  const d = `${dasar}/pengaturan`;
  const agronomi: KelompokMenuPengaturan[] =
    modul === "tanaman"
      ? [
          {
            judul: "Agronomi",
            butir: [
              { label: "Parameter tanam", href: hrefAgronomi(dasar, "parameter"), ikon: "pengaturan" },
              { label: "Fase", href: hrefAgronomi(dasar, "fase"), ikon: "kegiatan" },
              { label: "Jenis kerja", href: hrefAgronomi(dasar, "jenis-kerja"), ikon: "kegiatan" },
              { label: "Templat timeline", href: hrefAgronomi(dasar, "templat"), ikon: "timeline" },
              { label: "Pustaka", href: hrefAgronomi(dasar, "pustaka"), ikon: "pustaka" },
            ],
          },
        ]
      : [];
  return [
    {
      judul: "Kebun",
      butir: [
        { label: "Data kebun", href: `${d}/kebun`, ikon: "kebun" },
        { label: "Lahan", href: `${d}/lahan`, ikon: "lahan" },
        { label: "Tahun usaha dan musim", href: `${d}/musim`, ikon: "musim" },
        { label: "Anggaran", href: `${d}/anggaran`, ikon: "anggaran" },
        { label: "Parameter", href: `${d}/parameter`, ikon: "pengaturan" },
        { label: "Ambang sorotan", href: `${d}/ambang`, ikon: "ambang" },
      ],
    },
    ...agronomi,
    {
      judul: "Daftar pilihan",
      butir: [
        { label: "Kategori", href: `${d}/daftar/kategori`, ikon: "daftar" },
        { label: "Sub kategori", href: `${d}/daftar/sub-kategori`, ikon: "daftar" },
        { label: "Bahan dan stok awal", href: `${d}/daftar/bahan`, ikon: "stok" },
        { label: "Satuan", href: `${d}/daftar/satuan`, ikon: "daftar" },
        { label: "Jenis kegiatan", href: `${d}/daftar/jenis-kegiatan`, ikon: "kegiatan" },
        { label: "Cuaca", href: `${d}/daftar/cuaca`, ikon: "musim" },
        { label: "Bentuk hasil", href: `${d}/daftar/bentuk-hasil`, ikon: "penjualan" },
      ],
    },
    {
      judul: "Orang",
      butir: [
        { label: "Anggota dan akses", href: `${d}/anggota`, ikon: "anggota" },
        { label: "Riwayat perubahan", href: `${d}/riwayat`, ikon: "riwayat" },
      ],
    },
  ];
}
