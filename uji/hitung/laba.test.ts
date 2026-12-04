/**
 * Uji satuan keluarga LB (ATURAN §6): LB-1 sampai LB-8, cabang Sawala dan mode setia.
 *
 * Kasus tepi (rancang-hitung §7): nilai kosong, pergantian tahun usaha (sewa dan persiapan lahan sewa hanya dalam
 * tahunnya; persiapan lahan milik lintas tahun), tutup buku (angka tersimpan, "dibebankan merata" sesudah musim
 * ditutup, sisa yang tak terbebankan), musim batal (musim terhapus), lingkup 'belum', kepemilikan kosong, luas 0,
 * dan setiap cabang tujuan LB-8.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungHutang,
  hitungLaba,
  jumlahDari,
  type AngkaLabaMusim,
  type DataHitung,
  type HasilLaba,
  type HutangHitung,
  type PenjualanHitung,
  type SiklusHitung,
  type TransaksiHitung,
  type TutupBukuHitung,
  type UnitHitung,
} from "@/inti/hitung";
import { hitungIntiDariKonteks, susunTutupBuku } from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";
import { KATEGORI_UJI, SUB_UJI, siklusUji, trUji, unitUji } from "../bantu/data-kelayakan";

// ---------------------------------------------------------------------------
// Pembangun data
// ---------------------------------------------------------------------------

let nomor = 0;
function tx(o: Partial<TransaksiHitung>): TransaksiHitung {
  nomor++;
  return {
    id: `t${nomor}`,
    tanggal: "2026-10-01",
    no_bukti: `B${nomor}`,
    sub_kategori_id: "sub-bu",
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

/** BU pada lahan. */
const buLahan = (unit_id: string, jumlah: number, o: Partial<TransaksiHitung> = {}) => tx({ lingkup_unit: "unit", unit_id, jumlah, ...o });
/** Sewa (BU berperan sewa). */
const sewaTx = (jumlah: number, o: Partial<TransaksiHitung> = {}) => tx({ sub_kategori_id: "sub-sewa", jumlah, ...o });
/** Biaya Umum. */
const umumTx = (id: string, tanggal: string, jumlah: number, o: Partial<TransaksiHitung> = {}) =>
  tx({ id, tanggal, sub_kategori_id: "sub-umum", jumlah, ...o });

function musim(o: Partial<SiklusHitung> & { id: string; urutan: number }): SiklusHitung {
  return {
    nama: `Musim ${o.id}`,
    komoditas: null,
    jenis: "produksi",
    tahun_usaha_id: "th1",
    tanggung_biaya_bersama: true,
    status: "terbuka",
    tanggal_buka: null,
    tanggal_tutup: null,
    gagal_panen: false,
    ...o,
  };
}

function unit(o: Partial<UnitHitung> & { id: string; urutan: number }): UnitHitung {
  return { kode: o.id, nama: null, kepemilikan: "sewa", ukuran: 1000, aktif: true, ...o };
}

function hutangSewa(o: Partial<HutangHitung> & { id: string; jumlah_awal: number }): HutangHitung {
  return {
    tanggal: "2026-10-01",
    pihak: "Pihak",
    uraian: "Sisa sewa lahan",
    jatuh_tempo: null,
    terkait: "sewa",
    tahun_usaha_id: null,
    unit_id: null,
    transaksi_asal_id: null,
    ...o,
  };
}

function jual(o: Partial<PenjualanHitung> & { id: string }): PenjualanHitung {
  return { tanggal: "2027-01-10", unit_id: null, siklus_id: "s1", berat_kg: null, harga_per_kg: null, potongan_per_kg: 0, ...o };
}

function tutup(siklus_id: string, laba: Partial<AngkaLabaMusim>, transaksi_dicakup: string[] = [], tanggal_tutup = "2027-01-31"): TutupBukuHitung {
  return {
    id: `tb-${siklus_id}`,
    siklus_id,
    tanggal_tutup,
    angka: { ...ANGKA_TUTUP_BUKU_NOL, laba: { ...ANGKA_TUTUP_BUKU_NOL.laba, ...laba } },
    transaksi_dicakup,
  };
}

/**
 * Kebun uji: L1 milik 1.000 m², L2 sewa 3.000 m² (porsi 0,25 dan 0,75). Tahun usaha th1 dan th2. Persiapan p1 (th1);
 * musim penanggung s1, s2, s3 (th1) dan s4 (th2); sx (th1) bukan penanggung. n = 4. Masa manfaat 5 × 3 = 15 slot.
 */
