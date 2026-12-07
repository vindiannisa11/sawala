/**
 * Pemilih musim kartu "Per sub kategori" Laporan › Anggaran (rancangan Tahap 6 D-30). Bentuknya sama dengan
 * `PemilihMusim` (tautan server `?musim=`, `aria-current`, baris bergulir mendatar di 375 px, tiap tautan min 44 px,
 * `scroll={false}`), tetapi pilihannya "Semua musim", setiap musim AG-5, dan "Umum", yang tidak punya status musim
 * (PemilihMusim menulis "Sementara/Ditutup/Rencana"). Disembunyikan saat dicetak (`nav` dan `print:hidden`); pilihan
 * aktif tercetak di judul kartu (kritik ux W-7).
 */
import Link from "next/link";
import type { PilihanMusimSub } from "@/inti/tampil/laporan/jenis";
import { NavGulir } from "@/ui/gulir-aktif";

export function PemilihMusimSub({ pilihan }: { pilihan: readonly PilihanMusimSub[] }) {
  // Hanya "Semua musim": tidak ada yang bisa dipilih.
  if (pilihan.length <= 1) return null;
  return (
    <NavGulir
      label="Pilih musim untuk sub kategori"
      kunci={pilihan.find((m) => m.terpilih)?.id ?? "semua"}
      className="gulir-keping -mx-4 px-4 print:hidden sm:mx-0 sm:px-0"
    >
      <ul className="flex w-max gap-2">
        {pilihan.map((m) => (
          <li key={m.id ?? "semua"}>
            <Link
              href={m.href}
              scroll={false}
              aria-current={m.terpilih ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-bold no-underline ${
                m.terpilih ? "border-rangka bg-hijau shadow-tombol text-white" : "border-rangka bg-white text-tinta hover:bg-latar"
              }`}
            >
              {m.nama}
            </Link>
          </li>
        ))}
      </ul>
    </NavGulir>
  );
}
