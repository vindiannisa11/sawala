import type { Metadata } from "next";
import Link from "next/link";
import { hitungKini } from "../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongIndeksLaporan } from "@/inti/tampil/laporan/indeks";
import type { DtoIndeksLaporan, KodeLaporan } from "@/inti/tampil/laporan/jenis";
import { TEKS_INDEKS_KOSONG } from "@/inti/tampil/laporan/nama";
import { JudulHalaman, Kartu, KepalaSubHalaman } from "@/ui/dasar";

export const metadata: Metadata = { title: "Laporan" };

type ButirIndeks = DtoIndeksLaporan["kelompok"][number]["butir"][number];

/** Ikon garis sederhana (jalur SVG 24×24), gaya yang sama dengan menu Lainnya. */
const IKON: Readonly<Record<KodeLaporan, string>> = {
  tutup_buku: "M5 4h14v16H5zM9 12l2 2 4-4",
  laba: "M4 19l5-6 4 3 7-9M15 7h5v5",
  bagi_hasil: "M12 3v18M5 8h14M7 8l-3 6h6zM17 8l-3 6h6z",
  neraca: "M12 4v16M4 8h16M6 8l-2 6h4zM18 8l-2 6h4zM8 20h8",
  anggaran: "M5 20V10M12 20V4M19 20v-7M3 20h18",
  kebutuhan_dana: "M12 3v18M17 7H9.5a3 3 0 000 6h5a3 3 0 010 6H7",
  tenaga_kerja: "M9 7a3 3 0 106 0 3 3 0 00-6 0M5 21v-2a5 5 0 015-5h4a5 5 0 015 5v2",
  stok: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  harga_jual: "M3 6h18l-2 12H5zM8 6V4h8v2M9 11h6",
  kelayakan: "M4 20h16M6 16l4-5 3 3 5-7",
};

/**
 * Indeks Laporan (rancangan Tahap 4 §6.2, D-1, D-3; catatan-layar §4.1; kritik ux W-4, S-10).
 *
 * - Isi dari `potongIndeksLaporan`: hanya laporan yang halamannya terbuka bagi penonton, ditambah Stok saprodi
 *   (selalu, ke `/stok`) dan Kelayakan dan proyeksi (N; kalimatnya dari kait modul, Tahap 5 D-25, karena itu kode
 *   modul kebun diteruskan). Setiap baris satu kalimat dari DTO, dicetak apa adanya (pembulatan Rupiah sudah di
 *   `teks.ts`).
 * - HP: tiga kelompok (Musim, Keuangan, Operasional) berupa daftar baris 72 px seperti menu Lainnya. Laptop: kelompok
 *   yang sama sebagai tiga kartu berdampingan (`lg:grid-cols-3`). Satu DOM untuk keduanya.
 * - Pengelola tanpa satu pun laporan terbuka: satu kalimat netral (`TEKS_INDEKS_KOSONG`), tanpa keping OK palsu.
 * - Layout menyembunyikan menu kiri di halaman ini (indeks adalah menunya).
 */
export default async function IndeksLaporan({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const dto = potongIndeksLaporan(penontonDari(kx), hasil, hariIni, kx.usaha.modul);

  return (
    <>
      {kx.peran === "pengelola" ? (
        <KepalaSubHalaman kembali={`/k/${usahaId}/lainnya`} labelKembali="Kembali ke Lainnya" judul="Laporan" keterangan="Lainnya" />
      ) : (
        <JudulHalaman judul="Laporan" />
      )}
      {dto.kelompok.length === 0 ? (
        <Kartu>
          <p className="text-base">{TEKS_INDEKS_KOSONG}</p>
        </Kartu>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
          {dto.kelompok.map((g) => (
            <section key={g.judul} aria-labelledby={`kelompok-${g.judul}`} className="flex min-w-0 flex-col gap-1.5">
              <h2 id={`kelompok-${g.judul}`} className="px-1 text-xs font-bold uppercase tracking-wide text-redup">
                {g.judul}
              </h2>
              <ul className="flex flex-col rounded-kartu border-2 border-rangka bg-kartu py-1">
                {g.butir.map((b) => (
                  <li key={b.kode} className="border-t border-garis first:border-t-0">
                    <BarisIndeks b={b} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function BarisIndeks({ b }: { b: ButirIndeks }) {
  const hidup = b.href != null;
  const isi = (
    <>
      <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl border-2 border-rangka ${hidup ? "bg-hijau-muda text-hijau-teks" : "bg-latar text-redup"}`}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={IKON[b.kode]} />
        </svg>
      </span>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className={`text-base font-extrabold ${hidup ? "text-tinta" : "text-redup"}`}>
          {b.judul}
          {b.tanda && <span className="ml-2 rounded-full border-2 border-rangka bg-latar px-2 py-0.5 align-middle text-xs font-bold uppercase text-redup">{b.tanda}</span>}
        </span>
        <span className="break-words text-[13px] leading-snug text-redup">{b.ringkas}</span>
      </span>
      {hidup && (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none text-redup">
          <path d="M9 6l6 6-6 6" />
        </svg>
      )}
    </>
  );
  const gaya = "flex min-h-[72px] items-center gap-3 px-4 py-3 no-underline";
  return b.href ? (
    <Link href={b.href} className={`${gaya} hover:bg-latar`}>
      {isi}
    </Link>
  ) : (
    <div className={gaya} aria-disabled="true" title="Dikerjakan di tahap berikutnya">
      {isi}
    </div>
  );
}
