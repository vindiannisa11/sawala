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
import { JudulHalaman, Kartu, Pesan, TautanTombol } from "@/ui/dasar";
import { TombolCetak } from "@/ui/cetak";
import { HARI_JADWAL, HARI_TERLEWAT } from "@/modul/tanaman/hitung/jadwal";
import { bolehTanamanKx, masukanTanaman, potongJadwal } from "@/modul/tanaman/tampil";
import { TabLahan } from "../lahan/_bagian/tab-lahan";
import { KopCetak } from "../laporan/_bagian/kop-cetak";
import { DaftarBelanja, HariJadwal, type LabelJadwal } from "./bagian";
import { BagianTerlewat } from "./terlewat";
import { aksiAbaikanJadwal, aksiBatalAbaikanJadwal } from "./aksi";

export const metadata: Metadata = { title: "Jadwal" };

/** Keping saringan lahan (§3.3 butir 5): aktif `bg-tinta` tanpa bayangan (prinsip 4, tampilan bukan nilai formulir). */
const KEPING_AKTIF = "border-rangka bg-tinta font-bold text-white";
const KEPING = "border-rangka bg-white font-semibold text-tinta hover:bg-latar";
/** Tautan lanjut (§4.9): `text-sm`, `min-h-11`, tanpa garis bawah, diakhiri `›`. */
const TAUTAN_LANJUT = "inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline";

const satu = (v: string | string[] | undefined) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/**
 * Jadwal 14 hari (rancangan Tahap 5 §5.1, §6.2; catatan-layar §4.4; keputusan kritik ux W-4, W-8; bocor W-3).
 * Terlihat semua peran. "Catat" per entri hanya bila boleh `catat_kegiatan` (href dari proyektor); "Catat belanja" per
 * bahan hanya Pemodal.
 *
 * Tahap 6: bagian "Terlewat (n)" (#terlewat, D-27) dengan Catat, Tidak dikerjakan, dan Batalkan; chip Sudah dicatat
 * atau Direncanakan; perkiraan rupiah belanja hanya penonton N (D-31); kop cetak (D-23) bersama `TombolCetak` (§8
 * butir 4), kontrol `print:hidden`.
 *
 * Satu aksi utama (prinsip 4, §4.6 baris berstatus waktu; K26): tombol Catat hijau hanya pada satu pekerjaan di
 * halaman, yaitu pekerjaan hari ini paling atas yang bisa dicatat, atau bila tidak ada, pekerjaan terlewat paling lama.
 * Dihitung dari daftar yang tampil (sesudah saringan lahan); Catat lain ragam kedua.
 *
 * - Halaman server: `hitungKini` sekali, lalu `masukanTanaman(hasil)` dan `potongJadwal`. Satu pulau klien
 *   (`BagianTerlewat`) yang hanya menerima bagian DTO. Kebun bermodul lain → 404.
 * - Urutan DOM (375 px): judul → tab → keterangan ringkas + saring lahan (bila > 1) + peringatan → hari per hari →
 *   daftar belanja. Laptop: hari di kiri, daftar belanja melekat di kolom kanan 360 px.
 */