function kebun(o: Partial<DataHitung> = {}): DataHitung {
  return dataHitungUji({
    unit: [unit({ id: "L1", urutan: 1, kepemilikan: "milik", ukuran: 1000 }), unit({ id: "L2", urutan: 2, kepemilikan: "sewa", ukuran: 3000 })],
    tahun_usaha: [
      { id: "th1", nama: "1", mulai: "2026-09-01", akhir: "2027-08-31" },
      { id: "th2", nama: "2", mulai: "2027-09-01", akhir: "2028-08-31" },
    ],
    siklus: [
      musim({ id: "p1", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false }),
      musim({ id: "s1", urutan: 1 }),
      musim({ id: "s2", urutan: 2 }),
      musim({ id: "s3", urutan: 3 }),
      musim({ id: "sx", urutan: 4, tanggung_biaya_bersama: false }),
      musim({ id: "s4", urutan: 1, tahun_usaha_id: "th2" }),
    ],
    kategori: [
      { id: "k-sewa", nama: "Kategori A", peran: "sewa", urutan: 1, aktif: true },
      { id: "k-bu", nama: "Kategori B", peran: "saprodi", urutan: 2, aktif: true },
      { id: "k-umum", nama: "Kategori C", peran: null, urutan: 3, aktif: true },
    ],
    sub_kategori: [
      { id: "sub-sewa", kategori_id: "k-sewa", nama: "Sub A", jenis: "biaya_usahatani", urutan: 1, aktif: true },
      { id: "sub-bu", kategori_id: "k-bu", nama: "Sub B", jenis: "biaya_usahatani", urutan: 2, aktif: true },
      { id: "sub-umum", kategori_id: "k-umum", nama: "Sub C", jenis: "biaya_umum", urutan: 3, aktif: true },
    ],
    ...o,
  });
}

function hitung(d: DataHitung, setia = false): HasilLaba {
  const k = buatKonteksHitung(d, opsiUji({ setia }));
  return hitungLaba(k, { hutang: hitungHutang(k) });
}

const m = (h: HasilLaba, id: string) => h.musim.find((x) => x.siklus_id === id)!;
const dekat = (x: number | null | undefined, v: number) => expect(x ?? NaN).toBeCloseTo(v, 6);
const perLahan = <R extends { unit_id: string | null; jumlah: number }>(rinci: R[], u: string | null) =>
  jumlahDari(rinci, (r) => (r.unit_id === u ? r.jumlah : 0));

// ---------------------------------------------------------------------------

describe("LB-1, LB-2, LB-5, LB-6, LB-7 dasar", () => {
  it("LB-1 penerimaan bersih dikurangi potongan; berat atau harga kosong memberi 0; LB-6 biaya pokok per kg", () => {
    const d = kebun({
      penjualan: [
        jual({ id: "j1", berat_kg: 100, harga_per_kg: 5000, potongan_per_kg: 100 }),
        jual({ id: "j2", berat_kg: null, harga_per_kg: 5000 }),
        jual({ id: "j3", berat_kg: 50, harga_per_kg: null }),
        jual({ id: "j4", siklus_id: "s2", berat_kg: 0, harga_per_kg: 5000 }),
      ],
      transaksi: [tx({ siklus_id: "s1", jumlah: 300_000 }), umumTx("u1", "2026-10-01", 50_000)],
    });
    for (const setia of [false, true]) {
      const h = hitung(d, setia);
      const s1 = m(h, "s1");
      expect(s1.penerimaan_bersih).toBe(490_000); // LB-1: 100 × 5.000 − 100 × 100
      expect(s1.bu_langsung).toBe(300_000); // LB-2
      expect(s1.laba_usahatani).toBe(190_000); // LB-5
      expect(s1.panen_kg).toBe(150); // LB-6: berat tanpa harga tetap dihitung panen
      expect(s1.biaya_pokok_per_kg).toBe(2000);
      expect(m(h, "s2").panen_kg).toBe(0);
      expect(m(h, "s2").biaya_pokok_per_kg).toBeNull(); // kosong bila panen 0
      // LB-7: Σ LB-5 semua musim − Σ Biaya Umum.
      expect(h.biaya_umum_total).toBe(50_000);
      expect(h.laba_bersih_kebun).toBe(140_000);
      expect(h.total).toEqual({ penerimaan_bersih: 490_000, bu_langsung: 300_000, beban_persiapan: 0, bagian_sewa: 0, laba_usahatani: 190_000, panen_kg: 150 });
    }
  });

  it("satu baris per musim produksi, berurutan; siklus persiapan tidak punya baris", () => {
    const h = hitung(kebun());
    expect(h.musim.map((x) => x.siklus_id)).toEqual(["s1", "s2", "s3", "sx", "s4"]);
    expect(h.musim.map((x) => x.penanggung)).toEqual([true, true, true, false, true]);
  });

  it("nilai kosong: jumlah kosong memakai kuantitas × harga (TX-1); tanpa keduanya dihitung 0", () => {
    const d = kebun({
      transaksi: [tx({ siklus_id: "s1", jumlah: null, kuantitas: 3, harga_satuan: 1000 }), tx({ siklus_id: "s1", jumlah: null, kuantitas: 3 })],
    });
    expect(m(hitung(d), "s1").bu_langsung).toBe(3000);
  });

  it("LB-2: Sewa bermusim ikut LB-2 di mode setia (Excel H65); di Sawala hanya lewat LB-4", () => {
    const d = kebun({ transaksi: [sewaTx(600_000, { siklus_id: "s1", tahun_usaha_id: "th1", lingkup_unit: "unit", unit_id: "L2" })] });
    const setia = hitung(d, true);
    expect(m(setia, "s1").bu_langsung).toBe(600_000);
    for (const id of ["s1", "s2", "s3", "s4"]) expect(m(setia, id).bagian_sewa).toBe(150_000); // ÷ n = 4
    expect(m(setia, "sx").bagian_sewa).toBe(0);

    const sawala = hitung(d);
    expect(m(sawala, "s1").bu_langsung).toBe(0);
    for (const id of ["s1", "s2", "s3"]) expect(m(sawala, id).bagian_sewa).toBe(200_000); // ÷ 3 penanggung th1
    expect(m(sawala, "s4").bagian_sewa).toBe(0);
    expect(m(sawala, "sx").bagian_sewa).toBe(0);
  });
});

