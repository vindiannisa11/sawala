/**
 * Uji kecocokan keluarga PL biaya (ATURAN §13.2, §13.3, §13.5, §13.6) dengan workbook Excel.
 *
 * - Mode setia: bacaWorkbook → hitungAnggaran → hitungBiayaUnit, kartuUnit (lahan terpilih Analisis Lahan!C123)
 *   dengan { hariIni: 2026-12-02, setia: true }; SETIAP sel PETA_SEL kode PL-9, PL-10, PL-11, PL-12, PL-13, PL-14,
 *   PL-15, PL-16, PL-17, PL-18, PL-19, PL-28, PL-29, PL-30, PL-31 dibandingkan dengan nilai tersimpan Excel.
 *   PL-33 tidak punya sel Excel (aturan baru); diuji lewat angka ATURAN 18.11 di bawah dan di uji/hitung.
 * - Aturan Sawala: andaianSawala(data) dengan setia: false. 18.11 memberi angka PL-33 Musim Hujan per lahan (rencana
 *   BU musim, realisasi langsung + bersama, Σ maks per sub kategori); yang lain "sama dengan 18.1 sampai 18.10",
 *   sehingga tabel 18.9 (PL-9 sampai PL-19 dan kartu lahan L2) juga diperiksa.
 *
 * PL biaya bergantung pada AG saja (tingkat 2). Keluarga lain bisa masih berupa rintisan, sehingga uji memanggil
 * hitungAnggaran lalu hitungBiayaUnit dan kartuUnit langsung atas buatKonteksHitung; hasilnya sama dengan
 * HasilHitungInti.biaya_unit dari hitungInti.
 *
 * Sel teks judul (kode lahan, nama kategori, sub kategori, musim, jenis biaya) disusun di sini dari data dan urutan
 * keluaran mesin. K81 (kontrol bagian D) membandingkan Σ PL-13 dengan Σ transaksi BU (TX-3) dari indeks.
 * Tidak ada angka kebun di sini selain angka yang sudah diterbitkan di ATURAN 18.9 dan 18.11.
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  buatKonteksHitung,
  hitungAnggaran,
  hitungBiayaUnit,
  kartuUnit,
  type DataHitung,
  type HasilBiayaUnit,
  type KartuUnit,
  type KonteksHitung,
} from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { MESIN_PL, selMesinPlBiaya } from "./sel/biaya-unit";

const status = periksaAcuan();

// Sisi mesin PETA_SEL untuk kode PL biaya: uji/kecocokan/sel/biaya-unit.ts (dipakai juga oleh laporan.test.ts).
const selMesin = selMesinPlBiaya;

describe("workbook acuan (PL biaya)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan PL biaya dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let baca: HasilBaca;
  let k: KonteksHitung;
  let hasil: HasilBiayaUnit;
  let kartu: KartuUnit;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    baca = await bacaWorkbook(status.jalur);
    k = buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    const anggaran = hitungAnggaran(k);
    hasil = hitungBiayaUnit(k, { anggaran });
    const terpilih = baca.mentah.lahan_terpilih_kartu;
    if (!terpilih) throw new Error("Analisis Lahan!C123 tidak menunjuk lahan.");
    kartu = kartuUnit(k, { anggaran, biaya_unit: hasil }, terpilih);
  });

  it("setiap sel PL-9 … PL-19 dan PL-28 … PL-31 sama dengan Excel", () => {
    const mesin = selMesin(k, hasil, kartu);
    const sel = uraiPeta().filter((x) => x.kode in MESIN_PL);
    const beda: string[] = [];
    for (const x of sel) {
      const a = acuan.get(kunciSel(x.tab, x.sel))!.nilai;
      const b = mesin.get(kunciSel(x.tab, x.sel));
      if (!b) beda.push(`${x.kode} ${x.tab}!${x.sel}: mesin tidak memberi nilai (Excel ${JSON.stringify(a)})`);
      else if (!samaDenganAcuan(a, b, x)) beda.push(`${x.kode} ${x.tab}!${x.sel}: Excel ${JSON.stringify(a)}, mesin ${JSON.stringify(b)}`);
    }
    expect(beda).toEqual([]);
    expect(new Set(sel.map((x) => x.kode))).toEqual(new Set(Object.keys(MESIN_PL)));
    const perKode = Object.fromEntries(Object.keys(MESIN_PL).map((c) => [c, sel.filter((x) => x.kode === c).length]));
    expect(perKode).toEqual(JUMLAH_SEL);
  });

  it("lahan kartu adalah lahan ke-2 (AL M123) dan kontrol bagian C (AL C69) seimbang", () => {
    expect(hasil.unit[1].unit_id).toBe(baca.mentah.lahan_terpilih_kartu);
    const totalTx = k.ix.transaksi.reduce((a, t) => a + t.nilai, 0);
    const totalPl9 = hasil.unit.reduce((a, u) => a + u.total_semua_kategori, 0) + hasil.umum.total + hasil.belum_ditentukan.total;
    expect(Math.abs(totalTx - totalPl9)).toBeLessThan(1);
  });

  it("setia dan Sawala sama pada data workbook (tidak ada harga satuan kosong)", () => {
    const k2 = buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const a2 = hitungAnggaran(k2);
    const h2 = hitungBiayaUnit(k2, { anggaran: a2 });
    expect(h2.unit).toEqual(hasil.unit);
    expect(kartuUnit(k2, { anggaran: a2, biaya_unit: h2 }, kartu.unit_id)).toEqual(kartu);
  });
});

/** Banyaknya sel peta per kode (agar penyusutan peta terlihat). */
const JUMLAH_SEL: Record<string, number> = {
  "PL-9": 104,
  "PL-10": 6,
  "PL-11": 53,
  "PL-12": 6,
  "PL-13": 19,
  "PL-14": 13,
  "PL-15": 7,
  "PL-16": 13,
  "PL-17": 6,
  "PL-18": 24,
  "PL-19": 6,
  "PL-28": 27,
  "PL-29": 42,
  "PL-30": 42,
  "PL-31": 1,
};

