/**
 * Uji PL-32 perkiraan biaya akhir musim per lahan (ATURAN §13.6) dengan data buatan kecil, lewat jalur mesin yang
 * sebenarnya: hitungAnggaran → hitungBiayaUnit (PL-33), hitungHutang → hitungLaba (LB-3, LB-4) → hitungPerkiraanBiaya.
 *
 * Kasus: realisasi melewati rencana dan sebaliknya; kuantitas lahan belum diketahui (dihitung 0, dicatat); pos lumpsum
 * dibagi ke lahan yang ikut menurut luas; sub kategori Sewa tidak ikut Σ maks (sudah lewat LB-4); mode setia
 * (rincian LB tanpa lahan dibagi porsi luas) dan Sawala; siklus_id eksplisit dan bawaan; tanpa musim berjalan; musim
 * tidak dikenal; siklus persiapan; musim tutup buku (rincian tersimpan); keikutsertaan sebagian; lahan tidak aktif;
 * luas total 0; kemandirian dari nama.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungAnggaran,
  hitungBiayaUnit,
  hitungHutang,
  hitungLaba,
  hitungPerkiraanBiaya,
  type AnggaranPosHitung,
  type AnggaranPosUnitHitung,
  type AngkaTutupBuku,
  type DataHitung,
  type HasilPerkiraanBiaya,
  type KategoriHitung,
  type OpsiHitung,
  type SiklusHitung,
  type SubKategoriHitung,
  type TransaksiHitung,
  type UnitHitung,
} from "@/inti/hitung";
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
  { id: "kTk", nama: "K-1", peran: "tenaga_kerja", urutan: 1, aktif: true },
  { id: "kSap", nama: "K-2", peran: "saprodi", urutan: 2, aktif: true },
  { id: "kSewa", nama: "K-3", peran: "sewa", urutan: 3, aktif: true },
  { id: "kOps", nama: "K-4", peran: null, urutan: 4, aktif: true },
];

const SUB: SubKategoriHitung[] = [
  { id: "sTk", kategori_id: "kTk", nama: "S-1", jenis: "biaya_usahatani", urutan: 1, aktif: true },
  { id: "sSap", kategori_id: "kSap", nama: "S-2", jenis: "biaya_usahatani", urutan: 2, aktif: true },
  { id: "sSewa", kategori_id: "kSewa", nama: "S-3", jenis: "biaya_usahatani", urutan: 3, aktif: true },
  { id: "sOps", kategori_id: "kOps", nama: "S-4", jenis: "biaya_umum", urutan: 4, aktif: true },
];

const siklus = (id: string, jenis: SiklusHitung["jenis"], urutan: number, o: Partial<SiklusHitung> = {}): SiklusHitung => ({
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
  ...o,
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
    cara_kuantitas: "per_unit",
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: null,
    jumlah: null,
    sub_kategori_id: "sTk",
    siklus_id: "s1",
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
    tanggal: "2026-10-10",
    no_bukti: `TR-${nTr}`,
    sub_kategori_id: "sTk",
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
 * Lahan A 1.000 m², B 3.000 m² (porsi 0,25 dan 0,75), keduanya sewa. Siklus: sP persiapan, s1 produksi berjalan,
 * s2 produksi; s1 dan s2 menanggung biaya bersama (n = 2), satu tahun usaha.
 *
 * Rencana s1: pTk per unit 100.000 (A 2, B 5); pSap per unit 10.000 (A belum diketahui, B 30); pLump lumpsum Saprodi
 * 400.000 (dibagi luas: A 100.000, B 300.000); pSewa per unit Sewa 1.000.000 (A 1, B 1; tidak ikut PL-32).
 * Realisasi s1: A Tenaga Kerja 300.000 (melewati rencana 200.000); Saprodi berlahan Umum 80.000 (A 20.000, B 60.000);
 * B Saprodi 100.000.
 * Persiapan sP: A Tenaga Kerja 400.000; Saprodi berlahan Umum 200.000. Sewa A 600.000 pada tahun usaha th1.
 */
