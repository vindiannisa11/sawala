/**
 * Uji kecocokan PL-32 perkiraan biaya akhir musim per lahan (ATURAN §13.6) dengan workbook Excel.
 *
 * PL-32 adalah aturan baru: tidak ada sel Excel yang menghitungnya. Di mode setia, modul memakai PL-23 sebagai
 * pengganti PL-32 (ATURAN 13.4 Mode setia), sehingga KL-2 (Dash F87) bukan sel PL-32. Karena itu:
 * - Mode setia (bacaWorkbook, { hariIni: 2026-12-02, setia: true }): uji memastikan PETA_SEL memang tidak punya sel
 *   PL-32 (siapa pun yang kelak menambahkannya harus memetakannya di sini), lalu memeriksa kesamaan susunan:
 *   Σ PL-32 lahan = Σ maks per sub kategori + LB-3 + LB-4 musim berjalan (rincian setia tanpa lahan terbagi habis
 *   menurut porsi luas). Tidak ada angka setia yang belum diterbitkan ditulis di sini.
 * - Aturan Sawala: andaianSawala(data) dengan setia: false dibandingkan dengan angka ATURAN 18.11 "Per lahan, Musim
 *   Hujan 2026/27" (toleransi setengah digit terakhir yang ditampilkan), termasuk KL-2 = Σ PL-32.
 *
 * PL-32 bergantung pada AG, PL-33, HT, dan LB. Keluarga lain bisa masih berupa rintisan, sehingga uji memanggil
 * hitungAnggaran, hitungBiayaUnit, hitungHutang, hitungLaba, lalu hitungPerkiraanBiaya langsung atas
 * buatKonteksHitung; hasilnya sama dengan HasilHitungInti.perkiraan_biaya dari hitungInti.
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  buatKonteksHitung,
  hitungAnggaran,
  hitungBiayaUnit,
  hitungHutang,
  hitungLaba,
  hitungPerkiraanBiaya,
  type DataHitung,
  type HasilLaba,
  type HasilPerkiraanBiaya,
} from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { uraiPeta } from "../excel/peta-sel";

const status = periksaAcuan();

function jalankan(data: DataHitung, setia: boolean): { h: HasilPerkiraanBiaya; laba: HasilLaba } {
  const k = buatKonteksHitung(data, { hariIni: HARI_INI_WORKBOOK, setia });
  const anggaran = hitungAnggaran(k);
  const biaya_unit = hitungBiayaUnit(k, { anggaran });
  const laba = hitungLaba(k, { hutang: hitungHutang(k) });
  return { h: hitungPerkiraanBiaya(k, { anggaran, laba, biaya_unit }), laba };
}

/** Toleransi setengah digit terakhir yang ditampilkan. */
const dekat = (a: number, b: number, tol: number, pesan = "") => expect(Math.abs(a - b), `${pesan} ${a} ≈ ${b}`).toBeLessThanOrEqual(tol);

describe("workbook acuan (PL-32)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("PL-32 mode setia atas data workbook", () => {
  let data: DataHitung;
  let h: HasilPerkiraanBiaya;
  let laba: HasilLaba;
  beforeAll(async () => {
    data = (await bacaWorkbook(status.jalur)).data.inti;
    ({ h, laba } = jalankan(data, true));
  }, 120_000);

  it("PETA_SEL tidak punya sel PL-32 (aturan baru; KL-2 setia memakai PL-23)", () => {
    expect(uraiPeta().filter((s) => s.kode === "PL-32")).toEqual([]);
  });

  it("PL-32 setia: musim berjalan, semua lahan ikut, Σ PL-32 = Σ maks + LB-3 + LB-4 musim berjalan", () => {
    const s = data.pengaturan.siklus_berjalan_id;
    expect(h.siklus_id).toBe(s);
    const aktif = data.unit.filter((u) => u.aktif).map((u) => u.id);
    expect(h.unit.filter((u) => u.ikut).map((u) => u.unit_id)).toEqual(aktif);
    const m = laba.musim.find((x) => x.siklus_id === s)!;
    const jumlah = (f: (u: HasilPerkiraanBiaya["unit"][number]) => number) => h.unit.reduce((a, u) => a + f(u), 0);
    dekat(jumlah((u) => u.beban_persiapan), m.beban_persiapan, 0.005, "LB-3");
    dekat(jumlah((u) => u.bagian_sewa), m.bagian_sewa, 0.005, "LB-4");
    dekat(jumlah((u) => u.perkiraan_biaya_akhir), jumlah((u) => u.bu_perkiraan) + m.beban_persiapan + m.bagian_sewa, 0.005, "PL-32");
    for (const u of h.unit) {
      dekat(u.bu_perkiraan, u.per_sub_kategori.reduce((a, x) => a + Math.max(x.rencana, x.realisasi), 0), 1e-6, u.unit_id);
    }
  });
});

