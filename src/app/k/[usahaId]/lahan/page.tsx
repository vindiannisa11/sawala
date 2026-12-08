import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hitungKini } from "@/app/_server/hitung";
import { ambilModul } from "@/inti/kontrak/modul";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { formatAngka } from "@/inti/angka";
import { frasaMusim } from "@/inti/tampil/teks-umum";
import { GAYA_TAUTAN_LANJUT, JudulHalaman, Pesan } from "@/ui/dasar";
import { LiniMasa } from "@/ui/grafik/pita-fase";
import { MeterBiayaLahan } from "@/ui/grafik/meter-daftar";
import { PeluruImpas } from "@/ui/grafik/peluru";
import { bolehTanamanKx, masukanTanaman, potongLahan } from "@/modul/tanaman/tampil";
import { hrefJadwal } from "@/modul/tanaman/tampil/tujuan";
import { TEKS_BELUM_DIIKUTKAN, teksHariKe } from "@/modul/tanaman/tampil/teks";
import { PemilihMusim } from "../laporan/_bagian/pemilih-musim";
import { aksiAturLahanMusim, aksiCatatTanam, aksiKeluarRambut } from "./aksi";
import { TabLahan } from "./_bagian/tab-lahan";
import { KepalaPantau, teksLuas } from "./_bagian/kartu-pantau";
import { AnalisisLahan } from "./_bagian/analisis";
import { PenyediaIkut, PesanIkut, TombolIkut, type LahanIkut } from "./_bagian/lembar-ikut";
import { LembarTanam } from "./_bagian/lembar-tanam";
import { lahanIkutNonaktif } from "./_bagian/ikut";