describe("LB-3 beban persiapan", () => {
  const persiapan = () => [
    buLahan("L1", 1_500_000, { siklus_id: "p1" }),
    buLahan("L2", 300_000, { siklus_id: "p1" }),
    tx({ siklus_id: "p1", jumlah: 400_000, lingkup_unit: "umum" }),
    tx({ siklus_id: "p1", jumlah: 400_000, lingkup_unit: "belum" }),
  ];

  it("Sawala: dasar per lahan = langsung + Umum (termasuk lingkup 'belum') × porsi luas; sewa ÷ musim penanggung setahun, milik ÷ 15 slot", () => {
    const h = hitung(kebun({ transaksi: persiapan() }));
    expect(h.pembagi_persiapan).toEqual([
      { unit_id: "L1", siklus_persiapan_id: "p1", kepemilikan: "milik", dasar: 1_700_000, pembagi: 15 },
      { unit_id: "L2", siklus_persiapan_id: "p1", kepemilikan: "sewa", dasar: 900_000, pembagi: 3 },
    ]);
    for (const id of ["s1", "s2", "s3"]) {
      dekat(perLahan(m(h, id).beban_persiapan_rinci, "L1"), 1_700_000 / 15);
      dekat(perLahan(m(h, id).beban_persiapan_rinci, "L2"), 300_000);
      dekat(m(h, id).beban_persiapan, 1_700_000 / 15 + 300_000);
    }
    // Pergantian tahun usaha: lahan milik lanjut ke musim th2; lahan sewa tidak.
    dekat(m(h, "s4").beban_persiapan, 1_700_000 / 15);
    dekat(perLahan(m(h, "s4").beban_persiapan_rinci, "L2"), 0);
    // Bukan penanggung: 0.
    expect(m(h, "sx").beban_persiapan).toBe(0);
    expect(m(h, "sx").beban_persiapan_rinci).toEqual([]);
  });

  it("mode setia: Σ BU siklus persiapan ÷ n untuk tiap musim penanggung, tanpa rincian lahan", () => {
    const h = hitung(kebun({ transaksi: persiapan() }), true);
    for (const id of ["s1", "s2", "s3", "s4"]) {
      expect(m(h, id).beban_persiapan).toBe(650_000); // 2.600.000 ÷ 4
      expect(m(h, id).beban_persiapan_rinci).toEqual([{ unit_id: null, siklus_persiapan_id: "p1", jumlah: 650_000 }]);
    }
    expect(m(h, "sx").beban_persiapan).toBe(0);
  });

  it("persiapan tahun kedua tidak membebani musim tahun pertama", () => {
    const d = kebun({ transaksi: [...persiapan(), buLahan("L2", 200_000, { siklus_id: "p2" })] });
    d.siklus.push(musim({ id: "p2", urutan: 0, jenis: "persiapan", tahun_usaha_id: "th2", tanggung_biaya_bersama: false }));
    const h = hitung(d);
    for (const id of ["s1", "s2", "s3"]) expect(m(h, id).beban_persiapan_rinci.filter((r) => r.siklus_persiapan_id === "p2")).toEqual([]);
    dekat(perLahan(m(h, "s4").beban_persiapan_rinci.filter((r) => r.siklus_persiapan_id === "p2"), "L2"), 200_000);
  });

  it("kepemilikan kosong diperlakukan sewa; luas total 0 membuat bagian Umum menjadi dasar tanpa lahan", () => {
    const d = kebun({
      unit: [unit({ id: "L1", urutan: 1, kepemilikan: null, ukuran: null })],
      transaksi: [buLahan("L1", 300_000, { siklus_id: "p1" }), tx({ siklus_id: "p1", jumlah: 600_000 })],
    });
    const h = hitung(d);
    expect(h.pembagi_persiapan).toEqual([
      { unit_id: "L1", siklus_persiapan_id: "p1", kepemilikan: "sewa", dasar: 300_000, pembagi: 3 },
      { unit_id: null, siklus_persiapan_id: "p1", kepemilikan: "sewa", dasar: 600_000, pembagi: 3 },
    ]);
    for (const id of ["s1", "s2", "s3"]) dekat(m(h, id).beban_persiapan, 300_000);
  });

  it("Sewa pada siklus persiapan masuk LB-4, bukan LB-3 (Sawala)", () => {
    const d = kebun({ transaksi: [sewaTx(300_000, { siklus_id: "p1", tahun_usaha_id: "th1" })] });
    const h = hitung(d);
    expect(h.total.beban_persiapan).toBe(0);
    dekat(h.total.bagian_sewa, 300_000);
  });
});

