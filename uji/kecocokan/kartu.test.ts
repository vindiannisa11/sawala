/**
 * Uji kecocokan keluarga KA (kartu angka, ATURAN §16.1) dengan workbook acuan, dan angka aturan Sawala (ATURAN 18.1,
 * 18.11).
 *
 * Paritas: bacaWorkbook → hitungInti dengan { hariIni: 2026-12-02, setia: true } → setiap sel PETA_SEL berkode KA-n
 * (Dashboard B6:K11) dibandingkan lewat samaDenganAcuan. Sisi mesin ada di peta keluarga KA di berkas ini (peta-sel.ts
 * tidak diubah). Kalimat keterangan kartu (baris 7 dan 11) disusun di sini dari angka mesin, mengikuti rumus Excel;
 * kalimat tetap Excel (B7, K7, H11) ditulis apa adanya.
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; tidak ada angka kebun di berkas ini selain angka yang sudah
 * diterbitkan di ATURAN-HITUNG 18.1 (untuk uji aturan Sawala).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { hitungInti, type HasilHitungInti } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { MESIN_KA, persenTeks, teksSisaDana } from "./sel/kartu";

const status = periksaAcuan();

// Sisi mesin PETA_SEL untuk kode KA: uji/kecocokan/sel/kartu.ts (dipakai juga oleh laporan.test.ts).

const SEL_KA = uraiPeta(PETA_SEL.filter((k) => /^KA-\d+$/.test(k.kode)));

describe("workbook acuan (KA)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel KA (statis)", () => {
  it("memuat 16 sel untuk KA-1 sampai KA-8, semuanya dipetakan ke mesin", () => {
    expect(SEL_KA.length).toBe(16);
    expect(new Set(SEL_KA.map((s) => s.kode))).toEqual(new Set(["KA-1", "KA-2", "KA-3", "KA-4", "KA-5", "KA-6", "KA-7", "KA-8"]));
    for (const s of SEL_KA) expect(MESIN_KA[kunciSel(s.tab, s.sel)], `${s.kode} ${s.sel}`).toBeTypeOf("function");
  });
});

describe.skipIf(!status.ada)("kecocokan KA dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilHitungInti;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    h = hitungInti(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
  });

  it("setiap sel KA-1 sampai KA-8 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    let cocok = 0;
    for (const s of SEL_KA) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = MESIN_KA[kunciSel(s.tab, s.sel)](h);
      if (samaDenganAcuan(a.nilai, m, s)) cocok++;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBe(16);
  });
});

describe.skipIf(!status.ada)("KA menurut aturan Sawala (ATURAN 18.11 → 18.1)", () => {
  // 18.11 tidak menyebut kartu angka dan neraca tidak berubah, jadi angka 18.1 berlaku.
  // Toleransi: setengah digit terakhir yang ditampilkan.
  it("andaianSawala, setia: false memberi kartu angka 18.1", async () => {
    const baca = await bacaWorkbook(status.jalur);
    const h = hitungInti(andaianSawala(baca.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const k = h.kartu;
    expect(Math.abs(k.dana_tertanam.nilai - 51_517_002)).toBeLessThanOrEqual(0.5); // KA-1
    expect(Math.abs(k.nilai_aset.nilai - 48_318_003.5)).toBeLessThanOrEqual(0.05); // KA-2
    expect(persenTeks(k.nilai_aset.persen_ekuitas ?? NaN)).toBe("100%");
    expect(k.nilai_aset.status_neraca).toBe("seimbang");
    expect(Math.abs(k.biaya_usahatani.nilai - 17_722_002)).toBeLessThanOrEqual(0.5); // KA-3
    expect(persenTeks(k.biaya_usahatani.persen_dari_rencana ?? NaN)).toBe("73%");
    expect(Math.abs(k.biaya_umum.nilai - 3_198_998.5)).toBeLessThanOrEqual(0.05); // KA-4
    expect(k.hutang_tersisa.nilai).toBe(0); // KA-5
    expect(Math.abs(k.sisa_dana_operasional.nilai - 592_001.5)).toBeLessThanOrEqual(0.05); // KA-6
    expect(teksSisaDana(h)).toBe("cukup ±4 hari");
    expect(Math.abs(k.piutang_pengelola.nilai - 1_204_000)).toBeLessThanOrEqual(0.5); // KA-7
    expect(k.upah_belum_dicatat.nilai).toBe(0); // KA-8
  });
});
