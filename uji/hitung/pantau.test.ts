/**
 * Uji pantau lahan musim berjalan [Modul Tanaman] (ATURAN §13.1) dengan data buatan kecil.
 * Kode: PL-1, PL-2, PL-3, PL-4, PL-5, PL-6, PL-7, PL-8; klarifikasi C3 (batas tanggal musim berjalan).
 * Kasus tepi: luas kosong, lahan tidak aktif, lahan tidak ikut musim, tanpa musim berjalan, musim tanpa tanggal buka,
 * musim yang sudah ditutup (tanggal tutup), kegiatan rencana, Orang-HOK kosong, tanggal keluar rambut (Sawala) yang
 * diabaikan mode setia, parameter rambut kosong, fase dengan nama bebas (aturan memakai tanda_panen dan HST mulai).
 */
import { describe, it, expect } from "vitest";
import { buatKonteksHitung, type DataHitung, type KegiatanHitung, type SiklusHitung, type UnitHitung } from "@/inti/hitung";
import { hitungPantau } from "@/modul/tanaman/hitung/pantau";
import {
  DATA_TANAMAN_KOSONG,
  labelTanaman,
  type DataTanaman,
  type FaseTanamHitung,
  type HasilPantau,
  type ParameterTanamHitung,
  type TimelineHitung,
} from "@/modul/tanaman/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";

// hariIni uji = 2026-12-02. Musim berjalan s1 dibuka 2026-09-01 (dataHitungUji).

const unit = (id: string, ukuran: number | null, urutan: number, aktif = true): UnitHitung => ({
  id,
  kode: id,
  nama: null,
  kepemilikan: "sewa",
  ukuran,
  aktif,
  urutan,
});

let nKeg = 0;
function keg(o: Partial<KegiatanHitung>): KegiatanHitung {
  nKeg++;
  return {
    id: `g${nKeg}`,
    tanggal: "2026-11-20",
    unit_id: "L1",
    jenis_kegiatan_id: null,
    uraian: `kegiatan ${nKeg}`,
    jumlah_pekerja: 1,
    pekerja_harian: false,
    porsi_hok: null,
    status: "selesai",
    kondisi: null,
    ...o,
  };
}

function param(o: Partial<ParameterTanamHitung> = {}): ParameterTanamHitung {
  return {
    id: "par1",
    siklus_id: "s1",
    umur_panen_awal_hst: 68,
    umur_panen_akhir_hst: 78,
    hari_rambut_ke_panen_awal: 18,
    hari_rambut_ke_panen_akhir: 24,
    potensi_hasil_min_ton_ha: null,
    potensi_hasil_maks_ton_ha: null,
    produktivitas_acuan_ton_ha: null,
    harga_jual_acuan_per_kg: null,
    harga_jual_proyeksi_per_kg: null,
    sensitivitas_produktivitas: [],
    sensitivitas_harga: [],
    ...o,
  };
}

/** Nama fase sengaja bukan isi awal: aturan memakai HST mulai dan tanda_panen. */
const FASE: FaseTanamHitung[] = [
  { id: "fA", siklus_id: "s1", nama: "Alfa", hst_mulai: 0, tanda_panen: false, urutan: 1 },
  { id: "fB", siklus_id: "s1", nama: "Beta", hst_mulai: 21, tanda_panen: false, urutan: 2 },
  { id: "fC", siklus_id: "s1", nama: "Gama", hst_mulai: 45, tanda_panen: false, urutan: 3 },
  { id: "fP", siklus_id: "s1", nama: "Petik", hst_mulai: null, tanda_panen: true, urutan: 4 },
  // Fase musim lain tidak dipakai.
  { id: "fX", siklus_id: "s9", nama: "Lain", hst_mulai: 1, tanda_panen: false, urutan: 1 },
];

function tanaman(o: Partial<DataTanaman> = {}): DataTanaman {
  return { ...DATA_TANAMAN_KOSONG, parameter_tanam: [param()], fase_tanam: FASE, ...o };
}

