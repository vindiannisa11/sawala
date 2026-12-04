/**
 * Uji keluarga DN (kebutuhan dana, ATURAN §12) dengan data buatan kecil, lewat keluarga HT, AG, dan DO yang asli.
 * Kode: DN-1, DN-2, DN-3, DN-4, DN-5, DN-6.
 * Kasus tepi: hutang lewat jatuh tempo, tepat hariIni + 30, sesudahnya, tanpa jatuh tempo, lunas, lebih bayar
 * (Sawala hanya sisa positif, setia bertanda: keputusan #25, ATURAN 19 no. 26);
 * sub kategori yang realisasinya melebihi rencana (maks per sub kategori), pos rencana belum diketahui, kategori
 * dikenali lewat peran (nama diganti); talangan (DN-5 = 0, bukan +talangan); belum ada kiriman; DN-6 tidak negatif;
 * tanpa lebih bayar, mode setia sama dengan Sawala.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungAnggaran,
  hitungDana,
  hitungHutang,
  hitungKebutuhanDana,
  type AnggaranPosHitung,
  type DataHitung,
  type HasilKebutuhanDana,
  type HutangHitung,
  type KategoriHitung,
  type SubKategoriHitung,
  type TransaksiHitung,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";

// ---------------------------------------------------------------------------
// Pembangun data (nama kategori sengaja bukan isi awal: aturan memakai peran)
// ---------------------------------------------------------------------------

const KATEGORI: KategoriHitung[] = [
  { id: "kTk", nama: "K-A", peran: "tenaga_kerja", urutan: 1, aktif: true },
  { id: "kSap", nama: "K-B", peran: "saprodi", urutan: 2, aktif: true },
  { id: "kAlat", nama: "K-C", peran: "alat", urutan: 3, aktif: true },
  { id: "kLain", nama: "K-D", peran: null, urutan: 4, aktif: true },
];

const SUB: SubKategoriHitung[] = [
  { id: "sTk1", kategori_id: "kTk", nama: "S1", jenis: "biaya_usahatani", urutan: 1, aktif: true },
  { id: "sTk2", kategori_id: "kTk", nama: "S2", jenis: "biaya_usahatani", urutan: 2, aktif: true },
  { id: "sSap1", kategori_id: "kSap", nama: "S3", jenis: "biaya_usahatani", urutan: 3, aktif: true },
  { id: "sSap2", kategori_id: "kSap", nama: "S4", jenis: "biaya_usahatani", urutan: 4, aktif: true },
  { id: "sAlat", kategori_id: "kAlat", nama: "S5", jenis: "investasi", urutan: 5, aktif: true },
  { id: "sLain", kategori_id: "kLain", nama: "S6", jenis: "biaya_umum", urutan: 6, aktif: true },
];

let nPos = 0;
function pos(sub_kategori_id: string, jumlah: number | null): AnggaranPosHitung {
  nPos++;
  return {
    id: `p${nPos}`,
    kelompok: null,
    uraian: `pos ${nPos}`,
    satuan_id: null,
    harga_satuan: jumlah,
    cara_kuantitas: "total",
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: 1,
    jumlah: null,
    sub_kategori_id,
    siklus_id: null,
    urutan: nPos,
  };
}

let nTr = 0;
function tr(o: Partial<TransaksiHitung>): TransaksiHitung {
  nTr++;
  return {
    id: `t${nTr}`,
    tanggal: "2026-11-20",
    no_bukti: `TR-${nTr}`,
    sub_kategori_id: "sLain",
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

function hutang(o: Partial<HutangHitung> & { id: string }): HutangHitung {
  return {
    tanggal: "2026-11-01",
    pihak: `Pihak ${o.id}`,
    uraian: null,
    jumlah_awal: 1_000_000,
    jatuh_tempo: null,
    terkait: "lainnya",
    tahun_usaha_id: null,
    unit_id: null,
    transaksi_asal_id: null,
    ...o,
  };
}

/** Menjalankan HT, AG, DO, lalu DN atas data yang sama (urutan tingkat seperti mesin.ts). */
function hitung(o: Partial<DataHitung>, setia = false): HasilKebutuhanDana {
  const k = buatKonteksHitung(dataHitungUji({ kategori: KATEGORI, sub_kategori: SUB, ...o }), opsiUji({ setia }));
  return hitungKebutuhanDana(k, { hutang: hitungHutang(k), anggaran: hitungAnggaran(k), dana: hitungDana(k) });
}

// hariIni uji = 2026-12-02, sehingga batas DN-1 = 2027-01-01.

