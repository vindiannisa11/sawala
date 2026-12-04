/**
 * Uji sintetis keluarga TK (ATURAN §5): TK-1 sampai TK-13, cabang setia dan Sawala, dan nilai kosong.
 *
 * Nama kategori, satuan, dan jenis kegiatan sengaja BUKAN isi awal: aturan harus mengenali Tenaga Kerja lewat peran
 * kategori, HOK lewat satuan.tanda_hok, dan olah lahan lewat jenis_kegiatan.tanda_olah_lahan, bukan lewat nama.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungTenagaKerja,
  type DataHitung,
  type KegiatanHitung,
  type TransaksiHitung,
  type UnitHitung,
  type JenisKegiatanHitung,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { hitungInti } from "@/inti/hitung";
import { REFERENSI_TINJAU, kegiatanTinjau, txTinjau } from "../bantu/data-tinjau";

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

const jenis = (id: string, urutan: number, o: Partial<JenisKegiatanHitung> = {}): JenisKegiatanHitung => ({
  id,
  nama: `Jenis ${id}`,
  tanda_olah_lahan: false,
  urutan,
  aktif: true,
  ...o,
});

let nKeg = 0;
const keg = (o: Partial<KegiatanHitung>): KegiatanHitung => ({
  id: `g${++nKeg}`,
  tanggal: "2026-11-20",
  unit_id: "A",
  jenis_kegiatan_id: "jA",
  uraian: null,
  jumlah_pekerja: 1,
  pekerja_harian: true,
  porsi_hok: null,
  status: "selesai",
  kondisi: null,
  ...o,
});

let nTr = 0;
const tr = (o: Partial<TransaksiHitung>): TransaksiHitung => ({
  id: `t${++nTr}`,
  tanggal: "2026-11-20",
  no_bukti: `B-${nTr}`,
  sub_kategori_id: "sub_upah",
  lingkup_unit: "umum",
  unit_id: null,
  siklus_id: null,
  tahun_usaha_id: null,
  uraian: null,
  satuan_id: "sat_hari",
  kuantitas: 1,
  harga_satuan: 100000,
  jumlah: 100000,
  status: "lunas",
  dibayar_ke: null,
  sumber_dana: "dana_operasional",
  bahan_id: null,
  satuan_beli: null,
  hutang_id: null,
  aset_id: null,
  ...o,
});

/** Data dasar: kategori ber-peran tenaga_kerja dan saprodi dengan nama bebas; satuan HOK bernama bebas. */
function data(o: Partial<DataHitung> = {}): DataHitung {
  return dataHitungUji({
    unit: [unit("A", 2000, 1), unit("B", 3000, 2), unit("Z", 5000, 3, false)],
    kategori: [
      { id: "kat_upah", nama: "Ongkos Orang", peran: "tenaga_kerja", urutan: 1, aktif: true },
      { id: "kat_pupuk", nama: "Barang Kebun", peran: "saprodi", urutan: 2, aktif: true },
    ],
    sub_kategori: [
      { id: "sub_upah", kategori_id: "kat_upah", nama: "Ongkos harian", jenis: "biaya_usahatani", urutan: 1, aktif: true },
      { id: "sub_pupuk", kategori_id: "kat_pupuk", nama: "Butiran", jenis: "biaya_usahatani", urutan: 2, aktif: true },
    ],
    satuan: [
      { id: "sat_hari", nama: "hari-orang", tanda_hok: true, urutan: 1, aktif: true },
      { id: "sat_borong", nama: "borongan", tanda_hok: false, urutan: 2, aktif: true },
    ],
    jenis_kegiatan: [jenis("jA", 1), jenis("jB", 2, { tanda_olah_lahan: true }), jenis("jC", 3)],
    ...o,
  });
}

const hitung = (d: DataHitung, setia = false) => hitungTenagaKerja(buatKonteksHitung(d, opsiUji({ setia })));

// ---------------------------------------------------------------------------
// Uji
// ---------------------------------------------------------------------------

