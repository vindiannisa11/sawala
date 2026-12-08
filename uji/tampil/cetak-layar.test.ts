/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Cetak / Simpan PDF di layar (rancangan Tahap 6 D-23, §8.6; keputusan kritik ux W-5, W-9; slice CT). Primitifnya
 * (blok CSS, `TombolCetak`, `KopCetak`) milik F0 dan CSS-nya diuji di `cetak-css.test.ts`; di sini pemasangannya.
 *
 * - `TombolCetak`: "Cetak / Simpan PDF", `type="button"`, `print:hidden`, min 44 px.
 * - `KopCetak` (lewat layout Laporan dan Stok): `hidden print:block`, nama kebun, label peran, `data-jam-cetak`; untuk
 *   Pengelola memuat "Pengelola" dan tidak memuat nama pengguna (dipindah dari §8.5, ux W-9).
 * - Setiap halaman laporan yang terbuka memasang tombol; cabang `KartuLaporanTertutup` tidak pernah, dan berkas
 *   `tertutup.tsx` tidak mengimpor `cetak`. Tutup buku: tanpa `kelola_musim` tidak ada tombol.
 * - Bentuk cetak per tabel (ux W-5): Laba tabel `print:block` (+ `cetak-lebar` bila > 4 musim), kartu HP `print:hidden`;
 *   Bagi hasil tabel musim `print:block` di halaman `cetak-lebar`, kartu HP `print:hidden` (§3.5 butir 3); Harga jual tabel
 *   `print:block`, kartu `print:hidden`, kolom tautan tidak dicetak; Kelayakan sensitivitas `cetak-lebar`.
 * - Kerangka: kepala, menu bawah, menu laporan, pemilih musim, tombol kembali, ringkasan "Lihat sebagai tabel" tidak
 *   dicetak.
 *
 * Tanpa basis data: DataHitung simulasi → mesin → halaman (`hitungKini`/`konteksKini`/bacaan Laporan tiruan).
 */
import { describe, it, expect, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("server-only", () => ({}));
const keadaan: { kx: any; hasil: any; hariIni: string; jalur: string } = { kx: null, hasil: null, hariIni: "2026-12-02", jalur: "/k/u1/laporan/laba" };
vi.mock("@/app/_server/hitung", () => ({ hitungKini: async () => ({ kx: keadaan.kx, hariIni: keadaan.hariIni, hasil: keadaan.hasil }) }));
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => keadaan.jalur,
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));
// Bacaan Laporan (Pemodal) menyentuh basis data; isinya tidak menentukan ada-tidaknya tombol.
vi.mock("@/inti/tampil/laporan/muat", () => ({ muatLaporan: async () => ({}), muatTutupBuku: async () => ({}) }));
vi.mock("@/app/k/[usahaId]/buku/dana/aksi", () => ({ aksiKirimDana: async () => null, aksiHapusDana: async () => null }));
vi.mock("@/app/k/[usahaId]/laporan/bagi-hasil/aksi", () => ({
  aksiCatatBayarBagiHasil: async () => null,
  aksiUbahBayarBagiHasil: async () => null,
  aksiHapusBayarBagiHasil: async () => null,
}));
vi.mock("@/app/k/[usahaId]/laporan/tutup-buku/aksi", () => ({
  aksiTutupBuku: async () => null,
  aksiGagalPanen: async () => null,
  aksiBatalTutupBuku: async () => null,
}));

