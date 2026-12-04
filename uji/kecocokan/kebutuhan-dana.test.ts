/**
 * Uji kecocokan keluarga DN (kebutuhan dana, ATURAN §12) dengan workbook acuan, dan angka aturan Sawala (ATURAN 18.8,
 * 18.11).
 *
 * Paritas: bacaWorkbook → HT, AG, DO, lalu hitungKebutuhanDana dengan { hariIni: 2026-12-02, setia: true } → setiap sel
 * PETA_SEL berkode DN-n (Dashboard F128:F133) dibandingkan lewat samaDenganAcuan. Keluarga dipanggil langsung lewat
 * buatKonteksHitung, dengan urutan tingkat seperti mesin.ts, agar uji ini tidak bergantung pada keluarga lain yang
 * belum diterapkan (hitungInti masih melempar galat untuk keluarga tingkat berikutnya).
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; tidak ada angka kebun di berkas ini selain angka yang sudah
 * diterbitkan di ATURAN-HITUNG 18.8 (untuk uji aturan Sawala).
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  buatKonteksHitung,
  hitungAnggaran,
  hitungDana,
  hitungHutang,
  hitungKebutuhanDana,
  type DataHitung,
  type HasilKebutuhanDana,
  type OpsiHitung,
} from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import type { NilaiSel } from "../excel/buku";
import { MESIN_DN } from "./sel/kebutuhan-dana";

const status = periksaAcuan();

/** HT, AG, DO, lalu DN (tingkat 2) atas satu konteks. */
function hitungDn(data: DataHitung, opsi: OpsiHitung): HasilKebutuhanDana {
  const k = buatKonteksHitung(data, opsi);
  return hitungKebutuhanDana(k, { hutang: hitungHutang(k), anggaran: hitungAnggaran(k), dana: hitungDana(k) });
}

// Sisi mesin per sel DN: uji/kecocokan/sel/kebutuhan-dana.ts (dipakai juga oleh laporan.test.ts).

const SEL_DN = uraiPeta(PETA_SEL.filter((k) => /^DN-\d+$/.test(k.kode)));

describe("workbook acuan (DN)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel DN (statis)", () => {
  it("memuat 6 sel untuk DN-1 sampai DN-6, semuanya dipetakan ke mesin", () => {
    expect(SEL_DN.length).toBe(6);
    expect(SEL_DN.map((s) => s.kode)).toEqual(["DN-1", "DN-2", "DN-3", "DN-4", "DN-5", "DN-6"]);
    for (const s of SEL_DN) expect(MESIN_DN[kunciSel(s.tab, s.sel)], `${s.kode} ${s.sel}`).toBeTypeOf("function");
  });
});

describe.skipIf(!status.ada)("kecocokan DN dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let baca: HasilBaca;
  let h: HasilKebutuhanDana;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    baca = await bacaWorkbook(status.jalur);
    h = hitungDn(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
  });

  it("setiap sel DN-1 sampai DN-6 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    let cocok = 0;
    for (const s of SEL_DN) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const f = MESIN_DN[kunciSel(s.tab, s.sel)];
      if (!f) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: belum dipetakan ke mesin`);
        continue;
      }
      const m: NilaiSel = { t: "angka", v: f(h) };
      if (samaDenganAcuan(a.nilai, m, s)) cocok++;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBe(6);
  });
});

describe.skipIf(!status.ada)("DN menurut aturan Sawala (ATURAN 18.11 → 18.8)", () => {
  // 18.11 tidak menyebut DN, sehingga angka 18.8 berlaku. Toleransi: setengah digit terakhir yang ditampilkan.
  it("andaianSawala, setia: false memberi angka 18.8", async () => {
    const baca = await bacaWorkbook(status.jalur);
    const d = andaianSawala(baca.data);
    const h = hitungDn(d.inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    expect(Math.abs(h.hutang_30_hari - 0)).toBeLessThanOrEqual(0.5); // DN-1
    expect(Math.abs(h.sisa_rencana_tenaga_kerja - 4_169_998)).toBeLessThanOrEqual(0.5); // DN-2
    expect(Math.abs(h.sisa_rencana_saprodi - 9_248_500)).toBeLessThanOrEqual(0.5); // DN-3
    expect(Math.abs(h.operasional_30_hari - 4_013_330.83)).toBeLessThanOrEqual(0.005); // DN-4
    expect(Math.abs(h.dikurangi_sisa_dana - -592_001.5)).toBeLessThanOrEqual(0.05); // DN-5
    expect(Math.abs(h.perlu_disiapkan - 16_839_827.33)).toBeLessThanOrEqual(0.005); // DN-6
  });
});
