/**
 * Uji asap layar Pustaka slice JP (rancangan Tahap 5 §6.2; catatan-layar §4.6): render daftar dan satu halaman dengan
 * konteksKini tiruan dan sumber pustaka buatan (pemuat basis data diganti). Memeriksa tab strip, saringan (pulau
 * klien hanya menerima halaman), templat timeline, tautan ubah hanya Pemodal, keadaan kosong per peran, isi sebagai
 * teks (bukan HTML), dan 404 (halaman tidak ada, kebun bermodul lain).
 */
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: unknown; sumber: unknown } = { kx: null, sumber: null };
const TIDAK_ADA = new Error("NEXT_NOT_FOUND_UJI");
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("@/app/_server/hitung", () => ({
  hitungKini: async () => {
    throw new Error("Pustaka tidak boleh memanggil mesin hitung");
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw TIDAK_ADA;
  },
  usePathname: () => "/k/u1/pustaka",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/modul/tanaman/tampil", async (asli) => {
  const m = await asli<typeof import("@/modul/tanaman/tampil")>();
  return {
    ...m,
    muatPustaka: async () => keadaan.sumber,
    muatHalamanPustaka: async (_kx: unknown, id: string) => (keadaan.sumber as Sumber).halaman.find((h) => h.id === id) ?? null,
  };
});

import "@/modul";
import type { SumberPustaka } from "@/modul/tanaman/tampil";
import { blokPustaka, paragrafPustaka } from "@/app/k/[usahaId]/pustaka/paragraf";
import { cuplikan } from "@/modul/tanaman/tampil/pustaka";
import HalamanPustaka from "@/app/k/[usahaId]/pustaka/page";
import HalamanSatuPustaka from "@/app/k/[usahaId]/pustaka/[id]/page";

type Sumber = SumberPustaka;

function kx(peran: "pemodal" | "pengelola", modul = "tanaman") {
  return {
    db: null,
    pengguna: { id: "p1", nama: "Uji" },
    usaha: { id: "u1", nama: "Kebun Uji", modul, lokasi: null },
    usaha_id: "u1",
    peran,
    pengaturan: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false, izin_ubah_timeline: false },
  };
}

/** Nama dan isi buatan. */
const SUMBER: Sumber = {
  halaman: [
    { id: "h2", judul: "Catatan Beta", isi: "Paragraf satu.\n\nParagraf <b>dua</b>.", sumber: "Buku uji" },
    { id: "h1", judul: "Catatan Alfa", isi: "Isi alfa.", sumber: null },
  ],
  templat: [
    {
      id: "tp1",
      nama: "Templat Uji",
      komoditas: "Komoditas X",
      diarsipkan: false,
      baris: [
        { urutan: 2, hst: 10, fase_nama: "Fase-2", kegiatan: "Kegiatan Dua", bahan_id: "b1", dosis_per_1000: 3, satuan_dosis: "pakai" },
        { urutan: 1, hst: 0, fase_nama: "Fase-1", kegiatan: "Kegiatan Satu", bahan_id: null, dosis_per_1000: null, satuan_dosis: "pakai" },
      ],
    },
    { id: "tp2", nama: "Templat Arsip", komoditas: null, diarsipkan: true, baris: [] },
  ],
  bahan: [{ id: "b1", nama: "Bahan Gamma", satuan_pakai_id: "s1", kemasan_beli_id: null }],
  satuan: [{ id: "s1", nama: "takar" }],
};

async function daftar(): Promise<string> {
  return renderToStaticMarkup(await HalamanPustaka({ params: Promise.resolve({ usahaId: "u1" }) }));
}
async function satu(id: string): Promise<string> {
  return renderToStaticMarkup(await HalamanSatuPustaka({ params: Promise.resolve({ usahaId: "u1", id }) }));
}