const tanam = (unit_id: string, tanggal_tanam: string | null, o: { siklus_id?: string; rambut?: string | null } = {}) => ({
  id: `tanam:${o.siklus_id ?? "s1"}:${unit_id}`,
  siklus_id: o.siklus_id ?? "s1",
  unit_id,
  tanggal_tanam,
  tanggal_keluar_rambut: o.rambut ?? null,
});

function hitung(data: Partial<DataHitung>, d: DataTanaman, o: { setia?: boolean; hariIni?: string } = {}): HasilPantau {
  const k = buatKonteksHitung(dataHitungUji({ unit: [unit("L1", 5000, 1), unit("L2", 3000, 2)], ...data }), opsiUji(o));
  return hitungPantau(k, d);
}

const lahan = (h: HasilPantau, id: string) => {
  const u = h.unit.find((x) => x.unit_id === id);
  if (!u) throw new Error(`lahan ${id} tidak ada`);
  return u;
};

describe("PL-1 porsi luas", () => {
  it("luas ÷ luas total unit aktif; unit tidak aktif tidak dipantau; luas kosong dihitung 0", () => {
    const h = hitung({ unit: [unit("L1", 5000, 1), unit("L2", 3000, 2), unit("L3", null, 3), unit("Lx", 9999, 4, false)] }, tanaman());
    expect(h.siklus_id).toBe("s1");
    expect(h.unit.map((u) => u.unit_id)).toEqual(["L1", "L2", "L3"]);
    expect(lahan(h, "L1").porsi_luas).toBeCloseTo(0.625, 12);
    expect(lahan(h, "L2").porsi_luas).toBeCloseTo(0.375, 12);
    expect(lahan(h, "L3").porsi_luas).toBe(0);
  });
});

describe("PL-2 umur tanaman (HST)", () => {
  it("status lahan: hariIni − tanggal tanam musim berjalan; tanpa tanggal atau tanpa baris tanam: kosong", () => {
    const h = hitung({}, tanaman({ tanam: [tanam("L1", "2026-12-01"), tanam("L2", "2026-06-01", { siklus_id: "s0" })] }));
    expect(lahan(h, "L1").tanggal_tanam).toBe("2026-12-01");
    expect(lahan(h, "L1").hst).toBe(1);
    // L2 hanya punya baris tanam musim lain: tidak ikut musim berjalan.
    expect(lahan(h, "L2").tanggal_tanam).toBeNull();
    expect(lahan(h, "L2").hst).toBeNull();
  });

  it("per kegiatan (C3): musim yang rentang tanggalnya memuat tanggal kegiatan; di luar semua musim: musim berjalan", () => {
    const s0: SiklusHitung = {
      id: "s0",
      nama: "Musim 0",
      komoditas: null,
      jenis: "produksi",
      tahun_usaha_id: "th1",
      tanggung_biaya_bersama: true,
      status: "ditutup",
      tanggal_buka: "2026-02-01",
      tanggal_tutup: "2026-06-30",
      gagal_panen: false,
      urutan: 0,
    };
    const base = dataHitungUji().siklus;
    const data: Partial<DataHitung> = {
      siklus: [s0, ...base],
      kegiatan: [
        keg({ id: "a", tanggal: "2026-04-01" }),
        keg({ id: "b", tanggal: "2026-09-20" }),
        keg({ id: "c", tanggal: "2026-07-15" }),
        keg({ id: "d", tanggal: "2026-09-20", unit_id: null }),
        keg({ id: "e", tanggal: "2026-09-20", unit_id: "L2" }),
      ],
    };
    const d = tanaman({ tanam: [tanam("L1", "2026-03-01", { siklus_id: "s0" }), tanam("L1", "2026-09-10")] });
    const per = (h: HasilPantau) => Object.fromEntries(h.hst_kegiatan.map((x) => [x.kegiatan_id, x.hst]));
    expect(per(hitung(data, d))).toEqual({ a: 31, b: 10, c: -57, d: null, e: null });
    // Mode setia: satu tanggal tanam per lahan (musim berjalan), seperti UH B Excel.
    expect(per(hitung(data, d, { setia: true }))).toEqual({ a: -162, b: 10, c: -57, d: null, e: null });
  });
});

