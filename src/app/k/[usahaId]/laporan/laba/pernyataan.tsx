/**
 * Pernyataan laba satu musim (rancangan Tahap 4 §6.3 Laba dan Tutup buku; prototipe TutupBuku `#h-laba`, `BARIS`/`TOTAL`;
 * kritik ux W-4, S-6). Dipakai halaman Laba per musim dan Tutup buku musim (angka pratinjau atau tersimpan), jadi
 * keduanya selalu tampil sama. Komponen server tanpa status; angka dari DTO `MusimLaba` saja.
 *
 * DTO menyimpan biaya (LB-2, LB-3, LB-4, BH-1, BH-2) sebagai besaran positif (tabel sel → ruas serah F0); layar memberi
 * tandanya. Dua baris jumlah (LB-5, BH-3) dicetak sebagai `TotalPernyataan` di tempatnya, bukan satu total di akhir.
 */
import type { ReactNode } from "react";
import { formatAngka } from "@/inti/angka";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import type { BarisNilai, MusimLaba } from "@/inti/tampil/laporan/jenis";
import { Kartu } from "@/ui/dasar";
import { BarisPernyataan, TotalPernyataan } from "../_bagian/pernyataan";

/** Baris biaya: besaran positif di DTO, tampil sebagai pengurang. */
export const KODE_BIAYA_LABA: ReadonlySet<string> = new Set(["LB-2", "LB-3", "LB-4", "BH-1", "BH-2"]);
/** Baris jumlah antara (TOTAL prototipe). */
export const KODE_TOTAL_LABA: ReadonlySet<string> = new Set(["LB-5", "BH-3"]);

/** Nilai bertanda untuk layar: biaya menjadi negatif (0 tetap 0); null tetap null. */
export function nilaiLayar(b: Pick<BarisNilai, "kode" | "nilai">): number | null {
  if (b.nilai == null) return null;
  return KODE_BIAYA_LABA.has(b.kode) && b.nilai !== 0 ? -b.nilai : b.nilai;
}

export const TEKS_BELUM_ADA_PENJUALAN = "Belum ada penjualan";
export const TEKS_GAGAL_PANEN = "Gagal panen";

/** Keterangan LB-1 bernilai 0 tanpa panen: "Gagal panen" bila musim ditandai (walkthrough S-5), selain itu "Belum ada penjualan". */
export function keteranganPenerimaan(b: Pick<BarisNilai, "kode" | "nilai">, musim: Pick<MusimLaba, "panen_kg" | "gagal_panen">): string | undefined {
  if (b.kode !== "LB-1" || b.nilai !== 0 || musim.panen_kg !== 0) return undefined;
  return musim.gagal_panen ? TEKS_GAGAL_PANEN : TEKS_BELUM_ADA_PENJUALAN;
}

/** Baris-baris pernyataan laba (tanpa kartu), urut DTO: LB-1, −LB-2, −LB-3, −LB-4, LB-5, −BH-1, −BH-2, BH-3. */
export function BarisLaba({ musim }: { musim: MusimLaba }) {
  return (
    <div className="flex flex-col">
      {musim.baris.map((b) =>
        KODE_TOTAL_LABA.has(b.kode) ? (
          <TotalPernyataan key={b.kode} label={b.label} nilai={nilaiLayar(b)} />
        ) : (
          <BarisPernyataan
            key={b.kode}
            label={b.label}
            nilai={nilaiLayar(b)}
            href={b.href}
            redup={b.redup}
            keterangan={keteranganPenerimaan(b, musim)}
          />
        ),
      )}
    </div>
  );
}

/** Kartu pernyataan laba musim (judul bawaan "Laba musim", sama dengan prototipe). `kaki`: tautan lanjut (§4.9). */
export function PernyataanLaba({
  musim,
  judul = "Laba musim",
  keterangan,
  aksi,
  kaki,
}: {
  musim: MusimLaba;
  judul?: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
  kaki?: ReactNode;
}) {
  return (
    <Kartu judul={judul} keterangan={keterangan} aksi={aksi}>
      <BarisLaba musim={musim} />
      {musim.catatan_potong && <p className="text-xs text-redup">{musim.catatan_potong}</p>}
      {kaki}
    </Kartu>
  );
}

/** "1.250 kg" (desimal bila perlu). */
export function teksKg(kg: number): string {
  return `${formatAngka(kg)} kg`;
}

/** "Rp 3.120/kg"; "–" bila panen 0 (biaya pokok null). */
export function teksBiayaPokok(biaya: number | null): string {
  return biaya == null ? "–" : `${rupiahBertanda(biaya)}/kg`;
}

/** Dua ubin LB-6: panen dan biaya pokok per kg. Nilai panjang membungkus, tidak terpotong di 375 px (ux S-6). */
export function UbinPanen({ musim }: { musim: Pick<MusimLaba, "panen_kg" | "biaya_pokok_per_kg"> }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Ubin judul="Panen" nilai={teksKg(musim.panen_kg)} />
      <Ubin judul="Biaya pokok" nilai={teksBiayaPokok(musim.biaya_pokok_per_kg)} />
    </div>
  );
}

function Ubin({ judul, nilai }: { judul: string; nilai: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-kartu border-2 border-rangka bg-kartu p-3.5">
      <span className="text-xs font-bold uppercase tracking-wide text-redup">{judul}</span>
      <span className="num break-words text-xl font-extrabold leading-tight tracking-tight sm:text-[22px]">{nilai}</span>
    </div>
  );
}
