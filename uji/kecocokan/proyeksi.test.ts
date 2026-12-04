/**
 * Uji kecocokan PR-1 sampai PR-11 proyeksi laba musim berjalan [Modul Tanaman] (ATURAN §11.2) dengan workbook acuan,
 * dan angka aturan Sawala (ATURAN 18.11 "Kelayakan dan proyeksi").
 *
 * Paritas: bacaWorkbook → hitungIntiDariKonteks(buatKonteksHitung(inti, { hariIni: 2026-12-02, setia: true })) →
 * hitungTanaman → setiap sel PETA_SEL berkode PR-1 sampai PR-11 (Dashboard F109:F124, I108:M119, H120) dibandingkan
 * lewat samaDenganAcuan. Peta sisi mesin ada di berkas ini (PETA_SEL tidak diubah).
 *
 * - F109 (luas lahan aktif di blok proyeksi) = KL-1; F114 (biaya musim) = KL-2; F115 = perkiraan biaya umum musim;
 *   F116 = AS-3.
 * - Sel IFERROR "-" (F118:F121, F124) dan IF(ISNUMBER…, "-") (F111, F113, F117, F122, F123): mesin memberi kosong
 *   (null) atau produktivitas/harga kosong; peta menerjemahkannya menjadi teks "-".
 * - H120 adalah teks rakitan Excel (bukan keluaran mesin): kalimat tetap + harga jual acuan (F89, angka mentah) +
 *   TEXT(PR-8, "0.0") dengan lokal id-ID. Di id-ID titik adalah pemisah ribuan, sehingga "0.0" berarti bilangan bulat
 *   paling sedikit dua digit (peta-excel §10 no. 15): 3,37 menjadi "03". Peta merakitnya dari PR-8 mesin.
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; angka di berkas ini hanya angka yang sudah diterbitkan di
 * ATURAN-HITUNG 18.8 dan 18.11.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungIntiDariKonteks, type DataHitung, type HasilHitungInti } from "@/inti/hitung";
import { hitungTanaman, type DataTanaman, type HasilTanaman } from "@/modul/tanaman/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_PR, nilaiMesinPr, teksNolTitikNolIdId } from "./sel/proyeksi";

const status = periksaAcuan();

const SEL_PR = uraiPeta(PETA_SEL.filter((k) => KODE_PR.includes(k.kode)));

// Sisi mesin per sel PR: uji/kecocokan/sel/proyeksi.ts (dipakai juga oleh laporan.test.ts).

type Jalan = { h: HasilTanaman; inti: HasilHitungInti; data: DataHitung; tanaman: DataTanaman };

function jalankan(data: DataHitung, tanaman: DataTanaman, setia: boolean): Jalan {
  const k = buatKonteksHitung(data, { hariIni: HARI_INI_WORKBOOK, setia });
  const inti = hitungIntiDariKonteks(k);
  return { h: hitungTanaman(tanaman, k, inti), inti, data, tanaman };
}

const hargaAcuanMusim = (j: Jalan) =>
  j.tanaman.parameter_tanam.find((x) => x.siklus_id === j.data.pengaturan.siklus_berjalan_id)?.harga_jual_acuan_per_kg ?? null;

/** Toleransi setengah digit terakhir yang ditampilkan. */
const dekat = (a: number | null | undefined, b: number, tol: number, pesan = "") => {
  expect(a, pesan).not.toBeNull();
  expect(Math.abs((a ?? NaN) - b), `${pesan} ${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
};

describe("workbook acuan (PR)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel PR (statis)", () => {
  it("memuat 75 sel: F109, F111, F113:F124, sensitivitas I108:M119, dan catatan H120", () => {
    expect(SEL_PR.length).toBe(75);
    expect(new Set(SEL_PR.map((s) => s.kode))).toEqual(new Set(KODE_PR));
    expect(SEL_PR.every((s) => s.tab === "Dashboard")).toBe(true);
  });

  it("TEXT(x, \"0.0\") id-ID: bilangan bulat dua digit dengan pemisah ribuan titik", () => {
    expect(teksNolTitikNolIdId(3.3725)).toBe("03");
    expect(teksNolTitikNolIdId(2.5)).toBe("03");
    expect(teksNolTitikNolIdId(12.4)).toBe("12");
    expect(teksNolTitikNolIdId(1234.6)).toBe("1.235");
    expect(teksNolTitikNolIdId(0)).toBe("00");
  });
});

describe.skipIf(!status.ada)("kecocokan PR dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let j: Jalan;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    j = jalankan(baca.data.inti, baca.data.tanaman, true);
  }, 120_000);

  it("setiap sel PR-1 sampai PR-11 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    const cocok: Record<string, number> = {};
    for (const s of SEL_PR) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = nilaiMesinPr(s.sel, j.h, hargaAcuanMusim(j));
      if (!m) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: belum dipetakan ke mesin`);
        continue;
      }
      if (samaDenganAcuan(a.nilai, m, s)) cocok[s.kode] = (cocok[s.kode] ?? 0) + 1;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toEqual({
      "PR-1": 2,
      "PR-2": 1,
      "PR-3": 3,
      "PR-4": 1,
      "PR-5": 1,
      "PR-6": 1,
      "PR-7": 1,
      "PR-8": 1,
      "PR-9": 2,
      "PR-10": 1,
      "PR-11": 61,
    });
  });

  it("18.8 mode setia: angka utama proyeksi", () => {
    const p = j.h.proyeksi;
    dekat(p.volume_kg, 13_548.8, 0.05, "PR-1");
    dekat(p.penerimaan, 54_195_200, 0.5, "PR-2");
    dekat(p.biaya_umum_musim, 1_066_332.83, 0.005, "PR-3 biaya umum");
    dekat(p.penyusutan, 340_000, 0.5, "PR-3 penyusutan");
    dekat(p.biaya_total, 22_846_832.83, 0.005, "PR-3");
    dekat(p.laba, 31_348_367.17, 0.005, "PR-4");
    dekat(p.margin, 0.5784, 0.00005, "PR-5");
    dekat(p.rc, 2.372, 0.0005, "PR-6");
    dekat(p.biaya_pokok_per_kg, 1_686.26, 0.005, "PR-7");
    dekat(p.impas_produktivitas_ton_ha, 3.373, 0.0005, "PR-8");
    dekat(p.bagian_pengelola, 15_674_183.58, 0.005, "PR-9");
    dekat(p.balik_modal_musim, 1.837, 0.0005, "PR-10");
    const i4 = p.sensitivitas.produktivitas.indexOf(4);
    const i25 = p.sensitivitas.produktivitas.indexOf(25);
    dekat(p.sensitivitas.laba[i4][p.sensitivitas.harga.indexOf(3000)], -2_523_632.83, 0.005, "PR-11 4 × 3.000");
    dekat(p.sensitivitas.laba[i25][p.sensitivitas.harga.indexOf(7000)], 273_533_167.17, 0.005, "PR-11 25 × 7.000");
  });
});

