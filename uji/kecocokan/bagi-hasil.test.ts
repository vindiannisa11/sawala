/**
 * Uji kecocokan (paritas) keluarga BH dengan workbook acuan: baris parameter (kode "BH") dan BH-1 sampai BH-7.
 * BH-8 dan BH-9 baru di Sawala (tanpa sel Excel).
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini, kecuali angka
 * aturan Sawala yang sudah diterbitkan di ATURAN 18.11. Mesin dijalankan dalam mode setia dengan hariIni = 2026-12-02.
 * BH tingkat 3 dan hanya bergantung pada LB dan AS, jadi yang dipanggil langsung
 * hitungBagiHasil(k, { laba: hitungLaba(k, { hutang: hitungHutang(k) }), aset: hitungAset(k) }) dengan konteks yang sama
 * seperti mesin.ts; hasilnya sama dengan hitungInti(...).bagi_hasil tanpa bergantung pada keluarga lain.
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode BH), baris 76 + i = musim produksi ke-i
 * (ix.musim_produksi[i], dicari menurut siklus_id karena HasilBagiHasil.musim Sawala diurutkan menurut tanggal tutup):
 * - B74 (BH): teks parameter dari pengaturan (porsi Pengelola dan Pemodal TEXT "0%", potong biaya umum, potong
 *   penyusutan, Pengelola ikut tanggung rugi = perlakuan dibagi_porsi), "Ya"/"Tidak" seperti Daftar H10:H12.
 * - B76:B78 (BH-3): nama musim.
 * - F, G, H, I, J = BH-1, BH-2, BH-3, BH-4, BH-5 bila musim ditutup; kosong bila belum (keputusan C5: Excel
 *   menampilkan sel kosong untuk musim yang belum selesai, mesin tetap menghitung angka sementara).
 * - K (BH-6): LABEL_EXCEL.keterangan_bagi_hasil.
 * - Baris 80: HasilBagiHasil.total_ditutup (F BH-1, G BH-2, H BH-3, I BH-4, J BH-5; kode BH-7 untuk I80:J80).
 * - I81 (BH-7): −setia_penyelesaian.piutang bila ada musim ditutup, selain itu kosong.
 * - I82 (BH-7): setia_penyelesaian.dibayarkan bila ada musim ditutup, selain itu kosong. J82: teks peringatan dari
 *   rumus Excel bila I82 < 0, selain itu kosong.
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  buatKonteksHitung,
  hitungAset,
  hitungBagiHasil,
  hitungHutang,
  hitungLaba,
  jumlahDari,
  label,
  type DataHitung,
  type HasilBagiHasil,
  type KonteksHitung,
} from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { KOSONG, type NilaiSel } from "../excel/buku";
import { PETA_SEL, uraiPeta, samaDenganAcuan, TOLERANSI_ANGKA } from "../excel/peta-sel";
import { nilaiMesinBh, teksRumus } from "./sel/bagi-hasil";

const status = periksaAcuan();
const KODE_BH = ["BH", "BH-1", "BH-2", "BH-3", "BH-4", "BH-5", "BH-6", "BH-7"];
/** Banyaknya sel peta per kode (PETA_SEL); dijaga agar sel yang tak terpetakan tidak lolos diam-diam. */
const BANYAK_SEL: Record<string, number> = { BH: 1, "BH-1": 4, "BH-2": 4, "BH-3": 7, "BH-4": 3, "BH-5": 3, "BH-6": 3, "BH-7": 5 };

const teks = (v: string): NilaiSel => ({ t: "teks", v });

function bagiHasil(k: KonteksHitung): HasilBagiHasil {
  return hitungBagiHasil(k, { laba: hitungLaba(k, { hutang: hitungHutang(k) }), aset: hitungAset(k) });
}

// Sisi mesin PETA_SEL untuk kode BH: uji/kecocokan/sel/bagi-hasil.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinBh;

