import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { bulat } from "@/inti/hitung/bantu";
import { formatRupiah } from "@/inti/angka";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongBagiHasil } from "@/inti/tampil/laporan/bagi-hasil";
import { muatLaporan } from "@/inti/tampil/laporan/muat";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { NAMA_LAPORAN, TEKS_KOSONG } from "@/inti/tampil/laporan/nama";
import { hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import type { BarisPembayaran } from "@/inti/tampil/laporan/jenis";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { hitungKini } from "../../../../_server/hitung";
import { LembarHapus } from "@/ui/lembar-hapus";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";
import { aksiCatatBayarBagiHasil, aksiHapusBayarBagiHasil, aksiUbahBayarBagiHasil } from "./aksi";
import { LembarBayarBagiHasil, type PilihanBayar } from "./lembar-bayar";
import { teksPerlakuanRugi } from "./kartu-musim";
import { TampilanBagiHasil, judulBagiHasil } from "./tampil";
import { GAYA_TAUTAN_KALIMAT } from "@/ui/dasar";

export const metadata: Metadata = { title: "Bagi hasil" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/**
 * Laporan › Bagi hasil (RANCANGAN §7.3, §3.2; rancangan Tahap 4 §6.3, D-5, D-7, D-15; catatan-layar §4.3). Gerbang
 * halaman L, diperiksa di sini (layout tidak melindungi anak). `hitungKini` sekali; `muatLaporan` hanya memuat untuk
 * Pemodal (catatan pembayaran). Pengelola (L) membaca saja: tanpa tombol, tanpa Ubah/Hapus.
 *
 * Pulau klien hanya menerima bagian DTO (`bayar.pilihan`, angka sisa per musim) dan id pembayaran milik baris yang
 * terlihat. `?bayar={siklus_id}` membuka lembar Catat pembayaran dengan musim itu (ux S-4) bila musim itu masih punya
 * sisa; nilai lain diabaikan.
 */
export default async function LaporanBagiHasil({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hasil, hariIni } = await hitungKini(usahaId);
  const p = penontonDari(kx);
  const dasar = `/k/${kx.usaha_id}`;
  const dto = bolehHalaman(p, "bagi_hasil") ? potongBagiHasil(p, hasil, await muatLaporan(kx)) : null;
  if (!dto) {
    return (
      <>
        <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.bagi_hasil} />
        <KartuLaporanTertutup halaman="bagi_hasil" dasar={dasar} />
      </>
    );
  }
  const pemodal = kx.peran === "pemodal";
  const bayarQ = satu((await searchParams).bayar) || null;
  const hrefNeraca = hrefLaporan(dasar, "neraca");

  let tombolBayar = null;
  let aksiBaris: ((b: BarisPembayaran) => ReactNode) | undefined;
  if (pemodal && dto.bayar) {
    const aksiCatat = aksiCatatBayarBagiHasil.bind(null, usahaId);
    const aksiUbah = aksiUbahBayarBagiHasil.bind(null, usahaId);
    const aksiHapus = aksiHapusBayarBagiHasil.bind(null, usahaId);
    const umum = { usahaId: kx.usaha_id, penggunaId: kx.pengguna.id, hariIni, hrefNeraca };
    tombolBayar = (
      <LembarBayarBagiHasil
        {...umum}
        aksi={aksiCatat}
        pilihan={dto.bayar.pilihan}
        boleh={dto.bayar.boleh}
        teksMati={TEKS_KOSONG.bayar_tanpa_sisa}
        bukaAwal={bayarQ}
      />
    );
    // Ubah butuh musim pembayaran: `BarisPembayaran.siklus_id` (DTO; halaman tidak membaca `hasil.data`).
    const musimDto = new Map(dto.musim.map((m) => [m.siklus_id, m]));
    aksiBaris = (b) => {
      const siklus_id = b.siklus_id;
      const m = musimDto.get(siklus_id);
      const pilihan: PilihanBayar[] =
        siklus_id && m && m.ditutup && m.tanggal_tutup && m.sisa != null
          ? [{ siklus_id, nama: m.nama, sisa_bulat: bulat(m.sisa + b.jumlah), tanggal_min: m.tanggal_tutup }]
          : [];
      return (
        <>
          {siklus_id && pilihan.length > 0 && (
            <LembarBayarBagiHasil
              {...umum}
              aksi={aksiUbah}
              pilihan={pilihan}
              boleh
              awal={{ id: b.id, siklus_id, tanggal: b.tanggal, jumlah: b.jumlah, catatan: b.catatan }}
              kecil
            />
          )}
          <LembarHapus
            aksi={aksiHapus}
            usahaId={kx.usaha_id}
            penggunaId={kx.pengguna.id}
            tombolBuka="Hapus"
            judul={`Hapus pembayaran bagi hasil ${formatRupiah(b.jumlah)}?`}
            keterangan={
              <>
                Pembayaran <b className="num">{formatRupiah(b.jumlah)}</b> tanggal {tanggalPendek(b.tanggal)} untuk {b.musim} dihapus. Hutang bagi
                hasil musim itu kembali bertambah. Pembayaran yang dihapus tetap tercatat di Riwayat perubahan.
              </>
            }
            tombol="Ya, hapus pembayaran"
            isianTersembunyi={{ id: b.id }}
            kecil
          />
        </>
      );
    };
  }

  return (
    <>
      <KepalaLaporan dasar={dasar} judul={judulBagiHasil(dto)} cetak />
      <p className="text-base text-redup">
        {teksPerlakuanRugi(dto.perlakuan_label)}
        {pemodal && (
          <span className="print:hidden">
            {" "}
            <Link href={`${dasar}/pengaturan/parameter`} className={GAYA_TAUTAN_KALIMAT}>
              Ubah di Pengaturan › Parameter
            </Link>
          </span>
        )}
      </p>
      <TampilanBagiHasil dto={dto} tombolBayar={tombolBayar} aksiBaris={aksiBaris} hrefTutup={pemodal ? hrefLaporan(dasar, "tutup_buku") : null} />
    </>
  );
}
