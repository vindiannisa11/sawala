/**
 * Daftar meter (komponen server; rancangan Tahap 5 §7.2, catatan-layar §5.2 dan §5.4; choosing-a-form "Meter list").
 *
 * - `MeterDaftar` generik: satu baris per butir (nama + keping status; meter selebar penuh di baris sendiri; teks
 *   nilai), bilah sejajar karena semua jalur berbagi satu lebar kolom. Jalur `hijau-muda` (langkah terang ramp yang
 *   sama), isian `seri-1`; ujung membulat. Butir "di bawah garis" tanpa bilah (mis. bahan di stok yang tidak ada di
 *   timeline).
 * - `MeterBiayaLahan` (PL-24 dibanding PL-32): skala bersama = perkiraan akhir terbesar; panjang jalur = perkiraan akhir
 *   lahan itu, isian = sudah keluar (`meterBersama`, dipotong di 100 % sebagai pengaman).
 * - `MeterKebutuhanBahan` (TL-9 atau TL-7/8): rasio per baris stok ÷ butuh (`meterRasio`), keping "Kurang {z}"
 *   PERHATIAN / "Cukup" OK / "Stok kosong" PERHATIAN; bahan yang tidak ada di timeline di bawah garis tanpa bilah.
 *
 * Satu seri → tanpa legenda; judul dan teks baris menamai isian dan jalur. Semua nilai tercetak, jadi tanpa tooltip dan
 * tanpa island (Tahap 3 kritik ux S-8); lapisan hover = sorotan baris CSS. Kembaran tabel `TabelGrafik`. Teks memakai
 * tinta/redup, tidak pernah warna seri. Tidak mengimpor `@/inti/akses` atau `@/modul`: jenis prop mencerminkan
 * `DtoLahan.meter` dan `KebutuhanBahanDto` (`src/modul/tanaman/tampil/jenis.ts`). Satuan, label unit, dan kalimat
 * kosong datang dari pemanggil (tanpa nama bahan atau satuan isi awal di kode).
 */
import type { ReactNode } from "react";
import type { Id } from "@/inti/hitung/jenis";
import type { Nada } from "@/inti/tampil/dashboard/jenis";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { teksPersen } from "@/inti/tampil/teks-umum";
import { ChipStatus } from "@/ui/dasar";
import { GrafikKosong } from "./kosong";
import { meterBersama, meterRasio, rupiahRingkas, type IsiMeter } from "./skala";
import { TabelGrafik } from "./tabel";
import { GrafikKartu } from "./wadah";

type Tautan = { href: string; teks: string } | null;

export type BarisMeter = {
  kunci: string;
  nama: string;
  /** Teks nilai yang dicetak di bawah meter (sudah diformat). */
  teks: string;
  /** null = baris tanpa bilah (nilai tetap tercetak). */
  meter: IsiMeter | null;
  chip?: { nada: Nada; label: string } | null;
  /** Baris kecil redup tambahan, mis. "1 kebutuhan belum diketahui". */
  catatan?: string | null;
};

export type ButirTanpaMeter = { kunci: string; nama: string; teks: string };

function ButirMeterDaftar({ m }: { m: IsiMeter }) {
  return (
    <div aria-hidden="true" className="h-2.5">
      <div data-jalur="" className="relative h-full rounded-full bg-hijau-muda" style={{ width: `${m.jalur}%` }}>
        {m.isi > 0 && <div data-tanda="" className="absolute inset-y-0 left-0 rounded-full bg-seri-1" style={{ width: `${m.isi}%` }} />}
      </div>
    </div>
  );
}

