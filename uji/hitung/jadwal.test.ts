/**
 * Uji keluarga TL (timeline, jadwal 14 hari, belanja bahan; ATURAN §14) dengan data kecil buatan tangan:
 * TL-1, TL-2, TL-3, TL-4, TL-5, TL-6, TL-7, TL-8, cabang mode setia dan Sawala, serta kasus tepi nilai kosong,
 * kemasan tanpa isi, batas jendela 14 hari, pergantian tahun, dan sisa stok negatif.
 *
 * Jenis kerja dibedakan lewat cara_hok dan patokan (mirip isi awal: per tangki tanpa patokan tangki, per tangki dengan
 * patokan tangki per 1.000 m², per luas), tidak lewat nama.
 */
import { describe, it, expect } from "vitest";
import { buatKonteksHitung, type BahanHitung, type DataHitung, type HasilStok, type UnitHitung } from "@/inti/hitung";
import { hitungJadwal } from "@/modul/tanaman/hitung/jadwal";
import { masukanIntiTanaman } from "@/modul/tanaman/hitung";
import type { DataTanaman, JenisKerjaHitung, TanamHitung, TimelineHitung } from "@/modul/tanaman/hitung/jenis";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";

const unit = (id: string, urutan: number, ukuran: number | null, aktif = true): UnitHitung => ({
  id,
  kode: id,
  nama: null,
  kepemilikan: "sewa",
  ukuran,
  aktif,
  urutan,
});

const bahan = (id: string, urutan: number, o: Partial<BahanHitung> = {}): BahanHitung => ({
  id,
  nama: `Bahan ${id}`,
  satuan_pakai_id: "sp",
  kemasan_beli_id: "sk",
  isi_per_kemasan: 500,
  batas_menipis: null,
  stok_awal: 0,
  urutan,
  aktif: true,
  ...o,
});

const jk = (id: string, cara_hok: JenisKerjaHitung["cara_hok"], o: Partial<JenisKerjaHitung> = {}): JenisKerjaHitung => ({
  id,
  nama: `Kerja ${id}`,
  cara_hok,
  tangki_per_orang_per_hok: null,
  tangki_per_1000: null,
  hok_per_1000: null,
  urutan: 1,
  aktif: true,
  ...o,
});

/** kA: per tangki tanpa patokan tangki; kB: per tangki dengan patokan tangki 5; kC: per luas; kD: tidak dihitung. */
const JENIS_KERJA = [
  jk("kA", "per_tangki", { tangki_per_orang_per_hok: 4 }),
  jk("kB", "per_tangki", { tangki_per_orang_per_hok: 2, tangki_per_1000: 5 }),
  jk("kC", "per_luas", { hok_per_1000: 1.5 }),
  jk("kD", "tidak_dihitung"),
];

let nomor = 0;
const baris = (o: Partial<TimelineHitung> = {}): TimelineHitung => ({
  id: `tl${++nomor}`,
  siklus_id: "s1",
  urutan: nomor,
  hst: 0,
  fase_id: null,
  kegiatan: null,
  bahan_id: null,
  dosis_per_1000: null,
  satuan_dosis: "pakai",
  tangki_per_1000: null,
  jenis_kerja_id: null,
  ...o,
});

const tanam = (unit_id: string, tanggal_tanam: string | null, siklus_id = "s1"): TanamHitung => ({
  id: `tn-${siklus_id}-${unit_id}`,
  siklus_id,
  unit_id,
  tanggal_tanam,
  tanggal_keluar_rambut: null,
});

/** L1 2.000 m², L2 3.000 m² (luas total 5.000); L3 tidak aktif. Ditanam 20 dan 25 November 2026. */
function dasar(o: { data?: Partial<DataHitung>; tanaman?: Partial<DataTanaman> } = {}) {
  const data = dataHitungUji({
    unit: [unit("L1", 1, 2000), unit("L2", 2, 3000), unit("L3", 3, 1000, false)],
    bahan: [bahan("b1", 1), bahan("b2", 2), bahan("b3", 3, { isi_per_kemasan: null })],
    ...o.data,
  });
  const d: DataTanaman = {
    tanam: [tanam("L1", "2026-11-20"), tanam("L2", "2026-11-25"), tanam("L3", "2026-11-20")],
    parameter_tanam: [],
    fase_tanam: [],
    jenis_kerja: JENIS_KERJA,
    timeline: [],
    ...o.tanaman,
  };
  data.masukan_modul = masukanIntiTanaman(d, data);
  return { data, d };
}

