/**
 * Kartu laporan tertutup (rancangan Tahap 4 D-3, §6.3): halaman yang dibuka langsung tanpa gerbangnya. Kalimat dari
 * `TEKS_TERTUTUP` (nama.ts); tidak memuat angka apa pun. Komponen server.
 */
import { KartuTertutup } from "@/ui/dasar";
import type { HalamanLaporan } from "@/inti/tampil/laporan/gerbang";
import { NAMA_LAPORAN, TEKS_TERTUTUP } from "@/inti/tampil/laporan/nama";

function judulHalaman(h: HalamanLaporan): string {
  return h === "aset" ? "Daftar aset" : NAMA_LAPORAN[h];
}

export function KartuLaporanTertutup({ halaman, dasar }: { halaman: HalamanLaporan; dasar: string }) {
  return (
    <KartuTertutup judul={`${judulHalaman(halaman)} belum terbuka untuk Anda`} tautan={{ href: `${dasar}/laporan`, label: "Kembali ke Laporan" }}>
      {TEKS_TERTUTUP[halaman]}
    </KartuTertutup>
  );
}
