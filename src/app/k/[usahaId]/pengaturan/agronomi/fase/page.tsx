import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatAngka } from "@/inti/angka";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehTanamanKx, masukanTanaman, potongTimeline } from "@/modul/tanaman/tampil";
import { hrefAgronomi } from "@/modul/tanaman/tampil/tujuan";
import { TEKS_BAWAAN, kosongFase } from "@/modul/tanaman/tampil/teks";
import { PitaFase } from "@/ui/grafik/pita-fase";
import { Chip, GAYA_TAUTAN_KALIMAT, JudulHalaman, Kartu, Kosong, Pesan } from "@/ui/dasar";
import { hitungKini } from "@/app/_server/hitung";
import { PemilihMusim } from "../../../laporan/_bagian/pemilih-musim";
import { dtoFase, pilihMusimAgronomi } from "../parameter/_bagian/dto";
import { gerbangAgronomi, muatTemplatFase, satu, satuanUmur } from "../parameter/_bagian/muat";
import { KartuSalin } from "../parameter/_bagian/salin";
import { LembarHapusHalaman } from "../parameter/_bagian/lembar-aksi";
import { PenyediaPesanHalaman, TempatPesanHalaman } from "../parameter/_bagian/pesan-halaman";
import { FormTombol } from "../parameter/_bagian/form-tombol";
import type { DtoFase, FaseDto } from "../parameter/_bagian/jenis";
import { aksiHapusFase, aksiSalinFase, aksiTambahFase, aksiUbahFase, aksiUrutkanFase } from "./aksi";
import { LembarFase } from "./lembar-fase";

export const metadata: Metadata = { title: "Fase" };

type Kueri = Promise<Record<string, string | string[] | undefined>>;

/** Keterangan mulai satu fase: HST mulai, umur panen untuk fase panen, atau label saja. */
function teksMulai(f: FaseDto, dto: DtoFase): string {
  const u = dto.satuan_umur;
  if (f.tanda_panen) {
    const { awal, akhir } = dto.umur;
    if (awal == null) return "Mulai pada umur panen (belum diisi)";
    const rentang = akhir != null && akhir !== awal ? `${formatAngka(awal, 0)}–${formatAngka(akhir, 0)}` : formatAngka(awal, 0);
    return `Mulai pada umur panen, ${rentang} ${u}`.trim();
  }
  return f.hst_mulai == null ? "Tanpa HST mulai (label saja)" : `Mulai ${u} ${formatAngka(f.hst_mulai, 0)}`.replace(/\s+/g, " ").trim();
}

function BarisFaseTampil({ f, no, dto, aksi }: { f: FaseDto; no: number; dto: DtoFase; aksi?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-latar text-sm font-extrabold text-tinta num">{no}</span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="break-words text-base font-bold">{f.nama}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-sm text-redup">
            <span>{teksMulai(f, dto)}</span>
            {f.tanda_panen && dto.umur.bawaan && <Chip ragam="netral">{TEKS_BAWAAN}</Chip>}
            {f.tanda_panen && <Chip ragam="ok">Fase panen</Chip>}
            {f.tanda_rambut && <Chip ragam="info">Rambut keluar</Chip>}
            {f.dipakai > 0 && <Chip ragam="netral">{`Dipakai ${formatAngka(f.dipakai, 0)} baris timeline`}</Chip>}
          </span>
        </div>
      </div>
      {aksi && <div className="flex flex-wrap items-center justify-end gap-1 pl-11 sm:pl-0">{aksi}</div>}
    </li>
  );
}

/** Urutan baru bila fase ke-i ditukar dengan tetangganya. */
function tukar(ids: readonly string[], i: number, j: number): string[] {
  const d = [...ids];
  [d[i], d[j]] = [d[j], d[i]];
  return d;
}

/**
 * Pengaturan › Agronomi › Fase (rancangan Tahap 5 §6.2, §9 Phase 3 AG; catatan-data §4.C; catatan-layar §4.9).
 *
 * - Hanya Pemodal dengan `atur_usaha` (diperiksa di sini); kebun bermodul lain → 404; `?musim=` asing → 404.
 * - `hitungKini` sekali → `masukanTanaman(hasil)`; pratinjau pita fase dari `potongTimeline(...).pita` tanpa penanda
 *   hari ini dan titik kegiatan (pita milik lahan terpilih di Timeline, di sini hanya bentuk fase).
 * - Musim terkunci: daftar hanya baca dengan pesan terkunci. Musim tanpa fase: kartu Salin (bila ada sumber) dan
 *   keadaan kosong. Fase yang dipakai baris timeline tidak bisa dihapus (perintah menolak; tautan Hapus tidak tampil).
 */
