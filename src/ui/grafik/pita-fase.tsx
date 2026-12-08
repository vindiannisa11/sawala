/**
 * Pita fase dan lini masa musim (komponen server; rancangan Tahap 5 §7.1, catatan-layar §5.1; keputusan kritik ux S-6).
 *
 * - `PitaFase`: satu lajur pada sumbu HST (Timeline, lahan terpilih; pratinjau Pengaturan › Fase dengan `tanpaKartu`).
 * - `LiniMasa`: satu lajur per lahan pada sumbu tanggal bersama (Lahan), karena lahan ditanam pada tanggal berbeda.
 *
 * Tanda:
 * - Ruas = fase berurutan, warna ramp ordinal satu rona `--color-fase-1..7` dari `langkah` di DTO (proyektor mengisinya
 *   dengan `langkahRamp`). Ruas dipisah celah 2 px warna permukaan, tanpa garis tepi. Fase label saja (`langkah` null)
 *   = latar `latar` + tepi 1 px `grafik-sumbu`. Fase panen = langkah tergelap + garis luar 1 px tinta, bukan oker
 *   (oker khusus status PERHATIAN; catatan-layar §6).
 * - Teks tidak pernah di dalam ruas (tinta di atas langkah 3 hanya 4,35:1) dan tidak pernah memakai warna seri.
 * - Label (kritik ux S-6): nama fase dicetak di bawah ruas hanya bila SEMUA nama muat pada plot tersempit
 *   (`labelPitaMuat`, ±300 px). Bila tidak, setiap ruas diberi nomor kecil di bawahnya dan satu legenda bersama di bawah
 *   grafik menyebut "1 Nama (rentang)". Label dan nomor tidak dicampur, dan label yang tidak muat tidak dirender sama
 *   sekali (bukan disembunyikan CSS, bukan dipotong elipsis). Lini masa (n lajur) selalu memakai nomor + satu legenda
 *   bersama, bukan label per lajur; nomor mengikuti urutan fase pertama kali muncul, jadi sama di setiap lajur.
 * - "Hari ini": garis tegak 2 px tinta bercincin permukaan 2 px (tetap terlihat di atas langkah gelap). Titik kegiatan
 *   timeline: bulatan 10 px bercincin permukaan 2 px, `grafik-redam` bila sudah lewat.
 * - Semua tanda membawa `data-tanda` (aturan `forced-colors` di globals.css).
 *
 * Tanpa island dan tanpa tooltip: setiap nilai tercetak di label/legenda dan di kembaran tabel (Tahap 3 kritik ux S-8).
 * Tidak mengimpor `@/inti/akses` atau `@/modul`: jenis prop di bawah mencerminkan `PitaFaseDto` dan `LiniMasaDto`
 * (`src/modul/tanaman/tampil/jenis.ts`) kolom demi kolom, sehingga layar meneruskan bagian DTO apa adanya. Istilah umur
 * (`Modul.istilahUmur.singkat`) dan label unit datang dari pemanggil.
 */
import type { ReactNode } from "react";
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { PilLahan } from "../dasar";
import { GrafikKosong } from "./kosong";
import { Legenda, type ButirLegenda } from "./legenda";
import {
  angkaSumbu,
  geometriPita,
  hariSejak,
  labelMinggu,
  labelPitaMuat,
  perataanLabel,
  perataanTick,
  posisiPada,
  teksMuat,
  tickTakBerdesakan,
  type GeometriRuas,
} from "./skala";
import { TabelGrafik } from "./tabel";
import { latarFase } from "./warna";
import { GrafikKartu } from "./wadah";

// ---------------------------------------------------------------------------
// Jenis prop (cermin DTO modul; diperiksa keterpaduannya di uji/grafik/pita-fase.test.ts)
// ---------------------------------------------------------------------------

/** Cermin `RuasPitaDto`: `mulai`/`akhir` posisi pada sumbu HST; `akhir` = ujung ruas (= `mulai` ruas berikutnya). */
export type RuasPita = { fase_id: Id; nama: string; mulai: number; akhir: number; langkah: number | null; panen: boolean };

