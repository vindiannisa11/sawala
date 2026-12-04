/**
 * Uji kecocokan (paritas) keluarga LB dengan workbook acuan: LB-1 sampai LB-7 (LB-8 baru di Sawala, tanpa sel Excel).
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini, kecuali angka
 * aturan Sawala yang sudah diterbitkan di ATURAN 18.11. Mesin dijalankan dalam mode setia dengan hariIni = 2026-12-02.
 * LB tingkat 2 dan hanya bergantung pada HT, jadi yang dipanggil langsung hitungLaba(k, { hutang: hitungHutang(k) })
 * dengan konteks yang sama seperti mesin.ts; hasilnya sama dengan hitungInti(...).laba tanpa bergantung pada keluarga
 * lain yang mungkin belum selesai.
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode LB), baris 65 + i = musim produksi ke-i:
 * - Dashboard B65:B67 = nama musim (LB-1, label baris).
 * - G = LB-1 penerimaan_bersih; H = LB-2 bu_langsung; I = LB-3 beban_persiapan; J = LB-4 bagian_sewa;
 *   K = LB-5 laba_usahatani; L = LB-6 panen_kg; M = LB-6 biaya_pokok_per_kg (kosong bila null).
 * - Baris 69 = HasilLaba.total; M69 = (H69 + I69 + J69) ÷ L69, kosong bila panen total 0 (rumus Excel yang sama).
 * - K70 = −biaya_umum_total; K71 = LB-7 laba_bersih_kebun.
 * - Bagi Hasil E76:E78 = LB-5 bila musim ditutup, selain itu kosong; E80 = Σ LB-5 musim ditutup.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungHutang, hitungLaba, jumlahDari, type HasilLaba, type KonteksHitung } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_LB, nilaiMesinLb } from "./sel/laba";

const status = periksaAcuan();
/** Banyaknya sel peta per kode (PETA_SEL); dijaga agar sel yang tak terpetakan tidak lolos diam-diam. */
const BANYAK_SEL: Record<string, number> = { "LB-1": 7, "LB-2": 4, "LB-3": 4, "LB-4": 4, "LB-5": 7, "LB-6": 8, "LB-7": 3 };

function laba(k: KonteksHitung): HasilLaba {
  return hitungLaba(k, { hutang: hitungHutang(k) });
}

// Sisi mesin PETA_SEL untuk kode LB: uji/kecocokan/sel/laba.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinLb;

describe("workbook acuan (LB)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan LB dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  it("peta memuat ketujuh kode LB dengan banyak sel yang diharapkan", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("LB-"));
    expect(kode).toEqual(KODE_LB);
    for (const c of KODE_LB) expect(uraiPeta().filter((s) => s.kode === c).length, c).toBe(BANYAK_SEL[c]);
  });

  for (const kode of KODE_LB) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
      const hasil = laba(k);
      const sel = uraiPeta().filter((s) => s.kode === kode);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(k, hasil, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }

  it("mode setia: LB-8 tidak ada (0), rincian LB-3/LB-4 tanpa lahan", () => {
    const k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    const hasil = laba(k);
    for (const m of hasil.musim) {
      expect(m.biaya_umum_musim).toBe(0);
      expect(m.dari_tutup_buku).toBe(false);
      for (const r of [...m.beban_persiapan_rinci, ...m.bagian_sewa_rinci]) expect(r.unit_id).toBeNull();
    }
  });
});

