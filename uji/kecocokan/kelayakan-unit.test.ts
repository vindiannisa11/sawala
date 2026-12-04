/**
 * Uji kecocokan PL-20 sampai PL-27 kelayakan per lahan [Modul Tanaman] (ATURAN §13.4) dengan workbook acuan, dan
 * angka aturan Sawala (ATURAN 18.11 "Per lahan, Musim Hujan 2026/27").
 *
 * Paritas: bacaWorkbook → hitungIntiDariKonteks(buatKonteksHitung(inti, { hariIni: 2026-12-02, setia: true })) →
 * hitungTanaman → setiap sel PETA_SEL berkode PL-20 sampai PL-27 (Analisis Lahan C104:H119, C8, C9, C15, C16)
 * dibandingkan lewat samaDenganAcuan. Peta sisi mesin ada di berkas ini (PETA_SEL tidak diubah).
 *
 * - Kolom C sampai H = lahan aktif ke-1 sampai ke-6 (unit_aktif menurut urutan, seperti uji pantau); kolom tanpa
 *   lahan dibandingkan sebagai kosong. Baris 104 = kode lahan (AL C19).
 * - Sel parameter: C8 = harga jual acuan dan C9 = produktivitas acuan dan C16 = harga jual proyeksi (parameter_tanam
 *   musim berjalan, dipakai mesin lewat HasilProyeksi), C15 = maks(1, n) = IndeksHitung.n.
 * - Sel bersyarat Excel ("" bila N(x)=0) dibandingkan sebagai kosong bila mesin memberi null.
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; angka di berkas ini hanya angka yang sudah diterbitkan di
 * ATURAN-HITUNG 18.9 dan 18.11 (dan jumlah angka 18.11 yang dihitung tangan, lihat uji PL-24 Sawala).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungIntiDariKonteks, type DataHitung } from "@/inti/hitung";
import { hitungTanaman, type DataTanaman, type KelayakanUnit } from "@/modul/tanaman/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_PL_KELAYAKAN, nilaiMesinPlKelayakan, type JalanPl } from "./sel/kelayakan-unit";

const status = periksaAcuan();

const KODE_PL = KODE_PL_KELAYAKAN;
const SEL_PL = uraiPeta(PETA_SEL.filter((k) => KODE_PL.includes(k.kode)));

type Jalan = JalanPl;

function jalankan(data: DataHitung, tanaman: DataTanaman, setia: boolean): Jalan {
  const k = buatKonteksHitung(data, { hariIni: HARI_INI_WORKBOOK, setia });
  return { k, h: hitungTanaman(tanaman, k, hitungIntiDariKonteks(k)), data, tanaman };
}

// Sisi mesin per sel PL-20..27: uji/kecocokan/sel/kelayakan-unit.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesinPl = nilaiMesinPlKelayakan;

/** Toleransi setengah digit terakhir yang ditampilkan. */
const dekat = (a: number | null | undefined, b: number, tol: number, pesan = "") => {
  expect(a, pesan).not.toBeNull();
  expect(Math.abs((a ?? NaN) - b), `${pesan} ${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
};

describe("workbook acuan (PL-20 sampai PL-27)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel PL-20 sampai PL-27 (statis)", () => {
  it("memuat 100 sel Analisis Lahan", () => {
    expect(SEL_PL.length).toBe(100);
    expect(new Set(SEL_PL.map((s) => s.kode))).toEqual(new Set(KODE_PL));
    expect(SEL_PL.every((s) => s.tab === "Analisis Lahan")).toBe(true);
  });
});

describe.skipIf(!status.ada)("kecocokan PL-20 sampai PL-27 dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let j: Jalan;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    j = jalankan(baca.data.inti, baca.data.tanaman, true);
  }, 120_000);

  it("setiap sel PL-20 sampai PL-27 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    const cocok: Record<string, number> = {};
    for (const s of SEL_PL) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = nilaiMesinPl(s.sel, j);
      if (!m) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: belum dipetakan ke mesin`);
        continue;
      }
      if (samaDenganAcuan(a.nilai, m, s)) cocok[s.kode] = (cocok[s.kode] ?? 0) + 1;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toEqual({ "PL-20": 12, "PL-21": 6, "PL-22": 7, "PL-23": 12, "PL-24": 12, "PL-25": 7, "PL-26": 19, "PL-27": 25 });
  });

  it("18.9: bagian sewa, estimasi biaya musim, realisasi, estimasi hasil, titik impas, estimasi laba", () => {
    const u = j.h.kelayakan_unit.unit;
    expect(u.map((x) => j.data.unit.find((y) => y.id === x.unit_id)?.kode)).toEqual(["L1", "L2", "L3"]);
    const harap: [number, number, number, number, number, number][] = [
      // PL-22, PL-23, PL-24, PL-25, PL-26 volume, PL-27 laba
      [0, 6_145_170, 1_732_323.65, 4_117.6, 1_229.03, 10_325_230],
      [1_166_666.67, 8_786_216.67, 6_271_095.45, 5_316, 1_757.24, 12_477_783.33],
      [333_333.33, 6_478_473.33, 1_878_582.9, 4_115.2, 1_295.69, 9_982_326.67],
    ];
    harap.forEach(([pl22, pl23, pl24, pl25, pl26, pl27], i) => {
      dekat(u[i].bagian_sewa, pl22, 0.005, `L${i + 1} PL-22`);
      dekat(u[i].rencana_biaya, pl23, 0.005, `L${i + 1} PL-23`);
      dekat(u[i].realisasi_biaya, pl24, 0.005, `L${i + 1} PL-24`);
      dekat(u[i].estimasi_hasil_kg, pl25, 0.05, `L${i + 1} PL-25`);
      dekat(u[i].titik_impas.volume_kg, pl26, 0.005, `L${i + 1} PL-26`);
      dekat(u[i].estimasi.laba, pl27, 0.005, `L${i + 1} PL-27`);
    });
  });
});