/** Cermin `PitaFaseDto`. */
export type DataPitaFase = {
  sumbu: { min: number; maks: number; tanda: readonly number[] };
  ruas: readonly RuasPita[];
  hari_ini: number | null;
  titik: readonly { hst: number; lewat: boolean }[];
  kosong: string | null;
};

/** Cermin ruas `LiniMasaDto.lajur[].ruas`; `akhir` = ujung ruas (tanggal awal ruas berikutnya). */
export type RuasLiniMasa = { fase_id: Id; nama: string; awal: Tanggal; akhir: Tanggal; langkah: number | null; panen: boolean };

/** Cermin `LiniMasaDto.lajur[number]`. */
export type LajurLiniMasa = {
  unit_id: Id;
  kode: string;
  tanggal_tanam: Tanggal | null;
  ruas: readonly RuasLiniMasa[];
  panen_mulai: Tanggal | null;
  panen_selesai: Tanggal | null;
  fase_kini: string | null;
  hst: number | null;
};

/** Cermin `LiniMasaDto`. */
export type DataLiniMasa = {
  sumbu: { awal: Tanggal; akhir: Tanggal; tanda: readonly Tanggal[] } | null;
  hari_ini: Tanggal;
  lajur: readonly LajurLiniMasa[];
  kosong: string | null;
};

// ---------------------------------------------------------------------------
// Teks bawaan (generik; kalimat keadaan kosong dari DTO didahulukan)
// ---------------------------------------------------------------------------

export const TEKS_HARI_INI = "Hari ini";
export const TEKS_TITIK_KEGIATAN = "Tanggal kegiatan di timeline";
export const TEKS_FASE_KOSONG = "Fase musim ini belum diatur";
export const TEKS_LINI_MASA_KOSONG = "Lini masa muncul setelah tanggal tanam diisi";
export const TEKS_LAJUR_TANPA_TANGGAL = "Belum ada tanggal tanam";

type Tautan = { href: string; teks: string } | null;

// ---------------------------------------------------------------------------
// Bagian bersama
// ---------------------------------------------------------------------------

function kelasRuas(langkah: number | null, panen: boolean): string {
  if (panen) return `${latarFase(7)} outline outline-1 outline-tinta`;
  if (langkah == null) return "border border-grafik-sumbu bg-latar";
  return latarFase(langkah);
}

/** Celah 2 px warna permukaan antarruas: 1 px dipotong dari tiap sisi. */
function gayaRuas(g: GeometriRuas) {
  return { left: `calc(${g.kiri}% + 1px)`, width: `max(2px, calc(${g.lebar}% - 2px))` };
}

const GESER: Record<"kiri" | "tengah" | "kanan", string> = { kiri: "", tengah: "-translate-x-1/2", kanan: "-translate-x-full" };

function Ruas({ g, langkah, panen }: { g: GeometriRuas; langkah: number | null; panen: boolean }) {
  return <div data-tanda="" data-ruas="" className={`absolute inset-y-0 rounded-[3px] ${kelasRuas(langkah, panen)}`} style={gayaRuas(g)} />;
}

/** Garis "Hari ini" di dalam lajur (melewati ruas 4 px di atas dan bawah). */
function GarisHariIni({ pos }: { pos: number }) {
  return <div data-tanda="" data-hari-ini="" className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-tinta ring-2 ring-kartu" style={{ left: `${pos}%` }} />;
}

/** Label "Hari ini" di atas plot, diratakan agar tidak keluar kartu. */
function LabelHariIni({ pos, teks }: { pos: number; teks: string }) {
  return (
    <div className="relative h-5">
      <span
        className={`absolute top-0 whitespace-nowrap text-xs font-bold leading-5 text-tinta ${GESER[perataanLabel(teks, pos)]}`}
        style={{ left: `${pos}%` }}
      >
        {teks}
      </span>
    </div>
  );
}

function BarisTick({ tick }: { tick: readonly { pos: number; teks: string }[] }) {
  if (!tick.length) return null;
  return (
    <div aria-hidden="true" className="relative h-4 border-t border-grafik-sumbu">
      {tick.map((t) => (
        <span
          key={`${t.pos}-${t.teks}`}
          className={`num absolute top-0.5 whitespace-nowrap text-xs leading-none text-redup ${GESER[perataanTick(t.pos)]}`}
          style={{ left: `${t.pos}%` }}
        >
          {t.teks}
        </span>
      ))}
    </div>
  );
}

