/**
 * Keadaan kosong grafik (komponen server; catatan-grafik §2 "Status kosong"): kotak tenang setinggi plot agar tata
 * letak tidak melompat, satu kalimat, dan paling banyak satu tautan tindakan. Sumbu tidak digambar.
 *
 * Tautan hanya diberikan pemanggil, dan hanya ke rute yang ada dan terbuka bagi penonton (S-10, W-2). Grafik tidak
 * pernah menyusun sendiri tautan ke Pengaturan › Anggaran: rute itu khusus Pemodal, jadi layar yang memutuskan.
 */
import Link from "next/link";

/**
 * Kalimat anggaran kosong (Tahap 4, catatan-layar §6 no. 13; sama dengan `TEKS_KOSONG.anggaran` Laporan). Tanpa titik
 * di akhir: `grafik-arus.tsx` menyambungnya ke kalimat, `grafik-anggaran.tsx` menambah titik sendiri.
 */
export const TEKS_ANGGARAN_BELUM_DIISI = "Anggaran belum diisi";

/** Teks tautan tindakan kosong anggaran (Pemodal → Pengaturan › Anggaran). */
export const TEKS_SUSUN_ANGGARAN = "Susun anggaran";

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
