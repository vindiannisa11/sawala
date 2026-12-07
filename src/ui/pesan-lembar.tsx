"use client";
/**
 * Pesan hasil sesudah lembar ditutup (§4.4), ditaruh tepat di bawah tombol pemicunya, dengan tombol tutup 44px.
 * Rupa `Pesan`: hijau (`ok`), otomatis `perhatian` bila pesan memuat "Periksa lagi:". `tambahan` (mis. tautan
 * "Lihat neraca ›") ditaruh sesudah kalimat pesan.
 */
import type { ReactNode } from "react";
import { GAYA_PESAN, GAYA_RAGAM_PESAN } from "./dasar";

export function PesanLembar({ pesan, onTutup, tambahan }: { pesan: string | null; onTutup: () => void; tambahan?: ReactNode }) {
  if (!pesan) return null;
  const ragam = pesan.includes("Periksa lagi:") ? "perhatian" : "ok";
  return (
    <div role="status" aria-live="polite" className={`flex items-start gap-3 ${GAYA_PESAN} ${GAYA_RAGAM_PESAN[ragam]}`}>
      <p className="flex-1">
        {pesan}
        {tambahan && <> {tambahan}</>}
      </p>
      <button type="button" onClick={onTutup} aria-label="Tutup pesan" className="-my-2 -mr-2 min-h-11 min-w-11 rounded-xl text-xl font-bold">
        ×
      </button>
    </div>
  );
}