describe.skipIf(!status.ada)("PL-32 menurut aturan Sawala (ATURAN 18.11)", () => {
  let data: DataHitung;
  let h: HasilPerkiraanBiaya;
  beforeAll(async () => {
    data = andaianSawala((await bacaWorkbook(status.jalur)).data).inti;
    ({ h } = jalankan(data, false));
  }, 120_000);

  const kodeUnit = (id: string) => data.unit.find((u) => u.id === id)!.kode;
  const lahan = (kode: string) => {
    const u = h.unit.find((x) => kodeUnit(x.unit_id) === kode);
    if (!u) throw new Error(`lahan ${kode} tidak ada di hasil PL-32`);
    return u;
  };

  it("musim berjalan, tiga lahan yang ikut, tanpa pos belum diketahui", () => {
    expect(h.siklus_id).toBe(data.pengaturan.siklus_berjalan_id);
    expect(h.unit.map((u) => [kodeUnit(u.unit_id), u.ikut])).toEqual([
      ["L1", true],
      ["L2", true],
      ["L3", true],
    ]);
    for (const u of h.unit) expect(u.pos_belum_diketahui, kodeUnit(u.unit_id)).toBe(0);
  });

  it("PL-32 per lahan Musim Hujan 2026/27 sama dengan 18.11", () => {
    // [Σ maks(rencana, realisasi), LB-3, LB-4, PL-32]
    const harap: Record<string, [number, number, number, number]> = {
      L1: [6_145_170, 215_176.11, 0, 6_360_346.11],
      L2: [7_749_552, 654_930.33, 1_166_666.67, 9_571_148.99],
      L3: [6_145_140, 689_189.1, 333_333.33, 7_167_662.44],
    };
    for (const [kode, [maks, lb3, lb4, pl32]] of Object.entries(harap)) {
      const u = lahan(kode);
      dekat(u.bu_perkiraan, maks, 0.5, `${kode} Σ maks`);
      dekat(u.beban_persiapan, lb3, 0.005, `${kode} LB-3`);
      dekat(u.bagian_sewa, lb4, 0.005, `${kode} LB-4`);
      dekat(u.perkiraan_biaya_akhir, pl32, 0.005, `${kode} PL-32`);
    }
  });

  it("18.11: di L2 Penanaman melewati rencana (830.002 dari 700.000), perkiraannya naik 130.002", () => {
    const nama = (id: string) => data.sub_kategori.find((s) => s.id === id)!.nama;
    const lewat = lahan("L2").per_sub_kategori.filter((x) => x.realisasi > x.rencana);
    expect(lewat.map((x) => nama(x.sub_kategori_id))).toEqual(["Penanaman"]);
    dekat(lewat[0].perkiraan, 830_002, 0.5);
    dekat(lewat[0].perkiraan - lewat[0].rencana, 130_002, 0.5);
    // Lahan lain: tidak ada sub kategori yang melewati rencana, sehingga Σ maks = rencana BU musim (PL-20 18.11).
    for (const kode of ["L1", "L3"]) {
      expect(lahan(kode).per_sub_kategori.every((x) => x.perkiraan === x.rencana), kode).toBe(true);
    }
  });

  it("KL-2 18.11 = Σ PL-32 lahan yang ikut = 23.099.157,54", () => {
    const kl2 = h.unit.filter((u) => u.ikut).reduce((a, u) => a + u.perkiraan_biaya_akhir, 0);
    dekat(kl2, 23_099_157.54, 0.005, "KL-2");
  });
});
