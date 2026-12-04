/**
 * Uji kecocokan (paritas) keluarga AS dengan workbook acuan: AS-1, AS-2, AS-3, AS-4.
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini. Mesin dijalankan
 * dalam mode setia dengan hariIni = 2026-12-02. AS tingkat 1 (hanya indeks), jadi yang dipanggil langsung
 * hitungAset(buatKonteksHitung(...)); mesin.ts memanggilnya dengan konteks yang sama, sehingga hasilnya sama dengan
 * hitungInti(...).aset tanpa bergantung pada keluarga lain yang mungkin belum selesai.
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode AS), baris 39 + i = aset ke-i (urutan data.aset):
 * - Neraca D39:D42 = AS-1 nilai_perolehan; D43 = Σ AS-1.
 * - Neraca F39:F42 = pembagi AS-2: umur_tahun × siklus_per_tahun (umur dalam musim).
 * - Neraca G39:G42 = AS-2 penyusutan_per_musim (null → 0, seperti IFERROR Excel); G43 = AS-3.
 * - Neraca D37 = musim_selesai; G44 = AS-4 akumulasi.
 *
 * Sisi Sawala (andaianSawala, setia = false): ATURAN 18.11 tabel laba (penyusutan 340.000 per musim; neraca tidak
 * berubah karena belum ada musim ditutup) dan tabel aset 18.5.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungAset, jumlahDari } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_AS, nilaiMesinAs } from "./sel/aset";

const status = periksaAcuan();
// Sisi mesin PETA_SEL untuk kode AS: uji/kecocokan/sel/aset.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinAs;

describe("workbook acuan (AS)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan AS dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("peta memuat keempat kode AS", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("AS-"));
    expect(kode).toEqual(KODE_AS);
  });

  for (const kode of KODE_AS) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
      const aset = hitungAset(k);
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBeGreaterThan(0);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(k, aset, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }
});

describe.skipIf(!status.ada)("AS menurut aturan Sawala (andaianSawala, setia = false)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("AS-1, AS-2, AS-3 = 340.000 (ATURAN 18.11 dan 18.5), AS-4 = 0 (belum ada musim ditutup)", () => {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const aset = hitungAset(k);
    // Toleransi: setengah digit terakhir yang ditampilkan dokumen.
    const dekat = (x: number | null, v: number, tol: number) => expect(Math.abs((x ?? NaN) - v)).toBeLessThanOrEqual(tol);
    // ATURAN 18.5: nilai, penyusutan per musim (urutan baris Neraca B39:B42).
    const acuan18 = [
      [900_000, 100_000, 0.5],
      [1_000_000, 66_666.67, 0.005],
      [1_800_000, 120_000, 0.5],
      [1_600_000, 53_333.33, 0.005],
    ] as const;
    expect(aset.aset.length).toBe(acuan18.length);
    acuan18.forEach(([nilai, susut, tol], i) => {
      dekat(aset.aset[i].nilai_perolehan, nilai, 0.5);
      dekat(aset.aset[i].penyusutan_per_musim, susut, tol);
    });
    dekat(jumlahDari(aset.aset, (a) => a.nilai_perolehan), 5_300_000, 0.5);
    // ATURAN 18.11, tabel laba per musim: penyusutan 340.000.
    dekat(aset.penyusutan_per_musim, 340_000, 0.5);
    // ATURAN 18.11: "Neraca tidak berubah: belum ada musim ditutup."
    expect(aset.musim_selesai).toBe(0);
    expect(aset.akumulasi).toBe(0);
  });
});
