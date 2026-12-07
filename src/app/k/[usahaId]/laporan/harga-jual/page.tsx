import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { hitungKini } from "../../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { potongHargaJual } from "@/inti/tampil/laporan/harga-jual";
import type { DtoHargaJual } from "@/inti/tampil/laporan/jenis";
import { NAMA_LAPORAN, TEKS_KOSONG } from "@/inti/tampil/laporan/nama";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { GAYA_TAUTAN_LANJUT, Kartu, Kosong } from "@/ui/dasar";
import { BarisNilai } from "@/ui/rincian";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";
import { BelumAda, KOLOM_LENGKET, SEL_ANGKA_PADAT, SEL_LABEL_PADAT, SEL_PADAT, TR_BARIS, TR_KEPALA, Tabel } from "@/ui/tabel";

export const metadata: Metadata = { title: "Riwayat harga jual" };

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
          <Kosong ikon="harga-jual">{TEKS_KOSONG.harga_jual}</Kosong>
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

function rpKg(n: number | null): ReactNode {
  return n == null ? <BelumAda /> : `${formatRupiah(n)}/kg`;
}

/** Sel rupiah: nilai null tampil sebagai BelumAda (§9 butir 9), bukan "—" polos. */
function rp(n: number | null): ReactNode {
  return n == null ? <BelumAda /> : formatRupiah(n);
}

function TautanPenjualan({ href }: { href: string | null }) {
  return href ? (
    <Link href={href} className={`${GAYA_TAUTAN_LANJUT} self-start`}>
      Lihat penjualan ›
    </Link>
  ) : null;
}

function KartuMusim({ m }: { m: MusimHarga }) {
  return (
    <Kartu judul={m.nama}>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold text-redup">Rata-rata</span>
        <span className="num break-words text-[28px] font-extrabold leading-none">{rpKg(m.rata_rata)}</span>
      </div>
      <div className="flex flex-col divide-y divide-garis border-t border-garis">
        <BarisNilai label="Terendah sampai tertinggi" nilai={m.terendah == null || m.tertinggi == null ? <BelumAda /> : `${formatRupiah(m.terendah)} – ${formatRupiah(m.tertinggi)}`} />
        <BarisNilai label="Bersih per kg" nilai={rpKg(m.bersih_per_kg)} />
        <BarisNilai label="Berat terjual" nilai={`${formatAngka(m.berat_kg)} kg`} />
      </div>
      <TautanPenjualan href={m.href} />
    </Kartu>
  );
}

function TabelHarga({ musim }: { musim: readonly MusimHarga[] }) {
  return (
    <Kartu judul="Harga jual per musim" keterangan="Rupiah per kg. Musim tanpa penjualan tidak ditampilkan.">
      <Tabel judul="Riwayat harga jual per musim (Rp per kg)">
        <thead>
          <tr className={TR_KEPALA}>
            <th scope="col" className={`${SEL_PADAT} ${KOLOM_LENGKET} whitespace-nowrap`}>
              Musim
            </th>
            <th scope="col" className={SEL_ANGKA_PADAT}>Berat (kg)</th>
            <th scope="col" className={SEL_ANGKA_PADAT}>Rata-rata</th>
            <th scope="col" className={SEL_ANGKA_PADAT}>Terendah</th>
            <th scope="col" className={SEL_ANGKA_PADAT}>Tertinggi</th>
            <th scope="col" className={SEL_ANGKA_PADAT}>Bersih/kg</th>
            <th scope="col" className={`${SEL_PADAT} print:hidden`}>
              <span className="sr-only">Tautan</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {musim.map((m) => (
            <tr key={m.siklus_id} className={TR_BARIS}>
              <th scope="row" className={`${SEL_LABEL_PADAT} ${KOLOM_LENGKET} whitespace-nowrap`}>
                {m.nama}
              </th>
              <td className={SEL_ANGKA_PADAT}>{formatAngka(m.berat_kg)}</td>
              <td className={`${SEL_ANGKA_PADAT} font-bold`}>{rp(m.rata_rata)}</td>
              <td className={SEL_ANGKA_PADAT}>{rp(m.terendah)}</td>
              <td className={SEL_ANGKA_PADAT}>{rp(m.tertinggi)}</td>
              <td className={SEL_ANGKA_PADAT}>{rp(m.bersih_per_kg)}</td>
              <td className={`${SEL_PADAT} whitespace-nowrap print:hidden`}>
                {m.href && (
                  <Link href={m.href} className={GAYA_TAUTAN_LANJUT}>
                    Lihat penjualan ›
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </Tabel>
    </Kartu>
  );
}