describe("DN-1 hutang jatuh tempo 30 hari", () => {
  it("menjumlah sisa hutang dengan jatuh tempo ≤ hariIni + 30, termasuk yang sudah lewat", () => {
    const h = hitung({
      hutang: [
        hutang({ id: "lewat", jumlah_awal: 100_000, jatuh_tempo: "2026-11-15" }),
        hutang({ id: "hariIni", jumlah_awal: 20_000, jatuh_tempo: "2026-12-02" }),
        hutang({ id: "batas", jumlah_awal: 3_000, jatuh_tempo: "2027-01-01" }),
        hutang({ id: "lewatBatas", jumlah_awal: 400_000, jatuh_tempo: "2027-01-02" }),
        hutang({ id: "tanpaTempo", jumlah_awal: 5_000_000, jatuh_tempo: null }),
      ],
    });
    expect(h.hutang_30_hari).toBe(123_000);
  });

  it("memakai sisa HT-2: cicilan mengurangi, hutang lunas tidak menambah", () => {
    const h = hitung({
      hutang: [hutang({ id: "h1", jumlah_awal: 500_000, jatuh_tempo: "2026-12-10" }), hutang({ id: "h2", jumlah_awal: 200_000, jatuh_tempo: "2026-12-20" })],
      transaksi: [
        tr({ status: "cicilan_hutang", hutang_id: "h1", jumlah: 150_000 }),
        tr({ status: "cicilan_hutang", hutang_id: "h2", jumlah: 200_000 }),
        // Nilai cicilan dari kuantitas × harga (TX-1).
        tr({ status: "cicilan_hutang", hutang_id: "h1", jumlah: null, kuantitas: 2, harga_satuan: 25_000 }),
      ],
    });
    expect(h.hutang_30_hari).toBe(300_000);
  });

  it("lebih bayar: Sawala hanya menjumlah sisa positif seperti HT-4 (19 no. 26); setia ikut sisa negatif seperti Excel", () => {
    const data: Partial<DataHitung> = {
      hutang: [hutang({ id: "h1", jumlah_awal: 100_000, jatuh_tempo: "2026-12-10" }), hutang({ id: "h2", jumlah_awal: 300_000, jatuh_tempo: "2026-12-10" })],
      // dibayar_ke = pihak h1 dan tanggal ≥ tanggal hutang, sehingga mode setia juga mencocokkan cicilan hanya ke h1.
      transaksi: [tr({ status: "cicilan_hutang", hutang_id: "h1", dibayar_ke: "Pihak h1", jumlah: 150_000 })],
    };
    expect(hitung(data).hutang_30_hari).toBe(300_000);
    expect(hitung(data, true).hutang_30_hari).toBe(250_000);
  });

  it("lebih bayar tidak menurunkan DN-6 di mode Sawala", () => {
    const data: Partial<DataHitung> = {
      hutang: [hutang({ id: "h1", jumlah_awal: 100_000, jatuh_tempo: "2026-12-10" }), hutang({ id: "h2", jumlah_awal: 300_000, jatuh_tempo: "2026-12-10" })],
      transaksi: [tr({ status: "cicilan_hutang", hutang_id: "h1", dibayar_ke: "Pihak h1", jumlah: 150_000 })],
    };
    expect(hitung(data).perlu_disiapkan).toBe(300_000);
    expect(hitung(data, true).perlu_disiapkan).toBe(250_000);
  });

  it("mode setia: cicilan dicocokkan lewat pihak (HT-1 setia), DN-1 tetap Σ sisa ≤ hariIni + 30", () => {
    const h = hitung(
      {
        hutang: [hutang({ id: "h1", pihak: "Pak A", jumlah_awal: 500_000, jatuh_tempo: "2026-12-10" })],
        transaksi: [tr({ status: "cicilan_hutang", dibayar_ke: "pak a", jumlah: 100_000, tanggal: "2026-11-05" })],
      },
      true,
    );
    expect(h.hutang_30_hari).toBe(400_000);
  });
});

describe("DN-2 sisa rencana Tenaga Kerja dan DN-3 sisa rencana Saprodi", () => {
  const data: Partial<DataHitung> = {
    anggaran_pos: [
      pos("sTk1", 1_000_000),
      pos("sTk2", 200_000),
      pos("sSap1", 300_000),
      pos("sSap2", 50_000),
      // Pos belum diketahui: rencana sub kategori hanya dari pos yang diketahui.
      pos("sSap2", null),
      pos("sAlat", 900_000),
      pos("sLain", 700_000),
    ],
    transaksi: [
      tr({ sub_kategori_id: "sTk1", jumlah: 400_000 }),
      // Melebihi rencana: maks(0, ·) per sub kategori, tidak mengurangi sisa sub kategori lain.
      tr({ sub_kategori_id: "sTk2", jumlah: 500_000 }),
      tr({ sub_kategori_id: "sSap2", jumlah: 20_000 }),
      // Nilai belum diketahui: dihitung 0.
      tr({ sub_kategori_id: "sSap1", jumlah: null }),
    ],
  };

  it("Σ maks(0, rencana − realisasi) tiap sub kategori menurut peran kategori", () => {
    const h = hitung(data);
    expect(h.sisa_rencana_tenaga_kerja).toBe(600_000);
    expect(h.sisa_rencana_saprodi).toBe(330_000);
  });

  it("kategori dikenali lewat peran, bukan nama: mengganti nama dan urutan kategori tidak mengubah hasil", () => {
    const lain = hitung({
      ...data,
      kategori: [
        { id: "kSap", nama: "Tenaga Kerja", peran: "saprodi", urutan: 1, aktif: true },
        { id: "kTk", nama: "Saprodi", peran: "tenaga_kerja", urutan: 2, aktif: true },
        { id: "kAlat", nama: "X", peran: "alat", urutan: 3, aktif: true },
        { id: "kLain", nama: "Y", peran: null, urutan: 4, aktif: true },
      ],
    });
    expect(lain.sisa_rencana_tenaga_kerja).toBe(600_000);
    expect(lain.sisa_rencana_saprodi).toBe(330_000);
  });

  it("tanpa rencana: 0", () => {
    const h = hitung({ transaksi: [tr({ sub_kategori_id: "sTk1", jumlah: 400_000 })] });
    expect(h.sisa_rencana_tenaga_kerja).toBe(0);
    expect(h.sisa_rencana_saprodi).toBe(0);
  });
});

