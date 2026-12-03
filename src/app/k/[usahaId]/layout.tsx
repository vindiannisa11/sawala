import Link from "next/link";
import { konteksKini } from "../../_server/sesi";
import { NavKebun } from "./nav";
import { tanggalPanjang, tanggalWib } from "@/inti/waktu";

/**
 * Kerangka kebun. Pemodal: topbar (Dashboard · Buku · Laporan · Lahan · Pengaturan).
 * Pengelola: menu bawah (Hari ini · Catatan · Stok · Jadwal · Lainnya). RANCANGAN §7.1.
 * Menu yang belum dibangun ditandai "segera" dan tidak bisa diklik.
 */
export default async function TataLetakKebun({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const menu =
    kx.peran === "pemodal"
      ? [
          { label: "Dashboard", href: dasar, siap: true },
          { label: "Buku", href: `${dasar}/buku`, siap: false },
          { label: "Laporan", href: `${dasar}/laporan`, siap: false },
          { label: "Lahan", href: `${dasar}/lahan`, siap: false },
          { label: "Pengaturan", href: `${dasar}/pengaturan`, siap: true },
        ]
      : [
          { label: "Hari ini", href: dasar, siap: true },
          { label: "Catatan", href: `${dasar}/catatan`, siap: false },
          { label: "Stok", href: `${dasar}/stok`, siap: false },
          { label: "Jadwal", href: `${dasar}/jadwal`, siap: false },
          { label: "Lainnya", href: `${dasar}/lainnya`, siap: true },
        ];
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-garis bg-white">
        <div className="mx-auto flex min-h-16 w-full max-w-[1280px] flex-wrap items-stretch gap-x-6 px-4 sm:px-7 lg:flex-nowrap">
          <div className="flex min-h-16 items-center gap-3">
            <Link href="/?pilih" className="text-[19px] font-extrabold tracking-tight text-hijau-tua no-underline">
              Sawala
            </Link>
            <span className="h-6 w-px bg-garis" aria-hidden />
            <span className="text-sm font-bold">{kx.usaha.nama}</span>
          </div>
          {kx.peran === "pemodal" && <NavKebun menu={menu} gaya="atas" />}
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-[13px] font-semibold text-redup xl:inline">{tanggalPanjang(tanggalWib())}</span>
            <span className="text-[13px] font-semibold text-redup">{kx.pengguna.nama}</span>
          </div>
        </div>
      </header>
      <main className={`mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-4 px-4 pt-6 sm:px-7 ${kx.peran === "pengelola" ? "pb-28" : "pb-10"}`}>
        {children}
      </main>
      {kx.peran === "pengelola" && <NavKebun menu={menu} gaya="bawah" />}
    </div>
  );
}
