/**
 * Uji keluarga TL (timeline, jadwal 14 hari, belanja bahan; ATURAN §14) dengan data kecil buatan tangan:
 * TL-1, TL-2, TL-3, TL-4, TL-5, TL-6, TL-7, TL-8, cabang mode setia dan Sawala, serta kasus tepi nilai kosong,
 * kemasan tanpa isi, batas jendela 14 hari, pergantian tahun, dan sisa stok negatif. Tahap 5 (F0):
 * `barisTimelineMusim`, TL-1 baris panen bertanggal (Sawala), TL-9, TL-10, dan `berikutnya`. Tahap 6 (F0): TL-11
 * (kurang hari ini) dan TL-12 (kaitan kegiatan, terlewat).
 *
 * Jenis kerja dibedakan lewat cara_hok dan patokan (mirip isi awal: per tangki tanpa patokan tangki, per tangki dengan
 * patokan tangki per 1.000 m², per luas), tidak lewat nama.
 */
import { describe, it, expect } from "vitest";
import { buatKonteksHitung, type BahanHitung, type DataHitung, type HasilStok, type KegiatanHitung, type UnitHitung } from "@/inti/hitung";
import { barisTimelineMusim, hitungJadwal, kebutuhanPer1000Musim } from "@/modul/tanaman/hitung/jadwal";
import { masukanIntiTanaman } from "@/modul/tanaman/hitung";
import type {
  DataTanaman,
  FaseTanamHitung,
  JenisKerjaHitung,
  ParameterTanamHitung,
  TanamHitung,
  TimelineHitung,
} from "@/modul/tanaman/hitung/jenis";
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
      { timeline_id: h.baris[0].timeline_id, unit_id: "L1", tanggal: "2026-12-04", kebutuhan_bahan: expect.closeTo(0.666, 9), hok: 1.5, kegiatan_id: null, status_catat: null },
      { timeline_id: h.baris[0].timeline_id, unit_id: "L2", tanggal: "2026-12-09", kebutuhan_bahan: expect.closeTo(0.999, 9), hok: 2.3, kegiatan_id: null, status_catat: null },
    ]);
  });

  it("tanpa dosis atau tanpa HOK: kosong; lahan tanpa tanggal tidak terjadwal", () => {
    const h = hitung({ tanaman: { tanam: [tanam("L1", "2026-11-20"), tanam("L2", null)], timeline: [baris({ hst: 15, jenis_kerja_id: "kD" })] } });
    expect(h.jadwal).toEqual([{ timeline_id: h.baris[0].timeline_id, unit_id: "L1", tanggal: "2026-12-05", kebutuhan_bahan: null, hok: null, kegiatan_id: null, status_catat: null }]);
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

// ===========================================================================
// Tahap 5 (F0): barisTimelineMusim, baris panen bertanggal, TL-9, TL-10, berikutnya
// ===========================================================================

describe("barisTimelineMusim (TL-1..5 untuk musim apa pun)", () => {
  it("sama persis dengan hitungJadwal(...).baris bila musim itu dijadikan musim berjalan", () => {
    const o = {
      tanaman: {
        tanam: [tanam("L1", "2026-11-20"), tanam("L2", "2026-11-25"), tanam("L1", "2027-03-01", "s2")],
        timeline: [
          baris({ id: "a1", hst: 3, bahan_id: "b1", dosis_per_1000: 2, jenis_kerja_id: "kA", tangki_per_1000: 8 }),
          baris({ id: "x1", siklus_id: "s2", urutan: 2, hst: 10, bahan_id: "b2", dosis_per_1000: 3, jenis_kerja_id: "kC" }),
          baris({ id: "x2", siklus_id: "s2", urutan: 1, hst: null, jenis_kerja_id: "kB" }),
        ],
      },
    };
    const { data, d } = dasar(o);
    const k = buatKonteksHitung(data, opsiUji());
    const s2 = barisTimelineMusim(k, d, "s2");
    expect(s2.map((b) => b.timeline_id)).toEqual(["x2", "x1"]);
    // s2 hanya memuat L1 (satu-satunya lahan ikut s2), tanggal dari baris tanam s2.
    expect(s2[1].tanggal).toEqual([{ unit_id: "L1", tanggal: "2027-03-11" }]);

    const data2 = { ...data, pengaturan: { ...data.pengaturan, siklus_berjalan_id: "s2" } };
    const berjalan = hitungJadwal(buatKonteksHitung(data2, opsiUji()), d, stokKosong(data2)).baris;
    expect(s2).toEqual(berjalan);
    // Musim berjalan s1 tetap sama dengan hitungJadwal.
    expect(barisTimelineMusim(k, d, "s1")).toEqual(hitungJadwal(k, d, stokKosong(data)).baris);
    expect(barisTimelineMusim(k, d, null)).toEqual([]);
  });
});

/**
 * Data rancangan Tahap 5 §8.2 (templat agronomi jagung manis, dibuat ulang sebagai data uji kecil): tiga lahan, L2
 * ditanam 1 Desember 2026, L1 dan L3 belum bertanggal tanam. Baris dan dosis mengikuti tabel §8.2 (Paket A/B).
 */
function dataTemplat(o: { rambutL2?: string | null; parameter?: Partial<ParameterTanamHitung> | null } = {}) {
  const data = dataHitungUji({
    unit: [unit("L1", 1, 5147), unit("L2", 2, 6645), unit("L3", 3, 5144)],
    bahan: [
      bahan("pk", 1, { isi_per_kemasan: null }),
      bahan("marshal", 2, { isi_per_kemasan: null }),
      bahan("sp36", 3, { isi_per_kemasan: null }),
      bahan("npk", 4, { isi_per_kemasan: null }),
      bahan("urea", 5, { isi_per_kemasan: 50 }),
      bahan("kcl", 6, { isi_per_kemasan: null }),
    ],
  });
  const fase = (id: string, hst_mulai: number | null, urutan: number, tanda_panen = false): FaseTanamHitung => ({
    id, siklus_id: "s1", nama: `Fase ${id}`, hst_mulai, tanda_panen, urutan,
  });
  const parameter: ParameterTanamHitung | null =
    o.parameter === null
      ? null
      : {
          id: "p1", siklus_id: "s1",
          umur_panen_awal_hst: 68, umur_panen_akhir_hst: 78, hari_rambut_ke_panen_awal: 18, hari_rambut_ke_panen_akhir: 24,
          potensi_hasil_min_ton_ha: 20, potensi_hasil_maks_ton_ha: 25, produktivitas_acuan_ton_ha: null,
          harga_jual_acuan_per_kg: null, harga_jual_proyeksi_per_kg: null, sensitivitas_produktivitas: [10], sensitivitas_harga: [1000],
          ...o.parameter,
        };
  const r = (n: number, hst: number | null, fase_id: string, bahan_id: string | null, dosis: number | null, jkId: string | null = null) =>
    baris({ id: `r${n}`, urutan: n, hst, fase_id, bahan_id, dosis_per_1000: dosis, jenis_kerja_id: jkId });
  const d: DataTanaman = {
    tanam: [
      tanam("L1", null),
      { ...tanam("L2", "2026-12-01"), tanggal_keluar_rambut: o.rambutL2 ?? null },
      tanam("L3", null),
    ],
    parameter_tanam: parameter ? [parameter] : [],
    fase_tanam: [fase("pra", -14, 1), fase("vegawal", 0, 2), fase("veg", 30, 3), fase("panen", null, 4, true)],
    jenis_kerja: [jk("tabur", "per_luas")],
    timeline: [
      r(1, -14, "pra", null, null),
      r(2, -14, "pra", "pk", 1000, "tabur"),
      r(3, 0, "vegawal", "marshal", null),
      r(4, 0, "vegawal", null, null),
      r(5, 0, "vegawal", "sp36", 15, "tabur"),
      r(6, 0, "vegawal", "npk", 8.3, "tabur"),
      r(7, 7, "vegawal", "urea", 6.7, "tabur"),
      r(8, 15, "vegawal", "npk", 8.3, "tabur"),
      r(9, 15, "vegawal", "urea", 6.7, "tabur"),
      r(10, 15, "vegawal", "kcl", 5),
      r(11, 16, "vegawal", null, null),
      r(12, 30, "veg", "npk", 8.4, "tabur"),
      r(13, 30, "veg", "urea", 6.6, "tabur"),
      r(14, 30, "veg", "kcl", 5),
      r(15, 30, "veg", null, null),
      r(16, null, "panen", null, null),
    ],
  };
  data.masukan_modul = masukanIntiTanaman(d, data);
  return { data, d };
}

function hitungTemplat(hariIni: string, o: Parameters<typeof dataTemplat>[0] = {}, setia = false) {
  const { data, d } = dataTemplat(o);
  return hitungJadwal(buatKonteksHitung(data, opsiUji({ hariIni, setia })), d, stokKosong(data, { urea: 300 }));
}

describe("rancangan §8.2 (templat agronomi): TL-6/7/8, TL-9, berikutnya", () => {
  it("hariIni 2026-12-02: empat entri TL-6, belanja, dan berikutnya r11 L2 2026-12-17", () => {
    const h = hitungTemplat("2026-12-02");
    expect(h.jadwal.map((e) => `${e.timeline_id} ${e.unit_id} ${e.tanggal}`)).toEqual([
      "r7 L2 2026-12-08",
      "r8 L2 2026-12-16",
      "r9 L2 2026-12-16",
      "r10 L2 2026-12-16",
    ]);
    const keb = h.jadwal.map((e) => e.kebutuhan_bahan!);
    [44.5215, 55.1535, 44.5215, 33.225].forEach((v, i) => expect(keb[i]).toBeCloseTo(v, 6));
    expect(h.jadwal.every((e) => e.hok == null)).toBe(true);
    const tl7 = new Map(h.butuh_bahan.map((b) => [b.bahan_id, b]));
    expect(tl7.get("urea")!.butuh).toBeCloseTo(89.043, 6);
    expect(tl7.get("urea")!.kurang).toBe(0);
    expect(tl7.get("npk")!.kurang).toBeCloseTo(55.1535, 6);
    expect(tl7.get("kcl")!.kurang).toBeCloseTo(33.225, 6);
    expect(h.berikutnya).toEqual({ timeline_id: "r11", unit_id: "L2", tanggal: "2026-12-17" });
  });

  it("TL-9 sisa kebutuhan musim (hitungan tangan §8.2)", () => {
    const h = hitungTemplat("2026-12-02");
    expect(h.butuh_musim.map((b) => b.bahan_id)).toEqual(["pk", "marshal", "sp36", "npk", "urea", "kcl"]);
    const m = new Map(h.butuh_musim.map((b) => [b.bahan_id, b]));
    expect(m.get("urea")!.butuh).toBeCloseTo(338.72, 6);
    expect(m.get("urea")!.kurang).toBeCloseTo(38.72, 6);
    expect(m.get("urea")!.sisa_stok).toBe(300);
    expect(m.get("npk")!.butuh).toBeCloseTo(368.2465, 6);
    expect(m.get("sp36")!.butuh).toBeCloseTo(154.365, 6);
    expect(m.get("kcl")!.butuh).toBeCloseTo(169.36, 6);
    expect(m.get("pk")!.butuh).toBeCloseTo(10291, 6);
    // Marshal dosis kosong: 0 + belum diketahui untuk L1 dan L3 (L2 sudah lewat HST 0).
    expect(m.get("marshal")).toMatchObject({ butuh: 0, belum_diketahui: 2, kurang: 0 });
    for (const b of ["urea", "npk", "sp36", "kcl", "pk"]) expect(m.get(b)!.belum_diketahui, b).toBe(0);
  });

  it("hariIni 2026-12-08: r7 di tepi bawah ikut, lima entri (r11 tanpa bahan), belanja tetap", () => {
    const h = hitungTemplat("2026-12-08");
    expect(h.jadwal.map((e) => `${e.timeline_id} ${e.tanggal}`)).toEqual([
      "r7 2026-12-08",
      "r8 2026-12-16",
      "r9 2026-12-16",
      "r10 2026-12-16",
      "r11 2026-12-17",
    ]);
    expect(h.butuh_bahan.find((b) => b.bahan_id === "urea")!.butuh).toBeCloseTo(89.043, 6);
    expect(h.berikutnya).toEqual({ timeline_id: "r12", unit_id: "L2", tanggal: "2026-12-31" });
  });
});

describe("TL-1 baris panen tanpa HST bertanggal (aturan Sawala, ATURAN 19 no. 29)", () => {
  it("hariIni 2027-01-25: jadwal memuat r16 L2 2027-02-07 (tanam + umur panen awal), hst_efektif 68", () => {
    const h = hitungTemplat("2027-01-25");
    expect(h.jadwal.map((e) => `${e.timeline_id} ${e.unit_id} ${e.tanggal}`)).toContain("r16 L2 2027-02-07");
    const r16 = h.baris.find((b) => b.timeline_id === "r16")!;
    expect(r16.tanggal).toEqual([
      { unit_id: "L1", tanggal: null, hst_efektif: null, dari_rambut: false },
      { unit_id: "L2", tanggal: "2027-02-07", hst_efektif: 68, dari_rambut: false },
      { unit_id: "L3", tanggal: null, hst_efektif: null, dari_rambut: false },
    ]);
    // Baris lain tidak mendapat hst_efektif.
    expect(h.baris.find((b) => b.timeline_id === "r7")!.tanggal[1]).toEqual({ unit_id: "L2", tanggal: "2026-12-08" });
  });

  it("rambut L2 2027-01-18 → r16 pindah ke 2027-02-05 (rambut + hari rambut ke panen awal)", () => {
    const h = hitungTemplat("2027-01-25", { rambutL2: "2027-01-18" });
    const r16 = h.baris.find((b) => b.timeline_id === "r16")!;
    expect(r16.tanggal[1]).toEqual({ unit_id: "L2", tanggal: "2027-02-05", hst_efektif: 66, dari_rambut: true });
    expect(h.jadwal.map((e) => `${e.timeline_id} ${e.unit_id} ${e.tanggal}`)).toContain("r16 L2 2027-02-05");
  });

  it("parameter umur panen awal diubah → tanggal ikut; HST baris panen yang terisi tetap dipakai apa adanya", () => {
    const h = hitungTemplat("2027-01-25", { parameter: { umur_panen_awal_hst: 70, umur_panen_akhir_hst: 80 } });
    expect(h.baris.find((b) => b.timeline_id === "r16")!.tanggal[1].tanggal).toBe("2027-02-09");
  });

  it("mode setia: baris panen tanpa HST tetap tanpa tanggal (Excel), tanpa hst_efektif", () => {
    const h = hitungTemplat("2027-01-25", {}, true);
    const r16 = h.baris.find((b) => b.timeline_id === "r16")!;
    expect(r16.tanggal.map((x) => x.tanggal)).toEqual([null, null, null]);
    expect(r16.tanggal.every((x) => !("hst_efektif" in x))).toBe(true);
    expect(h.jadwal.some((e) => e.timeline_id === "r16")).toBe(false);
  });
});

describe("TL-9 sisa kebutuhan musim: tepi", () => {
  it("TL-1 = hariIni ikut, hariIni − 1 tidak; lahan tanpa tanggal tanam menghitung semua baris", () => {
    // hariIni 2 Desember: L1 (tanam 20/11) HST 12 = 02/12 ikut, HST 11 = 01/12 tidak. L2 tanpa tanggal: keduanya.
    const h = hitung({
      tanaman: {
        tanam: [tanam("L1", "2026-11-20"), tanam("L2", null)],
        timeline: [baris({ hst: 11, bahan_id: "b1", dosis_per_1000: 1 }), baris({ hst: 12, bahan_id: "b1", dosis_per_1000: 10 })],
      },
    });
    // L1: 10 × 2 = 20; L2: (1 + 10) × 3 = 33.
    expect(h.butuh_musim[0]).toMatchObject({ bahan_id: "b1", butuh: 53, belum_diketahui: 0, kurang: 53 });
    // TL-7 (jendela 14 hari) hanya L1 HST 12.
    expect(h.butuh_bahan[0].butuh).toBe(20);
  });

  it("baris HST kosong (bukan panen) ikut TL-9 walau tidak pernah masuk jadwal", () => {
    const h = hitung({ tanaman: { timeline: [baris({ hst: null, bahan_id: "b2", dosis_per_1000: 2 })] } });
    expect(h.butuh_musim[1]).toMatchObject({ bahan_id: "b2", butuh: 10, belum_diketahui: 0 });
    expect(h.jadwal).toEqual([]);
  });

  it("kemasan × isi; kemasan tanpa isi dan dosis kosong → 0 + belum diketahui; kurang = maks(0, butuh − ST-3)", () => {
    const h = hitung(
      {
        tanaman: {
          timeline: [
            baris({ hst: 30, bahan_id: "b1", dosis_per_1000: 0.01, satuan_dosis: "kemasan" }),
            baris({ hst: 30, bahan_id: "b3", dosis_per_1000: 1, satuan_dosis: "kemasan" }),
            baris({ hst: 30, bahan_id: "b2", dosis_per_1000: null }),
          ],
        },
      },
      {},
      { b1: 10, b3: 4 },
    );
    // b1: 0,01 × 500 × (2 + 3) = 25; sisa 10 → kurang 15.
    expect(h.butuh_musim[0].butuh).toBeCloseTo(25, 9);
    expect(h.butuh_musim[0].kurang).toBeCloseTo(15, 9);
    expect(h.butuh_musim[1]).toMatchObject({ bahan_id: "b2", butuh: 0, belum_diketahui: 2, kurang: 0 });
    expect(h.butuh_musim[2]).toMatchObject({ bahan_id: "b3", butuh: 0, belum_diketahui: 2, sisa_stok: 4, kurang: 0 });
  });

  it("lahan tanpa luas (Sawala): 0 + belum diketahui, seperti TL-7", () => {
    const h = hitung({
      data: { unit: [unit("L1", 1, 2000), unit("L2", 2, null)] },
      tanaman: { tanam: [tanam("L1", null), tanam("L2", null)], timeline: [baris({ hst: 5, bahan_id: "b1", dosis_per_1000: 3 })] },
    });
    expect(h.butuh_musim[0]).toMatchObject({ butuh: 6, belum_diketahui: 1 });
  });

  it("tanpa musim berjalan: semua bahan 0, berikutnya null", () => {
    const { data, d } = dasar({ tanaman: { timeline: [baris({ hst: 40, bahan_id: "b1", dosis_per_1000: 1 })] } });
    data.pengaturan = { ...data.pengaturan, siklus_berjalan_id: null };
    const h = hitungJadwal(buatKonteksHitung(data, opsiUji()), d, stokKosong(data));
    expect(h.butuh_musim.map((b) => b.butuh)).toEqual([0, 0, 0]);
    expect(h.berikutnya).toBeNull();
  });
});

describe("berikutnya (kegiatan sesudah jendela 14 hari)", () => {
  it("TL-1 > hariIni + 14 pertama, urutan tanggal lalu baris lalu lahan; hariIni + 14 sendiri masih jendela", () => {
    // hariIni 2 Desember, L1 tanam 20/11, L2 tanam 25/11: akhir jendela 16/12.
    const h = hitung({
      tanaman: {
        timeline: [
          baris({ id: "z1", urutan: 1, hst: 40 }), // L1 30/12, L2 04/01
          baris({ id: "z2", urutan: 2, hst: 26 }), // L1 16/12 (jendela), L2 21/12
          baris({ id: "z3", urutan: 3, hst: 31 }), // L1 21/12, L2 26/12
        ],
      },
    });
    expect(h.jadwal.map((e) => `${e.timeline_id} ${e.unit_id}`)).toEqual(["z2 L1"]);
    expect(h.berikutnya).toEqual({ timeline_id: "z2", unit_id: "L2", tanggal: "2026-12-21" });
  });

  it("tidak ada TL-1 sesudah jendela → null", () => {
    expect(hitung({ tanaman: { timeline: [baris({ hst: 12 })] } }).berikutnya).toBeNull();
  });
});

describe("TL-10 kebutuhan per 1.000 m² per bahan per musim", () => {
  it("templat §8.2: NPK 25, SP-36 15, Urea 20, KCl 10, Pupuk kandang 1.000; Marshal 0 belum diketahui", () => {
    const { data, d } = dataTemplat();
    const b = new Map(data.bahan.map((x) => [x.id, x]));
    const tl10 = (id: string) => kebutuhanPer1000Musim(d, b.get(id)!, "s1");
    expect(tl10("npk").per_1000).toBeCloseTo(25, 9);
    expect(tl10("sp36")).toEqual({ per_1000: 15, satuan: "pakai", belum_diketahui: false });
    expect(tl10("urea").per_1000).toBeCloseTo(20, 9);
    expect(tl10("kcl")).toEqual({ per_1000: 10, satuan: "pakai", belum_diketahui: false });
    expect(tl10("pk")).toEqual({ per_1000: 1000, satuan: "pakai", belum_diketahui: false });
    expect(tl10("marshal")).toEqual({ per_1000: 0, satuan: "pakai", belum_diketahui: true });
    // Musim lain tanpa baris: 0.
    expect(kebutuhanPer1000Musim(d, b.get("npk")!, "s2")).toEqual({ per_1000: 0, satuan: "pakai", belum_diketahui: false });
  });

  it("satuan kemasan: × isi; semua kemasan tanpa isi tetap kemasan; campuran tanpa isi → null; HST kosong ikut", () => {
    const tl: TimelineHitung[] = [
      // Alfa: satuan pakai, HST kosong ikut → 35.
      baris({ siklus_id: "k1", bahan_id: "alfa", dosis_per_1000: 20 }),
      baris({ siklus_id: "k1", bahan_id: "alfa", dosis_per_1000: 15, hst: null }),
      // Beta: 4 pakai + 1,2 kemasan × isi 5 = 10 (satuan pakai).
      baris({ siklus_id: "k1", bahan_id: "beta", dosis_per_1000: 4 }),
      baris({ siklus_id: "k1", bahan_id: "beta", dosis_per_1000: 1.2, satuan_dosis: "kemasan" }),
      // Delta: semua kemasan, isi kosong → 2 kemasan.
      baris({ siklus_id: "k1", bahan_id: "delta", dosis_per_1000: 1, satuan_dosis: "kemasan" }),
      baris({ siklus_id: "k1", bahan_id: "delta", dosis_per_1000: 1, satuan_dosis: "kemasan" }),
      // Gama: campuran, isi kosong → null.
      baris({ siklus_id: "k1", bahan_id: "gama", dosis_per_1000: 3 }),
      baris({ siklus_id: "k1", bahan_id: "gama", dosis_per_1000: 1, satuan_dosis: "kemasan" }),
      // Musim lain tidak dihitung.
      baris({ siklus_id: "k2", bahan_id: "alfa", dosis_per_1000: 99 }),
    ];
    const d = { timeline: tl };
    expect(kebutuhanPer1000Musim(d, { id: "alfa", isi_per_kemasan: null }, "k1")).toEqual({ per_1000: 35, satuan: "pakai", belum_diketahui: false });
    expect(kebutuhanPer1000Musim(d, { id: "beta", isi_per_kemasan: 5 }, "k1").per_1000).toBeCloseTo(10, 9);
    expect(kebutuhanPer1000Musim(d, { id: "delta", isi_per_kemasan: null }, "k1")).toEqual({ per_1000: 2, satuan: "kemasan", belum_diketahui: false });
    expect(kebutuhanPer1000Musim(d, { id: "gama", isi_per_kemasan: null }, "k1")).toEqual({ per_1000: null, satuan: "pakai", belum_diketahui: false });
    expect(kebutuhanPer1000Musim(d, { id: "gama", isi_per_kemasan: 2 }, "k1")).toEqual({ per_1000: 5, satuan: "pakai", belum_diketahui: false });
  });

  it("ada baris berdosis kosong → belum_diketahui (dosis kosong dihitung 0)", () => {
    const d = { timeline: [baris({ siklus_id: "k1", bahan_id: "alfa", dosis_per_1000: 7 }), baris({ siklus_id: "k1", bahan_id: "alfa" })] };
    expect(kebutuhanPer1000Musim(d, { id: "alfa", isi_per_kemasan: null }, "k1")).toEqual({ per_1000: 7, satuan: "pakai", belum_diketahui: true });
  });
});

/**
 * TL-11 kurang hari ini dan TL-12 kaitan/terlewat (rancangan Tahap 6 D-26, D-27; kritik benar B-8, B-9, B-11) pada
 * data templat di atas. L2 ditanam 2026-12-01: HST 0 (r3..r6) = 12-01, r7 = 12-08, r8..r10 = 12-16, r11 = 12-17;
 * r16 berfase panen. Stok: Urea 300, bahan lain 0.
 */
const kegiatanUji = (id: string, tanggal: string, rujukan: string | null, o: Partial<KegiatanHitung> = {}): KegiatanHitung => ({
  id,
  tanggal,
  unit_id: "L2",
  jenis_kegiatan_id: null,
  uraian: null,
  jumlah_pekerja: null,
  pekerja_harian: false,
  porsi_hok: null,
  status: "selesai",
  kondisi: null,
  rujukan_modul: rujukan,
  ...o,
});

function hitungTautan(
  hariIni: string,
  o: { kegiatan?: KegiatanHitung[]; abaikan?: DataTanaman["abaikan"]; buka?: string; sisa?: Record<string, number>; setia?: boolean } = {},
) {
  const { data, d } = dataTemplat();
  data.kegiatan = o.kegiatan ?? [];
  if (o.buka) data.siklus = data.siklus.map((s) => ({ ...s, tanggal_buka: o.buka! }));
  const dd: DataTanaman = { ...d, abaikan: o.abaikan ?? [] };
  return hitungJadwal(buatKonteksHitung(data, opsiUji({ hariIni, setia: o.setia ?? false })), dd, stokKosong(data, o.sisa ?? { urea: 300 }));
}

const abaikanUji = (timeline_id: string, unit_id = "L2", siklus_id = "s1") => ({ id: `ab-${timeline_id}-${siklus_id}`, siklus_id, timeline_id, unit_id });

describe("TL-11 kurang hari ini", () => {
  it("2026-12-16: [NPK, KCl] menurut urutan data.bahan; Urea cukup (44,5215 ≤ 300) tidak ikut", () => {
    const h = hitungTautan("2026-12-16");
    expect(h.kurang_hari_ini.map((x) => x.bahan_id)).toEqual(["npk", "kcl"]);
    expect(h.kurang_hari_ini[0].butuh).toBeCloseTo(55.1535, 6);
    expect(h.kurang_hari_ini[0]).toMatchObject({ sisa_stok: 0, belum_diketahui: 0 });
    expect(h.kurang_hari_ini[0].kurang).toBeCloseTo(55.1535, 6);
    expect(h.kurang_hari_ini[1].kurang).toBeCloseTo(33.225, 6);
  });

  it("entri tertaut kegiatan selesai keluar; tertaut rencana tetap dihitung (B-8)", () => {
    const selesai = hitungTautan("2026-12-16", { kegiatan: [kegiatanUji("g1", "2026-12-16", "r10")] });
    expect(selesai.kurang_hari_ini.map((x) => x.bahan_id)).toEqual(["npk"]);
    const rencana = hitungTautan("2026-12-16", { kegiatan: [kegiatanUji("g1", "2026-12-16", "r10", { status: "rencana" })] });
    expect(rencana.kurang_hari_ini.map((x) => x.bahan_id)).toEqual(["npk", "kcl"]);
  });

  it("2026-12-01: [SP-36 99,675, NPK 55,1535]; Marshal (dosis kosong) tanpa baris; bahan minus tanpa entri hari ini tidak ikut", () => {
    const h = hitungTautan("2026-12-01", { sisa: { urea: 300, pk: -5 } });
    expect(h.kurang_hari_ini.map((x) => x.bahan_id)).toEqual(["sp36", "npk"]);
    expect(h.kurang_hari_ini[0].kurang).toBeCloseTo(99.675, 6);
    expect(h.kurang_hari_ini[1].kurang).toBeCloseTo(55.1535, 6);
  });

  it("2026-12-08: kosong (Urea cukup)", () => {
    expect(hitungTautan("2026-12-08").kurang_hari_ini).toEqual([]);
  });

  it("sisa stok sebagian: kurang = butuh − sisa", () => {
    const h = hitungTautan("2026-12-16", { sisa: { urea: 300, npk: 50 } });
    expect(h.kurang_hari_ini[0].bahan_id).toBe("npk");
    expect(h.kurang_hari_ini[0].kurang).toBeCloseTo(5.1535, 6);
  });
});

describe("TL-12 kaitan kegiatan dan terlewat", () => {
  it("2026-12-02 tanpa kaitan: terlewat = empat baris HST 0 × L2 (jendela 11-18..12-01); entri jadwal belum tercatat", () => {
    const h = hitungTautan("2026-12-02");
    expect(h.terlewat.map((e) => `${e.timeline_id} ${e.unit_id} ${e.tanggal}`)).toEqual([
      "r3 L2 2026-12-01",
      "r4 L2 2026-12-01",
      "r5 L2 2026-12-01",
      "r6 L2 2026-12-01",
    ]);
    expect(h.jadwal.length).toBe(4);
    expect(h.jadwal.every((e) => e.kegiatan_id === null && e.status_catat === null)).toBe(true);
  });

  it("2026-12-20: 5 → 4 (KCl selesai) → 3 (tidak dikerjakan r11) → 2 (rencana r9) → 1 (kegiatan tanpa lahan r7)", () => {
    expect(hitungTautan("2026-12-20").terlewat.map((e) => e.timeline_id)).toEqual(["r7", "r8", "r9", "r10", "r11"]);
    const g: KegiatanHitung[] = [kegiatanUji("g1", "2026-12-16", "r10")];
    expect(hitungTautan("2026-12-20", { kegiatan: g }).terlewat.map((e) => e.timeline_id)).toEqual(["r7", "r8", "r9", "r11"]);
    const ab = [abaikanUji("r11")];
    expect(hitungTautan("2026-12-20", { kegiatan: g, abaikan: ab }).terlewat.map((e) => e.timeline_id)).toEqual(["r7", "r8", "r9"]);
    g.push(kegiatanUji("g2", "2026-12-16", "r9", { status: "rencana" }));
    expect(hitungTautan("2026-12-20", { kegiatan: g, abaikan: ab }).terlewat.map((e) => e.timeline_id)).toEqual(["r7", "r8"]);
    g.push(kegiatanUji("g3", "2026-12-09", "r7", { unit_id: null }));
    expect(hitungTautan("2026-12-20", { kegiatan: g, abaikan: ab }).terlewat.map((e) => e.timeline_id)).toEqual(["r8"]);
    // Batalkan tanda tidak dikerjakan → r11 kembali.
    expect(hitungTautan("2026-12-20", { kegiatan: g }).terlewat.map((e) => e.timeline_id)).toEqual(["r8", "r11"]);
  });

  it("tanda tidak dikerjakan musim lain dan kegiatan lahan lain tidak berlaku", () => {
    const h = hitungTautan("2026-12-20", {
      kegiatan: [kegiatanUji("g1", "2026-12-16", "r10", { unit_id: "L1" })],
      abaikan: [abaikanUji("r11", "L2", "s9"), abaikanUji("r8", "L1")],
    });
    expect(h.terlewat.map((e) => e.timeline_id)).toEqual(["r7", "r8", "r9", "r10", "r11"]);
  });

  it("batas bawah jendela = tanggal buka musim bila lebih akhir dari hariIni − 14", () => {
    expect(hitungTautan("2026-12-20", { buka: "2026-12-10" }).terlewat.map((e) => e.timeline_id)).toEqual(["r8", "r9", "r10", "r11"]);
  });

  it("baris berfase panen tidak pernah terlewat", () => {
    // r16 (panen) L2 bertanggal 2027-02-07; hariIni 2027-02-10 → jendela 01-27..02-09.
    expect(hitungTautan("2027-02-10").terlewat.map((e) => e.timeline_id)).toEqual([]);
  });

  it("entri jadwal membawa kegiatan_id dan status_catat; urutan kaitan selesai > tanggal paling awal > id (B-9)", () => {
    const h = hitungTautan("2026-12-10", {
      kegiatan: [
        kegiatanUji("gB", "2026-12-12", "r8", { status: "rencana" }),
        kegiatanUji("gA", "2026-12-12", "r8", { status: "rencana" }),
        kegiatanUji("gC", "2026-12-11", "r9", { status: "rencana" }),
        kegiatanUji("gD", "2026-12-18", "r9"),
        kegiatanUji("gE", "2026-12-05", "r10", { status: "rencana" }),
        kegiatanUji("gF", "2026-12-14", "r10", { status: "rencana" }),
      ],
    });
    const per = new Map(h.jadwal.map((e) => [e.timeline_id, e]));
    expect(per.get("r8")).toMatchObject({ kegiatan_id: "gA", status_catat: "rencana" });
    expect(per.get("r9")).toMatchObject({ kegiatan_id: "gD", status_catat: "selesai" });
    expect(per.get("r10")).toMatchObject({ kegiatan_id: "gE", status_catat: "rencana" });
    expect(per.get("r11")).toMatchObject({ kegiatan_id: null, status_catat: null });
  });

  it("mode setia sama dengan Sawala untuk TL-11 dan TL-12 (tanpa sel Excel)", () => {
    const o = { kegiatan: [kegiatanUji("g1", "2026-12-16", "r10")] };
    const sawala = hitungTautan("2026-12-16", o);
    const setia = hitungTautan("2026-12-16", { ...o, setia: true });
    expect(setia.kurang_hari_ini).toEqual(sawala.kurang_hari_ini);
    expect(setia.terlewat).toEqual(sawala.terlewat);
  });
});
