/**
 * Uji kecocokan (paritas) keluarga HT dengan workbook acuan: HT-4, HT-5, HT-6 (HT-1 sampai HT-3 tidak punya sel di
 * empat tab oracle; nilainya diperiksa lewat HT-4 dan HT-6, dan statusnya di andaian Sawala di bawah).
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini. Mesin dijalankan
 * dalam mode setia dengan hariIni = 2026-12-02. HT tingkat 1 (hanya indeks), jadi yang dipanggil langsung
 * hitungHutang(buatKonteksHitung(...)); mesin.ts memanggilnya dengan konteks yang sama, sehingga hasilnya sama dengan
 * hitungInti(...).hutang tanpa bergantung pada keluarga lain yang mungkin belum selesai.
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode HT):
 * - Dashboard B10 = HT-4 total_sisa.
 * - Dashboard B11 = teks keterangan kartu Hutang tersisa dari HT-5 (rumus Excel tiga cabang; tanggal dd/mm/yy).
 * - Dashboard B15 = status sorotan SR-1 dari HT-5 dan ambang sorotan. Sel ini milik SR-1 (tingkat 4); di sini
 *   dirangkai dari HT-5 karena PETA_SEL menaruhnya di HT-5.
 * - Neraca D22, D23, D19 = HT-6 sisa_per_golongan tanah, sewa, lainnya.
 * - Neraca D24 = HT-6 lainnya + talangan Pengelola (Hutang M5, DO-3); talangan dihitung di sini dari data
 *   (maks(0, Σ belanja dana operasional − Σ kiriman)). Sel lengkapnya milik NR-4.3.
 * - Neraca D9 = Σ transaksi Biaya Usahatani berperan sewa + HT-6 sewa − Σ LB-4 musim selesai (NR-1.3). Suku LB
 *   bernilai 0 karena tidak ada musim selesai di workbook (diperiksa).
 * - Neraca D13 = Σ transaksi Investasi berperan tanah + HT-6 tanah (NR-2.1).
 *
 * Sisi Sawala (andaianSawala, setia = false): 18.11 tidak menyebut HT, jadi 18.1 berlaku: hutang tersisa (KA-5) 0.
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  buatKonteksHitung,
  hitungHutang,
  jumlahDari,
  label,
  siklusDitutup,
} from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import type { NilaiSel } from "../excel/buku";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_HT, nilaiMesinHt } from "./sel/hutang";

const status = periksaAcuan();
// Sisi mesin PETA_SEL untuk kode HT: uji/kecocokan/sel/hutang.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinHt;

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });

describe("workbook acuan (HT)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan HT dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("peta memuat kode HT yang punya sel oracle", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("HT-"));
    expect(kode).toEqual(KODE_HT);
  });

  it("tidak ada musim selesai (suku LB-4 musim selesai di Neraca D9 bernilai 0)", () => {
    const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    expect(k.ix.musim_produksi.filter(siklusDitutup)).toEqual([]);
  });

  for (const kode of KODE_HT) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
      const hutang = hitungHutang(k);
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBeGreaterThan(0);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(k, hutang, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }

  it("HT-1, HT-2, HT-3: kolom F, G, I tab Hutang (di luar oracle) sama dengan mesin", () => {
    const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    const hutang = hitungHutang(k);
    expect(hutang.hutang.length).toBeGreaterThan(0);
    for (const r of hutang.hutang) {
      const baris = h.mentah.asal[r.hutang_id].split("!").at(-1);
      const sel = (kol: string) => h.mentah.sel("Hutang & Dana Operasional", `${kol}${baris}`);
      expect(sel("F")).toEqual(angka(r.dibayar));
      expect(sel("G")).toEqual(angka(r.sisa));
      expect(sel("I")).toEqual(teks(label("status_hutang", r.status, "excel")));
    }
  });
});

describe.skipIf(!status.ada)("HT menurut aturan Sawala (andaianSawala, setia = false)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("HT-1 lewat hutang_id, HT-2, HT-3, HT-4 = 0 (KA-5, ATURAN 18.1), HT-5 kosong, HT-6 per golongan 0", () => {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const hutang = hitungHutang(k);
    expect(Math.abs(hutang.total_sisa)).toBeLessThanOrEqual(0.5);
    expect(hutang.hutang.map((r) => r.status)).toEqual(hutang.hutang.map(() => "lunas"));
    // Setiap cicilan menunjuk satu hutang: Σ HT-1 = Σ cicilan.
    const cicilan = jumlahDari(
      k.ix.transaksi.filter((t) => t.status === "cicilan_hutang"),
      (t) => t.nilai,
    );
    expect(jumlahDari(hutang.hutang, (r) => r.dibayar)).toBe(cicilan);
    expect(hutang.jatuh_tempo_terdekat).toBeNull();
    expect(hutang.banyak_tanpa_jatuh_tempo).toBe(0);
    expect(hutang.sisa_per_golongan).toEqual({ tanah: 0, sewa: 0, lainnya: 0 });
    // HT-6 Sawala dari kolom terkait; sama dengan golongan teks Excel untuk workbook ini.
    const setia = hitungHutang(buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
    expect(hutang.hutang.map((r) => r.golongan)).toEqual(setia.hutang.map((r) => r.golongan));
  });
});