function skenario(o: Partial<DataHitung> = {}): DataHitung {
  return dataHitungUji({
    unit: [unit("A", 1000, 1), unit("B", 3000, 2)],
    siklus: [siklus("sP", "persiapan", 0), siklus("s1", "produksi", 1, { tanggal_buka: "2026-09-01" }), siklus("s2", "produksi", 2)],
    kategori: KATEGORI,
    sub_kategori: SUB,
    anggaran_pos: [
      pos({ id: "pTk", harga_satuan: 100_000, sub_kategori_id: "sTk" }),
      pos({ id: "pSap", harga_satuan: 10_000, sub_kategori_id: "sSap" }),
      pos({ id: "pLump", cara_kuantitas: "lumpsum", jumlah: 400_000, sub_kategori_id: "sSap" }),
      pos({ id: "pSewa", harga_satuan: 1_000_000, sub_kategori_id: "sSewa" }),
    ],
    anggaran_pos_unit: [
      isian("pTk", "A", 2),
      isian("pTk", "B", 5),
      isian("pSap", "A", null),
      isian("pSap", "B", 30),
      isian("pSewa", "A", 1),
      isian("pSewa", "B", 1),
    ],
    transaksi: [
      tr({ ...diLahan("A"), sub_kategori_id: "sTk", siklus_id: "s1", jumlah: 300_000 }),
      tr({ sub_kategori_id: "sSap", siklus_id: "s1", jumlah: 80_000 }),
      tr({ ...diLahan("B"), sub_kategori_id: "sSap", siklus_id: "s1", jumlah: 100_000 }),
      tr({ ...diLahan("A"), sub_kategori_id: "sTk", siklus_id: "sP", jumlah: 400_000 }),
      tr({ sub_kategori_id: "sSap", siklus_id: "sP", jumlah: 200_000 }),
      tr({ ...diLahan("A"), sub_kategori_id: "sSewa", tahun_usaha_id: "th1", jumlah: 600_000 }),
      // Biaya Umum: tidak masuk PL-32.
      tr({ sub_kategori_id: "sOps", siklus_id: "s1", jumlah: 55_000 }),
    ],
    ...o,
  });
}

function jalankan(data: DataHitung, o: Partial<OpsiHitung> = {}, siklus_id?: string | null): HasilPerkiraanBiaya {
  const k = buatKonteksHitung(data, opsiUji(o));
  const anggaran = hitungAnggaran(k);
  const biaya_unit = hitungBiayaUnit(k, { anggaran });
  const laba = hitungLaba(k, { hutang: hitungHutang(k) });
  return siklus_id === undefined
    ? hitungPerkiraanBiaya(k, { anggaran, laba, biaya_unit })
    : hitungPerkiraanBiaya(k, { anggaran, laba, biaya_unit }, siklus_id);
}

const baris = (h: HasilPerkiraanBiaya, unit_id: string) => {
  const u = h.unit.find((x) => x.unit_id === unit_id);
  if (!u) throw new Error(`lahan ${unit_id} tidak ada`);
  return u;
};
const sub = (h: HasilPerkiraanBiaya, unit_id: string, sub_kategori_id: string) =>
  baris(h, unit_id).per_sub_kategori.find((x) => x.sub_kategori_id === sub_kategori_id);

// ---------------------------------------------------------------------------

describe("PL-32 perkiraan biaya akhir musim per lahan (aturan Sawala)", () => {
  const h = jalankan(skenario());

  it("bawaan: musim berjalan; baris per lahan menurut urutan, semua lahan ikut", () => {
    expect(h.siklus_id).toBe("s1");
    expect(h.unit.map((u) => [u.unit_id, u.ikut])).toEqual([
      ["A", true],
      ["B", true],
    ]);
  });

  it("per sub kategori: maks(rencana, realisasi); realisasi melewati rencana dihitung sebesar realisasinya", () => {
    // A Tenaga Kerja: rencana 200.000, realisasi 300.000.
    expect(sub(h, "A", "sTk")).toEqual({ sub_kategori_id: "sTk", rencana: 200_000, realisasi: 300_000, perkiraan: 300_000 });
    // B Saprodi: rencana 300.000 + lumpsum 300.000, realisasi 100.000 + 60.000.
    const b = sub(h, "B", "sSap")!;
    expect(b.rencana).toBeCloseTo(600_000, 6);
    expect(b.realisasi).toBeCloseTo(160_000, 6);
    expect(b.perkiraan).toBeCloseTo(600_000, 6);
    expect(sub(h, "B", "sTk")!.perkiraan).toBe(500_000);
  });

  it("kuantitas lahan belum diketahui dihitung 0 dan banyaknya dicatat (catatan §13.6, seperti PL-17)", () => {
    // A Saprodi: pSap belum diketahui (0) + lumpsum 100.000; realisasi bersama 20.000.
    const a = sub(h, "A", "sSap")!;
    expect(a.rencana).toBeCloseTo(100_000, 6);
    expect(a.realisasi).toBeCloseTo(20_000, 6);
    expect(a.perkiraan).toBeCloseTo(100_000, 6);
    expect(baris(h, "A").pos_belum_diketahui).toBe(1);
    expect(baris(h, "B").pos_belum_diketahui).toBe(0);
  });

  it("sub kategori Sewa tidak ikut Σ maks (sewa sudah dibebankan lewat LB-4)", () => {
    expect(sub(h, "A", "sSewa")).toBeUndefined();
    expect(sub(h, "B", "sSewa")).toBeUndefined();
    expect(baris(h, "A").bu_perkiraan).toBeCloseTo(400_000, 6);
    expect(baris(h, "B").bu_perkiraan).toBeCloseTo(1_100_000, 6);
  });

  it("LB-3 dan LB-4 lahan itu ditambahkan: PL-32 = Σ maks + LB-3 + LB-4", () => {
    // LB-3 lahan sewa: A (400.000 + 200.000 × 0,25) ÷ 2 musim; B 200.000 × 0,75 ÷ 2. LB-4: A 600.000 ÷ 2.
    const a = baris(h, "A");
    expect(a.beban_persiapan).toBeCloseTo(225_000, 6);
    expect(a.bagian_sewa).toBeCloseTo(300_000, 6);
    expect(a.perkiraan_biaya_akhir).toBeCloseTo(925_000, 6);
    const b = baris(h, "B");
    expect(b.beban_persiapan).toBeCloseTo(75_000, 6);
    expect(b.bagian_sewa).toBe(0);
    expect(b.perkiraan_biaya_akhir).toBeCloseTo(1_175_000, 6);
  });
});

