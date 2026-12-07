"use client";
/**
 * Pilihan berupa tombol besar (§7.2: lahan, jenis kegiatan, kategori, cuaca, dan sebagainya) yang dibangun dari radio
 * asli, sehingga FormData dan papan ketik tetap bekerja. Isi pilihan selalu dari data kebun, tidak pernah tertanam.
 */
import type { ReactNode } from "react";

export type OpsiTombol = { nilai: string; label: ReactNode; keterangan?: ReactNode; nonaktif?: boolean };

export function PilihanTombol({
  name,
  judul,
  opsi,
  awal,
  nilai,
  wajib,
  onPilih,
  bantuan,
  tambahan,
  kosong = "Belum ada pilihan.",
}: {
  name: string;
  judul?: ReactNode;
  opsi: OpsiTombol[];
  /** Pilihan awal (tak terkendali). */
  awal?: string | null;
  /** Pilihan terkendali; bila diisi, `onPilih` wajib dipakai untuk mengubahnya. */
  nilai?: string | null;
  wajib?: boolean;
  onPilih?: (nilai: string) => void;
  bantuan?: ReactNode;
  /** Aksi tambahan di ujung baris pilihan, misalnya tombol "+ Tambah baru". */
  tambahan?: ReactNode;
  /** Teks bila belum ada pilihan sama sekali. */
  kosong?: ReactNode;
}) {
  const terkendali = nilai !== undefined;
  return (
    <fieldset className="flex flex-col">
      {judul && (
        <legend className="mb-1.5 text-base font-bold">
          {judul}
          {wajib && <span className="text-merah"> *</span>}
        </legend>
      )}
      {opsi.length === 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-redup">{kosong}</p>
          {tambahan}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {opsi.map((o, i) => (
            <label key={o.nilai} className={o.nonaktif ? "cursor-not-allowed opacity-60" : "cursor-pointer"}>
              <input
                type="radio"
                name={name}
                value={o.nilai}
                className="peer sr-only"
                required={wajib && i === 0}
                disabled={o.nonaktif}
                {...(terkendali ? { checked: nilai === o.nilai, onChange: () => onPilih?.(o.nilai) } : { defaultChecked: awal === o.nilai, onChange: () => onPilih?.(o.nilai) })}
              />
              <span className="inline-flex min-h-12 flex-col justify-center rounded-xl border-2 border-rangka bg-white px-3.5 py-2 text-base font-bold text-tinta transition-transform hover:bg-latar active:translate-y-[1px] peer-checked:bg-hijau peer-checked:text-white peer-checked:hover:bg-hijau-tua peer-focus-visible:ring-[3px] peer-focus-visible:ring-fokus">
                <span>{o.label}</span>
                {o.keterangan && <span className="text-[13px] font-medium opacity-85">{o.keterangan}</span>}
              </span>
            </label>
          ))}
          {tambahan}
        </div>
      )}
      {bantuan && <span className="mt-1.5 text-[13px] text-redup">{bantuan}</span>}
    </fieldset>
  );
}

/**
 * Kartu radio (§4.3 butir 6): satu opsi berketerangan panjang (2 sampai 4 opsi), radio asli `sr-only` di dalam label
 * `min-h-14 rounded-tombol border-2 border-rangka`. Terpilih: `bg-hijau-muda` dan tanda centang, tanpa bayangan
 * (prinsip 4). `nilai` (mis. jumlah) tampil `num font-extrabold` di kanan.
 */
export function KartuRadio({
  name,
  value,
  checked,
  onPilih,
  judul,
  keterangan,
  nilai,
}: {
  name: string;
  value: string;
  checked: boolean;
  onPilih: (nilai: string) => void;
  judul: ReactNode;
  keterangan?: ReactNode;
  nilai?: ReactNode;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-tombol border-2 border-rangka bg-white px-4 py-3 not-has-[:checked]:hover:bg-latar has-[:checked]:bg-hijau-muda has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-fokus">
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onPilih(value)} className="sr-only" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="break-words text-base font-bold">{judul}</span>
        {keterangan != null && <span className="text-[13px] text-redup">{keterangan}</span>}
      </span>
      {nilai != null && <span className="num shrink-0 font-extrabold">{nilai}</span>}
      <span aria-hidden="true" className={`shrink-0 text-lg font-extrabold text-hijau-teks ${checked ? "" : "invisible"}`}>
        ✓
      </span>
    </label>
  );
}
