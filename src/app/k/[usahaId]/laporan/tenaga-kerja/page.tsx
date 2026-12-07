import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { hitungKini } from "../../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import type { DtoTenagaKerja } from "@/inti/tampil/laporan/jenis";
import { NAMA_LAPORAN, TEKS_KOSONG } from "@/inti/tampil/laporan/nama";
import { potongTenagaKerja } from "@/inti/tampil/laporan/tenaga-kerja";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { GAYA_TAUTAN_MANDIRI, Kartu, Kosong, TautanTombol } from "@/ui/dasar";
import { BelumAda, SEL_ANGKA_PADAT, SEL_LABEL_PADAT, SEL_NIHIL, SEL_PADAT, TR_BARIS, TR_KEPALA, Tabel } from "@/ui/tabel";
import { GrafikPeringkat, type ButirPeringkat } from "@/ui/grafik/peringkat";
import { KepalaLaporan } from "../_bagian/kepala";
import { Ubin } from "@/ui/ubin";
import { BarisNilai } from "@/ui/rincian";
import { KartuLaporanTertutup } from "../_bagian/tertutup";

export const metadata: Metadata = { title: "Tenaga kerja" };

/**
 * Laporan › Tenaga kerja (rancangan Tahap 4 §6.3, §7, D-3; catatan-layar §4.9; keputusan kritik: ux S-5, S-6).
 *
 * - Gerbang halaman T (D-3): tanpa T kartu tertutup (proyektor juga memberi null). Di dalam halaman, bagian kegiatan
 *   selalu ada; upah dan kasbon upah mewarisi gerbangnya sendiri (null → bagian itu tidak dirender sama sekali).
 * - Urutan: ubin TK-3 / TK-4 / TK-13 / TK-11 ("sejak TK-2") → Upah (TK-10, TK-5/6, TK-7, TK-8, TK-12) → grafik
 *   batang berperingkat Orang-HOK per jenis kegiatan (TK-9; "Tanpa jenis" di akhir) → tabel per lahan.
 * - Satuan: TK-5, TK-6, TK-7 dalam Orang-HOK; TK-8 dan TK-10 dalam Rupiah.
 * - Ubin 2 kolom di HP, 4 kolom di laptop; nilai boleh pindah baris (375 px). Tabel di dalam `overflow-x-auto`.
 */
export default async function LaporanTenagaKerja({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const p = penontonDari(kx);
  const kepala = <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.tenaga_kerja} />;
  const dto = bolehHalaman(p, "tenaga_kerja") ? potongTenagaKerja(p, hasil) : null;
  if (!dto) {
    return (
      <>
        {kepala}
        <KartuLaporanTertutup halaman="tenaga_kerja" dasar={dasar} />
      </>
    );
  }

  const g = dto.kegiatan;
  const kosong = g.orang_hok === 0 && g.hari_kerja === 0 && g.per_jenis.every((b) => b.orang_hok === 0);
  const sejak = g.awal ? `sejak ${tanggalPendek(g.awal)}` : undefined;
  const hrefCatat = `${dasar}/catatan/kegiatan`;

  return (
    <>
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.tenaga_kerja} cetak={!kosong || !!dto.upah} />
      {kosong ? (
        <Kartu>
          <Kosong
            ikon="tenaga-kerja"
            aksi={
              <TautanTombol href={hrefCatat} ragam="utama" ukuran="padat" className="print:hidden">
                Catat kegiatan
              </TautanTombol>
            }
          >
            {TEKS_KOSONG.tenaga_kerja}
          </Kosong>
        </Kartu>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Ubin judul="Orang-HOK tercatat" nilai={formatAngka(g.orang_hok)} keterangan={sejak} />
          <Ubin judul="Pekerja harian" nilai={formatAngka(g.harian)} keterangan={sejak ? `Orang-HOK ${sejak}` : "Orang-HOK"} />
          <Ubin judul="Hari kerja" nilai={formatAngka(g.hari_kerja, 0)} keterangan={sejak} />
          <Ubin judul="Olah lahan per 1.000 m²" nilai={formatAngka(g.olah_per_1000)} keterangan="Orang-HOK" />
        </div>
      )}

      {dto.upah && <KartuUpah upah={dto.upah} kasbon={dto.kasbon} />}

      {!kosong && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,340px)] lg:items-start print:grid-cols-1">
          <GrafikPeringkat
            judul="Orang-HOK per jenis kegiatan"
            satuan="Orang-HOK"
            kolomNama="Jenis kegiatan"
            pesanKosong={TEKS_KOSONG.tenaga_kerja}
            tautanKosong={{ href: hrefCatat, teks: "Catat kegiatan" }}
            baris={butirPerJenis(g.per_jenis)}
          />
          {g.per_lahan.length > 0 && <TabelPerLahan baris={g.per_lahan} />}
        </div>
      )}
    </>
  );
}