import "@/modul";
import { hitungInti } from "@/inti/hitung";
import type { HasilHitungUsaha } from "@/inti/akses";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { potongLaba } from "@/inti/tampil/laporan/laba";
import { NAMA_PERAN } from "@/inti/tampil/teks-umum";
import { saatCetakWib } from "@/inti/waktu";
import { TombolCetak } from "@/ui/cetak";
import { TabelGrafik } from "@/ui/grafik/tabel";
import { KopCetak } from "@/app/k/[usahaId]/laporan/_bagian/kop-cetak";
import { KartuLaporanTertutup } from "@/app/k/[usahaId]/laporan/_bagian/tertutup";
import { TampilanLaba, MUSIM_CETAK_TEGAK } from "@/app/k/[usahaId]/laporan/laba/tampil";
import TataLetakKebun from "@/app/k/[usahaId]/layout";
import LayoutLaporan from "@/app/k/[usahaId]/laporan/layout";
import Laba from "@/app/k/[usahaId]/laporan/laba/page";
import BagiHasil from "@/app/k/[usahaId]/laporan/bagi-hasil/page";
import TutupBuku from "@/app/k/[usahaId]/laporan/tutup-buku/page";
import Neraca from "@/app/k/[usahaId]/laporan/neraca/page";
import KebutuhanDana from "@/app/k/[usahaId]/laporan/kebutuhan-dana/page";
import TenagaKerja from "@/app/k/[usahaId]/laporan/tenaga-kerja/page";
import HargaJual from "@/app/k/[usahaId]/laporan/harga-jual/page";
import Anggaran from "@/app/k/[usahaId]/laporan/anggaran/page";
import Kelayakan from "@/app/k/[usahaId]/laporan/kelayakan/page";
import Stok from "@/app/k/[usahaId]/stok/page";
import { dataHitungSimulasi, HARI_INI_LANGKAH } from "../bantu/simulasi-dua-musim";
import { kebunKelayakan, jalankanKebun } from "../bantu/data-kelayakan";
import { HARI_INI_ACUAN } from "../bantu/data-hitung";

const TEKS_TOMBOL = "Cetak / Simpan PDF";
const NAMA_PENGGUNA = "Budi-Rahasia-QZ";

type S = { T?: boolean; L?: boolean; N?: boolean };
function kx(peran: "pemodal" | "pengelola", s: S = {}, modul = "") {
  return {
    db: null,
    pengguna: { id: "p1", nama: NAMA_PENGGUNA },
    usaha: { id: "u1", nama: "Kebun Cetak", modul, lokasi: null },
    usaha_id: "u1",
    peran,
    pengaturan: { lihat_semua_transaksi: !!s.T, lihat_laba_bagi_hasil: !!s.L, lihat_neraca_anggaran: !!s.N, izin_ubah_timeline: false },
  };
}
const SEMUA: S = { T: true, L: true, N: true };

const SIM = dataHitungSimulasi("E0");
const HASIL_SIM = { data: SIM, inti: hitungInti(SIM, { hariIni: HARI_INI_LANGKAH.E0, setia: false }), modul: null };
const KEBUN_TANAMAN = kebunKelayakan();
const JALAN_TANAMAN = jalankanKebun(KEBUN_TANAMAN);
const HASIL_TANAMAN: HasilHitungUsaha = { data: KEBUN_TANAMAN.inti, inti: JALAN_TANAMAN.inti, modul: JALAN_TANAMAN.h, data_modul: KEBUN_TANAMAN.tanaman };

const params = Promise.resolve({ usahaId: "u1" });
const cari = Promise.resolve({});

async function halaman(P: any, k: any, o: { hasil?: any; hariIni?: string } = {}): Promise<string> {
  keadaan.kx = k;
  keadaan.hasil = o.hasil ?? HASIL_SIM;
  keadaan.hariIni = o.hariIni ?? HARI_INI_LANGKAH.E0;
  return renderToStaticMarkup(await P({ params, searchParams: cari }));
}

/** Atribut class elemen pertama yang memuat `penanda` di class-nya. */
function kelasDengan(html: string, penanda: RegExp): string[] {
  return [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1]).filter((c) => penanda.test(c));
}