describe("PL-3 umur panen", () => {
  it("dari parameter: awal 68, akhir = awal + (78 − 68)", () => {
    const h = hitung({}, tanaman({ tanam: [tanam("L1", "2026-12-01")] }));
    expect(lahan(h, "L1").umur_panen).toEqual({ awal: 68, akhir: 78 });
  });

  it("dari baris timeline pertama berfase panen yang HST-nya terisi (menurut urutan)", () => {
    const tl = (id: string, urutan: number, hst: number | null, fase_id: string | null): TimelineHitung => ({
      id,
      siklus_id: "s1",
      urutan,
      hst,
      fase_id,
      kegiatan: null,
      bahan_id: null,
      dosis_per_1000: null,
      satuan_dosis: "pakai",
      tangki_per_1000: null,
      jenis_kerja_id: null,
    });
    const d = tanaman({
      tanam: [tanam("L1", "2026-12-01")],
      timeline: [tl("t3", 3, 75, "fP"), tl("t1", 1, null, "fP"), tl("t2", 2, 70, "fP"), tl("t0", 0, 80, "fC")],
    });
    expect(lahan(hitung({}, d), "L1").umur_panen).toEqual({ awal: 70, akhir: 80 });
    // Mode setia (MATCH Excel AL M10): baris panen pertama (t1) ber-HST kosong → parameter, tidak mencari baris berikutnya.
    expect(lahan(hitung({}, d, { setia: true }), "L1").umur_panen).toEqual({ awal: 68, akhir: 78 });
    // Baris panen pertama ber-HST terisi: setia dan Sawala sama.
    const d2 = tanaman({ tanam: [tanam("L1", "2026-12-01")], timeline: [tl("t2", 2, 70, "fP"), tl("t3", 3, 75, "fP")] });
    expect(lahan(hitung({}, d2, { setia: true }), "L1").umur_panen).toEqual({ awal: 70, akhir: 80 });
  });

  it("parameter kosong: Sawala memakai bawaan 68 dan 78 HST (§13.1); mode setia memberi kosong (data apa adanya)", () => {
    const d = tanaman({ tanam: [tanam("L1", "2026-12-01")], parameter_tanam: [param({ umur_panen_awal_hst: 60, umur_panen_akhir_hst: null })] });
    // Akhir kosong → bawaan 78: akhir = 60 + (78 − 60).
    expect(lahan(hitung({}, d), "L1").umur_panen).toEqual({ awal: 60, akhir: 78 });
    const d0 = tanaman({ tanam: [tanam("L1", "2026-12-01")], parameter_tanam: [] });
    expect(lahan(hitung({}, d0), "L1").umur_panen).toEqual({ awal: 68, akhir: 78 });
    const d1 = tanaman({ tanam: [tanam("L1", "2026-12-01")], parameter_tanam: [param({ umur_panen_awal_hst: null })] });
    expect(lahan(hitung({}, d1, { setia: true }), "L1").umur_panen).toEqual({ awal: null, akhir: null });
    const d2 = tanaman({ tanam: [tanam("L1", "2026-12-01")], parameter_tanam: [param({ umur_panen_akhir_hst: null })] });
    expect(lahan(hitung({}, d2, { setia: true }), "L1").umur_panen).toEqual({ awal: 68, akhir: null });
  });
});

