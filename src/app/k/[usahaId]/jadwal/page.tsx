import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hitungKini } from "@/app/_server/hitung";
import { ambilModul } from "@/inti/kontrak/modul";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { isNotNull } from "drizzle-orm";
import * as A from "@/inti/akses";
import { kegiatan } from "@/inti/skema";
import { bolehUbahEntri } from "@/inti/catat/bersama/syarat";
import { saatCetakWib } from "@/inti/waktu";
import { JudulHalaman, Pesan } from "@/ui/dasar";
import { TombolCetak } from "@/ui/cetak";
import { HARI_JADWAL, HARI_TERLEWAT } from "@/modul/tanaman/hitung/jadwal";
import { bolehTanamanKx, masukanTanaman, potongJadwal } from "@/modul/tanaman/tampil";
import { TabLahan } from "../lahan/_bagian/tab-lahan";
import { KopCetak } from "../laporan/_bagian/kop-cetak";
import { DaftarBelanja, HariJadwal, type LabelJadwal } from "./bagian";
import { BagianTerlewat } from "./terlewat";
import { aksiAbaikanJadwal, aksiBatalAbaikanJadwal } from "./aksi";

export const metadata: Metadata = { title: "Jadwal" };

/**
 * Jadwal 14 hari (rancangan Tahap 5 §5.1, §6.2; catatan-layar §4.4; keputusan kritik ux W-4, W-8; bocor W-3).
 * Terlihat semua peran. "Catat" per entri hanya bila boleh `catat_kegiatan` (href dari proyektor); "Catat belanja" per
 * bahan hanya Pemodal.
 *
 * Tahap 6: bagian "Terlewat (n)" (#terlewat, D-27) dengan Catat / Tidak dikerjakan / Batalkan; chip Sudah dicatat /
 * Direncanakan; perkiraan rupiah belanja hanya penonton N (D-31); tombol cetak + kop (D-23), kontrol `print:hidden`.
 *
 * - Halaman server: `hitungKini` sekali, lalu `masukanTanaman(hasil)` dan `potongJadwal`. Satu pulau klien
 *   (`BagianTerlewat`) yang hanya menerima bagian DTO. Kebun bermodul lain → 404.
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
  // `href_kegiatan` (Tahap 6 D-27): kegiatan tertaut yang boleh diubah penonton ini (entri sendiri atau Pemodal).
  // Dibaca hanya bila ada entri tertaut di jendela (hasil mesin tidak memuat `dibuat_oleh`).
  const m = masukanTanaman(hasil);
  const adaTertaut = (m.modul?.jadwal?.jadwal ?? []).some((e) => e.kegiatan_id != null);
  const tertaut = adaTertaut ? await A.daftar(kx, kegiatan, { saring: isNotNull(kegiatan.rujukan_modul) }) : [];
  const kegiatanBoleh = new Set(tertaut.filter((k) => bolehUbahEntri(kx, k.dibuat_oleh)).map((k) => k.id));
  const dto = potongJadwal(m, penontonDari(kx), bolehTanamanKx(kx), hariIni, { kegiatanBoleh });
  // Nama satuan HOK dari data kebun (catatan kebun kosong H4); hanya teksnya yang dipakai.
  const hok = hasil.data.satuan.find((s) => s.tanda_hok && s.aktif) ?? hasil.data.satuan.find((s) => s.tanda_hok);
  const label: LabelJadwal = { satuanHok: hok?.nama ?? null, istilahUmur: modul?.layar?.istilahUmur?.singkat ?? "" };

  return (
    <>
      <KopCetak namaKebun={kx.usaha.nama} peran={kx.peran} saatAwal={saatCetakWib()} />
      <JudulHalaman judul="Jadwal" keterangan={`${tanggalPendek(dto.awal)} sampai ${tanggalPendek(dto.akhir)}`} aksi={<TombolCetak />} />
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
          {dto.musim && (
            <BagianTerlewat
              terlewat={dto.terlewat}
              diabaikan={dto.diabaikan}
              aksiAbaikan={aksiAbaikanJadwal.bind(null, usahaId)}
              aksiBatal={aksiBatalAbaikanJadwal.bind(null, usahaId)}
              usahaId={kx.usaha_id}
              penggunaId={kx.pengguna.id}
              labelUnit={modul?.istilah.unit ?? unitJamak}
              hari={HARI_TERLEWAT}
            />
          )}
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
          {dto.musim && (
            <DaftarBelanja
              belanja={dto.belanja}
              hari={HARI_JADWAL}
              petunjuk={dto.petunjuk_belum}
              total={dto.total_kurang_rupiah}
              hrefAnggaran={dto.href_anggaran}
            />
          )}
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
