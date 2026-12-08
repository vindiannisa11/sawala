/**
 * Dashboard › Realisasi dibanding rencana, per kategori (AG-6, AG-7, AG-9; rancangan Tahap 3 §5, catatan-grafik
 * §3.3; kritik ux W-4, S-6, S-7, S-8). Komponen server; menerima bagian DTO `anggaran` saja. Sasaran ketuk SR-5.
 *
 * - Daftar meter dalam urutan kategori (bukan diperingkat). Skala tetap 0-150 % dengan garis 100 % padat 2 px tinta.
 *   Isian dipotong di 150 % dan persennya tetap dicetak ("212% ›").
 * - Aturan meter skill dataviz: isian membawa keparahan (melebihi → oker, lainnya → seri-1), dan jalur adalah langkah
 *   lebih terang dari ramp yang sama (melebihi → oker-muda, lainnya → hijau-muda; kritik ux S-7).
 * - Baris tanpa meter (rencana belum lengkap, tidak dianggarkan, piutang) memakai teks redup di tempat meter.
 * - Baris `nihil` tidak digambar, tetapi tetap ada di tabel.
 * - Penyimpangan yang disengaja (kritik ux S-8): tanpa island dan tanpa tooltip, karena semua nilai sudah tercetak;
 *   lapisan hover berupa sorotan baris CSS (`hover:bg-latar focus-within:bg-latar`).
 * - Lebar wadah < 36rem: tiap baris tiga lapis (nama + keping; meter selebar penuh; angka). ≥ 36rem: satu baris empat
 *   kolom seperti prototipe. Baris tick dan semua baris meter berbagi satu kisi (`grid-cols-subgrid`), sehingga skala
 *   meter sama di setiap baris apa pun panjang label kepingnya.
 * - Tahap 4 (catatan-layar §5.1, §6 no. 13 dan 18): dipakai ulang apa adanya di Laporan › Anggaran vs realisasi
 *   (`id={null}`). Dua tautan opsional berupa href jadi, bawaan null; grafik tidak menyusun href dan tidak menilai
 *   peran, karena grafik ini juga tampil bagi Pengelola bergerbang N:
 *   - `tautanLaporan` → "Laporan lengkap ›" di kaki kartu (Dashboard saja; Laporan memberi null);
 *   - `tautanSusun` → "Susun anggaran" di keadaan kosong (Pemodal saja, ke Pengaturan › Anggaran).
 * - Tahap 5 (kritik ux W-10): dipakai ulang di Kartu lahan dengan baris per sub kategori. Prop opsional `judul`,
 *   `keterangan`, `labelBaris`, `caption` (bawaan = teks Dashboard, `TEKS_GRAFIK_ANGGARAN`) dan `tabel` (pengganti
 *   kembaran tabel, atau null bila layar sudah memuat tabel yang sama), agar layar hanya punya satu tabel.
 */
import type { ReactNode } from "react";
import type { BarisAnggaran, GrafikAnggaran as DtoAnggaran } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { teksPersen } from "@/inti/tampil/teks-umum";
import { formatRupiah } from "@/inti/angka";
import { ChipStatus } from "@/ui/dasar";
import { GrafikKosong, TEKS_ANGGARAN_BELUM_DIISI, TEKS_SUSUN_ANGGARAN } from "@/ui/grafik/kosong";
import { potongMeter, rupiahRingkas } from "@/ui/grafik/skala";
import { TabelGrafik } from "@/ui/grafik/tabel";
import { GrafikKartu, TEKS_LAPORAN_LENGKAP } from "@/ui/grafik/wadah";

/** Skala meter tetap: 150 % rencana. */
const SKALA_METER = 1.5;
const TICK_METER = [0, 0.5, 1, 1.5] as const;

/**
 * Satu kisi bersama untuk baris tick dan semua baris meter. Baris memakai `grid-cols-subgrid`, jadi kolom keping
 * (`auto`) diukur sekali dari keping terlebar, dan kolom meter sama lebar di setiap baris: garis 100 % dan tick
 * 0-150 % sejajar antarbaris.
 */
const KISI_BERSAMA = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-3 @2xl:grid-cols-[11rem_minmax(0,1fr)_12rem_auto]";
const SUBKISI = "col-span-full grid grid-cols-subgrid";
const SEL_METER = "col-span-2 row-start-2 @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1";

function teksTanpaMeter(b: BarisAnggaran): string | null {
  switch (b.status) {
    case "rencana_belum_lengkap":
      return `Rencana belum lengkap, realisasi ${rupiahRingkas(b.realisasi)}`;
    case "tidak_dianggarkan":
      return `Tidak ada rencana, realisasi ${rupiahRingkas(b.realisasi)}`;
    case "piutang":
      return `Kasbon Pengelola, bukan biaya: ${rupiahRingkas(b.realisasi)}`;
    default:
      return b.rasio == null ? `Realisasi ${rupiahRingkas(b.realisasi)}` : null;
  }
}

