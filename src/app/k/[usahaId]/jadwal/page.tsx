import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hitungKini } from "@/app/_server/hitung";
import { ambilModul } from "@/inti/kontrak/modul";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { JudulHalaman, Pesan } from "@/ui/dasar";
import { HARI_JADWAL } from "@/modul/tanaman/hitung/jadwal";
import { bolehTanamanKx, masukanTanaman, potongJadwal } from "@/modul/tanaman/tampil";
import { TabLahan } from "../lahan/_bagian/tab-lahan";
import { DaftarBelanja, HariJadwal, type LabelJadwal } from "./bagian";

export const metadata: Metadata = { title: "Jadwal" };

/**
 * Jadwal 14 hari (rancangan Tahap 5 §5.1, §6.2; catatan-layar §4.4; keputusan kritik ux W-4, W-8; bocor W-3).
 * Terlihat semua peran; tanpa rupiah. "Catat" per entri hanya bila boleh `catat_kegiatan` (href dari proyektor);
 * "Catat belanja" per bahan hanya Pemodal.
 *
 * - Halaman server: `hitungKini` sekali, lalu `masukanTanaman(hasil)` dan `potongJadwal`. Tidak ada pulau klien;
 *   yang dirender hanya DTO. Kebun bermodul lain → 404.
 * - Urutan DOM (375 px): judul → tab → keterangan sumber + lahan tanpa tanggal → pesan kosong → hari per hari → daftar
 *   belanja → tautan Timeline/Stok. Laptop: hari di kiri, daftar belanja melekat di kolom kanan 360 px. Tabel belanja
 *   di dalam `overflow-x-auto`, jadi halaman tidak bergulir mendatar.
 */
export default async function HalamanJadwal({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();

  const modul = ambilModul(kx.usaha.modul);
  const unitJamak = modul?.istilah.unit_jamak ?? "Lahan";
  const dasar = `/k/${kx.usaha_id}`;
  const dto = potongJadwal(masukanTanaman(hasil), penontonDari(kx), bolehTanamanKx(kx), hariIni);
  // Nama satuan HOK dari data kebun (catatan kebun kosong H4); hanya teksnya yang dipakai.
  const hok = hasil.data.satuan.find((s) => s.tanda_hok && s.aktif) ?? hasil.data.satuan.find((s) => s.tanda_hok);
  const label: LabelJadwal = { satuanHok: hok?.nama ?? null, istilahUmur: modul?.layar?.istilahUmur?.singkat ?? "" };

  return (
    <>
      <JudulHalaman judul="Jadwal" keterangan={`${tanggalPendek(dto.awal)} sampai ${tanggalPendek(dto.akhir)}`} />
      <TabLahan dasar={dasar} aktif="jadwal" musim={dto.musim?.id ?? null} labelUnit={unitJamak} />

      {dto.musim && (
        <p className="text-sm text-redup">
          {`${HARI_JADWAL} hari ke depan, dari timeline ${dto.musim.nama} dan tanggal tanam tiap ${unitJamak.toLowerCase()}.`}
        </p>
      )}
      {dto.kosong !== "tanpa_tanggal" && dto.lahan_tanpa_tanggal.length > 0 && (
        <Pesan ragam="perhatian">
          Belum ada tanggal tanam:{" "}
          {dto.lahan_tanpa_tanggal.map((l, i) => (
            <span key={`${l.kode}-${i}`}>
              {i > 0 && ", "}
              {l.href ? (
                <Link href={l.href} className="underline">
                  {l.kode}
                </Link>
              ) : (
                l.kode
              )}
            </span>
          ))}
          . Jadwalnya muncul setelah tanggal tanam diisi.
        </Pesan>
      )}
      {dto.pesan && <Pesan>{dto.pesan}</Pesan>}

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          {dto.hari.map((h) => (
            <HariJadwal key={h.tanggal} hari={h} label={label} />
          ))}
          {dto.hari.length > 0 && dto.berikutnya && (
            <p className="text-sm text-redup">
              {`Sesudah ${tanggalPendek(dto.akhir)}: ${tanggalPendek(dto.berikutnya.tanggal)}, ${dto.berikutnya.kegiatan}${dto.berikutnya.kode ? ` (${dto.berikutnya.kode})` : ""}.`}
            </p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4">
          {dto.musim && <DaftarBelanja belanja={dto.belanja} hari={HARI_JADWAL} petunjuk={dto.petunjuk_belum} />}
          <div className="flex flex-wrap gap-x-5 px-1 text-[15px]">
            <Link href={dto.href_timeline} className="inline-flex min-h-11 items-center font-bold text-hijau-teks">
              Timeline lengkap ›
            </Link>
            <Link href={dto.href_stok} className="inline-flex min-h-11 items-center font-bold text-hijau-teks">
              Stok ›
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
