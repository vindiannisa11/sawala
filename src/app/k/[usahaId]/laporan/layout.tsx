import { konteksKini } from "../../../_server/sesi";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman, daftarLaporan, URUTAN_LAPORAN } from "@/inti/tampil/laporan/gerbang";
import { KELOMPOK_LAPORAN, NAMA_LAPORAN, TANDA_KELAYAKAN, URUTAN_KELOMPOK } from "@/inti/tampil/laporan/nama";
import { hrefIndeksLaporan, hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import { KerangkaLaporan, type KelompokMenuLaporan } from "./menu";

/**
 * Kerangka Laporan (rancangan Tahap 4 §6.1, D-1, D-3; catatan-layar §2). Menu kiri laptop disusun dari gerbang
 * halaman yang sama dengan indeks (`potongIndeksLaporan`): kosong bila `daftarLaporan` kosong (Pengelola
 * "Operasional saja"), selain itu setiap laporan yang halamannya terbuka, ditambah Stok saprodi (selalu, ke `/stok`)
 * dan Kelayakan (redup "Tahap 5"). Cukup `konteksKini`; mesin hitung tidak dijalankan di sini.
 *
 * Layout tidak melindungi anak: setiap `page.tsx` memeriksa gerbangnya sendiri dan menampilkan kartu tertutup.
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
      .map((k) => ({ kunci: k, label: NAMA_LAPORAN[k], href: hrefLaporan(dasar, k), tanda: k === "kelayakan" ? TANDA_KELAYAKAN : null })),
  })).filter((g) => g.butir.length > 0);

  return (
    <KerangkaLaporan indeks={hrefIndeksLaporan(dasar)} kelompok={kelompok}>
      {children}
    </KerangkaLaporan>
  );
}