const stokKosong = (data: DataHitung, sisa: Record<string, number> = {}): { stok: HasilStok } => ({
  stok: {
    bahan: data.bahan.map((b) => ({
      bahan_id: b.id,
      dibeli: 0,
      dipakai: 0,
      sisa: sisa[b.id] ?? 0,
      status: "belum_dibeli" as const,
      kemasan_tanpa_isi: false,
    })),
    pemakaian_per_unit: [],
  },
});

function hitung(o: Parameters<typeof dasar>[0] = {}, opsi: Parameters<typeof opsiUji>[0] = {}, sisa: Record<string, number> = {}) {
  const { data, d } = dasar(o);
  return hitungJadwal(buatKonteksHitung(data, opsiUji(opsi)), d, stokKosong(data, sisa));
}

describe("TL-1 tanggal kegiatan per lahan", () => {
  it("tanggal tanam lahan + HST; lahan tidak aktif tidak ikut; urutan lahan", () => {
    const h = hitung({ tanaman: { timeline: [baris({ hst: 10 }), baris({ hst: -3 })] } });
    expect(h.siklus_id).toBe("s1");
    expect(h.baris[0].tanggal).toEqual([
      { unit_id: "L1", tanggal: "2026-11-30" },
      { unit_id: "L2", tanggal: "2026-12-05" },
    ]);
    expect(h.baris[1].tanggal.map((x) => x.tanggal)).toEqual(["2026-11-17", "2026-11-22"]);
  });

  it("belum diketahui bila tanggal tanam atau HST kosong; HST pecahan dibulatkan ke bawah", () => {
    const h = hitung({
      tanaman: { tanam: [tanam("L1", null), tanam("L2", "2026-11-25")], timeline: [baris({ hst: null }), baris({ hst: 7.9 })] },
    });
    expect(h.baris[0].tanggal.map((x) => x.tanggal)).toEqual([null, null]);
    expect(h.baris[1].tanggal.map((x) => x.tanggal)).toEqual([null, "2026-12-02"]);
  });

  it("hanya lahan yang ikut musim; tanggal tanam musim lain tidak dipakai (ATURAN 19 no. 6)", () => {
    const h = hitung({
      tanaman: { tanam: [tanam("L2", "2026-11-25"), tanam("L1", "2026-05-01", "s0")], timeline: [baris({ hst: 1 })] },
    });
    expect(h.baris[0].tanggal).toEqual([{ unit_id: "L2", tanggal: "2026-11-26" }]);
  });

  it("musim tanpa baris tanam: semua lahan aktif ikut, tanpa tanggal", () => {
    const h = hitung({ tanaman: { tanam: [], timeline: [baris({ hst: 1 })] } });
    expect(h.baris[0].tanggal).toEqual([
      { unit_id: "L1", tanggal: null },
      { unit_id: "L2", tanggal: null },
    ]);
  });

  it("hanya timeline musim berjalan, diurutkan menurut urutan baris", () => {
    const h = hitung({
      tanaman: {
        timeline: [baris({ id: "x2", urutan: 2 }), baris({ id: "lain", siklus_id: "s9", urutan: 0 }), baris({ id: "x1", urutan: 1 })],
      },
    });
    expect(h.baris.map((b) => b.timeline_id)).toEqual(["x1", "x2"]);
  });

  it("tanpa musim berjalan: timeline dan jadwal kosong, daftar belanja tetap memuat semua bahan", () => {
    const { data, d } = dasar({ tanaman: { timeline: [baris({ hst: 10, bahan_id: "b1", dosis_per_1000: 1 })] } });
    data.pengaturan = { ...data.pengaturan, siklus_berjalan_id: null };
    const h = hitungJadwal(buatKonteksHitung(data, opsiUji()), d, stokKosong(data, { b2: -5 }));
    expect(h).toMatchObject({ siklus_id: null, baris: [], jadwal: [] });
    expect(h.butuh_bahan.map((b) => [b.bahan_id, b.butuh, b.kurang])).toEqual([
      ["b1", 0, 0],
      ["b2", 0, 5],
      ["b3", 0, 0],
    ]);
  });

  it("mode setia: lahan aktif tanpa luas tidak ikut (slot Excel kosong); Sawala: ikut dengan tanggal", () => {
    const o = {
      data: { unit: [unit("L1", 1, 2000), unit("L2", 2, null)] },
      tanaman: { timeline: [baris({ hst: 14, bahan_id: "b1", dosis_per_1000: 2, jenis_kerja_id: "kC" })] },
    };
    const sawala = hitung(o);
    expect(sawala.baris[0].tanggal.map((x) => x.unit_id)).toEqual(["L1", "L2"]);
    expect(sawala.jadwal.find((e) => e.unit_id === "L2")).toMatchObject({ tanggal: "2026-12-09", kebutuhan_bahan: null, hok: null });
    expect(sawala.butuh_bahan[0]).toMatchObject({ butuh: 4, belum_diketahui: 1 });
    const setia = hitung(o, { setia: true });
    expect(setia.baris[0].tanggal.map((x) => x.unit_id)).toEqual(["L1"]);
    expect(setia.jadwal.map((e) => e.unit_id)).toEqual(["L1"]);
    expect(setia.butuh_bahan[0]).toMatchObject({ butuh: 4, belum_diketahui: 0 });
  });
});