export function MeterDaftar({
  id = null,
  judul,
  keterangan,
  baris,
  bawah = [],
  ringkasan,
  tabel,
  tautan = null,
  pesanKosong,
  tautanKosong = null,
}: {
  id?: string | null;
  judul: ReactNode;
  keterangan?: ReactNode;
  baris: readonly BarisMeter[];
  /** Butir di bawah garis tipis, tanpa bilah. */
  bawah?: readonly ButirTanpaMeter[];
  ringkasan?: ReactNode;
  tabel?: ReactNode;
  tautan?: Tautan;
  pesanKosong: string;
  tautanKosong?: Tautan;
}) {
  if (!baris.length && !bawah.length) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={keterangan}>
        <GrafikKosong pesan={pesanKosong} tautan={tautanKosong} tinggi={96} />
      </GrafikKartu>
    );
  }
  return (
    <GrafikKartu id={id} judul={judul} keterangan={keterangan} ringkasan={ringkasan} tabel={tabel} tautan={tautan}>
      {baris.length > 0 && (
        <ul className="flex flex-col">
          {baris.map((b) => (
            <li
              key={b.kunci}
              data-baris-meter=""
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-dalam px-2 py-2 hover:bg-latar focus-within:bg-latar"
            >
              <span className="min-w-0 break-words text-sm font-bold">{b.nama}</span>
              <span className="justify-self-end">{b.chip ? <ChipStatus nada={b.chip.nada} label={b.chip.label} /> : null}</span>
              {b.meter && (
                <div className="col-span-2">
                  <ButirMeterDaftar m={b.meter} />
                </div>
              )}
              <span className="num col-span-2 text-sm text-redup">{b.teks}</span>
              {b.catatan && <span className="col-span-2 text-xs text-redup">{b.catatan}</span>}
            </li>
          ))}
        </ul>
      )}
      {bawah.length > 0 && (
        <ul data-bawah-garis="" className={`flex flex-col ${baris.length ? "border-t border-garis pt-1" : ""}`}>
          {bawah.map((b) => (
            <li key={b.kunci} className="flex flex-wrap items-baseline justify-between gap-x-3 px-2 py-1.5 text-sm">
              <span className="font-semibold">{b.nama}</span>
              <span className="num text-redup">{b.teks}</span>
            </li>
          ))}
        </ul>
      )}
    </GrafikKartu>
  );
}

// ---------------------------------------------------------------------------
// Biaya per lahan (PL-24 dibanding PL-32)
// ---------------------------------------------------------------------------

/** Cermin `DtoLahan.meter[number]`. */
export type BarisBiayaLahan = { unit_id: Id; kode: string; keluar: number; perkiraan: number };

export function MeterBiayaLahan({
  id = null,
  judul,
  keterangan,
  baris,
  labelUnit = "Lahan",
  pesanKosong,
}: {
  id?: string | null;
  judul: ReactNode;
  /** Wajib menyebut musim dan dasar pembagian, mis. "Musim {nama}; biaya Umum dibagi ke lahan yang ikut musim." */
  keterangan: ReactNode;
  baris: readonly BarisBiayaLahan[];
  labelUnit?: string;
  pesanKosong: string;
}) {
  const meter = meterBersama(baris.map((b) => ({ nilai: b.keluar, batas: b.perkiraan })));
  const isi: BarisMeter[] = baris.map((b, i) => ({
    kunci: b.unit_id,
    nama: b.kode,
    teks: `Sudah keluar ${rupiahRingkas(b.keluar)} dari perkiraan akhir ${rupiahRingkas(b.perkiraan)}${b.perkiraan > 0 ? ` (${teksPersen(b.keluar / b.perkiraan)})` : ""}`,
    meter: meter[i],
  }));
  const tabel = (
    <TabelGrafik
      caption={`Biaya per ${labelUnit.toLowerCase()}: sudah keluar dibanding perkiraan akhir musim (Rp)`}
      kolom={[{ judul: labelUnit }, { judul: "Sudah keluar", angka: true }, { judul: "Perkiraan akhir", angka: true }, { judul: "%", angka: true }]}
      baris={baris.map((b) => ({
        kunci: b.unit_id,
        sel: [b.kode, formatRupiah(b.keluar), formatRupiah(b.perkiraan), b.perkiraan > 0 ? teksPersen(b.keluar / b.perkiraan) : "—"],
      }))}
    />
  );
  return <MeterDaftar id={id} judul={judul} keterangan={keterangan} baris={isi} tabel={tabel} pesanKosong={pesanKosong} />;
}

// ---------------------------------------------------------------------------
// Kebutuhan bahan musim (TL-9) atau 14 hari (TL-7/8)
// ---------------------------------------------------------------------------

/** Cermin `KebutuhanBahanDto`. */
export type BarisKebutuhanBahan = {
  bahan_id: Id;
  nama: string;
  satuan: string | null;
  butuh: number;
  sisa: number;
  kurang: number;
  belum_diketahui: number;
  /** Salah = seluruh kebutuhan belum diketahui (butuh/kurang tidak dicetak sebagai angka). Tidak diberikan = benar. */
  butuh_diketahui?: boolean;
  kemasan_saran: string | null;
  di_timeline: boolean;
};

export const TEKS_TIDAK_DI_TIMELINE = "Tidak ada di timeline";

/** Kalimat pengganti angka bila seluruh kebutuhan satu bahan belum diketahui (temuan walkthrough W-3). */
export const TEKS_BUTUH_BELUM_DIKETAHUI = "belum diketahui";

