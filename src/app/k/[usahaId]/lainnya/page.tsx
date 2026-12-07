import type { Metadata } from "next";
import { bolehKx } from "@/inti/akses";
import { hitungKini } from "../../../_server/hitung";
import { aksiKeluar } from "../../../masuk/aksi";
import { tautanMasukan } from "../../../_server/masukan";
import { teksSaldoPiutang } from "@/inti/tampil/kasbon";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { daftarLaporan } from "@/inti/tampil/laporan/gerbang";
import { hrefIndeksLaporan } from "@/inti/tampil/laporan/tujuan";
import { formatRupiah } from "@/inti/angka";
import { Kartu, JudulHalaman, TautanTombol, Tombol } from "@/ui/dasar";
import { BarisMenu, DaftarMenu } from "@/ui/baris-menu";
import type { NadaKotak, NamaIkon } from "@/ui/ikon";
import { PetunjukPasang } from "./pasang";

export const metadata: Metadata = { title: "Lainnya" };

type Butir = { judul: string; rinci: string; href: string; ikon: NamaIkon; nada: NadaKotak };

/**
 * Lainnya (RANCANGAN §7.2; rancangan Tahap 2 §5): kasbon pribadi, penjualan (bila diizinkan), dana operasional, hutang,
 * dan, bila diizinkan Pemodal, laporan. Angka yang tampil hanya angka yang selalu boleh dilihat Pengelola (§3.3): saldo
 * piutang (KA-7) dan sisa dana operasional (KA-6).
 *
 * Halaman modul Tanaman (Lahan · Timeline · Jadwal · Pustaka) diakses langsung dari tab Jadwal di menu bawah sehingga
 * tidak digandakan di sini. Teks tidak menyebut nama isi awal (T-SCAN memindai folder ini).
 *
 * Baris Laporan (rancangan Tahap 4 §6.4, D-3): tampil bila ada laporan yang halamannya terbuka bagi penonton
 * (`daftarLaporan`, tabel gerbang yang sama dengan indeks `/laporan` dan tiap halaman). "Operasional saja" → tersembunyi.
 */
export default async function Lainnya({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const piutang = hasil.inti.kartu.piutang_pengelola.nilai;
  const dana = hasil.inti.kartu.sisa_dana_operasional;
  // Baris menu hanya punya satu teks: bila belanja melebihi kiriman, tampilkan talangannya, bukan sisa bertanda minus.
  const teksDana = dana.talangan > 0 ? `Talangan ${formatRupiah(dana.talangan)}` : `Sisa ${formatRupiah(dana.nilai)}`;
  const pemodal = kx.peran === "pemodal";
  // Laporan: Pemodal, atau Pengelola dengan sedikitnya satu laporan terbuka (§3.2 "sebatas yang boleh dilihat"; D-3).
  const bolehLaporan = daftarLaporan(penontonDari(kx)).length > 0;
  // Rancangan Tahap 6 D-24, kritik ux S-7: tautan masukan juga di Lainnya (Pengelola jarang membuka Pengaturan).
  const masukan = tautanMasukan();

  const butir: Butir[] = [
    { judul: "Kasbon pribadi", rinci: teksSaldoPiutang(piutang), href: `${dasar}/lainnya/kasbon`, ikon: "kasbon", nada: "oker" },
  ];
  if (bolehKx(kx, "catat_penjualan")) {
    butir.push({ judul: "Catat penjualan", rinci: "Hasil panen yang dijual: berat, harga, dan pembeli", href: `${dasar}/catatan/penjualan`, ikon: "penjualan", nada: "netral" });
  }
  butir.push(
    {
      judul: "Dana operasional",
      rinci: `${teksDana}, riwayat kiriman${pemodal ? "" : " (lihat saja)"}`,
      href: `${dasar}/buku/dana`,
      ikon: "dana",
      nada: "hijau",
    },
    { judul: "Hutang", rinci: `Hutang kebun dan pembayarannya${pemodal ? "" : " (lihat saja)"}`, href: `${dasar}/buku/hutang`, ikon: "hutang", nada: "info" },
  );
  if (bolehLaporan) {
    butir.push({ judul: "Laporan", rinci: pemodal ? "Laporan pembukuan" : "Laporan yang diizinkan Pemodal", href: hrefIndeksLaporan(dasar), ikon: "laporan", nada: "hijau" });
  }

  return (
    <>
      <JudulHalaman judul="Lainnya" />
      <DaftarMenu label="Menu lainnya">
        {butir.map((b) => (
          <BarisMenu key={b.judul} judul={b.judul} ringkas={b.rinci} href={b.href} ikon={b.ikon} nada={b.nada} />
        ))}
      </DaftarMenu>
      <PetunjukPasang />
      <Kartu judul="Akun">
        <p className="text-base">
          Masuk sebagai <b>{kx.pengguna.nama}</b> ({pemodal ? "Pemodal" : "Pengelola"}).
        </p>
        <div className="flex flex-wrap gap-2">
          <TautanTombol href={`/akun?dari=${encodeURIComponent(`${dasar}/lainnya`)}`} ukuran="padat">Ganti kata sandi</TautanTombol>
          <TautanTombol href="/?pilih" ukuran="padat">Pilih kebun lain</TautanTombol>
          <form action={aksiKeluar}>
            <Tombol ragam="bahaya" ukuran="padat">Keluar</Tombol>
          </form>
        </div>
        {masukan && (
          <p className="text-sm text-redup">
            Ada saran atau kendala?{" "}
            <a href={masukan} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-bold text-hijau-teks underline">
              Kirim masukan ke admin
            </a>
          </p>
        )}
      </Kartu>
    </>
  );
}