describe("workbook acuan (BH)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan BH dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  const nilaiAcuan = (sel: string, tab = "Dashboard") => {
    const a = acuan.get(kunciSel(tab, sel));
    if (!a || a.nilai.t !== "angka") throw new Error(`${tab}!${sel} bukan angka di acuan.`);
    return a.nilai.v;
  };

  it("peta memuat kode BH dengan banyak sel yang diharapkan (30 sel)", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x === "BH" || x.startsWith("BH-"));
    expect(kode).toEqual(KODE_BH);
    for (const c of KODE_BH) expect(uraiPeta().filter((s) => s.kode === c).length, c).toBe(BANYAK_SEL[c]);
    expect(uraiPeta().filter((s) => KODE_BH.includes(s.kode)).length).toBe(30);
  });

  for (const kode of KODE_BH) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
      const hasil = bagiHasil(k);
      const sel = uraiPeta().filter((s) => s.kode === kode);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(k, hasil, s, acuan);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }

  it("workbook: ketiga musim belum selesai, sehingga baris 76:78 dan I81:J82 kosong", () => {
    const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    const hasil = bagiHasil(k);
    expect(hasil.musim.length).toBe(3);
    expect(hasil.musim.every((m) => !m.ditutup && m.keterangan === "belum_ditutup")).toBe(true);
  });

  /**
   * Rumus setia F76:K76 dan I80:J82 baru teruji bila ada musim selesai. Workbook tidak punya, jadi musim pertama
   * ditandai selesai (sama dengan mengisi Dashboard E65 = "Ya") dan angka harapan disusun dari nilai tersimpan Excel
   * di sel masukannya: K65 (laba usahatani), K6 (Σ Biaya Umum), NS G43 (AS-3), NS D8 (piutang); banyaknya musim
   * penanggung (F65:F67, isian) dari pembaca workbook.
   */
  it("musim pertama ditandai selesai: rumus setia F76:K76, I80:I82, J82 dari sel masukan Excel", () => {
    const d: DataHitung = h.data.inti;
    const pertama = buatKonteksHitung(d, { hariIni: HARI_INI_WORKBOOK, setia: true }).ix.musim_produksi[0];
    const selesai: DataHitung = { ...d, siklus: d.siklus.map((s) => (s.id === pertama.id ? { ...s, status: "ditutup" } : s)) };
    const k = buatKonteksHitung(selesai, { hariIni: HARI_INI_WORKBOOK, setia: true });
    const hasil = bagiHasil(k);
    const m = hasil.musim.find((x) => x.siklus_id === pertama.id)!;
    expect(m.ditutup).toBe(true);

    // F65:F67 adalah isian (bukan sel berumus di acuan): COUNTIF(F65:F68,"Ya") diambil dari pembaca workbook.
    const penanggung = k.ix.musim_penanggung.length;
    expect(penanggung).toBeGreaterThan(0);
    const p = selesai.pengaturan;
    const f76 = nilaiAcuan("K6") / penanggung;
    const g76 = nilaiAcuan("G43", "Neraca & Stok Saprodi");
    const h76 = nilaiAcuan("K65") - f76 - g76;
    const i76 = h76 > 0 || p.perlakuan_rugi === "dibagi_porsi" ? h76 * p.porsi_pengelola : 0;
    const dekat = (x: number | null | undefined, v: number) => expect(Math.abs((x ?? NaN) - v)).toBeLessThanOrEqual(TOLERANSI_ANGKA);
    dekat(m.bagian_biaya_umum, f76);
    dekat(m.penyusutan, g76);
    dekat(m.laba_musim, h76);
    dekat(m.bagian_pengelola, i76);
    dekat(m.bagian_pemodal, h76 - i76);
    // 19 no. 15: bagian biaya umum setia per musim (ATURAN 18.11, kolom mode setia) 1.066.332,83.
    expect(Math.abs(m.bagian_biaya_umum - 1_066_332.83)).toBeLessThanOrEqual(0.005);
    // K76: teks Excel untuk rugi (Daftar H12 = Tidak).
    expect(h76).toBeLessThan(0);
    const k76 = label("keterangan_bagi_hasil", m.keterangan, "excel");
    expect(k76).toBe("Rugi ditanggung Pemodal");
    expect(acuan.get(kunciSel("Dashboard", "K76"))!.rumus).toContain(`"${k76}"`);
    // Baris 80 sampai 82.
    dekat(hasil.total_ditutup.bagian_pengelola, i76);
    dekat(hasil.total_ditutup.bagian_pemodal, h76 - i76);
    const sel = (x: string) => ({ tab: "Dashboard" as const, sel: x, kode: "BH-7", jenis: "angka" as const, label: x, tampilan: false, toleransi: null });
    const i81 = nilaiMesin(k, hasil, sel("I81"), acuan);
    const i82 = nilaiMesin(k, hasil, sel("I82"), acuan);
    expect(i81.t).toBe("angka");
    expect(i82.t).toBe("angka");
    if (i81.t === "angka" && i82.t === "angka") {
      dekat(i81.v, -nilaiAcuan("D8", "Neraca & Stok Saprodi"));
      dekat(i82.v, i76 + i81.v);
    }
    const j82 = nilaiMesin(k, hasil, sel("J82"), acuan);
    expect(j82).toEqual(i82.t === "angka" && i82.v < 0 ? teks(teksRumus(acuan.get(kunciSel("Dashboard", "J82")))) : KOSONG);
    // Musim lain tetap belum selesai.
    expect(hasil.musim.filter((x) => !x.ditutup).every((x) => x.keterangan === "belum_ditutup")).toBe(true);
  });
});

