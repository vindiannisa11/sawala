/**
 * Atom pernyataan Laporan (rancangan Tahap 4 §6.3 "Shared atoms"; prototipe TutupBuku `BARIS`/`TOTAL`; kritik ux W-4,
 * S-6). Dipakai Laba, Bagi hasil, Tutup buku, dan Neraca. Komponen server tanpa status; angka dari DTO saja.
 *
 * - Rupiah dibulatkan dan negatif memakai minus tipografis (`rupiahBertanda`).
 * - Nilai panjang tidak terpotong di 375 px: kolom nilai `shrink-0` dan label `min-w-0 break-words`.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Kartu } from "@/ui/dasar";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import type { BarisNilai } from "@/inti/tampil/laporan/jenis";

function nilaiTeks(nilai: number | null): string {
  return nilai == null ? "—" : rupiahBertanda(nilai);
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
  return (
    <div className={`flex items-baseline justify-between gap-3 text-base ${href ? "py-0" : "py-1.5"} ${redup ? "text-redup" : ""}`}>
      <span className="min-w-0 break-words">
        {href ? (
          // Target sentuh ≥ 44 px di HP (baris bertumpuk; ketukan tidak boleh mengenai baris tetangga).
          <Link href={href} className="inline-flex min-h-11 items-center font-bold text-hijau-teks underline underline-offset-2">
            {label}
          </Link>
        ) : (
          label
        )}
        {ekor != null && (
          <>
            {" "}
            {ekor}
          </>
        )}
        {keterangan && <span className="block text-xs text-redup">{keterangan}</span>}
      </span>
      <span className="shrink-0 num">{nilaiTeks(nilai)}</span>
    </div>
  );
}

/** Baris jumlah (15/800) dengan garis atas. `ekor` seperti BarisPernyataan. */
export function TotalPernyataan({ label, nilai, ekor }: { label: ReactNode; nilai: number | null; ekor?: ReactNode }) {
  return (
    <div className="mt-1 flex items-baseline justify-between gap-3 border-t-2 border-rangka pt-2 text-base font-extrabold">
      <span className="min-w-0 break-words">
        {label}
        {ekor != null && (
          <>
            {" "}
            {ekor}
          </>
        )}
      </span>
      <span className="shrink-0 num">{nilaiTeks(nilai)}</span>
    </div>
  );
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
  baris: readonly BarisNilai[];
  total?: BarisNilai | null;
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
