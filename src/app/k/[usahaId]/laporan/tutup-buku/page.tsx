import type { Metadata } from "next";
import { notFound } from "next/navigation";
import * as A from "@/inti/akses";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongTutupBuku } from "@/inti/tampil/laporan/tutup-buku";
import { muatLaporan, muatTutupBuku } from "@/inti/tampil/laporan/muat";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { NAMA_LAPORAN } from "@/inti/tampil/laporan/nama";
import { teksBatalIsi, teksJadikanBerjalan, teksKonfirmasi } from "@/inti/tampil/laporan/teks";
import { hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import { hitungKini } from "../../../../_server/hitung";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";
import { aksiBatalTutupBuku, aksiGagalPanen, aksiTutupBuku } from "./aksi";
import { BatalTutupBuku } from "./batal";
import { FormulirTutup } from "./formulir";
import { TombolGagalPanen } from "./gagal-panen";
import { TampilanTutupBuku } from "./tampil";

export const metadata: Metadata = { title: "Laporan · Tutup buku musim" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/**
 * Laporan › Tutup buku musim (RANCANGAN §7.3; rancangan Tahap 4 §6.3, D-9, D-12..D-14; catatan-layar §4.4). Pemodal
 * saja (gerbang halaman + tindakan `kelola_musim`), diperiksa di sini: layout tidak melindungi anak. `hitungKini` sekali;
 * `muatTutupBuku` menjalankan pratinjau (sidik) untuk musim terpilih pada `?tanggal=`.
 *
 * `?musim=` yang bukan musim produksi kebun ini → 404 (§6.1), sesudah gerbang. `?selesai=1` (sesudah tutup) dan
 * `?batal=1` (sesudah batal) hanya memunculkan pesan berhasil (ux S-4); halaman tetap membaca keadaan sekarang.
 * Pulau klien hanya menerima bagian DTO (`formulir`, `konfirmasi`, angka lama) dan teks yang sudah disusun di sini.
 */
export default async function LaporanTutupBuku({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hasil, hariIni } = await hitungKini(usahaId);
  const p = penontonDari(kx);
  const dasar = `/k/${kx.usaha_id}`;
  const tertutup = (
    <>
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.tutup_buku} />
      <KartuLaporanTertutup halaman="tutup_buku" dasar={dasar} />
    </>
  );
  if (!bolehHalaman(p, "tutup_buku") || !A.bolehKx(kx, "kelola_musim")) return tertutup;

  const q = await searchParams;
  const musimQ = satu(q.musim);
  if (musimQ && !hasil.inti.laba.musim.some((m) => m.siklus_id === musimQ)) notFound();
  const tanggalQ = satu(q.tanggal) || null;

  const [laporan, tutup] = await Promise.all([muatLaporan(kx), muatTutupBuku(kx, hasil, hariIni, { musim: musimQ || null, tanggal: tanggalQ })]);
  const dto = potongTutupBuku(p, hasil, hariIni, { ...laporan, ...tutup });
  if (!dto) return tertutup;

  const musim = dto.musim;
  const penggunaId = kx.pengguna.id;
  const umum = { usahaId: kx.usaha_id, penggunaId };

  let formulir = null;
  let gagalPanen = null;
  let batal = null;
  if (musim && dto.mode === "terbuka") {
    const teks = dto.konfirmasi
      ? teksKonfirmasi({ musim: musim.nama, tanggal_buka: musim.tanggal_buka, ...dto.konfirmasi })
      : null;
    const saran = dto.periksa.filter((b) => b.tingkat === "saran" && !b.lulus).map((b) => b.judul);
    formulir = (
      <FormulirTutup
        key={dto.formulir?.tanggal ?? "tanpa-tanggal"}
        {...umum}
        aksi={aksiTutupBuku.bind(null, usahaId)}
        musim={{ id: musim.id, nama: musim.nama }}
        formulir={dto.formulir}
        boleh={dto.boleh_tutup}
        konfirmasi={dto.konfirmasi}
        teks={teks}
        saran={saran}
        teksJadikan={dto.formulir?.berjalan_baru ? teksJadikanBerjalan(dto.formulir.berjalan_baru.nama) : null}
        alamat={`${dasar}/laporan/tutup-buku`}
        hrefSelesai={hrefLaporan(dasar, "tutup_buku", { musim: musim.id, selesai: "1" }) ?? `${dasar}/laporan/tutup-buku`}
      />
    );
    if (dto.gagal_panen?.tampil) {
      gagalPanen = <TombolGagalPanen {...umum} aksi={aksiGagalPanen.bind(null, usahaId)} siklusId={musim.id} nilai={dto.gagal_panen.nilai} />;
    }
  }
  if (musim && dto.mode === "ditutup" && dto.ditutup?.boleh_batal) {
    batal = (
      <BatalTutupBuku
        {...umum}
        aksi={aksiBatalTutupBuku.bind(null, usahaId)}
        tutupBukuId={dto.ditutup.tutup_buku_id}
        musim={musim.nama}
        bagianPengelola={dto.bagi_hasil?.bagian_pengelola ?? null}
        dibayarkan={dto.bagi_hasil?.dibayarkan ?? null}
        teksEntri={teksBatalIsi(dto.ditutup.banyak_entri)}
        hrefSesudah={hrefLaporan(dasar, "tutup_buku", { musim: musim.id, batal: "1" }) ?? `${dasar}/laporan/tutup-buku`}
      />
    );
  }

  return (
    <>
      {/* Cetak hanya bila ada musim yang bisa dibaca; gerbang ganda (halaman + kelola_musim) sudah di atas. */}
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.tutup_buku} musim={musim?.nama ?? null} cetak={!!musim && (dto.mode === "terbuka" || dto.mode === "ditutup")} />
      <TampilanTutupBuku
        dto={dto}
        dasar={dasar}
        selesai={satu(q.selesai) === "1"}
        dibatalkan={satu(q.batal) === "1"}
        formulir={formulir}
        gagalPanen={gagalPanen}
        batal={batal}
      />
    </>
  );
}
