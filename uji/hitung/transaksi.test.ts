/**
 * Uji sintetis TX (ATURAN §1) dan AG-9 (ATURAN §10.2, belum diklasifikasi). Data kecil dibangun tangan.
 * Kode: TX-1, TX-2 (aturan per baris di indeks.ts), TX-3, TX-4, TX-5, TX-6, AG-9.
 */
import { describe, it, expect } from "vitest";
import {
  buatIndeks,
  buatKonteksHitung,
  hitungDana,
  hitungTransaksi,
  hitungAnggaran,
  klasifikasiTransaksi,
  nilaiTransaksi,
  label,
  type DataHitung,
  type DanaOperasionalHitung,
  type TransaksiHitung,
  type AnggaranPosHitung,
  type OpsiHitung,
} from "@/inti/hitung";
import { alasanBelumLengkap } from "@/inti/hitung/transaksi";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";

const KATEGORI = [
  { id: "k-alat", nama: "Alat", peran: "alat" as const, urutan: 1, aktif: true },
  { id: "k-ops", nama: "Operasional", peran: null, urutan: 2, aktif: true },
  { id: "k-kas", nama: "Kasbon", peran: "kasbon_pengelola" as const, urutan: 3, aktif: true },
  { id: "k-tk", nama: "Tenaga Kerja", peran: "tenaga_kerja" as const, urutan: 4, aktif: true },
];
const SUB = [
  { id: "s-inv", kategori_id: "k-alat", nama: "Pompa", jenis: "investasi" as const, urutan: 1, aktif: true },
  { id: "s-bu", kategori_id: "k-tk", nama: "Upah", jenis: "biaya_usahatani" as const, urutan: 2, aktif: true },
  { id: "s-um", kategori_id: "k-ops", nama: "Konsumsi", jenis: "biaya_umum" as const, urutan: 3, aktif: true },
  { id: "s-pp", kategori_id: "k-kas", nama: "Pribadi", jenis: "piutang_pengelola" as const, urutan: 4, aktif: true },
  // sub kategori yang kategorinya tidak ada di daftar
  { id: "s-yatim", kategori_id: "k-hilang", nama: "Lain", jenis: "biaya_umum" as const, urutan: 5, aktif: true },
];