/** Nomor fase di bawah ruas (mode nomor); nomor yang tidak muat di ruasnya tidak dicetak (legenda dan tabel memuatnya). */
function BarisNomor({ ruas }: { ruas: readonly { no: number; g: GeometriRuas | null }[] }) {
  return (
    <div aria-hidden="true" className="relative h-4">
      {ruas.map((r, i) =>
        r.g && teksMuat(String(r.no), r.g.lebar) ? (
          <span
            key={i}
            data-nomor-fase=""
            className="num absolute top-0 -translate-x-1/2 text-xs font-bold leading-4 text-tinta"
            style={{ left: `${r.g.kiri + r.g.lebar / 2}%` }}
          >
            {r.no}
          </span>
        ) : null,
      )}
    </div>
  );
}

type ButirFase = { no: number; nama: string; langkah: number | null; panen: boolean; rentang: string | null };

/** Satu legenda bersama di bawah grafik (kritik ux S-6): kunci warna + nomor + nama (+ rentang pada sumbu HST). */
function LegendaFase({ butir }: { butir: readonly ButirFase[] }) {
  if (!butir.length) return null;
  return (
    <ol aria-label="Keterangan fase" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {butir.map((b) => (
        <li key={b.no} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" data-tanda="" className={`inline-block size-2.5 shrink-0 rounded-[3px] ${kelasRuas(b.langkah, b.panen)}`} />
          <span className="num font-bold text-tinta">{b.no}</span>
          <span className="font-semibold text-tinta">{b.nama}</span>
          {b.rentang && <span className="num text-redup">({b.rentang})</span>}
        </li>
      ))}
    </ol>
  );
}

