/**
 * Pemilih musim (rancangan Tahap 4 §6.3 Laba, Tutup buku): tautan server ke `?musim=`, bukan pulau klien. Yang terpilih
 * bertanda `aria-current="page"`. Di 375 px baris ini bergulir mendatar sendiri (halaman tidak), tiap tautan min 44 px.
 * `scroll={false}`: halaman yang sama, posisi gulir tetap (dokumen Next `Link` › scroll). Musim terpilih digulir ke
 * dalam baris saat dimuat (`NavGulir`, walkthrough S-2). Tidak dicetak (Tahap 6 D-23): musim terpilih sudah ada di
 * baris "Laporan · {musim}" kepala.
 */
import Link from "next/link";
import type { PilihanMusim } from "@/inti/tampil/laporan/jenis";
import { NavGulir } from "@/ui/gulir-aktif";

const TANDA: Record<PilihanMusim["status"], string> = { ditutup: "Ditutup", terbuka: "Sementara", rencana: "Rencana" };

export function PemilihMusim({ pilihan, label = "Pilih musim" }: { pilihan: readonly PilihanMusim[]; label?: string }) {
  if (!pilihan.length) return null;
  return (
    <NavGulir label={label} kunci={pilihan.find((m) => m.terpilih)?.id ?? null} className="gulir-keping -mx-4 px-4 sm:mx-0 sm:px-0 print:hidden">
      <ul className="flex w-max gap-2">
        {pilihan.map((m) => (
          <li key={m.id}>
            <Link
              href={m.href}
              scroll={false}
              aria-current={m.terpilih ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-bold no-underline ${
                m.terpilih ? "border-rangka bg-tinta text-white" : "border-rangka bg-white text-tinta hover:bg-latar"
              }`}
            >
              <span>{m.nama}</span>
              <span className={`text-xs font-semibold ${m.terpilih ? "text-white/85" : "text-redup"}`}>{TANDA[m.status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </NavGulir>
  );
}