describe("TK: Orang-HOK tercatat (TK-1 sampai TK-4)", () => {
  const d = data({
    kegiatan: [
      keg({ tanggal: "2026-11-18", jumlah_pekerja: 4, porsi_hok: 0.5, pekerja_harian: true }), // 2
      keg({ tanggal: "2026-11-16", jumlah_pekerja: 3, pekerja_harian: false }), // 3
      keg({ tanggal: "2026-11-10", jumlah_pekerja: 9, status: "rencana" }), // tidak terhitung
      keg({ tanggal: "2026-11-17", jumlah_pekerja: null }), // TK-1 kosong
      keg({ tanggal: "2026-11-17", jumlah_pekerja: 0 }), // TK-1 kosong
      keg({ tanggal: "2026-11-19", jumlah_pekerja: 5, porsi_hok: 0.8 }), // 4
    ],
  });
  const h = hitung(d);

  it("TK-1: Orang-HOK per kegiatan dihitung di indeks; kosong dihitung 0", () => {
    const ix = buatKonteksHitung(d, opsiUji()).ix;
    expect(ix.kegiatan.map((g) => g.orang_hok)).toEqual([2, 3, 9, null, null, 4]);
  });
  it("TK-2: tanggal kegiatan terhitung paling awal (rencana diabaikan)", () => {
    expect(h.awal_periode).toBe("2026-11-16");
  });
  it("TK-3: Σ TK-1 kegiatan terhitung", () => {
    expect(h.orang_hok_tercatat).toBeCloseTo(9, 10);
  });
  it("TK-4: hanya pekerja harian", () => {
    expect(h.orang_hok_harian).toBeCloseTo(6, 10);
  });
  it("TK-13: banyaknya tanggal berbeda kegiatan terhitung (termasuk yang Orang-HOK-nya kosong)", () => {
    expect(h.hari_kerja).toBe(4);
  });
  it("mode setia memberi angka yang sama untuk TK-2, TK-3, TK-4, TK-13", () => {
    const s = hitung(d, true);
    expect([s.awal_periode, s.orang_hok_tercatat, s.orang_hok_harian, s.hari_kerja]).toEqual([
      h.awal_periode,
      h.orang_hok_tercatat,
      h.orang_hok_harian,
      h.hari_kerja,
    ]);
  });
});