/** Kartu atau wadah polos (pratinjau di dalam halaman lain); keduanya `@container` dan `grafik`. */
function Bingkai({
  tanpaKartu,
  id,
  judul,
  keterangan,
  sisipan,
  legenda,
  ringkasan,
  tabel,
  children,
}: {
  tanpaKartu: boolean;
  id?: string | null;
  judul: ReactNode;
  keterangan?: ReactNode;
  sisipan?: ReactNode;
  legenda?: ReactNode;
  ringkasan?: ReactNode;
  tabel?: ReactNode;
  children?: ReactNode;
}) {
  if (!tanpaKartu) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={keterangan} sisipan={sisipan} legenda={legenda} ringkasan={ringkasan} tabel={tabel}>
        {children}
      </GrafikKartu>
    );
  }
  return (
    <div id={id ?? undefined} className="grafik @container flex min-w-0 flex-col gap-3">
      {sisipan}
      {legenda}
      {children}
      {ringkasan && <div className="flex flex-col gap-1.5 text-sm">{ringkasan}</div>}
      {tabel}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pita fase (sumbu HST, satu lajur)
// ---------------------------------------------------------------------------

export function PitaFase({
  id = null,
  judul,
  keterangan,
  sisipan,
  data,
  satuan,
  teksTitik = TEKS_TITIK_KEGIATAN,
  tautanKosong = null,
  tanpaKartu = false,
  nomorFase,
}: {
  id?: string | null;
  judul: ReactNode;
  keterangan?: ReactNode;
  /** Isi di bawah judul, mis. pemilih lahan Timeline (milik layar). */
  sisipan?: ReactNode;
  data: DataPitaFase;
  /** Istilah umur singkat dari modul (`istilahUmur.singkat`). */
  satuan: string;
  /** Teks legenda titik kegiatan timeline. */
  teksTitik?: string;
  /** Tautan keadaan kosong (layar memberi hanya untuk penonton yang boleh, mis. Pemodal ke Pengaturan › Fase). */
  tautanKosong?: Tautan;
  /** Tanpa kartu: dipasang di dalam kartu lain (pratinjau Pengaturan › Fase). */
  tanpaKartu?: boolean;
  /** Nomor per fase dari layar (Pengaturan › Fase: sama dengan nomor di daftar fase). Tanpa ini: urutan ruas. */
  nomorFase?: ReadonlyMap<Id, number>;
}) {
  const { min, maks, tanda } = data.sumbu;
  const geo = geometriPita(min, maks, data.ruas);
  const tergambar = data.ruas.some((_, i) => geo.ruas[i] != null);

  if (data.kosong || !data.ruas.length || !geo.sah || !tergambar) {
    return (
      <Bingkai tanpaKartu={tanpaKartu} id={id} judul={judul} keterangan={keterangan} sisipan={sisipan}>
        <GrafikKosong pesan={data.kosong ?? TEKS_FASE_KOSONG} tautan={tautanKosong} tinggi={96} />
      </Bingkai>
    );
  }

  const ruas = data.ruas.map((r, i) => ({ ...r, no: nomorFase?.get(r.fase_id) ?? i + 1, g: geo.ruas[i] }));
  const pakaiLabel = labelPitaMuat(ruas.map((r) => ({ nama: r.nama, geometri: r.g })));
  const posHariIni = posisiPada(data.hari_ini, min, maks);
  const teksHariIni = data.hari_ini != null ? `${TEKS_HARI_INI}, ${angkaSumbu(data.hari_ini)} ${satuan}` : TEKS_HARI_INI;

  // Titik kegiatan: satu per HST; bila ada yang belum lewat pada HST itu, titiknya tidak diredam.
  const perHst = new Map<number, boolean>();
  for (const t of data.titik) {
    if (!Number.isFinite(t.hst)) continue;
    perHst.set(t.hst, (perHst.get(t.hst) ?? true) && t.lewat);
  }
  const titik = [...perHst].flatMap(([hst, lewat]) => {
    const pos = posisiPada(hst, min, maks);
    return pos == null ? [] : [{ hst, lewat, pos }];
  });

  // Tick terakhir membawa istilah umur; tick 0 (hari tanam) selalu dipertahankan.
  const tick = tickTakBerdesakan(
    tanda.flatMap((t, i, semua) => {
      const pos = posisiPada(t, min, maks);
      return pos == null ? [] : [{ pos, nilai: t, teks: i === semua.length - 1 ? `${angkaSumbu(t)} ${satuan}` : angkaSumbu(t) }];
    }),
    undefined,
    (t) => t.nilai === 0,
  );

  const adaLewat = titik.some((t) => t.lewat);
  const adaAkan = titik.some((t) => !t.lewat);
  const butirLegenda: ButirLegenda[] = [
    ...(posHariIni != null ? [{ bentuk: "tegak" as const, warna: "tinta" as const, teks: TEKS_HARI_INI }] : []),
    ...(adaLewat ? [{ bentuk: "titik" as const, warna: "redam" as const, teks: "Kegiatan sudah lewat" }] : []),
    ...(adaAkan ? [{ bentuk: "titik" as const, warna: "tinta" as const, teks: teksTitik }] : []),
  ];

  let ringkasan: ReactNode = null;
  if (data.hari_ini != null) {
    const h = data.hari_ini;
    const kini = data.ruas.find((r, i) => h >= r.mulai && (h < r.akhir || (i === data.ruas.length - 1 && h <= r.akhir)));
    ringkasan = (
      <p>
        {TEKS_HARI_INI} {angkaSumbu(h)} {satuan}
        {kini ? (
          <>
            , fase <span className="font-bold">{kini.nama}</span>.
          </>
        ) : (
          "."
        )}
      </p>
    );
  }

  const tabel = (
    <TabelGrafik
      caption={`Fase dan rentang ${satuan}`}
      kolom={[{ judul: "Fase" }, { judul: `Mulai (${satuan})`, angka: true }, { judul: `Sampai (${satuan})`, angka: true }, { judul: "Keterangan" }]}
      baris={ruas.map((r) => ({
        kunci: `${r.no}-${r.fase_id}`,
        sel: [`${r.no}. ${r.nama}`, angkaSumbu(r.mulai), angkaSumbu(r.akhir), r.panen ? "Jendela panen" : r.langkah == null ? "Label timeline" : ""],
      }))}
    />
  );

  return (
    <Bingkai
      tanpaKartu={tanpaKartu}
      id={id}
      judul={judul}
      keterangan={keterangan}
      sisipan={sisipan}
      legenda={butirLegenda.length ? <Legenda butir={butirLegenda} /> : null}
      ringkasan={ringkasan}
      tabel={tabel}
    >
      <div className="flex min-w-0 flex-col">
        {posHariIni != null && <LabelHariIni pos={posHariIni} teks={teksHariIni} />}
        <div aria-hidden="true" className="relative h-[18px]">
          {ruas.map((r) => (r.g ? <Ruas key={`${r.no}-${r.fase_id}`} g={r.g} langkah={r.langkah} panen={r.panen} /> : null))}
          {posHariIni != null && <GarisHariIni pos={posHariIni} />}
        </div>
        {titik.length > 0 && (
          <div aria-hidden="true" className="relative mt-1.5 h-3.5">
            {titik.map((t) => (
              <span
                key={t.hst}
                data-tanda=""
                data-titik=""
                className={`absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-kartu sm:size-2.5 sm:ring-2 ${t.lewat ? "bg-grafik-redam" : "bg-tinta"}`}
                style={{ left: `${t.pos}%` }}
              />
            ))}
          </div>
        )}
        <div className="mt-1">
          {pakaiLabel ? (
            <div className="relative h-4">
              {ruas.map((r) =>
                r.g ? (
                  <span
                    key={`${r.no}-${r.fase_id}`}
                    data-label-fase=""
                    className="absolute top-0 whitespace-nowrap pl-px text-xs font-bold leading-4 text-tinta"
                    style={{ left: `${r.g.kiri}%`, width: `${r.g.lebar}%` }}
                  >
                    {r.nama}
                  </span>
                ) : null,
              )}
            </div>
          ) : (
            <BarisNomor ruas={ruas} />
          )}
        </div>
        <div className="mt-1.5">
          <BarisTick tick={tick} />
        </div>
      </div>
      {!pakaiLabel && (
        <LegendaFase
          butir={ruas.map((r) => ({ no: r.no, nama: r.nama, langkah: r.langkah, panen: r.panen, rentang: `${angkaSumbu(r.mulai)} sampai ${angkaSumbu(r.akhir)}` }))}
        />
      )}
    </Bingkai>
  );
}

// ---------------------------------------------------------------------------
// Lini masa musim (sumbu tanggal, satu lajur per lahan)
// ---------------------------------------------------------------------------

export function LiniMasa({
  id = null,
  judul,
  keterangan,
  aksi,
  sisipan,
  data,
  satuan,
  labelUnit = "Lahan",
  teksTanpaTanggal = TEKS_LAJUR_TANPA_TANGGAL,
  tautanKosong = null,
}: {
  id?: string | null;
  judul: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
  sisipan?: ReactNode;
  data: DataLiniMasa;
  /** Istilah umur singkat dari modul (`istilahUmur.singkat`). */
  satuan: string;
  /** Istilah unit dari modul (kolom pertama tabel kembar). */
  labelUnit?: string;
  /** Teks di dalam lajur lahan yang belum bertanggal tanam. */
  teksTanpaTanggal?: string;
  tautanKosong?: Tautan;
}) {
  const sumbu = data.sumbu;
  const adaTanggal = data.lajur.some((l) => l.tanggal_tanam != null);
  const maks = sumbu ? hariSejak(sumbu.awal, sumbu.akhir) : Number.NaN;

  if (data.kosong || !sumbu || !adaTanggal || !(maks > 0)) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={keterangan} aksi={aksi} sisipan={sisipan}>
        <GrafikKosong pesan={data.kosong ?? TEKS_LINI_MASA_KOSONG} tautan={tautanKosong} tinggi={96} />
      </GrafikKartu>
    );
  }

  // Nomor fase bersama: urutan fase pertama kali muncul di lajur mana pun (fase musim sama untuk semua lahan).
  const nomor = new Map<Id, ButirFase>();
  for (const l of data.lajur) {
    for (const r of l.ruas) {
      if (!nomor.has(r.fase_id)) nomor.set(r.fase_id, { no: nomor.size + 1, nama: r.nama, langkah: r.langkah, panen: r.panen, rentang: null });
    }
  }

  const lajur = data.lajur.map((l) => {
    const geo = geometriPita(
      0,
      maks,
      l.ruas.map((r) => ({ mulai: hariSejak(sumbu.awal, r.awal), akhir: hariSejak(sumbu.awal, r.akhir) })),
    );
    return { ...l, ruasG: l.ruas.map((r, i) => ({ ...r, no: nomor.get(r.fase_id)?.no ?? 0, g: geo.ruas[i] })) };
  });

  const posHariIni = posisiPada(hariSejak(sumbu.awal, data.hari_ini), 0, maks);

  const tick = tickTakBerdesakan(
    sumbu.tanda.flatMap((t, i, semua) => {
      const pos = posisiPada(hariSejak(sumbu.awal, t), 0, maks);
      return pos == null ? [] : [{ pos, teks: i === semua.length - 1 ? tanggalPendek(t) : labelMinggu(t, i > 0 ? semua[i - 1] : null) }];
    }),
  );

  const tp = (t: Tanggal | null) => (t ? tanggalPendek(t) : "—");
  const tabel = (
    <TabelGrafik
      caption={`Lini masa musim per ${labelUnit.toLowerCase()}`}
      kolom={[{ judul: labelUnit }, { judul: "Tanam" }, { judul: "Fase sekarang" }, { judul: satuan, angka: true }, { judul: "Perkiraan panen" }]}
      baris={data.lajur.map((l) => ({
        kunci: l.unit_id,
        sel: [
          l.kode,
          l.tanggal_tanam ? tp(l.tanggal_tanam) : teksTanpaTanggal,
          l.fase_kini ?? "—",
          l.hst != null ? angkaSumbu(l.hst) : "—",
          l.panen_mulai && l.panen_selesai ? `${tp(l.panen_mulai)} sampai ${tp(l.panen_selesai)}` : tp(l.panen_mulai ?? l.panen_selesai),
        ],
      }))}
    />
  );

  const indeksLabelHariIni = lajur.findIndex((l) => l.tanggal_tanam != null);

  return (
    <GrafikKartu
      id={id}
      judul={judul}
      keterangan={keterangan}
      aksi={aksi}
      sisipan={sisipan}
      // Temuan walkthrough Tahap 6 S-1: tanpa legenda "Hari ini" (label di atas garis penanda sudah menyebutnya, dan
      // label itu terbaca pembaca layar), supaya "Hari ini" tidak tampil dua kali.
      tabel={tabel}
    >
      <div className="flex min-w-0 flex-col">
        <ul className="flex flex-col gap-2.5">
          {lajur.map((l, idx) => (
            <li key={l.unit_id} className="flex min-w-0 flex-col gap-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm">
                <PilLahan kode={l.kode} />
                {l.tanggal_tanam && (l.hst != null || l.fase_kini) && (
                  <span className="font-semibold text-redup">
                    {[l.hst != null ? `${angkaSumbu(l.hst)} ${satuan}` : null, l.fase_kini].filter(Boolean).join(", ")}
                  </span>
                )}
              </p>
              {posHariIni != null && idx === indeksLabelHariIni && <LabelHariIni pos={posHariIni} teks={TEKS_HARI_INI} />}
              {l.tanggal_tanam ? (
                <>
                  <div aria-hidden="true" className="relative h-[18px]">
                    {l.ruasG.map((r, i) => (r.g ? <Ruas key={`${i}-${r.fase_id}`} g={r.g} langkah={r.langkah} panen={r.panen} /> : null))}
                    {posHariIni != null && <GarisHariIni pos={posHariIni} />}
                  </div>
                  <BarisNomor ruas={l.ruasG} />
                </>
              ) : (
                <div data-lajur-kosong="" className="flex h-6 items-center rounded-md border border-garis bg-latar px-2.5 text-xs font-medium leading-none text-redup">
                  {teksTanpaTanggal}
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-1.5">
          <BarisTick tick={tick} />
        </div>
      </div>
      <LegendaFase butir={[...nomor.values()]} />
    </GrafikKartu>
  );
}
