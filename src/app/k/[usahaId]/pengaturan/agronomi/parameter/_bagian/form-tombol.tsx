"use client";
/**
 * Formulir satu tombol tanpa lembar (Naik/Turun urutan fase). Membawa kolom kiriman dan isian tersembunyi dari DTO;
 * kunci diputar hanya sesudah hasil ok (kiriman gagal tidak menulis apa pun). Galat tampil di bawah tombol.
 */
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import type { AksiLembar } from "../../../../buku/_lembar/form-lembar";
import type { HasilAksi } from "@/ui/form-aksi";

export function FormTombol({
  aksi,
  usahaId,
  penggunaId,
  isian,
  label,
  labelAria,
  nonaktif = false,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  /** Isian tersembunyi [nama, nilai]; nama boleh berulang (daftar id). */
  isian: readonly (readonly [string, string])[];
  label: ReactNode;
  labelAria: string;
  nonaktif?: boolean;
}) {
  const [hasil, kirim, sedang] = useActionState(aksi, null);
  const [kunci, putar] = useKunciKirim();
  const terakhir = useRef<HasilAksi>(null);
  useEffect(() => {
    if (hasil && hasil !== terakhir.current && hasil.ok && !hasil.galat) {
      terakhir.current = hasil;
      putar();
    }
  }, [hasil, putar]);
  return (
    <form
      className="inline-flex flex-col items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (sedang || nonaktif) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => kirim(fd));
      }}
    >
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      {isian.map(([n, v], i) => (
        <input key={`${n}-${i}`} type="hidden" name={n} value={v} />
      ))}
      <button
        type="submit"
        disabled={nonaktif || sedang}
        aria-label={labelAria}
        aria-busy={sedang}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[14px] border-2 border-rangka bg-white text-lg font-bold text-tinta hover:bg-latar disabled:cursor-not-allowed disabled:opacity-40"
      >
        {label}
      </button>
      {hasil?.galat && (
        <span role="alert" className="max-w-48 text-right text-[13px] font-semibold text-merah">
          {hasil.galat}
        </span>
      )}
    </form>
  );
}
