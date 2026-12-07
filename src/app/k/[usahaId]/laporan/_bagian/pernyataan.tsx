/**
 * Atom pernyataan Laporan (rancangan Tahap 4 §6.3 "Shared atoms"; prototipe TutupBuku `BARIS`/`TOTAL`; kritik ux W-4,
 * S-6). Dipakai Laba, Bagi hasil, Tutup buku, dan Neraca. Komponen server tanpa status; angka dari DTO saja.
 *
 * - Rupiah dibulatkan dan negatif memakai minus tipografis (`rupiahBertanda`).
 * - Nilai panjang tidak terpotong di 375 px: kolom nilai `shrink-0` dan label `min-w-0 break-words`.
 */
import type { ReactNode } from "react";
import { Kartu } from "@/ui/dasar";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import type { BarisNilai as DtoBarisNilai } from "@/inti/tampil/laporan/jenis";
import { BarisNilai } from "@/ui/rincian";
import { BelumAda } from "@/ui/tabel";

function nilaiTeks(nilai: number | null): ReactNode {
  return nilai == null ? <BelumAda /> : rupiahBertanda(nilai);
}

/**
 * Satu baris: label di kiri, Rupiah di kanan (14 px). `redup` untuk baris 0. `ekor` (mis. porsi neraca) dicetak sesudah
 * label, DI LUAR tautan, didahului satu spasi (walkthrough S-1: tidak ikut bergaris bawah, tidak menempel pada label).
 */
export function BarisPernyataan({
  label,
  nilai,
  href,
  redup,
  keterangan,
  ekor,
}: {
  label: ReactNode;
  nilai: number | null;
  href?: string | null;
  redup?: boolean;
  keterangan?: ReactNode;
  ekor?: ReactNode;
}) {
  return <BarisNilai label={label} nilai={nilaiTeks(nilai)} href={href} redup={redup} keterangan={keterangan} ekor={ekor} />;
}

/** Baris jumlah (15/800) dengan garis atas. `ekor` seperti BarisPernyataan. */
export function TotalPernyataan({ label, nilai, ekor }: { label: ReactNode; nilai: number | null; ekor?: ReactNode }) {
  return <BarisNilai label={label} nilai={nilaiTeks(nilai)} ekor={ekor} tingkat="total" />;
}

/** Kartu pernyataan dari `BarisNilai` DTO; `total` dicetak sebagai TotalPernyataan. */
export function KartuPernyataan({
  judul,
  keterangan,
  aksi,
  baris,
  total,
  catatan,
}: {
  judul: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
  baris: readonly DtoBarisNilai[];
  total?: DtoBarisNilai | null;
  catatan?: ReactNode;
}) {
  return (
    <Kartu judul={judul} keterangan={keterangan} aksi={aksi}>
      <div className="flex flex-col">
        {baris.map((b) => (
          <BarisPernyataan key={b.kode} label={b.label} nilai={b.nilai} href={b.href} redup={b.redup} />
        ))}
        {total && <TotalPernyataan label={total.label} nilai={total.nilai} />}
      </div>
      {catatan && <p className="text-xs text-redup">{catatan}</p>}
    </Kartu>
  );
}
