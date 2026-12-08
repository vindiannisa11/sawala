import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hitungKini } from "../../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { NAMA_LAPORAN } from "@/inti/tampil/laporan/nama";
import { bolehTanaman, masukanTanaman, potongKelayakan } from "@/modul/tanaman/tampil";
import { hrefLahan } from "@/modul/tanaman/tampil/tujuan";
import { judulIsiProyeksi, kosongLahanIkut, kosongTanpaMusim, teksDasarKelayakan, type PeranTeks } from "@/modul/tanaman/tampil/teks";
import { formatRupiah } from "@/inti/angka";
import { GAYA_TAUTAN_KALIMAT, GAYA_TAUTAN_LANJUT, Kartu, Kosong } from "@/ui/dasar";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";
import { HeroProyeksi, KartuKelayakan, KartuProyeksi, TabelSensitivitas, type GerbangKelayakan } from "./tampil";

export const metadata: Metadata = { title: "Kelayakan dan proyeksi" };

/**
 * Laporan › Kelayakan dan proyeksi (rancangan Tahap 5 §6.1, §6.2, §7.5, D-1, D-19, D-25).
 *
 * - Halaman modul Tanaman: kebun dengan modul lain → `notFound()` (D-1). Gerbang halaman N (`GERBANG_HALAMAN.kelayakan`,
 *   inti); tanpa N → kartu tertutup tanpa angka. Elemen di dalamnya bergerbang `GERBANG_TANAMAN` lewat proyektor.
 * - Mesin hitung sekali (`hitungKini`), `masukanTanaman(hasil)` sekali, lalu `potongKelayakan`. Halaman ini tidak punya
 *   isian; tidak ada komponen klien. Hanya bagian DTO yang diteruskan ke komponen tampil.
 * - Urutan DOM (HP): kepala → kalimat dasar → hero Proyeksi laba (tautan ubah di kakinya, §4.9) → Kelayakan → Proyeksi
 *   → Sensitivitas.
 *   Laptop: dua kolom (kiri hero + pernyataan, kanan tabel sensitivitas).
 * - Kosong: tanpa musim berjalan; tanpa lahan ikut (tanpa tabel); masukan proyeksi kosong (hero meminta isian, PR
 *   disamarkan proyektor); harga acuan kosong (KL-4/5 "—").
 */