const LAPORAN: { nama: string; P: any; hasil?: () => any; hariIni?: string; modul?: string }[] = [
  { nama: "laba", P: Laba },
  { nama: "bagi hasil", P: BagiHasil },
  { nama: "tutup buku", P: TutupBuku },
  { nama: "neraca", P: Neraca },
  { nama: "kebutuhan dana", P: KebutuhanDana },
  { nama: "tenaga kerja", P: TenagaKerja },
  { nama: "harga jual", P: HargaJual },
  // Halaman milik LP; di sini hanya diperiksa bahwa tombolnya di cabang terbuka (9 dari 9 laporan, §8.6).
  { nama: "anggaran", P: Anggaran },
  { nama: "kelayakan", P: Kelayakan, hasil: () => HASIL_TANAMAN, hariIni: HARI_INI_ACUAN, modul: "tanaman" },
];

describe("primitif terpasang", () => {
  it("TombolCetak: teks, type button, print:hidden, min 44 px", () => {
    const html = renderToStaticMarkup(h(TombolCetak));
    expect(html).toContain(TEKS_TOMBOL);
    expect(html).toContain('type="button"');
    expect(html).toMatch(/class="[^"]*\bprint:hidden\b/);
    expect(html).toMatch(/class="[^"]*\bmin-h-11\b/);
  });

  it("KopCetak: hidden print:block, nama kebun, label peran, data-jam-cetak", () => {
    const html = renderToStaticMarkup(h(KopCetak, { namaKebun: "Kebun Cetak", peran: "pengelola", saatAwal: "5 Desember 2026 14.05 WIB" }));
    expect(html).toMatch(/class="hidden [^"]*print:block/);
    expect(html).toContain("Sawala, Kebun Cetak");
    expect(html).toContain(NAMA_PERAN.pengelola);
    expect(html).toContain("data-jam-cetak");
    expect(html).toContain("5 Desember 2026 14.05 WIB");
  });

  it("layout Laporan memasang kop: Pengelola tertulis 'Pengelola', tanpa nama pengguna dan tanpa 'Pemodal'", async () => {
    keadaan.kx = kx("pengelola", { L: true });
    keadaan.jalur = "/k/u1/laporan/laba";
    const html = renderToStaticMarkup(await LayoutLaporan({ children: null, params }));
    expect(html).toContain("Sawala, Kebun Cetak");
    expect(html).toContain(`oleh ${NAMA_PERAN.pengelola}`);
    expect(html).toContain("data-jam-cetak");
    expect(html).not.toContain(NAMA_PENGGUNA);
    expect(html).not.toContain(NAMA_PERAN.pemodal);
    // Jam awal = saat permintaan (WIB), bentuk "5 Desember 2026 14.05 WIB".
    expect(html).toMatch(/\d{1,2} [A-Z][a-z]+ \d{4} \d{2}\.\d{2} WIB/);
    expect(saatCetakWib(new Date("2026-12-05T07:05:00Z"))).toBe("5 Desember 2026 14.05 WIB");
  });

  it("layout Laporan dan sidebar: halaman Laporan satu kolom tanpa menu ganda, sidebar utama print:hidden saat dicetak", async () => {
    keadaan.kx = kx("pemodal");
    keadaan.jalur = "/k/u1/laporan/laba";
    const html = renderToStaticMarkup(await LayoutLaporan({ children: null, params }));
    expect(html).not.toContain('aria-label="Menu laporan"');
    expect(html).not.toContain("240px");
    const kerangka = renderToStaticMarkup(await TataLetakKebun({ children: null, params }));
    const aside = kerangka.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(aside).toContain('href="/k/u1/laporan/laba"');
    expect(aside).toMatch(/^<aside class="[^"]*\bprint:hidden\b/);
  });
});

