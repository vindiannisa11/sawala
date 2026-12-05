"use client";
/**
 * Batas galat aplikasi (rancangan Tahap 6 D-22 N4, H-11). Tidak pernah menampilkan `error.message`: hanya `digest` sebagai
 * kode laporan untuk dicocokkan dengan log server.
 */
import Link from "next/link";
import { Kartu, Tombol } from "@/ui/dasar";
import { kodeGalat } from "./kode-galat";

export default function Galat({ error, retry }: { error: unknown; retry?: () => void }) {
  const kode = kodeGalat(error);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-8">
      <Kartu judul="Terjadi kesalahan">
        <p className="text-[15px]">Halaman ini tidak bisa ditampilkan. Coba lagi sebentar. Catatan yang belum terkirim tetap tersimpan di HP.</p>
        {kode && <p className="text-sm text-redup">Kode laporan: {kode}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {retry && (
            <Tombol type="button" onClick={() => retry()}>
              Coba lagi
            </Tombol>
          )}
          <Link href="/" className="inline-flex min-h-11 items-center px-1 text-[15px] font-bold text-hijau underline">
            Ke beranda
          </Link>
        </div>
      </Kartu>
    </div>
  );
}
