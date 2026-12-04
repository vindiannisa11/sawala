/**
 * Uji keluarga PL biaya (ATURAN §13.2, §13.3, §13.5, §13.6) dengan data buatan kecil.
 * Kode: PL-9, PL-10, PL-11, PL-12, PL-13, PL-14, PL-15, PL-16, PL-17, PL-18, PL-19 (hitungBiayaUnit),
 * PL-28, PL-29, PL-30, PL-31 (kartuUnit), PL-33 (rencana dan realisasi per lahan per musim).
 * Kasus tepi: nilai kosong (jumlah transaksi, kuantitas lahan, harga satuan, luas, jumlah lumpsum), lahan tidak aktif,
 * lahan belum ditentukan dan lahan tidak dikenal, transaksi tanpa sub kategori, musim tidak dikenal, siklus
 * persiapan, keikutsertaan sebagian lahan, pos tanpa rincian lahan, pembulatan PL-19, kontrol PL-31 gagal,
 * sub kategori tidak aktif, mode setia dan Sawala, serta kemandirian dari nama.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungAnggaran,
  hitungBiayaUnit,
  hitungInti,
  kartuUnit,
  type AnggaranPosHitung,
  type AnggaranPosUnitHitung,
  type DataHitung,
  type HasilBiayaUnit,
  type KategoriHitung,
  type OpsiHitung,
  type SiklusHitung,
  type SubKategoriHitung,
  type TransaksiHitung,
  type UnitHitung,
} from "@/inti/hitung";
import { statusAnggaranUnit } from "@/inti/hitung/biaya-unit";
import { bulat, bulatAtas } from "@/inti/hitung/bantu";
import { statusAnggaran } from "@/inti/hitung/anggaran";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";

// ---------------------------------------------------------------------------
// Pembangun data
// ---------------------------------------------------------------------------

const unit = (id: string, ukuran: number | null, urutan: number, aktif = true): UnitHitung => ({
  id,
  kode: id,
  nama: null,
  kepemilikan: "sewa",
  ukuran,
  aktif,
  urutan,
});

/** Nama sengaja bukan nama isi awal: aturan memakai peran kategori dan jenis sub kategori. */
const KATEGORI: KategoriHitung[] = [
  { id: "kTanah", nama: "K-A", peran: "tanah", urutan: 1, aktif: true },
  { id: "kTk", nama: "K-B", peran: "tenaga_kerja", urutan: 2, aktif: true },
  { id: "kSap", nama: "K-C", peran: "saprodi", urutan: 3, aktif: true },
  { id: "kSewa", nama: "K-D", peran: "sewa", urutan: 4, aktif: true },
  { id: "kOps", nama: "K-E", peran: null, urutan: 5, aktif: true },
  { id: "kKas", nama: "K-F", peran: "kasbon_pengelola", urutan: 6, aktif: true },
  // Kategori BU tanpa peran: masuk PL-33 dan kartu (jenis BU), tidak masuk PL-16 (peran).
  { id: "kLain", nama: "K-G", peran: null, urutan: 7, aktif: true },
];

const SUB: SubKategoriHitung[] = [
  { id: "sTanah", kategori_id: "kTanah", nama: "S1", jenis: "investasi", urutan: 1, aktif: true },
  { id: "sTk1", kategori_id: "kTk", nama: "S2", jenis: "biaya_usahatani", urutan: 2, aktif: true },
  { id: "sTk2", kategori_id: "kTk", nama: "S3", jenis: "biaya_usahatani", urutan: 3, aktif: true },
  { id: "sSap", kategori_id: "kSap", nama: "S4", jenis: "biaya_usahatani", urutan: 4, aktif: true },
  { id: "sSewa", kategori_id: "kSewa", nama: "S5", jenis: "biaya_usahatani", urutan: 5, aktif: true },
  { id: "sOps", kategori_id: "kOps", nama: "S6", jenis: "biaya_umum", urutan: 6, aktif: true },
  { id: "sKas", kategori_id: "kKas", nama: "S7", jenis: "piutang_pengelola", urutan: 7, aktif: true },
  { id: "sLain", kategori_id: "kLain", nama: "S8", jenis: "biaya_usahatani", urutan: 8, aktif: true },
  // Sub kategori BU tidak aktif, di urutan akhir tetapi milik kategori kTk.
  { id: "sLama", kategori_id: "kTk", nama: "S9", jenis: "biaya_usahatani", urutan: 9, aktif: false },
];

const siklus = (id: string, jenis: SiklusHitung["jenis"], urutan: number): SiklusHitung => ({
  id,
  nama: id,
  komoditas: null,
  jenis,
  tahun_usaha_id: "th1",
  tanggung_biaya_bersama: jenis === "produksi",
  status: "terbuka",
  tanggal_buka: null,
  tanggal_tutup: null,
  gagal_panen: false,
  urutan,
});

let nPos = 0;
function pos(o: Partial<AnggaranPosHitung>): AnggaranPosHitung {
  nPos++;
  return {
    id: `p${nPos}`,
    kelompok: null,
    uraian: `pos ${nPos}`,
    satuan_id: null,
    harga_satuan: 1000,
    cara_kuantitas: "total",
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: 1,
    jumlah: null,
    sub_kategori_id: "sOps",
    siklus_id: null,
    urutan: nPos,
    ...o,
  };
}

let nIsian = 0;
const isian = (pos_id: string, unit_id: string, kuantitas: number | null): AnggaranPosUnitHitung => ({
  id: `pu${++nIsian}`,
  pos_id,
  unit_id,
  kuantitas,
});

