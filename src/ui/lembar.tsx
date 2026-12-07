"use client";
/**
 * Lembar bawah (bottom sheet) di atas <dialog> asli: fokus terkurung, Escape dan ketuk latar menutup.
 * Dipakai untuk lembar sederhana seperti Tandai selesai, Ambil sisa jatah, Kirim dana, Bayar hutang.
 */
import { useEffect, useRef, type ReactNode } from "react";

export function Lembar({ buka, onTutup, judul, children }: { buka: boolean; onTutup: () => void; judul: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (buka && !d.open) d.showModal();
    if (!buka && d.open) d.close();
  }, [buka]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onTutup();
      }}
      onClick={(e) => {
        // Ketuk di luar isi (latar) menutup lembar.
        if (e.target === ref.current) onTutup();
      }}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-0 backdrop:bg-black/40 sm:m-auto sm:max-w-md print:hidden"
    >
      <div className="flex max-h-[85dvh] flex-col gap-4 overflow-y-auto rounded-t-kartu border-2 border-rangka bg-kartu p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-kartu">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-extrabold leading-tight">{judul}</h2>
          <button type="button" onClick={onTutup} aria-label="Tutup" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl font-bold text-tinta hover:bg-latar">
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
