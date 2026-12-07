import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hitungKini } from "@/app/_server/hitung";
import { ambilModul } from "@/inti/kontrak/modul";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { formatAngka } from "@/inti/angka";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { Chip, ChipStatus, Kartu, Pesan } from "@/ui/dasar";
import { PitaFase } from "@/ui/grafik/pita-fase";
import { MeterKebutuhanBahan } from "@/ui/grafik/meter-daftar";
import { bolehTanamanKx, masukanTanaman, muatOpsiTimeline, muatSidikTimeline, potongTimeline } from "@/modul/tanaman/tampil";
import { hrefPustaka, hrefTimeline } from "@/modul/tanaman/tampil/tujuan";
import { TEKS_BAWAAN, kosongFase, kosongTemplat, kosongTimelineTanpaMusim, type PeranTeks } from "@/modul/tanaman/tampil/teks";
import { muatPratinjauSusun } from "@/modul/tanaman/catat/susun-muat";
import { PemilihMusim } from "../../laporan/_bagian/pemilih-musim";
import { TabLahan } from "../_bagian/tab-lahan";
import {
  aksiGeserHst,
  aksiHapusBaris,
  aksiSalinTimeline,
  aksiSimpanBaris,
  aksiSimpanSebagaiTemplat,
  aksiSusunAnggaran,
  aksiTerapkanTemplat,
  aksiUrutkanBaris,
} from "./aksi";
import { urutTampil, type LabelUmur } from "./bantu";
import { EditorTimeline } from "./editor";
import { muatTanpaBahan } from "./muat";