describe("TL-2 kebutuhan total dan TL-3 tangki total", () => {
  it("TL-2 = dosis × luas total ÷ 1.000, dibulatkan 1 desimal; kosong bila dosis kosong", () => {
    const h = hitung({ tanaman: { timeline: [baris({ dosis_per_1000: 3 }), baris({ dosis_per_1000: 0.123 }), baris({ dosis_per_1000: 0.13 }), baris()] } });
    // 3 × 5.000 ÷ 1.000 = 15; 0,123 × 5 = 0,615 → 0,6; 0,13 × 5 = 0,65 → 0,7 (setengah menjauhi nol).
    expect(h.baris.map((b) => b.kebutuhan_total)).toEqual([15, 0.6, 0.7, null]);
  });

  it("luas total = semua lahan aktif (ATURAN §0), walau ada lahan yang tidak ikut musim", () => {
    const h = hitung({ tanaman: { tanam: [tanam("L1", "2026-11-20")], timeline: [baris({ dosis_per_1000: 2 })] } });
    expect(h.baris[0].kebutuhan_total).toBe(10);
  });

  it("TL-3: tangki baris, atau patokan tangki jenis kerja; kosong tanpa keduanya", () => {
    const h = hitung({
      tanaman: {
        timeline: [
          baris({ tangki_per_1000: 2.1, jenis_kerja_id: "kA" }), // 10,5 → 11
          baris({ jenis_kerja_id: "kB" }), // 5.000 ÷ 1.000 × 5 = 25
          baris({ tangki_per_1000: 2, jenis_kerja_id: "kB" }), // angka baris didahulukan: 10
          baris({ jenis_kerja_id: "kA" }), // tanpa patokan tangki
          baris({ tangki_per_1000: 0.4, jenis_kerja_id: "kC" }), // cara hitung tidak berpengaruh: 2
          baris({ tangki_per_1000: 2.4 }), // tanpa jenis kerja: 12
        ],
      },
    });
    expect(h.baris.map((b) => b.tangki_total)).toEqual([11, 25, 10, null, 2, 12]);
  });
});

