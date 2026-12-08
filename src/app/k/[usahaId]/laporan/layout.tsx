import { konteksKini } from "../../../_server/sesi";
import { saatCetakWib } from "@/inti/waktu";
import { KopCetak } from "./_bagian/kop-cetak";

/**
 * Kerangka Laporan (DESIGN-SYSTEM §3.3 butir 2). Sub-menu Laporan di tampilan laptop sudah diserap ke sidebar utama
 * (`TataLetakKebun` lewat `daftarMenuLaporan`), sedangkan di bawah `lg` navigasi memakai halaman indeks `/laporan` dan
 * tombol kembali di `KepalaLaporan`; karena itu isi halaman Laporan selalu satu kolom tanpa menu samping kedua.
 *
 * Layout tidak melindungi anak: setiap `page.tsx` memeriksa gerbangnya sendiri dan menampilkan kartu tertutup.
 *
 * Kop cetak (Tahap 6 D-23): hanya tampil saat dicetak; nama kebun dan label peran saja (tanpa nama pengguna). Jam
 * cetak awal = saat permintaan, diisi ulang di klien saat `beforeprint`.
 */
export default async function TataLetakLaporan({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);

  return (
    <>
      <KopCetak namaKebun={kx.usaha.nama} peran={kx.peran} saatAwal={saatCetakWib()} />
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </>
  );
}