// ---------------------------------------------------------------------------
// Aturan Sawala (andaian 18.11) dibandingkan dengan angka ATURAN 18.11 dan 18.9
// ---------------------------------------------------------------------------

describe.skipIf(!status.ada)("PL biaya menurut aturan Sawala (ATURAN 18.11 dan 18.9)", () => {
  let data: DataHitung;
  let h: HasilBiayaUnit;
  let kartu: KartuUnit;
  let terpilih: string;
  beforeAll(async () => {
    const baca = await bacaWorkbook(status.jalur);
    data = andaianSawala(baca.data).inti;
    const k = buatKonteksHitung(data, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const anggaran = hitungAnggaran(k);
    h = hitungBiayaUnit(k, { anggaran });
    terpilih = baca.mentah.lahan_terpilih_kartu!;
    kartu = kartuUnit(k, { anggaran, biaya_unit: h }, terpilih);
  });

  /** Toleransi setengah digit terakhir yang ditampilkan. */
  const dekat = (a: number, b: number, tol: number, pesan = "") => expect(Math.abs(a - b), `${pesan} ${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
  const kodeUnit = (id: string) => data.unit.find((u) => u.id === id)!.kode;

  it("PL-33 Musim Hujan per lahan (18.11): rencana BU musim, realisasi langsung + bersama, Σ maks per sub kategori", () => {
    const s = data.pengaturan.siklus_berjalan_id!;
    const harap: Record<string, [number, number, number]> = {
      L1: [6_145_170, 656_443.08, 6_145_170],
      L2: [7_619_550, 4_449_498.46, 7_749_552],
      L3: [6_145_140, 856_060.46, 6_145_140],
    };
    const baris = h.rencana_realisasi_musim.filter((b) => b.siklus_id === s);
    expect(new Set(baris.map((b) => kodeUnit(b.unit_id)))).toEqual(new Set(Object.keys(harap)));
    for (const [kode, [rencana, realisasi, maks]] of Object.entries(harap)) {
      const b = baris.filter((x) => kodeUnit(x.unit_id) === kode);
      dekat(b.reduce((a, x) => a + x.rencana, 0), rencana, 0.5, `${kode} rencana`);
      dekat(b.reduce((a, x) => a + x.realisasi, 0), realisasi, 0.005, `${kode} realisasi`);
      dekat(b.reduce((a, x) => a + Math.max(x.rencana, x.realisasi), 0), maks, 0.5, `${kode} Σ maks`);
      expect(b.every((x) => x.pos_belum_diketahui === 0), `${kode} tanpa pos belum diketahui`).toBe(true);
    }
    // "Di L2, sub kategori Penanaman sudah melewati rencana (830.002 dari 700.000)."
    const lewat = baris.filter((x) => kodeUnit(x.unit_id) === "L2" && x.status === "melebihi");
    expect(lewat.map((x) => data.sub_kategori.find((sk) => sk.id === x.sub_kategori_id)!.nama)).toEqual(["Penanaman"]);
    dekat(lewat[0].realisasi, 830_002, 0.5);
    dekat(lewat[0].rencana, 700_000, 0.5);
  });

  it("PL-9 sampai PL-19 per lahan sama dengan 18.9", () => {
    const harap: Record<string, number[]> = {
      // PL-9, PL-11, PL-12, PL-13, PL-14 langsung, PL-14 bersama, PL-15, PL-16, PL-17
      L1: [28_700_000, 3_100_000, 784_084.79, 3_884_084.79, 500_000, 774_663.46, 25_100_000, 8_645_170, 0],
      L2: [8_902_002, 8_902_002, 1_012_287.44, 9_914_289.44, 0, 1_000_124.1, 0, 11_119_550, 1],
      L3: [3_289_999, 3_140_000, 783_627.78, 3_923_627.78, 149_999, 774_211.94, 0, 7_145_140, 1],
    };
    const status: Record<string, string> = { L1: "dalam_rencana", L2: "rencana_belum_lengkap", L3: "rencana_belum_lengkap" };
    expect(h.unit.map((u) => kodeUnit(u.unit_id))).toEqual(["L1", "L2", "L3"]);
    for (const u of h.unit) {
      const x = harap[kodeUnit(u.unit_id)];
      const tol = [0.5, 0.5, 0.005, 0.005, 0.5, 0.005, 0.5, 0.5, 0];
      const y = [
        u.total_semua_kategori,
        u.bu_langsung,
        u.bu_bersama,
        u.bu_total,
        u.biaya_umum_langsung,
        u.biaya_umum_bersama,
        u.investasi_langsung,
        u.rencana_bu,
        u.pos_belum_diketahui,
      ];
      y.forEach((v, i) => dekat(v, x[i], tol[i], `${kodeUnit(u.unit_id)} [${i}]`));
      expect(u.status).toBe(status[kodeUnit(u.unit_id)]);
    }
    // "Transaksi berlahan Umum berjumlah 10.032.999,5."
    dekat(h.umum.total, 10_032_999.5, 0.05);
  });

  it("kartu lahan L2 (PL-28, PL-29, PL-30, PL-31) sama dengan 18.9", () => {
    expect(kodeUnit(terpilih)).toBe("L2");
    const harap: [string, number | null, number, number, string][] = [
      ["Penyiapan Lahan", null, 1_800_000, 78_471.89, "rencana_belum_lengkap"],
      ["Penanaman", 700_000, 830_002, 0, "melebihi"],
      ["Pemupukan", 700_000, 0, 0, "belum_terealisasi"],
      ["Penyemprotan Hama & Pupuk Daun", 200_000, 0, 0, "belum_terealisasi"],
      ["Penyemprotan Gulma", 200_000, 0, 0, "belum_terealisasi"],
      ["Panen", 0, 0, 0, "nihil"],
      ["Tenaga Kerja Lainnya", 0, 0, 0, "nihil"],
      ["Benih", 3_520_000, 2_530_000, 0, "dalam_rencana"],
      ["Pupuk & Pembenah Tanah", 1_640_100, 50_000, 847_496.46, "dalam_rencana"],
      ["Pestisida", 269_450, 192_000, 0, "dalam_rencana"],
      ["Herbisida", 390_000, 0, 86_319.08, "dalam_rencana"],
      ["Bahan Lain", 0, 0, 0, "nihil"],
      ["Sewa Lahan", 3_500_000, 3_500_000, 0, "sesuai"],
    ];
    const nama = new Map(data.sub_kategori.map((s) => [s.id, s.nama]));
    expect(kartu.baris.map((b) => nama.get(b.sub_kategori_id))).toEqual(harap.map((x) => x[0]));
    kartu.baris.forEach((b, i) => {
      const [n, rencana, langsung, bersama, st] = harap[i];
      if (rencana == null) expect(b.rencana, n).toBeNull();
      else dekat(b.rencana!, rencana, 0.5, n);
      dekat(b.langsung, langsung, 0.5, n);
      dekat(b.bersama, bersama, 0.005, n);
      dekat(b.total, langsung + bersama, 0.01, n);
      expect(b.status, n).toBe(st);
    });
    dekat(kartu.jumlah.rencana, 11_119_550, 0.5);
    dekat(kartu.jumlah.langsung, 8_902_002, 0.5);
    dekat(kartu.jumlah.bersama, 1_012_287.44, 0.005);
    dekat(kartu.jumlah.total, 9_914_289.44, 0.005);
    expect(kartu.jumlah.pos_belum_diketahui).toBe(1);
    expect(kartu.kontrol).toBe("ok");
  });
});