describe.skipIf(!status.ada)("BH menurut aturan Sawala (andaianSawala, setia = false; ATURAN 18.11)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  // Toleransi: setengah digit terakhir yang ditampilkan dokumen.
  const dekat = (x: number | null | undefined, v: number, tol = 0.005) => expect(Math.abs((x ?? NaN) - v)).toBeLessThanOrEqual(tol);

  it("BH-1, BH-2, BH-3 per musim (tabel Laba per musim 18.11)", () => {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const laba = hitungLaba(k, { hutang: hitungHutang(k) });
    const hasil = hitungBagiHasil(k, { laba, aset: hitungAset(k) });
    const acuan = [
      { umum: 3_198_998.5, tolUmum: 0.05, susut: 340_000, labaMusim: -12_560_296.04 },
      { umum: 0, tolUmum: 0.5, susut: 340_000, labaMusim: -3_399_295.54 },
      { umum: 0, tolUmum: 0.5, susut: 340_000, labaMusim: -3_399_295.54 },
    ];
    expect(hasil.musim.length).toBe(3);
    acuan.forEach((a, i) => {
      const id = k.ix.musim_produksi[i].id;
      const m = hasil.musim.find((x) => x.siklus_id === id)!;
      dekat(m.bagian_biaya_umum, a.umum, a.tolUmum);
      dekat(m.penyusutan, a.susut, 0.5);
      dekat(m.laba_musim, a.labaMusim);
      // BH-3 = LB-5 − BH-1 − BH-2.
      dekat(m.laba_musim, laba.musim[i].laba_usahatani - m.bagian_biaya_umum - m.penyusutan, 1e-6);
      // Belum ada musim ditutup: bagian sementara menurut perlakuan rugi workbook (ditanggung Pemodal).
      expect(m.ditutup).toBe(false);
      expect(m.keterangan).toBe("belum_ditutup");
      expect(m.saldo_piutang).toBeNull();
    });
    expect(k.data.pengaturan.perlakuan_rugi).toBe("ditanggung_pemodal");
    for (const m of hasil.musim) {
      dekat(m.bagian_pengelola, 0, 0);
      dekat(m.bagian_pemodal, m.laba_musim, 1e-6);
      dekat(m.saldo_rugi_awal, 0, 0);
    }
    // "Neraca tidak berubah: belum ada musim ditutup."
    expect(hasil.total_ditutup).toEqual({ laba_usahatani: 0, bagian_biaya_umum: 0, penyusutan: 0, laba_musim: 0, bagian_pengelola: 0, bagian_pemodal: 0 });
    dekat(hasil.hutang_bagi_hasil, 0, 0);
    dekat(hasil.piutang_dipotong_total, 0, 0);
    dekat(hasil.saldo_rugi_kini, 0, 0);
    // Saldo piutang kini = seluruh piutang (KA-7 18.1: 1.204.000).
    dekat(hasil.saldo_piutang_kini, 1_204_000, 0.5);
    dekat(jumlahDari(hasil.musim, (m) => m.bagian_biaya_umum), laba.biaya_umum_total, 1e-6);
    expect(hasil.setia_penyelesaian).toBeNull();
  });

  it("perlakuan bawaan Sawala (rugi dibawa) pada data yang sama: rugi sementara berantai antarmusim", () => {
    const d = andaianSawala(h.data).inti;
    const k = buatKonteksHitung({ ...d, pengaturan: { ...d.pengaturan, perlakuan_rugi: "dibawa" } }, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const hasil = bagiHasil(k);
    const [m1, m2, m3] = k.ix.musim_produksi.map((s) => hasil.musim.find((x) => x.siklus_id === s.id)!);
    dekat(m1.saldo_rugi_akhir, 12_560_296.04);
    dekat(m2.saldo_rugi_awal, 12_560_296.04);
    dekat(m3.saldo_rugi_awal, 12_560_296.04 + 3_399_295.54, 0.01);
    for (const m of [m1, m2, m3]) {
      dekat(m.bagian_pengelola, 0, 0);
      dekat(m.bagian_pemodal, 0, 0);
    }
    // Belum ada musim ditutup: saldo rugi kini 0 (rugi sementara tidak dihitung sebagai saldo awal PR-9).
    dekat(hasil.saldo_rugi_kini, 0, 0);
  });
});
