/**
 * Uji kecocokan keluarga KD (kontrol data, ATURAN §17) dengan workbook acuan, dan aturan Sawala (ATURAN 18.10, 18.11).
 *
 * Paritas: bacaWorkbook → hitungInti dengan { hariIni: 2026-12-02, setia: true } → setiap sel PETA_SEL berkode KD-n
 * (Dashboard G95:G104 dan Analisis Lahan C69) dibandingkan lewat samaDenganAcuan. Sisi mesin ada di peta keluarga KD
 * di berkas ini (peta-sel.ts tidak diubah). AL C69 (KD-3) disusun dari selisih mesin mengikuti rumus Excel.
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; tidak ada angka kebun di berkas ini.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { hitungInti, type HasilHitungInti } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { kd, MESIN_KD } from "./sel/kontrol";

const status = periksaAcuan();

// Sisi mesin PETA_SEL untuk kode KD: uji/kecocokan/sel/kontrol.ts (dipakai juga oleh laporan.test.ts).

const SEL_KD = uraiPeta(PETA_SEL.filter((k) => /^KD-\d+$/.test(k.kode)));

describe("workbook acuan (KD)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel KD (statis)", () => {
  it("memuat 11 sel untuk KD-1 sampai KD-10, semuanya dipetakan ke mesin", () => {
    expect(SEL_KD.length).toBe(11);
    expect(new Set(SEL_KD.map((s) => s.kode)).size).toBe(10);
    for (const s of SEL_KD) expect(MESIN_KD[kunciSel(s.tab, s.sel)], `${s.kode} ${s.sel}`).toBeTypeOf("function");
  });
});

describe.skipIf(!status.ada)("kecocokan KD dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilHitungInti;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    h = hitungInti(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
  });

  it("setiap sel KD-1 sampai KD-10 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    let cocok = 0;
    for (const s of SEL_KD) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = MESIN_KD[kunciSel(s.tab, s.sel)](h);
      if (samaDenganAcuan(a.nilai, m, s)) cocok++;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBe(11);
  });

  it("KD-1, KD-2, KD-3, KD-4 (rumus setia), KD-10: selisihnya kurang dari 1", () => {
    for (const kode of ["KD-1", "KD-2", "KD-3", "KD-4", "KD-10"] as const) {
      expect(Math.abs(kd(h.kontrol, kode).selisih ?? NaN), kode).toBeLessThan(1);
    }
  });

  it("KD-4 setia memang memakai rumus Excel: data mentah punya sewa tanpa tahun usaha (daftar Sawala tidak kosong)", () => {
    const t = h.laba.tak_terbebankan;
    expect(t.sewa_tanpa_tahun.transaksi.length + t.sewa_tanpa_tahun.hutang.length).toBeGreaterThan(0);
    expect(kd(h.kontrol, "KD-4").status).toBe("ok");
  });
});

describe.skipIf(!status.ada)("KD menurut aturan Sawala (ATURAN 18.11 → 18.10)", () => {
  // 18.10: "Kesepuluh kontrol data berstatus OK"; 18.11 tidak menyebut KD, jadi 18.10 berlaku.
  it("andaianSawala, setia: false: KD-1 sampai KD-10 OK; KD-4 Sawala tanpa biaya yang tak terbebankan", async () => {
    const baca = await bacaWorkbook(status.jalur);
    const h = hitungInti(andaianSawala(baca.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    expect(h.kontrol.kontrol.filter((r) => r.status === "cek").map((r) => r.kode)).toEqual([]);
    expect(h.kontrol.ada_cek).toBe(false);
    const t = h.laba.tak_terbebankan;
    expect([
      ...t.bu_tanpa_musim,
      ...t.sewa_tanpa_tahun.transaksi,
      ...t.sewa_tanpa_tahun.hutang,
      ...t.biaya_umum_tanpa_tujuan,
      ...t.sisa_persiapan.map((r) => r.siklus_persiapan_id),
      ...t.sisa_sewa.map((r) => r.tahun_usaha_id),
    ]).toEqual([]);
  });
});