export default async function HalamanFase({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Kueri }) {
  const { usahaId } = await params;
  const kx = await gerbangAgronomi(usahaId);
  if (!kx) return null;
  const q = await searchParams;
  const { hariIni, hasil } = await hitungKini(usahaId);
  const m = masukanTanaman(hasil);
  const dasar = `/k/${usahaId}`;
  const pm = pilihMusimAgronomi(m, hariIni, satu(q.musim), "fase", dasar);
  if (pm.asing) notFound();

  const kepala = (
    <div className="flex flex-col gap-2">
      <JudulHalaman judul="Fase" keterangan="Pengaturan" ikon="kegiatan" ikonSelalu />
      <p className="max-w-3xl text-base text-redup">
        Tahap pertumbuhan per musim, menurut HST mulai. Fase panen mulai pada umur panen di{" "}
        <Link href={hrefAgronomi(dasar, "parameter", pm.musim ? { musim: pm.musim.id } : undefined)} className={GAYA_TAUTAN_KALIMAT}>
          Parameter tanam
        </Link>
        .
      </p>
    </div>
  );
  if (!pm.musim) {
    return (
      <>
        {kepala}
        <Kartu judul="Belum ada musim produksi">
          <p className="text-base">
            Fase diatur per musim produksi.{" "}
            <Link href={`${dasar}/pengaturan/musim`} className={GAYA_TAUTAN_KALIMAT}>
              Buka musim di Pengaturan › Tahun usaha dan musim
            </Link>
            .
          </p>
        </Kartu>
      </>
    );
  }

  const musim = pm.musim;
  const satuan = satuanUmur(kx);
  const templat = await muatTemplatFase(kx);
  const dto = dtoFase(m, hariIni, pm, templat, satuan);
  const pita = potongTimeline(m, penontonDari(kx), bolehTanamanKx(kx), hariIni, musim.id).pita;
  const penggunaId = kx.pengguna.id;
  const ids = dto.fase.map((f) => f.id);
  const aksiUrut = aksiUrutkanFase.bind(null, usahaId);
  const aksiUbah = aksiUbahFase.bind(null, usahaId);
  const aksiHapus = aksiHapusFase.bind(null, usahaId);

  // Pesan Hapus fase ke pesan tingkat halaman: baris fase yang dihapus ikut hilang bersama pulau lembarnya.
  return (
    <PenyediaPesanHalaman>
      {kepala}
      <PemilihMusim pilihan={dto.pilihan} />
      <TempatPesanHalaman />
      {musim.terkunci && <Pesan ragam="info">{PESAN_TERKUNCI}</Pesan>}
      {!musim.terkunci && (
        <KartuSalin
          salin={dto.salin}
          aksi={aksiSalinFase.bind(null, usahaId)}
          usahaId={usahaId}
          penggunaId={penggunaId}
          musimId={musim.id}
          judul="Salin fase"
          keterangan="Musim ini belum punya fase. Salin dari musim lain atau templat, atau tambah sendiri di bawah."
          catatan="Semua fase sumber disalin beserta HST mulai, fase panen, dan fase rambut keluar."
        />
      )}
      <Kartu
        judul={`Fase ${musim.nama}`}
        keterangan={musim.terkunci ? "Hanya baca" : undefined}
        aksi={
          musim.terkunci ? undefined : (
            <LembarFase aksi={aksiTambahFase.bind(null, usahaId)} usahaId={usahaId} penggunaId={penggunaId} siklusId={musim.id} awal={null} satuanUmur={satuan} tombolBuka="Tambah fase" />
          )
        }
      >
        {dto.fase.length === 0 ? (
          <Kosong ikon="timeline">{kosongFase("pemodal")}</Kosong>
        ) : (
          <>
            {/* `tanpaKartu` tidak mencetak judul, jadi judul pratinjau ditulis di sini. */}
            <h3 className="text-sm font-bold text-redup">Pratinjau pita fase</h3>
            <PitaFase tanpaKartu judul="Pratinjau pita fase" data={{ ...pita, hari_ini: null, titik: [] }} satuan={satuan} nomorFase={new Map(ids.map((x, i) => [x, i + 1]))} />
            <ol className="flex flex-col divide-y divide-garis">
              {dto.fase.map((f, i) => (
                <BarisFaseTampil
                  key={f.id}
                  f={f}
                  no={i + 1}
                  dto={dto}
                  aksi={
                    musim.terkunci ? undefined : (
                      <>
                        <FormTombol
                          aksi={aksiUrut}
                          usahaId={usahaId}
                          penggunaId={penggunaId}
                          label="↑"
                          labelAria={`Naikkan ${f.nama}`}
                          nonaktif={i === 0}
                          isian={[["siklus_id", musim.id], ...tukar(ids, i, Math.max(0, i - 1)).map((id) => ["ids", id] as const)]}
                        />
                        <FormTombol
                          aksi={aksiUrut}
                          usahaId={usahaId}
                          penggunaId={penggunaId}
                          label="↓"
                          labelAria={`Turunkan ${f.nama}`}
                          nonaktif={i === ids.length - 1}
                          isian={[["siklus_id", musim.id], ...tukar(ids, i, Math.min(ids.length - 1, i + 1)).map((id) => ["ids", id] as const)]}
                        />
                        <LembarFase aksi={aksiUbah} usahaId={usahaId} penggunaId={penggunaId} siklusId={musim.id} awal={f} satuanUmur={satuan} tombolBuka="Ubah" kecil />
                        <span className={f.dipakai === 0 ? "inline-flex sm:w-14 sm:justify-end" : "hidden sm:inline-block sm:w-14"} aria-hidden={f.dipakai !== 0 || undefined}>
                          {f.dipakai === 0 && (
                            <LembarHapusHalaman
                              aksi={aksiHapus}
                              usahaId={usahaId}
                              penggunaId={penggunaId}
                              tombolBuka="Hapus"
                              judul={`Hapus fase ${f.nama}?`}
                              keterangan={
                                <>
                                Fase <strong>{f.nama}</strong> dihapus dari {musim.nama}. Riwayat perubahan tetap mencatatnya.
                              </>
                            }
                            tombol="Ya, hapus fase"
                            isianTersembunyi={{ id: f.id }}
                            kecil
                          />
                        )}
                        </span>
                      </>
                    )
                  }
                />
              ))}
            </ol>
            {!musim.terkunci && dto.fase.some((f) => f.dipakai > 0) && (
              <p className="text-sm text-redup">Fase yang dipakai baris timeline tidak bisa dihapus. Pindahkan dulu baris itu ke fase lain di Timeline.</p>
            )}
          </>
        )}
      </Kartu>
    </PenyediaPesanHalaman>
  );
}