describe("LB-4 bagian sewa", () => {
  const data = () =>
    kebun({
      transaksi: [
        sewaTx(900_000, { tahun_usaha_id: "th1", lingkup_unit: "unit", unit_id: "L2" }),
        sewaTx(100_000, { tahun_usaha_id: "th2" }),
      ],
      hutang: [hutangSewa({ id: "h1", jumlah_awal: 400_000, tahun_usaha_id: "th2", unit_id: "L2" })],
    });

  it("Sawala: dasar per lahan dan tahun usaha (sewa dibayar + sisa hutang sewa), hanya ke musim penanggung tahun itu", () => {
    const h = hitung(data());
    for (const id of ["s1", "s2", "s3"]) {
      expect(m(h, id).bagian_sewa_rinci).toEqual([{ unit_id: "L2", tahun_usaha_id: "th1", jumlah: 300_000 }]);
    }
    const s4 = m(h, "s4");
    expect(perLahan(s4.bagian_sewa_rinci, "L2")).toBe(400_000);
    expect(perLahan(s4.bagian_sewa_rinci, null)).toBe(100_000); // sewa tanpa lahan
    expect(s4.bagian_sewa).toBe(500_000);
    expect(m(h, "sx").bagian_sewa).toBe(0);
  });

  it("mode setia: (Σ Sewa + Σ sisa hutang beruraian sewa) ÷ n, tanpa mengenal tahun usaha", () => {
    const h = hitung(data(), true);
    for (const id of ["s1", "s2", "s3", "s4"]) expect(m(h, id).bagian_sewa).toBe(350_000); // 1.400.000 ÷ 4
  });

  it("transaksi dan hutang sewa tanpa tahun usaha tidak dibebankan dan dicatat untuk KD-4", () => {
    const d = kebun({
      transaksi: [sewaTx(300_000, { id: "tsewa" }), tx({ id: "tbu", jumlah: 10 }), sewaTx(5, { id: "tsewa-umum-th", tahun_usaha_id: "th1" })],
      hutang: [hutangSewa({ id: "hs", jumlah_awal: 50_000 })],
    });
    const h = hitung(d);
    expect(h.tak_terbebankan.sewa_tanpa_tahun).toEqual({ transaksi: ["tsewa"], hutang: ["hs"] });
    // BU tanpa musim yang bukan Sewa.
    expect(h.tak_terbebankan.bu_tanpa_musim).toEqual(["tbu"]);
    dekat(h.total.bagian_sewa, 5);
  });
});