describe.skipIf(!status.ada)("PL-20 sampai PL-27 menurut aturan Sawala (ATURAN 18.11)", () => {
  let j: Jalan;
  let u: KelayakanUnit[];
  beforeAll(async () => {
    const d = andaianSawala((await bacaWorkbook(status.jalur)).data);
    j = jalankan(d.inti, d.tanaman, false);
    u = j.h.kelayakan_unit.unit;
  }, 120_000);

  it("lahan L1, L2, L3 berurutan", () => {
    expect(u.map((x) => j.data.unit.find((y) => y.id === x.unit_id)?.kode)).toEqual(["L1", "L2", "L3"]);
  });

  it("PL-20 rencana biaya musim 6.145.170 / 7.619.550 / 6.145.140 (pos Operasional yang dipindah tidak punya kuantitas lahan)", () => {
    dekat(u[0].rencana_musim, 6_145_170, 0.5, "L1");
    dekat(u[1].rencana_musim, 7_619_550, 0.5, "L2");
    dekat(u[2].rencana_musim, 6_145_140, 0.5, "L3");
  });

  it("PL-22 = LB-4 lahan: 0 / 1.166.666,67 / 333.333,33", () => {
    dekat(u[0].bagian_sewa, 0, 0.005, "L1");
    dekat(u[1].bagian_sewa, 1_166_666.67, 0.005, "L2");
    dekat(u[2].bagian_sewa, 333_333.33, 0.005, "L3");
  });

  it("PL-26 titik impas (kg) atas PL-32: 1.272,07 / 1.914,23 / 1.433,53", () => {
    dekat(u[0].titik_impas.volume_kg, 1_272.07, 0.005, "L1");
    dekat(u[1].titik_impas.volume_kg, 1_914.23, 0.005, "L2");
    dekat(u[2].titik_impas.volume_kg, 1_433.53, 0.005, "L3");
  });

  it("PL-27 estimasi laba usahatani (8 ton/ha × 4.000) atas PL-32: 10.110.053,89 / 11.692.851,01 / 9.293.137,56", () => {
    dekat(u[0].estimasi.laba, 10_110_053.89, 0.005, "L1");
    dekat(u[1].estimasi.laba, 11_692_851.01, 0.005, "L2");
    dekat(u[2].estimasi.laba, 9_293_137.56, 0.005, "L3");
  });

  it("PL-24 Sawala (tidak disebut 18.11) = realisasi BU musim + LB-3 + LB-4 dari baris 18.11; L1 berbeda dari 18.9", () => {
    // 656.443,08 + 215.176,11 + 0; 4.449.498,46 + 654.930,33 + 1.166.666,67; 856.060,46 + 689.189,10 + 333.333,33.
    // Toleransi: tiga angka yang masing-masing dibulatkan ke sen.
    dekat(u[0].realisasi_biaya, 871_619.19, 0.015, "L1");
    dekat(u[1].realisasi_biaya, 6_271_095.46, 0.015, "L2");
    dekat(u[2].realisasi_biaya, 1_878_582.89, 0.015, "L3");
  });
});