describe("TK: HOK dibayar dan upah (TK-5 sampai TK-8, TK-10)", () => {
  const kegiatan = [
    keg({ tanggal: "2026-11-15", jumlah_pekerja: 10, pekerja_harian: true }),
    keg({ tanggal: "2026-11-16", jumlah_pekerja: 2, pekerja_harian: false }),
  ];
  const transaksi = [
    tr({ tanggal: "2026-11-15", kuantitas: 3, harga_satuan: 100000, jumlah: 300000 }), // dalam periode (= TK-2)
    tr({ tanggal: "2026-11-20", kuantitas: 2, harga_satuan: 100000, jumlah: null }), // dalam; TX-1 dari qty × harga
    tr({ tanggal: "2026-11-01", kuantitas: 1.5, jumlah: 150000 }), // sebelum periode
    tr({ tanggal: "2026-11-20", satuan_id: "sat_borong", kuantitas: 7, jumlah: 50000 }), // bukan HOK
    tr({ tanggal: "2026-11-20", satuan_id: null, kuantitas: 7, jumlah: 1000 }), // tanpa satuan
    tr({ tanggal: "2026-11-20", sub_kategori_id: "sub_pupuk", kuantitas: 99, jumlah: 999999 }), // bukan tenaga kerja
    tr({ tanggal: "2026-11-20", sub_kategori_id: null, kuantitas: 99, jumlah: 999999 }), // belum diklasifikasi
    tr({ tanggal: "2026-11-21", kuantitas: null, harga_satuan: null, jumlah: null }), // nilai kosong
  ];
  const h = hitung(data({ kegiatan, transaksi }));

  it("TK-5: Σ kuantitas Tenaga Kerja bersatuan HOK, tanggal ≥ TK-2", () => {
    expect(h.hok_dibayar_dalam_periode).toBeCloseTo(5, 10);
  });
  it("TK-6: Σ kuantitas yang sama, tanggal < TK-2", () => {
    expect(h.hok_dibayar_sebelum_periode).toBeCloseTo(1.5, 10);
  });
  it("TK-7: maks(0, TK-4 − TK-5); TK-8: × upah per HOK", () => {
    expect(h.belum_dibayar).toBeCloseTo(5, 10);
    expect(h.perkiraan_upah_belum_dicatat).toBeCloseTo(500000, 6);
  });
  it("TK-7 tidak negatif bila HOK dibayar melebihi kerja tercatat; TK-8 ikut 0", () => {
    const h2 = hitung(data({ kegiatan: [keg({ jumlah_pekerja: 1, tanggal: "2026-11-15" })], transaksi }));
    expect(h2.belum_dibayar).toBe(0);
    expect(h2.perkiraan_upah_belum_dicatat).toBe(0);
  });
  it("TK-10: Σ jumlah (TX-1) transaksi Tenaga Kerja, semua satuan dan status, ÷ TK-4", () => {
    // 300.000 + 200.000 + 150.000 + 50.000 + 1.000 + 0 = 701.000; TK-4 = 10.
    expect(h.upah_per_orang_hok).toBeCloseTo(70100, 6);
  });
  it("TK-10 kosong bila TK-4 = 0 (Excel: 0 lewat IFERROR)", () => {
    const h2 = hitung(data({ kegiatan: [keg({ pekerja_harian: false })], transaksi }));
    expect(h2.orang_hok_harian).toBe(0);
    expect(h2.upah_per_orang_hok).toBeNull();
  });
  it("tanpa kegiatan terhitung: TK-2 kosong, semua HOK masuk TK-5 (Excel MINIFS = 0), TK-6 = 0", () => {
    const h2 = hitung(data({ kegiatan: [keg({ status: "rencana" })], transaksi }));
    expect(h2.awal_periode).toBeNull();
    expect(h2.hok_dibayar_dalam_periode).toBeCloseTo(6.5, 10);
    expect(h2.hok_dibayar_sebelum_periode).toBe(0);
    expect(h2.orang_hok_tercatat).toBe(0);
    expect(h2.hari_kerja).toBe(0);
    expect(h2.belum_dibayar).toBe(0);
  });
  it("upah per HOK kosong di pengaturan tidak membuat TK-8 NaN", () => {
    const d = data({ kegiatan, transaksi });
    const h2 = hitung({ ...d, pengaturan: { ...d.pengaturan, upah_per_hok: null as unknown as number } });
    expect(h2.perkiraan_upah_belum_dicatat).toBe(0);
  });
});