/**
 * Baris grafik TK-9. Baris kegiatan tanpa jenis ditandai `akhir` lewat penanda DTO `tanpa_jenis` (bukan nama), sehingga
 * jenis yang kebetulan bernama "Tanpa jenis" tetap diperingkat biasa.
 */
function butirPerJenis(per_jenis: DtoTenagaKerja["kegiatan"]["per_jenis"]): ButirPeringkat[] {
  return per_jenis.map((b, i) => ({
    kunci: `${i}`,
    nama: b.nama,
    nilai: b.orang_hok,
    porsi: b.porsi,
    akhir: b.tanpa_jenis,
  }));
}

/** Baris nilai Upah (§4.8) dengan tautan lanjut opsional di bawah labelnya. */
function BarisUpah({ label, nilai, href, teksTautan }: { label: ReactNode; nilai: ReactNode; href?: string; teksTautan?: string }) {
  return (
    <BarisNilai
      label={label}
      nilai={nilai}
      keterangan={
        href && teksTautan ? (
          <Link href={href} className={GAYA_TAUTAN_MANDIRI}>
            {teksTautan}
          </Link>
        ) : undefined
      }
    />
  );
}

function KartuUpah({ upah, kasbon }: { upah: NonNullable<DtoTenagaKerja["upah"]>; kasbon: DtoTenagaKerja["kasbon"] }) {
  return (
    <Kartu judul="Upah" keterangan="Dari transaksi kategori Tenaga Kerja dan kegiatan pekerja harian.">
      <div className="flex flex-col divide-y divide-garis">
        <BarisUpah label="Upah per Orang-HOK" nilai={upah.per_orang_hok == null ? <BelumAda /> : formatRupiah(upah.per_orang_hok)} />
        <BarisUpah label="HOK dibayar dalam periode" nilai={`${formatAngka(upah.hok_dalam)} Orang-HOK`} />
        <BarisUpah label="HOK dibayar sebelum periode" nilai={`${formatAngka(upah.hok_sebelum)} Orang-HOK`} />
        <BarisUpah label="Kerja tercatat belum dibayar" nilai={`${formatAngka(upah.belum_dibayar)} Orang-HOK`} />
        <BarisUpah
          label="Perkiraan upah belum dicatat"
          nilai={formatRupiah(upah.perkiraan)}
          href={upah.href}
          teksTautan="Lihat kegiatan pekerja harian"
        />
        {kasbon && (
          <BarisUpah
            label="Kasbon upah terbuka"
            nilai={kasbon.banyak > 0 ? formatRupiah(kasbon.total) : "Tidak ada"}
            href={kasbon.banyak > 0 ? kasbon.href : undefined}
            teksTautan={kasbon.banyak > 0 ? `${kasbon.banyak} kasbon${kasbon.tertua ? `, tertua ${tanggalPendek(kasbon.tertua)}` : ""}` : undefined}
          />
        )}
      </div>
    </Kartu>
  );
}

function TabelPerLahan({ baris }: { baris: DtoTenagaKerja["kegiatan"]["per_lahan"] }) {
  return (
    <Kartu judul="Per lahan" className="min-w-0">
      <Tabel judul="Orang-HOK per lahan">
        <thead>
          <tr className={TR_KEPALA}>
            <th scope="col" className={`${SEL_PADAT} whitespace-nowrap`}>
              Lahan
            </th>
            <th scope="col" className={SEL_ANGKA_PADAT}>
              Orang-HOK
            </th>
          </tr>
        </thead>
        <tbody>
          {baris.map((b, i) => (
            <tr key={`${i}-${b.kode}`} className={`${TR_BARIS} ${b.orang_hok === 0 ? SEL_NIHIL : ""}`}>
              <th scope="row" className={SEL_LABEL_PADAT}>
                {b.kode}
              </th>
              <td className={SEL_ANGKA_PADAT}>{formatAngka(b.orang_hok)}</td>
            </tr>
          ))}
        </tbody>
      </Tabel>
    </Kartu>
  );
}