describe("PL-32 mode setia", () => {
  it("rincian LB-3/LB-4 setia tanpa lahan dibagi menurut porsi luas; Σ maks sama dengan Sawala", () => {
    const setia = jalankan(skenario(), { setia: true });
    const sawala = jalankan(skenario());
    // LB-3 setia = Σ BU persiapan ÷ n = 600.000 ÷ 2; LB-4 setia = 600.000 ÷ 2; keduanya × porsi luas.
    const a = baris(setia, "A");
    expect(a.beban_persiapan).toBeCloseTo(75_000, 6);
    expect(a.bagian_sewa).toBeCloseTo(75_000, 6);
    expect(a.perkiraan_biaya_akhir).toBeCloseTo(550_000, 6);
    const b = baris(setia, "B");
    expect(b.beban_persiapan).toBeCloseTo(225_000, 6);
    expect(b.bagian_sewa).toBeCloseTo(225_000, 6);
    expect(b.perkiraan_biaya_akhir).toBeCloseTo(1_550_000, 6);
    for (const u of ["A", "B"]) expect(baris(setia, u).bu_perkiraan).toBeCloseTo(baris(sawala, u).bu_perkiraan, 6);
    // Semua dasar terbagi: jumlah kebun sama di kedua mode.
    const jumlah = (x: HasilPerkiraanBiaya) => x.unit.reduce((s, u) => s + u.perkiraan_biaya_akhir, 0);
    expect(jumlah(setia)).toBeCloseTo(jumlah(sawala), 6);
  });
});

describe("PL-32 pilihan musim", () => {
  it("siklus_id eksplisit: musim lain tanpa rencana dan realisasi hanya membawa LB-3 dan LB-4", () => {
    const h = jalankan(skenario(), {}, "s2");
    expect(h.siklus_id).toBe("s2");
    expect(baris(h, "A").bu_perkiraan).toBe(0);
    expect(baris(h, "A").perkiraan_biaya_akhir).toBeCloseTo(525_000, 6);
    expect(baris(h, "B").perkiraan_biaya_akhir).toBeCloseTo(75_000, 6);
  });

  it("tanpa musim berjalan, siklus_id null, atau siklus tidak dikenal: unit kosong", () => {
    const d = skenario();
    d.pengaturan = { ...d.pengaturan, siklus_berjalan_id: null };
    expect(jalankan(d)).toEqual({ siklus_id: null, unit: [] });
    expect(jalankan(skenario(), {}, null)).toEqual({ siklus_id: null, unit: [] });
    expect(jalankan(skenario(), {}, "zz")).toEqual({ siklus_id: "zz", unit: [] });
  });

  it("siklus persiapan: Σ maks rencana dan realisasi persiapan, tanpa LB-3 dan LB-4", () => {
    const h = jalankan(skenario(), {}, "sP");
    const a = baris(h, "A");
    expect(a.beban_persiapan).toBe(0);
    expect(a.bagian_sewa).toBe(0);
    expect(a.perkiraan_biaya_akhir).toBeCloseTo(400_000 + 50_000, 6);
    expect(baris(h, "B").perkiraan_biaya_akhir).toBeCloseTo(150_000, 6);
  });
});