describe("TL-4 HOK per 1.000 m² dan TL-5 HOK total", () => {
  it("per tangki, per luas, tidak dihitung, tanpa jenis kerja", () => {
    const h = hitung({
      tanaman: {
        timeline: [
          baris({ tangki_per_1000: 3, jenis_kerja_id: "kA" }), // 3 ÷ 4
          baris({ jenis_kerja_id: "kB" }), // patokan 5 ÷ 2
          baris({ tangki_per_1000: 1, jenis_kerja_id: "kB" }), // 1 ÷ 2
          baris({ tangki_per_1000: 9, jenis_kerja_id: "kC" }), // per luas: patokan 1,5 (tangki diabaikan)
          baris({ tangki_per_1000: 3, jenis_kerja_id: "kD" }),
          baris({ tangki_per_1000: 3 }),
        ],
      },
    });
    expect(h.baris.map((b) => b.hok_per_1000)).toEqual([0.75, 2.5, 0.5, 1.5, null, null]);
    expect(h.baris.map((b) => b.hok_belum_diketahui)).toEqual([false, false, false, false, false, false]);
    // TL-5: bulat-atas(TL-4 × 5): 3,75 → 4; 12,5 → 13; 2,5 → 3; 7,5 → 8.
    expect(h.baris.map((b) => b.hok_total)).toEqual([4, 13, 3, 8, null, null]);
  });

  it("belum diketahui bila patokan kosong atau penyebut 0", () => {
    const h = hitung({
      tanaman: {
        jenis_kerja: [
          ...JENIS_KERJA,
          jk("kE", "per_tangki", { tangki_per_orang_per_hok: null, tangki_per_1000: 5 }),
          jk("kF", "per_tangki", { tangki_per_orang_per_hok: 0 }),
          jk("kG", "per_luas"),
        ],
        timeline: [
          baris({ jenis_kerja_id: "kA" }), // tangki kosong dan tanpa patokan tangki
          baris({ tangki_per_1000: 3, jenis_kerja_id: "kE" }),
          baris({ tangki_per_1000: 3, jenis_kerja_id: "kF" }),
          baris({ jenis_kerja_id: "kG" }),
        ],
      },
    });
    expect(h.baris.map((b) => [b.hok_per_1000, b.hok_belum_diketahui, b.hok_total])).toEqual([
      [null, true, null],
      [null, true, null],
      [null, true, null],
      [null, true, null],
    ]);
  });

  it("tidak bergantung pada nama jenis kerja atau bahan", () => {
    const tl = [baris({ hst: 10, jenis_kerja_id: "kB", bahan_id: "b1", dosis_per_1000: 2 }), baris({ hst: 12, jenis_kerja_id: "kC" })];
    const a = hitung({ tanaman: { timeline: tl } });
    const b = hitung({
      data: { bahan: [bahan("b1", 1, { nama: "Nama lain" }), bahan("b2", 2), bahan("b3", 3, { isi_per_kemasan: null })] },
      tanaman: { timeline: tl, jenis_kerja: JENIS_KERJA.map((j, i) => ({ ...j, nama: `Ganti ${i}` })) },
    });
    expect(b).toEqual(a);
  });
});

describe("TL-6 jadwal 14 hari", () => {
  it("jendela hariIni sampai hariIni + 14, kedua ujung termasuk", () => {
    // hariIni 2 Desember: L1 (tanam 20/11) HST 12 = 02/12, HST 26 = 16/12, HST 11 = 01/12, HST 27 = 17/12.
    const h = hitung({ tanaman: { tanam: [tanam("L1", "2026-11-20")], timeline: [11, 12, 26, 27].map((hst) => baris({ hst })) } });
    expect(h.jadwal.map((e) => e.tanggal)).toEqual(["2026-12-02", "2026-12-16"]);
  });

  it("urut menurut tanggal, lalu urutan baris timeline, lalu urutan lahan", () => {
    const h = hitung({
      tanaman: {
        tanam: [tanam("L1", "2026-11-25"), tanam("L2", "2026-11-25")],
        timeline: [baris({ id: "r3", urutan: 3, hst: 8 }), baris({ id: "r1", urutan: 1, hst: 10 }), baris({ id: "r2", urutan: 2, hst: 8 })],
      },
    });
    expect(h.jadwal.map((e) => `${e.tanggal} ${e.timeline_id} ${e.unit_id}`)).toEqual([
      "2026-12-03 r2 L1",
      "2026-12-03 r2 L2",
      "2026-12-03 r3 L1",
      "2026-12-03 r3 L2",
      "2026-12-05 r1 L1",
      "2026-12-05 r1 L2",
    ]);
  });

  it("kebutuhan bahan = dosis × luas lahan ÷ 1.000 (tidak dibulatkan); HOK = TL-4 × luas lahan ÷ 1.000, 1 desimal", () => {
    const h = hitung({
      tanaman: { timeline: [baris({ hst: 14, bahan_id: "b1", dosis_per_1000: 0.333, tangki_per_1000: 3, jenis_kerja_id: "kA" })] },
    });
    // L1 04/12: 0,333 × 2 = 0,666; HOK 0,75 × 2 = 1,5. L2 09/12: 0,333 × 3 = 0,999; HOK 0,75 × 3 = 2,25 → 2,3.
    expect(h.jadwal).toEqual([
      { timeline_id: h.baris[0].timeline_id, unit_id: "L1", tanggal: "2026-12-04", kebutuhan_bahan: expect.closeTo(0.666, 9), hok: 1.5 },
      { timeline_id: h.baris[0].timeline_id, unit_id: "L2", tanggal: "2026-12-09", kebutuhan_bahan: expect.closeTo(0.999, 9), hok: 2.3 },
    ]);
  });

  it("tanpa dosis atau tanpa HOK: kosong; lahan tanpa tanggal tidak terjadwal", () => {
    const h = hitung({ tanaman: { tanam: [tanam("L1", "2026-11-20"), tanam("L2", null)], timeline: [baris({ hst: 15, jenis_kerja_id: "kD" })] } });
    expect(h.jadwal).toEqual([{ timeline_id: h.baris[0].timeline_id, unit_id: "L1", tanggal: "2026-12-05", kebutuhan_bahan: null, hok: null }]);
  });

  it("jendela melewati 31 Desember / 1 Januari", () => {
    const h = hitung(
      { tanaman: { tanam: [tanam("L1", "2026-12-20")], timeline: [4, 5, 19, 20].map((hst) => baris({ hst })) } },
      { hariIni: "2026-12-25" },
    );
    expect(h.jadwal.map((e) => e.tanggal)).toEqual(["2026-12-25", "2027-01-08"]);
  });

  it("tidak dibatasi 12 baris (batas tampilan Excel, ATURAN 19 no. 11)", () => {
    const h = hitung({ tanaman: { timeline: Array.from({ length: 8 }, (_, i) => baris({ hst: 12 + i })) } });
    // L1 (tanam 20/11) HST 12..19 = 02/12..09/12; L2 (tanam 25/11) HST 12..19 = 07/12..14/12; semuanya di jendela.
    expect(h.jadwal.length).toBe(16);
  });
});

