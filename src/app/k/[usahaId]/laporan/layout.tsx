import { konteksKini } from "../../../_server/sesi";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman, daftarLaporan, URUTAN_LAPORAN } from "@/inti/tampil/laporan/gerbang";
import { KELOMPOK_LAPORAN, NAMA_LAPORAN, URUTAN_KELOMPOK } from "@/inti/tampil/laporan/nama";
import { hrefIndeksLaporan, hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import { saatCetakWib } from "@/inti/waktu";
import { KopCetak } from "./_bagian/kop-cetak";
import { IKON_LAPORAN } from "./_bagian/ikon";
import { KerangkaLaporan, type KelompokMenuLaporan } from "./menu";

/**
 * Kerangka Laporan (rancangan Tahap 4 §6.1, D-1, D-3; catatan-layar §2). Menu kiri laptop disusun dari gerbang
 * halaman yang sama dengan indeks (`potongIndeksLaporan`): kosong bila `daftarLaporan` kosong (Pengelola
 * "Operasional saja"), selain itu setiap laporan yang halamannya terbuka, ditambah Stok saprodi (selalu, ke `/stok`)
 * dan Kelayakan dan proyeksi (tautan biasa sejak Tahap 5 D-25, gerbang N). Cukup `konteksKini`; mesin hitung tidak
 * dijalankan di sini.
 *
 * Layout tidak melindungi anak: setiap `page.tsx` memeriksa gerbangnya sendiri dan menampilkan kartu tertutup.
 *
 * Kop cetak (Tahap 6 D-23): hanya tampil saat dicetak; nama kebun dan label peran saja (tanpa nama pengguna). Jam
 * cetak awal = saat permintaan, diisi ulang di klien saat `beforeprint`.
 */
export default async function TataLetakLaporan({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const p = penontonDari(kx);
  const dasar = `/k/${usahaId}`;
  const kode = daftarLaporan(p).length === 0 ? [] : URUTAN_LAPORAN.filter((k) => bolehHalaman(p, k));
  const kelompok: KelompokMenuLaporan[] = URUTAN_KELOMPOK.map((judul) => ({
    judul,
    butir: kode
      .filter((k) => KELOMPOK_LAPORAN[k] === judul)
      .map((k) => ({ kunci: k, label: NAMA_LAPORAN[k], href: hrefLaporan(dasar, k), tanda: null, ikon: IKON_LAPORAN[k] })),
  })).filter((g) => g.butir.length > 0);

  return (
    <>
      <KopCetak namaKebun={kx.usaha.nama} peran={kx.peran} saatAwal={saatCetakWib()} />
      <KerangkaLaporan indeks={hrefIndeksLaporan(dasar)} kelompok={kelompok}>
        {children}
      </KerangkaLaporan>
    </>
  );
}