describe("TK-9: per jenis kegiatan", () => {
  const jenisDaftar = [jenis("jA", 1), jenis("jB", 2, { tanda_olah_lahan: true }), jenis("jC", 3), jenis("jX", 4, { aktif: false })];
  const kegiatan = [
    keg({ jenis_kegiatan_id: "jA", jumlah_pekerja: 6 }),
    keg({ jenis_kegiatan_id: "jB", jumlah_pekerja: 2 }),
    keg({ jenis_kegiatan_id: null, jumlah_pekerja: 1 }), // di luar daftar (setia) / tanpa jenis (Sawala)
    keg({ jenis_kegiatan_id: "tidak-ada", jumlah_pekerja: 1 }), // rujukan tidak ditemukan
    keg({ jenis_kegiatan_id: "jC", jumlah_pekerja: 5, status: "rencana" }),
  ];
  const d = data({ jenis_kegiatan: jenisDaftar, kegiatan });

  it("Sawala: jenis aktif dalam urutan daftar, lalu baris tanpa jenis; jumlah = TK-3", () => {
    const h = hitung(d);
    expect(h.per_jenis.map((b) => [b.jenis_kegiatan_id, b.orang_hok])).toEqual([
      ["jA", 6],
      ["jB", 2],
      ["jC", 0],
      [null, 2],
    ]);
    expect(h.total_per_jenis).toBe(10);
    expect(h.total_per_jenis).toBe(h.orang_hok_tercatat);
    expect(h.per_jenis.map((b) => b.porsi)).toEqual([0.6, 0.2, 0, 0.2]);
  });
  it("Sawala: jenis tidak aktif tetap tampil bila masih punya Orang-HOK", () => {
    const h = hitung(data({ jenis_kegiatan: jenisDaftar, kegiatan: [...kegiatan, keg({ jenis_kegiatan_id: "jX", jumlah_pekerja: 3 })] }));
    expect(h.per_jenis.map((b) => b.jenis_kegiatan_id)).toEqual(["jA", "jB", "jC", "jX", null]);
    expect(h.total_per_jenis).toBe(13);
  });
  it("setia: semua jenis dalam daftar, tanpa baris di luar daftar (ATURAN 19 no. 4)", () => {
    const h = hitung(d, true);
    expect(h.per_jenis.map((b) => [b.jenis_kegiatan_id, b.orang_hok])).toEqual([
      ["jA", 6],
      ["jB", 2],
      ["jC", 0],
      ["jX", 0],
    ]);
    expect(h.total_per_jenis).toBe(8);
    expect(h.orang_hok_tercatat).toBe(10);
    expect(h.per_jenis[0].porsi).toBeCloseTo(0.75, 12);
  });
  it("tanpa Orang-HOK: porsi kosong (Excel: 0 lewat IFERROR)", () => {
    const h = hitung(data({ jenis_kegiatan: jenisDaftar, kegiatan: [] }));
    expect(h.total_per_jenis).toBe(0);
    expect(h.per_jenis.every((b) => b.porsi === null)).toBe(true);
    expect(h.per_jenis.some((b) => b.jenis_kegiatan_id === null)).toBe(false);
  });
});

describe("TK-11: olah lahan per 1.000 m²", () => {
  const kegiatan = [
    keg({ jenis_kegiatan_id: "jA", jumlah_pekerja: 6 }),
    keg({ jenis_kegiatan_id: "jB", jumlah_pekerja: 2 }),
    keg({ jenis_kegiatan_id: "jC", jumlah_pekerja: 1 }),
  ];

  it("Sawala: jenis bertanda olah lahan (boleh lebih dari satu) ÷ luas lahan aktif × 1.000", () => {
    // luas aktif A + B = 5.000 m² (Z tidak aktif). jB bertanda: 2 ÷ 5.000 × 1.000 = 0,4.
    expect(hitung(data({ kegiatan })).olah_lahan_per_1000).toBeCloseTo(0.4, 12);
    const dua = data({ kegiatan, jenis_kegiatan: [jenis("jA", 1), jenis("jB", 2, { tanda_olah_lahan: true }), jenis("jC", 3, { tanda_olah_lahan: true })] });
    expect(hitung(dua).olah_lahan_per_1000).toBeCloseTo(0.6, 12);
  });
  it("setia: jenis PERTAMA dalam daftar, apa pun tandanya", () => {
    // jA pertama: 6 ÷ 5.000 × 1.000 = 1,2.
    expect(hitung(data({ kegiatan }), true).olah_lahan_per_1000).toBeCloseTo(1.2, 12);
  });
  it("tanpa jenis bertanda (Sawala) atau tanpa daftar (setia): 0", () => {
    const tanpaTanda = data({ kegiatan, jenis_kegiatan: [jenis("jA", 1), jenis("jB", 2), jenis("jC", 3)] });
    expect(hitung(tanpaTanda).olah_lahan_per_1000).toBe(0);
    expect(hitung(data({ kegiatan, jenis_kegiatan: [] }), true).olah_lahan_per_1000).toBe(0);
  });
  it("luas total 0 atau belum diketahui: kosong, bukan pembagian dengan 0", () => {
    const d = data({ kegiatan, unit: [unit("A", null, 1), unit("B", 0, 2)] });
    expect(hitung(d).olah_lahan_per_1000).toBeNull();
    expect(hitung(d, true).olah_lahan_per_1000).toBeNull();
  });
});