let nomor = 0;
function tx(o: Partial<TransaksiHitung>): TransaksiHitung {
  nomor += 1;
  return {
    id: `t${nomor}`,
    tanggal: "2026-11-10",
    no_bukti: `TR-${nomor}`,
    sub_kategori_id: "s-um",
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

const kiriman = (id: string, jumlah: number): DanaOperasionalHitung => ({ id, tanggal: "2026-11-01", jumlah, uraian: null });

function konteks(o: Partial<DataHitung>, opsi: Partial<OpsiHitung> = {}) {
  return buatKonteksHitung(dataHitungUji({ kategori: KATEGORI, sub_kategori: SUB, ...o }), opsiUji(opsi));
}

function hitung(o: Partial<DataHitung>, opsi: Partial<OpsiHitung> = {}) {
  const k = konteks(o, opsi);
  return hitungTransaksi(k, { dana: hitungDana(k) });
}

describe("TX-1: jumlah transaksi (indeks.ts)", () => {
  it("jumlah diisi menang; bila kosong, kuantitas × harga satuan; bila salah satunya kosong, belum diketahui", () => {
    expect(nilaiTransaksi({ jumlah: 5_000, kuantitas: 2, harga_satuan: 10_000 })).toBe(5_000);
    expect(nilaiTransaksi({ jumlah: null, kuantitas: 2, harga_satuan: 19_999.5 })).toBe(39_999);
    expect(nilaiTransaksi({ jumlah: null, kuantitas: 2, harga_satuan: null })).toBeNull();
    expect(nilaiTransaksi({ jumlah: null, kuantitas: null, harga_satuan: null })).toBeNull();
    expect(nilaiTransaksi({ jumlah: 0, kuantitas: 3, harga_satuan: 1 })).toBe(0);
  });

  it("indeks: nilai belum diketahui dihitung 0 dan ditandai", () => {
    const ix = buatIndeks(dataHitungUji({ kategori: KATEGORI, sub_kategori: SUB, transaksi: [tx({ jumlah: null })] }));
    expect(ix.transaksi[0]).toMatchObject({ nilai: 0, nilai_diketahui: false });
  });
});

describe("TX-2: kategori dan jenis dari sub kategori (indeks.ts)", () => {
  const sub = new Map(SUB.map((s) => [s.id, s]));
  const kat = new Map(KATEGORI.map((k) => [k.id, k]));

  it("kategori, jenis, dan peran diturunkan dari sub kategori", () => {
    expect(klasifikasiTransaksi(tx({ sub_kategori_id: "s-pp" }), sub, kat)).toMatchObject({
      kategori_id: "k-kas",
      jenis: "piutang_pengelola",
      peran: "kasbon_pengelola",
    });
  });

  it("sub kategori kosong atau tidak dikenal: kategori, jenis, dan peran kosong", () => {
    for (const id of [null, "s-tidak-ada"]) {
      expect(klasifikasiTransaksi(tx({ sub_kategori_id: id }), sub, kat)).toMatchObject({ kategori_id: null, jenis: null, peran: null });
    }
  });

  it("sub kategori yang kategorinya tidak ada: jenis tetap dari sub, peran kosong", () => {
    expect(klasifikasiTransaksi(tx({ sub_kategori_id: "s-yatim" }), sub, kat)).toMatchObject({
      kategori_id: "k-hilang",
      jenis: "biaya_umum",
      peran: null,
    });
  });
});

describe("TX-3..TX-6: ringkasan per jenis, total, dana tertanam, porsi", () => {
  const data: Partial<DataHitung> = {
    dana_operasional: [kiriman("d1", 1_000_000)],
    transaksi: [
      tx({ sub_kategori_id: "s-inv", jumlah: 4_000_000 }),
      tx({ sub_kategori_id: "s-bu", jumlah: null, kuantitas: 2, harga_satuan: 750_000 }),
      tx({ sub_kategori_id: "s-um", jumlah: 199_999.5, sumber_dana: "dana_operasional" }),
      tx({ sub_kategori_id: "s-pp", jumlah: 300_000.5, sumber_dana: "dana_operasional" }),
      tx({ sub_kategori_id: null, jumlah: 1_000_000 }),
      tx({ sub_kategori_id: "s-um", jumlah: null }),
    ],
  };

  it("TX-3 per jenis dan TX-4 total, termasuk transaksi tanpa jenis; pecahan rupiah dipertahankan", () => {
    const h = hitung(data);
    expect(h.per_jenis).toEqual({
      investasi: 4_000_000,
      biaya_usahatani: 1_500_000,
      biaya_umum: 199_999.5,
      piutang_pengelola: 300_000.5,
    });
    expect(h.tanpa_jenis).toBe(1_000_000);
    expect(h.total).toBe(7_000_000);
    // hanya transaksi yang tetap tanpa nilai sesudah TX-1 (bukan yang diisi kuantitas × harga)
    expect(h.belum_diketahui).toEqual([data.transaksi![5].id]);
  });

  it("TX-5 Sawala = TX-4 + Σ sisa kiriman (DO-4); TX-6 porsi terhadap TX-5", () => {
    const h = hitung(data);
    // sisa kiriman = 1.000.000 − 500.000 belanja dana operasional
    expect(h.dana_tertanam).toBe(7_500_000);
    expect(h.porsi_per_jenis.investasi).toBeCloseTo(4_000_000 / 7_500_000, 12);
    expect(h.porsi_per_jenis.piutang_pengelola).toBeCloseTo(300_000.5 / 7_500_000, 12);
    expect(h.porsi_sisa_dana_operasional).toBeCloseTo(500_000 / 7_500_000, 12);
  });

  it("TX-5 setia = Σ empat jenis + Σ sisa kiriman (Dashboard E47): transaksi tanpa jenis tidak ikut", () => {
    const h = hitung(data, { setia: true });
    expect(h.total).toBe(7_000_000);
    expect(h.dana_tertanam).toBe(6_500_000);
    const porsi = Object.values(h.porsi_per_jenis).reduce<number>((s, x) => s + (x ?? 0), 0) + (h.porsi_sisa_dana_operasional ?? 0);
    expect(porsi).toBeCloseTo(1, 12);
  });

  it("TX-6 kosong bila TX-5 = 0", () => {
    const h = hitung({});
    expect(h.total).toBe(0);
    expect(h.dana_tertanam).toBe(0);
    expect(h.porsi_per_jenis).toEqual({ investasi: null, biaya_usahatani: null, biaya_umum: null, piutang_pengelola: null });
    expect(h.porsi_sisa_dana_operasional).toBeNull();
    // setia: Excel IFERROR(...;0) di Dashboard F42:F46
    const setia = hitung({}, { setia: true });
    expect(setia.porsi_per_jenis).toEqual({ investasi: 0, biaya_usahatani: 0, biaya_umum: 0, piutang_pengelola: 0 });
    expect(setia.porsi_sisa_dana_operasional).toBe(0);
  });

  it("talangan: sisa kiriman 0, dana tertanam = TX-4", () => {
    const h = hitung({ dana_operasional: [kiriman("d1", 100)], transaksi: [tx({ jumlah: 500, sumber_dana: "dana_operasional" })] });
    expect(h.dana_tertanam).toBe(500);
    expect(h.porsi_sisa_dana_operasional).toBe(0);
  });
});

describe("AG-9: belum diklasifikasi (diterapkan di anggaran.ts, ruas HasilAnggaran.belum_diklasifikasi)", () => {
  const posTanpaKategori = (jumlah: number): AnggaranPosHitung => ({
    id: `pos-${jumlah}`,
    kelompok: null,
    uraian: "Pos tanpa sub kategori",
    satuan_id: null,
    harga_satuan: null,
    cara_kuantitas: "lumpsum",
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: null,
    jumlah,
    sub_kategori_id: null,
    siklus_id: null,
    urutan: 1,
  });

  it("nihil: semua pos dan transaksi terklasifikasi", () => {
    const h = hitungAnggaran(konteks({ transaksi: [tx({ jumlah: 10_000 })] })).belum_diklasifikasi;
    expect(h).toEqual({ rencana: 0, realisasi: 0, selisih: 0, persen: null, status: "nihil" });
    expect(label("status_belum_diklasifikasi", h.status, "excel")).toBe("-");
  });

  it("belum dirinci: rencana pos tanpa kategori, tanpa realisasi", () => {
    const h = hitungAnggaran(konteks({ anggaran_pos: [posTanpaKategori(250_000)] })).belum_diklasifikasi;
    expect(h).toEqual({ rencana: 250_000, realisasi: 0, selisih: 250_000, persen: 0, status: "belum_dirinci" });
    expect(label("status_belum_diklasifikasi", h.status, "excel")).toBe("Belum dirinci");
  });

  it("perlu diklasifikasi: transaksi tanpa sub kategori atau dengan sub kategori tak dikenal; sama dengan TX tanpa_jenis", () => {
    const data: Partial<DataHitung> = {
      anggaran_pos: [posTanpaKategori(240)],
      transaksi: [tx({ sub_kategori_id: null, jumlah: 100 }), tx({ sub_kategori_id: "s-tidak-ada", jumlah: 20 }), tx({ sub_kategori_id: "s-um", jumlah: 9_999 })],
    };
    const h = hitungAnggaran(konteks(data)).belum_diklasifikasi;
    expect(h).toEqual({ rencana: 240, realisasi: 120, selisih: 120, persen: 0.5, status: "perlu_diklasifikasi" });
    expect(label("status_belum_diklasifikasi", h.status, "sawala")).toBe("Perlu diklasifikasi");
    expect(hitung(data).tanpa_jenis).toBe(h.realisasi);
  });
});

describe("alasanBelumLengkap (rancangan Tahap 3 D-17; ATURAN §16.2 SR-10, keputusan C1)", () => {
  const indeks = (t: Partial<TransaksiHitung>) =>
    buatIndeks(dataHitungUji({ kategori: KATEGORI, sub_kategori: SUB, transaksi: [tx(t)] })).transaksi[0];

  it.each([
    ["lengkap", { jumlah: 10_000 }, []],
    ["jumlah kosong, kuantitas × harga terisi (TX-1) dengan satuan: lengkap", { jumlah: null, kuantitas: 2, harga_satuan: 500, satuan_id: "sat" }, []],
    ["jumlah tetap belum diketahui", { jumlah: null, kuantitas: null, harga_satuan: null }, ["jumlah"]],
    ["harga kosong: jumlah belum diketahui dan kuantitas tanpa satuan", { jumlah: null, kuantitas: 2, harga_satuan: null }, ["jumlah", "satuan"]],
    ["tanpa sub kategori", { sub_kategori_id: null, jumlah: 1 }, ["sub_kategori"]],
    ["sub kategori tak dikenal tetap punya id: bukan 'tanpa sub kategori'", { sub_kategori_id: "s-tidak-ada", jumlah: 1 }, []],
    ["lahan belum ditentukan", { lingkup_unit: "belum", jumlah: 1 }, ["lahan"]],
    ["kuantitas tanpa satuan", { jumlah: 1, kuantitas: 3, satuan_id: null }, ["satuan"]],
    [
      "semua alasan, urutan tetap",
      { jumlah: null, kuantitas: 1, harga_satuan: null, satuan_id: null, sub_kategori_id: null, lingkup_unit: "belum" },
      ["jumlah", "sub_kategori", "lahan", "satuan"],
    ],
  ] as [string, Partial<TransaksiHitung>, string[]][])("%s", (_n, t, harap) => {
    expect(alasanBelumLengkap(indeks(t))).toEqual(harap);
  });
});