export const metadata: Metadata = { title: "Lahan" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/**
 * Lahan (rancangan Tahap 5 §6.1-§6.2; catatan-layar §4.1; keputusan kritik ux W-4, W-6, S-2, S-5; cocok S-12; bocor
 * W-2, W-3, S-1). Terbuka untuk semua peran (D-18); setiap bagian bergerbang di proyektor (`null` = tidak dirender).
 *
 * - Halaman server: `hitungKini` sekali, lalu `masukanTanaman(hasil)` dan `potongLahan`. Ke pulau klien hanya bagian
 *   DTO (Lembar Tanam, Atur lahan yang ikut) dan Server Action terikat; `hasil`/`data_modul`/`Penonton` tidak pernah.
 * - `?musim=` yang bukan musim produksi kebun ini → 404 (proyektor diam-diam jatuh ke musim berjalan, jadi diperiksa
 *   dulu di sini). Kebun bermodul lain → 404. `?atur=ikut` membuka lembar Atur lahan yang ikut (langkah 2 Buka musim,
 *   ux W-9), hanya bila boleh `kelola_musim`.
 * - Strip tab dirender di bawah pemilih musim (ux W-4; tanpa layout).
 * - Urutan DOM (375 px): judul → pemilih musim → tab → pesan → ringkas → kartu per lahan ikut → lahan belum ikut →
 *   lini masa → (N) biaya per lahan + titik impas → (N) analisis biaya (F per lahan, C, D, E; ux S-2). Laptop: kartu
 *   tiga kolom, biaya + impas berdampingan. Tabel di dalam `overflow-x-auto`, jadi halaman tidak bergulir mendatar.
 */
export default async function HalamanLahan({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();
  const cari = await searchParams;
  const musimQ = satu(cari.musim);
  if (musimQ && !hasil.data.siklus.some((s) => s.id === musimQ && s.jenis === "produksi")) notFound();

  const modul = ambilModul(kx.usaha.modul);
  const istilah = modul?.istilah;
  const unitJamak = istilah?.unit_jamak ?? "Lahan";
  const unit = istilah?.unit ?? "Lahan";
  const satuanUkuran = istilah?.satuan_ukuran ?? "m²";
  const satuanUmur = modul?.layar?.istilahUmur?.singkat ?? "";
  const dasar = `/k/${kx.usaha_id}`;

  const m = masukanTanaman(hasil);
  const b = bolehTanamanKx(kx);
  const dto = potongLahan(m, penontonDari(kx), b, hariIni, musimQ || null);
  const musim = dto.musim;

  const aksiIkut = aksiAturLahanMusim.bind(null, usahaId);
  const aksiTanam = aksiCatatTanam.bind(null, usahaId);
  const aksiRambut = aksiKeluarRambut.bind(null, usahaId);
  const penggunaId = kx.pengguna.id;

  const lahanIkut: LahanIkut[] = dto.pantau.map((p) => ({
    unit_id: p.unit_id,
    kode: p.kode,
    luas_m2: p.luas_m2,
    ikut: p.ikut,
    bertanggal: p.tanggal_tanam ?? p.tanggal_keluar_rambut,
  }));
  const tetap = musim && dto.boleh.ikutkan ? lahanIkutNonaktif(m, musim.id) : [];
  const bolehIkut = musim != null && dto.boleh.ikutkan;

  const ikut = dto.pantau.filter((p) => p.ikut);
  // Satu aksi utama per layar (prinsip 4): hanya kartu pertama yang menunggu tanggal tanam memakai tombol hijau.
  const utamaTanam = ikut.find((p) => p.boleh_isi_tanam && !p.tanggal_tanam)?.unit_id ?? null;
  const kodeLahan = new Map(dto.pantau.map((p) => [p.unit_id, p.kode]));
  const kode = (id: string) => kodeLahan.get(id) ?? hasil.data.unit.find((u) => u.id === id)?.kode ?? "";
  const hargaAcuan = dto.kelayakan?.parameter.harga_acuan ?? null;
  const tanpaBaris = musim != null && dto.ringkas.banyak_ikut === 0;
  const hariKe = musim ? teksHariKe(musim.hari_ke) : null;
  const keterangan = hariKe ? `Budidaya, ${hariKe}` : "Budidaya";
  // `?tambah=` (tautan Ikutkan dari Kartu lahan) hanya dipakai bila lahan itu memang aktif dan belum ikut.
  const tambahQ = satu(cari.tambah);
  const tambahAwal = dto.belum_ikut.some((x) => x.unit_id === tambahQ) ? tambahQ : null;

  const isi = (
    <>
      <JudulHalaman judul={unitJamak} keterangan={keterangan} ikon="lahan" />
      <TabLahan dasar={dasar} aktif="lahan" musim={musim?.id ?? null} labelUnit={unitJamak} />
      <PemilihMusim pilihan={dto.pilihan} />
      <PesanIkut />

      {dto.pesan.map((p) => (
        <Pesan key={p}>{p}</Pesan>
      ))}

      {((musim && dto.ringkas.banyak_ikut > 0) || (bolehIkut && !tanpaBaris)) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {musim && dto.ringkas.banyak_ikut > 0 && (
            <p className="text-sm text-redup">
              {`${formatAngka(dto.ringkas.banyak_ikut, 0)} ${unit.toLowerCase()} ikut musim ini, ${formatAngka(dto.ringkas.luas_ditanam_m2, 0)} dari ${formatAngka(dto.ringkas.luas_musim_m2, 0)} ${satuanUkuran} sudah ditanam`}
            </p>
          )}
          {bolehIkut && !tanpaBaris && <TombolIkut tombolBuka={`Atur ${unitJamak.toLowerCase()} yang ikut`} />}
        </div>
      )}

      {ikut.length > 0 && musim && (
        <div className="grid gap-3 lg:grid-cols-3">
          {ikut.map((p) => (
            <article key={p.unit_id} id={`lahan-${p.unit_id}`} className="flex min-w-0 flex-col rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
              <KepalaPantau
                p={p}
                satuanUmur={satuanUmur}
                satuanUkuran={satuanUkuran}
                meter={dto.meter?.find((x) => x.unit_id === p.unit_id) ?? null}
                impas={dto.impas?.find((x) => x.unit_id === p.unit_id) ?? null}
                hargaAcuan={hargaAcuan}
                aksi={
                  // Pulau Lembar Tanam tetap terpasang selama `boleh_isi_tanam` (tidak berubah karena simpan); hanya
                  // tombolnya yang disembunyikan bila tanggal tanam sudah ada / rambut sudah tercatat, agar pesan,
                  // tautan Jadwal, dan peringatan "Periksa lagi" tidak hilang bersama pulau sesudah revalidate.
                  <>
                    {p.boleh_isi_tanam && (
                      <LembarTanam
                        sembunyiTombol={!!p.tanggal_tanam}
                        aksi={aksiTanam}
                        usahaId={usahaId}
                        penggunaId={penggunaId}
                        ragam="tanam"
                        tombolBuka="Isi tanggal tanam"
                        gayaTombol={p.unit_id === utamaTanam ? "utama" : "kedua"}
                        siklus_id={musim.id}
                        unit_id={p.unit_id}
                        kode={p.kode}
                        namaMusim={musim.nama}
                        nilai={{ tanggal_tanam: p.tanggal_tanam, tanggal_keluar_rambut: p.tanggal_keluar_rambut, varietas: p.varietas, catatan: p.catatan }}
                        umur={{ awal: p.umur_panen.awal, akhir: p.umur_panen.akhir, rambut_awal: null, rambut_akhir: null }}
                        tampilRambut={false}
                        hariIni={hariIni}
                        satuanUmur={satuanUmur}
                        hrefJadwal={hrefJadwal(dasar)}
                      />
                    )}
                    {p.boleh_isi_tanam && (
                      <LembarTanam
                        sembunyiTombol={!p.tombol_rambut}
                        aksi={aksiRambut}
                        usahaId={usahaId}
                        penggunaId={penggunaId}
                        ragam="rambut"
                        tombolBuka="Catat keluar rambut"
                        gayaTombol="kedua"
                        siklus_id={musim.id}
                        unit_id={p.unit_id}
                        kode={p.kode}
                        namaMusim={musim.nama}
                        nilai={{ tanggal_tanam: p.tanggal_tanam, tanggal_keluar_rambut: p.tanggal_keluar_rambut, varietas: p.varietas, catatan: p.catatan }}
                        umur={{ awal: null, akhir: null, rambut_awal: null, rambut_akhir: null }}
                        tampilRambut
                        hariIni={hariIni}
                        satuanUmur={satuanUmur}
                        hrefJadwal={null}
                      />
                    )}
                    <Link href={p.href_kartu} className={`${GAYA_TAUTAN_LANJUT} ml-auto`}>
                      {`Kartu ${unit.toLowerCase()} ›`}
                    </Link>
                  </>
                }
              />
            </article>
          ))}
        </div>
      )}

      {musim && dto.belum_ikut.length > 0 && (
        <section aria-labelledby="judul-belum-ikut" className="flex flex-col gap-2 rounded-kartu border-2 border-dashed border-rangka bg-latar p-4 sm:p-5">
          <h2 id="judul-belum-ikut" className="text-base font-extrabold text-redup">
            {`${unitJamak} aktif yang belum ikut ${frasaMusim(musim.nama)}`}
          </h2>
          {tanpaBaris && <p className="text-sm text-redup">{TEKS_BELUM_DIIKUTKAN}</p>}
          <ul className="flex flex-col divide-y divide-garis">
            {dto.belum_ikut.map((x) => {
              const p = dto.pantau.find((y) => y.unit_id === x.unit_id);
              return (
                // Jangkar `#lahan-{id}` juga untuk lahan yang belum ikut: tautan Lengkapi L-30 (slice D) menuju ke sini.
                <li key={x.unit_id} id={`lahan-${x.unit_id}`} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-1 text-base text-redup">
                  <span className="font-bold">{x.kode}</span>
                  {p && <span className="text-sm">{teksLuas(p, satuanUkuran)}</span>}
                  {bolehIkut && (
                    <span className="ml-auto">
                      <TombolIkut tombolBuka="Ikutkan" gayaTombol="tautan" tambah={x.unit_id} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {bolehIkut && tanpaBaris && (
            <div>
              <TombolIkut tombolBuka={`Ikutkan semua ${unitJamak.toLowerCase()} aktif`} gayaTombol="utama" semua />
            </div>
          )}
        </section>
      )}

      {musim && (
        <LiniMasa
          judul="Lini masa musim"
          keterangan={`${frasaMusim(musim.nama, true)}: fase tiap ${unit.toLowerCase()} menurut tanggal tanamnya.`}
          data={dto.lini_masa}
          satuan={satuanUmur}
          labelUnit={unit}
        />
      )}

      {musim && (dto.meter || dto.impas) && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          {dto.meter && (
            <MeterBiayaLahan
              judul={`Biaya per ${unit.toLowerCase()}`}
              keterangan={`${frasaMusim(musim.nama, true)}; biaya Umum dibagi ke ${unit.toLowerCase()} yang ikut musim. Panjang jalur sebanding perkiraan akhir tertinggi; isian menunjukkan biaya yang sudah keluar.`}
              baris={dto.meter}
              labelUnit={unit}
              pesanKosong={`Belum ada ${unit.toLowerCase()} yang ikut musim ini.`}
            />
          )}
          {dto.impas && (
            <PeluruImpas
              judul={`Titik impas per ${unit.toLowerCase()}`}
              keterangan={`Berlaku untuk ${frasaMusim(musim.nama)}.`}
              baris={dto.impas}
              hargaAcuan={hargaAcuan}
              satuan="kg"
              labelUnit={unit}
              pesanKosong={`Belum ada ${unit.toLowerCase()} yang ikut musim ini.`}
            />
          )}
        </div>
      )}

      <AnalisisLahan biaya={dto.biaya} rencana={dto.rencana} kelayakan={dto.kelayakan} kode={kode} namaMusim={musim?.nama ?? null} />
    </>
  );

  // Satu pulau Atur lahan yang ikut di posisi pohon yang tetap (syaratnya tidak berubah karena simpan): lembar, form,
  // dan pesan tidak ikut terlepas saat tombol pembukanya hilang sesudah revalidate.
  if (!bolehIkut || !musim) return isi;
  return (
    <PenyediaIkut
      aksi={aksiIkut}
      usahaId={usahaId}
      penggunaId={penggunaId}
      siklus_id={musim.id}
      namaMusim={musim.nama}
      lahan={lahanIkut}
      tetap={tetap}
      labelUnit={unitJamak}
      satuanUkuran={satuanUkuran}
      bukaAwal={satu(cari.atur) === "ikut"}
      modeAwal={{ tambah: tambahAwal, semua: tanpaBaris }}
    >
      {isi}
    </PenyediaIkut>
  );
}
