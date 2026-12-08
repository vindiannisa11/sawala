/**
 * Rincian label dan nilai (§4.8): `BarisNilai` (label kiri, angka kanan, empat tingkat) dan `Rincian` (`<dl>` dua
 * bentuk: sejajar dan bertumpuk). Komponen server dan klien tanpa status.
 *
 * Catatan nama: `BarisNilai` juga nama tipe DTO di `@/inti/tampil/laporan/jenis`; berkas yang memakai keduanya
 * mengimpor salah satunya dengan alias.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { GAYA_TAUTAN_LABEL } from "./dasar";
import { nilaiAtauBelumAda } from "./tabel";

export type TingkatBaris = "baris" | "anak" | "subtotal" | "total";

const GAYA_TINGKAT: Record<TingkatBaris, string> = {
  baris: "py-1.5 text-base",
  anak: "py-1 pl-4 text-sm text-redup",
  subtotal: "border-t border-garis py-1.5 text-base font-bold",
  total: "mt-1 border-t-2 border-rangka pb-1.5 pt-2 text-base font-extrabold",
};

/**
 * Satu baris nilai: label kiri (`min-w-0 break-words`), nilai kanan `.num shrink-0`. Tingkat `anak` menjorok dan redup,
 * `subtotal` bergaris tipis di atas, `total` bergaris rangka di atas.
 * - `href`: label menjadi tautan `GAYA_TAUTAN_LABEL` (sasaran sentuh 44 px, jadi baris tanpa padding tegak).
 * - `ekor` (mis. porsi neraca): dicetak sesudah label, di luar tautan, didahului satu spasi.
 * - `keterangan`: baris kecil `text-xs text-redup` di bawah label.
 */
export function BarisNilai({
  label,
  nilai,
  tingkat = "baris",
  redup,
  href,
  ekor,
  keterangan,
  className,
}: {
  label: ReactNode;
  nilai: ReactNode;
  tingkat?: TingkatBaris;
  redup?: boolean;
  href?: string | null;
  ekor?: ReactNode;
  keterangan?: ReactNode;
  className?: string;
}) {
  const gaya = href ? GAYA_TINGKAT[tingkat].replace(/\bpy-1(\.5)?\b/, "py-0") : GAYA_TINGKAT[tingkat];
  return (
    <div className={`flex items-baseline justify-between gap-3 ${gaya}${redup ? " text-redup" : ""}${className ? ` ${className}` : ""}`}>
      <span className="min-w-0 break-words">
        {ekor != null ? (
          <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {href ? (
              <Link href={href} className={GAYA_TAUTAN_LABEL}>
                {label}
              </Link>
            ) : (
              label
            )}{" "}
            {ekor}
          </span>
        ) : href ? (
          <Link href={href} className={GAYA_TAUTAN_LABEL}>
            {label}
          </Link>
        ) : (
          label
        )}
        {keterangan && <span className="block text-xs text-redup">{keterangan}</span>}
      </span>
      <span className="num shrink-0 text-right">{nilaiAtauBelumAda(nilai)}</span>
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
            <dd className="min-w-0 break-words text-base font-semibold">{nilaiAtauBelumAda(b.nilai)}</dd>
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
      <dd className="min-w-0 break-words font-semibold">{nilaiAtauBelumAda(nilai)}</dd>
    </>
  );
}

/**
 * Satu butir ringkasan angka (§4.8): label `text-xs` kapital redup di atas nilai `num text-[17px] font-extrabold` yang
 * boleh pindah baris (375 px). Bukan ubin: tanpa tepi, kecuali `sisipan` (kotak sisipan bila butir perlu dipisah
 * latar, prinsip 2). `dalamDl` merender pasangan `dt`/`dd` untuk butir di dalam `<dl>`. Nilai `—` atau `null` dirender
 * `BelumAda` (§9).
 */
export function ButirAngka({
  label,
  nilai,
  keterangan,
  sisipan = false,
  dalamDl = false,
}: {
  label: ReactNode;
  nilai: ReactNode;
  keterangan?: ReactNode;
  sisipan?: boolean;
  dalamDl?: boolean;
}) {
  const Label = dalamDl ? "dt" : "span";
  const Nilai = dalamDl ? "dd" : "span";
  return (
    <div className={`flex min-w-0 flex-col gap-0.5${sisipan ? " justify-between rounded-xl border border-garis bg-latar p-3" : ""}`}>
      <Label className="text-xs font-bold uppercase tracking-wide text-redup">{label}</Label>
      <Nilai className="num break-words text-[17px] font-extrabold leading-tight">{nilaiAtauBelumAda(nilai ?? "—")}</Nilai>
      {keterangan && <span className="text-xs text-redup">{keterangan}</span>}
    </div>
  );
}