export const metadata: Metadata = { title: "Timeline tanam" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/**
 * Timeline tanam (rancangan Tahap 5 §6.2, §9 Fase 3 TL; keputusan kritik ux W-1, W-2, W-3, W-9, W-12, S-1, S-4, S-10;
 * cocok S-11c; bocor W-3). Terbuka untuk semua peran; tulisan bergerbang `boleh.*` di DTO (dan `A.wajibBoleh` di
 * setiap perintah).
 *
 * - Halaman server: `hitungKini` sekali, lalu `masukanTanaman(hasil)` → `potongTimeline`. Opsi Pakai templat / Salin
 *   dan sidik timeline dimuat `muatOpsiTimeline` / `muatSidikTimeline` (izin dibaca dari `kx`). Lembar Susun pos hanya
 *   bila `?susun=1` dan boleh susun (`muatPratinjauSusun`, Pemodal). Ke pulau klien hanya bagian DTO.
 * - `?musim=` yang bukan musim produksi kebun ini → 404; kebun bermodul lain → 404. `?lahan=` memilih lahan yang
 *   mengikat pita, kolom/kepala tanggal, pewarnaan baris, dan kartu berikutnya (ux W-12).
 * - Urutan DOM (375 px): judul → pemilih musim → tab → pesan terkunci → kartu Kegiatan berikutnya → kartu Umur → pita
 *   fase (pemilih lahan) → baris (daftar per HST) → kebutuhan bahan → fase dan umur panen → jenis kerja. Laptop: tabel
 *   10 kolom selebar penuh; kartu samping di bawahnya, tiga kolom dari lg (§3.4).
 */
export default async function HalamanTimeline({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();
  const cari = await searchParams;
  const musimQ = satu(cari.musim);
  if (musimQ && !hasil.data.siklus.some((s) => s.id === musimQ && s.jenis === "produksi")) notFound();
  const lahanQ = satu(cari.lahan) || null;

  const modul = ambilModul(kx.usaha.modul);
  const unitJamak = modul?.istilah?.unit_jamak ?? "Lahan";
  const istilahUmur = modul?.layar?.istilahUmur;
  const umur: LabelUmur = { singkat: istilahUmur?.singkat ?? "", belum: istilahUmur?.belumDiketahui ?? "" };
  const dasar = `/k/${kx.usaha_id}`;
  const peran: PeranTeks = kx.peran === "pemodal" ? "pemodal" : "pengelola";

  const m = masukanTanaman(hasil);
  const b = bolehTanamanKx(kx);
  const [opsi, sidik] = await Promise.all([muatOpsiTimeline(kx, m, hariIni, musimQ || null), muatSidikTimeline(kx, m, hariIni, musimQ || null)]);
  const dto = potongTimeline(m, penontonDari(kx), b, hariIni, musimQ || null, { lahan: lahanQ, opsi, sidik });
  if (musimQ && dto.musim?.id !== musimQ) notFound();
  const musim = dto.musim;

  const [tanpaBahan, susun] = await Promise.all([
    muatTanpaBahan(kx, m, dto.opsi),
    satu(cari.susun) === "1" && dto.boleh.susun && musim ? muatPratinjauSusun(kx, hasil, musim.id) : Promise.resolve(null),
  ]);

  const baris = urutTampil(dto.baris);
  const remah = "Budidaya · Rencana kegiatan";
  const terpilih = dto.lahan.find((l) => l.unit_id === dto.lahan_terpilih) ?? null;
  const bertanggal = dto.lahan.filter((l) => l.tanggal_tanam);
  const tanpaTanggal = dto.lahan.filter((l) => !l.tanggal_tanam);
  const penggunaId = kx.pengguna.id;

  const kepalaNav = (
    <>
      <TabLahan dasar={dasar} aktif="timeline" musim={musim?.id ?? null} labelUnit={unitJamak} />
      <PemilihMusim pilihan={dto.pilihan} />
    </>
  );

  if (!musim) {
    return (
      <>
        <div className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-redup">{remah}</span>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Timeline tanam</h1>
        </div>
        {kepalaNav}
        <Pesan>{kosongTimelineTanpaMusim(peran)}</Pesan>
      </>
    );
  }

  const pemilihLahan =
    bertanggal.length > 1 ? (
      <nav aria-label={`Tanggal untuk ${unitJamak.toLowerCase()}`} className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold">Tanggal untuk:</span>
        {bertanggal.map((l) => {
          const ini = l.unit_id === dto.lahan_terpilih;
          return (
            <Link
              key={l.unit_id}
              href={hrefTimeline(dasar, musim.id, { lahan: l.unit_id })}
              scroll={false}
              aria-current={ini ? "true" : undefined}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 px-4 text-sm font-bold no-underline ${
                ini ? "border-rangka bg-hijau shadow-tombol text-white" : "border-rangka bg-white text-tinta hover:bg-latar"
              }`}
            >
              {l.kode}
            </Link>
          );
        })}
      </nav>
    ) : null;

  const berikut = dto.kartu.berikutnya;
  const kartuUmur = dto.kartu.umur;
  const sebelum = (
    <>
      {musim.terkunci && <Pesan ragam="perhatian">{PESAN_TERKUNCI} Timeline hanya bisa dilihat.</Pesan>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Kartu judul="Kegiatan berikutnya" keterangan={terpilih?.tanggal_tanam ? `Menurut tanggal tanam ${terpilih.kode}` : undefined}>
          {berikut ? (
            <div className="flex flex-col gap-1">
              <p className="num text-base font-bold">
                {tanggalPendek(berikut.tanggal)}
                {berikut.hst != null ? ` · ${formatAngka(berikut.hst, 0)} ${umur.singkat}` : ""}
              </p>
              <ul className="flex flex-col gap-0.5 text-base">
                {berikut.kegiatan.map((k, i) => (
                  <li key={`${i}-${k}`}>{k}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-base text-redup">
              {!terpilih?.tanggal_tanam
                ? "Tanggal kegiatan muncul setelah tanggal tanam diisi."
                : baris.length === 0
                  ? "Belum ada baris timeline untuk musim ini."
                  : "Tidak ada kegiatan terjadwal lagi."}
            </p>
          )}
          {/* Temuan walkthrough S-2: tautan menyebut lahan yang belum bertanggal; hilang bila semua sudah bertanggal. */}
          {dto.href.isi_tanam && tanpaTanggal.length > 0 && (
            <Link href={dto.href.isi_tanam} className="min-h-11 self-start content-center text-sm font-bold text-hijau-teks underline">
              {`Isi tanggal tanam ${tanpaTanggal.map((l) => l.kode).join(", ")} ›`}
            </Link>
          )}
        </Kartu>
        {kartuUmur && (
          <Kartu judul={`Umur tanaman ${kartuUmur.kode}`}>
            <dl className="num grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-base">
              <dt className="text-redup">Umur</dt>
              <dd className="font-bold">{kartuUmur.hst == null ? umur.belum : `${formatAngka(kartuUmur.hst, 0)} ${umur.singkat}`}</dd>
              <dt className="text-redup">Tanggal tanam</dt>
              <dd>{kartuUmur.tanam ? tanggalPendek(kartuUmur.tanam) : "-"}</dd>
              <dt className="text-redup">Mulai panen</dt>
              <dd>{kartuUmur.panen ? tanggalPendek(kartuUmur.panen) : "-"}</dd>
            </dl>
          </Kartu>
        )}
      </div>
      <PitaFase
        judul="Fase tanaman"
        keterangan={terpilih?.tanggal_tanam ? `Hari ini ditandai untuk ${terpilih.kode}` : undefined}
        sisipan={pemilihLahan}
        data={dto.pita}
        satuan={umur.singkat}
        tautanKosong={dto.href.fase ? { href: dto.href.fase, teks: "Atur fase" } : null}
      />
    </>
  );

  const p = dto.parameter;
  const rentang = (a: number | null, z: number | null) => (a == null ? "-" : z != null && z !== a ? `${formatAngka(a, 0)}-${formatAngka(z, 0)}` : formatAngka(a, 0));
  const samping = (
    <>
      <MeterKebutuhanBahan
        judul="Kebutuhan bahan musim ini"
        keterangan="Sisa kebutuhan musim ini dibanding stok"
        baris={dto.kebutuhan_musim}
        tautan={dto.href.susun ? { href: dto.href.susun, teks: "Susun pos anggaran dari timeline" } : null}
        pesanKosong="Belum ada kebutuhan bahan yang terhitung untuk musim ini."
      />
      <Kartu judul="Fase dan umur panen">
        {dto.fase.length === 0 ? (
          <p className="text-base text-redup">{kosongFase(peran)}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-base">
            {dto.fase.map((f) => (
              <li key={f.id} className="flex flex-wrap justify-between gap-x-3">
                <span className="font-semibold">{f.nama}</span>
                <span className="num text-redup">
                  {f.tanda_panen ? "panen" : f.hst_mulai == null ? "label timeline" : `mulai ${formatAngka(f.hst_mulai, 0)} ${umur.singkat}`}
                  {f.tanda_rambut ? " · keluar rambut" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
        <dl className="num grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-garis pt-2 text-base">
          <dt className="text-redup">Umur panen</dt>
          <dd className="font-bold">
            {rentang(p.umur_awal, p.umur_akhir)} {umur.singkat}
          </dd>
          <dt className="text-redup">Keluar rambut ke panen</dt>
          <dd>{rentang(p.rambut_awal, p.rambut_akhir)} hari</dd>
        </dl>
        {p.bawaan && (
          <p className="text-sm text-redup">
            <Chip ragam="netral">{TEKS_BAWAAN}</Chip> Sebagian nilai memakai bawaan karena parameter tanam musim ini belum diisi.
          </p>
        )}
        {dto.href.fase && (
          <Link href={dto.href.fase} className="min-h-11 self-start content-center text-sm font-bold text-hijau-teks underline">
            Atur fase ›
          </Link>
        )}
      </Kartu>
      <Kartu judul="Jenis kerja dan patokan tenaga">
        {dto.jenis_kerja.filter((j) => j.aktif).length === 0 ? (
          <p className="text-base text-redup">Belum ada jenis kerja.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-base">
            {dto.jenis_kerja
              .filter((j) => j.aktif)
              .map((j) => (
                <li key={j.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="font-semibold">{j.nama}</span>
                  <span className="flex items-center gap-2 text-sm text-redup">
                    {j.cara_label}
                    {j.patokan_kosong && <ChipStatus nada="perhatian" label="patokan belum diisi" />}
                  </span>
                </li>
              ))}
          </ul>
        )}
        {dto.href.jenis_kerja && (
          <Link href={dto.href.jenis_kerja} className="min-h-11 self-start content-center text-sm font-bold text-hijau-teks underline">
            Atur jenis kerja ›
          </Link>
        )}
      </Kartu>
    </>
  );

  const sesudah = (
    <p>
      <Link href={hrefPustaka(dasar)} className="inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks underline">
        Catatan templat di Pustaka ›
      </Link>
    </p>
  );

  const templat = dto.opsi
    ? dto.opsi.templat.map((t) => ({ id: t.id, nama: t.nama, banyak: t.banyak, keterangan: t.keterangan, pratinjau: t.pratinjau, tanpa_bahan: tanpaBahan.templat[t.id] ?? 0 }))
    : null;
  const musimSumber = dto.opsi
    ? dto.opsi.musim_sumber.map((s) => ({ id: s.id, nama: s.nama, banyak: s.banyak, keterangan: null, pratinjau: s.pratinjau, tanpa_bahan: tanpaBahan.musim[s.id] ?? 0 }))
    : null;
  // "Salin dari {musim lalu}" (rancangan §6.2): sumber terdekat SEBELUM musim ini menurut urutan pemilih musim
  // (`siklus_urut`); bila tidak ada, sumber terakhir.
  const posisi = new Map(dto.pilihan.map((p, i) => [p.id, i]));
  const kini = musim ? (posisi.get(musim.id) ?? Infinity) : Infinity;
  const sumberLalu = musimSumber
    ? ([...musimSumber].reverse().find((s) => (posisi.get(s.id) ?? Infinity) < kini) ?? musimSumber.at(-1) ?? null)
    : null;

  return (
    <EditorTimeline
      usahaId={usahaId}
      penggunaId={penggunaId}
      remah={remah}
      musim={musim}
      boleh={dto.boleh}
      sidik={dto.sidik}
      baris={baris}
      lahan={dto.lahan}
      lahanTerpilih={dto.lahan_terpilih}
      fase={dto.fase}
      jenisKerja={dto.jenis_kerja}
      bahan={dto.opsi?.bahan ?? []}
      templat={templat}
      musimSumber={musimSumber}
      musimLaluId={sumberLalu?.id ?? null}
      teksKosongTemplat={kosongTemplat(peran)}
      teksKosong={dto.boleh.ubah ? null : "Belum ada baris timeline untuk musim ini."}
      umur={umur}
      diAtasNav={kx.peran === "pengelola"}
      susun={susun}
      hrefTutupSusun={hrefTimeline(dasar, musim.id, { lahan: lahanQ })}
      aksi={{
        simpan: aksiSimpanBaris.bind(null, usahaId),
        hapus: aksiHapusBaris.bind(null, usahaId),
        geser: aksiGeserHst.bind(null, usahaId),
        urut: aksiUrutkanBaris.bind(null, usahaId),
        templat: aksiTerapkanTemplat.bind(null, usahaId),
        salin: aksiSalinTimeline.bind(null, usahaId),
        simpanTemplat: aksiSimpanSebagaiTemplat.bind(null, usahaId),
        susun: aksiSusunAnggaran.bind(null, usahaId),
      }}
      nav={kepalaNav}
      sebelum={sebelum}
      samping={samping}
      sesudah={sesudah}
    />
  );
}
