/**
 * Ikon status tanpa teks untuk deret minggu DO-10 (kritik ux W-5): di bawah tiap minggu hanya ikon, dengan `title`
 * dan nama aksesibel = label status. Teks lengkap ada di baris ringkasan, tooltip, dan tabel.
 *
 * Gambar ikon sama dengan `ChipStatus` (`src/ui/dasar.tsx`, milik F0, yang tidak mengekspor ikonnya): ✓ ok,
 * ! perhatian, ✕ kritis, i info; netral memakai garis datar agar status "Jatah belum diisi" tetap punya bentuk.
 */
import type { Nada } from "@/inti/tampil/dashboard/jenis";

const GAYA_NADA: Record<Nada, string> = {
  ok: "bg-hijau-muda text-hijau-teks",
  perhatian: "bg-kuning text-tinta",
  kritis: "bg-merah-muda text-merah",
  info: "bg-info-muda text-info-teks",
  netral: "bg-netral-muda text-netral-teks",
};

export function IkonStatus({ nada, label }: { nada: Nada; label: string }) {
  return (
    <span role="img" aria-label={label} title={label} className={`inline-flex size-6 items-center justify-center rounded-full border-2 border-rangka ${GAYA_NADA[nada]}`}>
      <svg aria-hidden="true" focusable="false" viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {nada === "ok" && <path d="M2.5 6.5l2.3 2.3L9.5 3.6" />}
        {nada === "perhatian" && (
          <>
            <path d="M6 2.2v4.6" />
            <path d="M6 9.6v.1" />
          </>
        )}
        {nada === "kritis" && <path d="M3.2 3.2l5.6 5.6M8.8 3.2l-5.6 5.6" />}
        {nada === "info" && (
          <>
            <path d="M6 2.4v.1" />
            <path d="M6 5.2v4.4" />
          </>
        )}
        {nada === "netral" && <path d="M3 6h6" />}
      </svg>
    </span>
  );
}