describe("tutup buku dan dibebankan merata", () => {
  const sewaL2 = () => sewaTx(900_000, { tahun_usaha_id: "th1", lingkup_unit: "unit", unit_id: "L2" });
  const angkaS1: Partial<AngkaLabaMusim> = {
    bu_langsung: 777,
    bagian_sewa: 300_000,
    laba_usahatani: -300_777,
    bagian_sewa_rinci: [{ unit_id: "L2", tahun_usaha_id: "th1", jumlah: 300_000 }],
  };

  it("musim tutup buku memakai angka tersimpan walau transaksinya berubah; sewa susulan dibagi ke musim yang masih terbuka", () => {
    const d = kebun({
      transaksi: [sewaL2(), sewaTx(300_000, { tahun_usaha_id: "th1", lingkup_unit: "unit", unit_id: "L2" }), tx({ siklus_id: "s1", jumlah: 5_000_000 })],
      tutup_buku: [tutup("s1", angkaS1)],
    });
    d.siklus.find((s) => s.id === "s1")!.status = "ditutup";
    const h = hitung(d);
    const s1 = m(h, "s1");
    expect(s1).toEqual({ ...ANGKA_TUTUP_BUKU_NOL.laba, ...angkaS1, siklus_id: "s1", penanggung: true, ditutup: true, dari_tutup_buku: true });
    // (1.200.000 − 300.000 tersimpan) ÷ (3 slot − 1 ditutup)
    expect(m(h, "s2").bagian_sewa).toBe(450_000);
    expect(m(h, "s3").bagian_sewa).toBe(450_000);
    // LB-7 memakai LB-5 tersimpan.
    expect(h.laba_bersih_kebun).toBe(-300_777 - 900_000);

    // Mode setia mengabaikan tutup buku dan menghitung ulang.
    const setia = hitung(d, true);
    const s1Setia = m(setia, "s1");
    expect(s1Setia.dari_tutup_buku).toBe(false);
    expect(s1Setia.ditutup).toBe(true);
    expect(s1Setia.bu_langsung).toBe(5_000_000);
    expect(s1Setia.bagian_sewa).toBe(300_000); // 1.200.000 ÷ 4
  });

  it("semua musim penanggung setahun ditutup: sisa sewa dan sisa persiapan lahan sewa tak terbebankan; lahan milik lanjut ke tahun berikutnya", () => {
    const d = kebun({
      transaksi: [sewaL2(), buLahan("L2", 300_000, { siklus_id: "p1" }), buLahan("L1", 1_500_000, { siklus_id: "p1" })],
      tutup_buku: [tutup("s1", {}), tutup("s2", {}), tutup("s3", {})],
    });
    const h = hitung(d);
    expect(h.tak_terbebankan.sisa_sewa).toEqual([{ unit_id: "L2", tahun_usaha_id: "th1", jumlah: 900_000 }]);
    expect(h.tak_terbebankan.sisa_persiapan).toEqual([{ unit_id: "L2", siklus_persiapan_id: "p1", jumlah: 300_000 }]);
    // L1 milik: 1.500.000 ÷ (15 slot − 3 ditutup)
    dekat(perLahan(m(h, "s4").beban_persiapan_rinci, "L1"), 125_000);
    expect(m(h, "s4").bagian_sewa).toBe(0);
  });

  it("musim batal (terhapus, tidak dimuat): bagiannya pindah ke musim penanggung lain pada tahun itu", () => {
    const d = kebun({ transaksi: [sewaL2(), buLahan("L2", 300_000, { siklus_id: "p1" })] });
    d.siklus = d.siklus.filter((s) => s.id !== "s3");
    const h = hitung(d);
    for (const id of ["s1", "s2"]) {
      expect(m(h, id).bagian_sewa).toBe(450_000);
      expect(m(h, id).beban_persiapan).toBe(150_000);
    }
    expect(h.pembagi_persiapan.find((p) => p.unit_id === "L2")!.pembagi).toBe(2);
  });
});

