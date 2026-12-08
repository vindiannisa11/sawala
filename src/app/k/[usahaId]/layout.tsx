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
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { Merek } from "@/ui/dasar";
import { Ikon } from "@/ui/ikon";
import { daftarMenuLaporan } from "./laporan/daftar-menu";
import { daftarMenuPengaturan } from "./pengaturan/daftar-menu";

/**
 * Kerangka kebun. Pemodal: Dashboard, Buku, Laporan, Lahan, Pengaturan. Pengelola: Hari ini, Catatan, Stok, Jadwal,
 * Lainnya (RANCANGAN §7.1). Mulai `lg` (1024 px) kedua peran memakai sidebar 248 px lengket setinggi layar di kiri
 * tanpa topbar (DESIGN-SYSTEM §3.1, §3.2); di bawah `lg` tetap topbar ramping + menu bawah tetap.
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
 * Cetak (Tahap 6 D-23): kepala HP, sidebar, menu bawah, spanduk, dan antrean tidak dicetak; `<main>` tanpa padding dan
 * lebar maks. Kop cetak dipasang oleh halaman yang bisa dicetak (Laporan, Stok, Jadwal), bukan di sini.
 */
export default async function TataLetakKebun({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const pengelola = kx.peran === "pengelola";
  // Halaman Lahan/Timeline/Jadwal/Pustaka milik modul Tanaman (D-1, D-18).
  const tanaman = kx.usaha.modul === "tanaman";
  const unitJamak = ambilModul(kx.usaha.modul)?.istilah.unit_jamak ?? "Lahan";
  const subLaporan = daftarMenuLaporan(penontonDari(kx));
  const subPengaturan = pengelola ? undefined : daftarMenuPengaturan(usahaId, kx.usaha.modul);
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
          sub: subLaporan,
          hanyaSubDi: [`${dasar}/laporan`],
        },
      ]
    : [
        // Daftar lengkap Lengkapi data dibuka dari Dashboard (rancangan Tahap 3 D-1).
        { label: "Dashboard", href: dasar, ikon: "hari-ini", juga: [`${dasar}/lengkapi`] },
        { label: "Buku", href: `${dasar}/buku`, ikon: "catatan", juga: [`${dasar}/catatan`] },
        { label: "Laporan", href: `${dasar}/laporan`, ikon: "laporan", juga: [`${dasar}/stok`], sub: subLaporan },
        ...(tanaman ? [{ label: unitJamak, href: `${dasar}/lahan`, ikon: "kegiatan" as const, juga: [`${dasar}/jadwal`, `${dasar}/pustaka`] }] : []),
        { label: "Pengaturan", href: `${dasar}/pengaturan`, ikon: "pengaturan", sub: subPengaturan },
      ];
  const aksi = {
    kegiatan: aksiKegiatan.bind(null, usahaId),
    belanja: aksiBelanja.bind(null, usahaId),
    penjualan: aksiPenjualan.bind(null, usahaId),
    jatah: aksiJatah.bind(null, usahaId),
  };
  const akunHref = `/akun?dari=${encodeURIComponent(dasar)}`;
  const hariPanjang = tanggalPanjang(tanggalWib());
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <a
        href="#isi-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border-2 focus:border-rangka focus:bg-kartu focus:px-3.5 focus:text-sm focus:font-extrabold focus:text-tinta focus:no-underline print:hidden"
      >
        Lewati ke isi utama
      </a>
      <header className="sticky top-0 z-20 border-b-2 border-rangka bg-white/95 backdrop-blur lg:hidden print:hidden">
        <div className="mx-auto flex min-h-14 w-full max-w-[1280px] items-stretch gap-x-6 px-4 sm:min-h-16 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <Merek href="/?pilih" />
            <span className="h-6 w-0.5 shrink-0 bg-rangka" aria-hidden />
            <span className="truncate text-sm font-bold">{kx.usaha.nama}</span>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <Link
              href={akunHref}
              className="inline-flex min-h-11 items-center rounded-xl px-2 text-[13px] font-bold text-tinta no-underline hover:bg-latar"
            >
              {kx.pengguna.nama}
            </Link>
          </div>
        </div>
      </header>
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[248px] lg:shrink-0 lg:flex-col lg:border-r-2 lg:border-rangka lg:bg-kartu print:hidden">
        <div className="flex flex-col gap-1 border-b border-garis px-4 py-3.5">
          <Merek href="/?pilih" />
          <span className="break-words text-sm font-bold leading-snug text-tinta">{kx.usaha.nama}</span>
        </div>
        <NavKebun menu={menu} gaya="samping" className="min-h-0 flex-1" />
        <div className="flex flex-col gap-0.5 border-t border-garis px-3 py-2.5">
          <span className="px-2 text-xs font-semibold text-redup">{hariPanjang}</span>
          <Link
            href={akunHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-bold text-tinta no-underline hover:bg-latar"
          >
            <Ikon nama="anggota" ukuran={18} className="shrink-0 text-redup" />
            <span className="min-w-0 truncate">{kx.pengguna.nama}</span>
          </Link>
        </div>
      </aside>
      {/* Di bawah `lg` kedua peran memakai menu bawah (4rem + safe area); dari `lg` keduanya memakai sidebar kiri. */}
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <main
          id="isi-utama"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-4 px-4 pt-5 outline-none sm:px-7 sm:pt-6 print:max-w-none print:gap-3 print:p-0 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-10"
        >
          <PerekamAsal usahaId={usahaId} />
          <SpandukLuring />
          <Antrean usahaId={usahaId} penggunaId={kx.pengguna.id} aksi={aksi} />
          {children}
        </main>
      </div>
      <NavKebun menu={menu} gaya="bawah" className="lg:hidden" />
    </div>
  );
}
