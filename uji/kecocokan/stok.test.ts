/**
 * Uji kecocokan (paritas) keluarga ST dengan workbook acuan: ST-1, ST-2, ST-3, ST-4, ST-5.
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini. Mesin dijalankan
 * dalam mode setia dengan hariIni = 2026-12-02. ST hanya memakai indeks (tingkat 1), jadi yang dipanggil langsung
 * hitungStok(buatKonteksHitung(...)); hasilnya sama dengan hitungInti(...).stok tanpa bergantung pada keluarga lain.
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode ST):
 * - Neraca & Stok Saprodi baris 59..64 = kartu stok, bahan ke-1..6 (bahanKartuStok, ATURAN 19 no. 1):
 *   B nama bahan, C nama satuan pakai, D ST-1, E ST-2, F ST-3, G label Excel ST-4.
 * - Dashboard F167..F180 = ST-3 bahan ke-1..14 (daftar belanja memuat semua bahan; di luar daftar: kosong).
 * - Analisis Lahan kolom C..H = slot lahan 1..6 (Daftar J2:J7, unit.urutan); kolom kosong bila slot tanpa lahan
 *   atau lahan tidak aktif (luas kosong). Baris 36 kode lahan; baris 37..51 = bahan ke-1..15: B nama, I satuan
 *   pakai, C..H ST-5 (0 bila tidak ada pemakaian; kosong bila bahan atau lahan tidak ada).
 *
 * Sisi Sawala: ATURAN 18.11 tidak memuat angka ST. Sebagai gantinya uji memeriksa tabel stok 18.6 (termasuk dua
 * bahan di luar kartu stok Excel) dengan andaianSawala dan setia = false, dan memastikan tidak ada penyimpangan
 * bagian 19 yang mengubah ST-1 sampai ST-3.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungStok, type HasilStok } from "@/inti/hitung";
import { bahanKartuStok } from "@/inti/hitung/stok";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_ST, nilaiMesinSt } from "./sel/stok";

const status = periksaAcuan();
/** Banyaknya sel peta per kode (176 sel); berubah bila rentang di peta-sel.ts berubah. */
const JUMLAH_SEL: Record<string, number> = { "ST-1": 18, "ST-2": 6, "ST-3": 20, "ST-4": 6, "ST-5": 126 };

// Sisi mesin PETA_SEL untuk kode ST: uji/kecocokan/sel/stok.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinSt;

describe("workbook acuan (ST)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan ST dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  });

  it("peta memuat kelima kode ST", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("ST-"));
    expect(kode).toEqual(KODE_ST);
  });

  for (const kode of KODE_ST) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
      const stok = hitungStok(k);
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBe(JUMLAH_SEL[kode]);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(k, stok, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }
});

describe.skipIf(!status.ada)("ST menurut aturan Sawala (andaianSawala, setia = false)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  });

  it("ST-1, ST-2, ST-3, ST-4: tabel stok ATURAN 18.6, semua bahan dipantau", () => {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const stok = hitungStok(k);
    expect(bahanKartuStok(k, stok).length).toBe(k.data.bahan.length);
    const baris = Object.fromEntries(
      stok.bahan.map((s) => [k.ix.bahan.get(s.bahan_id)!.nama, [s.dibeli, s.dipakai, s.sisa, s.status]]),
    );
    // ATURAN 18.6 (angka yang sudah diterbitkan di dokumen).
    expect(baris).toMatchObject({
      Roundup: [6000, 5500, 500, "menipis"],
      Indamin: [1000, 200, 800, "aman"],
      Urea: [300, 0, 300, "aman"],
      Phonska: [300, 0, 300, "aman"],
      "NPK 16-16-16": [0, 0, 0, "belum_dibeli"],
      KCl: [0, 0, 0, "belum_dibeli"],
      "Pupuk Kandang": [625, 500, 125, "aman"],
      "Marshal 25DS": [0, 100, -100, "isi_kemasan_kosong"],
    });
    // Lima bahan lain belum pernah dibeli atau dipakai.
    const lain = stok.bahan.filter((s) => s.dibeli === 0 && s.dipakai === 0 && s.status === "belum_dibeli");
    expect(lain.length).toBe(2 + 5);
  });

  it("ST-1, ST-2, ST-3, ST-5 tidak berubah oleh penyimpangan bagian 19 (hanya pemantauan yang berbeda)", () => {
    const setia = hitungStok(buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
    const sawala = hitungStok(buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false }));
    const angkaSaja = (x: HasilStok) => x.bahan.map((b) => [b.bahan_id, b.dibeli, b.dipakai, b.sisa]);
    expect(angkaSaja(sawala)).toEqual(angkaSaja(setia));
    expect(sawala.pemakaian_per_unit).toEqual(setia.pemakaian_per_unit);
  });
});