describe("PL-4 fase", () => {
  const fase = (tanggal: string | null, hariIni = "2026-12-02", d: Partial<DataTanaman> = {}) =>
    lahan(hitung({}, tanaman({ tanam: [tanam("L1", tanggal)], ...d }), { hariIni }), "L1").fase;

  it("berurutan: tanpa tanggal tanam, belum tanam, lewat masa panen, panen, fase menurut HST mulai", () => {
    expect(fase(null)).toEqual({ kode: "belum_ada_tanggal_tanam", fase_id: null });
    expect(fase("2026-12-05")).toEqual({ kode: "belum_tanam", fase_id: null });
    expect(fase("2026-12-02")).toEqual({ kode: "fase", fase_id: "fA" }); // HST 0
    expect(fase("2026-11-11")).toEqual({ kode: "fase", fase_id: "fB" }); // HST 21
    expect(fase("2026-10-01")).toEqual({ kode: "fase", fase_id: "fC" }); // HST 62
    expect(fase("2026-09-25")).toEqual({ kode: "panen", fase_id: "fP" }); // HST 68
    expect(fase("2026-09-15")).toEqual({ kode: "panen", fase_id: "fP" }); // HST 78
    expect(fase("2026-09-14")).toEqual({ kode: "lewat_masa_panen", fase_id: null }); // HST 79
    expect(labelTanaman("fase", "belum_ada_tanggal_tanam", "excel")).toBe("Belum ada tanggal tanam");
  });

  it("HST mulai sama: yang urutannya lebih akhir; tidak ada yang memenuhi: fase kosong", () => {
    const d: Partial<DataTanaman> = {
      fase_tanam: [
        { id: "f1", siklus_id: "s1", nama: "P", hst_mulai: 10, tanda_panen: false, urutan: 1 },
        { id: "f2", siklus_id: "s1", nama: "Q", hst_mulai: 10, tanda_panen: false, urutan: 2 },
        { id: "f3", siklus_id: "s1", nama: "R", hst_mulai: null, tanda_panen: false, urutan: 3 },
      ],
    };
    expect(fase("2026-11-20", "2026-12-02", d)).toEqual({ kode: "fase", fase_id: "f2" }); // HST 12
    expect(fase("2026-11-30", "2026-12-02", d)).toEqual({ kode: "fase", fase_id: null }); // HST 2
    // Tanpa fase bertanda panen: kode panen dengan fase_id kosong.
    expect(fase("2026-09-25", "2026-12-02", d)).toEqual({ kode: "panen", fase_id: null });
  });

  it("fase bertanda panen ber-HST mulai tidak dipilih sebelum umur panen awal", () => {
    const d: Partial<DataTanaman> = {
      fase_tanam: [
        { id: "f1", siklus_id: "s1", nama: "P", hst_mulai: 0, tanda_panen: false, urutan: 1 },
        { id: "fp", siklus_id: "s1", nama: "Q", hst_mulai: 60, tanda_panen: true, urutan: 2 },
      ],
    };
    expect(fase("2026-10-01", "2026-12-02", d)).toEqual({ kode: "fase", fase_id: "f1" }); // HST 62 < 68
    expect(fase("2026-09-25", "2026-12-02", d)).toEqual({ kode: "panen", fase_id: "fp" });
  });
});