describe("PL-32 kasus tepi", () => {
  it("musim tutup buku: LB-3 dan LB-4 diambil dari rincian yang tersimpan", () => {
    const angka: AngkaTutupBuku = {
      versi: 1,
      laba: {
        penerimaan_bersih: 0,
        bu_langsung: 0,
        beban_persiapan: 333,
        bagian_sewa: 444,
        laba_usahatani: -777,
        panen_kg: 0,
        biaya_pokok_per_kg: null,
        biaya_umum_musim: 0,
        beban_persiapan_rinci: [
          { unit_id: "A", siklus_persiapan_id: "sP", jumlah: 111 },
          { unit_id: "B", siklus_persiapan_id: "sP", jumlah: 222 },
        ],
        bagian_sewa_rinci: [{ unit_id: null, tahun_usaha_id: "th1", jumlah: 444 }],
        biaya_umum_rinci: [],
      },
      bagi_hasil: {
        bagian_biaya_umum: 0,
        penyusutan: 0,
        laba_musim: -777,
        saldo_rugi_awal: 0,
        dasar_bagi: -777,
        saldo_rugi_akhir: -777,
        bagian_pengelola: 0,
        bagian_pemodal: -777,
        keterangan: "rugi_dibawa",
        saldo_piutang: 0,
        piutang_dipotong: 0,
        dibayarkan: 0,
        saldo_piutang_sesudah: 0,
      },
    };
    const d = skenario({ tutup_buku: [{ id: "tb1", siklus_id: "s1", tanggal_tutup: "2026-11-30", angka, transaksi_dicakup: [] }] });
    d.siklus = d.siklus.map((s) => (s.id === "s1" ? { ...s, status: "ditutup", tanggal_tutup: "2026-11-30" } : s));
    const h = jalankan(d);
    expect(baris(h, "A").beban_persiapan).toBe(111);
    expect(baris(h, "B").beban_persiapan).toBe(222);
    expect(baris(h, "A").bagian_sewa).toBeCloseTo(111, 6); // 444 tanpa lahan × 0,25
    expect(baris(h, "B").bagian_sewa).toBeCloseTo(333, 6);
    // Σ maks tetap dari PL-33.
    expect(baris(h, "A").bu_perkiraan).toBeCloseTo(400_000, 6);
  });

  it("keikutsertaan sebagian: lumpsum dan realisasi berlahan Umum ke lahan yang ikut saja; lahan lain tetap berbaris dengan ikut = false", () => {
    const d = skenario({ masukan_modul: { keikutsertaan: [{ siklus_id: "s1", unit_id: "A" }], unit_belum_mulai: null } });
    const h = jalankan(d);
    expect(baris(h, "A").ikut).toBe(true);
    expect(baris(h, "B").ikut).toBe(false);
    expect(sub(h, "A", "sSap")!.rencana).toBeCloseTo(400_000, 6);
    expect(sub(h, "B", "sSap")!.rencana).toBeCloseTo(300_000, 6);
    // Realisasi berlahan Umum 80.000 juga seluruhnya ke A (keputusan 4 Desember 2026); B hanya realisasi langsungnya.
    expect(sub(h, "A", "sSap")!.realisasi).toBeCloseTo(80_000, 6);
    expect(sub(h, "B", "sSap")!.realisasi).toBeCloseTo(100_000, 6);
    // B tetap menerima LB-3 (musim penanggung).
    expect(baris(h, "B").beban_persiapan).toBeCloseTo(75_000, 6);
  });

  it("lahan tidak aktif dengan transaksi BU pada musim itu ikut berbaris (ikut = false, tanpa porsi luas)", () => {
    const d = skenario();
    d.unit = [...d.unit, unit("X", 500, 3, false)];
    d.transaksi = [...d.transaksi, tr({ ...diLahan("X"), sub_kategori_id: "sTk", siklus_id: "s1", jumlah: 10_000 })];
    const h = jalankan(d);
    expect(h.unit.map((u) => u.unit_id)).toEqual(["A", "B", "X"]);
    const x = baris(h, "X");
    expect(x.ikut).toBe(false);
    expect(x.bu_perkiraan).toBe(10_000);
    expect(x.beban_persiapan).toBe(0);
    expect(x.perkiraan_biaya_akhir).toBe(10_000);
  });

  it("luas total 0: rincian tanpa lahan tidak terbagi ke lahan (porsi luas 0, ATURAN §0)", () => {
    const d = skenario({ unit: [unit("A", null, 1), unit("B", 0, 2)] });
    const h = jalankan(d, { setia: true });
    for (const u of h.unit) {
      expect(u.beban_persiapan).toBe(0);
      expect(u.bagian_sewa).toBe(0);
    }
  });

  it("tidak bergantung pada nama kategori, sub kategori, lahan, atau musim", () => {
    const d = skenario();
    const ganti = skenario({
      kategori: KATEGORI.map((x) => ({ ...x, nama: `${x.nama} baru` })),
      sub_kategori: SUB.map((x) => ({ ...x, nama: `Tenaga Kerja ${x.id}` })),
      unit: d.unit.map((u) => ({ ...u, kode: `Z${u.id}`, nama: "Sewa" })),
      siklus: d.siklus.map((s) => ({ ...s, nama: "Persiapan 2026" })),
    });
    expect(jalankan(ganti)).toEqual(jalankan(d));
  });
});