describe("LB-8 biaya umum musim", () => {
  /** s1 1 Sep–31 Des 2026; s2 20 Des 2026–30 Apr 2027; s3 belum dibuka; s4 10 Sep–31 Des 2027. */
  function berjadwal(o: Partial<DataHitung> = {}): DataHitung {
    const d = kebun(o);
    const atur = (id: string, buka: string | null, tutupTgl: string | null) => {
      const s = d.siklus.find((x) => x.id === id)!;
      s.tanggal_buka = buka;
      s.tanggal_tutup = tutupTgl;
    };
    atur("s1", "2026-09-01", "2026-12-31");
    atur("s2", "2026-12-20", "2027-04-30");
    atur("s3", null, null);
    atur("sx", null, null);
    atur("s4", "2027-09-10", "2027-12-31");
    return d;
  }

  const biaya = () => [
    umumTx("u1", "2026-10-01", 100, { siklus_id: "s3" }), // musim terisi
    umumTx("u2", "2026-10-01", 200), // terbuka pada tanggalnya
    umumTx("u3", "2026-12-25", 300), // dua musim terbuka: dibagi rata
    umumTx("u4", "2027-06-01", 400), // di antara musim: ke musim yang dibuka sesudahnya
    umumTx("u5", "2026-10-02", 500, { siklus_id: "p1" }), // siklus persiapan: menurut tanggal (C4)
    umumTx("u6", "2028-01-01", 600), // tanpa tujuan
    umumTx("u7", "2026-08-01", 700), // sebelum musim pertama dibuka
  ];

  it("Sawala: setiap cabang tujuan", () => {
    const h = hitung(berjadwal({ transaksi: biaya() }));
    expect(m(h, "s1").biaya_umum_musim).toBe(200 + 150 + 500 + 700);
    expect(m(h, "s2").biaya_umum_musim).toBe(150);
    expect(m(h, "s3").biaya_umum_musim).toBe(100);
    expect(m(h, "s4").biaya_umum_musim).toBe(400);
    expect(m(h, "sx").biaya_umum_musim).toBe(0);
    expect(h.tak_terbebankan.biaya_umum_tanpa_tujuan).toEqual(["u6"]);
    expect(m(h, "s2").biaya_umum_rinci).toEqual([{ transaksi_id: "u3", sub_kategori_id: "sub-umum", jumlah: 150 }]);
    // LB-7 tetap memakai seluruh Biaya Umum.
    expect(h.biaya_umum_total).toBe(2800);
  });

  it("tujuan sudah tutup buku: ke musim terbuka yang dibuka paling awal; transaksi tercakup hanya membagikan sisanya", () => {
    const d = berjadwal({
      transaksi: [umumTx("u2", "2026-10-01", 200), umumTx("u3", "2026-12-25", 300), umumTx("u8", "2026-10-05", 800)],
      tutup_buku: [
        tutup(
          "s1",
          {
            biaya_umum_musim: 350,
            biaya_umum_rinci: [
              { transaksi_id: "u2", sub_kategori_id: "sub-umum", jumlah: 200 },
              { transaksi_id: "u3", sub_kategori_id: "sub-umum", jumlah: 150 },
            ],
          },
          ["u2", "u3"],
          "2026-12-31",
        ),
      ],
    });
    const h = hitung(d);
    expect(m(h, "s1").biaya_umum_musim).toBe(350); // tersimpan
    // u2 seluruhnya sudah dibebankan; u3 sisa 150 ke s2; u8 bertujuan s1 (ditutup) → s2 (dibuka paling awal).
    expect(m(h, "s2").biaya_umum_rinci).toEqual([
      { transaksi_id: "u3", sub_kategori_id: "sub-umum", jumlah: 150 },
      { transaksi_id: "u8", sub_kategori_id: "sub-umum", jumlah: 800 },
    ]);
    expect(h.tak_terbebankan.biaya_umum_tanpa_tujuan).toEqual([]);
  });

  it("mode setia: LB-8 tidak ada", () => {
    const h = hitung(berjadwal({ transaksi: biaya() }), true);
    for (const x of h.musim) {
      expect(x.biaya_umum_musim).toBe(0);
      expect(x.biaya_umum_rinci).toEqual([]);
    }
    expect(h.tak_terbebankan.biaya_umum_tanpa_tujuan).toEqual([]);
    expect(h.laba_bersih_kebun).toBe(-2800);
  });
});

