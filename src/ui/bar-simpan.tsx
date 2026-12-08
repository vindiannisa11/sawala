/**
 * Bar simpan yang menempel di bawah layar (Tahap 2 §5, DESIGN-SYSTEM §5.2). Posisinya mengikuti lebar layar, bukan
 * peran: di bawah `lg` tepat di atas menu bawah, dari `lg` (tanpa menu bawah, §3.2) di dasar layar, mulai dari tepi kanan sidebar 248 px sehingga sejajar kolom isi. Kiri:
 * `keterangan` (jejak kategori atau hasil hitung); kanan: `aksiLain` (`Tombol ragam="kedua"`) lalu tombol kirim
 * `Tombol ragam="utama"` yang labelnya menyebut nilainya tanpa pemisah, misalnya "Simpan Rp 250.000". Tanpa status
 * sendiri: formulir yang mengatur `nonaktif`.
 */
import type { ReactNode } from "react";
import { Tombol } from "./dasar";

export function BarSimpan({
  children,
  keterangan,
  nonaktif,
  form,
  aksiLain,
  spacer = true,
}: {
  /** Label tombol simpan; sebut nilainya bila ada hitungan, tanpa pemisah: "Simpan Rp 250.000". */
  children: ReactNode;
  /** Ringkasan di kiri (di HP di atas tombol): jejak kategori atau hasil hitung, opsional. */
  keterangan?: ReactNode;
  nonaktif?: boolean;
  /** id formulir bila bar berada di luar elemen <form>. */
  form?: string;
  /** Tombol kedua di kiri tombol kirim, `Tombol ragam="kedua"`, misalnya "Simpan dan tambah". */
  aksiLain?: ReactNode;
  /** Sisipkan ruang penahan di atas bar; matikan saat di bawah formulir masih ada kartu lain bermargin bawah (mis. kartu Hapus). */
  spacer?: boolean;
}) {
  return (
    <>
      {spacer && <div className="h-20 print:hidden" aria-hidden="true" />}
      <div
        className={`fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t-2 border-rangka bg-latar/95 backdrop-blur print:hidden lg:bottom-0 lg:left-[248px] lg:right-0 lg:pb-[env(safe-area-inset-bottom)]`}
      >
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-2 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4 sm:px-7">
          {keterangan ? <div className="num min-w-0 text-sm font-semibold text-redup">{keterangan}</div> : <span className="hidden sm:block" />}
          <div className="flex flex-wrap gap-2 sm:ml-auto sm:justify-end">
            {aksiLain}
            <Tombol type="submit" form={form} disabled={nonaktif} className="num flex-1 whitespace-nowrap lg:min-w-[240px] lg:flex-none">
              {children}
            </Tombol>
          </div>
        </div>
      </div>
    </>
  );
}