describe("PL-5 perkiraan panen", () => {
  const panen = (t: ReturnType<typeof tanam>, o: { setia?: boolean; hariIni?: string } = {}, p = param()) =>
    lahan(hitung({}, tanaman({ tanam: [t], parameter_tanam: [p] }), o), "L1").panen;

  it("dari tanggal tanam: Sawala 68 sampai 78 HST (ATURAN 18.11: 7 sampai 17 Februari 2027, 67 hari)", () => {
    expect(panen(tanam("L1", "2026-12-01"))).toEqual({
      mulai: "2027-02-07",
      selesai: "2027-02-17",
      hari_menuju: 67,
      status: "menuju_panen",
      dari_rambut: false,
    });
  });

  it("mode setia: umur panen 66 dari data (5 Februari, 65 hari) dan tanggal keluar rambut diabaikan", () => {
    const p = param({ umur_panen_awal_hst: 66 });
    expect(panen(tanam("L1", "2026-12-01", { rambut: "2027-01-20" }), { setia: true }, p)).toEqual({
      mulai: "2027-02-05",
      selesai: "2027-02-17",
      hari_menuju: 65,
      status: "menuju_panen",
      dari_rambut: false,
    });
  });

  it("Sawala: tanggal keluar rambut + hari rambut ke panen (18 dan 24 hari)", () => {
    expect(panen(tanam("L1", "2026-12-01", { rambut: "2027-01-20" }))).toEqual({
      mulai: "2027-02-07",
      selesai: "2027-02-13",
      hari_menuju: 67,
      status: "menuju_panen",
      dari_rambut: true,
    });
    // Tanggal rambut tanpa tanggal tanam tetap memberi perkiraan.
    expect(panen(tanam("L1", null, { rambut: "2026-11-10" })).status).toBe("sedang_panen");
  });

  it("parameter rambut kosong: Sawala memakai bawaan 18 dan 24 hari (§13.1), bukan kembali ke tanggal tanam", () => {
    const p = param({ hari_rambut_ke_panen_awal: 20, hari_rambut_ke_panen_akhir: null });
    expect(panen(tanam("L1", "2026-12-01", { rambut: "2027-01-20" }), {}, p)).toMatchObject({
      mulai: "2027-02-09",
      selesai: "2027-02-13",
      dari_rambut: true,
    });
  });

  it("status: sedang panen (termasuk hari terakhir), lewat, belum diketahui", () => {
    expect(panen(tanam("L1", "2026-12-01"), { hariIni: "2027-02-07" })).toMatchObject({ status: "sedang_panen", hari_menuju: null });
    expect(panen(tanam("L1", "2026-12-01"), { hariIni: "2027-02-17" })).toMatchObject({ status: "sedang_panen", hari_menuju: null });
    expect(panen(tanam("L1", "2026-12-01"), { hariIni: "2027-02-18" })).toMatchObject({ status: "lewat", hari_menuju: null });
    expect(panen(tanam("L1", null))).toEqual({ mulai: null, selesai: null, hari_menuju: null, status: "belum_diketahui", dari_rambut: false });
    // Umur panen akhir kosong (mode setia, tanpa bawaan): selesai belum diketahui, sudah mulai berarti sedang panen.
    // Sawala mengisi bawaan 78 HST, sehingga 2026-09-01 + 78 = 2026-11-18 dan statusnya lewat.
    const p = param({ umur_panen_akhir_hst: null });
    expect(panen(tanam("L1", "2026-09-01"), { setia: true }, p)).toMatchObject({ selesai: null, status: "sedang_panen" });
    expect(panen(tanam("L1", "2026-09-01"), {}, p)).toMatchObject({ selesai: "2026-11-18", status: "lewat" });
    expect(labelTanaman("status_panen", "menuju_panen")).toBe("Menuju panen");
  });
});

