/**
 * Uji kecocokan (paritas) keluarga NR dengan workbook acuan: NR-1.1 sampai NR-6 (NR-4.4 dan NR-5.6 baru di Sawala,
 * tanpa sel Excel; di mode setia keduanya 0).
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini, kecuali angka
 * neraca yang sudah diterbitkan di ATURAN 18.5 (yang menurut 18.11 tidak berubah di bawah aturan Sawala).
 * Mesin dijalankan dalam mode setia dengan hariIni = 2026-12-02. NR tingkat 3; yang dipanggil langsung keluarga
 * ketergantungannya (DO, TX, HT, AS, LB, BH) lalu hitungNeraca, dengan konteks yang sama seperti mesin.ts, sehingga
 * hasilnya sama dengan hitungInti(...).neraca tanpa bergantung pada keluarga tingkat 4 yang mungkin belum selesai.
 * Mode setia NR tidak membaca HasilBagiHasil sama sekali (ATURAN 19 no. 12).
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode NR), tab Neraca & Stok Saprodi:
 * - D7..D10 = NR-1.1..NR-1.4; E11 = NR-1; D13..D17 = NR-2.1..NR-2.5; E18 = NR-2; D19 dan E19 = NR-3; E20 = total aset.
 * - D22..D24 = NR-4.1..NR-4.3; E25 = NR-4; D27..D31 = NR-5.1..NR-5.5; E32 = NR-5; E33 = NR-4 + NR-5.
 * - F11, F18, F19, F20 = porsi terhadap total aset: Excel IFERROR(E/E20; 0), dihitung di sini (tidak ada ruasnya).
 * - E34 = NR-6: teks tampilan "SEIMBANG", atau "SELISIH " & TEXT(selisih; "#,##0").
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  buatKonteksHitung,
  hitungAset,
  hitungBagiHasil,
  hitungDana,
  hitungHutang,
  hitungLaba,
  hitungNeraca,
  hitungTransaksi,
  type HasilNeraca,
  type KonteksHitung,
} from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_NR, nilaiMesinNr } from "./sel/neraca";

const status = periksaAcuan();
/** Banyaknya sel peta per kode (PETA_SEL); dijaga agar sel yang tak terpetakan tidak lolos diam-diam. */
const BANYAK_SEL: Record<string, number> = {
  "NR-1": 2,
  "NR-2": 2,
  "NR-3": 3,
  "NR-6": 4,
};
const BANYAK_SEL_TOTAL = 30;


function neraca(k: KonteksHitung): HasilNeraca {
  const dana = hitungDana(k);
  const transaksi = hitungTransaksi(k, { dana });
  const hutang = hitungHutang(k);
  const aset = hitungAset(k);
  const laba = hitungLaba(k, { hutang });
  const bagi_hasil = hitungBagiHasil(k, { laba, aset });
  return hitungNeraca(k, { transaksi, dana, hutang, laba, bagi_hasil, aset });
}

// Sisi mesin PETA_SEL untuk kode NR: uji/kecocokan/sel/neraca.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinNr;

describe("workbook acuan (NR)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan NR dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("peta memuat semua kode NR dengan banyak sel yang diharapkan", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("NR-"));
    expect(kode).toEqual(KODE_NR);
    const sel = uraiPeta().filter((s) => s.kode.startsWith("NR-"));
    expect(sel.length).toBe(BANYAK_SEL_TOTAL);
    for (const c of KODE_NR) expect(sel.filter((s) => s.kode === c).length, c).toBe(BANYAK_SEL[c] ?? 1);
  });

  for (const kode of KODE_NR) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const n = neraca(buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBeGreaterThan(0);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(n, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }

  it("mode setia: NR-4.4 dan NR-5.6 = 0, neraca seimbang", () => {
    const n = neraca(buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
    expect(n.hutang_bagi_hasil).toBe(0);
    expect(n.bagian_laba_pengelola).toBe(0);
    expect(n.status).toBe("seimbang");
    expect(Math.abs(n.selisih)).toBeLessThan(0.01);
  });
});

describe.skipIf(!status.ada)("NR menurut aturan Sawala (andaianSawala, setia = false; ATURAN 18.11 dan 18.5)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  // Toleransi: setengah digit terakhir yang ditampilkan dokumen.
  const dekat = (x: number, v: number, tol: number) => expect(Math.abs(x - v)).toBeLessThanOrEqual(tol);

  it("18.11: \"Neraca tidak berubah: belum ada musim ditutup\", jadi tabel 18.5 berlaku", () => {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    expect(k.ix.musim_produksi.some((s) => s.status === "ditutup" || k.ix.tutup_buku.has(s.id))).toBe(false);
    const n = neraca(k);
    dekat(n.kas_dana_operasional, 592_001.5, 0.05); // NR-1.1
    dekat(n.piutang_pengelola, 1_204_000, 0.5); // NR-1.2
    dekat(n.sewa_dibayar_di_muka, 4_500_000, 0.5); // NR-1.3
    dekat(n.biaya_tanaman_dalam_proses, 13_222_002, 0.5); // NR-1.4
    dekat(n.aset_lancar, 19_518_003.5, 0.05); // NR-1
    dekat(n.tanah, 23_500_000, 0.5); // NR-2.1
    dekat(n.alat, 3_700_000, 0.5); // NR-2.2
    dekat(n.infrastruktur, 1_600_000, 0.5); // NR-2.3
    dekat(n.aset_tetap, 28_800_000, 0.5); // NR-2
    dekat(n.total_aset, 48_318_003.5, 0.05);
    dekat(n.kewajiban, 0, 0.5); // NR-4
    dekat(n.modal_disetor, 51_517_002, 0.5); // NR-5.1
    dekat(n.beban_umum_dan_penyusutan, -3_198_998.5, 0.05); // NR-5.5
    dekat(n.ekuitas, 48_318_003.5, 0.05); // NR-5
    // NR-4.4, NR-5.6: belum ada musim ditutup.
    expect(n.hutang_bagi_hasil).toBe(0);
    expect(n.bagian_laba_pengelola).toBe(0);
    expect(n.status).toBe("seimbang"); // NR-6
  });
});
