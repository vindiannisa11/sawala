/**
 * Uji asap layar Laporan slice L2 (diadopsi slice D dari scratch L2): render halaman Laporan (indeks, layout, neraca,
 * anggaran, tenaga kerja, kebutuhan dana, harga jual) dengan hitungKini/konteksKini tiruan. Angka kebun dibaca dari
 * workbook saat uji (periksaAcuan); tanpa workbook bagian itu dilewati.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: unknown; hasil: unknown; hariIni: string; jalur: string } = { kx: null, hasil: null, hariIni: "2026-12-02", jalur: "/k/u1/laporan" };
vi.mock("@/app/_server/hitung", () => ({ hitungKini: async () => ({ kx: keadaan.kx, hariIni: keadaan.hariIni, hasil: keadaan.hasil }) }));
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/navigation",() => ({ usePathname: () => keadaan.jalur, useRouter: () => ({ refresh() {}, push() {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/app/k/[usahaId]/buku/dana/aksi", () => ({ aksiKirimDana: async () => null, aksiHapusDana: async () => null }));

import { hitungInti } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { dataHitungSimulasi, HARI_INI_LANGKAH } from "../bantu/simulasi-dua-musim";
import Indeks from "@/app/k/[usahaId]/laporan/page";
import Layout from "@/app/k/[usahaId]/laporan/layout";
import TataLetakKebun from "@/app/k/[usahaId]/layout";
import Neraca from "@/app/k/[usahaId]/laporan/neraca/page";
import Anggaran from "@/app/k/[usahaId]/laporan/anggaran/page";
import TenagaKerja from "@/app/k/[usahaId]/laporan/tenaga-kerja/page";
import Kebutuhan from "@/app/k/[usahaId]/laporan/kebutuhan-dana/page";
import HargaJual from "@/app/k/[usahaId]/laporan/harga-jual/page";

type S = { T?: boolean; L?: boolean; N?: boolean };
function kx(peran: "pemodal" | "pengelola", s: S = {}) {
  return {
    db: null,
    pengguna: { id: "p1", nama: "Uji" },
    usaha: { id: "u1", nama: "Kebun Uji", modul: "", lokasi: null },
    usaha_id: "u1",
    peran,
    pengaturan: { lihat_semua_transaksi: !!s.T, lihat_laba_bagi_hasil: !!s.L, lihat_neraca_anggaran: !!s.N },
  };
}
const params = Promise.resolve({ usahaId: "u1" });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function render(P: any): Promise<string> {
  return renderToStaticMarkup(await P({ params }));
}

const status = periksaAcuan();
let hasilWb: unknown;
let hasilSim: unknown;
let hasilKosong: unknown;

beforeAll(async () => {
  pastikanAcuan(status);
  const baca = await bacaWorkbook((status as { jalur: string }).jalur);
  const data = andaianSawala(baca.data).inti;
  hasilWb = { data, inti: hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: false }), modul: null };
  const sim = dataHitungSimulasi("E0");
  hasilSim = { data: sim, inti: hitungInti(sim, { hariIni: HARI_INI_LANGKAH.E0, setia: false }), modul: null };
  const kosong = { ...sim, transaksi: [], penjualan: [], dana_operasional: [], kegiatan: [], hutang: [], pembayaran_hutang: [], anggaran_pos: [], anggaran_pos_unit: [], aset: [] } as typeof sim;
  hasilKosong = { data: kosong, inti: hitungInti(kosong, { hariIni: HARI_INI_LANGKAH.E0, setia: false }), modul: null };
});

function pasang(k: unknown, hasil: unknown, hariIni = HARI_INI_WORKBOOK) {
  keadaan.kx = k;
  keadaan.hasil = hasil;
  keadaan.hariIni = hariIni;
}

describe("indeks", () => {
  it("Pemodal: tiga kelompok, stok ke /stok, kelayakan tautan biasa (Tahap 5 D-25), baris neraca dibulatkan", async () => {
    pasang(kx("pemodal"), hasilWb);
    const html = await render(Indeks);
    expect(html).toContain("Musim");
    expect(html).toContain("Keuangan");
    expect(html).toContain("Operasional");
    expect(html).toContain('href="/k/u1/stok"');
    expect(html).not.toContain("Tahap 5");
    expect(html).not.toContain('aria-disabled="true"');
    expect(html).toContain("Total aset Rp 48.318.004, seimbang");
    for (const s of ["tutup-buku", "laba", "bagi-hasil", "neraca", "anggaran", "kebutuhan-dana", "tenaga-kerja", "harga-jual", "kelayakan"]) {
      expect(html).toContain(`href="/k/u1/laporan/${s}"`);
    }
  });
  it("Operasional saja: kalimat kosong", async () => {
    pasang(kx("pengelola"), hasilWb);
    const html = await render(Indeks);
    expect(html).toContain("Belum ada laporan yang dibuka Pemodal untuk Anda.");
    expect(html).not.toContain("/laporan/neraca");
  });
  it("N saja: hanya keuangan + stok + kelayakan", async () => {
    pasang(kx("pengelola", { N: true }), hasilWb);
    const html = await render(Indeks);
    expect(html).toContain("/laporan/neraca");
    expect(html).toContain('href="/k/u1/laporan/kelayakan"');
    expect(html).not.toContain("/laporan/laba");
    expect(html).not.toContain("/laporan/tutup-buku");
    expect(html).not.toContain("/laporan/tenaga-kerja");
  });
});

describe("layout dan sub-menu sidebar", () => {
  it("LayoutLaporan satu kolom tanpa menu ganda; sub-menu Laporan tampil di sidebar sesuai izin penonton", async () => {
    pasang(kx("pemodal"), hasilWb);
    keadaan.jalur = "/k/u1/laporan/neraca";
    const html = renderToStaticMarkup(await Layout({ children: h("p", null, "ISI"), params }));
    expect(html).not.toContain('aria-label="Menu laporan"');
    expect(html).not.toContain("240px");
    expect(html).toContain("ISI");

    let kerangka = renderToStaticMarkup(await TataLetakKebun({ children: null, params }));
    let aside = kerangka.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(aside).toContain('href="/k/u1/laporan/neraca"');
    expect(aside).toContain('href="/k/u1/laporan/kelayakan"');
    expect(aside).not.toContain("Tahap 5");
    // Hanya sub-butir aktif (/laporan/neraca) yang memiliki aria-current="page" di sidebar.
    const aktifAside = (aside.match(/<a [^>]*aria-current="page"[^>]*>/g) ?? []);
    expect(aktifAside).toHaveLength(1);
    expect(aktifAside[0]).toContain('href="/k/u1/laporan/neraca"');

    // Di luar Laporan, sub-menu Laporan tidak tampil di sidebar.
    keadaan.jalur = "/k/u1/buku";
    kerangka = renderToStaticMarkup(await TataLetakKebun({ children: null, params }));
    aside = kerangka.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(aside).not.toContain('href="/k/u1/laporan/neraca"');

    // Pengelola tanpa laporan terbuka: tidak ada sub-menu Laporan.
    pasang(kx("pengelola"), hasilWb);
    keadaan.jalur = "/k/u1/laporan/neraca";
    kerangka = renderToStaticMarkup(await TataLetakKebun({ children: null, params }));
    aside = kerangka.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(aside).not.toContain("/laporan/tenaga-kerja");
    expect(aside).not.toContain("/laporan/neraca");

    // Pengelola dengan T saja: hanya melihat sub-menu yang diizinkan (Tenaga kerja & Stok), tanpa Neraca/Kelayakan.
    pasang(kx("pengelola", { T: true }), hasilWb);
    kerangka = renderToStaticMarkup(await TataLetakKebun({ children: null, params }));
    aside = kerangka.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(aside).toContain("/laporan/tenaga-kerja");
    expect(aside).not.toContain("/laporan/neraca");
    expect(aside).not.toContain("Kelayakan");
  });
});

describe("kartu tertutup", () => {
  const kasus: [string, unknown, S, string][] = [
    ["neraca", Neraca, { L: true, T: true }, "Neraca belum terbuka"],
    ["anggaran", Anggaran, { L: true, T: true }, "Anggaran vs realisasi belum terbuka"],
    ["kebutuhan", Kebutuhan, { L: true, T: true }, "Kebutuhan dana belum terbuka"],
    ["tenaga kerja", TenagaKerja, { L: true, N: true }, "Tenaga kerja belum terbuka"],
    ["harga jual", HargaJual, { N: true, T: true }, "Riwayat harga jual belum terbuka"],
  ];
  for (const [nama, P, s, teks] of kasus) {
    it(nama, async () => {
      pasang(kx("pengelola", s), hasilWb);
      const html = await render(P);
      expect(html).toContain(teks);
      expect(html).not.toMatch(/Rp \d/);
    });
  }
});

describe("halaman Pemodal (workbook)", () => {
  it("neraca: aset dan pasiva, total, catatan", async () => {
    pasang(kx("pemodal"), hasilWb);
    const html = await render(Neraca);
    expect(html).toContain("Rp 48.318.004");
    expect(html).toContain("Total kewajiban dan ekuitas");
    expect(html).toContain("Seimbang");
    expect(html).toContain("Hasil panen dianggap langsung diterima Pemodal");
  });
  it("neraca S-1: porsi di luar tautan, didahului spasi, negatif bertanda minus tipografis; catatan tanpa kode (S-4)", async () => {
    for (const hasil of [hasilWb, hasilSim]) {
      pasang(kx("pemodal"), hasil);
      const html = await render(Neraca);
      // Porsi tidak pernah di dalam <a> (tidak ikut bergaris bawah).
      // Porsi ditulis dalam kurung "(persen)" (DS S1: tanpa pemisah titik tengah).
      expect(html).not.toContain("·");
      expect(html).not.toMatch(/<a [^>]*>[^<]*<span[^>]*>\(/);
      // Selalu ada spasi sebelum porsi (label teks atau </a>), tidak menempel "muka(0%)".
      expect(html).not.toMatch(/[^\s>]<span class="num whitespace-nowrap text-xs font-semibold text-redup">\(/);
      expect(html).toMatch(/ <span class="num whitespace-nowrap text-xs font-semibold text-redup">\(/);
      // Tanpa tanda hubung ASCII pada persen.
      expect(html).not.toMatch(/\(-\d/);
      expect(html).not.toMatch(/\(NR-\d/);
    }
  });
  it("neraca N saja: tanpa pasiva", async () => {
    pasang(kx("pengelola", { N: true }), hasilWb);
    const html = await render(Neraca);
    expect(html).toContain("Total aset");
    expect(html).not.toContain("Total kewajiban dan ekuitas");
    expect(html).toContain("Sisi kewajiban dan ekuitas terbuka bila");
  });
  it("anggaran", async () => {
    pasang(kx("pemodal"), hasilWb);
    const html = await render(Anggaran);
    expect(html).toContain("Lima sub kategori paling melebihi rencana");
    expect(html).toContain("Rp 54.746.500");
    expect(html).toContain("Ubah anggaran");
    expect(html).toContain('href="/k/u1/pengaturan/anggaran"');
    expect(html).toContain("Per musim");
    expect(html).toContain("<details");
  });
  it("anggaran N saja: tanpa Ubah anggaran", async () => {
    pasang(kx("pengelola", { N: true }), hasilWb);
    const html = await render(Anggaran);
    expect(html).not.toContain("Ubah anggaran");
    expect(html).not.toContain("/pengaturan/anggaran");
    expect(html).not.toContain("/buku/transaksi");
  });
  it("tenaga kerja", async () => {
    pasang(kx("pemodal"), hasilWb);
    const html = await render(TenagaKerja);
    expect(html).toContain("90,5");
    expect(html).toContain("Orang-HOK per jenis kegiatan");
    expect(html).toContain("Upah per Orang-HOK");
  });
  it("kebutuhan dana: kirim untuk Pemodal", async () => {
    pasang(kx("pemodal"), hasilWb);
    const html = await render(Kebutuhan);
    expect(html).toContain("Dana yang perlu disiapkan, 30 hari");
    expect(html).toContain("Kirim dana");
    pasang(kx("pengelola", { N: true }), hasilWb);
    const html2 = await render(Kebutuhan);
    expect(html2).not.toContain("Kirim dana operasional");
  });
  it("harga jual kosong di workbook", async () => {
    pasang(kx("pemodal"), hasilWb);
    const html = await render(HargaJual);
    expect(html).toContain("Belum ada penjualan.");
  });
});

describe("simulasi dan kosong", () => {
  it("harga jual simulasi: kartu HP dan tabel laptop", async () => {
    pasang(kx("pemodal"), hasilSim, HARI_INI_LANGKAH.E0);
    const html = await render(HargaJual);
    expect(html).toContain("Lihat penjualan ›");
    expect(html).toContain("/kg");
    console.log(html.length);
  });
  it("kebun kosong", async () => {
    pasang(kx("pemodal"), hasilKosong, HARI_INI_LANGKAH.E0);
    expect(await render(Neraca)).toContain("Belum ada transaksi.");
    expect(await render(Anggaran)).toContain("Anggaran belum diisi.");
    expect(await render(TenagaKerja)).toContain("Belum ada kegiatan tercatat.");
    expect(await render(HargaJual)).toContain("Belum ada penjualan.");
    const k = await render(Kebutuhan);
    expect(k).toContain("Belum ada rencana atau hutang");
  });
});
