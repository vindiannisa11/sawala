/**
 * Uji kecocokan (paritas) keluarga DO dengan workbook acuan: DO-1 sampai DO-10 (sel PETA_SEL), DO-4 (kolom F, G, I
 * tab Hutang & Dana Operasional, dibaca lewat mentah.sel karena tab itu bukan tab oracle), dan angka aturan Sawala.
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini, kecuali angka
 * yang sudah terbit di ATURAN-HITUNG 18.1 dan 18.2. Mesin dijalankan dalam mode setia dengan hariIni = 2026-12-02.
 * DO hanya memakai indeks (tingkat 1), jadi yang dipanggil langsung hitungDana(buatKonteksHitung(...)); hasilnya sama
 * dengan hitungInti(...).dana tanpa bergantung pada keluarga lain yang mungkin belum diterapkan.
 *
 * Sisi mesin per kode (pengganti `mesin: null` di PETA_SEL):
 * - DO-1 K53 diterima; DO-2 K54 dibelanjakan; DO-3 K57 sisa, K60 talangan.
 * - DO-5 E10, G16 sisa_bersih (Σ G − talangan); E46 sisa_kiriman (Σ G tanpa talangan; rumusnya tidak memotong M5).
 * - DO-6 K55 belanja_kebun, K56 belanja_pribadi; DO-7 K58; DO-8 K59; DO-9 I16.
 * - DO-10 baris 195..202 = per_minggu[0..7]: B minggu, C kebun, D pribadi, E persen_pribadi, F label Excel status
 *   (kosong bila null). Baris 203 = Σ per_minggu (SUM(C195:C202)), E203 = D ÷ (C + D).
 * - DO-4 (bukan sel oracle) baris HDO r = kiriman dengan id "HDO!r": F terpakai, G sisa, I label status.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungDana, label, type HasilDana } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { KOSONG, type NilaiSel } from "../excel/buku";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_DO, nilaiMesinDo } from "./sel/dana";

const status = periksaAcuan();

// Sisi mesin PETA_SEL untuk kode DO: uji/kecocokan/sel/dana.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinDo;

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string | null | undefined): NilaiSel => (v == null || v === "" ? KOSONG : { t: "teks", v });

describe("workbook acuan (DO)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan DO dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  let dana: HasilDana;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
    dana = hitungDana(buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
  });

  it("peta memuat semua kode DO yang punya sel oracle (DO-4 dan DO-11 tidak punya)", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("DO-"));
    expect(kode).toEqual(KODE_DO);
  });

  for (const kode of KODE_DO) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBeGreaterThan(0);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(dana, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda, beda.join("\n")).toEqual([]);
    });
  }

  it("DO-4: terpakai, sisa, dan status tiap kiriman sama dengan kolom F, G, I tab Hutang & Dana Operasional", () => {
    const tab = "Hutang & Dana Operasional";
    expect(dana.kiriman.length).toBe(h.data.inti.dana_operasional.length);
    expect(dana.kiriman.length).toBeGreaterThan(0);
    const beda: string[] = [];
    for (const x of dana.kiriman) {
      const m = /^HDO!(\d+)$/.exec(x.dana_operasional_id);
      expect(m, `id kiriman ${x.dana_operasional_id}`).not.toBeNull();
      const r = m![1];
      const pasangan: [string, NilaiSel][] = [
        [`F${r}`, angka(x.terpakai)],
        [`G${r}`, angka(x.sisa)],
        [`I${r}`, teks(label("status_kiriman", x.status, "excel"))],
      ];
      for (const [sel, mesin] of pasangan) {
        const excel = h.mentah.sel(tab, sel);
        if (!samaDenganAcuan(excel, mesin, { toleransi: 0.01 })) beda.push(`${tab}!${sel}: Excel ${JSON.stringify(excel)}, mesin ${JSON.stringify(mesin)}`);
      }
    }
    expect(beda, beda.join("\n")).toEqual([]);
  });

  it("DO-11 (tanpa sel Excel): jatah − belanja pribadi minggu 30 November (ATURAN 18.2: 178.000)", () => {
    const jatah = h.data.inti.pengaturan.jatah_pribadi_per_minggu;
    expect(jatah).not.toBeNull();
    expect(dana.sisa_jatah_minggu_ini).toBe(Math.max(0, jatah! - 178_000));
  });
});

/** Toleransi setengah digit terakhir yang tertulis di ATURAN 18. */
const t = (desimal: number) => 0.5 * 10 ** -desimal;

describe.skipIf(!status.ada)("DO menurut aturan Sawala (ATURAN 18.11: tidak disebut, jadi sama dengan 18.2)", () => {
  let dana: HasilDana;
  beforeAll(async () => {
    const h = await bacaWorkbook(status.jalur);
    dana = hitungDana(buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false }));
  });

  it("DO-1, DO-2, DO-3, DO-5, DO-6", () => {
    expect(Math.abs(dana.diterima - 3_000_000)).toBeLessThanOrEqual(t(0));
    expect(Math.abs(dana.dibelanjakan - 2_407_998.5)).toBeLessThanOrEqual(t(1));
    expect(Math.abs(dana.belanja_kebun - 1_203_998.5)).toBeLessThanOrEqual(t(1));
    expect(Math.abs(dana.belanja_pribadi - 1_204_000)).toBeLessThanOrEqual(t(0));
    expect(dana.talangan).toBe(0);
    expect(Math.abs(dana.sisa_bersih - 592_001.5)).toBeLessThanOrEqual(t(1)); // KA-6
  });

  it("DO-4: kiriman kelima (2 Desember) terpakai 407.998,5 dan sisa 592.001,5 (menurut tanggal kiriman)", () => {
    const kelima = dana.kiriman.at(-1)!;
    expect(kelima.tanggal).toBe("2026-12-02");
    expect(Math.abs(kelima.terpakai - 407_998.5)).toBeLessThanOrEqual(t(1));
    expect(Math.abs(kelima.sisa - 592_001.5)).toBeLessThanOrEqual(t(1));
    expect(kelima.status).toBe("berjalan");
  });

  it("DO-7, DO-8, DO-9", () => {
    expect(Math.abs(dana.laju_per_hari - 133_777.69)).toBeLessThanOrEqual(t(2));
    expect(Math.abs(dana.perkiraan_cukup_hari - 4.43)).toBeLessThanOrEqual(t(2));
    expect(Math.abs(dana.persen_terpakai! - 0.8027)).toBeLessThanOrEqual(t(4));
  });

  it("DO-10: minggu 16, 23, 30 November; Sawala berhenti di minggu hariIni (bukan 8 minggu)", () => {
    const cari = (minggu: string) => dana.per_minggu.find((m) => m.minggu === minggu)!;
    const harap: [string, number, number, string][] = [
      ["2026-11-16", 375_500, 267_000, "dalam_jatah"],
      ["2026-11-23", 549_499.5, 759_000, "melebihi_jatah"],
      ["2026-11-30", 278_999, 178_000, "dalam_jatah"],
    ];
    for (const [minggu, kebun, pribadi, st] of harap) {
      const m = cari(minggu);
      expect(Math.abs(m.kebun - kebun), minggu).toBeLessThanOrEqual(t(1));
      expect(Math.abs(m.pribadi - pribadi), minggu).toBeLessThanOrEqual(t(0));
      expect(m.status).toBe(st);
      expect(label("status_jatah", m.status!, "sawala")).toBe(st === "dalam_jatah" ? "Dalam jatah" : "Melebihi jatah");
    }
    expect(dana.per_minggu.at(-1)!.minggu).toBe("2026-11-30");
  });
});
