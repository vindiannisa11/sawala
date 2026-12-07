/**
 * Rincian label dan nilai (§4.8): `BarisNilai` (label kiri, angka kanan, empat tingkat) dan `Rincian` (`<dl>` dua
 * bentuk: sejajar dan bertumpuk). Komponen server dan klien tanpa status.
 *
 * Catatan nama: `BarisNilai` juga nama tipe DTO di `@/inti/tampil/laporan/jenis`; berkas yang memakai keduanya
 * mengimpor salah satunya dengan alias.
 */
import type { ReactNode } from "react";

export type TingkatBaris = "baris" | "anak" | "subtotal" | "total";

const GAYA_TINGKAT: Record<TingkatBaris, string> = {
  baris: "py-1.5 text-base",
  anak: "py-1 pl-4 text-sm text-redup",
  subtotal: "border-t border-garis py-1.5 text-base font-bold",
  total: "border-t-2 border-rangka py-1.5 text-base font-extrabold",
};

/**
 * Satu baris nilai: label kiri (`min-w-0 break-words`, boleh berisi tautan dan keterangan), nilai kanan `.num shrink-0`.
 * Tingkat `anak` menjorok dan redup, `subtotal` bergaris tipis di atas, `total` bergaris rangka di atas.
 */
export function BarisNilai({ label, nilai, tingkat = "baris", redup, className }: { label: ReactNode; nilai: ReactNode; tingkat?: TingkatBaris; redup?: boolean; className?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${GAYA_TINGKAT[tingkat]}${redup ? " text-redup" : ""}${className ? ` ${className}` : ""}`}>
      <span className="min-w-0 break-words">{label}</span>
      <span className="num shrink-0 text-right">{nilai}</span>
    </div>
  );
}

export type ButirRincian = { label: ReactNode; nilai: ReactNode; kunci?: string };

/**
 * Rincian `<dl>` (§4.8), dua bentuk saja:
 * - `sejajar` (bawaan) untuk nilai pendek: grid `auto 1fr`, `dt` redup, `dd` tebal.
 * - `bertumpuk` untuk nilai panjang atau banyak baris: `dt text-sm text-redup` di atas `dd text-base font-semibold`,
 *   tiap pasangan dipisah `border-t border-garis`.
 */
export function Rincian({ butir, bentuk = "sejajar", className }: { butir: readonly ButirRincian[]; bentuk?: "sejajar" | "bertumpuk"; className?: string }) {
  const tambahan = className ? ` ${className}` : "";
  if (bentuk === "bertumpuk") {
    return (
      <dl className={`flex flex-col${tambahan}`}>
        {butir.map((b, i) => (
          <div key={b.kunci ?? i} className="flex flex-col gap-0.5 border-t border-garis py-2 first:border-t-0 first:pt-0">
            <dt className="text-sm text-redup">{b.label}</dt>
            <dd className="min-w-0 break-words text-base font-semibold">{b.nilai}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-base${tambahan}`}>
      {butir.map((b, i) => (
        <SepasangRincian key={b.kunci ?? i} label={b.label} nilai={b.nilai} />
      ))}
    </dl>
  );
}

function SepasangRincian({ label, nilai }: { label: ReactNode; nilai: ReactNode }) {
  return (
    <>
      <dt className="text-redup">{label}</dt>
      <dd className="min-w-0 break-words font-semibold">{nilai}</dd>
    </>
  );
}
