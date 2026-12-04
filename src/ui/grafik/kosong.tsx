/**
 * Keadaan kosong grafik (komponen server; catatan-grafik §2 "Status kosong"): kotak tenang setinggi plot agar tata
 * letak tidak melompat, satu kalimat, dan paling banyak satu tautan tindakan. Sumbu tidak digambar. Tautan hanya ke
 * rute yang ada (kritik ux W-4: tidak ada tautan ke Pengaturan › Anggaran).
 */
import Link from "next/link";

/** Teks kritik ux W-4 (sama dengan L-19): tidak bertaut, karena rute Pengaturan › Anggaran belum ada (Tahap 4). */
export const TEKS_ANGGARAN_BELUM_DIISI = "Anggaran belum diisi (Pengaturan › Anggaran segera hadir)";

export function GrafikKosong({ pesan, tautan, tinggi = 150 }: { pesan: string; tautan?: { href: string; teks: string } | null; tinggi?: number }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-[10px] bg-latar px-4 py-6 text-center" style={{ minHeight: tinggi }}>
      <p className="text-sm font-semibold text-redup">{pesan}</p>
      {tautan && (
        <Link href={tautan.href} className="inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks underline underline-offset-2">
          {tautan.teks}
        </Link>
      )}
    </div>
  );
}