describe("PL-6 kegiatan terakhir, PL-7 Orang-HOK lahan, PL-8 rencana kerja belum selesai", () => {
  const kegiatan = [
    keg({ id: "awal", tanggal: "2026-08-20", jumlah_pekerja: 10 }), // sebelum musim berjalan dibuka
    keg({ id: "k1", tanggal: "2026-11-25", jumlah_pekerja: 2, porsi_hok: 0.5 }),
    keg({ id: "k2", tanggal: "2026-11-28", jumlah_pekerja: 3 }),
    keg({ id: "k3", tanggal: "2026-11-28", jumlah_pekerja: 4 }), // tanggal sama, dicatat sesudah k2
    keg({ id: "k4", tanggal: "2026-11-26", jumlah_pekerja: null }), // dicatat paling akhir, tanggal lebih awal
    keg({ id: "r1", tanggal: "2026-12-05", status: "rencana", jumlah_pekerja: 9 }),
    keg({ id: "r0", tanggal: "2026-08-01", status: "rencana" }), // rencana sebelum musim
    keg({ id: "x", tanggal: "2026-11-29", unit_id: "L2", jumlah_pekerja: 5 }),
  ];

  it("Sawala: hanya kegiatan dalam musim berjalan; terakhir = tanggal terakhir, lalu yang dicatat terakhir", () => {
    const h = hitung({ kegiatan }, tanaman());
    const l1 = lahan(h, "L1");
    expect(l1.kegiatan_terakhir).toEqual({ kegiatan_id: "k3", tanggal: "2026-11-28" });
    expect(l1.orang_hok).toBe(1 + 3 + 4);
    expect(l1.orang_hok_per_1000).toBeCloseTo((8 / 5000) * 1000, 12);
    expect(l1.rencana_belum_selesai).toBe(1);
    expect(lahan(h, "L2").orang_hok).toBe(5);
  });

  it("mode setia: semua kegiatan lahan; terakhir = baris terhitung paling bawah (ATURAN 19 no. 8)", () => {
    const h = hitung({ kegiatan }, tanaman(), { setia: true });
    const l1 = lahan(h, "L1");
    expect(l1.kegiatan_terakhir).toEqual({ kegiatan_id: "k4", tanggal: "2026-11-26" });
    expect(l1.orang_hok).toBe(10 + 1 + 3 + 4);
    expect(l1.rencana_belum_selesai).toBe(2);
  });

  it("musim berjalan sudah ditutup: kegiatan sesudah tanggal tutup tidak dihitung", () => {
    const s = { ...dataHitungUji().siklus[0], status: "ditutup" as const, tanggal_tutup: "2026-11-27" };
    const l1 = lahan(hitung({ kegiatan, siklus: [s] }, tanaman()), "L1");
    expect(l1.kegiatan_terakhir).toEqual({ kegiatan_id: "k4", tanggal: "2026-11-26" });
    expect(l1.orang_hok).toBe(1);
    expect(l1.rencana_belum_selesai).toBe(0);
  });

  it("musim tanpa tanggal buka, atau tanpa musim berjalan: semua kegiatan lahan", () => {
    const s = { ...dataHitungUji().siklus[0], tanggal_buka: null };
    const tanpaBuka = lahan(hitung({ kegiatan, siklus: [s] }, tanaman()), "L1");
    expect(tanpaBuka.orang_hok).toBe(18);
    expect(tanpaBuka.rencana_belum_selesai).toBe(2);
    expect(tanpaBuka.kegiatan_terakhir?.kegiatan_id).toBe("k3");

    const p = dataHitungUji().pengaturan;
    const h = hitung({ kegiatan, pengaturan: { ...p, siklus_berjalan_id: null } }, tanaman({ tanam: [tanam("L1", "2026-12-01")] }));
    expect(h.siklus_id).toBeNull();
    const l1 = lahan(h, "L1");
    expect(l1.fase.kode).toBe("belum_ada_tanggal_tanam");
    expect(l1.umur_panen).toEqual({ awal: null, akhir: null });
    expect(l1.panen.status).toBe("belum_diketahui");
    expect(l1.orang_hok).toBe(18);
    expect(l1.rencana_belum_selesai).toBe(2);
  });

  it("tanpa kegiatan: terakhir kosong, Orang-HOK 0; luas kosong atau 0: per 1.000 m² kosong", () => {
    const h = hitung({ unit: [unit("L1", null, 1), unit("L2", 0, 2), unit("L3", 1000, 3)], kegiatan: [keg({ unit_id: "L1" })] }, tanaman());
    expect(lahan(h, "L1").orang_hok).toBe(1);
    expect(lahan(h, "L1").orang_hok_per_1000).toBeNull();
    expect(lahan(h, "L2").orang_hok_per_1000).toBeNull();
    expect(lahan(h, "L3").kegiatan_terakhir).toBeNull();
    expect(lahan(h, "L3").orang_hok).toBe(0);
    expect(lahan(h, "L3").orang_hok_per_1000).toBe(0);
  });
});
