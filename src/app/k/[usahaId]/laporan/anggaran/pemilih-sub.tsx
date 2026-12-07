/**
 * Pemilih musim kartu "Per sub kategori" Laporan › Anggaran (rancangan Tahap 6 D-30). Bentuknya sama dengan
 * `PemilihMusim` (tautan server `?musim=`, `aria-current`, baris bergulir mendatar di 375 px, tiap tautan min 44 px,
 * `scroll={false}`), tetapi pilihannya "Semua musim", setiap musim AG-5, dan "Umum", yang tidak punya status musim
 * (PemilihMusim menulis "Sementara/Ditutup/Rencana"). Disembunyikan saat dicetak (`nav` dan `print:hidden`); pilihan
 * aktif tercetak di judul kartu (kritik ux W-7).
 */
import type { PilihanMusimSub } from "@/inti/tampil/laporan/jenis";
import { BarisKepingSaring, KepingSaring } from "@/ui/saringan";

export function PemilihMusimSub({ pilihan }: { pilihan: readonly PilihanMusimSub[] }) {
  // Hanya "Semua musim": tidak ada yang bisa dipilih.
  if (pilihan.length <= 1) return null;
  return (
    <BarisKepingSaring label="Pilih musim untuk sub kategori" kunci={pilihan.find((m) => m.terpilih)?.id ?? "semua"}>
      {pilihan.map((m) => (
        <KepingSaring key={m.id ?? "semua"} href={m.href} scroll={false} aktif={m.terpilih}>
          {m.nama}
        </KepingSaring>
      ))}
    </BarisKepingSaring>
  );
}
