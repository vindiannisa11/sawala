/**
 * Peluru titik impas per lahan (komponen server; rancangan Tahap 5 §7.3, catatan-layar §5.3 dan §6 baris 2).
 *
 * - Batang `seri-1` = estimasi hasil (PL-25); penanda tegak 3 px tinta bercincin permukaan 2 px = titik impas (volume
 *   PL-26). Satu skala bersama untuk semua lahan: 0 → maks(estimasi, impas) × 1,1 (`skalaPeluru`), satu garis dasar.
 * - Batang setebal 10 px (≤ 24 px), ujung data membulat 4 px, alas persegi. Semua tanda membawa `data-tanda`.
 * - Teks baris "Estimasi {x}, impas {y} ({rasio}×)" (§9); rasio aman < 1 → keping PERHATIAN "Di bawah impas".
 * - Dua tanda → legenda (kotak = estimasi, garis tegak = titik impas). Semua nilai tercetak: tanpa tooltip, tanpa
 *   island; kembaran tabel.
 * - Keterangan SELALU menyebut harga jual acuan (PL-26 dihitung pada harga acuan, bukan harga proyeksi; penyimpangan
 *   sengaja dari prototipe). Kalimatnya disusun di sini dari `hargaAcuan`, jadi tidak ada pemanggil yang bisa lupa.
 *
 * Tidak mengimpor `@/inti/akses` atau `@/modul`; jenis baris mencerminkan `DtoLahan.impas[number]`. Satuan hasil dan
 * label unit datang dari pemanggil.
 */
import type { ReactNode } from "react";
import type { Id } from "@/inti/hitung/jenis";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { ChipStatus } from "@/ui/dasar";
import { GrafikKosong } from "./kosong";
import { Legenda } from "./legenda";
import { persenDari, skalaPeluru } from "./skala";
import { TabelGrafik } from "./tabel";
import { GrafikKartu } from "./wadah";

/** Cermin `DtoLahan.impas[number]`. */
export type BarisPeluru = { unit_id: Id; kode: string; estimasi_kg: number | null; impas_kg: number | null; rasio: number | null };

export const TEKS_DI_BAWAH_IMPAS = "Di bawah impas";

const hargaSah = (h: number | null): h is number => h != null && Number.isFinite(h) && h > 0;

/** Kalimat dasar harga titik impas (catatan-layar §6 baris 2). */
export function teksHargaAcuan(hargaAcuan: number | null, satuan: string): string {
  return hargaSah(hargaAcuan)
    ? `Titik impas dihitung pada harga jual acuan ${formatRupiah(hargaAcuan)}/${satuan}.`
    : "Harga jual acuan belum diisi, jadi titik impas belum bisa dihitung.";
}

/** Ada baris (lahan ikut) dan harga acuan, tetapi tidak satu pun estimasi atau titik impas terhitung (W-1). */
export function teksImpasBelumTerhitung(labelUnit: string): string {
  return `Estimasi hasil dan titik impas belum bisa dihitung untuk ${labelUnit.toLowerCase()} yang ikut.`;
}

function angka(n: number | null, satuan: string): string {
  return n != null && Number.isFinite(n) ? `${formatAngka(n, 0)} ${satuan}` : "—";
}

function teksRasio(r: number | null): string {
  return r != null && Number.isFinite(r) ? `${formatAngka(r, 2)}×` : "—";
}

