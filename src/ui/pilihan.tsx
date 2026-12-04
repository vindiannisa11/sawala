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
  /** Teks bila belum ada pilihan sama sekali. */
  kosong?: ReactNode;
}) {
  const terkendali = nilai !== undefined;
  return (
    <fieldset className="flex flex-col gap-1.5">
      {judul && (
        <legend className="mb-1.5 text-sm font-bold">
          {judul}
          {wajib && <span className="text-merah"> *</span>}
        </legend>
      )}
      {opsi.length === 0 ? (
        <p className="text-sm text-redup">{kosong}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {opsi.map((o, i) => (
            <label key={o.nilai} className={o.nonaktif ? "cursor-not-allowed opacity-50" : "cursor-pointer"}>
              <input
                type="radio"
                name={name}
                value={o.nilai}
                className="peer sr-only"
                required={wajib && i === 0}
                disabled={o.nonaktif}
                {...(terkendali ? { checked: nilai === o.nilai, onChange: () => onPilih?.(o.nilai) } : { defaultChecked: awal === o.nilai, onChange: () => onPilih?.(o.nilai) })}
              />
              <span className="inline-flex min-h-12 flex-col justify-center rounded-xl border border-garis bg-white px-4 text-[15px] font-bold text-tinta peer-checked:border-hijau peer-checked:bg-hijau peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#3f6fb5]">
                <span>{o.label}</span>
                {o.keterangan && <span className="text-xs font-semibold opacity-80">{o.keterangan}</span>}
              </span>
            </label>
          ))}
        </div>
      )}
      {bantuan && <span className="text-xs text-redup">{bantuan}</span>}
    </fieldset>
  );
}
