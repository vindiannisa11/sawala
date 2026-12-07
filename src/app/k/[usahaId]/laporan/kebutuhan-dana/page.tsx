import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { bolehKx } from "@/inti/akses";
import { hitungKini } from "../../../../_server/hitung";
import type { KodeKebutuhan } from "@/inti/tampil/dashboard/jenis";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { kebutuhanBelumBisaDihitung } from "@/inti/tampil/dashboard/teks";
import { potongDana } from "@/inti/tampil/dana";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import type { DtoLaporanKebutuhan } from "@/inti/tampil/laporan/jenis";
import { potongLaporanKebutuhan } from "@/inti/tampil/laporan/kebutuhan";
import { NAMA_LAPORAN } from "@/inti/tampil/laporan/nama";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { formatRupiah } from "@/inti/angka";
import { ChipStatus } from "@/ui/dasar";
import { GrafikKebutuhanDana } from "../../_dashboard/grafik-kebutuhan";
import { propsKirimDashboard } from "../../_dashboard/judul";
import { aksiKirimDana } from "../../buku/dana/aksi";
import { LembarKirimDana } from "../../buku/dana/lembar-kirim";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";

export const metadata: Metadata = { title: "Laporan · Kebutuhan dana" };

/**
 * Laporan › Kebutuhan dana (rancangan Tahap 4 §6.3; catatan-layar §4.10; keputusan kritik: akuntansi W-3, ux S-6/S-7).
 *
 * - Gerbang halaman N. `GrafikKebutuhanDana` Dashboard dipakai ulang apa adanya (`id={null}`, tanpa "Laporan
 *   lengkap"), dengan DTO dan masukan kosong yang sama dengan SR-9.
 * - Rincian satu kartu per suku: DN-1 daftar hutang (sudah disaring proyektor: sisa > 0, jatuh tempo ≤ 30 hari,
 *   termasuk yang lewat; Σ daftar = DN-1, keputusan 25), DN-2/DN-3 sisa rencana per sub kategori, DN-4 laju × 30,
 *   DN-5 sisa dana operasional dengan tombol "Kirim dana operasional" (Pemodal; lembar Buku › Dana dipakai ulang).
 * - Urutan DOM: grafik lalu rincian, tombol kirim sesudah angkanya. Laptop: dua kolom (grafik kiri, rincian kanan).
 * - Kebun tanpa rencana dan tanpa hutang: grafik menulis `TEKS_KEBUTUHAN_KOSONG`; rincian tidak dirender.
 */
export default async function LaporanKebutuhanDana({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const p = penontonDari(kx);
  const kepala = <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.kebutuhan_dana} />;
  const dto = bolehHalaman(p, "kebutuhan_dana") ? potongLaporanKebutuhan(p, hasil, hariIni) : null;
  if (!dto) {
    return (
      <>
        {kepala}
        <KartuLaporanTertutup halaman="kebutuhan_dana" dasar={dasar} />
      </>
    );
  }

  const g = dto.grafik;
  const kosong = kebutuhanBelumBisaDihitung({ perlu_disiapkan: g.perlu, ada_rencana: g.ada_rencana, ada_hutang: g.ada_hutang });
  const kirim = dto.boleh_kirim
    ? propsKirimDashboard(potongDana(hasil, hariIni, { bolehKelola: bolehKx(kx, "kelola_dana_hutang") }), {
        aksi: aksiKirimDana.bind(null, usahaId),
        usahaId,
        penggunaId: kx.pengguna.id,
      })
    : null;

  return (
    <>
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.kebutuhan_dana} cetak />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)] lg:items-start print:grid-cols-1">
        <GrafikKebutuhanDana data={g} id={null} adaRencana={g.ada_rencana} adaHutang={g.ada_hutang} />
        {!kosong && <RincianKebutuhan dto={dto} hariIni={hariIni} tombolKirim={kirim ? <LembarKirimDana {...kirim} /> : null} />}
      </div>
    </>
  );
}