export default async function HalamanJadwal({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const sp = searchParams ? await searchParams : {};
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();

  const modul = ambilModul(kx.usaha.modul);
  const unitJamak = modul?.istilah.unit_jamak ?? "Lahan";
  const unitTunggal = modul?.istilah.unit ?? unitJamak;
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

  // Keping saring per lahan (hanya muncul bila > 1 lahan punya entri terjadwal atau terlewat).
  const daftarLahan = new Map<string, string>();
  for (const t of dto.terlewat) if (t.unit_id && t.kode) daftarLahan.set(t.unit_id, t.kode);
  for (const h of dto.hari) for (const e of h.entri) if (e.unit_id && e.kode) daftarLahan.set(e.unit_id, e.kode);
  const opsiLahan = [...daftarLahan.entries()].sort((a, b) => a[1].localeCompare(b[1], "id"));
  const lahanQ = satu(sp.lahan);
  const lahanAktif = lahanQ && daftarLahan.has(lahanQ) ? lahanQ : null;

  const terlewatTampil = lahanAktif ? dto.terlewat.filter((t) => t.unit_id === lahanAktif) : dto.terlewat;
  const diabaikanTampil = lahanAktif ? dto.diabaikan.filter((d) => d.kode === daftarLahan.get(lahanAktif)) : dto.diabaikan;
  const hariTampil = lahanAktif
    ? dto.hari.map((h) => ({ ...h, entri: h.entri.filter((e) => e.unit_id === lahanAktif) })).filter((h) => h.entri.length > 0)
    : dto.hari;

  // K26: kunci `${timeline_id}-${unit_id}` satu-satunya Catat hijau. Terlewat diurutkan mesin dari tanggal terlama.
  const hariIniTampil = hariTampil.find((h) => h.tanda === "hari_ini");
  const utamaHariIni = hariIniTampil?.entri.find((e) => e.href_catat);
  const utamaTerlewat = terlewatTampil.find((t) => t.href_catat);
  const catatUtama = utamaHariIni
    ? `${utamaHariIni.timeline_id}-${utamaHariIni.unit_id}`
    : utamaTerlewat
      ? `${utamaTerlewat.timeline_id}-${utamaTerlewat.unit_id}`
      : null;

  const tanpaIsiTimeline = dto.kosong === "tanpa_timeline" || dto.kosong === "tanpa_musim";
  const adaJadwalAtauBelanja = !tanpaIsiTimeline && (dto.hari.length > 0 || dto.terlewat.length > 0 || dto.belanja.length > 0);
  const pemodal = kx.peran === "pemodal";

  return (
    <>
      <KopCetak namaKebun={kx.usaha.nama} peran={kx.peran} saatAwal={saatCetakWib()} />
      <JudulHalaman judul="Jadwal" keterangan={`Budidaya, ${HARI_JADWAL} hari ke depan`} aksi={<TombolCetak />} />
      <TabLahan dasar={dasar} aktif="jadwal" musim={dto.musim?.id ?? null} labelUnit={unitJamak} />

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm text-redup">
        {dto.musim && <span className="font-semibold text-tinta">{dto.musim.nama}</span>}
        <span className="num">{`${tanggalPendek(dto.awal)} – ${tanggalPendek(dto.akhir)}`}</span>
      </div>

      {opsiLahan.length > 1 && (
        <nav aria-label={`Saring ${unitTunggal.toLowerCase()}`} className="gulir-keping -mx-4 flex gap-2 px-4 sm:mx-0 sm:flex-wrap sm:px-0 print:hidden">
          <Link
            href={`${dasar}/jadwal`}
            aria-current={lahanAktif === null ? "true" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full border-2 px-4 text-sm no-underline ${
              lahanAktif === null ? KEPING_AKTIF : KEPING
            }`}
          >
            {`Semua ${unitTunggal.toLowerCase()}`}
          </Link>
          {opsiLahan.map(([id, kode]) => (
            <Link
              key={id}
              href={`${dasar}/jadwal?lahan=${encodeURIComponent(id)}`}
              aria-current={lahanAktif === id ? "true" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-full border-2 px-4 text-sm no-underline ${
                lahanAktif === id ? KEPING_AKTIF : KEPING
              }`}
            >
              {kode}
            </Link>
          ))}
        </nav>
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

      {dto.kosong === "tanpa_timeline" && dto.pesan ? (
        <Kartu judul="Belum ada jadwal kegiatan">
          <p className="text-base text-redup">{dto.pesan}</p>
          <div>
            <TautanTombol href={dto.href_timeline} ragam="utama">
              Buka Timeline
            </TautanTombol>
          </div>
        </Kartu>
      ) : (
        dto.pesan && <Pesan>{dto.pesan}</Pesan>
      )}

      {dto.musim && !tanpaIsiTimeline && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-3">
            <BagianTerlewat
              terlewat={terlewatTampil}
              diabaikan={diabaikanTampil}
              aksiAbaikan={aksiAbaikanJadwal.bind(null, usahaId)}
              aksiBatal={aksiBatalAbaikanJadwal.bind(null, usahaId)}
              usahaId={kx.usaha_id}
              penggunaId={kx.pengguna.id}
              labelUnit={unitTunggal}
              hari={HARI_TERLEWAT}
              catatUtama={catatUtama}
            />
            {hariTampil.map((h) => (
              <HariJadwal key={h.tanggal} hari={h} label={label} catatUtama={catatUtama} />
            ))}
            {hariTampil.length > 0 && !lahanAktif && dto.berikutnya && (
              <p className="text-sm text-redup">
                {`Sesudah ${tanggalPendek(dto.akhir)}: ${tanggalPendek(dto.berikutnya.tanggal)}, ${dto.berikutnya.kegiatan}${dto.berikutnya.kode ? ` (${dto.berikutnya.kode})` : ""}.`}
              </p>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20">
            <DaftarBelanja
              belanja={dto.belanja}
              hari={HARI_JADWAL}
              petunjuk={dto.petunjuk_belum}
              total={dto.total_kurang_rupiah}
              hrefAnggaran={dto.href_anggaran}
              kaki={
                // Tautan lanjut di kaki kartu (§4.9), tidak berdiri sendiri di luar kartu.
                pemodal || adaJadwalAtauBelanja ? (
                  <>
                    <Link href={dto.href_timeline} className={TAUTAN_LANJUT}>
                      Timeline lengkap ›
                    </Link>
                    {pemodal && (
                      <Link href={dto.href_stok} className={TAUTAN_LANJUT}>
                        Stok ›
                      </Link>
                    )}
                  </>
                ) : null
              }
            />
          </div>
        </div>
      )}
    </>
  );
}
