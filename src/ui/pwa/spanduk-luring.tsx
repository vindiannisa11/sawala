"use client";
/**
 * Spanduk "tidak ada sinyal" (Tahap 2 §6.2–6.3), dipasang di src/app/k/[usahaId]/layout.tsx (D1). Memakai useOffline
 * dari next/offline (experimental.useOffline di next.config.ts): lebih andal daripada navigator.onLine karena juga
 * menyala saat permintaan ke server gagal walau Wi-Fi tersambung.
 */
import { useOffline } from "next/offline";

export function SpandukLuring() {
  const luring = useOffline();
  if (!luring) return null;
  return (
    <div role="status" aria-live="polite" className="rounded-kartu border-2 border-rangka bg-oker-muda px-4 py-3 text-base font-semibold text-oker-teks print:hidden">
      Tidak ada sinyal. Catatan disimpan di HP dan dikirim saat sinyal kembali.
    </div>
  );
}
