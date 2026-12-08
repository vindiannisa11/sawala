import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { susunKelompokLaporan } from "@/inti/tampil/laporan/indeks";
import type { KelompokSubNav } from "../nav";
import { IKON_LAPORAN } from "./_bagian/ikon";

/**
 * Daftar sub-menu Laporan untuk sidebar laptop (Pemodal dan Pengelola). Membaca sumber tunggal `susunKelompokLaporan`
 * yang sama dengan indeks Laporan (`/laporan`) sehingga urutan kelompok, gerbang izin, dan tanda nonaktif identik.
 */
export function daftarMenuLaporan(penonton: Penonton): KelompokSubNav[] {
  return susunKelompokLaporan(penonton).map((g) => ({
    judul: g.judul,
    butir: g.butir.map((b) => ({
      kunci: b.kode,
      label: b.label,
      href: b.href,
      tanda: b.tanda,
      ikon: IKON_LAPORAN[b.kode],
    })),
  }));
}