describe.skipIf(!status.ada)("PR menurut aturan Sawala (ATURAN 18.11)", () => {
  let j: Jalan;
  beforeAll(async () => {
    const d = andaianSawala((await bacaWorkbook(status.jalur)).data);
    j = jalankan(d.inti, d.tanaman, false);
  }, 120_000);

  it("perkiraan biaya umum musim 3.750.000 dan biaya total 27.189.157,54", () => {
    const p = j.h.proyeksi;
    dekat(p.biaya_umum_musim, 3_750_000, 0.5, "PR-3 biaya umum musim");
    dekat(p.penyusutan, 340_000, 0.5, "AS-3");
    dekat(p.biaya_total, 27_189_157.54, 0.005, "PR-3");
  });

  it("18.11: 3.750.000 = rencana tujuh pos Operasional 3.206.000 + kelebihan 20.000 dan 24.000 + Kerugian 500.000 tidak dianggarkan", () => {
    const { inti, data } = j;
    const s = data.pengaturan.siklus_berjalan_id;
    const rencana = inti.anggaran.pos
      .filter((x) => x.siklus_id === s && x.jenis === "biaya_umum")
      .reduce((a, x) => a + (x.jumlah ?? 0), 0);
    dekat(rencana, 3_206_000, 0.5, "rencana Biaya Umum musim berjalan");
    const lb8 = inti.laba.musim.find((m) => m.siklus_id === s)!.biaya_umum_musim;
    dekat(lb8, 3_198_998.5, 0.05, "LB-8 musim berjalan");
    dekat(j.h.proyeksi.biaya_umum_musim - rencana, 20_000 + 24_000 + 500_000, 0.5, "kelebihan per sub kategori");
  });

  it("proyeksi laba 27.006.042,46; margin 49,83%; R/C 1,993; biaya pokok 2.006,76; PR-8 4,014", () => {
    const p = j.h.proyeksi;
    dekat(p.volume_kg, 13_548.8, 0.05, "PR-1 (tidak berubah)");
    dekat(p.penerimaan, 54_195_200, 0.5, "PR-2 (tidak berubah)");
    dekat(p.laba, 27_006_042.46, 0.005, "PR-4");
    dekat(p.margin, 0.4983, 0.00005, "PR-5");
    dekat(p.rc, 1.993, 0.0005, "PR-6");
    dekat(p.biaya_pokok_per_kg, 2_006.76, 0.005, "PR-7");
    dekat(p.impas_produktivitas_ton_ha, 4.014, 0.0005, "PR-8");
  });

  it("bagian Pengelola 13.503.021,23; balik modal 2,133 musim", () => {
    const p = j.h.proyeksi;
    dekat(p.bagian_pengelola, 13_503_021.23, 0.005, "PR-9 Pengelola");
    // Perlakuan rugi workbook (ditanggung Pemodal), saldo rugi 0, laba positif: Pemodal = laba − Pengelola.
    dekat(p.bagian_pemodal, 27_006_042.46 - 13_503_021.23, 0.01, "PR-9 Pemodal");
    dekat(p.balik_modal_musim, 2.133, 0.0005, "PR-10");
  });

  it("sensitivitas 4 ton/ha × 3.000 = −6.865.957,54; 25 ton/ha × 7.000 = 269.190.842,46", () => {
    const s = j.h.proyeksi.sensitivitas;
    dekat(s.laba[s.produktivitas.indexOf(4)][s.harga.indexOf(3000)], -6_865_957.54, 0.005, "4 × 3.000");
    dekat(s.laba[s.produktivitas.indexOf(25)][s.harga.indexOf(7000)], 269_190_842.46, 0.005, "25 × 7.000");
  });
});