describe("tombol hanya di cabang terbuka", () => {
  for (const l of LAPORAN) {
    it(`${l.nama}: Pemodal mendapat tombol + petunjuk; Operasional saja mendapat kartu tertutup tanpa tombol`, async () => {
      const o = { hasil: l.hasil?.(), hariIni: l.hariIni };
      const buka = await halaman(l.P, kx("pemodal", {}, l.modul), o);
      expect(buka).toContain(TEKS_TOMBOL);
      expect(buka).toContain("Header dan footer");
      // Tombol kembali tidak dicetak.
      expect(buka).toMatch(/aria-label="Kembali ke Laporan" class="[^"]*print:hidden/);
      // Perbaikan tinjauan Tahap 6 (temuan 14): tombol cetak di baris sendiri (BarisCetak), bukan slot `aksi` sebaris
      // judul (di 375 px judul terpotong di tengah kata).
      expect(buka).not.toMatch(/<\/h1><\/div><button/);

      const tutup = await halaman(l.P, kx("pengelola", {}, l.modul), o);
      expect(tutup).toContain("belum terbuka untuk Anda");
      expect(tutup).not.toContain(TEKS_TOMBOL);
    });
  }

  it("tutup buku: Pengelola dengan semua sakelar (tanpa kelola_musim) tidak mendapat tombol", async () => {
    const html = await halaman(TutupBuku, kx("pengelola", SEMUA));
    expect(html).toContain("belum terbuka untuk Anda");
    expect(html).not.toContain(TEKS_TOMBOL);
  });

  it("Pengelola dengan sakelar yang membuka halaman juga mendapat tombol (sebatas yang boleh dilihat)", async () => {
    expect(await halaman(Laba, kx("pengelola", { L: true }))).toContain(TEKS_TOMBOL);
    expect(await halaman(Neraca, kx("pengelola", { N: true }))).toContain(TEKS_TOMBOL);
  });

  it("KartuLaporanTertutup tidak memuat tombol, dan berkasnya tidak mengimpor cetak", () => {
    const html = renderToStaticMarkup(h(KartuLaporanTertutup, { halaman: "laba", dasar: "/k/u1" }));
    expect(html).not.toContain(TEKS_TOMBOL);
    const sumber = readFileSync(join(import.meta.dirname, "..", "..", "src", "app", "k", "[usahaId]", "laporan", "_bagian", "tertutup.tsx"), "utf8");
    expect(sumber).not.toMatch(/cetak/i);
  });
});

