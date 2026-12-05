import Link from "next/link";
import { konteksKini } from "../../_server/sesi";
import { NavKebun, type ButirNav } from "./nav";
import { tanggalPanjang, tanggalWib } from "@/inti/waktu";
import { Antrean } from "@/ui/draf/antrean";
import { SpandukLuring } from "@/ui/pwa/spanduk-luring";
import { aksiKegiatan } from "./catatan/kegiatan/aksi";
import { aksiBelanja } from "./catatan/belanja/aksi";
import { aksiPenjualan } from "./catatan/penjualan/aksi";
import { aksiJatah } from "./_hari-ini/aksi";
import { ambilModul } from "@/inti/kontrak/modul";

/**
 * Kerangka kebun. Pemodal: topbar (Dashboard · Buku · Laporan · Lahan · Pengaturan).
 * Pengelola: menu bawah (Hari ini · Catatan · Stok · Jadwal · Lainnya). RANCANGAN §7.1.
 * Pemodal: Dashboard juga menyala di `/lengkapi` (daftar lengkap Lengkapi data, rancangan Tahap 3 D-1); Laporan juga
 * menyala di `/stok` (Laporan › Stok saprodi membuka halaman Stok, rancangan Tahap 4 §6.4, kritik ux S-10).
 * Pengelola: Lainnya juga menyala di `/buku` dan `/laporan` (keduanya dibuka dari Lainnya, rancangan Tahap 4 §6.4).
 *
 * Tahap 5 (rancangan §6.1, §6.3, D-18): Lahan (label = `istilah.unit_jamak` modul) dan Jadwal adalah halaman modul
 * Tanaman, jadi hanya tampil untuk kebun bermodul `tanaman` (rute lain `notFound()`). Pemodal: Lahan juga menyala di
 * `/jadwal` dan `/pustaka` (tab Lahan · Timeline · Jadwal · Pustaka). Pengelola: Jadwal di menu bawah; Lahan dan Pustaka
 * dibuka dari Lainnya, jadi Lainnya juga menyala di `/lahan` dan `/pustaka`. Menu hanya memuat halaman yang ada
 * (tanpa butir nonaktif); halaman modul lain tidak dimasukkan untuk kebun bermodul lain.
 *
 * Untuk kedua peran (rancangan Tahap 2 §6.2, D1): spanduk "tidak ada sinyal" dan Antrean draf HP. Antrean menerima
 * Server Action formulir catat yang diikat ke kebun ini; hanya fungsi terikat dan id yang menyeberang ke klien.
 *
 * Cetak (Tahap 6 D-23): kepala, menu bawah, spanduk, dan antrean tidak dicetak; `<main>` tanpa padding dan lebar maks.
 * Kop cetak dipasang oleh halaman yang bisa dicetak (Laporan, Stok, Jadwal), bukan di sini.
 */
export default async function TataLetakKebun({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const pengelola = kx.peran === "pengelola";
  // Halaman Lahan/Timeline/Jadwal/Pustaka milik modul Tanaman (D-1, D-18).
  const tanaman = kx.usaha.modul === "tanaman";
  const unitJamak = ambilModul(kx.usaha.modul)?.istilah.unit_jamak ?? "Lahan";
  const menu: ButirNav[] = pengelola
    ? [
        { label: "Hari ini", href: dasar },
        { label: "Catatan", href: `${dasar}/catatan` },
        { label: "Stok", href: `${dasar}/stok` },
        ...(tanaman ? [{ label: "Jadwal", href: `${dasar}/jadwal` }] : []),
        // Pengelola membuka Buku (dana, hutang, dan tab yang diizinkan), Laporan (yang diizinkan Pemodal), Lahan dan
        // Pustaka (Tahap 5, ux S-3) dari Lainnya.
        {
          label: "Lainnya",
          href: `${dasar}/lainnya`,
          juga: [`${dasar}/buku`, `${dasar}/laporan`, ...(tanaman ? [`${dasar}/lahan`, `${dasar}/pustaka`] : [])],
        },
      ]
    : [
        // Daftar lengkap Lengkapi data dibuka dari Dashboard (rancangan Tahap 3 D-1).
        { label: "Dashboard", href: dasar, juga: [`${dasar}/lengkapi`] },
        { label: "Buku", href: `${dasar}/buku` },
        { label: "Laporan", href: `${dasar}/laporan`, juga: [`${dasar}/stok`] },
        ...(tanaman ? [{ label: unitJamak, href: `${dasar}/lahan`, juga: [`${dasar}/jadwal`, `${dasar}/pustaka`] }] : []),
        { label: "Pengaturan", href: `${dasar}/pengaturan` },
      ];
  const aksi = {
    kegiatan: aksiKegiatan.bind(null, usahaId),
    belanja: aksiBelanja.bind(null, usahaId),
    penjualan: aksiPenjualan.bind(null, usahaId),
    jatah: aksiJatah.bind(null, usahaId),
  };
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-garis bg-white print:hidden">
        <div className="mx-auto flex min-h-16 w-full max-w-[1280px] flex-wrap items-stretch gap-x-6 px-4 sm:px-7 lg:flex-nowrap">
          <div className="flex min-h-16 items-center gap-3">
            <Link href="/?pilih" className="text-[19px] font-extrabold tracking-tight text-hijau-tua no-underline">
              Sawala
            </Link>
            <span className="h-6 w-px bg-garis" aria-hidden />
            <span className="text-sm font-bold">{kx.usaha.nama}</span>
          </div>
          {!pengelola && <NavKebun menu={menu} gaya="atas" />}
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-[13px] font-semibold text-redup xl:inline">{tanggalPanjang(tanggalWib())}</span>
            <span className="text-[13px] font-semibold text-redup">{kx.pengguna.nama}</span>
          </div>
        </div>
      </header>
      {/* Pengelola: ruang untuk menu bawah (4rem + safe area) dan bar simpan lengket di atasnya (BarSimpan diAtasNav). */}
      <main
        className={`mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-4 px-4 pt-6 sm:px-7 print:max-w-none print:gap-3 print:p-0 ${pengelola ? "pb-[calc(7rem+env(safe-area-inset-bottom))]" : "pb-10"}`}
      >
        <SpandukLuring />
        <Antrean usahaId={usahaId} penggunaId={kx.pengguna.id} aksi={aksi} />
        {children}
      </main>
      {pengelola && <NavKebun menu={menu} gaya="bawah" />}
    </div>
  );
}
