/**
 * Uji kecocokan keluarga SR (sorotan dan peringatan, ATURAN §16.2) dengan workbook acuan, dan aturan Sawala
 * (ATURAN 18.10, 18.11, 19 no. 1).
 *
 * Paritas: bacaWorkbook → hitungInti dengan { hariIni: 2026-12-02, setia: true } → setiap sel PETA_SEL berkode SR dan
 * SR-n (Dashboard B4, B15:J24) dibandingkan lewat samaDenganAcuan. Sisi mesin ada di peta keluarga SR di berkas ini
 * (peta-sel.ts tidak diubah). Kalimat kolom Keterangan (J15:J24) dan baris ringkasan disusun di sini dari angka mesin,
 * mengikuti rumus Excel; nama pihak, lahan, bahan, dan satuan diambil dari data yang dibaca dari workbook.
 *
 * SR-10 mode setia: Excel menghitung sel "?" di Transaksi A:O. DataHitung tidak membawa sel "?" untuk kolom angka
 * (pembaca mengubah "?" dan sel kosong menjadi null), jadi mesin menghitung sel yang pasti "?" (lahan 'belum', nilai
 * tidak diketahui). Uji di bawah memeriksa langsung bahwa Transaksi A:O di workbook tidak memuat "?", sehingga
 * batasan pembaca ini tidak memengaruhi angka acuan.
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; tidak ada angka kebun di berkas ini selain yang sudah diterbitkan
 * di ATURAN-HITUNG 18.10 dan 19 no. 1 (untuk uji aturan Sawala).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { hitungInti, teksRingkasanSorotan, type DataHitung, type HasilHitungInti } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import type { NilaiSel } from "../excel/buku";
import { KODE_BARIS, nilaiMesinSr, sr } from "./sel/sorotan";

const status = periksaAcuan();

// Sisi mesin per sel SR: uji/kecocokan/sel/sorotan.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = (sel: string, h: HasilHitungInti, d: DataHitung): NilaiSel | null => nilaiMesinSr(sel, h, d, HARI_INI_WORKBOOK);

// ---------------------------------------------------------------------------
// Uji
// ---------------------------------------------------------------------------

const SEL_SR = uraiPeta(PETA_SEL.filter((k) => /^SR(-\d+)?$/.test(k.kode)));

describe("workbook acuan (SR)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel SR (statis)", () => {
  it("memuat 41 sel: ringkasan SR dan empat kolom untuk SR-1 sampai SR-10", () => {
    expect(SEL_SR.length).toBe(41);
    const kode = ["SR", ...Object.values(KODE_BARIS)];
    expect(new Set(SEL_SR.map((s) => s.kode))).toEqual(new Set(kode));
    for (const k of Object.values(KODE_BARIS)) expect(SEL_SR.filter((s) => s.kode === k).length, k).toBe(4);
  });
});

describe.skipIf(!status.ada)("kecocokan SR dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let baca: HasilBaca;
  let h: HasilHitungInti;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    baca = await bacaWorkbook(status.jalur);
    h = hitungInti(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
  });

  it("setiap sel SR dan SR-1 sampai SR-10 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    let cocok = 0;
    for (const s of SEL_SR) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = s.tab === "Dashboard" ? nilaiMesin(s.sel, h, baca.data.inti) : null;
      if (!m) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: belum dipetakan ke mesin`);
        continue;
      }
      if (samaDenganAcuan(a.nilai, m, s)) cocok++;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBe(41);
  });

  it("ATURAN 18.10: status sorotan dan ringkasan '6 hal perlu perhatian'", () => {
    expect(h.sorotan.sorotan.map((s) => `${s.kode} ${s.status}`)).toEqual([
      "SR-1 ok",
      "SR-2 perhatian",
      "SR-3 ok",
      "SR-4 perhatian",
      "SR-5 perhatian",
      "SR-6 perhatian",
      "SR-7 perhatian",
      "SR-8 ok",
      "SR-9 perhatian",
      "SR-10 ok",
    ]);
    expect(sr(h, "SR-5").hitungan).toEqual({ melebihi: 2, tidak_dianggarkan: 5, pos_belum_diketahui: 1 });
    expect(teksRingkasanSorotan(h.sorotan.ringkasan)).toBe("6 hal perlu perhatian");
  });

  it("SR-10 mode setia: Transaksi A:O tidak memuat sel '?' (batasan pembaca tidak berpengaruh)", () => {
    let tanya = 0;
    const kolom = "ABCDEFGHIJKLMNO".split("");
    for (let r = 2; r <= 1006; r++) {
      for (const c of kolom) {
        const n = baca.mentah.sel("Transaksi", `${c}${r}`);
        if (n.t === "teks" && n.v.trim() === "?") tanya++;
      }
    }
    expect(tanya).toBe(0);
    expect(sr(h, "SR-10").nilai).toBe(tanya);
  });
});

describe.skipIf(!status.ada)("SR menurut aturan Sawala (ATURAN 18.11 → 18.10, 19 no. 1)", () => {
  // 18.11 tidak menyebut sorotan, jadi status 18.10 berlaku, dengan satu akibat dari 19 no. 1: semua bahan dipantau
  // dan "Isi kemasan belum diketahui" ikut disorot, sehingga Marshal 25DS muncul di SR-6 (statusnya tetap PERHATIAN
  // karena ST-4 memeriksa isi kemasan lebih dulu daripada sisa minus).
  it("andaianSawala, setia: false: status 18.10, SR-6 memuat Roundup dan Marshal 25DS, '6 hal perlu perhatian'", async () => {
    const b = await bacaWorkbook(status.jalur);
    const d = andaianSawala(b.data).inti;
    const h = hitungInti(d, { hariIni: HARI_INI_WORKBOOK, setia: false });
    expect(h.sorotan.sorotan.map((s) => `${s.kode} ${s.status}`)).toEqual([
      "SR-1 ok",
      "SR-2 perhatian",
      "SR-3 ok",
      "SR-4 perhatian",
      "SR-5 perhatian",
      "SR-6 perhatian",
      "SR-7 perhatian",
      "SR-8 ok",
      "SR-9 perhatian",
      "SR-10 ok",
    ]);
    const nama = sr(h, "SR-6").rincian.map((id) => d.bahan.find((x) => x.id === id)?.nama);
    expect(nama).toEqual(["Roundup", "Marshal 25DS"]);
    expect(sr(h, "SR-6").hitungan).toMatchObject({ minus: 0, menipis: 1, isi_kemasan_kosong: 1 });
    expect(sr(h, "SR-5").hitungan).toEqual({ melebihi: 2, tidak_dianggarkan: 5, pos_belum_diketahui: 1 });
    const lahan = sr(h, "SR-7").rincian.map((id) => d.unit.find((u) => u.id === id)?.kode);
    expect(lahan).toEqual(["L1", "L3"]);
    expect(sr(h, "SR-10")).toMatchObject({ status: "ok", nilai: 0, pendukung: 0 });
    expect(teksRingkasanSorotan(h.sorotan.ringkasan)).toBe("6 hal perlu perhatian");
  });
});