describe("TL-7 butuh bahan 14 hari dan TL-8 kurang", () => {
  it("Σ kebutuhan entri jadwal per bahan; dosis per kemasan dikalikan isi per kemasan; baris di luar jendela tidak dihitung", () => {
    const h = hitung(
      {
        tanaman: {
          timeline: [
            baris({ hst: 14, bahan_id: "b1", dosis_per_1000: 10 }), // L1 04/12 = 20, L2 09/12 = 30
            baris({ hst: 1, bahan_id: "b1", dosis_per_1000: 99 }), // di luar jendela
            baris({ hst: 20, bahan_id: "b2", dosis_per_1000: 0.5, satuan_dosis: "kemasan" }), // L1 10/12 = 1 × 500, L2 15/12 = 1,5 × 500
          ],
        },
      },
      {},
      { b1: 30, b2: 2000 },
    );
    expect(h.butuh_bahan).toEqual([
      { bahan_id: "b1", butuh: 50, belum_diketahui: 0, sisa_stok: 30, kurang: 20 },
      { bahan_id: "b2", butuh: 1250, belum_diketahui: 0, sisa_stok: 2000, kurang: 0 },
      { bahan_id: "b3", butuh: 0, belum_diketahui: 0, sisa_stok: 0, kurang: 0 },
    ]);
  });

  it("kemasan tanpa isi dan dosis kosong: dihitung 0 dan dicatat belum diketahui (setia: tetap 0, seperti N(W) Excel)", () => {
    const o = {
      tanaman: {
        timeline: [
          baris({ hst: 14, bahan_id: "b3", dosis_per_1000: 2, satuan_dosis: "kemasan" as const }),
          baris({ hst: 14, bahan_id: "b3", dosis_per_1000: 1 }), // satuan pakai: 2 + 3
          baris({ hst: 15, bahan_id: "b1" }),
        ],
      },
    };
    for (const setia of [false, true]) {
      const h = hitung(o, { setia }, { b3: 1 });
      expect(h.butuh_bahan[2]).toEqual({ bahan_id: "b3", butuh: 5, belum_diketahui: 2, sisa_stok: 1, kurang: 4 });
      expect(h.butuh_bahan[0]).toMatchObject({ bahan_id: "b1", butuh: 0, belum_diketahui: 2, kurang: 0 });
    }
  });

  it("TL-8: sisa stok negatif membuat kurang positif walau butuh 0 (Excel MAX(0, N(E) − N(F)))", () => {
    const h = hitung({}, {}, { b1: -100, b2: 7 });
    expect(h.butuh_bahan.map((b) => b.kurang)).toEqual([100, 0, 0]);
  });
});
