"use client";
/**
 * Foto lampiran tersimpan (nota belanja, foto kegiatan) lewat rute lampiran yang memeriksa akses. Temuan walkthrough
 * Tahap 6 S-4: foto yang gagal dimuat tidak lagi tampil sebagai kotak kosong; diganti kotak berkalimat "Foto tidak bisa
 * ditampilkan." dengan tautan "Buka berkas" (berkasnya mungkin tetap bisa diunduh, mis. format yang tidak dikenali).
 *
 * Gagal sebelum hidrasi tidak memicu `onError` di React, jadi keadaan gambar juga diperiksa sekali saat dipasang
 * (`complete` dan `naturalWidth` 0). Tautan dirender di sini (bukan oleh pemanggil) agar tautan "Buka berkas" tidak
 * bersarang di dalam tautan lain.
 */
import { useEffect, useRef, useState } from "react";

export const TEKS_FOTO_GAGAL = "Foto tidak bisa ditampilkan.";
export const TEKS_BUKA_BERKAS = "Buka berkas";

/** Kotak keadaan gagal (murni; diuji lewat renderToStaticMarkup). Ukuran mengikuti `className` foto. */
export function KotakFotoGagal({ href, className = "" }: { href: string; className?: string }) {
  return (
    <span data-foto-gagal="" className={`inline-flex min-h-20 min-w-36 flex-col items-center justify-center gap-1 bg-latar px-2.5 py-2 text-center ${className}`}>
      <span className="text-xs leading-snug text-redup">
        {TEKS_FOTO_GAGAL}
      </span>
      <a href={href} target="_blank" rel="noreferrer" className="text-xs font-bold leading-tight text-hijau-teks underline underline-offset-2">
        {TEKS_BUKA_BERKAS}
      </a>
    </span>
  );
}

export function FotoLampiran({
  src,
  alt,
  className = "",
  tautan = true,
}: {
  /** Rute lampiran (`/k/{usaha}/lampiran/{id}`). */
  src: string;
  alt: string;
  /** Kelas ukuran dan bingkai foto; dipakai juga oleh kotak gagal. */
  className?: string;
  /** Bungkus foto dengan tautan pembuka berkas (bawaan). false bila foto berada di dalam kontrol lain. */
  tautan?: boolean;
}) {
  const [gagal, setGagal] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setGagal(true);
  }, [src]);

  if (gagal) return <KotakFotoGagal href={src} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element -- foto lewat rute lampiran yang memeriksa akses
  const foto = <img ref={ref} src={src} alt={alt} className={`object-cover ${className}`} onError={() => setGagal(true)} />;
  return tautan ? (
    <a href={src} target="_blank" rel="noreferrer">
      {foto}
    </a>
  ) : (
    foto
  );
}