let nTr = 0;
function tr(o: Partial<TransaksiHitung>): TransaksiHitung {
  nTr++;
  return {
    id: `t${nTr}`,
    tanggal: "2026-11-10",
    no_bukti: `TR-${nTr}`,
    sub_kategori_id: "sOps",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: null,
    tahun_usaha_id: null,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: 0,
    status: "lunas",
    dibayar_ke: null,
    sumber_dana: "kas_pemodal",
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}
const diLahan = (unit_id: string) => ({ lingkup_unit: "unit" as const, unit_id });

/**
 * Skenario utama. Lahan A 1.000 m², B 3.000 m², C luas kosong (porsi 0), X tidak aktif 500 m².
 * Luas total 4.000: porsi A 0,25, B 0,75. Siklus: sP persiapan, s1 produksi (tanpa catatan keikutsertaan: semua lahan
 * aktif), s2 produksi yang hanya diikuti A.
 */
function skenario(): DataHitung {
  const posList = [
    // p1 per ukuran 1,5/1.000 m², bulat ke atas per lahan: A 2, B 5, C belum diketahui (luas kosong).
    pos({ id: "p1", cara_kuantitas: "per_ukuran", kebutuhan_per_1000: 1.5, harga_satuan: 10_000, sub_kategori_id: "sSap", siklus_id: "s1" }),
    // p2 per unit: A 2, B belum diketahui, X 1.
    pos({ id: "p2", cara_kuantitas: "per_unit", harga_satuan: 50_000, sub_kategori_id: "sTk1", siklus_id: "s1" }),
    // p3 total (tanpa rincian lahan), Sewa, musim Umum.
    pos({ id: "p3", cara_kuantitas: "total", kuantitas_total: 1, harga_satuan: 2_000_000, sub_kategori_id: "sSewa", siklus_id: null }),
    // p4 lumpsum (tanpa rincian lahan), siklus persiapan.
    pos({ id: "p4", cara_kuantitas: "lumpsum", jumlah: 300_000, sub_kategori_id: "sTk2", siklus_id: "sP" }),
    // p5 per unit Biaya Umum: bukan peran Tenaga Kerja/Saprodi/Sewa, tidak masuk PL-16.
    pos({ id: "p5", cara_kuantitas: "per_unit", harga_satuan: 1000, sub_kategori_id: "sOps", siklus_id: "s1" }),
    // p6 per unit dengan harga kosong: A 4, B 0.
    pos({ id: "p6", cara_kuantitas: "per_unit", harga_satuan: null, sub_kategori_id: "sSap", siklus_id: "s1" }),
    // p7 per ukuran 'bulat_total': per lahan tidak dibulatkan (A 0,3; B 0,9; C belum diketahui).
    pos({ id: "p7", cara_kuantitas: "per_ukuran", kebutuhan_per_1000: 0.3, cara_pembulatan: "bulat_total", sub_kategori_id: "sSap", siklus_id: "s2" }),
    // p8 per unit pada kategori BU tanpa peran.
    pos({ id: "p8", cara_kuantitas: "per_unit", harga_satuan: 7_000, sub_kategori_id: "sLain", siklus_id: "s1" }),
    // p9 total pada s2: dibagi ke lahan yang ikut s2 (A saja).
    pos({ id: "p9", cara_kuantitas: "total", kuantitas_total: 10, harga_satuan: 1000, sub_kategori_id: "sSap", siklus_id: "s2" }),
    // p10 lumpsum belum diketahui pada s2.
    pos({ id: "p10", cara_kuantitas: "lumpsum", jumlah: null, sub_kategori_id: "sSewa", siklus_id: "s2" }),
  ];
  return dataHitungUji({
    unit: [unit("A", 1000, 1), unit("B", 3000, 2), unit("C", null, 3), unit("X", 500, 4, false)],
    siklus: [siklus("sP", "persiapan", 0), siklus("s1", "produksi", 1), siklus("s2", "produksi", 2)],
    kategori: KATEGORI,
    sub_kategori: SUB,
    anggaran_pos: posList,
    anggaran_pos_unit: [
      isian("p2", "A", 2),
      isian("p2", "B", null),
      isian("p2", "X", 1),
      isian("p5", "A", 3),
      isian("p6", "A", 4),
      isian("p6", "B", 0),
      isian("p8", "A", 1),
    ],
    transaksi: [
      tr({ ...diLahan("A"), sub_kategori_id: "sTk1", siklus_id: "s1", jumlah: 100_000 }),
      tr({ ...diLahan("A"), sub_kategori_id: "sTanah", jumlah: 5_000_000 }),
      tr({ sub_kategori_id: "sSap", siklus_id: "s1", jumlah: 400_000, status: "kasbon" }),
      tr({ ...diLahan("B"), sub_kategori_id: "sSewa", jumlah: 1_000_000, status: "belum_bayar" }),
      tr({ lingkup_unit: "belum", sub_kategori_id: "sTk1", siklus_id: "s1", jumlah: 50_000 }),
      // Lahan tidak dikenal: dihitung "belum ditentukan".
      tr({ ...diLahan("ZZ"), sub_kategori_id: "sTk1", jumlah: 25_000 }),
      // Lahan tidak aktif yang punya transaksi.
      tr({ ...diLahan("X"), sub_kategori_id: "sTk1", siklus_id: "sP", jumlah: 70_000 }),
      tr({ sub_kategori_id: "sOps", jumlah: 200_000 }),
      tr({ ...diLahan("A"), sub_kategori_id: "sOps", siklus_id: "s1", jumlah: 30_000 }),
      tr({ sub_kategori_id: "sTanah", jumlah: 900_000 }),
      // Tanpa sub kategori: tidak masuk kategori mana pun (selisih KD-3).
      tr({ ...diLahan("A"), sub_kategori_id: null, jumlah: 11_111 }),
      // TX-1: jumlah kosong diisi kuantitas × harga.
      tr({ ...diLahan("A"), sub_kategori_id: "sTk1", siklus_id: "sP", jumlah: null, kuantitas: 2, harga_satuan: 10_000 }),
      // Nilai kosong: dihitung 0.
      tr({ ...diLahan("A"), sub_kategori_id: "sTk1", siklus_id: "s1", jumlah: null }),
      // Musim tidak dikenal: dihitung Umum.
      tr({ ...diLahan("B"), sub_kategori_id: "sTk1", siklus_id: "hilang", jumlah: 60_000 }),
      tr({ sub_kategori_id: "sTk2", siklus_id: "sP", jumlah: 80_000 }),
      tr({ sub_kategori_id: "sKas", jumlah: 300_000 }),
    ],
    masukan_modul: { keikutsertaan: [{ siklus_id: "s2", unit_id: "A" }], unit_belum_mulai: null },
  });
}

function hitung(d: DataHitung, o: Partial<OpsiHitung> = {}) {
  const k = buatKonteksHitung(d, opsiUji(o));
  const anggaran = hitungAnggaran(k);
  const biaya_unit = hitungBiayaUnit(k, { anggaran });
  return { k, anggaran, biaya_unit, kartu: (id: string, bu: HasilBiayaUnit = biaya_unit) => kartuUnit(k, { anggaran, biaya_unit: bu }, id) };
}

const u = (h: HasilBiayaUnit, id: string) => h.unit.find((x) => x.unit_id === id)!;

// ---------------------------------------------------------------------------
// PL-9 sampai PL-15
// ---------------------------------------------------------------------------

describe("PL-9 sampai PL-15: realisasi per lahan", () => {
  const { biaya_unit: h } = hitung(skenario());

  it("PL-9: per kategori untuk tiap lahan, Umum, dan belum ditentukan; semua status transaksi dihitung", () => {
    // Lahan aktif menurut urutan, lalu lahan tidak aktif yang punya transaksi.
    expect(h.unit.map((x) => x.unit_id)).toEqual(["A", "B", "C", "X"]);
    expect(u(h, "A").per_kategori).toEqual({ kTanah: 5_000_000, kTk: 120_000, kSap: 0, kSewa: 0, kOps: 30_000, kKas: 0, kLain: 0 });
    // Transaksi tanpa sub kategori (11.111) tidak masuk jumlah per lahan.
    expect(u(h, "A").total_semua_kategori).toBe(5_150_000);
    expect(u(h, "B").per_kategori).toMatchObject({ kSewa: 1_000_000, kTk: 60_000 });
    expect(u(h, "B").total_semua_kategori).toBe(1_060_000);
    expect(u(h, "X").total_semua_kategori).toBe(70_000);
    expect(u(h, "C").total_semua_kategori).toBe(0);
    expect(h.umum.per_kategori).toEqual({ kTanah: 900_000, kTk: 80_000, kSap: 400_000, kSewa: 0, kOps: 200_000, kKas: 300_000, kLain: 0 });
    expect(h.umum.total).toBe(1_880_000);
    // Lingkup 'belum' dan lahan yang tidak dikenal.
    expect(h.belum_ditentukan.total).toBe(75_000);
    expect(h.belum_ditentukan.per_kategori.kTk).toBe(75_000);
  });

  it("PL-9: Σ semua kolom = total transaksi − transaksi tanpa kategori (bahan KD-3)", () => {
    const totalPl9 = h.unit.reduce((a, x) => a + x.total_semua_kategori, 0) + h.umum.total + h.belum_ditentukan.total;
    expect(totalPl9).toBe(8_246_111 - 11_111);
  });

  it("PL-10: per 1.000 m²; kosong bila luas kosong", () => {
    expect(u(h, "A").per_1000).toBe(5_150_000);
    expect(u(h, "X").per_1000).toBe(140_000);
    expect(u(h, "C").per_1000).toBeNull();
  });

  it("PL-11: BU langsung per siklus (persiapan, produksi, lalu Umum; musim tidak dikenal = Umum)", () => {
    expect(u(h, "A").bu_langsung).toBe(120_000);
    expect(u(h, "A").bu_langsung_per_siklus).toEqual([
      { siklus_id: "sP", jumlah: 20_000 },
      { siklus_id: "s1", jumlah: 100_000 },
      { siklus_id: "s2", jumlah: 0 },
      { siklus_id: null, jumlah: 0 },
    ]);
    expect(u(h, "B").bu_langsung_per_siklus.at(-1)).toEqual({ siklus_id: null, jumlah: 1_060_000 });
    expect(h.bu_umum).toBe(480_000);
    expect(h.umum_rinci.bu_per_siklus).toEqual([
      { siklus_id: "sP", jumlah: 80_000 },
      { siklus_id: "s1", jumlah: 400_000 },
      { siklus_id: "s2", jumlah: 0 },
      { siklus_id: null, jumlah: 0 },
    ]);
  });

  it("PL-12, PL-13: bagian BU bersama menurut porsi luas; total, per 1.000 m², porsi BU kebun", () => {
    expect(u(h, "A").porsi_luas).toBe(0.25);
    expect(u(h, "A").bu_bersama).toBe(120_000);
    expect(u(h, "B").bu_bersama).toBe(360_000);
    expect(u(h, "C").bu_bersama).toBe(0);
    expect(u(h, "X").bu_bersama).toBe(0);
    expect(u(h, "A").bu_total).toBe(240_000);
    expect(u(h, "B").bu_total).toBe(1_420_000);
    expect(u(h, "A").bu_per_1000).toBe(240_000);
    expect(u(h, "C").bu_per_1000).toBeNull();
    expect(u(h, "A").porsi_bu_kebun).toBeCloseTo(240_000 / 1_730_000, 12);
    expect(h.unit.reduce((a, x) => a + (x.porsi_bu_kebun ?? 0), 0)).toBeCloseTo(1, 12);
  });

  it("PL-13: porsi BU kebun kosong bila Σ total BU 0", () => {
    const d = dataHitungUji({ unit: [unit("A", 1000, 1)], kategori: KATEGORI, sub_kategori: SUB });
    expect(hitung(d).biaya_unit.unit[0].porsi_bu_kebun).toBeNull();
  });

  it("PL-14: biaya umum langsung dan bagian bersama; PL-15: investasi langsung, Umum tidak dibagi", () => {
    expect(u(h, "A").biaya_umum_langsung).toBe(30_000);
    expect(u(h, "A").biaya_umum_bersama).toBe(50_000);
    expect(u(h, "B").biaya_umum_bersama).toBe(150_000);
    expect(h.umum_rinci.biaya_umum).toBe(200_000);
    expect(u(h, "A").investasi_langsung).toBe(5_000_000);
    expect(u(h, "B").investasi_langsung).toBe(0);
    expect(h.umum_rinci.investasi).toBe(900_000);
  });
});

// ---------------------------------------------------------------------------
// PL-16 sampai PL-19
// ---------------------------------------------------------------------------

describe("PL-16 sampai PL-19: rencana dibanding realisasi per lahan", () => {
  it("PL-16, PL-17 (Sawala): kuantitas lahan × harga, peran TK/Saprodi/Sewa; kosong dihitung 0 dan dicatat", () => {
    const { biaya_unit: h } = hitung(skenario());
    // A: p1 20.000 + p2 100.000 + p6 (harga kosong) 0 + p7 300; p5 (Biaya Umum) dan p8 (tanpa peran) tidak masuk.
    expect(u(h, "A").rencana_bu).toBeCloseTo(120_300, 6);
    expect(u(h, "A").pos_belum_diketahui).toBe(1);
    // B: p1 50.000 + p7 900; p2 belum diketahui; p6 kuantitas 0 dengan harga kosong tidak dicatat.
    expect(u(h, "B").rencana_bu).toBeCloseTo(50_900, 6);
    expect(u(h, "B").pos_belum_diketahui).toBe(1);
    // C (luas kosong): p1 dan p7 belum diketahui.
    expect(u(h, "C").rencana_bu).toBe(0);
    expect(u(h, "C").pos_belum_diketahui).toBe(2);
    // X tidak aktif: isian per unit tetap berlaku.
    expect(u(h, "X").rencana_bu).toBe(50_000);
    // Pos tanpa rincian lahan (p3 2.000.000, p4 300.000, p9 10.000, p10 kosong = 0) tidak dibagi.
    expect(h.rencana_bu_tanpa_rincian).toBe(2_310_000);
  });

  it("PL-17 mode setia: harga kosong dihitung 0 tanpa dicatat (Excel hanya memeriksa ? pada kuantitas)", () => {
    const { biaya_unit: h } = hitung(skenario(), { setia: true });
    expect(u(h, "A").pos_belum_diketahui).toBe(0);
    expect(u(h, "A").rencana_bu).toBeCloseTo(120_300, 6);
    expect(u(h, "B").pos_belum_diketahui).toBe(1);
  });

  it("PL-18: realisasi = PL-13, selisih, persen bila rencana > 0, rencana per 1.000 m²", () => {
    const { biaya_unit: h } = hitung(skenario());
    expect(u(h, "A").selisih).toBeCloseTo(120_300 - 240_000, 6);
    expect(u(h, "A").persen).toBeCloseTo(240_000 / 120_300, 12);
    expect(u(h, "A").rencana_per_1000).toBeCloseTo(120_300, 6);
    expect(u(h, "C").persen).toBeNull();
    expect(u(h, "C").rencana_per_1000).toBeNull();
    expect(u(h, "X").selisih).toBe(50_000 - 70_000);
  });

  it("PL-19: rencana belum lengkap; setia dan Sawala berbeda bila ada harga kosong", () => {
    const sawala = hitung(skenario()).biaya_unit;
    const setia = hitung(skenario(), { setia: true }).biaya_unit;
    expect(u(sawala, "A").status).toBe("rencana_belum_lengkap");
    expect(u(setia, "A").status).toBe("melebihi");
    expect(u(sawala, "B").status).toBe("rencana_belum_lengkap");
    expect(u(sawala, "X").status).toBe("melebihi");
  });

  it("PL-19 (statusAnggaranUnit): butir 5 dan 6 membandingkan rupiah bulat; butir 7 tidak dibulatkan", () => {
    const st = (rencana: number, realisasi: number, pos_belum_diketahui = 0) => statusAnggaranUnit({ rencana, realisasi, pos_belum_diketahui });
    expect(st(1000, 1000.4)).toBe("sesuai");
    expect(statusAnggaran({ rencana: 1000, realisasi: 1000.4, pos_belum_diketahui: 0 })).toBe("melebihi");
    expect(st(1000, 999.6)).toBe("sesuai");
    expect(st(1000, 1000.5)).toBe("melebihi");
    expect(st(1000.4, 1000)).toBe("sesuai");
    expect(st(1000, 900)).toBe("hampir_habis");
    expect(st(1000, 899.6)).toBe("dalam_rencana");
    expect(st(0, 5)).toBe("tidak_dianggarkan");
    expect(st(1000, 0)).toBe("belum_terealisasi");
    expect(st(0, 0)).toBe("nihil");
    expect(st(1000, 5000, 1)).toBe("rencana_belum_lengkap");
  });

  it("PL-19 dari data: realisasi 1.000,4 terhadap rencana 1.000 → Sesuai rencana", () => {
    const d = dataHitungUji({
      unit: [unit("A", 1000, 1)],
      kategori: KATEGORI,
      sub_kategori: SUB,
      anggaran_pos: [pos({ id: "q1", cara_kuantitas: "per_unit", harga_satuan: 1000, sub_kategori_id: "sTk1", siklus_id: "s1" })],
      anggaran_pos_unit: [isian("q1", "A", 1)],
      transaksi: [tr({ ...diLahan("A"), sub_kategori_id: "sTk1", siklus_id: "s1", jumlah: 1000.4 })],
    });
    expect(hitung(d).biaya_unit.unit[0].status).toBe("sesuai");
  });
});

// ---------------------------------------------------------------------------
// PL-28 sampai PL-31: kartu lahan
// ---------------------------------------------------------------------------

describe("PL-28 sampai PL-31: kartu lahan", () => {
  it("PL-28, PL-29, PL-30 lahan A (Sawala): baris sub kategori BU, rencana belum diketahui, selisih dan persen", () => {
    const { kartu } = hitung(skenario());
    const ka = kartu("A");
    // sLama (tidak aktif, tanpa angka) dilewati; urutan kategori lalu sub kategori.
    expect(ka.baris.map((b) => b.sub_kategori_id)).toEqual(["sTk1", "sTk2", "sSap", "sSewa", "sLain"]);
    const b = Object.fromEntries(ka.baris.map((x) => [x.sub_kategori_id, x]));
    expect(b.sTk1).toMatchObject({ kategori_id: "kTk", rencana: 100_000, langsung: 120_000, bersama: 0, total: 120_000, selisih: -20_000, status: "melebihi" });
    expect(b.sTk1.persen).toBeCloseTo(1.2, 12);
    // Rencana nol yang diketahui: selisih angka, persen kosong.
    expect(b.sTk2).toMatchObject({ rencana: 0, langsung: 0, bersama: 20_000, total: 20_000, selisih: -20_000, persen: null, status: "tidak_dianggarkan" });
    // Harga kosong pada p6 → rencana belum diketahui di Sawala: selisih dan persen kosong.
    expect(b.sSap).toMatchObject({ rencana: null, bersama: 100_000, selisih: null, persen: null, status: "rencana_belum_lengkap" });
    expect(b.sSewa).toMatchObject({ rencana: 0, total: 0, selisih: 0, persen: null, status: "nihil" });
    expect(b.sLain).toMatchObject({ rencana: 7_000, total: 0, status: "belum_terealisasi" });
    expect(ka.jumlah).toEqual({ rencana: 107_000, pos_belum_diketahui: 1, langsung: 120_000, bersama: 120_000, total: 240_000 });
    // PL-31: Σ total kartu = PL-13 lahan A.
    expect(ka.kontrol).toBe("ok");
  });

  it("PL-28, PL-30 mode setia: harga kosong dihitung 0 (rencana diketahui)", () => {
    const ka = hitung(skenario(), { setia: true }).kartu("A");
    const sap = ka.baris.find((x) => x.sub_kategori_id === "sSap")!;
    expect(sap.rencana).toBeCloseTo(20_300, 6);
    expect(sap.status).toBe("melebihi");
    expect(ka.jumlah.rencana).toBeCloseTo(127_300, 6);
    expect(ka.jumlah.pos_belum_diketahui).toBe(0);
  });

  it("PL-30 baris jumlah: Sawala menghitung pos belum diketahui, setia menghitung baris Rencana ? (AL I139)", () => {
    // C: p1 dan p7 (dua pos sub kategori yang sama) belum diketahui.
    expect(hitung(skenario()).kartu("C").jumlah.pos_belum_diketahui).toBe(2);
    expect(hitung(skenario(), { setia: true }).kartu("C").jumlah.pos_belum_diketahui).toBe(1);
    expect(hitung(skenario()).kartu("C").kontrol).toBe("ok");
  });

  it("PL-31: kontrol CEK bila Σ total kartu berbeda ≥ 1 dari PL-13", () => {
    const { biaya_unit, kartu } = hitung(skenario());
    const ubah = (selisih: number): HasilBiayaUnit => ({
      ...biaya_unit,
      unit: biaya_unit.unit.map((x) => (x.unit_id === "A" ? { ...x, bu_total: x.bu_total + selisih } : x)),
    });
    expect(kartu("A", ubah(0.9)).kontrol).toBe("ok");
    expect(kartu("A", ubah(1)).kontrol).toBe("cek");
  });

  it("PL-29, PL-31: sub kategori tidak aktif yang punya transaksi tetap tampil agar kontrol seimbang", () => {
    const d = skenario();
    d.transaksi.push(tr({ ...diLahan("A"), sub_kategori_id: "sLama", siklus_id: "s1", jumlah: 15_000 }));
    const ka = hitung(d).kartu("A");
    expect(ka.baris.map((b) => b.sub_kategori_id)).toEqual(["sTk1", "sTk2", "sLama", "sSap", "sSewa", "sLain"]);
    expect(ka.jumlah.total).toBe(255_000);
    expect(ka.kontrol).toBe("ok");
  });
});

// ---------------------------------------------------------------------------
// PL-33: rencana dan realisasi per lahan per musim
// ---------------------------------------------------------------------------

describe("PL-33: rencana dan realisasi per lahan per musim", () => {
  const { biaya_unit: h } = hitung(skenario());
  const baris = (siklus_id: string, unit_id: string, sub: string) =>
    h.rencana_realisasi_musim.find((x) => x.siklus_id === siklus_id && x.unit_id === unit_id && x.sub_kategori_id === sub)!;

  it("baris lengkap per siklus (Umum tidak ikut): lahan yang ikut dan lahan lain yang punya angka × semua sub kategori BU", () => {
    const pasangan = (s: string) => [...new Set(h.rencana_realisasi_musim.filter((x) => x.siklus_id === s).map((x) => x.unit_id))];
    // Persiapan tanpa catatan keikutsertaan: semua lahan aktif; X ikut karena punya transaksi langsung.
    expect(pasangan("sP")).toEqual(["A", "B", "C", "X"]);
    // s1 tanpa catatan keikutsertaan: semua lahan aktif; X karena isian per unit p2.
    expect(pasangan("s1")).toEqual(["A", "B", "C", "X"]);
    // s2 hanya diikuti A; B dan C punya kuantitas per ukuran (p7).
    expect(pasangan("s2")).toEqual(["A", "B", "C"]);
    const subA = h.rencana_realisasi_musim.filter((x) => x.siklus_id === "s1" && x.unit_id === "A").map((x) => x.sub_kategori_id);
    expect(subA).toEqual(["sTk1", "sTk2", "sSap", "sSewa", "sLain"]);
    expect(h.rencana_realisasi_musim.every((x) => x.siklus_id != null)).toBe(true);
    expect(h.rencana_realisasi_musim).toHaveLength(3 * 4 * 5 - 5);
  });

  it("siklus persiapan: pos lumpsum dibagi ke lahan aktif menurut luas; realisasi langsung + bersama", () => {
    expect(baris("sP", "A", "sTk2")).toMatchObject({ rencana: 75_000, realisasi_langsung: 0, realisasi_bersama: 20_000, realisasi: 20_000, selisih: 55_000, status: "dalam_rencana" });
    expect(baris("sP", "B", "sTk2")).toMatchObject({ rencana: 225_000, realisasi_bersama: 60_000 });
    expect(baris("sP", "C", "sTk2")).toMatchObject({ rencana: 0, realisasi: 0, persen: null, status: "nihil" });
    expect(baris("sP", "A", "sTk1")).toMatchObject({ rencana: 0, realisasi_langsung: 20_000, status: "tidak_dianggarkan" });
    expect(baris("sP", "X", "sTk1")).toMatchObject({ realisasi_langsung: 70_000, realisasi_bersama: 0 });
  });

  it("musim produksi: kuantitas lahan × harga; kosong dicatat; bagian bersama musim itu × porsi luas", () => {
    expect(baris("s1", "A", "sTk1")).toMatchObject({ rencana: 100_000, realisasi: 100_000, status: "sesuai" });
    expect(baris("s1", "A", "sSap")).toMatchObject({ rencana: 20_000, pos_belum_diketahui: 1, realisasi_bersama: 100_000, status: "rencana_belum_lengkap" });
    expect(baris("s1", "B", "sTk1")).toMatchObject({ rencana: 0, pos_belum_diketahui: 1 });
    expect(baris("s1", "B", "sSap")).toMatchObject({ rencana: 50_000, pos_belum_diketahui: 0, realisasi_bersama: 300_000 });
    expect(baris("s1", "A", "sLain")).toMatchObject({ rencana: 7_000, status: "belum_terealisasi" });
    expect(baris("s1", "X", "sTk1")).toMatchObject({ rencana: 50_000, realisasi: 0 });
  });

  it("keikutsertaan sebagian: pos total dibagi hanya ke lahan yang ikut; lumpsum kosong dicatat pada lahan yang ikut", () => {
    expect(baris("s2", "A", "sSap").rencana).toBeCloseTo(10_300, 6);
    expect(baris("s2", "B", "sSap").rencana).toBeCloseTo(900, 6);
    expect(baris("s2", "C", "sSap").pos_belum_diketahui).toBe(1);
    expect(baris("s2", "A", "sSewa").pos_belum_diketahui).toBe(1);
    expect(baris("s2", "B", "sSewa").pos_belum_diketahui).toBe(0);
  });

  it("Σ luas lahan yang ikut 0: pos tanpa rincian tidak bisa dibagi dan dicatat belum diketahui", () => {
    const d = dataHitungUji({
      unit: [unit("A", null, 1)],
      kategori: KATEGORI,
      sub_kategori: SUB,
      anggaran_pos: [pos({ cara_kuantitas: "total", kuantitas_total: 2, harga_satuan: 1000, sub_kategori_id: "sTk1", siklus_id: "s1" })],
    });
    const r = hitung(d).biaya_unit.rencana_realisasi_musim.find((x) => x.unit_id === "A" && x.sub_kategori_id === "sTk1")!;
    expect(r).toMatchObject({ rencana: 0, pos_belum_diketahui: 1, status: "rencana_belum_lengkap" });
  });

  it("Σ rencana PL-33 pos per lahan + pos tanpa rincian = Σ rencana BU pos bermusim yang diketahui (tidak ada yang hilang)", () => {
    const { anggaran } = hitung(skenario());
    const bermusim = anggaran.pos.filter((p) => p.siklus_id != null && p.jenis === "biaya_usahatani");
    // p2 untuk B belum diketahui (0); p6 harga kosong (0); p7 C belum diketahui; p10 kosong.
    const diketahui = 20_000 + 50_000 + (100_000 + 50_000) + 300_000 + 300 + 900 + 7_000 + 10_000;
    expect(bermusim).toHaveLength(8);
    expect(h.rencana_realisasi_musim.reduce((a, x) => a + x.rencana, 0)).toBeCloseTo(diketahui, 6);
  });
});

describe("PL-33 realisasi berlahan Umum dibagi ke lahan yang ikut musim (keputusan 4 Desember 2026)", () => {
  // A 1.000, B 3.000, C 2.000 m², semuanya aktif (porsi luas 1/6, 1/2, 1/3). s1 hanya diikuti A dan B (Σ luas 4.000).
  // Rencana s1: lumpsum Saprodi 400.000 (A 100.000, B 300.000). Realisasi s1: Saprodi berlahan Umum 800.000,
  // A Tenaga Kerja 50.000, C Tenaga Kerja 30.000 (C tidak ikut, tetapi berbaris karena punya angka langsung).
  const data = (): DataHitung =>
    dataHitungUji({
      unit: [unit("A", 1000, 1), unit("B", 3000, 2), unit("C", 2000, 3)],
      siklus: [siklus("s1", "produksi", 1)],
      kategori: KATEGORI,
      sub_kategori: SUB,
      anggaran_pos: [pos({ cara_kuantitas: "lumpsum", jumlah: 400_000, sub_kategori_id: "sSap", siklus_id: "s1" })],
      transaksi: [
        tr({ sub_kategori_id: "sSap", siklus_id: "s1", jumlah: 800_000 }),
        tr({ ...diLahan("A"), sub_kategori_id: "sTk1", siklus_id: "s1", jumlah: 50_000 }),
        tr({ ...diLahan("C"), sub_kategori_id: "sTk1", siklus_id: "s1", jumlah: 30_000 }),
      ],
      masukan_modul: {
        keikutsertaan: [
          { siklus_id: "s1", unit_id: "A" },
          { siklus_id: "s1", unit_id: "B" },
        ],
        unit_belum_mulai: null,
      },
    });
  const baris33 = (h: HasilBiayaUnit, unit_id: string, sub: string) =>
    h.rencana_realisasi_musim.find((x) => x.siklus_id === "s1" && x.unit_id === unit_id && x.sub_kategori_id === sub)!;

  it("Sawala: bagian bersama = luas ÷ Σ luas lahan yang ikut musim (porsi yang sama dengan rencana tanpa rincian)", () => {
    const h = hitung(data()).biaya_unit;
    expect(baris33(h, "A", "sSap")).toMatchObject({ rencana: 100_000, realisasi_bersama: 200_000, realisasi: 200_000 });
    expect(baris33(h, "B", "sSap")).toMatchObject({ rencana: 300_000, realisasi_bersama: 600_000, realisasi: 600_000 });
    // C tidak ikut: tanpa bagian bersama (aturan lama: 800.000 × 1/3).
    expect(baris33(h, "C", "sSap")).toMatchObject({ rencana: 0, realisasi_bersama: 0, realisasi: 0 });
    expect(baris33(h, "C", "sTk1")).toMatchObject({ realisasi_langsung: 30_000, realisasi_bersama: 0 });
    // Tidak ada yang hilang: Σ bagian bersama = BU berlahan Umum musim itu.
    const bersama = h.rencana_realisasi_musim.filter((x) => x.siklus_id === "s1").reduce((a, x) => a + x.realisasi_bersama, 0);
    expect(bersama).toBeCloseTo(800_000, 6);
  });

  it("lahan aktif yang tidak ikut dan tanpa angka langsung tidak berbaris", () => {
    const d = data();
    d.transaksi = d.transaksi.filter((t) => t.unit_id !== "C");
    const h = hitung(d).biaya_unit;
    expect([...new Set(h.rencana_realisasi_musim.map((x) => x.unit_id))]).toEqual(["A", "B"]);
  });

  it("PL-32 dan KL-2: perkiraan per lahan memakai realisasi baru; Σ lahan ikut = rencana/realisasi terbesar", () => {
    const inti = hitungInti(data(), opsiUji());
    const pl32 = (id: string) => inti.perkiraan_biaya.unit.find((u) => u.unit_id === id)!;
    // A: Tenaga Kerja maks(0, 50.000) + Saprodi maks(100.000, 200.000).
    expect(pl32("A")).toMatchObject({ ikut: true, bu_perkiraan: 250_000, perkiraan_biaya_akhir: 250_000 });
    // B: Saprodi maks(300.000, 600.000).
    expect(pl32("B")).toMatchObject({ ikut: true, bu_perkiraan: 600_000, perkiraan_biaya_akhir: 600_000 });
    expect(pl32("C")).toMatchObject({ ikut: false, bu_perkiraan: 30_000 });
    const kl2 = inti.perkiraan_biaya.unit.filter((u) => u.ikut).reduce((a, u) => a + u.perkiraan_biaya_akhir, 0);
    expect(kl2).toBeCloseTo(850_000, 6);
  });

  it("PL-9 sampai PL-13 dan KD-3 tidak berubah: BU berlahan Umum tetap dibagi porsi luas semua lahan aktif", () => {
    const inti = hitungInti(data(), opsiUji());
    const pl = (id: string) => u(inti.biaya_unit, id);
    expect(inti.biaya_unit.bu_umum).toBe(800_000);
    expect(pl("A").bu_bersama).toBeCloseTo(800_000 / 6, 6); // PL-12
    expect(pl("B").bu_bersama).toBeCloseTo(400_000, 6);
    expect(pl("C").bu_bersama).toBeCloseTo(800_000 / 3, 6);
    expect(pl("C").bu_total).toBeCloseTo(30_000 + 800_000 / 3, 6); // PL-13
    expect(inti.kontrol.kontrol.find((x) => x.kode === "KD-3")).toMatchObject({ status: "ok", selisih: 0 });
  });

  it("Σ luas lahan yang ikut 0: pos tanpa rincian belum diketahui, realisasi berlahan Umum tidak terbagi", () => {
    const d = data();
    d.unit = [unit("A", 0, 1), unit("B", 0, 2), unit("C", 2000, 3)];
    const h = hitung(d).biaya_unit;
    for (const id of ["A", "B"]) {
      expect(baris33(h, id, "sSap")).toMatchObject({ rencana: 0, pos_belum_diketahui: 1, realisasi_bersama: 0, realisasi: 0 });
    }
    // C tidak ikut: tetap tanpa bagian bersama walau hanya C yang berluas.
    expect(baris33(h, "C", "sSap")).toMatchObject({ realisasi_bersama: 0 });
    expect(h.rencana_realisasi_musim.every((x) => Number.isFinite(x.realisasi))).toBe(true);
  });

  it("mode setia tidak berubah: bagian bersama × porsi luas semua lahan aktif", () => {
    const h = hitung(data(), { setia: true }).biaya_unit;
    expect(baris33(h, "A", "sSap").realisasi_bersama).toBeCloseTo(800_000 / 6, 6);
    expect(baris33(h, "B", "sSap").realisasi_bersama).toBeCloseTo(400_000, 6);
    expect(baris33(h, "C", "sSap").realisasi_bersama).toBeCloseTo(800_000 / 3, 6);
  });
});

// ---------------------------------------------------------------------------
// Mode setia, kemandirian dari nama
// ---------------------------------------------------------------------------

describe("PL biaya: mode setia dan nama", () => {
  it("tanpa harga satuan kosong, mode setia dan Sawala memberi hasil yang sama", () => {
    const d = skenario();
    d.anggaran_pos = d.anggaran_pos.filter((p) => p.harga_satuan !== null || p.cara_kuantitas === "lumpsum");
    const a = hitung(d);
    const b = hitung(d, { setia: true });
    expect(b.biaya_unit).toEqual(a.biaya_unit);
    expect(b.kartu("A")).toEqual(a.kartu("A"));
  });

  it("mengganti nama kategori, sub kategori, lahan, dan siklus tidak mengubah angka", () => {
    const d = skenario();
    const d2 = structuredClone(d);
    for (const x of d2.kategori) x.nama = `ganti ${x.nama}`;
    for (const x of d2.sub_kategori) x.nama = `ganti ${x.nama}`;
    for (const x of d2.unit) x.kode = `ganti ${x.kode}`;
    for (const x of d2.siklus) x.nama = `ganti ${x.nama}`;
    expect(hitung(d2).biaya_unit).toEqual(hitung(d).biaya_unit);
  });
});

// Dipindah dari uji/tinjau/kode.test.ts (cacat 1) sesudah bantu.bulat diperbaiki.
describe("pembulatan ROUND Excel pada rupiah besar (bantu.bulat; PL-19, PL-30, PL-33, AG-3)", () => {
  it("pecahan < 0,5 tidak dibulatkan ke atas; presisi 15 angka bermakna seperti Excel", () => {
    expect(bulat(5_000_000.4999)).toBe(5_000_000);
    expect(bulat(120_000_000.45)).toBe(120_000_000);
    expect(bulat(1_234_567.444, 2)).toBe(1_234_567.44);
    // Galat biner tetap dikoreksi: 2,675 × 100 = 267.49999999999997 → ROUND(2,675; 2) = 2,68.
    expect(bulat(2.675, 2)).toBe(2.68);
    expect(bulat(-2.5)).toBe(-3);
    expect(bulatAtas(12.000000000000002)).toBe(12);
    expect(bulatAtas(2_000_000_000.5)).toBe(2_000_000_001);
    expect(bulatAtas(-1.2)).toBe(-2);
    // Akibat pada status lahan: ROUND(100.000.000,4) = 100.000.000 = rencana → "sesuai" (AG-7 butir 6 lewat PL-19).
    expect(statusAnggaranUnit({ rencana: 100_000_000, realisasi: 100_000_000.4, pos_belum_diketahui: 0 })).toBe("sesuai");
  });
});