function nilaiSuku(dto: DtoLaporanKebutuhan, kode: KodeKebutuhan): { label: string; nilai: number } {
  const b = dto.grafik.baris.find((x) => x.kode === kode);
  return { label: b?.label ?? kode, nilai: b?.nilai ?? 0 };
}

/** Satu kartu suku DN: label dan Rupiah di kepala, rincian di bawahnya. */
function KartuSuku({ judul, nilai, children }: { judul: string; nilai: number; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-kartu border-2 border-rangka bg-kartu p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 break-words text-base font-extrabold">{judul}</h2>
        <span className="shrink-0 text-base font-extrabold">{formatRupiah(Math.abs(nilai))}</span>
      </div>
      {children}
    </section>
  );
}

function DaftarNilai({ baris, kosong }: { baris: readonly { nama: string; nilai: number }[]; kosong: string }) {
  if (baris.length === 0) return <p className="text-sm text-redup">{kosong}</p>;
  return (
    <ul className="flex flex-col">
      {baris.map((b, i) => (
        <li key={`${i}-${b.nama}`} className="flex items-baseline justify-between gap-3 border-t border-garis/60 py-1.5 text-base first:border-t-0">
          <span className="min-w-0 break-words">{b.nama}</span>
          <span className="num shrink-0">{formatRupiah(b.nilai)}</span>
        </li>
      ))}
    </ul>
  );
}

function RincianKebutuhan({ dto, hariIni, tombolKirim }: { dto: DtoLaporanKebutuhan; hariIni: string; tombolKirim: ReactNode }) {
  const dn1 = nilaiSuku(dto, "DN-1");
  const dn2 = nilaiSuku(dto, "DN-2");
  const dn3 = nilaiSuku(dto, "DN-3");
  const dn4 = nilaiSuku(dto, "DN-4");
  const dn5 = nilaiSuku(dto, "DN-5");
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <KartuSuku judul={dn1.label} nilai={dn1.nilai}>
        {dto.hutang_30.length === 0 ? (
          <p className="text-sm text-redup">Tidak ada hutang yang jatuh tempo dalam 30 hari.</p>
        ) : (
          <ul className="flex flex-col">
            {dto.hutang_30.map((h, i) => (
              <li key={`${i}-${h.href}`} className="flex items-baseline justify-between gap-3 border-t border-garis/60 py-1.5 text-base first:border-t-0">
                <span className="min-w-0 break-words">
                  <Link href={h.href} className="inline-flex min-h-11 items-center font-semibold text-hijau underline">
                    {h.pihak || "Hutang"}
                  </Link>
                  <span className="block text-xs text-redup">
                    Jatuh tempo {tanggalPendek(h.jatuh_tempo)}
                    {h.jatuh_tempo < hariIni && (
                      <span className="ml-1.5 align-middle">
                        <ChipStatus nada="perhatian" label="Lewat" />
                      </span>
                    )}
                  </span>
                </span>
                <span className="num shrink-0">{formatRupiah(h.sisa)}</span>
              </li>
            ))}
          </ul>
        )}
      </KartuSuku>
      <KartuSuku judul={dn2.label} nilai={dn2.nilai}>
        <DaftarNilai baris={dto.sisa_tk} kosong="Tidak ada sisa rencana Tenaga Kerja." />
      </KartuSuku>
      <KartuSuku judul={dn3.label} nilai={dn3.nilai}>
        <DaftarNilai baris={dto.sisa_saprodi} kosong="Tidak ada sisa rencana Saprodi." />
      </KartuSuku>
      <KartuSuku judul={dn4.label} nilai={dn4.nilai}>
        <p className="text-sm text-redup">
          {dto.laju_per_hari != null ? `Laju belanja ${formatRupiah(dto.laju_per_hari)} per hari × 30 hari.` : "Laju belanja belum bisa dihitung."}
        </p>
      </KartuSuku>
      <KartuSuku judul={dn5.label} nilai={dn5.nilai}>
        <p className="text-sm text-redup">Sisa dana operasional di tangan Pengelola mengurangi dana yang perlu disiapkan.</p>
        {tombolKirim}
      </KartuSuku>
    </div>
  );
}