describe("DN-4 operasional 30 hari dan DN-5 dikurangi sisa dana operasional", () => {
  it("DN-4 = DO-7 × 30; DN-5 = −Σ sisa tiap kiriman", () => {
    const h = hitung({
      dana_operasional: [{ id: "d1", tanggal: "2026-11-15", jumlah: 1_000_000, uraian: null }],
      transaksi: [tr({ sumber_dana: "dana_operasional", jumlah: 180_000 })],
    });
    // DO-7 = 180.000 ÷ (2 Des − 15 Nov + 1 = 18 hari) = 10.000 per hari.
    expect(h.operasional_30_hari).toBeCloseTo(300_000, 6);
    expect(h.dikurangi_sisa_dana).toBe(-820_000);
  });

  it("talangan: sisa kiriman 0 sehingga DN-5 = 0 (bukan +talangan, tanpa −0)", () => {
    const h = hitung({
      dana_operasional: [{ id: "d1", tanggal: "2026-11-15", jumlah: 100_000, uraian: null }],
      transaksi: [tr({ sumber_dana: "dana_operasional", jumlah: 280_000 })],
    });
    expect(Object.is(h.dikurangi_sisa_dana, 0)).toBe(true);
    expect(h.operasional_30_hari).toBeCloseTo((100_000 / 18) * 30, 6);
  });

  it("belum ada kiriman: DN-4 dan DN-5 = 0", () => {
    const h = hitung({ transaksi: [tr({ sumber_dana: "dana_operasional", jumlah: 50_000 })] });
    expect(h.operasional_30_hari).toBe(0);
    expect(Object.is(h.dikurangi_sisa_dana, 0)).toBe(true);
  });
});

describe("DN-6 perlu disiapkan Pemodal", () => {
  it("maks(0, DN-1 + DN-2 + DN-3 + DN-4 + DN-5)", () => {
    const h = hitung({
      hutang: [hutang({ id: "h1", jumlah_awal: 100_000, jatuh_tempo: "2026-11-30" })],
      anggaran_pos: [pos("sTk1", 200_000), pos("sSap1", 300_000)],
      dana_operasional: [{ id: "d1", tanggal: "2026-11-15", jumlah: 1_000_000, uraian: null }],
      transaksi: [tr({ sumber_dana: "dana_operasional", jumlah: 180_000 })],
    });
    const jumlah = h.hutang_30_hari + h.sisa_rencana_tenaga_kerja + h.sisa_rencana_saprodi + h.operasional_30_hari + h.dikurangi_sisa_dana;
    expect(jumlah).toBeCloseTo(100_000 + 200_000 + 300_000 + 300_000 - 820_000, 6);
    expect(h.perlu_disiapkan).toBeCloseTo(80_000, 6);
  });

  it("tidak negatif bila sisa dana operasional lebih besar dari kebutuhan", () => {
    const h = hitung({ dana_operasional: [{ id: "d1", tanggal: "2026-12-02", jumlah: 5_000_000, uraian: null }] });
    expect(h.dikurangi_sisa_dana).toBe(-5_000_000);
    expect(h.perlu_disiapkan).toBe(0);
  });

  it("tanpa hutang lebih bayar, mode setia memberi hasil yang sama dengan Sawala (satu-satunya beda aturan DN ada di DN-1)", () => {
    const o: Partial<DataHitung> = {
      hutang: [hutang({ id: "h1", jumlah_awal: 100_000, jatuh_tempo: "2026-11-30" })],
      anggaran_pos: [pos("sTk1", 200_000), pos("sSap1", 300_000)],
      dana_operasional: [{ id: "d1", tanggal: "2026-11-15", jumlah: 1_000_000, uraian: null }],
      transaksi: [tr({ sumber_dana: "dana_operasional", jumlah: 180_000 })],
    };
    expect(hitung(o, true)).toEqual(hitung(o, false));
  });
});