describe("bentuk cetak per tabel (ux W-5)", () => {
  it("Laba: kartu HP print:hidden, tabel laptop print:block tanpa cetak-lebar sampai 4 musim", async () => {
    const html = await halaman(Laba, kx("pemodal"));
    expect(kelasDengan(html, /\blg:hidden\b/).every((c) => /\bprint:hidden\b/.test(c))).toBe(true);
    const tabel = kelasDengan(html, /^hidden lg:block/);
    expect(tabel).toHaveLength(1);
    expect(tabel[0]).toContain("print:block");
    expect(html).not.toContain("cetak-lebar");
    // Pemilih musim tidak dicetak.
    expect(html).toMatch(/<nav aria-label="Pilih musim" class="[^"]*print:hidden/);
  });

  it(`Laba: lebih dari ${MUSIM_CETAK_TEGAK} musim → tabel di halaman cetak-lebar`, () => {
    const p: Penonton = { peran: "pemodal", sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false }, usaha_id: "u1" };
    const dto = potongLaba(p, HASIL_SIM as any, { musim: null });
    expect(dto).not.toBeNull();
    const dasar = dto!;
    const n = MUSIM_CETAK_TEGAK + 1;
    const semua = Array.from({ length: n }, (_, i) => ({ ...dasar.semua[i % dasar.semua.length], siklus_id: `m${i}`, nama: `Musim ${i + 1}` }));
    const pilihan = Array.from({ length: n }, (_, i) => ({ ...dasar.pilihan[i % dasar.pilihan.length], id: `m${i}`, nama: `Musim ${i + 1}`, terpilih: i === 0 }));
    const lebar = renderToStaticMarkup(h(TampilanLaba, { dto: { ...dasar, semua, pilihan, terpilih: "m0" }, dasar: "/k/u1", pemodal: true }));
    const tabel = kelasDengan(lebar, /^hidden lg:block/);
    expect(tabel).toHaveLength(1);
    expect(tabel[0]).toContain("print:block");
    expect(tabel[0]).toContain("cetak-lebar");
  });

  it("Bagi hasil: cetak selalu tabel (§3.5 butir 3), tabel musim print:block di halaman cetak-lebar, kartu HP print:hidden", async () => {
    const html = await halaman(BagiHasil, kx("pemodal"));
    const tabel = kelasDengan(html, /^hidden lg:block/);
    expect(tabel).toHaveLength(1);
    expect(tabel[0]).toContain("print:block");
    expect(tabel[0]).toContain("cetak-lebar");
    expect(tabel[0]).not.toContain("print:hidden");
    const kartu = kelasDengan(html, /\blg:hidden\b/);
    expect(kartu.length).toBeGreaterThan(0);
    expect(kartu.every((c) => /\bprint:hidden\b/.test(c))).toBe(true);
  });

  it("Harga jual: kartu HP print:hidden, tabel print:block, kolom tautan tidak dicetak", async () => {
    const html = await halaman(HargaJual, kx("pemodal"));
    const kartu = kelasDengan(html, /\blg:hidden\b/);
    expect(kartu.length).toBeGreaterThan(0);
    expect(kartu.every((c) => /\bprint:hidden\b/.test(c))).toBe(true);
    const tabel = kelasDengan(html, /^hidden lg:block/);
    expect(tabel).toHaveLength(1);
    expect(tabel[0]).toContain("print:block");
    // Setiap sel kolom tautan (th dan td) print:hidden: tidak ada kolom kosong di kertas.
    const tabelHtml = html.slice(html.indexOf("<table"));
    for (const m of tabelHtml.matchAll(/<(td|th)[^>]*class="([^"]*)"[^>]*>(?:(?!<\/t[dh]>).)*Lihat penjualan/g)) expect(m[2]).toContain("print:hidden");
    expect(tabelHtml).toMatch(/<th scope="col" class="[^"]*print:hidden"><span class="sr-only">Tautan/);
  });

  it("Kelayakan: tabel sensitivitas di halaman cetak-lebar", async () => {
    const html = await halaman(Kelayakan, kx("pemodal", {}, "tanaman"), { hasil: HASIL_TANAMAN, hariIni: HARI_INI_ACUAN });
    expect(html).toMatch(/class="[^"]*cetak-lebar[^"]*"><div[^>]*><div[^>]*><h2[^>]*>Sensitivitas laba/);
  });

  it("Tutup buku: formulir, gagal panen, dan tautan tindakan tidak dicetak; grid satu kolom", async () => {
    const html = await halaman(TutupBuku, kx("pemodal"));
    expect(html).toContain(TEKS_TOMBOL);
    expect(html).toMatch(/class="grid [^"]*print:flex print:flex-col"/);
    const src = (n: string) => readFileSync(join(import.meta.dirname, "..", "..", "src", "app", "k", "[usahaId]", "laporan", "tutup-buku", n), "utf8");
    expect(src("formulir.tsx")).toMatch(/className="flex flex-col gap-3 print:hidden"/);
    expect(src("gagal-panen.tsx")).toMatch(/<form className="[^"]*print:hidden"/);
    expect(src("batal.tsx")).toMatch(/className="flex flex-col items-start gap-2 print:hidden"/);
  });
});

