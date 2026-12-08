/**
 * Slice G Tahap 5: grafik agronomi (rancangan §7.1-7.3, §8.7 baris G; keputusan kritik ux S-6).
 * - Ramp ordinal fase: pemetaan `langkahRamp` untuk n = 1..9, token CSS = HEX_FASE, kecerahan turun di setiap himpunan.
 * - Pita fase (sumbu HST) dan lini masa (sumbu tanggal): label hanya bila muat, selain itu nomor + satu legenda bersama
 *   (label yang tidak muat tidak dirender), keadaan kosong, penanda, tabel kembar, tanpa NaN.
 * - Daftar meter (Biaya per lahan, Kebutuhan bahan) dan peluru titik impas.
 * - Jenis prop komponen tetap dapat menerima bagian DTO modul (pemeriksaan jenis lewat `tsc`).
 *
 * Semua angka dan nama di sini sintetis (nama fase/bahan/satuan mengikuti skenario kebun kosong, catatan-kosong §3).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  angkaSumbu,
  geometriPita,
  hariSejak,
  labelPitaMuat,
  LANGKAH_FASE,
  langkahRamp,
  lebarTeksKira,
  meterBersama,
  meterRasio,
  perataanLabel,
  pitaFase,
  posisiPada,
  skalaPeluru,
  teksMuat,
  tickTakBerdesakan,
} from "@/ui/grafik/skala";
import { HEX_FASE, LATAR_FASE, latarFase } from "@/ui/grafik/warna";
import {
  LiniMasa,
  PitaFase,
  TEKS_FASE_KOSONG,
  TEKS_LAJUR_TANPA_TANGGAL,
  TEKS_LINI_MASA_KOSONG,
  type DataLiniMasa,
  type DataPitaFase,
  type RuasPita,
} from "@/ui/grafik/pita-fase";
import {
  MeterBiayaLahan,
  MeterKebutuhanBahan,
  statusKebutuhan,
  type BarisBiayaLahan,
  type BarisKebutuhanBahan,
} from "@/ui/grafik/meter-daftar";
import { PeluruImpas, teksHargaAcuan, type BarisPeluru } from "@/ui/grafik/peluru";
import type { DtoLahan, KebutuhanBahanDto, LiniMasaDto, PitaFaseDto } from "@/modul/tanaman/tampil/jenis";

// ---------------------------------------------------------------------------
// Keterpaduan jenis: bagian DTO modul dapat langsung menjadi prop (gagal di `tsc` bila slice P mengubah DTO).
// ---------------------------------------------------------------------------
export const _pitaDariDto = (d: PitaFaseDto): DataPitaFase => d;
export const _liniDariDto = (d: LiniMasaDto): DataLiniMasa => d;
export const _meterDariDto = (d: NonNullable<DtoLahan["meter"]>): readonly BarisBiayaLahan[] => d;
export const _impasDariDto = (d: NonNullable<DtoLahan["impas"]>): readonly BarisPeluru[] => d;
export const _bahanDariDto = (d: KebutuhanBahanDto[]): readonly BarisKebutuhanBahan[] => d;

const akar = path.resolve(import.meta.dirname, "../..");

function luminansi(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

describe("ramp ordinal fase (§7.1)", () => {
  it("langkahRamp n = 1..9", () => {
    const peta = (n: number) => Array.from({ length: n }, (_, i) => langkahRamp(n, i));
    expect(peta(1)).toEqual([4]);
    expect(peta(2)).toEqual([1, 7]);
    expect(peta(3)).toEqual([1, 4, 7]);
    expect(peta(4)).toEqual([1, 3, 5, 7]);
    expect(peta(5)).toEqual([1, 3, 4, 6, 7]);
    expect(peta(6)).toEqual([1, 2, 3, 5, 6, 7]);
    expect(peta(7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(peta(8)).toEqual([1, 2, 3, 4, 5, 6, 7, 7]);
    expect(peta(9)).toEqual([1, 2, 3, 4, 5, 6, 7, 7, 7]);
  });

  it("n ≤ 7: naik tegas, mulai 1 dan berakhir 7; masukan aneh tanpa NaN", () => {
    for (let n = 2; n <= LANGKAH_FASE; n++) {
      const l = Array.from({ length: n }, (_, i) => langkahRamp(n, i));
      expect(l[0]).toBe(1);
      expect(l[n - 1]).toBe(7);
      for (let i = 1; i < n; i++) expect(l[i]).toBeGreaterThan(l[i - 1]);
    }
    for (const [n, i] of [
      [0, 0],
      [Number.NaN, 2],
      [3, Number.NaN],
      [3, -2],
      [3, 99],
      [Infinity, 1],
    ]) {
      const v = langkahRamp(n, i);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(7);
    }
  });

  it("token CSS --color-fase-1..7 = HEX_FASE; kelas utuh untuk pemindai Tailwind", () => {
    const css = readFileSync(path.join(akar, "src/app/globals.css"), "utf8");
    HEX_FASE.forEach((hex, i) => expect(css).toContain(`--color-fase-${i + 1}: ${hex};`));
    expect(LATAR_FASE).toEqual(["bg-fase-1", "bg-fase-2", "bg-fase-3", "bg-fase-4", "bg-fase-5", "bg-fase-6", "bg-fase-7"]);
    expect(latarFase(0)).toBe("bg-fase-1");
    expect(latarFase(9)).toBe("bg-fase-7");
    expect(latarFase(Number.NaN)).toBe("bg-fase-1");
    // Langkah prototipe yang gagal validator (1,43:1) tidak dipakai.
    expect(css).not.toMatch(/--color-[\w-]+:\s*#c6dfc0/i);
  });

  it("setiap himpunan langkahRamp n = 2..7 makin gelap (pemeriksaan ringan; validator dataviz di serah-g.md)", () => {
    for (let n = 2; n <= LANGKAH_FASE; n++) {
      const lum = Array.from({ length: n }, (_, i) => luminansi(HEX_FASE[langkahRamp(n, i) - 1]));
      for (let i = 1; i < n; i++) expect(lum[i]).toBeLessThan(lum[i - 1]);
    }
  });
});

describe("geometri pita dan keputusan label (§7.1, ux S-6)", () => {
  it("posisiPada: di dalam sumbu → persen; di luar, NaN, sumbu tidak sah → null", () => {
    expect(posisiPada(1, -14, 78)).toBeCloseTo((15 / 92) * 100, 9);
    expect(posisiPada(-14, -14, 78)).toBe(0);
    expect(posisiPada(78, -14, 78)).toBe(100);
    expect(posisiPada(79, -14, 78)).toBeNull();
    expect(posisiPada(null, 0, 10)).toBeNull();
    expect(posisiPada(Number.NaN, 0, 10)).toBeNull();
    expect(posisiPada(5, 10, 10)).toBeNull();
  });

  it("geometriPita: dipotong ke sumbu; di luar/terbalik tanpa panjang/NaN → null; sumbu tidak sah → sah:false", () => {
    const g = geometriPita(0, 100, [
      { mulai: -10, akhir: 20 },
      { mulai: 20, akhir: 50 },
      { mulai: 90, akhir: 130 },
      { mulai: 120, akhir: 140 },
      { mulai: 30, akhir: 30 },
      { mulai: Number.NaN, akhir: 5 },
      { mulai: 60, akhir: 40 },
    ]);
    expect(g.sah).toBe(true);
    expect(g.ruas).toEqual([{ kiri: 0, lebar: 20 }, { kiri: 20, lebar: 30 }, { kiri: 90, lebar: 10 }, null, null, null, { kiri: 40, lebar: 20 }]);
    expect(geometriPita(5, 5, [{ mulai: 0, akhir: 1 }])).toEqual({ sah: false, ruas: [null] });
    expect(geometriPita(Number.NaN, 5, [])).toEqual({ sah: false, ruas: [] });
    // Nama di rancangan §7.1.
    expect(pitaFase).toBe(geometriPita);
  });

  it("hariSejak: selisih hari; tanggal tidak sah → NaN", () => {
    expect(hariSejak("2027-03-01", "2027-03-05")).toBe(4);
    expect(hariSejak("2026-12-30", "2027-01-02")).toBe(3);
    expect(hariSejak("2027-03-01", null)).toBeNaN();
    expect(hariSejak("2027-03-01", "bukan")).toBeNaN();
  });

  it("teksMuat / labelPitaMuat: satu keputusan untuk seluruh pita; > 7 ruas selalu nomor", () => {
    expect(lebarTeksKira("Tunas")).toBeCloseTo(36, 9);
    // 300 px: 20 % = 60 px; "Tunas" 36 + 6 = 42 muat, "Tunas tinggi" 86,4 + 6 tidak.
    expect(teksMuat("Tunas", 20)).toBe(true);
    expect(teksMuat("Tunas tinggi", 20)).toBe(false);
    expect(teksMuat("Tunas", 0)).toBe(false);
    expect(teksMuat("Tunas", Number.NaN)).toBe(false);
    const ruas = (nama: string[], lebar: number) => nama.map((n, i) => ({ nama: n, geometri: { kiri: i * lebar, lebar } }));
    expect(labelPitaMuat(ruas(["Tunas", "Rimbun", "Kuncup"], 33))).toBe(true);
    expect(labelPitaMuat(ruas(["Tunas", "Rimbun panjang sekali", "Kuncup"], 33))).toBe(false);
    expect(labelPitaMuat([{ nama: "Tunas", geometri: null }])).toBe(false);
    expect(labelPitaMuat([])).toBe(false);
    expect(labelPitaMuat(ruas(["A", "B", "C", "D", "E", "F", "G", "H"], 12.5))).toBe(false);
    // Lebar plot lain diteruskan.
    expect(labelPitaMuat(ruas(["Tunas tinggi"], 20), 600)).toBe(true);
  });

  it("tickTakBerdesakan dan perataanLabel", () => {
    const t = tickTakBerdesakan([
      { pos: 50, teks: "30" },
      { pos: 0, teks: "−14" },
      { pos: 5, teks: "0" },
      { pos: 100, teks: "78 HST" },
      { pos: Number.NaN, teks: "x" },
    ]);
    // 300 px: "−14" rata kiri di 0 menempati 0..21,6 px; "0" di tengah 15 px menempati 11,4..18,6 → bertabrakan.
    expect(t.map((x) => x.pos)).toEqual([0, 50, 100]);
    // Tick wajib (hari tanam) menang atas tick biasa yang ditabraknya; tick terakhir selalu ada.
    const w = tickTakBerdesakan(
      [
        { pos: 0, teks: "−14" },
        { pos: 5, teks: "0" },
        { pos: 50, teks: "30" },
        { pos: 98, teks: "70" },
        { pos: 100, teks: "78 HST" },
      ],
      undefined,
      (x) => x.teks === "0",
    );
    expect(w.map((x) => x.teks)).toEqual(["0", "30", "78 HST"]);
    // Sumbu Timeline nyata −14..78: rentang tiap label dihitung dengan perataannya, jadi 0 tidak hilang.
    const nyata = [-14, 0, 30, 60, 78].map((v, i, s) => ({ pos: ((v + 14) / 92) * 100, teks: i === s.length - 1 ? `${v} HST` : angkaSumbu(v) }));
    expect(tickTakBerdesakan(nyata).map((x) => x.teks)).toEqual(["−14", "0", "30", "60", "78 HST"]);
    expect(perataanLabel("Hari ini, 1 HST", 2)).toBe("kiri");
    expect(perataanLabel("Hari ini, 1 HST", 50)).toBe("tengah");
    expect(perataanLabel("Hari ini, 1 HST", 97)).toBe("kanan");
    expect(angkaSumbu(-14)).toBe("−14");
    expect(angkaSumbu(1234)).toBe("1.234");
    expect(angkaSumbu(Number.NaN)).toBe("—");
    // Temuan walkthrough S-5: nol tanpa tanda minus (-0, atau negatif kecil yang membulat ke 0).
    expect(angkaSumbu(-0)).toBe("0");
    expect(angkaSumbu(-0.3)).toBe("0");
    expect(angkaSumbu(-0.6)).toBe("−1");
  });
});

// ---------------------------------------------------------------------------
// PitaFase
// ---------------------------------------------------------------------------

function ruas(fase_id: string, nama: string, mulai: number, akhir: number, langkah: number | null, panen = false): RuasPita {
  return { fase_id, nama, mulai, akhir, langkah, panen };
}

const PITA_MUAT: DataPitaFase = {
  sumbu: { min: 0, maks: 60, tanda: [0, 20, 40, 60] },
  ruas: [ruas("f1", "Tunas", 0, 20, 1), ruas("f2", "Rimbun", 20, 40, 4), ruas("f3", "Petik", 40, 60, 7, true)],
  hari_ini: 25,
  titik: [
    { hst: 3, lewat: true },
    { hst: 3, lewat: true },
    { hst: 10, lewat: true },
    { hst: 30, lewat: false },
    { hst: 30, lewat: true },
    { hst: 99, lewat: false },
  ],
  kosong: null,
};

const PITA_SEMPIT: DataPitaFase = {
  sumbu: { min: -14, maks: 78, tanda: [-14, 0, 30, 60, 78] },
  ruas: [
    ruas("f0", "Persiapan lahan", -14, 0, null),
    ruas("f1", "Tunas", 0, 21, 1),
    ruas("f2", "Rimbun", 21, 40, 3),
    ruas("f3", "Kuncup", 40, 55, 5),
    ruas("f4", "Isi", 55, 68, 6),
    ruas("f5", "Petik", 68, 78, 7, true),
  ],
  hari_ini: -20,
  titik: [],
  kosong: null,
};

const html = (data: DataPitaFase, lain: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(PitaFase, { judul: "Perjalanan musim A2", data, satuan: "HST", ...lain }));

describe("PitaFase (§7.1)", () => {
  it("label muat: nama di bawah ruas, tanpa nomor dan tanpa legenda fase", () => {
    const h = html(PITA_MUAT);
    expect(h.match(/data-label-fase=""/g)).toHaveLength(3);
    expect(h).toMatch(/data-label-fase=""[^>]*>Tunas<\/span>/);
    expect(h).not.toContain("data-nomor-fase");
    expect(h).not.toContain('aria-label="Keterangan fase"');
    expect(h).not.toContain("NaN");
  });

  it("label tidak muat (ux S-6): nama tidak dirender di bawah ruas; nomor + satu legenda bersama dengan rentang", () => {
    const h = html(PITA_SEMPIT);
    expect(h).not.toContain("data-label-fase");
    expect(h).toContain('aria-label="Keterangan fase"');
    const legenda = h.slice(h.indexOf('aria-label="Keterangan fase"'));
    expect(legenda).toContain(">Persiapan lahan<");
    expect(legenda).toContain("(−14 sampai 0)");
    expect(legenda).toContain("(68 sampai 78)");
    // Nama hanya muncul di legenda dan tabel kembar, tidak di plot.
    const plot = h.slice(0, h.indexOf('aria-label="Keterangan fase"'));
    expect(plot).not.toContain("Persiapan lahan");
    // Ruas 15,2 % (45 px) memuat nomor satu digit.
    expect(h.match(/data-nomor-fase=""/g)?.length).toBe(6);
    expect(h).not.toContain("NaN");
  });

  it("lebih dari 7 fase: nomor wajib walau nama pendek; fase ke-8 dan ke-9 memakai langkah 7", () => {
    const n = 9;
    const data: DataPitaFase = {
      sumbu: { min: 0, maks: 900, tanda: [0, 900] },
      ruas: Array.from({ length: n }, (_, i) => ruas(`f${i}`, `F${i}`, i * 100, (i + 1) * 100, langkahRamp(n, i))),
      hari_ini: null,
      titik: [],
      kosong: null,
    };
    const h = html(data);
    expect(h).not.toContain("data-label-fase");
    expect(h).toContain('aria-label="Keterangan fase"');
    expect(h.match(/bg-fase-7/g)?.length).toBeGreaterThanOrEqual(3 * 2); // ruas + kunci legenda
  });

  it("warna: langkah → kelas ramp; fase panen = langkah 7 + garis luar tinta (bukan oker); fase label = latar + tepi sumbu", () => {
    const h = html(PITA_SEMPIT);
    expect(h).toMatch(/data-ruas="" class="[^"]*border border-grafik-sumbu bg-latar"/);
    expect(h).toMatch(/data-ruas="" class="[^"]*bg-fase-1"/);
    expect(h).toMatch(/data-ruas="" class="[^"]*bg-fase-7 outline outline-1 outline-tinta"/);
    expect(h).not.toContain("oker");
    // Celah 2 px warna permukaan antarruas.
    expect(h).toContain("left:calc(0% + 1px)");
    expect(h).toMatch(/width:max\(2px, calc\([\d.]+% - 2px\)\)/);
    // Setiap ruas membawa data-tanda (forced-colors).
    expect(h.match(/data-tanda="" data-ruas=""/g)).toHaveLength(6);
  });

  it("panen tanpa langkah tetap langkah 7", () => {
    const h = html({ ...PITA_MUAT, ruas: [ruas("f1", "Tunas", 0, 30, 1), ruas("f3", "Petik", 30, 60, null, true)] });
    expect(h).toMatch(/bg-fase-7 outline outline-1 outline-tinta/);
    expect(h).not.toMatch(/data-ruas="" class="[^"]*bg-latar/);
  });

  it("hari ini: label bertanda istilah umur, garis bercincin, legenda; ringkasan menyebut fase", () => {
    const h = html(PITA_MUAT);
    expect(h).toContain("Hari ini, 25 HST");
    expect(h).toMatch(/data-hari-ini="" class="[^"]*bg-tinta ring-2 ring-kartu"[^>]*left:41\.6666/);
    expect(h).toMatch(/<li[^>]*><span[^>]*h-3 w-0\.5[^>]*><\/span><span>Hari ini<\/span>/);
    expect(h).toMatch(/fase <span class="font-bold">Rimbun<\/span>\./);
  });

  it("hari ini di luar sumbu atau null: tanpa penanda dan tanpa butir legenda", () => {
    for (const h of [html(PITA_SEMPIT), html({ ...PITA_MUAT, hari_ini: null })]) {
      expect(h).not.toContain("data-hari-ini");
      expect(h).not.toContain("<span>Hari ini</span>");
    }
    // Di luar sumbu ringkasan tetap menyebut umur, tanpa fase.
    expect(html(PITA_SEMPIT)).toContain("<p>Hari ini −20 HST.</p>");
  });

  it("titik kegiatan: satu per HST di dalam sumbu, redam bila semuanya lewat; legenda titik", () => {
    const h = html(PITA_MUAT);
    expect(h.match(/data-titik=""/g)).toHaveLength(3);
    expect(h.match(/data-titik="" class="[^"]*bg-grafik-redam"/g)).toHaveLength(2);
    expect(h.match(/data-titik="" class="[^"]*bg-tinta"/g)).toHaveLength(1);
    expect(h).toContain("<span>Tanggal kegiatan di timeline</span>");
    expect(html(PITA_SEMPIT)).not.toContain("Tanggal kegiatan di timeline");
  });

  it("tick: istilah umur pada tick terakhir, tanda minus tipografis", () => {
    const h = html(PITA_SEMPIT);
    expect(h).toContain(">−14<");
    expect(h).toContain(">0<");
    expect(h).toContain(">30<");
    expect(h).toContain(">78 HST<");
    expect(h).not.toContain(">-14<");
  });

  it("tabel kembar: fase berurutan, rentang, jendela panen, fase label", () => {
    const h = html(PITA_SEMPIT);
    const tabel = h.slice(h.indexOf("<table"));
    expect(tabel).toContain("Fase dan rentang HST");
    expect(tabel).toContain("Mulai (HST)");
    expect(tabel).toContain("1. Persiapan lahan");
    expect(tabel).toContain("Label timeline");
    expect(tabel).toContain("Jendela panen");
  });

  it("keadaan kosong: kalimat DTO didahulukan, tautan opsional; tanpa ruas / sumbu tidak sah → kalimat bawaan", () => {
    const k = html({ ...PITA_MUAT, kosong: "Isi tanggal tanam A2 dulu" }, { tautanKosong: { href: "/k/u1/lahan", teks: "Lahan" } });
    expect(k).toContain(">Isi tanggal tanam A2 dulu<");
    expect(k).toMatch(/<a [^>]*href="\/k\/u1\/lahan"/);
    expect(k).not.toContain("data-ruas");
    for (const d of [
      { ...PITA_MUAT, ruas: [] },
      { ...PITA_MUAT, sumbu: { min: 10, maks: 10, tanda: [] } },
      { ...PITA_MUAT, sumbu: { min: Number.NaN, maks: 60, tanda: [] } },
      { ...PITA_MUAT, ruas: [ruas("f9", "Jauh", 100, 200, 1)] },
    ]) {
      const h = html(d);
      expect(h).toContain(`>${TEKS_FASE_KOSONG}<`);
      expect(h).not.toContain("data-ruas");
      expect(h).not.toContain("NaN");
    }
  });

  it("tanpaKartu: tanpa <section>, tetap @container; sisipan dirender", () => {
    const h = html(PITA_MUAT, { tanpaKartu: true, sisipan: createElement("p", null, "Pemilih-QZ") });
    expect(h).not.toContain("<section");
    expect(h).toContain("grafik @container");
    expect(h).toContain("Pemilih-QZ");
  });

  it("satu fase: langkah tengah, label bila muat", () => {
    const h = html({ sumbu: { min: 0, maks: 50, tanda: [0, 50] }, ruas: [ruas("f1", "Tunas", 0, 50, langkahRamp(1, 0))], hari_ini: 0, titik: [], kosong: null });
    expect(h).toMatch(/data-ruas="" class="[^"]*bg-fase-4"/);
    expect(h).toContain("data-label-fase");
    expect(h).not.toContain("NaN");
  });
});

// ---------------------------------------------------------------------------
// LiniMasa
// ---------------------------------------------------------------------------

const LINI: DataLiniMasa = {
  sumbu: { awal: "2027-03-01", akhir: "2027-05-10", tanda: ["2027-03-01", "2027-04-01", "2027-05-01"] },
  hari_ini: "2027-03-10",
  lajur: [
    {
      unit_id: "u1",
      kode: "A1",
      tanggal_tanam: "2027-03-01",
      ruas: [
        { fase_id: "f1", nama: "Tunas", awal: "2027-03-01", akhir: "2027-03-21", langkah: 1, panen: false },
        { fase_id: "f2", nama: "Rimbun", awal: "2027-03-21", akhir: "2027-04-10", langkah: 4, panen: false },
        { fase_id: "f3", nama: "Petik", awal: "2027-04-25", akhir: "2027-05-02", langkah: 7, panen: true },
      ],
      panen_mulai: "2027-04-25",
      panen_selesai: "2027-05-02",
      fase_kini: "Tunas",
      hst: 9,
    },
    {
      unit_id: "u2",
      kode: "A2",
      tanggal_tanam: "2027-03-05",
      ruas: [
        { fase_id: "f2", nama: "Rimbun", awal: "2027-03-25", akhir: "2027-04-14", langkah: 4, panen: false },
        { fase_id: "f1", nama: "Tunas", awal: "2027-03-05", akhir: "2027-03-25", langkah: 1, panen: false },
      ],
      panen_mulai: null,
      panen_selesai: null,
      fase_kini: "Tunas",
      hst: 5,
    },
    { unit_id: "u3", kode: "A3", tanggal_tanam: null, ruas: [], panen_mulai: null, panen_selesai: null, fase_kini: null, hst: null },
  ],
  kosong: null,
};

const htmlLini = (data: DataLiniMasa, lain: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(LiniMasa, { judul: "Lini masa musim", data, satuan: "HST", ...lain }));

describe("LiniMasa (§7.1)", () => {
  const h = htmlLini(LINI);

  it("satu lajur per lahan; lajur tanpa tanggal tanam bertuliskan kalimatnya di dalam lajur, tanpa ruas", () => {
    expect(h.match(/<li class="flex min-w-0 flex-col gap-1">/g)).toHaveLength(3);
    expect(h).toMatch(new RegExp(`data-lajur-kosong=""[^>]*>${TEKS_LAJUR_TANPA_TANGGAL}<`));
    expect(h.match(/data-ruas=""/g)).toHaveLength(5);
    expect(h).toContain("A1");
    expect(h).toContain("9 HST, Tunas");
    expect(h).not.toContain("NaN");
  });

  it("satu legenda bersama, nomor sama untuk fase yang sama di setiap lajur; tanpa label nama per lajur", () => {
    expect(h).not.toContain("data-label-fase");
    const awal = h.indexOf('aria-label="Keterangan fase"');
    const legenda = h.slice(awal, h.indexOf("</ol>", awal));
    expect(legenda.match(/<li /g)).toHaveLength(3);
    expect(legenda).toMatch(/>1<\/span><span[^>]*>Tunas<\/span>/);
    expect(legenda).toMatch(/>2<\/span><span[^>]*>Rimbun<\/span>/);
    expect(legenda).toMatch(/>3<\/span><span[^>]*>Petik<\/span>/);
    // Tanpa rentang di sumbu tanggal (berbeda per lajur).
    expect(legenda).not.toContain("sampai");
    // Lajur A2: Rimbun (nomor 2) tercetak walau urutan ruasnya terbalik.
    const a2 = h.slice(h.indexOf(">A2<"), h.indexOf(">A3<"));
    expect(a2).toMatch(/data-nomor-fase=""[^>]*>2</);
    expect(a2).toMatch(/data-nomor-fase=""[^>]*>1</);
  });

  it("hari ini: satu garis per lajur bertanggal, tepat satu label tanpa legenda (walkthrough Tahap 6 S-1)", () => {
    expect(h.match(/data-hari-ini=""/g)).toHaveLength(2);
    // "Hari ini" tampil sekali saja: label di atas garis penanda; tanpa butir legenda berulang.
    expect(h.match(/Hari ini/g)).toHaveLength(1);
    expect(h).toMatch(/<span class="[^"]*font-bold[^"]*"[^>]*>Hari ini<\/span>/);
    expect(h).not.toContain("<span>Hari ini</span>");
  });

  it("tick tanggal: tahun pada label pertama", () => {
    expect(h).toContain(">1 Mar 2027<");
    expect(h).toContain(">1 Apr<");
  });

  it("tabel kembar: Lahan · Tanam · Fase sekarang · HST · Perkiraan panen", () => {
    const tabel = h.slice(h.indexOf("<table"));
    expect(tabel).toContain("Lini masa musim per lahan");
    for (const k of ["Lahan", "Tanam", "Fase sekarang", "HST", "Perkiraan panen"]) expect(tabel).toContain(`>${k}</th>`);
    expect(tabel).toContain("25 Apr 2027 sampai 2 Mei 2027");
    expect(tabel).toContain(TEKS_LAJUR_TANPA_TANGGAL);
  });

  it("satu lahan bertanggal: hari ini di dalam dan di luar sumbu, tanpa NaN", () => {
    const satu = { ...LINI, lajur: [LINI.lajur[0]] };
    const dalam = htmlLini(satu);
    expect(dalam.match(/data-hari-ini=""/g)).toHaveLength(1);
    expect(dalam.match(/data-ruas=""/g)).toHaveLength(3);
    expect(dalam).not.toContain("NaN");
    const luar = htmlLini({ ...satu, hari_ini: "2027-06-01" });
    expect(luar).not.toContain("data-hari-ini");
    expect(luar).not.toContain("<span>Hari ini</span>");
    expect(luar).not.toContain("NaN");
  });

  it("label unit dari modul", () => {
    const k = htmlLini(LINI, { labelUnit: "Petak" });
    expect(k).toContain("Lini masa musim per petak");
    expect(k).toContain(">Petak</th>");
  });

  it("kosong: tanpa lahan bertanggal / sumbu null / kalimat DTO → GrafikKosong, tanpa NaN", () => {
    const tanpaTanggal = { ...LINI, lajur: [LINI.lajur[2]] };
    expect(htmlLini(tanpaTanggal)).toContain(`>${TEKS_LINI_MASA_KOSONG}<`);
    expect(htmlLini({ ...LINI, sumbu: null })).toContain(`>${TEKS_LINI_MASA_KOSONG}<`);
    expect(htmlLini({ ...LINI, sumbu: { awal: "2027-03-01", akhir: "2027-03-01", tanda: [] } })).toContain(`>${TEKS_LINI_MASA_KOSONG}<`);
    const k = htmlLini({ ...LINI, kosong: "Minta Pemodal membuka musim" });
    expect(k).toContain(">Minta Pemodal membuka musim<");
    for (const x of [htmlLini(tanpaTanggal), k]) {
      expect(x).not.toContain("data-ruas");
      expect(x).not.toContain("NaN");
    }
  });
});

// ---------------------------------------------------------------------------
// Daftar meter
// ---------------------------------------------------------------------------

describe("meterBersama / meterRasio (§7.2)", () => {
  it("skala bersama = batas terbesar; isian di dalam jalur, dipotong 100 %", () => {
    expect(
      meterBersama([
        { nilai: 50, batas: 100 },
        { nilai: 30, batas: 200 },
        { nilai: 250, batas: 200 },
        { nilai: 5, batas: 0 },
      ]),
    ).toEqual([{ jalur: 50, isi: 50, terpotong: false }, { jalur: 100, isi: 15, terpotong: false }, { jalur: 100, isi: 100, terpotong: true }, null]);
    expect(meterBersama([{ nilai: 1, batas: 0 }])).toEqual([null]);
    expect(meterBersama([])).toEqual([]);
    expect(meterBersama([{ nilai: Number.NaN, batas: 10 }])).toEqual([{ jalur: 100, isi: 0, terpotong: false }]);
  });

  it("rasio per baris: stok ÷ butuh; stok minus → 0; batas 0 → null", () => {
    expect(meterRasio(28, 80)).toEqual({ jalur: 100, isi: 35, terpotong: false });
    expect(meterRasio(-5, 50)).toEqual({ jalur: 100, isi: 0, terpotong: false });
    expect(meterRasio(60, 50)).toEqual({ jalur: 100, isi: 100, terpotong: true });
    expect(meterRasio(5, 0)).toBeNull();
    expect(meterRasio(5, Number.NaN)).toBeNull();
  });
});

describe("MeterBiayaLahan (PL-24 dibanding PL-32)", () => {
  const BARIS: BarisBiayaLahan[] = [
    { unit_id: "u1", kode: "A1", keluar: 470_000, perkiraan: 1_120_000 },
    { unit_id: "u2", kode: "A2", keluar: 1_410_000, perkiraan: 1_410_000 },
  ];
  const h = renderToStaticMarkup(
    createElement(MeterBiayaLahan, { judul: "Biaya per lahan", keterangan: "Musim Uji; biaya Umum dibagi ke lahan yang ikut musim.", baris: BARIS, pesanKosong: "Kosong" }),
  );

  it("satu skala: jalur A1 = perkiraan A1 ÷ terbesar; isian = keluar ÷ perkiraan; teks kedua nilai", () => {
    // 1.120.000 ÷ 1.410.000 = 79,43 %; isian 470.000 ÷ 1.120.000 = 41,96 %.
    expect(h).toMatch(/data-jalur="" class="[^"]*" style="width:79\.43\d*%"><div data-tanda="" class="[^"]*" style="width:41\.96%"/);
    expect(h).toContain("Sudah keluar Rp 470 rb dari perkiraan akhir Rp 1,1 jt");
    expect(h).toMatch(/data-jalur="" class="[^"]*bg-hijau-muda"/);
    expect(h).toMatch(/data-tanda="" class="[^"]*bg-seri-1"/);
    expect(h).toContain("Musim Uji; biaya Umum dibagi ke lahan yang ikut musim.");
  });

  it("satu seri: tanpa legenda; tabel kembar dengan nilai penuh dan persen", () => {
    expect(h).not.toContain("<ul class=\"flex flex-wrap gap-x-4");
    const tabel = h.slice(h.indexOf("<table"));
    expect(tabel).toContain("Rp 470.000");
    expect(tabel).toContain("Rp 1.410.000");
    expect(tabel).toContain("100%");
    expect(h).not.toContain("NaN");
  });

  it("kosong → kalimat pemanggil; perkiraan 0 → tanpa meter, persen —", () => {
    expect(renderToStaticMarkup(createElement(MeterBiayaLahan, { judul: "B", keterangan: "K", baris: [], pesanKosong: "Belum ada lahan ikut" }))).toContain(">Belum ada lahan ikut<");
    const n = renderToStaticMarkup(createElement(MeterBiayaLahan, { judul: "B", keterangan: "K", baris: [{ unit_id: "u", kode: "A9", keluar: 0, perkiraan: 0 }], pesanKosong: "x" }));
    expect(n).not.toContain("data-jalur");
    expect(n).toContain(">—<");
    expect(n).not.toContain("NaN");
  });
});

function bahan(b: Partial<BarisKebutuhanBahan> & { bahan_id: string; nama: string }): BarisKebutuhanBahan {
  return { satuan: null, butuh: 0, sisa: 0, kurang: 0, belum_diketahui: 0, kemasan_saran: null, di_timeline: true, ...b };
}

describe("MeterKebutuhanBahan (TL-9)", () => {
  const BARIS = [
    bahan({ bahan_id: "b1", nama: "Alfa", satuan: "takar", butuh: 80, sisa: 28, kurang: 52, kemasan_saran: "≈ 6 Jeriken" }),
    bahan({ bahan_id: "b2", nama: "Beta", satuan: "jeriken", butuh: 50, sisa: 60 }),
    bahan({ bahan_id: "b3", nama: "Delta", satuan: "kaleng", belum_diketahui: 1 }),
    bahan({ bahan_id: "b4", nama: "Epsilon", satuan: "takar", butuh: 10, sisa: 0, kurang: 10 }),
    bahan({ bahan_id: "b5", nama: "Zeta", satuan: "takar", butuh: 4, sisa: -3, kurang: 7 }),
    bahan({ bahan_id: "b6", nama: "Gamma", satuan: "takar", sisa: 7, di_timeline: false }),
  ];
  const h = renderToStaticMarkup(createElement(MeterKebutuhanBahan, { judul: "Kebutuhan bahan musim ini", baris: BARIS, pesanKosong: "Kosong" }));
  const daftar = h.slice(0, h.indexOf("Lihat sebagai tabel"));

  it("status: Kurang {z} / Cukup / Stok kosong; tanpa kebutuhan diketahui → tanpa keping", () => {
    expect(statusKebutuhan(BARIS[0])).toEqual({ nada: "perhatian", label: "Kurang 52 takar" });
    expect(statusKebutuhan(BARIS[1])).toEqual({ nada: "ok", label: "Cukup" });
    expect(statusKebutuhan(BARIS[2])).toBeNull();
    expect(statusKebutuhan(BARIS[3])).toEqual({ nada: "perhatian", label: "Stok kosong" });
    expect(statusKebutuhan(BARIS[4])).toEqual({ nada: "perhatian", label: "Kurang 7 takar" });
    expect(daftar).toContain("<span>Kurang 52 takar</span>");
    expect(daftar).toContain("<span>Cukup</span>");
  });

  it("meter rasio stok ÷ butuh; teks butuh, stok, saran kemasan; stok minus diberi tanda", () => {
    expect(daftar).toContain("width:35%");
    expect(daftar).toContain("Butuh 80 takar, stok 28 takar, perlu beli ≈ 6 Jeriken");
    expect(daftar).toContain("stok -3 takar (stok minus)");
    // Delta: butuh 0 → tanpa bilah, catatan belum diketahui.
    expect(daftar.match(/data-baris-meter=""/g)).toHaveLength(5);
    expect(daftar.match(/data-jalur=""/g)).toHaveLength(4);
    expect(daftar).toContain("1 kebutuhan belum diketahui");
  });

  it("bahan di luar timeline di bawah garis, tanpa bilah", () => {
    const bawah = daftar.slice(daftar.indexOf("data-bawah-garis"));
    expect(bawah).toContain("Gamma");
    expect(bawah).toContain("Tidak ada di timeline, stok 7 takar");
    expect(bawah).not.toContain("data-jalur");
  });

  it("tabel kembar semua bahan; tanpa NaN; tautan kaki opsional", () => {
    const tabel = h.slice(h.indexOf("<table"));
    for (const n of ["Alfa", "Beta", "Delta", "Epsilon", "Zeta", "Gamma"]) expect(tabel).toContain(`>${n}</th>`);
    expect(tabel).toContain("Belum diketahui");
    expect(h).not.toContain("NaN");
    expect(h).not.toContain("<a ");
    const t = renderToStaticMarkup(
      createElement(MeterKebutuhanBahan, { judul: "K", baris: BARIS, pesanKosong: "x", tautan: { href: "/k/u1/lahan/timeline?susun=1", teks: "Susun pos anggaran dari timeline" } }),
    );
    expect(t).toMatch(/<a [^>]*href="\/k\/u1\/lahan\/timeline\?susun=1"[^>]*>Susun pos anggaran dari timeline<\/a>/);
  });

  it("seluruh kebutuhan belum diketahui (temuan walkthrough W-3): Butuh/Kurang bukan 0, tanpa Cukup; sisa tetap angka", () => {
    const tak = bahan({ bahan_id: "b7", nama: "Omega", satuan: "g", belum_diketahui: 2, butuh_diketahui: false });
    expect(statusKebutuhan(tak)).toBeNull();
    // Kurang karena stok minus pun tidak menjadi status bila butuh tidak diketahui.
    expect(statusKebutuhan({ ...tak, sisa: -5, kurang: 5 })).toBeNull();
    const x = renderToStaticMarkup(createElement(MeterKebutuhanBahan, { judul: "K", baris: [tak], pesanKosong: "x" }));
    const d = x.slice(0, x.indexOf("Lihat sebagai tabel"));
    expect(d).toContain("Butuh belum diketahui, stok 0 g");
    expect(d).not.toContain("Butuh 0");
    expect(d).not.toContain("Cukup");
    expect(d).toContain("2 kebutuhan belum diketahui");
    const tabel = x.slice(x.indexOf("<table"));
    // §9 butir 9: tanda pisah selalu bersama "belum ada data" untuk pembaca layar.
    const belumAda = String.raw`<span aria-hidden="true">—<\/span><span class="sr-only">belum ada data<\/span>`;
    expect(tabel).toMatch(new RegExp(String.raw`>Omega<\/th><td[^>]*>${belumAda}<\/td><td[^>]*>0<\/td><td[^>]*>${belumAda}<\/td>`));
  });

  it("kosong → kalimat pemanggil", () => {
    expect(renderToStaticMarkup(createElement(MeterKebutuhanBahan, { judul: "K", baris: [], pesanKosong: "Tidak ada bahan yang dibutuhkan" }))).toContain(
      ">Tidak ada bahan yang dibutuhkan<",
    );
  });
});

// ---------------------------------------------------------------------------
// Peluru titik impas
// ---------------------------------------------------------------------------

describe("PeluruImpas (§7.3)", () => {
  const BARIS: BarisPeluru[] = [
    { unit_id: "u1", kode: "A1", estimasi_kg: 1000, impas_kg: 800, rasio: 1.25 },
    { unit_id: "u2", kode: "A2", estimasi_kg: 600, impas_kg: 900, rasio: 0.6667 },
    { unit_id: "u3", kode: "A3", estimasi_kg: null, impas_kg: null, rasio: null },
  ];
  const h = renderToStaticMarkup(createElement(PeluruImpas, { judul: "Titik impas per lahan", baris: BARIS, hargaAcuan: 6000, satuan: "kg", pesanKosong: "Kosong" }));

  it("skala bersama 0 → maks × 1,1", () => {
    expect(skalaPeluru([{ estimasi: 1000, impas: 800 }, { estimasi: 600, impas: 900 }])).toEqual({ maks: 1100, kosong: false });
    expect(skalaPeluru([{ estimasi: null, impas: Number.NaN }])).toEqual({ maks: 1, kosong: true });
    expect(h).toContain(`width:max(2px, ${(1000 / 1100) * 100}%)`);
    expect(h).toContain(`left:${(900 / 1100) * 100}%`);
  });

  it("keterangan selalu menyebut harga jual acuan; belum diisi → kalimatnya", () => {
    expect(h).toContain("Titik impas dihitung pada harga jual acuan Rp 6.000/kg.");
    expect(teksHargaAcuan(null, "kg")).toBe("Harga jual acuan belum diisi, jadi titik impas belum bisa dihitung.");
    expect(teksHargaAcuan(0, "kg")).toContain("belum diisi");
  });

  it("rasio < 1 → keping Di bawah impas; teks baris; legenda dua tanda; tanpa NaN", () => {
    expect(h.match(/<span>Di bawah impas<\/span>/g)).toHaveLength(1);
    expect(h).toContain("Estimasi 1.000 kg, impas 800 kg (");
    expect(h).toContain("1,25×");
    expect(h).toContain("<span>Estimasi hasil</span>");
    expect(h).toContain("<span>Titik impas</span>");
    expect(h.match(/data-impas=""/g)).toHaveLength(2);
    expect(h.match(/data-estimasi=""/g)).toHaveLength(2);
    expect(h).not.toContain("NaN");
  });

  it("tanpa baris → kalimat pemanggil", () => {
    const k = renderToStaticMarkup(createElement(PeluruImpas, { judul: "T", baris: [], hargaAcuan: null, satuan: "kg", pesanKosong: "Belum ada lahan yang ikut" }));
    expect(k).toContain(">Belum ada lahan yang ikut<");
    expect(k).toContain("Harga jual acuan belum diisi");
    expect(k).not.toContain("data-estimasi");
  });

  it("ada baris tetapi semua nilai kosong (temuan walkthrough W-1): bukan kalimat 'belum ada lahan'", () => {
    // Tanpa harga acuan: cukup kalimat harga di keterangan.
    const k = renderToStaticMarkup(createElement(PeluruImpas, { judul: "T", baris: [BARIS[2]], hargaAcuan: null, satuan: "kg", pesanKosong: "Belum ada lahan yang ikut" }));
    expect(k).toContain("Harga jual acuan belum diisi, jadi titik impas belum bisa dihitung.");
    expect(k).not.toContain("Belum ada lahan yang ikut");
    expect(k).not.toContain("data-estimasi");
    // Dengan harga acuan: satu kalimat bahwa nilai belum terhitung untuk lahan yang ikut.
    const h2 = renderToStaticMarkup(createElement(PeluruImpas, { judul: "T", baris: [BARIS[2]], hargaAcuan: 6000, satuan: "kg", labelUnit: "Petak", pesanKosong: "Belum ada lahan yang ikut" }));
    expect(h2).toContain(">Estimasi hasil dan titik impas belum bisa dihitung untuk petak yang ikut.<");
    expect(h2).not.toContain("Belum ada lahan yang ikut");
  });
});

describe("kebersihan berkas grafik Tahap 5", () => {
  it("komponen server, tanpa @/modul dan @/inti/akses, tanpa literal nama/satuan isi awal yang umum", () => {
    for (const f of ["pita-fase.tsx", "meter-daftar.tsx", "peluru.tsx"]) {
      const isi = readFileSync(path.join(akar, "src/ui/grafik", f), "utf8");
      expect(isi.startsWith('"use client"'), f).toBe(false);
      expect(isi, f).not.toMatch(/from "@\/modul/);
      expect(isi, f).not.toMatch(/from "@\/inti\/akses/);
      expect(isi, f).not.toMatch(/"kg"|"HST"|"Panen"/);
    }
  });
});
