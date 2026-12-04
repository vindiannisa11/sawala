/**
 * Uji kecocokan pantau lahan [Modul Tanaman] (ATURAN §13.1: PL-1, PL-2, PL-3, PL-4, PL-5, PL-6, PL-7, PL-8) dengan
 * workbook acuan, dan angka aturan Sawala (ATURAN 18.9, 18.11, 19 no. 8 dan 21).
 *
 * Paritas: bacaWorkbook → hitungPantau(buatKonteksHitung(inti, { hariIni: 2026-12-02, setia: true }), tanaman) → setiap
 * sel PETA_SEL berkode PL-1 sampai PL-8 (Analisis Lahan C19:H33, I21) dibandingkan lewat samaDenganAcuan. Pantau hanya
 * memakai indeks inti dan data modul, sehingga hasilnya sama dengan yang dijalankan sesudah hitungInti.
 *
 * Kolom C sampai H Analisis Lahan = lahan ke-1 sampai ke-6 di Daftar J2:J7 yang luasnya terisi. Pembaca memberi urutan
 * r − 1 dan menandai aktif lahan yang luasnya terisi, sehingga kolom ke-i = unit pantau ke-i (unit_aktif menurut urutan);
 * kolom tanpa unit dibandingkan sebagai kosong.
 *
 * PL-3 tidak punya sel oracle (AL M10:M11 sel bantu); umur panen diperiksa lewat PL-4/PL-5 (D25:D28) yang memakainya.
 * Sebagai tambahan, PL-2 per kegiatan dibandingkan dengan kolom B Update Harian (nilai tersimpan).
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; tidak ada angka kebun di berkas ini selain angka yang sudah
 * diterbitkan di ATURAN-HITUNG 18.9 dan 18.11 (untuk uji aturan Sawala).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung } from "@/inti/hitung";
import { hitungPantau } from "@/modul/tanaman/hitung/pantau";
import type { HasilPantau, PantauUnit } from "@/modul/tanaman/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { muatBuku, lembar, berumus, nilaiSel, type NilaiSel } from "../excel/buku";
import { KODE_PL_PANTAU, nilaiMesinPantau, teksFase } from "./sel/pantau";

const status = periksaAcuan();

const KODE_PL = KODE_PL_PANTAU;

// Sisi mesin per sel pantau: uji/kecocokan/sel/pantau.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinPantau;
const angka = (v: number | null | undefined): NilaiSel => (v == null ? { t: "kosong" } : { t: "angka", v });

// ---------------------------------------------------------------------------
// Uji
// ---------------------------------------------------------------------------

const SEL_PL = uraiPeta(PETA_SEL.filter((k) => KODE_PL.includes(k.kode)));

describe("workbook acuan (PL pantau)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel PL pantau (statis)", () => {
  it("memuat 91 sel untuk PL-1, PL-2, PL-4 sampai PL-8 (PL-3 hanya sel bantu M10:M11)", () => {
    expect(SEL_PL.length).toBe(91);
    expect(new Set(SEL_PL.map((s) => s.kode))).toEqual(new Set(KODE_PL));
    expect(SEL_PL.every((s) => s.tab === "Analisis Lahan")).toBe(true);
    expect(PETA_SEL.some((k) => k.kode === "PL-3")).toBe(false);
  });
});

describe.skipIf(!status.ada)("kecocokan PL pantau dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let baca: HasilBaca;
  let h: HasilPantau;
  let luasTotal: number;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    baca = await bacaWorkbook(status.jalur);
    const k = buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    luasTotal = k.ix.luas_total;
    h = hitungPantau(k, baca.data.tanaman);
  });

  it("setiap sel PL-1 sampai PL-8 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    const cocok: Record<string, number> = {};
    for (const s of SEL_PL) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = nilaiMesin(s.sel, h, baca.data.inti, baca.data.tanaman, luasTotal);
      if (!m) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: belum dipetakan ke mesin`);
        continue;
      }
      if (samaDenganAcuan(a.nilai, m, s)) cocok[s.kode] = (cocok[s.kode] ?? 0) + 1;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toEqual({ "PL-1": 25, "PL-2": 12, "PL-4": 6, "PL-5": 18, "PL-6": 12, "PL-7": 12, "PL-8": 6 });
  });

  it("PL-3: umur panen dari parameter workbook (tanpa baris timeline berfase panen) sama dengan AL M10:M11", () => {
    const umur = h.unit[0]?.umur_panen;
    const m10 = baca.mentah.sel("Analisis Lahan", "M10");
    const m11 = baca.mentah.sel("Analisis Lahan", "M11");
    expect(m10.t === "angka" && m11.t === "angka").toBe(true);
    if (m10.t === "angka" && m11.t === "angka") expect(umur).toEqual({ awal: m10.v, akhir: m11.v });
  });

  it("PL-2 per kegiatan sama dengan Update Harian kolom B (baris tanpa rumus B dilewati)", async () => {
    const ws = lembar(await muatBuku(status.jalur), "Update Harian");
    let cocok = 0;
    const beda: string[] = [];
    const tanpaRumus: string[] = [];
    for (const x of h.hst_kegiatan) {
      const m = /^UH!(\d+)$/.exec(x.kegiatan_id);
      if (!m) {
        beda.push(`${x.kegiatan_id}: id kegiatan tidak dikenal`);
        continue;
      }
      const alamat = `B${m[1]}`;
      // Lubang rumus UH B (peta-excel §2.2, §10 no. 3): sel tanpa rumus dan tanpa isi tidak punya nilai Excel.
      if (!berumus(ws, alamat) && nilaiSel(ws, alamat).t === "kosong") {
        tanpaRumus.push(alamat);
        continue;
      }
      const excel = baca.mentah.sel("Update Harian", alamat);
      if (samaDenganAcuan(excel, angka(x.hst), { toleransi: 0 })) cocok++;
      else beda.push(`${alamat}: Excel ${JSON.stringify(excel)}, mesin ${JSON.stringify(x.hst)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBeGreaterThan(0);
    // Workbook 2 Desember 2026: 25 baris berumus atau berisi, 18 lubang rumus (B3:B17, B27, B38, B39).
    expect([cocok, tanpaRumus.length]).toEqual([25, 18]);
    expect(cocok + tanpaRumus.length).toBe(h.hst_kegiatan.length);
  });
});

describe.skipIf(!status.ada)("PL pantau menurut aturan Sawala (ATURAN 18.11, 18.9)", () => {
  let h: HasilPantau;
  let setia: HasilPantau;
  let d: ReturnType<typeof andaianSawala>;
  beforeAll(async () => {
    const baca = await bacaWorkbook(status.jalur);
    d = andaianSawala(baca.data);
    h = hitungPantau(buatKonteksHitung(d.inti, { hariIni: HARI_INI_WORKBOOK, setia: false }), d.tanaman);
    setia = hitungPantau(buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }), baca.data.tanaman);
  });

  const kodeLahan = (u: PantauUnit) => d.inti.unit.find((x) => x.id === u.unit_id)?.kode;

  it("18.11 / 19 no. 21: L2 perkiraan panen 7 sampai 17 Februari 2027, 67 hari menuju panen (umur panen 68 sampai 78)", () => {
    const l2 = h.unit.find((u) => kodeLahan(u) === "L2");
    expect(l2?.umur_panen).toEqual({ awal: 68, akhir: 78 });
    expect(l2?.panen).toEqual({ mulai: "2027-02-07", selesai: "2027-02-17", hari_menuju: 67, status: "menuju_panen", dari_rambut: false });
  });

  it("yang tidak disebut 18.11 sama dengan 18.9: porsi luas, HST, fase, Orang-HOK, rencana kerja", () => {
    expect(h.unit.map(kodeLahan)).toEqual(["L1", "L2", "L3"]);
    const [l1, l2, l3] = h.unit;
    // PL-1: toleransi setengah digit terakhir (4 desimal).
    expect(Math.abs(l1.porsi_luas - 0.3039)).toBeLessThanOrEqual(0.00005);
    expect(Math.abs(l2.porsi_luas - 0.3924)).toBeLessThanOrEqual(0.00005);
    expect(Math.abs(l3.porsi_luas - 0.3037)).toBeLessThanOrEqual(0.00005);
    // PL-2, PL-4: L2 tanam 1 Desember 2026, HST 1, Vegetatif awal; L1 dan L3 belum ada tanggal tanam.
    expect(l2.tanggal_tanam).toBe("2026-12-01");
    expect(l2.hst).toBe(1);
    expect(teksFase(l2, d.tanaman)).toBe("Vegetatif awal");
    expect(l1.fase.kode).toBe("belum_ada_tanggal_tanam");
    expect(l3.fase.kode).toBe("belum_ada_tanggal_tanam");
    // PL-7: Orang-HOK 45; 29; 16,5. PL-8: 2 catatan rencana di L3.
    expect(h.unit.map((u) => u.orang_hok)).toEqual([45, 29, 16.5]);
    expect(h.unit.map((u) => u.rencana_belum_selesai)).toEqual([0, 0, 2]);
  });

  it("19 no. 8: PL-6 Sawala (tanggal terakhir) sama dengan Excel (baris paling bawah) pada data ini", () => {
    expect(h.unit.map((u) => u.kegiatan_terakhir)).toEqual(setia.unit.map((u) => u.kegiatan_terakhir));
  });
});
