"use client";
/**
 * Pemilih foto nota/kegiatan (Tahap 2 §6.1): dua tombol, "Ambil foto" (kamera belakang) dan "Pilih dari galeri",
 * karena `capture` saja menghilangkan pilihan galeri di Android. Foto langsung dikecilkan di HP (JPEG) dan disimpan
 * di FormDraf terdekat (atau lewat props `foto`/`onFoto` di luar FormDraf). Isian berkas tidak punya `name`, sehingga
 * berkas mentah tidak pernah ikut terkirim.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useFormDraf } from "../draf/form-draf";
import { GalatFoto, kecilkanFoto, PESAN_FOTO_GAGAL, SISI_NOTA } from "./kecilkan";

export function PilihFoto({
  judul = "Foto",
  keterangan,
  foto: fotoProp,
  onFoto,
  maks: maksProp,
  sisi: sisiProp,
}: {
  /** Mis. "Foto nota" atau "Foto kegiatan". */
  judul?: string;
  keterangan?: string;
  foto?: Blob[];
  onFoto?: (foto: Blob[]) => void;
  maks?: number;
  sisi?: number;
}) {
  const fd = useFormDraf();
  const foto = fotoProp ?? fd?.foto ?? [];
  const setFoto = onFoto ?? fd?.setFoto ?? (() => {});
  const maks = maksProp ?? fd?.fotoMaks ?? 3;
  const sisi = sisiProp ?? fd?.sisiFoto ?? SISI_NOTA;
  const [galat, setGalat] = useState<string | null>(null);
  const [memproses, setMemproses] = useState(false);
  const kamera = useRef<HTMLInputElement>(null);
  const galeri = useRef<HTMLInputElement>(null);
  const idJudul = useId();

  async function tambah(daftar: FileList | null, input: HTMLInputElement | null) {
    if (!daftar?.length) return;
    setGalat(null);
    setMemproses(true);
    const baru = [...foto];
    try {
      for (const f of Array.from(daftar)) {
        if (baru.length >= maks) {
          setGalat(`Paling banyak ${maks} foto.`);
          break;
        }
        try {
          baru.push(await kecilkanFoto(f, sisi));
        } catch (e) {
          setGalat(e instanceof GalatFoto ? e.message : PESAN_FOTO_GAGAL);
        }
      }
      setFoto(baru);
    } finally {
      setMemproses(false);
      if (input) input.value = ""; // memilih berkas yang sama lagi tetap memicu change
    }
  }

  const penuh = foto.length >= maks;
  const gayaTombol =
    "inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-rangka bg-white px-4 text-base font-bold text-tinta disabled:opacity-50";

  return (
    <div className="flex flex-col gap-2" role="group" aria-labelledby={idJudul}>
      <div className="flex items-baseline justify-between gap-2">
        <span id={idJudul} className="text-base font-bold">
          {judul}
        </span>
        <span className="text-[13px] font-semibold text-redup">
          {memproses ? "Memproses foto…" : foto.length ? `${foto.length} foto terlampir` : "Belum ada foto"}
        </span>
      </div>
      {keterangan && <p className="text-[13px] text-redup">{keterangan}</p>}
      {foto.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {foto.map((b, i) => (
            <li key={i} className="relative">
              <Pratinjau blob={b} alt={`${judul} ${i + 1}`} />
              <button
                type="button"
                onClick={() => setFoto(foto.filter((_, j) => j !== i))}
                aria-label={`Hapus ${judul.toLowerCase()} ${i + 1}`}
                className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-rangka bg-white text-base font-bold text-merah"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <button type="button" className={gayaTombol} disabled={penuh || memproses} onClick={() => kamera.current?.click()}>
          Ambil foto
        </button>
        <button type="button" className={gayaTombol} disabled={penuh || memproses} onClick={() => galeri.current?.click()}>
          Pilih dari galeri
        </button>
      </div>
      <input
        ref={kamera}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        tabIndex={-1}
        aria-hidden
        onChange={(e) => tambah(e.currentTarget.files, e.currentTarget)}
      />
      <input
        ref={galeri}
        type="file"
        accept="image/*"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden
        onChange={(e) => tambah(e.currentTarget.files, e.currentTarget)}
      />
      {galat && (
        <p role="alert" className="text-sm font-semibold text-merah">
          {galat}
        </p>
      )}
    </div>
  );
}

/** Pratinjau Blob lewat object URL yang dicabut saat dilepas (tanpa state, aman di StrictMode). */
function Pratinjau({ blob, alt }: { blob: Blob; alt: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  // eslint-disable-next-line @next/next/no-img-element -- Blob lokal; next/image tidak bisa memakai object URL.
  return <img ref={ref} alt={alt} className="h-20 w-20 rounded-xl border-2 border-rangka object-cover" />;
}