// Dipindah dari uji/tinjau/spek.test.ts (temuan S1, S3) dan uji/tinjau/kode.test.ts (cacat 6), sesudah diperbaiki.
describe("tinjauan: LB-3 sesudah lahan berubah, KD-4 tahun usaha tanpa musim, penjualan belum lengkap", () => {
  const HARI = "2027-01-10";

  /** Dua lahan sewa 1.000 m², satu siklus persiapan dengan BU Umum 600.000, dua musim penanggung. */
  function kebunPersiapan(): DataHitung {
    return dataHitungUji({
      pengaturan: { ...dataHitungUji().pengaturan, potong_penyusutan: false },
      unit: [unitUji("L1", 1000, 1), unitUji("L2", 1000, 2)],
      siklus: [
        siklusUji("p1", "persiapan", 0, { tanggal_buka: "2026-09-01" }),
        siklusUji("s1", "produksi", 1, { tanggal_buka: "2026-09-10" }),
        siklusUji("s2", "produksi", 2, { tanggal_buka: "2027-01-01" }),
      ],
      kategori: structuredClone(KATEGORI_UJI),
      sub_kategori: structuredClone(SUB_UJI),
      transaksi: [trUji("pp", { sub_kategori_id: "sTk", siklus_id: "p1", jumlah: 600_000, tanggal: "2026-09-02" })],
      penjualan: [{ id: "j1", tanggal: "2026-12-20", unit_id: null, siklus_id: "s1", berat_kg: 100, harga_per_kg: 10_000, potongan_per_kg: 0 }],
    });
  }

  /** s1 ditutup (BH-9) dengan LB-3 = 300.000 (L1 150.000 + L2 150.000), lalu `ubah` diterapkan pada data. */
  function sesudahTutup(ubah: (d: DataHitung) => void) {
    const k = buatKonteksHitung(kebunPersiapan(), opsiUji({ hariIni: HARI }));
    const tb = susunTutupBuku(k, hitungIntiDariKonteks(k), "s1", "2026-12-31");
    if (!tb.boleh) throw new Error("persiapan uji: s1 harus bisa ditutup");
    expect(tb.angka.laba.beban_persiapan).toBeCloseTo(300_000, 6);
    const d2 = kebunPersiapan();
    d2.siklus[1] = { ...d2.siklus[1], status: "ditutup", tanggal_tutup: "2026-12-31" };
    d2.tutup_buku = [{ id: "tb1", siklus_id: "s1", tanggal_tutup: "2026-12-31", angka: tb.angka, transaksi_dicakup: tb.transaksi_dicakup }];
    ubah(d2);
    return hitungIntiDariKonteks(buatKonteksHitung(d2, opsiUji({ hariIni: HARI })));
  }

  it("S1 LB-3: biaya persiapan dibebankan tepat sekali walau lahan dinonaktifkan sesudah tutup buku", () => {
    const h2 = sesudahTutup((d) => {
      d.unit[1] = { ...d.unit[1], aktif: false };
    });
    const s1 = m(h2.laba, "s1");
    const s2 = m(h2.laba, "s2");
    // "Dibebankan merata" (§0): sisa = 600.000 − 300.000. Bagian tersimpan L2 (150.000, seluruhnya dari bagian Umum)
    // dikurangkan dari bagian Umum yang kini dibagi ke L1 saja: dasar L1 = 450.000, tersimpan 150.000, ke s2 300.000.
    // (Sebelum perbaikan: s2 = 450.000, Σ 750.000.)
    dekat(s1.beban_persiapan + s2.beban_persiapan, 600_000);
    dekat(perLahan(s2.beban_persiapan_rinci, "L1"), 300_000);
    dekat(perLahan(s2.beban_persiapan_rinci, "L2"), 0);
    // NR-1.4 = BU persiapan yang belum dibebankan = LB-3 musim terbuka; KD-4 tetap OK.
    dekat(h2.neraca.biaya_tanaman_dalam_proses, s2.beban_persiapan);
    expect(h2.kontrol.kontrol.find((r) => r.kode === "KD-4")!.status).toBe("ok");
  });

  it("S1 LB-3: lahan baru sesudah tutup buku ikut porsi sisa, total tetap 600.000", () => {
    const h2 = sesudahTutup((d) => {
      d.unit.push(unitUji("L3", 1000, 3));
    });
    const s2 = m(h2.laba, "s2");
    // Porsi kini 1/3: dasar 200.000 per lahan. L1, L2: 200.000 − 150.000; L3: 200.000 (belum menerima apa pun).
    dekat(perLahan(s2.beban_persiapan_rinci, "L1"), 50_000);
    dekat(perLahan(s2.beban_persiapan_rinci, "L3"), 200_000);
    dekat(m(h2.laba, "s1").beban_persiapan + s2.beban_persiapan, 600_000);
    expect(h2.kontrol.kontrol.find((r) => r.kode === "KD-4")!.status).toBe("ok");
  });

  it("S1 LB-3: lahan yang sejak awal tidak aktif dengan biaya langsung tidak mengubah bagian lahan lain sesudah tutup buku", () => {
    const tambahC = (d: DataHitung) => {
      d.unit.push(unitUji("C", 2000, 3, { aktif: false }));
      d.transaksi.push(trUji("ppC", { sub_kategori_id: "sTk", siklus_id: "p1", lingkup_unit: "unit", unit_id: "C", jumlah: 80_000 }));
    };
    const awal = kebunPersiapan();
    tambahC(awal);
    const sebelum = hitungIntiDariKonteks(buatKonteksHitung(awal, opsiUji({ hariIni: HARI })));
    const k = buatKonteksHitung(awal, opsiUji({ hariIni: HARI }));
    const tb = susunTutupBuku(k, hitungIntiDariKonteks(k), "s1", "2026-12-31");
    if (!tb.boleh) throw new Error("persiapan uji: s1 harus bisa ditutup");
    const d2 = structuredClone(awal);
    d2.siklus[1] = { ...d2.siklus[1], status: "ditutup", tanggal_tutup: "2026-12-31" };
    d2.tutup_buku = [{ id: "tb1", siklus_id: "s1", tanggal_tutup: "2026-12-31", angka: tb.angka, transaksi_dicakup: tb.transaksi_dicakup }];
    const sesudah = hitungIntiDariKonteks(buatKonteksHitung(d2, opsiUji({ hariIni: HARI })));
    // C: dasar 80.000 (langsung, porsi Umum 0) → 40.000 per musim. L1, L2: 150.000 per musim, sebelum dan sesudah tutup.
    for (const u of ["L1", "L2", "C"]) {
      dekat(perLahan(m(sesudah.laba, "s2").beban_persiapan_rinci, u), perLahan(m(sebelum.laba, "s2").beban_persiapan_rinci, u));
    }
    dekat(perLahan(m(sesudah.laba, "s2").beban_persiapan_rinci, "C"), 40_000);
    dekat(m(sesudah.laba, "s1").beban_persiapan + m(sesudah.laba, "s2").beban_persiapan, 680_000);
  });

  const duaTahun = [
    { id: "th1", nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" },
    { id: "th2", nama: "2027/28", mulai: "2027-09-01", akhir: "2028-08-31" },
  ];

  it("S3 KD-4: sewa tahun usaha berikutnya yang musimnya belum dibuat menunggu musim, bukan CEK", () => {
    const d = dataHitungUji({
      tahun_usaha: duaTahun,
      kategori: structuredClone(KATEGORI_UJI),
      sub_kategori: structuredClone(SUB_UJI),
      // Sewa setahun ke depan dibayar di muka (catatan §6: "Sewa tahun berikutnya tidak membebani musim tahun ini").
      transaksi: [trUji("sw2", { sub_kategori_id: "sSewa", tahun_usaha_id: "th2", jumlah: 900_000 })],
    });
    const h = hitungIntiDariKonteks(buatKonteksHitung(d, opsiUji()));
    expect(h.kontrol.kontrol.find((r) => r.kode === "KD-4")!.status).toBe("ok");
    expect(h.laba.tak_terbebankan.sisa_sewa).toEqual([]);
    expect(h.laba.menunggu_musim.sewa).toEqual([{ unit_id: null, tahun_usaha_id: "th2", jumlah: 900_000 }]);
    expect(h.sorotan.sorotan.find((s) => s.kode === "SR-10")!.status).not.toBe("kritis");
    // NR-1.3 tetap memuat sewa dibayar di muka itu; neraca seimbang.
    expect(h.neraca.status).toBe("seimbang");
  });

  it("S3 KD-4: tahun usaha yang sudah berakhir tanpa musim penanggung tetap CEK (sisa sewa tak terbebankan)", () => {
    const d = dataHitungUji({
      tahun_usaha: duaTahun,
      kategori: structuredClone(KATEGORI_UJI),
      sub_kategori: structuredClone(SUB_UJI),
      transaksi: [trUji("sw2", { sub_kategori_id: "sSewa", tahun_usaha_id: "th2", jumlah: 900_000 })],
    });
    const h = hitungIntiDariKonteks(buatKonteksHitung(d, opsiUji({ hariIni: "2028-09-01" })));
    expect(h.kontrol.kontrol.find((r) => r.kode === "KD-4")!.status).toBe("cek");
    expect(h.laba.tak_terbebankan.sisa_sewa).toEqual([{ unit_id: null, tahun_usaha_id: "th2", jumlah: 900_000 }]);
    expect(h.laba.menunggu_musim.sewa).toEqual([]);
  });

  it("S3 KD-4: persiapan lahan sewa pada tahun usaha berikutnya tanpa musim menunggu musim", () => {
    const d = dataHitungUji({
      tahun_usaha: duaTahun,
      unit: [unitUji("L1", 1000, 1)],
      siklus: [...dataHitungUji().siklus, siklusUji("p2", "persiapan", 0, { tahun_usaha_id: "th2" })],
      kategori: structuredClone(KATEGORI_UJI),
      sub_kategori: structuredClone(SUB_UJI),
      transaksi: [trUji("pp2", { sub_kategori_id: "sTk", siklus_id: "p2", tahun_usaha_id: "th2", jumlah: 400_000 })],
    });
    const h = hitungIntiDariKonteks(buatKonteksHitung(d, opsiUji()));
    expect(h.kontrol.kontrol.find((r) => r.kode === "KD-4")!.status).toBe("ok");
    expect(h.laba.menunggu_musim.persiapan).toEqual([{ unit_id: "L1", siklus_persiapan_id: "p2", jumlah: 400_000 }]);
  });

  it("cacat 6 (LB-1, ATURAN §0): penjualan tanpa harga dihitung 0 dan dicatat belum lengkap", () => {
    const d = dataHitungUji({
      penjualan: [
        { id: "pj-tanpa-harga", tanggal: "2026-11-25", unit_id: null, siklus_id: "s1", berat_kg: 1000, harga_per_kg: null, potongan_per_kg: 0 },
        { id: "pj-tanpa-berat", tanggal: "2026-11-26", unit_id: null, siklus_id: "s1", berat_kg: null, harga_per_kg: 5000, potongan_per_kg: 0 },
        { id: "pj-lengkap", tanggal: "2026-11-27", unit_id: null, siklus_id: "s1", berat_kg: 10, harga_per_kg: 5000, potongan_per_kg: 0 },
      ],
    });
    const h = hitungIntiDariKonteks(buatKonteksHitung(d, opsiUji()));
    expect(h.laba.musim[0].penerimaan_bersih).toBe(50_000);
    expect(h.laba.penjualan_belum_lengkap).toEqual(["pj-tanpa-harga", "pj-tanpa-berat"]);
    // Mode setia mencatatnya juga (tidak ada sel Excel; hanya daftar).
    expect(hitungIntiDariKonteks(buatKonteksHitung(d, opsiUji({ setia: true }))).laba.penjualan_belum_lengkap).toHaveLength(2);
  });
});
