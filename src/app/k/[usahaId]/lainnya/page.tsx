import type { Metadata } from "next";
import Link from "next/link";
import { bolehKx } from "@/inti/akses";
import { hitungKini } from "../../../_server/hitung";
import { aksiKeluar } from "../../../masuk/aksi";
import { teksSaldoPiutang } from "@/inti/tampil/kasbon";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { daftarLaporan } from "@/inti/tampil/laporan/gerbang";
import { hrefIndeksLaporan } from "@/inti/tampil/laporan/tujuan";
import { formatRupiah } from "@/inti/angka";
import { Kartu, JudulHalaman, TautanTombol } from "@/ui/dasar";
import { PetunjukPasang } from "./pasang";

export const metadata: Metadata = { title: "Lainnya" };

type Butir = { judul: string; rinci: string; href: string | null; ikon: string; tanda?: string };

/** Ikon garis sederhana (jalur SVG 24×24), sama dengan prototipe. */
const IKON = {
  kasbon: "M3 7h18v12H3zM3 11h18M16 15h2",
  jual: "M3 6h18l-2 12H5zM8 6V4h8v2M9 11h6",
  dana: "M12 3v18M17 7H9.5a3 3 0 000 6h5a3 3 0 010 6H7",
  hutang: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  timeline: "M4 6h16M4 12h16M4 18h10M18 16v4M16 18h4",
  pustaka: "M4 5a2 2 0 012-2h5v18H6a2 2 0 01-2-2zM13 3h5a2 2 0 012 2v14a2 2 0 01-2 2h-5z",
  laporan: "M5 20V10M12 20V4M19 20v-7",
};

/**
 * Lainnya (RANCANGAN §7.2 "timeline tanam, pustaka budidaya, kasbon pribadi, dan, bila diizinkan Pemodal, laporan";
 * rancangan Tahap 2 §5). Angka yang tampil hanya angka yang selalu boleh dilihat Pengelola (§3.3): saldo piutang
 * (KA-7) dan sisa dana operasional (KA-6). Timeline dan pustaka dikerjakan di Tahap 5.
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

  const butir: Butir[] = [
    { judul: "Kasbon pribadi", rinci: teksSaldoPiutang(piutang), href: `${dasar}/lainnya/kasbon`, ikon: IKON.kasbon },
  ];
  if (bolehKx(kx, "catat_penjualan")) {
    butir.push({ judul: "Catat penjualan", rinci: "Hasil panen yang dijual: berat, harga, dan pembeli", href: `${dasar}/catatan/penjualan`, ikon: IKON.jual });
  }
  butir.push(
    {
      judul: "Dana operasional",
      rinci: `${teksDana} · riwayat kiriman${pemodal ? "" : " (lihat saja)"}`,
      href: `${dasar}/buku/dana`,
      ikon: IKON.dana,
    },
    { judul: "Hutang", rinci: `Hutang kebun dan pembayarannya${pemodal ? "" : " (lihat saja)"}`, href: `${dasar}/buku/hutang`, ikon: IKON.hutang },
    { judul: "Timeline tanam", rinci: "Kegiatan menurut umur tanaman, dosis, dan bahan tiap musim", href: null, ikon: IKON.timeline, tanda: "Tahap 5" },
    { judul: "Pustaka budidaya", rinci: "Ciri panen, hama, penyakit, kecukupan hara", href: null, ikon: IKON.pustaka, tanda: "Tahap 5" },
  );
  if (bolehLaporan) {
    butir.push({ judul: "Laporan", rinci: pemodal ? "Laporan pembukuan" : "Laporan yang diizinkan Pemodal", href: hrefIndeksLaporan(dasar), ikon: IKON.laporan });
  }

  return (
    <>
      <JudulHalaman judul="Lainnya" keterangan={kx.usaha.nama} />
      <section aria-label="Menu lainnya" className="flex flex-col rounded-kartu border border-garis bg-kartu py-1">
        <ul className="flex flex-col">
          {butir.map((b) => (
            <li key={b.judul} className="border-t border-[#E8EBE3] first:border-t-0">
              <BarisMenu b={b} />
            </li>
          ))}
        </ul>
      </section>
      <PetunjukPasang />
      <Kartu judul="Akun">
        <p className="text-[15px]">
          Masuk sebagai <b>{kx.pengguna.nama}</b> ({pemodal ? "Pemodal" : "Pengelola"}).
        </p>
        <div className="flex flex-wrap gap-2">
          <TautanTombol href="/akun">Ganti kata sandi</TautanTombol>
          <TautanTombol href="/?pilih">Pilih kebun lain</TautanTombol>
          <form action={aksiKeluar}>
            <button className="min-h-11 rounded-[10px] border border-garis bg-white px-4 text-[15px] font-bold text-merah">Keluar</button>
          </form>
        </div>
      </Kartu>
    </>
  );
}

function BarisMenu({ b }: { b: Butir }) {
  const isi = (
    <>
      <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${b.href ? "bg-hijau-muda text-hijau-teks" : "bg-latar text-redup"}`}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={b.ikon} />
        </svg>
      </span>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className={`text-[15px] font-extrabold ${b.href ? "text-tinta" : "text-redup"}`}>
          {b.judul}
          {b.tanda && <span className="ml-2 rounded-full bg-latar px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-redup">{b.tanda}</span>}
        </span>
        <span className="text-[13px] leading-snug text-redup">{b.rinci}</span>
      </span>
      {b.href && (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none text-redup">
          <path d="M9 6l6 6-6 6" />
        </svg>
      )}
    </>
  );
  const gaya = "flex min-h-[72px] items-center gap-3 px-4 py-3 no-underline";
  return b.href ? (
    <Link href={b.href} className={gaya}>
      {isi}
    </Link>
  ) : (
    <div className={gaya} aria-disabled="true" title="Dikerjakan di tahap berikutnya">
      {isi}
    </div>
  );
}
