/**
 * Uji kecocokan KL-1 sampai KL-6 kelayakan musim berjalan [Modul Tanaman] (ATURAN §11.1) dengan workbook acuan, dan
 * angka aturan Sawala (ATURAN 18.11 "Kelayakan dan proyeksi").
 *
 * Paritas: bacaWorkbook → hitungIntiDariKonteks(buatKonteksHitung(inti, { hariIni: 2026-12-02, setia: true })) →
 * hitungTanaman (modul) → setiap sel PETA_SEL berkode KL-1 sampai KL-6 (Dashboard F86:F92) dibandingkan lewat
 * samaDenganAcuan. Peta sisi mesin ada di berkas ini (PETA_SEL tidak diubah).
 *
 * Excel memakai IFERROR(…, 0) untuk KL-3 sampai KL-6; mesin mode setia mengikutinya (0), sehingga peta tidak perlu
 * mengubah kosong menjadi 0.
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; angka di berkas ini hanya angka yang sudah diterbitkan di
 * ATURAN-HITUNG 18.8 dan 18.11.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungIntiDariKonteks, type DataHitung } from "@/inti/hitung";
import { hitungTanaman, type DataTanaman, type HasilTanaman } from "@/modul/tanaman/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_KL, nilaiMesinKl } from "./sel/kelayakan";

const status = periksaAcuan();

const SEL_KL = uraiPeta(PETA_SEL.filter((k) => KODE_KL.includes(k.kode)));

// Sisi mesin per sel KL: uji/kecocokan/sel/kelayakan.ts (dipakai juga oleh laporan.test.ts).

function jalankan(inti: DataHitung, tanaman: DataTanaman, setia: boolean): HasilTanaman {
  const k = buatKonteksHitung(inti, { hariIni: HARI_INI_WORKBOOK, setia });
  return hitungTanaman(tanaman, k, hitungIntiDariKonteks(k));
}

/** Toleransi setengah digit terakhir yang ditampilkan. */
const dekat = (a: number | null, b: number, tol: number, pesan = "") => {
  expect(a, pesan).not.toBeNull();
  expect(Math.abs((a ?? NaN) - b), `${pesan} ${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
};

describe("workbook acuan (KL)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel KL (statis)", () => {
  it("memuat 6 sel Dashboard F86:F92 (tanpa F89, masukan harga acuan)", () => {
    expect(SEL_KL.length).toBe(6);
    expect(new Set(SEL_KL.map((s) => s.kode))).toEqual(new Set(KODE_KL));
    expect(SEL_KL.every((s) => s.tab === "Dashboard")).toBe(true);
  });
});

describe.skipIf(!status.ada)("kecocokan KL dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilTanaman;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    h = jalankan(baca.data.inti, baca.data.tanaman, true);
  }, 120_000);

  it("setiap sel KL-1 sampai KL-6 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    const cocok: Record<string, number> = {};
    for (const s of SEL_KL) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = nilaiMesinKl(s.sel, h.kelayakan);
      if (!m) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: belum dipetakan ke mesin`);
        continue;
      }
      if (samaDenganAcuan(a.nilai, m, s)) cocok[s.kode] = (cocok[s.kode] ?? 0) + 1;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toEqual({ "KL-1": 1, "KL-2": 1, "KL-3": 1, "KL-4": 1, "KL-5": 1, "KL-6": 1 });
  });

  it("18.8 mode setia: luas 1,6936 ha, KL-2 21.440.500, per hektar 12.659.718,94, impas 4.288,1 kg dan 2,532 ton/ha", () => {
    const kl = h.kelayakan;
    dekat(kl.luas_ha, 1.6936, 0.00005, "KL-1");
    dekat(kl.perkiraan_biaya, 21_440_500, 0.5, "KL-2");
    dekat(kl.biaya_per_ha, 12_659_718.94, 0.005, "KL-3");
    dekat(kl.impas_volume_kg, 4_288.1, 0.05, "KL-4");
    dekat(kl.impas_produktivitas_ton_ha, 2.532, 0.0005, "KL-5");
    // KL-6: musim berjalan belum punya penjualan; Excel IFERROR 0 (pembagi tidak 0, penerimaan 0).
    expect(kl.rc_realisasi).toBe(0);
  });
});

describe.skipIf(!status.ada)("KL menurut aturan Sawala (ATURAN 18.11)", () => {
  let h: HasilTanaman;
  beforeAll(async () => {
    const d = andaianSawala((await bacaWorkbook(status.jalur)).data);
    h = jalankan(d.inti, d.tanaman, false);
  }, 120_000);

  it("KL-1: ketiga lahan ikut Musim Hujan, luas musim = luas total 1,6936 ha (19 no. 22: tidak berubah); belum ditanam selain L2", () => {
    dekat(h.kelayakan.luas_ha, 1.6936, 0.00005, "KL-1");
    // 18.9: hanya L2 (6.645 m²) yang punya tanggal tanam.
    dekat(h.kelayakan.luas_ditanam_ha, 0.6645, 0.00005, "luas ditanam");
  });

  it("KL-2 23.099.157,54; per hektar 13.639.086,88; titik impas 4.619,83 kg dan 2,728 ton/ha", () => {
    const kl = h.kelayakan;
    dekat(kl.perkiraan_biaya, 23_099_157.54, 0.005, "KL-2");
    dekat(kl.biaya_per_ha, 13_639_086.88, 0.005, "KL-3");
    dekat(kl.impas_volume_kg, 4_619.83, 0.005, "KL-4");
    dekat(kl.impas_produktivitas_ton_ha, 2.728, 0.0005, "KL-5");
  });

  it("KL-6 Sawala: penerimaan 0 atas biaya > 0 memberi 0 (bukan kosong)", () => {
    expect(h.kelayakan.rc_realisasi).toBe(0);
  });
});