export function PeluruImpas({
  id = null,
  judul,
  keterangan,
  baris,
  hargaAcuan,
  satuan,
  labelUnit = "Lahan",
  pesanKosong,
}: {
  id?: string | null;
  judul: ReactNode;
  /** Kalimat tambahan sesudah kalimat harga acuan (mis. musim). */
  keterangan?: ReactNode;
  baris: readonly BarisPeluru[];
  /** Harga jual acuan (Rp per satuan hasil) yang dipakai PL-26; null = belum diisi. */
  hargaAcuan: number | null;
  /** Satuan hasil PL-25/PL-26 dari pemanggil, mis. satuan berat hasil. */
  satuan: string;
  labelUnit?: string;
  pesanKosong: string;
}) {
  const kalimatHarga = teksHargaAcuan(hargaAcuan, satuan);
  const ket = (
    <>
      {kalimatHarga}
      {keterangan ? <> {keterangan}</> : null}
    </>
  );
  const skala = skalaPeluru(baris.map((b) => ({ estimasi: b.estimasi_kg, impas: b.impas_kg })));

  // `pesanKosong` hanya untuk tanpa baris (tidak ada lahan yang ikut). Ada baris tetapi tidak satu pun nilai terhitung
  // (temuan walkthrough W-1): tanpa harga acuan, kalimat harga di keterangan sudah cukup; dengan harga acuan, satu
  // kalimat bahwa estimasi dan titik impas belum bisa dihitung.
  if (!baris.length) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={ket}>
        <GrafikKosong pesan={pesanKosong} tinggi={96} />
      </GrafikKartu>
    );
  }
  if (skala.kosong) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={ket}>
        {hargaSah(hargaAcuan) ? <GrafikKosong pesan={teksImpasBelumTerhitung(labelUnit)} tinggi={96} /> : null}
      </GrafikKartu>
    );
  }

  const tabel = (
    <TabelGrafik
      caption={`Estimasi hasil dan titik impas per ${labelUnit.toLowerCase()} (${satuan})`}
      kolom={[{ judul: labelUnit }, { judul: `Estimasi (${satuan})`, angka: true }, { judul: `Titik impas (${satuan})`, angka: true }, { judul: "Rasio aman", angka: true }]}
      baris={baris.map((b) => ({
        kunci: b.unit_id,
        sel: [b.kode, b.estimasi_kg != null ? formatAngka(b.estimasi_kg, 2) : "—", b.impas_kg != null ? formatAngka(b.impas_kg, 2) : "—", teksRasio(b.rasio)],
      }))}
    />
  );

  return (
    <GrafikKartu
      id={id}
      judul={judul}
      keterangan={ket}
      legenda={
        <Legenda
          butir={[
            { bentuk: "kotak", warna: "seri-1", teks: "Estimasi hasil" },
            { bentuk: "tegak", warna: "tinta", teks: "Titik impas" },
          ]}
        />
      }
      tabel={tabel}
    >
      <ul className="flex flex-col">
        {baris.map((b) => {
          const est = b.estimasi_kg != null && Number.isFinite(b.estimasi_kg) && b.estimasi_kg > 0 ? persenDari(b.estimasi_kg, skala.maks) : 0;
          const imp = b.impas_kg != null && Number.isFinite(b.impas_kg) && b.impas_kg > 0 ? persenDari(b.impas_kg, skala.maks) : null;
          const bawah = b.rasio != null && Number.isFinite(b.rasio) && b.rasio < 1;
          return (
            <li
              key={b.unit_id}
              data-baris-peluru=""
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-dalam px-2 py-2 hover:bg-latar focus-within:bg-latar"
            >
              <span className="min-w-0 text-sm font-bold">{b.kode}</span>
              <span className="justify-self-end">{bawah ? <ChipStatus nada="perhatian" label={TEKS_DI_BAWAH_IMPAS} /> : null}</span>
              <div aria-hidden="true" className="relative col-span-2 h-5 border-l border-grafik-sumbu">
                {est > 0 && (
                  <div
                    data-tanda=""
                    data-estimasi=""
                    className="absolute left-0 top-1/2 h-2.5 -translate-y-1/2 rounded-r-[4px] bg-seri-1"
                    style={{ width: `max(2px, ${est}%)` }}
                  />
                )}
                {imp != null && (
                  <div data-tanda="" data-impas="" className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-tinta ring-2 ring-kartu" style={{ left: `${imp}%` }} />
                )}
              </div>
              <span className="num col-span-2 text-sm text-redup">
                Estimasi {angka(b.estimasi_kg, satuan)}, impas {angka(b.impas_kg, satuan)} (<span className="font-bold text-tinta">{teksRasio(b.rasio)}</span>)
              </span>
            </li>
          );
        })}
      </ul>
    </GrafikKartu>
  );
}
