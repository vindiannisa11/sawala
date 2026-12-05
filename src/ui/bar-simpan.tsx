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
    <div
      className={`sticky z-[5] -mx-4 border-t border-garis bg-latar/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-kartu sm:border print:hidden ${
        diAtasNav ? "bottom-[calc(4rem+env(safe-area-inset-bottom))]" : "bottom-[env(safe-area-inset-bottom)]"
      }`}
    >
      {keterangan && <div className="mb-2 text-sm font-semibold text-redup">{keterangan}</div>}
      <div className="flex gap-2">
        {aksiLain}
        <button
          type="submit"
          form={form}
          disabled={nonaktif}
          className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl border border-hijau bg-hijau px-4 text-lg font-extrabold text-white hover:bg-hijau-tua disabled:cursor-not-allowed disabled:opacity-60"
        >
          {children}
        </button>
      </div>
    </div>
  );
}