describe("kerangka tidak dicetak", () => {
  it("layout kebun: kepala, sidebar, dan menu bawah print:hidden, main tanpa padding saat dicetak", async () => {
    keadaan.kx = kx("pengelola");
    keadaan.jalur = "/k/u1";
    const html = renderToStaticMarkup(await TataLetakKebun({ children: null, params }));
    expect(html).toMatch(/<header class="[^"]*print:hidden/);
    expect(html).toMatch(/<aside class="[^"]*print:hidden/);
    expect(html).toMatch(/<nav aria-label="Menu utama" class="fixed [^"]*print:hidden/);
    expect(html).toMatch(/<main id="isi-utama"[^>]*class="[^"]*print:max-w-none[^"]*print:p-0/);
  });

  it("TabelGrafik: ringkasan 'Lihat sebagai tabel' bertanda data-cetak-sembunyi, kolom label print:whitespace-normal", () => {
    const html = renderToStaticMarkup(
      h(TabelGrafik, { caption: "Uji", kolom: [{ judul: "Nama" }, { judul: "Nilai", angka: true }], baris: [{ kunci: "a", sel: ["Satu", "1"] }] }),
    );
    // Lipatan sekunder §4.9: teks lalu `IkonBuka` di kanan, rupa redup (bukan tautan hijau).
    expect(html).toMatch(/<summary data-cetak-sembunyi="" class="[^"]*text-redup[^"]*">Lihat sebagai tabel<svg[^]*?<\/summary>/);
    expect(html).toMatch(/<th scope="col" class="[^"]*print:whitespace-normal">Nama/);
    expect(html).toMatch(/<th scope="row" class="[^"]*print:whitespace-normal">Satu/);
  });

  it("akar pulau klien yang bukan isi laporan print:hidden (lembar, bar simpan, spanduk, antrean, pelacak, tautan wadah)", () => {
    const ui = (n: string) => readFileSync(join(import.meta.dirname, "..", "..", "src", "ui", n), "utf8");
    expect(ui("lembar.tsx")).toMatch(/<dialog[\s\S]*?className="[^"]*print:hidden"/);
    expect(ui("bar-simpan.tsx")).toMatch(/className=\{`(?:sticky|fixed) [^`]*print:hidden/);
    expect(ui("pwa/spanduk-luring.tsx")).toMatch(/className="[^"]*print:hidden"/);
    expect([...ui("draf/antrean.tsx").matchAll(/<div role="status"[^>]*className="([^"]*)"/g)].every((m) => m[1].includes("print:hidden"))).toBe(true);
    expect(ui("grafik/pelacak.tsx").match(/pointer-events-none absolute[^"]*print:hidden/g)?.length).toBe(3);
    expect(ui("grafik/wadah.tsx")).toMatch(/<Link href=\{tautan\.href\} className=\{?[`"][^`"]*print:hidden[`"]/);
  });
});

describe("Stok", () => {
  it("kop cetak terpasang bersama tombol cetak (§8 butir 4); keping status dan jalur sisa mempertahankan warna", async () => {
    keadaan.jalur = "/k/u1/stok";
    const html = await halaman(Stok, kx("pengelola"));
    expect(html).toContain("Sawala, Kebun Cetak");
    expect(html).toContain(`oleh ${NAMA_PERAN.pengelola}`);
    expect(html).not.toContain(NAMA_PENGGUNA);
    expect(html).toContain(TEKS_TOMBOL);
    // Data simulasi tanpa bahan stok: keping dan jalur diperiksa di sumber. Keping status (ringkasan, baris) lewat
    // `ChipStatus`, yang selalu memasang data-cetak-warna (§4.4); jalur dan isiannya ditulis di halaman.
    const sumber = readFileSync(join(import.meta.dirname, "..", "..", "src", "app", "k", "[usahaId]", "stok", "page.tsx"), "utf8");
    expect(sumber.match(/<ChipStatus /g)?.length).toBe(2);
    expect(sumber.match(/data-cetak-warna=""/g)?.length).toBe(2);
    expect(readFileSync(join(import.meta.dirname, "..", "..", "src", "ui", "dasar.tsx"), "utf8")).toMatch(/export function ChipStatus[\s\S]*?<span\s+data-cetak-warna=""/);
  });
});