describe("halaman Pustaka", () => {
  it("Pengelola: tab, halaman urut judul, saringan, templat aktif saja, tanpa tautan ubah", async () => {
    keadaan.kx = kx("pengelola");
    keadaan.sumber = SUMBER;
    const html = await daftar();
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Pustaka budidaya");
    expect(html.indexOf("Catatan Alfa")).toBeLessThan(html.indexOf("Catatan Beta"));
    expect(html).toContain("/k/u1/pustaka/h1");
    expect(html).toContain('type="search"');
    expect(html).toContain("Templat Uji");
    expect(html).toContain("Komoditas X");
    expect(html).not.toContain("Templat Arsip");
    expect(html).toContain("Kegiatan Satu");
    expect(html).toContain("Bahan Gamma 3 takar");
    expect(html).toContain("0 HST");
    expect(html).not.toContain("Ubah di Pengaturan");
  });

  it("Pemodal: tautan Ubah di Pengaturan", async () => {
    keadaan.kx = kx("pemodal");
    keadaan.sumber = SUMBER;
    const html = await daftar();
    expect(html).toContain("Ubah di Pengaturan");
    expect(html).toContain("/pengaturan/agronomi/pustaka");
  });

  it("kosong: kalimat per peran", async () => {
    keadaan.sumber = { halaman: [], templat: [], bahan: [], satuan: [] };
    keadaan.kx = kx("pengelola");
    expect(await daftar()).toContain("Minta Pemodal");
    keadaan.kx = kx("pemodal");
    expect(await daftar()).toContain("Pengaturan › Agronomi › Pustaka");
  });

  it("kebun bermodul lain → 404", async () => {
    keadaan.kx = kx("pemodal", "lain");
    keadaan.sumber = SUMBER;
    await expect(daftar()).rejects.toBe(TIDAK_ADA);
    await expect(satu("h1")).rejects.toBe(TIDAK_ADA);
  });
});

describe("satu halaman Pustaka", () => {
  it("isi sebagai paragraf teks (tanpa HTML), sumber; tautan ubah hanya Pemodal", async () => {
    keadaan.sumber = SUMBER;
    keadaan.kx = kx("pengelola");
    const html = await satu("h2");
    expect(html).toContain("Catatan Beta");
    expect(html).toContain("<p");
    expect(html).toContain("Paragraf satu.");
    expect(html).toContain("&lt;b&gt;dua&lt;/b&gt;");
    expect(html).not.toContain("<b>dua</b>");
    expect(html).toContain("Sumber: Buku uji");
    expect(html).not.toContain("Ubah di Pengaturan");
    keadaan.kx = kx("pemodal");
    expect(await satu("h2")).toContain("Ubah di Pengaturan");
  });

  it("id tidak ada → 404", async () => {
    keadaan.sumber = SUMBER;
    keadaan.kx = kx("pengelola");
    await expect(satu("tidak-ada")).rejects.toBe(TIDAK_ADA);
  });

  it("paragrafPustaka memisah di baris kosong", () => {
    expect(paragrafPustaka("a\nb\r\n\r\nc\n\n\n")).toEqual(["a\nb", "c"]);
  });

  it("blokPustaka dan cuplikan merapikan butir, rujukan internal, serta elipsis", () => {
    expect(blokPustaka("Cirinya:\n- rambut kering\n- kelobot kering\n\n1. Langkah satu\n2. Langkah dua")).toEqual([
      { jenis: "paragraf", teks: "Cirinya:" },
      { jenis: "daftar", urut: false, butir: ["rambut kering", "kelobot kering"] },
      { jenis: "daftar", urut: true, butir: ["Langkah satu", "Langkah dua"] },
    ]);
    expect(cuplikan("Cirinya:\n- rambut kering\n- kelobot kering")).toBe("Cirinya: rambut kering; kelobot kering");
    const panjang = `${"kata ".repeat(29)}ditekan... kata tambahan selanjutnya`;
    expect(cuplikan(panjang)).toMatch(/ditekan…$/);
    expect(cuplikan(panjang)).not.toMatch(/\.…$/);
  });
});