function jumlah(n: number, satuan: string | null): string {
  return satuan ? `${formatAngka(n, 2)} ${satuan}` : formatAngka(n, 2);
}

/** Kebutuhan satu bahan diketahui (sebagian atau seluruhnya). */
export const butuhDiketahui = (b: Pick<BarisKebutuhanBahan, "butuh_diketahui">) => b.butuh_diketahui !== false;

/** Keping status satu bahan; null = tanpa keping (tidak ada kebutuhan yang diketahui). */
export function statusKebutuhan(b: BarisKebutuhanBahan): { nada: Nada; label: string } | null {
  if (!butuhDiketahui(b)) return null;
  if (b.kurang > 0) return b.sisa === 0 ? { nada: "perhatian", label: "Stok kosong" } : { nada: "perhatian", label: `Kurang ${jumlah(b.kurang, b.satuan)}` };
  if (b.butuh > 0) return { nada: "ok", label: "Cukup" };
  return null;
}

function teksStok(sisa: number, satuan: string | null): string {
  return sisa < 0 ? `stok ${jumlah(sisa, satuan)} (stok minus)` : `stok ${jumlah(sisa, satuan)}`;
}

export function MeterKebutuhanBahan({
  id = null,
  judul,
  keterangan,
  baris,
  ringkasan,
  tautan = null,
  pesanKosong,
  tautanKosong = null,
}: {
  id?: string | null;
  judul: ReactNode;
  keterangan?: ReactNode;
  baris: readonly BarisKebutuhanBahan[];
  ringkasan?: ReactNode;
  /** Tautan kaki kartu, mis. "Susun pos anggaran dari timeline" (layar memberi hanya untuk penonton yang boleh). */
  tautan?: Tautan;
  pesanKosong: string;
  tautanKosong?: Tautan;
}) {
  const diTimeline = baris.filter((b) => b.di_timeline);
  const luar = baris.filter((b) => !b.di_timeline);
  const isi: BarisMeter[] = diTimeline.map((b) => ({
    kunci: b.bahan_id,
    nama: b.nama,
    teks: [
      butuhDiketahui(b) ? `Butuh ${jumlah(b.butuh, b.satuan)}` : `Butuh ${TEKS_BUTUH_BELUM_DIKETAHUI}`,
      teksStok(b.sisa, b.satuan),
      ...(b.kemasan_saran && butuhDiketahui(b) ? [b.kurang > 0 ? `perlu beli ${b.kemasan_saran}` : b.kemasan_saran] : []),
    ].join(", "),
    meter: butuhDiketahui(b) && b.butuh > 0 ? meterRasio(Math.max(0, b.sisa), b.butuh) : null,
    chip: statusKebutuhan(b) ?? (!butuhDiketahui(b) ? { nada: "netral", label: "Butuh belum lengkap" } : null),
    catatan: b.belum_diketahui > 0 ? `${formatAngka(b.belum_diketahui, 0)} kebutuhan belum diketahui` : null,
  }));
  const bawah: ButirTanpaMeter[] = luar.map((b) => ({ kunci: b.bahan_id, nama: b.nama, teks: `${TEKS_TIDAK_DI_TIMELINE}, ${teksStok(b.sisa, b.satuan)}` }));
  const tabel = (
    <TabelGrafik
      caption="Kebutuhan bahan dibanding stok"
      kolom={[
        { judul: "Bahan" },
        { judul: "Butuh", angka: true },
        { judul: "Stok", angka: true },
        { judul: "Kurang", angka: true },
        { judul: "Satuan" },
        { judul: "Belum diketahui", angka: true },
        { judul: "Status" },
      ]}
      baris={baris.map((b) => ({
        kunci: b.bahan_id,
        sel: [
          b.nama,
          butuhDiketahui(b) ? formatAngka(b.butuh, 2) : "—",
          formatAngka(b.sisa, 2),
          butuhDiketahui(b) ? formatAngka(b.kurang, 2) : "—",
          b.satuan ?? "—",
          formatAngka(b.belum_diketahui, 0),
          b.di_timeline ? (statusKebutuhan(b)?.label ?? "—") : TEKS_TIDAK_DI_TIMELINE,
        ],
      }))}
    />
  );
  return (
    <MeterDaftar
      id={id}
      judul={judul}
      keterangan={keterangan}
      baris={isi}
      bawah={bawah}
      ringkasan={ringkasan}
      tabel={tabel}
      tautan={tautan}
      pesanKosong={pesanKosong}
      tautanKosong={tautanKosong}
    />
  );
}
