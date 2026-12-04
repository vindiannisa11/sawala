/**
 * Uji kecocokan (paritas) keluarga TX dengan workbook acuan: TX-3, TX-5, TX-6 (sel PETA_SEL), TX-1 dan TX-2 lewat
 * pembaca (kolom K dan Q Transaksi berumus; pembaca tidak membawa jumlah, sehingga TX-1 menghitung kuantitas × harga),
 * dan angka aturan Sawala.
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini, kecuali angka
 * yang sudah terbit di ATURAN-HITUNG 18.1. Mesin: mode setia, hariIni = 2026-12-02. TX tingkat 1 dan hanya butuh DO,
 * jadi yang dipanggil langsung hitungDana lalu hitungTransaksi (sama dengan hitungInti(...).transaksi).
 *
 * Sisi mesin per kode (pengganti `mesin: null` di PETA_SEL):
 * - TX-3 Dashboard E42..E45 = per_jenis investasi, biaya_usahatani, biaya_umum, piutang_pengelola.
 * - TX-5 B6, E47 = dana_tertanam.
 * - TX-6 F42..F45 = porsi_per_jenis (urutan sama), F46 = porsi_sisa_dana_operasional. Excel IFERROR(...;0): mesin
 *   memberi kosong bila TX-5 = 0; di workbook TX-5 > 0, jadi tidak ada sel yang bergantung pada beda itu.
 * AG-9 (sel AvR baris 54, Dashboard baris 37) dibandingkan di uji/kecocokan/anggaran.test.ts, karena ruasnya ada di
 * HasilAnggaran; di sini hanya prasyarat dan kaitannya dengan TX (realisasi AG-9 = transaksi tanpa jenis).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungDana, hitungTransaksi, type HasilTransaksi, type DataHitung } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, angkaAcuan, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_TX, JENIS_BARIS, nilaiMesinTx } from "./sel/transaksi";

const status = periksaAcuan();

// Sisi mesin PETA_SEL untuk kode TX: uji/kecocokan/sel/transaksi.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinTx;

function hitungTx(data: DataHitung, setia: boolean): HasilTransaksi {
  const k = buatKonteksHitung(data, { hariIni: HARI_INI_WORKBOOK, setia });
  return hitungTransaksi(k, { dana: hitungDana(k) });
}

describe("workbook acuan (TX)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan TX dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  let tx: HasilTransaksi;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
    tx = hitungTx(h.data.inti, true);
  });

  it("peta memuat semua kode TX yang punya sel oracle (TX-1, TX-2, TX-4 tidak punya)", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("TX-"));
    expect(kode).toEqual(KODE_TX);
  });

  for (const kode of KODE_TX) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBeGreaterThan(0);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(tx, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda, beda.join("\n")).toEqual([]);
    });
  }

  it("TX-1: setiap transaksi punya nilai (kolom K tanpa ?), dihitung dari kuantitas × harga satuan", () => {
    const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    expect(h.data.inti.transaksi.every((t) => t.jumlah == null)).toBe(true);
    expect(k.ix.transaksi.every((t) => t.nilai_diketahui)).toBe(true);
    expect(tx.belum_diketahui).toEqual([]);
  });

  it("TX-2 dan TX-4: semua transaksi berjenis, sehingga TX-4 = Σ TX-3 dan TX-5 Sawala = TX-5 setia", () => {
    expect(tx.tanpa_jenis).toBe(0);
    const sigma = JENIS_BARIS.reduce((s, j) => s + tx.per_jenis[j], 0);
    expect(Math.abs(tx.total - sigma)).toBeLessThanOrEqual(1e-6);
    expect(hitungTx(h.data.inti, false).dana_tertanam).toBeCloseTo(tx.dana_tertanam, 6);
  });

  it("AG-9 prasyarat: semua pos anggaran dan transaksi punya sub kategori dan kategori yang dikenal; realisasi AvR D54 = TX tanpa jenis", () => {
    const d = h.data.inti;
    const sub = new Map(d.sub_kategori.map((s) => [s.id, s]));
    const kat = new Set(d.kategori.map((x) => x.id));
    for (const p of d.anggaran_pos) {
      const s = p.sub_kategori_id ? sub.get(p.sub_kategori_id) : undefined;
      expect(s && kat.has(s.kategori_id), `pos ${p.id}`).toBe(true);
    }
    for (const t of d.transaksi) {
      const s = t.sub_kategori_id ? sub.get(t.sub_kategori_id) : undefined;
      expect(s && kat.has(s.kategori_id), `transaksi ${t.id}`).toBe(true);
    }
    expect(Math.abs(angkaAcuan(acuan, "Anggaran vs Realisasi", "D54") - tx.tanpa_jenis)).toBeLessThanOrEqual(0.01);
  });
});

/** Toleransi setengah digit terakhir yang tertulis di ATURAN 18. */
const t = (desimal: number) => 0.5 * 10 ** -desimal;

describe.skipIf(!status.ada)("TX menurut aturan Sawala (ATURAN 18.11: tidak disebut, jadi sama dengan 18.1)", () => {
  let tx: HasilTransaksi;
  beforeAll(async () => {
    const h = await bacaWorkbook(status.jalur);
    tx = hitungTx(andaianSawala(h.data).inti, false);
  });

  it("TX-3, TX-4, TX-5 (KA-1), dan biaya per jenis di kartu angka", () => {
    expect(Math.abs(tx.per_jenis.investasi - 28_800_000)).toBeLessThanOrEqual(t(0));
    expect(Math.abs(tx.per_jenis.biaya_usahatani - 17_722_002)).toBeLessThanOrEqual(t(0)); // KA-3
    expect(Math.abs(tx.per_jenis.biaya_umum - 3_198_998.5)).toBeLessThanOrEqual(t(1)); // KA-4
    expect(Math.abs(tx.per_jenis.piutang_pengelola - 1_204_000)).toBeLessThanOrEqual(t(0)); // KA-7
    expect(Math.abs(tx.total - 50_925_000.5)).toBeLessThanOrEqual(t(1));
    expect(Math.abs(tx.dana_tertanam - 51_517_002)).toBeLessThanOrEqual(t(0));
  });

  it("TX-6: porsi per jenis dan sisa dana operasional berjumlah 1", () => {
    const porsi = JENIS_BARIS.reduce((s, j) => s + (tx.porsi_per_jenis[j] ?? 0), 0) + (tx.porsi_sisa_dana_operasional ?? 0);
    expect(porsi).toBeCloseTo(1, 12);
    expect(tx.porsi_per_jenis.investasi).toBeCloseTo(28_800_000 / 51_517_002, 9);
  });
});
