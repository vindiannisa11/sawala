/**
 * Kartu laporan tertutup (rancangan Tahap 4 D-3, §6.3): halaman yang dibuka langsung tanpa gerbangnya. Kalimat dari
 * `TEKS_TERTUTUP` (nama.ts); tidak memuat angka apa pun. Komponen server.
 */
import Link from "next/link";
import { Kartu } from "@/ui/dasar";
import type { HalamanLaporan } from "@/inti/tampil/laporan/gerbang";
import { NAMA_LAPORAN, TEKS_TERTUTUP } from "@/inti/tampil/laporan/nama";

function judulHalaman(h: HalamanLaporan): string {
  return h === "aset" ? "Daftar aset" : NAMA_LAPORAN[h];
}

export function KartuLaporanTertutup({ halaman, dasar }: { halaman: HalamanLaporan; dasar: string }) {
  return (
    <Kartu judul={`${judulHalaman(halaman)} belum terbuka untuk Anda`}>
      <p className="text-base">{TEKS_TERTUTUP[halaman]}</p>
      <p className="text-base">
        <Link href={`${dasar}/laporan`} className="inline-flex min-h-11 items-center font-bold text-hijau-teks underline underline-offset-2">
          Kembali ke Laporan
        </Link>
      </p>
    </Kartu>
  );
}
