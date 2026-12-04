/**
 * Uji kecocokan (paritas) keluarga AK dengan workbook acuan: AK-1, AK-2, AK-3.
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini. Mesin dijalankan
 * dalam mode setia dengan hariIni = 2026-12-02. AK tingkat 1 (hanya indeks), jadi yang dipanggil langsung
 * hitungArusKas(buatKonteksHitung(...)); mesin.ts memanggilnya dengan konteks yang sama, sehingga hasilnya sama dengan
 * hitungInti(...).arus_kas tanpa bergantung pada keluarga lain yang mungkin belum selesai.
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode AK):
 * - Dashboard B53:B60 = AK-1 minggu[i].minggu; D, E, F = AK-2 keluar, masuk, kumulatif (baris 53 + i).
 * - Dashboard baris 195 + i = AK-3 harga_jual[i] (3 musim produksi pertama dalam mode setia):
 *   H nama musim, diringkas seperti rumus Excel (SUBSTITUTE yang teks pencariannya dibaca dari rumus sel itu sendiri);
 *   I berat; J rata-rata, K tertinggi, L terendah, M bersih per kg sebagai teks tampilan ("-" bila null).
 * - Dashboard H198 = catatan "belum ada penjualan" bila Σ berat ketiga baris 0, selain itu kosong.
 *
 * Batas: tampilan angka J:M (format rupiah Excel) belum dipetakan karena workbook belum punya penjualan; nilai
 * bukan null di sel itu membuat uji gagal dengan pesan yang jelas, bukan menebak format.
 *
 * Sisi Sawala (andaianSawala, setia = false): 18.11 tidak menyebut AK, jadi tabel 18.3 berlaku; minggu Sawala
 * berhenti di minggu hariIni (4 minggu), bukan 8 minggu Excel.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungArusKas } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_AK, nilaiMesinAk } from "./sel/arus-kas";

const status = periksaAcuan();
// Sisi mesin PETA_SEL untuk kode AK: uji/kecocokan/sel/arus-kas.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinAk;

describe("workbook acuan (AK)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan AK dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("peta memuat ketiga kode AK", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("AK-"));
    expect(kode).toEqual(KODE_AK);
  });

  for (const kode of KODE_AK) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
      const arus = hitungArusKas(k);
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBeGreaterThan(0);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(k, arus, s, a.rumus);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }
});

describe.skipIf(!status.ada)("AK menurut aturan Sawala (andaianSawala, setia = false)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("AK-1 empat minggu sampai minggu hariIni; AK-2 keluar dan kumulatif = ATURAN 18.3", () => {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const arus = hitungArusKas(k);
    // ATURAN 18.3; toleransi setengah digit terakhir yang ditampilkan (0,05 untuk ",5", 0,5 untuk rupiah bulat).
    const acuan18 = [
      ["2026-11-09", 14_000_000, 14_000_000, 0.5, 0.5],
      ["2026-11-16", 15_107_500, 29_107_500, 0.5, 0.5],
      ["2026-11-23", 13_630_499.5, 42_737_999.5, 0.05, 0.05],
      ["2026-11-30", 8_187_001, 50_925_000.5, 0.5, 0.05],
    ] as const;
    expect(arus.minggu.map((m) => m.minggu)).toEqual(acuan18.map((r) => r[0]));
    acuan18.forEach(([, keluar, kumulatif, tk, tc], i) => {
      expect(Math.abs(arus.minggu[i].keluar - keluar)).toBeLessThanOrEqual(tk);
      expect(Math.abs(arus.minggu[i].kumulatif - kumulatif)).toBeLessThanOrEqual(tc);
      expect(arus.minggu[i].masuk).toBe(0);
    });
  });

  it("AK-3: semua musim produksi, belum ada penjualan (berat 0, harga kosong)", () => {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const arus = hitungArusKas(k);
    expect(arus.harga_jual.map((x) => x.siklus_id)).toEqual(k.ix.musim_produksi.map((s) => s.id));
    for (const x of arus.harga_jual) expect(x).toMatchObject({ berat_kg: 0, rata_rata: null, tertinggi: null, terendah: null, bersih_per_kg: null });
  });
});
