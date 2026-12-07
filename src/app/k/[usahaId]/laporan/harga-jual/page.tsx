import type { Metadata } from "next";
import Link from "next/link";
import { hitungKini } from "../../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { potongHargaJual } from "@/inti/tampil/laporan/harga-jual";
import type { DtoHargaJual } from "@/inti/tampil/laporan/jenis";
import { NAMA_LAPORAN, TEKS_KOSONG } from "@/inti/tampil/laporan/nama";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { Kartu } from "@/ui/dasar";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";

export const metadata: Metadata = { title: "Laporan · Riwayat harga jual" };

type MusimHarga = DtoHargaJual["musim"][number];

/** Batas tampilan kartu di HP: sampai dua musim satu kartu per musim; tiga atau lebih memakai tabel. */
const BATAS_KARTU = 2;

/**
 * Laporan › Riwayat harga jual (AK-3; rancangan Tahap 4 §6.3; catatan-layar §4.11; keputusan kritik: akuntansi W-1
 * no. 5, ux S-6).
 *
 * - Gerbang halaman L (sama dengan Buku › Penjualan). Proyektor memberi satu baris per musim produksi, termasuk yang
 *   beratnya 0 (nilai null); layar hanya menampilkan musim dengan berat > 0.
 * - HP: satu atau dua musim → satu kartu per musim (rata-rata besar, rentang, bersih/kg, berat); tiga atau lebih →
 *   tabel dengan kolom musim lengket. Laptop: selalu tabel. "Lihat penjualan ›" hanya bila href ada (gerbang L).
 * - Tabel di dalam `overflow-x-auto` sehingga halaman tidak bergulir mendatar di 375 px.
 */
export default async function LaporanHargaJual({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const p = penontonDari(kx);
  const kepala = <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.harga_jual} />;
  const dto = bolehHalaman(p, "harga_jual") ? potongHargaJual(p, hasil) : null;
  if (!dto) {
    return (
      <>
        {kepala}
        <KartuLaporanTertutup halaman="harga_jual" dasar={dasar} />
      </>
    );
  }

  const musim = dto.musim.filter((m) => m.berat_kg > 0);
  if (dto.belum_ada_penjualan || musim.length === 0) {
    return (
      <>
        {kepala}
        <Kartu>
          <p className="text-base text-redup">{TEKS_KOSONG.harga_jual}</p>
        </Kartu>
      </>
    );
  }

  const kartu = musim.length <= BATAS_KARTU;
  // Cetak (Tahap 6 D-23, ux W-5): selalu tabel tegak (6 kolom), kartu HP tidak dicetak.
  return (
    <>
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.harga_jual} cetak />
      {kartu && (
        <div className="flex flex-col gap-3 lg:hidden print:hidden">
          {musim.map((m) => (
            <KartuMusim key={m.siklus_id} m={m} />
          ))}
        </div>
      )}
      <div className={kartu ? "hidden lg:block print:block" : ""}>
        <TabelHarga musim={musim} />
      </div>
    </>
  );
}

function rpKg(n: number | null): string {
  return n == null ? "—" : `${formatRupiah(n)}/kg`;
}

function TautanPenjualan({ href }: { href: string | null }) {
  return href ? (
    <Link href={href} className="inline-flex min-h-11 items-center self-start text-sm font-bold text-hijau-teks">
      Lihat penjualan ›
    </Link>
  ) : null;
}

function KartuMusim({ m }: { m: MusimHarga }) {
  return (
    <Kartu judul={m.nama}>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold text-redup">Rata-rata</span>
        <span className="break-words text-[26px] font-extrabold leading-tight tracking-tight">{rpKg(m.rata_rata)}</span>
      </div>
      <dl className="flex flex-col text-base">
        <div className="flex items-baseline justify-between gap-3 border-t border-garis/60 py-1.5">
          <dt className="text-redup">Terendah – tertinggi</dt>
          <dd className="shrink-0 text-right font-bold">
            {formatRupiah(m.terendah)} – {formatRupiah(m.tertinggi)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-garis/60 py-1.5">
          <dt className="text-redup">Bersih per kg</dt>
          <dd className="shrink-0 text-right font-bold">{rpKg(m.bersih_per_kg)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-garis/60 py-1.5">
          <dt className="text-redup">Berat terjual</dt>
          <dd className="shrink-0 text-right font-bold">{formatAngka(m.berat_kg)} kg</dd>
        </div>
      </dl>
      <TautanPenjualan href={m.href} />
    </Kartu>
  );
}

const SEL = "whitespace-nowrap px-2 py-1.5";
const SEL_ANGKA = `${SEL} num text-right`;

function TabelHarga({ musim }: { musim: readonly MusimHarga[] }) {
  return (
    <Kartu judul="Harga jual per musim" keterangan="Rupiah per kg. Musim tanpa penjualan tidak ditampilkan.">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Riwayat harga jual per musim (Rp per kg)</caption>
          <thead>
            <tr className="border-b-2 border-rangka text-left">
              <th scope="col" className={`${SEL} sticky left-0 bg-kartu font-bold`}>
                Musim
              </th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Berat (kg)</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Rata-rata</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Terendah</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Tertinggi</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Bersih/kg</th>
              <th scope="col" className={`${SEL} font-bold print:hidden`}>
                <span className="sr-only">Tautan</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {musim.map((m) => (
              <tr key={m.siklus_id} className="border-b border-garis/60">
                <th scope="row" className={`${SEL} sticky left-0 bg-kartu text-left font-semibold`}>
                  {m.nama}
                </th>
                <td className={SEL_ANGKA}>{formatAngka(m.berat_kg)}</td>
                <td className={`${SEL_ANGKA} font-bold`}>{formatRupiah(m.rata_rata)}</td>
                <td className={SEL_ANGKA}>{formatRupiah(m.terendah)}</td>
                <td className={SEL_ANGKA}>{formatRupiah(m.tertinggi)}</td>
                <td className={SEL_ANGKA}>{formatRupiah(m.bersih_per_kg)}</td>
                <td className={`${SEL} print:hidden`}>
                  {m.href && (
                    <Link href={m.href} className="inline-flex min-h-11 items-center font-bold text-hijau-teks">
                      Lihat penjualan ›
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Kartu>
  );
}
