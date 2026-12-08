import Link from "next/link";
import { konteksKini } from "../../_server/sesi";
import { NavKebun, type ButirNav } from "./nav";
import { tanggalPanjang, tanggalWib } from "@/inti/waktu";
import { Antrean } from "@/ui/draf/antrean";
import { PerekamAsal } from "@/ui/jejak-asal";
import { SpandukLuring } from "@/ui/pwa/spanduk-luring";
import { aksiKegiatan } from "./catatan/kegiatan/aksi";
import { aksiBelanja } from "./catatan/belanja/aksi";
import { aksiPenjualan } from "./catatan/penjualan/aksi";
import { aksiJatah } from "./_hari-ini/aksi";
import { ambilModul } from "@/inti/kontrak/modul";
import { Merek } from "@/ui/dasar";

/**
 * Kerangka kebun. Pemodal: Dashboard, Buku, Laporan, Lahan, Pengaturan. Pengelola: Hari ini, Catatan, Stok, Jadwal,
 * Lainnya (RANCANGAN §7.1). Untuk kedua peran menu utama ada di topbar mulai `lg` (1024px) dan di menu bawah di bawah
 * `lg` (keputusan P-2, DESIGN-SYSTEM §3.2): dari `lg` tidak ada bilah tetap di dasar layar selain `BarSimpan`.
 * Pemodal: Dashboard juga menyala di `/lengkapi` (daftar lengkap Lengkapi data, rancangan Tahap 3 D-1); Laporan juga
 * menyala di `/stok` (Laporan › Stok saprodi membuka halaman Stok, rancangan Tahap 4 §6.4, kritik ux S-10).
 * Pengelola: Lainnya juga menyala di `/buku` dan `/laporan` (keduanya dibuka dari Lainnya, rancangan Tahap 4 §6.4).
 *
 * Tahap 5 (rancangan §6.1, §6.3, D-18): Lahan (label = `istilah.unit_jamak` modul) dan Jadwal adalah halaman modul
 * Tanaman, jadi hanya tampil untuk kebun bermodul `tanaman` (rute lain `notFound()`). Pemodal: Lahan juga menyala di
 * `/jadwal` dan `/pustaka` (tab Lahan · Timeline · Jadwal · Pustaka). Pengelola: Jadwal di menu juga menyala di
 * `/lahan` dan `/pustaka` supaya berpindah antar tab Lahan · Timeline · Jadwal · Pustaka tidak melompat ke Lainnya.
 * Menu hanya memuat halaman yang ada (tanpa butir nonaktif); halaman modul lain tidak dimasukkan untuk kebun bermodul lain.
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
        { label: "Hari ini", href: dasar, ikon: "hari-ini" },
        { label: "Catatan", href: `${dasar}/catatan`, ikon: "catatan" },
        { label: "Stok", href: `${dasar}/stok`, ikon: "stok" },
        ...(tanaman ? [{ label: "Jadwal", href: `${dasar}/jadwal`, ikon: "jadwal" as const, juga: [`${dasar}/lahan`, `${dasar}/pustaka`] }] : []),
        // Pengelola membuka Buku (dana, hutang, dan tab yang diizinkan) dan Laporan (yang diizinkan Pemodal) dari Lainnya.
        {
          label: "Lainnya",
          ikon: "lainnya",
          href: `${dasar}/lainnya`,
          juga: [`${dasar}/buku`, `${dasar}/laporan`],
        },
      ]
    : [
        // Daftar lengkap Lengkapi data dibuka dari Dashboard (rancangan Tahap 3 D-1).
        { label: "Dashboard", href: dasar, ikon: "hari-ini", juga: [`${dasar}/lengkapi`] },
        { label: "Buku", href: `${dasar}/buku`, ikon: "catatan", juga: [`${dasar}/catatan`] },
        { label: "Laporan", href: `${dasar}/laporan`, ikon: "laporan", juga: [`${dasar}/stok`] },
        ...(tanaman ? [{ label: unitJamak, href: `${dasar}/lahan`, ikon: "kegiatan" as const, juga: [`${dasar}/jadwal`, `${dasar}/pustaka`] }] : []),
        { label: "Pengaturan", href: `${dasar}/pengaturan`, ikon: "pengaturan" },
      ];
  const aksi = {
    kegiatan: aksiKegiatan.bind(null, usahaId),
    belanja: aksiBelanja.bind(null, usahaId),
    penjualan: aksiPenjualan.bind(null, usahaId),
    jatah: aksiJatah.bind(null, usahaId),
  };
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b-2 border-rangka bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex min-h-14 w-full max-w-[1280px] items-stretch gap-x-6 px-4 sm:min-h-16 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <Merek href="/?pilih" />
            <span className="h-6 w-0.5 shrink-0 bg-rangka" aria-hidden />
            <span className="truncate text-sm font-bold">{kx.usaha.nama}</span>
          </div>
          <NavKebun menu={menu} gaya="atas" className="hidden lg:flex" />
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <span className="hidden text-[13px] font-semibold text-redup xl:inline">{tanggalPanjang(tanggalWib())}</span>
            <Link
              href={`/akun?dari=${encodeURIComponent(dasar)}`}
              className="inline-flex min-h-11 items-center rounded-xl px-2 text-[13px] font-bold text-tinta no-underline hover:bg-latar"
            >
              {kx.pengguna.nama}
            </Link>
          </div>
        </div>
      </header>
      {/* Di bawah `lg` kedua peran memakai menu bawah (4rem + safe area); dari `lg` keduanya memakai topbar. */}
      <main
        className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-4 px-4 pt-5 sm:px-7 sm:pt-6 print:max-w-none print:gap-3 print:p-0 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-10"
      >
        <PerekamAsal usahaId={usahaId} />
        <SpandukLuring />
        <Antrean usahaId={usahaId} penggunaId={kx.pengguna.id} aksi={aksi} />
        {children}
      </main>
      <NavKebun menu={menu} gaya="bawah" className="lg:hidden" />
    </div>
  );
}
