import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongLaba } from "@/inti/tampil/laporan/laba";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { NAMA_LAPORAN } from "@/inti/tampil/laporan/nama";
import { hitungKini } from "../../../../_server/hitung";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";
import { TampilanLaba } from "./tampil";

export const metadata: Metadata = { title: "Laporan · Laba per musim" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/**
 * Laporan › Laba per musim (RANCANGAN §7.3; rancangan Tahap 4 §6.3, D-26; catatan-layar §4.2). Gerbang halaman L
 * (laba dan bagi hasil), diperiksa di sini: layout tidak melindungi anak. `hitungKini` sekali; hanya `DtoLaba` yang
 * dipakai layar. `?musim=` yang bukan musim produksi kebun ini → 404 (§6.1), sesudah gerbang (Pengelola tanpa L tidak
 * bisa menebak id musim lewat beda 404).
 */
export default async function LaporanLaba({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const p = penontonDari(kx);
  const dasar = `/k/${kx.usaha_id}`;
  if (!bolehHalaman(p, "laba")) {
    return (
      <>
        <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.laba} />
        <KartuLaporanTertutup halaman="laba" dasar={dasar} />
      </>
    );
  }
  const musim = satu((await searchParams).musim);
  if (musim && !hasil.inti.laba.musim.some((m) => m.siklus_id === musim)) notFound();
  const dto = potongLaba(p, hasil, { musim: musim || null });
  if (!dto) {
    return (
      <>
        <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.laba} />
        <KartuLaporanTertutup halaman="laba" dasar={dasar} />
      </>
    );
  }
  const nama = dto.semua.find((m) => m.siklus_id === dto.terpilih)?.nama ?? null;

  return (
    <>
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.laba} musim={nama} cetak={dto.semua.length > 0} />
      <TampilanLaba dto={dto} dasar={dasar} pemodal={kx.peran === "pemodal"} />
    </>
  );
}