function MeterAnggaran({ b }: { b: BarisAnggaran }) {
  const m = potongMeter(b.rasio, SKALA_METER);
  if (!m) return null;
  const melebihi = b.status === "melebihi" || (b.rasio != null && b.rasio > 1);
  return (
    <div aria-hidden="true" data-jalur="" className={`relative h-2.5 rounded-full ${melebihi ? "bg-oker-muda" : "bg-hijau-muda"}`}>
      {m.lebar > 0 && (
        <div
          data-tanda=""
          className={`absolute inset-y-0 left-0 ${m.terpotong ? "rounded-l-full" : "rounded-full"} ${melebihi ? "bg-oker" : "bg-seri-1"}`}
          style={{ width: `${m.lebar}%` }}
        />
      )}
      <div data-tanda="" className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-tinta" style={{ left: `${100 / SKALA_METER}%` }} />
    </div>
  );
}

function BarisMeter({ b }: { b: BarisAnggaran }) {
  const teks = teksTanpaMeter(b);
  const m = teks ? null : potongMeter(b.rasio, SKALA_METER);
  return (
    <li className={`${SUBKISI} items-center gap-y-1.5 rounded-xl px-2 py-2 hover:bg-latar focus-within:bg-latar`}>
      <span className="col-start-1 row-start-1 min-w-0 text-base font-bold">
        {b.nama}
        {b.bertanda && (
          <>
            <span aria-hidden="true">{"\u00a0*"}</span>
            <span className="sr-only"> (ada pos rencana belum diketahui)</span>
          </>
        )}
      </span>
      <span className="col-start-2 row-start-1 justify-self-end @2xl:col-start-4">
        <ChipStatus nada={b.nada} label={b.status_label} />
      </span>
      {/* Baris tanpa meter: kalimatnya memakai juga kolom angka, supaya tidak patah di kolom meter yang sempit. */}
      <div className={teks ? `${SEL_METER} @2xl:col-span-2` : SEL_METER}>{teks ? <span className="text-sm text-redup">{teks}</span> : <MeterAnggaran b={b} />}</div>
      {m && b.rasio != null && (
        <span className="num col-span-2 row-start-3 text-sm text-redup @2xl:col-span-1 @2xl:col-start-3 @2xl:row-start-1 @2xl:text-right">
          {rupiahRingkas(b.realisasi)} dari {rupiahRingkas(b.rencana)},{" "}
          <span className="font-bold text-tinta">
            {teksPersen(b.rasio)}
            {m.terpotong ? " ›" : ""}
          </span>
        </span>
      )}
    </li>
  );
}

/** Teks bawaan (Dashboard dan Laporan › Anggaran); Kartu lahan menggantinya lewat prop (Tahap 5 kritik ux W-10). */
export const TEKS_GRAFIK_ANGGARAN = {
  judul: "Realisasi dibanding rencana, per kategori",
  keterangan: "Biaya Pemodal per kategori dibanding rencana anggaran. Garis tegak = 100% rencana.",
  labelBaris: "Kategori",
  caption: "Realisasi dibanding rencana per kategori (Rp)",
} as const;