describe.skipIf(!status.ada)("LB menurut aturan Sawala (andaianSawala, setia = false; ATURAN 18.11)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  // Toleransi: setengah digit terakhir yang ditampilkan dokumen.
  const dekat = (x: number | null | undefined, v: number, tol: number) => expect(Math.abs((x ?? NaN) - v)).toBeLessThanOrEqual(tol);

  function hitungSawala() {
    const k = buatKonteksHitung(andaianSawala(h.data).inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const hasil = laba(k);
    const kodeUnit = (id: string | null) => (id == null ? null : k.ix.unit.get(id)!.kode);
    return { k, hasil, kodeUnit };
  }

  it("LB-3 per lahan: dasar, pembagi, dan bagian per musim (tabel Beban persiapan 18.11)", () => {
    const { k, hasil, kodeUnit } = hitungSawala();
    const acuan: Record<string, { kepemilikan: string; dasar: number; pembagi: number; per_musim: number }> = {
      L1: { kepemilikan: "milik", dasar: 3_227_641.71, pembagi: 15, per_musim: 215_176.11 },
      L2: { kepemilikan: "sewa", dasar: 1_964_790.98, pembagi: 3, per_musim: 654_930.33 },
      L3: { kepemilikan: "sewa", dasar: 2_067_567.31, pembagi: 3, per_musim: 689_189.1 },
    };
    expect(hasil.pembagi_persiapan.map((p) => kodeUnit(p.unit_id)).sort()).toEqual(Object.keys(acuan));
    for (const p of hasil.pembagi_persiapan) {
      const a = acuan[kodeUnit(p.unit_id)!];
      expect(p.kepemilikan).toBe(a.kepemilikan);
      expect(p.pembagi).toBe(a.pembagi);
      dekat(p.dasar, a.dasar, 0.005);
    }
    dekat(jumlahDari(hasil.pembagi_persiapan, (p) => p.dasar), 7_260_000, 0.5);
    // Kolom "BU persiapan langsung" dan "Bagian dari Umum": langsung dihitung dari transaksi, Umum = dasar − langsung.
    const langsungAcuan: Record<string, { langsung: number; umum: number }> = {
      L1: { langsung: 3_100_000, umum: 127_641.71 },
      L2: { langsung: 1_800_000, umum: 164_790.98 },
      L3: { langsung: 1_940_000, umum: 127_567.31 },
    };
    for (const p of hasil.pembagi_persiapan) {
      const langsung = jumlahDari(k.ix.transaksi, (t) =>
        t.jenis === "biaya_usahatani" && t.peran !== "sewa" && t.siklus_id === p.siklus_persiapan_id && t.lingkup_unit === "unit" && t.unit_id === p.unit_id
          ? t.nilai
          : 0,
      );
      const a = langsungAcuan[kodeUnit(p.unit_id)!];
      dekat(langsung, a.langsung, 0.5);
      dekat(p.dasar - langsung, a.umum, 0.005);
    }
    // Ketiga musim penanggung menerima bagian yang sama dari tiap lahan (satu tahun usaha, belum ada musim ditutup).
    expect(hasil.musim.length).toBe(3);
    for (const m of hasil.musim) {
      expect(m.penanggung).toBe(true);
      expect(m.beban_persiapan_rinci.length).toBe(3);
      for (const r of m.beban_persiapan_rinci) dekat(r.jumlah, acuan[kodeUnit(r.unit_id)!].per_musim, 0.005);
      dekat(m.beban_persiapan, 1_559_295.54, 0.005);
    }
    expect(k.ix.musim_penanggung.length).toBe(3);
  });

  it("LB-4 per lahan, Musim Hujan 2026/27: L1 0, L2 1.166.666,67, L3 333.333,33 (tabel per lahan 18.11)", () => {
    const { hasil, kodeUnit } = hitungSawala();
    const mh = hasil.musim[0];
    const perLahan = (kode: string) => jumlahDari(mh.bagian_sewa_rinci, (r) => (kodeUnit(r.unit_id) === kode ? r.jumlah : 0));
    dekat(perLahan("L1"), 0, 0.5);
    dekat(perLahan("L2"), 1_166_666.67, 0.005);
    dekat(perLahan("L3"), 333_333.33, 0.005);
    // Sewa tanpa lahan tidak ada.
    expect(mh.bagian_sewa_rinci.filter((r) => r.unit_id == null)).toEqual([]);
  });

  it("laba per musim: LB-2, LB-3, LB-4, LB-5, LB-8 (tabel Laba per musim 18.11)", () => {
    const { hasil } = hitungSawala();
    const acuan = [
      { bu: 5_962_002, persiapan: 1_559_295.54, sewa: 1_500_000, laba: -9_021_297.54, umum: 3_198_998.5, tolUmum: 0.05 },
      { bu: 0, persiapan: 1_559_295.54, sewa: 1_500_000, laba: -3_059_295.54, umum: 0, tolUmum: 0.5 },
      { bu: 0, persiapan: 1_559_295.54, sewa: 1_500_000, laba: -3_059_295.54, umum: 0, tolUmum: 0.5 },
    ];
    acuan.forEach((a, i) => {
      const m = hasil.musim[i];
      dekat(m.bu_langsung, a.bu, 0.5);
      dekat(m.beban_persiapan, a.persiapan, 0.005);
      dekat(m.bagian_sewa, a.sewa, 0.5);
      dekat(m.laba_usahatani, a.laba, 0.005);
      dekat(m.biaya_umum_musim, a.umum, a.tolUmum);
    });
    // "Seluruh biaya umum sampai 2 Desember 2026 menjadi beban Musim Hujan 2026/27."
    dekat(hasil.musim[0].biaya_umum_musim, hasil.biaya_umum_total, 1e-6);
    expect(hasil.tak_terbebankan.biaya_umum_tanpa_tujuan).toEqual([]);
    // LB-7 tetap Σ LB-5 − Σ Biaya Umum.
    dekat(hasil.laba_bersih_kebun, jumlahDari(hasil.musim, (m) => m.laba_usahatani) - hasil.biaya_umum_total, 1e-6);
    // Neraca tidak berubah: belum ada musim ditutup, tidak ada sisa yang tak terbebankan.
    expect(hasil.musim.every((m) => !m.ditutup && !m.dari_tutup_buku)).toBe(true);
    expect(hasil.tak_terbebankan.sisa_persiapan).toEqual([]);
    expect(hasil.tak_terbebankan.sisa_sewa).toEqual([]);
    expect(hasil.tak_terbebankan.sewa_tanpa_tahun).toEqual({ transaksi: [], hutang: [] });
  });

  it("jumlah 18.4 tetap: Σ LB-3 + Σ LB-4 Sawala hanya memindah, total beban persiapan lahan sewa habis setahun", () => {
    const { hasil } = hitungSawala();
    // Lahan sewa: dasar habis dalam tiga musim; lahan milik: 3 dari 15 slot.
    const sewa = jumlahDari(hasil.pembagi_persiapan, (p) => (p.kepemilikan === "sewa" ? p.dasar : 0));
    const milik = jumlahDari(hasil.pembagi_persiapan, (p) => (p.kepemilikan === "milik" ? p.dasar : 0));
    dekat(hasil.total.beban_persiapan, sewa + (milik * 3) / 15, 1e-6);
    dekat(hasil.total.bagian_sewa, 4_500_000, 0.5);
  });
});
