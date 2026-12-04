/**
 * Uji satuan keluarga AK (ATURAN §15): AK-1 minggu, AK-2 arus kas mingguan, AK-3 riwayat harga jual per musim.
 * Cabang Sawala (minggu sampai minggu berjalan atau data terakhir; semua musim) dan mode setia (tepat 8 minggu,
 * 3 musim; ATURAN 19 no. 11). Kasus tepi: minggu yang melewati 31 Desember / 1 Januari, nilai transaksi kosong,
 * penjualan tanpa berat atau tanpa harga, tanpa transaksi.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungArusKas,
  type PenjualanHitung,
  type SiklusHitung,
  type TransaksiHitung,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { hitungInti } from "@/inti/hitung";
import { REFERENSI_TINJAU, txTinjau, type TxTinjau } from "../bantu/data-tinjau";

function tx(o: Partial<TransaksiHitung> & { id: string; tanggal: string }): TransaksiHitung {
  return {
    no_bukti: o.id,
    sub_kategori_id: null,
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

function jual(o: Partial<PenjualanHitung> & { id: string; tanggal: string }): PenjualanHitung {
  return { unit_id: null, siklus_id: "s1", berat_kg: null, harga_per_kg: null, potongan_per_kg: 0, ...o };
}

function musim(id: string, urutan: number, jenis: SiklusHitung["jenis"] = "produksi"): SiklusHitung {
  return {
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
  };
}

describe("AK-1 minggu dan AK-2 arus kas mingguan", () => {
  const transaksi = [
    tx({ id: "t1", tanggal: "2026-11-11", jumlah: 1000 }), // Rabu: minggu pertama mulai Senin 9 Nov
    tx({ id: "t2", tanggal: "2026-11-15", jumlah: 500, status: "cicilan_hutang" }), // Minggu: masih minggu 9 Nov
    tx({ id: "t3", tanggal: "2026-11-16", jumlah: null, kuantitas: 3, harga_satuan: 100 }), // TX-1: 300
    tx({ id: "t4", tanggal: "2026-11-17", jumlah: null }), // nilai belum diketahui: 0
    tx({ id: "t5", tanggal: "2026-11-30", jumlah: 2000, status: "kasbon" }),
  ];
  const penjualan = [jual({ id: "p1", tanggal: "2026-11-18", berat_kg: 10, harga_per_kg: 5000, potongan_per_kg: 200 })];

  it("Sawala: dari minggu transaksi paling awal sampai minggu hariIni; keluar semua status; masuk = penerimaan bersih", () => {
    const h = hitungArusKas(buatKonteksHitung(dataHitungUji({ transaksi, penjualan }), opsiUji()));
    expect(h.minggu).toEqual([
      { minggu: "2026-11-09", keluar: 1500, masuk: 0, kumulatif: 1500 },
      { minggu: "2026-11-16", keluar: 300, masuk: 48_000, kumulatif: 1800 },
      { minggu: "2026-11-23", keluar: 0, masuk: 0, kumulatif: 1800 },
      { minggu: "2026-11-30", keluar: 2000, masuk: 0, kumulatif: 3800 },
    ]);
  });

  it("mode setia: tepat 8 minggu; transaksi sesudah minggu ke-8 tidak tampil (Excel)", () => {
    const lama = [...transaksi, tx({ id: "t6", tanggal: "2027-01-05", jumlah: 7 })];
    const h = hitungArusKas(buatKonteksHitung(dataHitungUji({ transaksi: lama, penjualan }), opsiUji({ setia: true })));
    expect(h.minggu.map((m) => m.minggu)).toEqual([
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
    expect(h.minggu.at(-1)!.kumulatif).toBe(3800);
    // Sawala memuat minggu 4 Januari 2027 (data terakhir sesudah hariIni).
    const s = hitungArusKas(buatKonteksHitung(dataHitungUji({ transaksi: lama, penjualan }), opsiUji()));
    expect(s.minggu.at(-1)).toEqual({ minggu: "2027-01-04", keluar: 7, masuk: 0, kumulatif: 3807 });
  });

  it("pergantian tahun: minggu 28 Desember memuat 31 Desember dan 1 Januari", () => {
    const t = [tx({ id: "a", tanggal: "2026-12-31", jumlah: 10 }), tx({ id: "b", tanggal: "2027-01-01", jumlah: 20 }), tx({ id: "c", tanggal: "2027-01-04", jumlah: 40 })];
    const h = hitungArusKas(buatKonteksHitung(dataHitungUji({ transaksi: t }), opsiUji({ hariIni: "2027-01-05" })));
    expect(h.minggu).toEqual([
      { minggu: "2026-12-28", keluar: 30, masuk: 0, kumulatif: 30 },
      { minggu: "2027-01-04", keluar: 40, masuk: 0, kumulatif: 70 },
    ]);
  });

  it("tanpa transaksi: tidak ada minggu", () => {
    const h = hitungArusKas(buatKonteksHitung(dataHitungUji(), opsiUji()));
    expect(h.minggu).toEqual([]);
  });
});

describe("AK-3 riwayat harga jual per musim", () => {
  const siklus = [musim("p", 0, "persiapan"), musim("s1", 1), musim("s2", 2), musim("s3", 3), musim("s4", 4)];
  const penjualan = [
    jual({ id: "p1", tanggal: "2027-02-10", siklus_id: "s1", berat_kg: 100, harga_per_kg: 4000, potongan_per_kg: 100 }),
    jual({ id: "p2", tanggal: "2027-02-12", siklus_id: "s1", berat_kg: 300, harga_per_kg: 5000, potongan_per_kg: 0 }),
    jual({ id: "p3", tanggal: "2027-02-13", siklus_id: "s1", berat_kg: null, harga_per_kg: 6000 }), // harga tanpa berat
    jual({ id: "p4", tanggal: "2027-06-01", siklus_id: "s2", berat_kg: 50, harga_per_kg: null }), // berat tanpa harga
    jual({ id: "p5", tanggal: "2027-10-01", siklus_id: "s4", berat_kg: 10, harga_per_kg: 3000 }),
  ];
  const hitung = (setia: boolean) => hitungArusKas(buatKonteksHitung(dataHitungUji({ siklus, penjualan }), opsiUji({ setia })));

  it("Sawala: semua musim produksi; berat, rata-rata kotor, tertinggi, terendah, bersih per kg", () => {
    const h = hitung(false);
    expect(h.harga_jual).toEqual([
      // kotor 400.000 + 1.500.000 = 1.900.000; bersih 1.900.000 − 10.000; berat 400
      { siklus_id: "s1", berat_kg: 400, rata_rata: 4750, tertinggi: 6000, terendah: 4000, bersih_per_kg: 4725 },
      // berat tanpa harga: penerimaan 0, tertinggi/terendah tidak diketahui
      { siklus_id: "s2", berat_kg: 50, rata_rata: 0, tertinggi: null, terendah: null, bersih_per_kg: 0 },
      // belum ada penjualan: Excel "-"
      { siklus_id: "s3", berat_kg: 0, rata_rata: null, tertinggi: null, terendah: null, bersih_per_kg: null },
      { siklus_id: "s4", berat_kg: 10, rata_rata: 3000, tertinggi: 3000, terendah: 3000, bersih_per_kg: 3000 },
    ]);
  });

  it("mode setia: 3 musim produksi pertama; berat tanpa harga memberi 0 seperti MAXIFS/MINIFS", () => {
    const h = hitung(true);
    expect(h.harga_jual.map((x) => x.siklus_id)).toEqual(["s1", "s2", "s3"]);
    expect(h.harga_jual[1]).toMatchObject({ tertinggi: 0, terendah: 0 });
  });
});

// Dipindah dari uji/tinjau/kode.test.ts (cacat 7) sesudah baris dikelompokkan per minggu sekali (bantu.kelompokMinggu).
describe("AK-1/AK-2, DO-10, AG-11 kinerja minggu", () => {
  it("satu transaksi salah ketik bertanggal 2099 tidak membuat hitungan lambat; angka mingguan tetap benar", { timeout: 60_000 }, () => {
    const transaksi: TxTinjau[] = [];
    for (let i = 0; i < 2000; i++) {
      const tanggal = new Date(Date.UTC(2026, 0, 1) + (i % 330) * 86_400_000).toISOString().slice(0, 10);
      transaksi.push(txTinjau({ id: "t" + i, tanggal, sumber_dana: i % 2 ? "dana_operasional" : "kas_pemodal" }));
    }
    transaksi.push(txTinjau({ id: "t-salah-ketik", tanggal: "2099-01-01" }));
    const data = dataHitungUji({ ...REFERENSI_TINJAU, transaksi });
    const t0 = performance.now();
    const h = hitungInti(data, opsiUji());
    const ms = performance.now() - t0;
    // ~3.800 minggu; sebelum perbaikan setiap minggu menyaring ulang 2.000 baris (± 20 detik).
    expect(ms).toBeLessThan(3000);
    expect(h.arus_kas.minggu.length).toBeGreaterThan(3800);
    const terakhir = h.arus_kas.minggu[h.arus_kas.minggu.length - 1];
    expect(terakhir).toMatchObject({ minggu: "2098-12-29", keluar: 1000, kumulatif: 2001 * 1000 });
    expect(h.anggaran.kumulatif_mingguan[h.anggaran.kumulatif_mingguan.length - 1].kumulatif).toBe(2001 * 1000);
    expect(h.dana.per_minggu.reduce((a, m) => a + m.kebun + m.pribadi, 0)).toBe(1000 * 1000);
  });
});
