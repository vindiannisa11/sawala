/**
 * Bar simpan yang menempel di bawah layar, di atas menu bawah Pengelola (Tahap 2 §5). Labelnya dinamis dari formulir,
 * misalnya "Simpan · Rp 250.000". Tanpa status sendiri: formulir yang mengatur `nonaktif`.
 */
import type { ReactNode } from "react";

export function BarSimpan({
  children,
  keterangan,
  nonaktif,
  form,
  diAtasNav = true,
  aksiLain,
}: {
  /** Label tombol simpan. */
  children: ReactNode;
  /** Baris kecil di atas tombol (misalnya ringkasan), opsional. */
  keterangan?: ReactNode;
  nonaktif?: boolean;
  /** id formulir bila bar berada di luar elemen <form>. */
  form?: string;
  /** true bila ada menu bawah (Pengelola); false menempel di tepi bawah layar. */
  diAtasNav?: boolean;
  /** Tombol kedua di kiri, misalnya "Simpan dan tambah barang". */
  aksiLain?: ReactNode;
}) {
  return (
    <>
      <div className="h-20 print:hidden" aria-hidden="true" />
      <div
        className={`fixed inset-x-0 z-10 border-t-2 border-rangka bg-latar/95 backdrop-blur print:hidden ${
          diAtasNav
            ? "bottom-[calc(4rem+env(safe-area-inset-bottom))]"
            : "bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 lg:pb-[env(safe-area-inset-bottom)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-3 sm:px-7 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
          {keterangan ? <div className="text-sm font-semibold text-redup">{keterangan}</div> : <span className="hidden lg:block" />}
          <div className="flex gap-2 lg:justify-end">
            {aksiLain}
            <button
              type="submit"
              form={form}
              disabled={nonaktif}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-rangka bg-hijau px-5 text-base font-extrabold text-white shadow-tombol transition-transform hover:bg-hijau-tua active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-60 lg:min-w-[240px] lg:flex-none"
            >
              {children}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