export default async function LaporanKelayakan({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();
  const dasar = `/k/${usahaId}`;
  const p = penontonDari(kx);
  const peran: PeranTeks = p.peran === "pemodal" ? "pemodal" : "pengelola";

  if (!bolehHalaman(p, "kelayakan")) {
    return (
      <>
        <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.kelayakan} />
        <KartuLaporanTertutup halaman="kelayakan" dasar={dasar} />
      </>
    );
  }

  const dto = potongKelayakan(masukanTanaman(hasil), p, hariIni);
  if (!dto) {
    // Proyektor bergerbang sama dengan halaman; cabang ini hanya penjaga.
    return (
      <>
        <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.kelayakan} />
        <KartuLaporanTertutup halaman="kelayakan" dasar={dasar} />
      </>
    );
  }

  // Tombol cetak hanya bila ada isi (Tahap 6 D-23); tanpa musim berjalan hanya ada satu kalimat.
  const kepala = <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.kelayakan} musim={dto.musim?.nama ?? null} cetak={dto.kosong !== "tanpa_musim" && !!dto.musim} />;
  const ubah = dto.href_ubah ? (
    <Link href={dto.href_ubah} className={`${GAYA_TAUTAN_LANJUT} self-start print:hidden`}>
      Ubah produktivitas dan harga ›
    </Link>
  ) : null;

  if (dto.kosong === "tanpa_musim" || !dto.musim) {
    return (
      <>
        {kepala}
        <Kartu>
          <Kosong ikon="kelayakan">{kosongTanpaMusim(peran)}</Kosong>
        </Kartu>
      </>
    );
  }

  const dasarTeks =
    peran === "pemodal" && dto.href_ubah ? (
      <p className="text-sm text-redup">
        Dihitung untuk musim berjalan.{" "}
        <Link href={dto.href_ubah} className={`${GAYA_TAUTAN_KALIMAT} print:hidden`}>
          Ganti di Pengaturan › Parameter
        </Link>
        .
      </p>
    ) : (
      <p className="text-sm text-redup">{teksDasarKelayakan(peran)}</p>
    );
  if (dto.kosong === "tanpa_lahan_ikut") {
    return (
      <>
        {kepala}
        {dasarTeks}
        <Kartu>
          <p className="text-base">{kosongLahanIkut(dto.musim.nama, peran)}</p>
          {dto.rencana_biaya != null && (
            // §6.2: PR-3 tetap terlihat sebagai biaya yang sudah direncanakan (N, dari proyektor).
            <p className="text-base">
              Biaya yang sudah direncanakan: <b className="num">{formatRupiah(dto.rencana_biaya)}</b>
            </p>
          )}
          <div className="flex flex-wrap gap-x-5">
            <Link href={hrefLahan(dasar, dto.musim.id)} className={`${GAYA_TAUTAN_LANJUT} print:hidden`}>
              Buka halaman Lahan ›
            </Link>
            {ubah}
          </div>
        </Kartu>
      </>
    );
  }

  // N∧L dari gerbang per baris, bukan dari nilai null (masukan kosong juga memberi null).
  const g: GerbangKelayakan = {
    rc: bolehTanaman(p, "kelayakan.rc_realisasi"),
    bagian: bolehTanaman(p, "proyeksi.bagian"),
    balik_modal: bolehTanaman(p, "proyeksi.balik_modal"),
  };

  // Lahan ikut tanpa luas (KL-1 = 0, lahan ikut ada): PR-1 = 0 sehingga PR-4 = −PR-3, rugi semu. Hero dan kartu
  // Proyeksi tidak dirender; biaya musim tetap terlihat di kartu Kelayakan.
  if (dto.kelayakan && dto.kelayakan.luas_ha === 0) {
    const pesan =
      peran === "pemodal"
        ? "Luas lahan yang ikut musim ini belum diisi, jadi proyeksi laba belum bisa dihitung. Isi luas lahan di Pengaturan › Lahan."
        : "Luas lahan yang ikut musim ini belum diisi, jadi proyeksi laba belum bisa dihitung. Minta Pemodal mengisi luas lahan.";
    return (
      <>
        {kepala}
        {dasarTeks}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start print:grid-cols-1">
          <Kartu>
            <p className="text-base">{pesan}</p>
            <Link href={hrefLahan(dasar, dto.musim.id)} className={`${GAYA_TAUTAN_LANJUT} self-start print:hidden`}>
              Buka halaman Lahan ›
            </Link>
          </Kartu>
          <KartuKelayakan dto={dto} g={g} hrefLahan={hrefLahan(dasar, dto.musim.id)} />
        </div>
      </>
    );
  }
  const petunjukIsi =
    peran === "pemodal" ? "Proyeksi laba muncul setelah produktivitas dan harga jual proyeksi musim ini diisi." : "Minta Pemodal mengisi produktivitas dan harga jual proyeksi.";

  return (
    <>
      {kepala}
      {dasarTeks}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start print:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-4">
          <HeroProyeksi dto={dto} judulIsi={judulIsiProyeksi(peran)} petunjukIsi={petunjukIsi} kaki={ubah} />
          <KartuKelayakan dto={dto} g={g} hrefLahan={hrefLahan(dasar, dto.musim.id)} />
          <KartuProyeksi dto={dto} g={g} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {dto.sensitivitas && <TabelSensitivitas s={dto.sensitivitas} potensi={dto.potensi} />}
        </div>
      </div>
    </>
  );
}