export function GrafikAnggaranKategori({
  data,
  id = "anggaran",
  tautanLaporan = null,
  tautanSusun = null,
  judul = TEKS_GRAFIK_ANGGARAN.judul,
  keterangan = TEKS_GRAFIK_ANGGARAN.keterangan,
  labelBaris = TEKS_GRAFIK_ANGGARAN.labelBaris,
  caption = TEKS_GRAFIK_ANGGARAN.caption,
  tabel: tabelPengganti,
}: {
  data: DtoAnggaran;
  id?: JangkarDashboard | null;
  /** Href Laporan › Anggaran vs realisasi ("Laporan lengkap ›"); null = tanpa tautan. Tidak dipakai saat kosong. */
  tautanLaporan?: string | null;
  /** Href Pengaturan › Anggaran untuk keadaan kosong ("Susun anggaran"); hanya untuk Pemodal. null = tanpa tautan. */
  tautanSusun?: string | null;
  /**
   * Prop teks opsional (Tahap 5 kritik ux W-10), bawaan = teks Dashboard di atas. Kartu lahan memberi judul "Rencana
   * dibanding realisasi per sub kategori", keterangan lahan + musim, dan labelBaris "Sub kategori".
   */
  judul?: string;
  keterangan?: string;
  /** Judul kolom pertama tabel kembar. */
  labelBaris?: string;
  /** Caption tabel kembar. */
  caption?: string;
  /**
   * Pengganti tabel kembar (ux W-10 "cukup satu tabel"): tidak diberikan = tabel bawaan; `null` = tanpa tabel kembar
   * (layar sudah memuat tabel lengkap yang sama); node = tabel itu dipakai sebagai kembaran.
   */
  tabel?: ReactNode;
}) {
  const bk = data.belum_diklasifikasi;
  const kosong = data.total.rencana === 0 && data.total.realisasi === 0 && bk.rencana === 0 && bk.realisasi === 0;

  if (kosong) {
    return (
      <GrafikKartu id={id} judul={judul}>
        <GrafikKosong pesan={`${TEKS_ANGGARAN_BELUM_DIISI}.`} tautan={tautanSusun ? { href: tautanSusun, teks: TEKS_SUSUN_ANGGARAN } : null} tinggi={120} />
      </GrafikKartu>
    );
  }

  const tampil = data.baris.filter((b) => b.status !== "nihil");
  const adaBertanda = data.baris.some((b) => b.bertanda);
  // Sumbu 0-150% dan kalimat "Garis tegak" hanya bermakna bila ada baris yang bermeter.
  const adaMeter = tampil.some((b) => !teksTanpaMeter(b) && potongMeter(b.rasio, SKALA_METER));
  const t = data.total;

  const ringkasan = (
    <>
      <p>
        <span className="font-bold">
          Total {rupiahRingkas(t.realisasi)} dari {rupiahRingkas(t.rencana)}
          {t.rasio != null ? ` (${teksPersen(t.rasio)})` : ""}
        </span>
        {data.pos_belum_diketahui > 0 && <span className="text-redup">, {data.pos_belum_diketahui} pos rencana belum diketahui</span>}
      </p>
      {data.total_melebihi && (
        <span className="self-start">
          <ChipStatus nada="kritis" label="Total realisasi melebihi rencana" />
        </span>
      )}
      {(bk.realisasi !== 0 || bk.rencana !== 0) && (
        <p className="text-redup">
          Belum diklasifikasi: realisasi {rupiahRingkas(bk.realisasi)}
          {bk.rencana !== 0 ? `, rencana ${rupiahRingkas(bk.rencana)}` : ""}
        </p>
      )}
      {adaBertanda && <p className="text-[13px] text-redup">* Ada pos rencana yang jumlahnya belum diketahui.</p>}
    </>
  );

  const baris = data.baris.map((b) => ({
    kunci: b.kategori_id,
    sel: [`${b.nama}${b.bertanda ? " *" : ""}`, formatRupiah(b.rencana), formatRupiah(b.realisasi), formatRupiah(b.selisih), b.rasio != null ? teksPersen(b.rasio) : "—", b.status_label],
  }));
  if (bk.realisasi !== 0 || bk.rencana !== 0) {
    baris.push({ kunci: "belum-diklasifikasi", sel: ["Belum diklasifikasi", formatRupiah(bk.rencana), formatRupiah(bk.realisasi), formatRupiah(bk.rencana - bk.realisasi), "—", "—"] });
  }
  const tabelBawaan = (
    <TabelGrafik
      caption={caption}
      kolom={[
        { judul: labelBaris },
        { judul: "Rencana", angka: true },
        { judul: "Realisasi", angka: true },
        { judul: "Selisih", angka: true },
        { judul: "%", angka: true },
        { judul: "Status" },
      ]}
      baris={baris}
      kaki={["Total", formatRupiah(t.rencana), formatRupiah(t.realisasi), formatRupiah(t.selisih), t.rasio != null ? teksPersen(t.rasio) : "—", ""]}
    />
  );
  const tabel = tabelPengganti === undefined ? tabelBawaan : tabelPengganti;

  return (
    <GrafikKartu
      id={id}
      judul={judul}
      keterangan={adaMeter ? keterangan : keterangan.replace(/\s*Garis tegak[^.]*\./, "")}
      ringkasan={ringkasan}
      tabel={tabel}
      tautan={tautanLaporan ? { href: tautanLaporan, teks: TEKS_LAPORAN_LENGKAP } : null}
    >
      <div className={KISI_BERSAMA}>
        {adaMeter && <div aria-hidden="true" className={`${SUBKISI} px-2`}>
          <div className="relative col-span-2 h-4 text-xs text-redup @2xl:col-span-1 @2xl:col-start-2">
            {TICK_METER.map((k) => (
              <span
                key={k}
                className={`num absolute top-0 whitespace-nowrap ${k === 0 ? "" : k === SKALA_METER ? "-translate-x-full" : "-translate-x-1/2"}`}
                style={{ left: `${(k / SKALA_METER) * 100}%` }}
              >
                {Math.round(k * 100)}%
              </span>
            ))}
          </div>
        </div>}
        <ul className={SUBKISI}>
          {tampil.map((b) => (
            <BarisMeter key={b.kategori_id} b={b} />
          ))}
        </ul>
      </div>
    </GrafikKartu>
  );
}
