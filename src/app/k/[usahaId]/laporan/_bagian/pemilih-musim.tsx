/**
 * Pemilih musim (rancangan Tahap 4 §6.3 Laba, Tutup buku): tautan server ke `?musim=`, bukan pulau klien. Yang terpilih
 * bertanda `aria-current="page"`. Di 375 px baris ini bergulir mendatar sendiri (halaman tidak), tiap tautan min 44 px.
 * `scroll={false}`: halaman yang sama, posisi gulir tetap (dokumen Next `Link` › scroll). Musim terpilih digulir ke
 * dalam baris saat dimuat (`NavGulir`, walkthrough S-2). Tidak dicetak (Tahap 6 D-23): musim terpilih sudah ada di
 * baris "Laporan, {musim}" kepala.
 */
import type { PilihanMusim } from "@/inti/tampil/laporan/jenis";
import { BarisKepingSaring, KepingSaring } from "@/ui/saringan";

const TANDA: Record<PilihanMusim["status"], string> = { ditutup: "Ditutup", terbuka: "Sementara", rencana: "Rencana" };

export function PemilihMusim({ pilihan, label = "Pilih musim" }: { pilihan: readonly PilihanMusim[]; label?: string }) {
  if (!pilihan.length) return null;
  return (
    <BarisKepingSaring label={label} kunci={pilihan.find((m) => m.terpilih)?.id ?? null}>
      {pilihan.map((m) => (
        <KepingSaring key={m.id} href={m.href} scroll={false} aktif={m.terpilih} sub={TANDA[m.status]}>
          {m.nama}
        </KepingSaring>
      ))}
    </BarisKepingSaring>
  );
}
