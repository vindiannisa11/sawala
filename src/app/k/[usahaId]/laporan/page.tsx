import type { Metadata } from "next";
import { hitungKini } from "../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongIndeksLaporan } from "@/inti/tampil/laporan/indeks";
import type { KodeLaporan } from "@/inti/tampil/laporan/jenis";
import { TEKS_INDEKS_KOSONG } from "@/inti/tampil/laporan/nama";
import { JudulHalaman, Kartu, KepalaSubHalaman } from "@/ui/dasar";
import { BarisMenu, DaftarMenu } from "@/ui/baris-menu";
import type { NadaKotak, NamaIkon } from "@/ui/ikon";

export const metadata: Metadata = { title: "Laporan" };

/** Ikon dan nada tiap laporan (§4.11): satu ikon per laporan; neraca memakai `penjualan`, kebutuhan dana memakai `dana`. */
const IKON: Readonly<Record<KodeLaporan, NamaIkon>> = {
  tutup_buku: "tutup-buku",
  laba: "laba",
  bagi_hasil: "bagi-hasil",
  neraca: "penjualan",
  anggaran: "anggaran",
  kebutuhan_dana: "dana",
  tenaga_kerja: "tenaga-kerja",
  stok: "stok",
  harga_jual: "harga-jual",
  kelayakan: "kelayakan",
};

/**
 * Nada kotak ikon (§4.11): laporan bertopik pembukuan memakai `hijau` (bawaan), termasuk neraca walau ikonnya
 * `penjualan`; Kelayakan dan proyeksi memakai `info` (proyeksi).
 */
const NADA: Readonly<Partial<Record<KodeLaporan, NadaKotak>>> = { kelayakan: "info" };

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
              <DaftarMenu>
                {g.butir.map((b) => (
                  <BarisMenu
                    key={b.kode}
                    judul={b.judul}
                    ringkas={b.ringkas}
                    ikon={IKON[b.kode]}
                    nada={NADA[b.kode]}
                    href={b.href}
                    alasan={b.tanda ?? undefined}
                    title={b.href ? undefined : "Dikerjakan di tahap berikutnya"}
                  />
                ))}
              </DaftarMenu>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