describe("TK-12: kasbon upah terbuka", () => {
  it("rupiah, banyaknya, dan tanggal tertua transaksi Tenaga Kerja berstatus kasbon", () => {
    const transaksi = [
      tr({ status: "kasbon", tanggal: "2026-11-25", jumlah: 300000 }),
      tr({ status: "kasbon", tanggal: "2026-11-21", jumlah: null, kuantitas: 2, harga_satuan: 100000 }),
      tr({ status: "kasbon", tanggal: "2026-11-01", sub_kategori_id: "sub_pupuk", jumlah: 99 }), // bukan tenaga kerja
      tr({ status: "lunas", tanggal: "2026-11-02", jumlah: 77 }),
    ];
    expect(hitung(data({ transaksi })).kasbon).toEqual({ jumlah: 500000, banyak: 2, tertua: "2026-11-21" });
    expect(hitung(data({ transaksi }), true).kasbon).toEqual({ jumlah: 500000, banyak: 2, tertua: "2026-11-21" });
  });
  it("tanpa kasbon: 0, 0, kosong", () => {
    expect(hitung(data({ transaksi: [tr({})] })).kasbon).toEqual({ jumlah: 0, banyak: 0, tertua: null });
  });
  it("kasbon bernilai kosong tetap dihitung banyaknya, rupiahnya 0", () => {
    const transaksi = [tr({ status: "kasbon", jumlah: null, kuantitas: null, harga_satuan: null })];
    expect(hitung(data({ transaksi })).kasbon).toEqual({ jumlah: 0, banyak: 1, tertua: "2026-11-20" });
  });
});

describe("Orang-HOK per lahan (dasar PL-7)", () => {
  it("lahan aktif menurut urutan (0 bila tanpa kegiatan), lahan lain yang punya kegiatan, lalu tanpa lahan", () => {
    const kegiatan = [
      keg({ unit_id: "B", jumlah_pekerja: 2 }),
      keg({ unit_id: "Z", jumlah_pekerja: 1 }),
      keg({ unit_id: null, jumlah_pekerja: 3 }),
      keg({ unit_id: "hilang", jumlah_pekerja: 1 }),
      keg({ unit_id: "B", jumlah_pekerja: 4, status: "rencana" }),
    ];
    expect(hitung(data({ kegiatan })).orang_hok_per_unit).toEqual([
      { unit_id: "A", orang_hok: 0 },
      { unit_id: "B", orang_hok: 2 },
      { unit_id: "Z", orang_hok: 1 },
      { unit_id: null, orang_hok: 4 },
    ]);
  });
});

// Dipindah dari uji/tinjau/kode.test.ts (cacat 4) sesudah TK-7 memakai bantu.kurangi.
describe("TK-7/TK-8 pecahan biner (SR-3)", () => {
  it("3 pekerja × 0,4 HOK dibayar 1,2 HOK: tidak ada kerja belum dibayar; kurang 0,1 HOK tetap terhitung", () => {
    const data = dataHitungUji({
      ...REFERENSI_TINJAU,
      kegiatan: [kegiatanTinjau("g1", { jumlah_pekerja: 3, porsi_hok: 0.4, pekerja_harian: true })],
      transaksi: [txTinjau({ id: "t1", sub_kategori_id: "sk-tk", satuan_id: "sat-h", kuantitas: 1.2, harga_satuan: 100000, jumlah: 120000, tanggal: "2026-11-22" })],
    });
    const h = hitungInti(data, opsiUji());
    // TK-7 = maks(0, 1,2 − 1,2) = 0 (tanpa perbaikan: 2,2e-16 sehingga SR-3 PERHATIAN).
    expect(h.tenaga_kerja.belum_dibayar).toBe(0);
    expect(h.tenaga_kerja.perkiraan_upah_belum_dicatat).toBe(0);
    expect(h.sorotan.sorotan.find((s) => s.kode === "SR-3")!.status).toBe("ok");
    data.transaksi[0].kuantitas = 1.1;
    expect(hitungInti(data, opsiUji()).tenaga_kerja.belum_dibayar).toBeCloseTo(0.1, 12);
  });
});
