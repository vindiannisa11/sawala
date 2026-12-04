/**
 * Uji keluarga ST (stok bahan, ATURAN §4) dengan data kecil buatan tangan: ST-1, ST-2, ST-3, ST-4, ST-5,
 * cabang mode setia dan Sawala, serta kasus tepi kemasan tanpa isi dan nilai kosong.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungStok,
  label,
  type BahanHitung,
  type DataHitung,
  type KegiatanHitung,
  type PemakaianBahanHitung,
  type TransaksiHitung,
  type UnitHitung,
} from "@/inti/hitung";
import { bahanKartuStok, BAHAN_KARTU_STOK_EXCEL } from "@/inti/hitung/stok";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { hitungInti } from "@/inti/hitung";
import { REFERENSI_TINJAU, kegiatanTinjau, txTinjau } from "../bantu/data-tinjau";

const unit = (id: string, urutan: number): UnitHitung => ({ id, kode: id, nama: null, kepemilikan: "sewa", ukuran: 1000, aktif: true, urutan });

const bahan = (id: string, o: Partial<BahanHitung> = {}): BahanHitung => ({
  id,
  nama: `Bahan ${id}`,
  satuan_pakai_id: "sp",
  kemasan_beli_id: "sk",
  isi_per_kemasan: 1000,
  batas_menipis: 100,
  stok_awal: 0,
  urutan: 1,
  aktif: true,
  ...o,
});

let nomor = 0;
const beli = (bahan_id: string, satuan_beli: TransaksiHitung["satuan_beli"], kuantitas: number | null, o: Partial<TransaksiHitung> = {}): TransaksiHitung => ({
  id: `t${++nomor}`,
  tanggal: "2026-11-20",
  no_bukti: `TR-${nomor}`,
  sub_kategori_id: null,
  lingkup_unit: "umum",
  unit_id: null,
  siklus_id: null,
  tahun_usaha_id: null,
  uraian: null,
  satuan_id: null,
  kuantitas,
  harga_satuan: null,
  jumlah: 10000,
  status: "lunas",
  dibayar_ke: null,
  sumber_dana: "kas_pemodal",
  bahan_id,
  satuan_beli,
  hutang_id: null,
  aset_id: null,
  ...o,
});

const kegiatan = (id: string, unit_id: string | null, status: KegiatanHitung["status"] = "selesai"): KegiatanHitung => ({
  id,
  tanggal: "2026-11-25",
  unit_id,
  jenis_kegiatan_id: null,
  uraian: null,
  jumlah_pekerja: 1,
  pekerja_harian: false,
  porsi_hok: 1,
  status,
  kondisi: null,
});

const pakai = (kegiatan_id: string, bahan_id: string, jumlah: number | null): PemakaianBahanHitung => ({
  id: `p${++nomor}`,
  kegiatan_id,
  bahan_id,
  jumlah,
});

function hitung(o: Partial<DataHitung>, setia = false) {
  return hitungStok(buatKonteksHitung(dataHitungUji(o), opsiUji({ setia })));
}

describe("ST-1 total dibeli", () => {
  it("stok awal + beli satuan pakai + beli kemasan × isi per kemasan", () => {
    const h = hitung({
      bahan: [bahan("b1", { stok_awal: 50, isi_per_kemasan: 250 })],
      transaksi: [beli("b1", "pakai", 100), beli("b1", "pakai", 20), beli("b1", "kemasan", 4)],
    });
    expect(h.bahan[0].dibeli).toBe(50 + 120 + 4 * 250);
  });

  it("semua status transaksi dihitung; transaksi tanpa bahan atau tanpa satuan beli diabaikan", () => {
    const h = hitung({
      bahan: [bahan("b1")],
      transaksi: [
        beli("b1", "pakai", 10, { status: "belum_bayar" }),
        beli("b1", "pakai", 5, { status: "kasbon" }),
        beli("b1", null, 999),
        beli("b1", "pakai", 7, { bahan_id: null }),
      ],
    });
    expect(h.bahan[0].dibeli).toBe(15);
  });

  it("nilai kosong: kuantitas kosong dihitung 0", () => {
    const h = hitung({ bahan: [bahan("b1")], transaksi: [beli("b1", "pakai", null), beli("b1", "pakai", 3)] });
    expect(h.bahan[0].dibeli).toBe(3);
  });

  it("kemasan tanpa isi: pembelian kemasan tidak menambah ST-1 (nilai kosong tidak ditebak)", () => {
    const h = hitung({ bahan: [bahan("b1", { isi_per_kemasan: null, stok_awal: 5 })], transaksi: [beli("b1", "kemasan", 2), beli("b1", "pakai", 1)] });
    expect(h.bahan[0].dibeli).toBe(6);
    expect(h.bahan[0].kemasan_tanpa_isi).toBe(true);
  });
});

describe("ST-2 total dipakai", () => {
  it("hanya kegiatan terhitung (Selesai); Rencana tidak dihitung; jumlah kosong = 0", () => {
    const h = hitung({
      bahan: [bahan("b1", { stok_awal: 1000 })],
      kegiatan: [kegiatan("k1", "L1"), kegiatan("k2", "L1", "rencana"), kegiatan("k3", null)],
      pemakaian_bahan: [pakai("k1", "b1", 200), pakai("k2", "b1", 500), pakai("k3", "b1", 30), pakai("k3", "b1", null)],
    });
    expect(h.bahan[0].dipakai).toBe(230);
  });

  it("pemakaian pada kegiatan yang tidak dimuat (misalnya terhapus) tidak dihitung", () => {
    const h = hitung({ bahan: [bahan("b1")], pemakaian_bahan: [pakai("hilang", "b1", 10)] });
    expect(h.bahan[0].dipakai).toBe(0);
  });
});

describe("ST-3 sisa", () => {
  it("ST-1 − ST-2, boleh negatif", () => {
    const h = hitung({
      bahan: [bahan("b1", { stok_awal: 100 }), bahan("b2", { stok_awal: 10 })],
      kegiatan: [kegiatan("k1", "L1")],
      pemakaian_bahan: [pakai("k1", "b1", 40), pakai("k1", "b2", 25)],
    });
    expect(h.bahan.map((b) => b.sisa)).toEqual([60, -15]);
  });
});

describe("ST-4 status (berurutan)", () => {
  const dgn = (b: Partial<BahanHitung>, transaksi: TransaksiHitung[], dipakai = 0, setia = false) =>
    hitung(
      {
        bahan: [bahan("b1", b)],
        transaksi,
        kegiatan: [kegiatan("k1", "L1")],
        pemakaian_bahan: dipakai ? [pakai("k1", "b1", dipakai)] : [],
      },
      setia,
    ).bahan[0].status;

  it("aman, menipis (sisa ≤ batas), minus", () => {
    expect(dgn({ batas_menipis: 100 }, [beli("b1", "pakai", 500)], 100)).toBe("aman");
    expect(dgn({ batas_menipis: 100 }, [beli("b1", "pakai", 500)], 400)).toBe("menipis");
    expect(dgn({ batas_menipis: 100 }, [beli("b1", "pakai", 500)], 600)).toBe("minus");
  });

  it("belum dibeli didahulukan dari minus (ST-1 = 0 walau sudah dipakai)", () => {
    expect(dgn({}, [], 100)).toBe("belum_dibeli");
    expect(dgn({}, [], 0)).toBe("belum_dibeli");
  });

  it("stok awal saja sudah bukan 'belum dibeli'", () => {
    expect(dgn({ stok_awal: 500, batas_menipis: 100 }, [])).toBe("aman");
  });

  it("isi kemasan kosong didahulukan dari semua status lain", () => {
    expect(dgn({ isi_per_kemasan: null }, [beli("b1", "kemasan", 3)], 100)).toBe("isi_kemasan_kosong");
    expect(dgn({ isi_per_kemasan: null, stok_awal: 1000 }, [beli("b1", "kemasan", 3)])).toBe("isi_kemasan_kosong");
  });

  it("isi kemasan kosong tanpa pembelian kemasan tidak memicu status itu", () => {
    expect(dgn({ isi_per_kemasan: null }, [beli("b1", "pakai", 500)])).toBe("aman");
  });

  it("Sawala: pembelian kemasan berkuantitas kosong tetap memicu isi kemasan kosong; setia: perlu Σ kuantitas > 0", () => {
    const t = () => [beli("b1", "kemasan", null)];
    expect(dgn({ isi_per_kemasan: null }, t())).toBe("isi_kemasan_kosong");
    expect(dgn({ isi_per_kemasan: null }, t(), 0, true)).toBe("belum_dibeli");
  });

  it("batas menipis kosong: Sawala melewati pemeriksaan; setia memakai N(kosong) = 0", () => {
    expect(dgn({ batas_menipis: null }, [beli("b1", "pakai", 100)], 100)).toBe("aman");
    expect(dgn({ batas_menipis: null }, [beli("b1", "pakai", 100)], 100, true)).toBe("menipis");
    expect(dgn({ batas_menipis: null }, [beli("b1", "pakai", 100)], 50, true)).toBe("aman");
  });

  it("label status: Sawala dan Excel", () => {
    expect(label("status_stok", "isi_kemasan_kosong", "excel")).toBe("Isi kemasan ?");
    expect(label("status_stok", "isi_kemasan_kosong")).toBe("Isi kemasan belum diketahui");
    expect(label("status_stok", "menipis", "excel")).toBe("Menipis");
  });
});

describe("ST-5 pemakaian per lahan", () => {
  it("dikelompokkan per (lahan, bahan), urutan bahan lalu lahan, kegiatan tanpa lahan = null", () => {
    const h = hitung({
      unit: [unit("L1", 1), unit("L2", 2)],
      bahan: [bahan("b1"), bahan("b2")],
      kegiatan: [kegiatan("k1", "L2"), kegiatan("k2", "L1"), kegiatan("k3", null), kegiatan("k4", "L1", "rencana"), kegiatan("k5", "L2")],
      pemakaian_bahan: [
        pakai("k1", "b2", 5),
        pakai("k1", "b1", 10),
        pakai("k2", "b1", 7),
        pakai("k3", "b1", 1),
        pakai("k4", "b1", 1000),
        pakai("k5", "b1", 3),
        pakai("k5", "b1", null),
      ],
    });
    expect(h.pemakaian_per_unit).toEqual([
      { unit_id: "L1", bahan_id: "b1", jumlah: 7 },
      { unit_id: "L2", bahan_id: "b1", jumlah: 13 },
      { unit_id: null, bahan_id: "b1", jumlah: 1 },
      { unit_id: "L2", bahan_id: "b2", jumlah: 5 },
    ]);
    // Σ ST-5 = ST-2
    const total = h.pemakaian_per_unit.filter((x) => x.bahan_id === "b1").reduce((s, x) => s + x.jumlah, 0);
    expect(total).toBe(h.bahan[0].dipakai);
  });
});

describe("kartu stok (ATURAN 19 no. 1)", () => {
  it("ST-1 sampai ST-4 untuk semua bahan di kedua mode; setia memantau 6 bahan pertama saja", () => {
    const daftar = Array.from({ length: 8 }, (_, i) => bahan(`b${i + 1}`, { urutan: i + 1 }));
    const data = dataHitungUji({ bahan: daftar });
    for (const setia of [false, true]) {
      const k = buatKonteksHitung(data, opsiUji({ setia }));
      const h = hitungStok(k);
      expect(h.bahan.map((b) => b.bahan_id)).toEqual(daftar.map((b) => b.id));
      expect(bahanKartuStok(k, h).length).toBe(setia ? BAHAN_KARTU_STOK_EXCEL : 8);
    }
  });

  it("tanpa nama: aturan tidak bergantung pada nama bahan atau satuan", () => {
    const a = hitung({ bahan: [bahan("b1", { nama: "Urea", stok_awal: 9 })] });
    const b = hitung({ bahan: [bahan("b1", { nama: "apa saja", stok_awal: 9 })] });
    expect(a).toEqual(b);
  });
});

// Dipindah dari uji/tinjau/kode.test.ts (cacat 2) sesudah ST-3 memakai bantu.kurangi.
describe("ST-3/ST-4 pecahan biner (SR-6)", () => {
  it("beli 0,3 lalu pakai 0,1 + 0,2: sisa tepat 0, tidak berstatus Minus / KRITIS", () => {
    const data = dataHitungUji({
      ...REFERENSI_TINJAU,
      bahan: [
        { id: "b1", nama: "B1", satuan_pakai_id: "sat-l", kemasan_beli_id: null, isi_per_kemasan: null, batas_menipis: null, stok_awal: 0, urutan: 1, aktif: true },
      ],
      transaksi: [txTinjau({ id: "t1", bahan_id: "b1", satuan_beli: "pakai", kuantitas: 0.3, satuan_id: "sat-l", jumlah: 30000 })],
      kegiatan: [kegiatanTinjau("g1"), kegiatanTinjau("g2")],
      pemakaian_bahan: [
        { id: "p1", kegiatan_id: "g1", bahan_id: "b1", jumlah: 0.1 },
        { id: "p2", kegiatan_id: "g2", bahan_id: "b1", jumlah: 0.2 },
      ],
    });
    const h = hitungInti(data, opsiUji());
    // ST-3 = 0,3 − (0,1 + 0,2) = 0 → ST-4 butir (4) "sisa ≤ batas menipis" tidak berlaku (batas kosong) → Aman.
    expect(h.stok.bahan[0].sisa).toBe(0);
    expect(h.stok.bahan[0].status).toBe("aman");
    expect(h.sorotan.sorotan.find((s) => s.kode === "SR-6")!.status).toBe("ok");
    // Sisa yang benar-benar negatif tetap Minus.
    data.pemakaian_bahan[1].jumlah = 0.2000001;
    expect(hitungInti(data, opsiUji()).stok.bahan[0].status).toBe("minus");
  });
});
