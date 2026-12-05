/**
 * Uji keluarga AG (anggaran, ATURAN §10) dengan data buatan kecil.
 * Kode: AG-1, AG-2, AG-3, AG-4, AG-5, AG-6, AG-7, AG-8, AG-9 (baris Belum diklasifikasi), AG-10, AG-11, AG-12.
 * Kasus tepi: nilai kosong (kebutuhan, luas, kuantitas, harga, lumpsum, jumlah transaksi), lahan tidak aktif,
 * cara_pembulatan atas_per_unit dan bulat_total, Kasbon Pengelola, seri AG-8, pergantian tahun (minggu AK-1),
 * serta mode setia dan Sawala pada AG-11.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungAnggaran,
  type AnggaranPosHitung,
  type DataHitung,
  type KategoriHitung,
  type OpsiHitung,
  type SubKategoriHitung,
  type TransaksiHitung,
  type UnitHitung,
} from "@/inti/hitung";
import { statusAnggaran } from "@/inti/hitung/anggaran";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { hitungInti } from "@/inti/hitung";
import { REFERENSI_TINJAU, txTinjau } from "../bantu/data-tinjau";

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

/** Nama kategori sengaja bukan nama isi awal: aturan memakai peran. */
const KATEGORI: KategoriHitung[] = [
  { id: "kTanah", nama: "K-A", peran: "tanah", urutan: 1, aktif: true },
  { id: "kTk", nama: "K-B", peran: "tenaga_kerja", urutan: 2, aktif: true },
  { id: "kSap", nama: "K-C", peran: "saprodi", urutan: 3, aktif: true },
  { id: "kSewa", nama: "K-D", peran: "sewa", urutan: 4, aktif: true },
  { id: "kOps", nama: "K-E", peran: null, urutan: 5, aktif: true },
  { id: "kKas", nama: "K-F", peran: "kasbon_pengelola", urutan: 6, aktif: true },
];

const SUB: SubKategoriHitung[] = [
  { id: "sTanah", kategori_id: "kTanah", nama: "S1", jenis: "investasi", urutan: 1, aktif: true },
  { id: "sTk1", kategori_id: "kTk", nama: "S2", jenis: "biaya_usahatani", urutan: 2, aktif: true },
  { id: "sTk2", kategori_id: "kTk", nama: "S3", jenis: "biaya_usahatani", urutan: 3, aktif: true },
  { id: "sSap", kategori_id: "kSap", nama: "S4", jenis: "biaya_usahatani", urutan: 4, aktif: true },
  { id: "sSewa", kategori_id: "kSewa", nama: "S5", jenis: "biaya_usahatani", urutan: 5, aktif: true },
  { id: "sOps", kategori_id: "kOps", nama: "S6", jenis: "biaya_umum", urutan: 6, aktif: true },
  { id: "sKas", kategori_id: "kKas", nama: "S7", jenis: "piutang_pengelola", urutan: 7, aktif: true },
  // Sub kategori Tanah kedua di urutan akhir: memeriksa pengelompokan per kategori.
  { id: "sTanah2", kategori_id: "kTanah", nama: "S8", jenis: "investasi", urutan: 8, aktif: true },
];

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

function data(o: Partial<DataHitung> = {}): DataHitung {
  return dataHitungUji({
    unit: [unit("L1", 1000, 1), unit("L2", 1500, 2), unit("L3", 2000, 3, false)],
    kategori: KATEGORI,
    sub_kategori: SUB,
    ...o,
  });
}

const hitung = (d: DataHitung, o: Partial<OpsiHitung> = {}) => hitungAnggaran(buatKonteksHitung(d, opsiUji(o)));

// ---------------------------------------------------------------------------
// AG-1, AG-2, AG-3, AG-4
// ---------------------------------------------------------------------------

describe("AG-1, AG-2, AG-3: pos anggaran", () => {
  it("per ukuran, atas_per_unit: bulat-atas per lahan aktif; lahan tidak aktif kosong", () => {
    const p = pos({ cara_kuantitas: "per_ukuran", kebutuhan_per_1000: 2.5, kuantitas_total: null, harga_satuan: 100 });
    const h = hitung(data({ anggaran_pos: [p] }));
    // 2,5 × 1000 ÷ 1000 = 2,5 → 3; 2,5 × 1500 ÷ 1000 = 3,75 → 4; L3 tidak aktif: tidak ada kunci.
    expect(h.pos[0].kuantitas_per_unit).toEqual({ L1: 3, L2: 4 });
    expect(h.pos[0].kuantitas_total).toBe(7);
    expect(h.pos[0].jumlah).toBe(700);
  });

  it("per ukuran, bulat_total: tanpa pembulatan per lahan, total dibulatkan ke bilangan terdekat (Excel RA baris 32)", () => {
    const p = pos({ cara_kuantitas: "per_ukuran", kebutuhan_per_1000: 0.3, cara_pembulatan: "bulat_total", kuantitas_total: null, harga_satuan: 200 });
    const h = hitung(data({ anggaran_pos: [p] }));
    expect(h.pos[0].kuantitas_per_unit.L1).toBeCloseTo(0.3, 12);
    expect(h.pos[0].kuantitas_per_unit.L2).toBeCloseTo(0.45, 12);
    // 0,75 → 1 (ROUND), bukan bulat-atas per lahan (1 + 1 = 2).
    expect(h.pos[0].kuantitas_total).toBe(1);
    expect(h.pos[0].jumlah).toBe(200);
    const kecil = hitung(data({ anggaran_pos: [{ ...p, kebutuhan_per_1000: 0.1 }] }));
    expect(kecil.pos[0].kuantitas_total).toBe(0); // 0,25 → 0
  });

  it("nilai kosong: kebutuhan kosong atau luas lahan aktif kosong membuat kuantitas dan jumlah belum diketahui", () => {
    const tanpaKebutuhan = pos({ cara_kuantitas: "per_ukuran", kebutuhan_per_1000: null, kuantitas_total: null });
    const h1 = hitung(data({ anggaran_pos: [tanpaKebutuhan] }));
    expect(h1.pos[0].kuantitas_per_unit).toEqual({ L1: null, L2: null });
    expect(h1.pos[0].kuantitas_total).toBeNull();
    expect(h1.pos[0].jumlah).toBeNull();

    const tanpaLuas = pos({ cara_kuantitas: "per_ukuran", kebutuhan_per_1000: 1, kuantitas_total: null });
    const h2 = hitung(data({ unit: [unit("L1", 1000, 1), unit("L2", null, 2)], anggaran_pos: [tanpaLuas] }));
    expect(h2.pos[0].kuantitas_per_unit).toEqual({ L1: 1, L2: null });
    expect(h2.pos[0].jumlah).toBeNull();
  });

  it("per unit: isian langsung; baris tidak ada = tidak berlaku; satu isian kosong membuat total belum diketahui", () => {
    const p = pos({ cara_kuantitas: "per_unit", kuantitas_total: null, harga_satuan: 50 });
    const h = hitung(
      data({
        anggaran_pos: [p],
        anggaran_pos_unit: [
          { id: "u1", pos_id: p.id, unit_id: "L1", kuantitas: 25 },
          { id: "u2", pos_id: p.id, unit_id: "L2", kuantitas: 5 },
        ],
      }),
    );
    expect(h.pos[0].kuantitas_per_unit).toEqual({ L1: 25, L2: 5 });
    expect(h.pos[0].kuantitas_total).toBe(30);
    expect(h.pos[0].jumlah).toBe(1500);

    const q = pos({ cara_kuantitas: "per_unit", kuantitas_total: null });
    const h2 = hitung(
      data({
        anggaran_pos: [q],
        anggaran_pos_unit: [
          { id: "u3", pos_id: q.id, unit_id: "L1", kuantitas: 25 },
          { id: "u4", pos_id: q.id, unit_id: "L2", kuantitas: null },
        ],
      }),
    );
    expect(h2.pos[0].kuantitas_per_unit).toEqual({ L1: 25, L2: null });
    expect(h2.pos[0].kuantitas_total).toBeNull();
    expect(h2.pos[0].jumlah).toBeNull();
  });

  it("total dan lumpsum: isian langsung; harga atau jumlah kosong = belum diketahui", () => {
    const h = hitung(
      data({
        anggaran_pos: [
          pos({ cara_kuantitas: "total", kuantitas_total: 3, harga_satuan: 1500 }),
          pos({ cara_kuantitas: "total", kuantitas_total: 3, harga_satuan: null }),
          pos({ cara_kuantitas: "total", kuantitas_total: null, harga_satuan: 1500 }),
          pos({ cara_kuantitas: "lumpsum", kuantitas_total: null, harga_satuan: null, jumlah: 12_500 }),
          pos({ cara_kuantitas: "lumpsum", kuantitas_total: null, harga_satuan: 99, jumlah: null }),
        ],
      }),
    );
    expect(h.pos.map((p) => p.jumlah)).toEqual([4500, null, null, 12_500, null]);
    expect(h.pos[0]).toMatchObject({ kategori_id: "kOps", jenis: "biaya_umum", peran: null, kuantitas_per_unit: {} });
  });

  it("AG-4: total rencana = Σ jumlah pos yang diketahui; pos belum diketahui dihitung terpisah", () => {
    const h = hitung(
      data({
        anggaran_pos: [pos({ kuantitas_total: 2 }), pos({ kuantitas_total: null }), pos({ cara_kuantitas: "lumpsum", jumlah: 500 })],
      }),
    );
    expect(h.total_rencana).toBe(2500);
    expect(h.pos_belum_diketahui).toBe(1);
    expect(h.total).toMatchObject({ rencana: 2500, pos_belum_diketahui: 1, status: "rencana_belum_lengkap" });
  });
});

// ---------------------------------------------------------------------------
// AG-7
// ---------------------------------------------------------------------------

describe("AG-7: status diperiksa berurutan", () => {
  const s = (rencana: number, realisasi: number, pos_belum_diketahui = 0, piutang = false) =>
    statusAnggaran({ rencana, realisasi, pos_belum_diketahui }, piutang);
  it("setiap butir", () => {
    expect(s(100, 500, 1, true)).toBe("piutang"); // (1) mendahului semuanya
    expect(s(100, 500, 1)).toBe("rencana_belum_lengkap"); // (2)
    expect(s(0, 10)).toBe("tidak_dianggarkan"); // (3)
    expect(s(100, 0)).toBe("belum_terealisasi"); // (4)
    expect(s(0, 0)).toBe("nihil"); // (4) "-"
    expect(s(100, 101)).toBe("melebihi"); // (5)
    expect(s(100, 100)).toBe("sesuai"); // (6)
    expect(s(100, 90)).toBe("hampir_habis"); // (7) tepat 90%
    expect(s(100, 89.99)).toBe("dalam_rencana"); // (8)
  });
});

// ---------------------------------------------------------------------------
// AG-5, AG-6, AG-9
// ---------------------------------------------------------------------------

describe("AG-5: per musim", () => {
  it("urutan siklus lalu Umum; rencana, realisasi semua jenis, banyak pos, status", () => {
    const d = data({
      siklus: [
        ...dataHitungUji().siklus,
        {
          id: "s0",
          nama: "Persiapan",
          komoditas: null,
          jenis: "persiapan",
          tahun_usaha_id: "th1",
          tanggung_biaya_bersama: false,
          status: "terbuka",
          tanggal_buka: "2026-08-01",
          tanggal_tutup: null,
          gagal_panen: false,
          urutan: 0,
        },
      ],
      anggaran_pos: [
        pos({ siklus_id: "s1", kuantitas_total: 10 }),
        pos({ siklus_id: "s1", kuantitas_total: null }),
        pos({ siklus_id: "s0", kuantitas_total: 5 }),
        pos({ siklus_id: null, kuantitas_total: 1 }),
      ],
      transaksi: [
        // TX-1: jumlah kosong diisi kuantitas × harga.
        tr({ siklus_id: "s1", jumlah: null, kuantitas: 2, harga_satuan: 1500 }),
        // Jumlah tak diketahui: dihitung 0.
        tr({ siklus_id: "s1", jumlah: null }),
        tr({ siklus_id: "s0", jumlah: 5000, sub_kategori_id: "sTanah" }),
        tr({ siklus_id: null, jumlah: 2000, sub_kategori_id: "sKas" }),
        // Rujukan siklus yang tidak dikenal dihitung Umum.
        tr({ siklus_id: "hilang", jumlah: 100 }),
      ],
    });
    const h = hitung(d);
    expect(h.per_musim.map((b) => b.siklus_id)).toEqual(["s0", "s1", null]);
    expect(h.per_musim[0]).toMatchObject({ banyak_pos: 1, rencana: 5000, realisasi: 5000, selisih: 0, persen: 1, status: "sesuai" });
    expect(h.per_musim[1]).toMatchObject({ banyak_pos: 2, rencana: 10_000, realisasi: 3000, pos_belum_diketahui: 1, status: "rencana_belum_lengkap" });
    // Baris musim tidak pernah "Piutang" walau realisasinya Kasbon Pengelola.
    expect(h.per_musim[2]).toMatchObject({ banyak_pos: 1, rencana: 1000, realisasi: 2100, selisih: -1100, status: "melebihi" });
    expect(h.per_musim[2].persen).toBeCloseTo(2.1, 12);
    expect(h.total).toMatchObject({ rencana: 16_000, realisasi: 10_100 });
  });

  it("musim tanpa pos: persen kosong, status nihil", () => {
    const h = hitung(data());
    expect(h.per_musim).toEqual([
      { siklus_id: "s1", banyak_pos: 0, rencana: 0, realisasi: 0, selisih: 0, persen: null, pos_belum_diketahui: 0, status: "nihil" },
      { siklus_id: null, banyak_pos: 0, rencana: 0, realisasi: 0, selisih: 0, persen: null, pos_belum_diketahui: 0, status: "nihil" },
    ]);
    expect(h.kumulatif_mingguan).toEqual([]);
    expect(h.persen_bu_dari_rencana).toBeNull();
    expect(h.paling_melebihi).toEqual([]);
  });
});

describe("AG-6: per kategori dan sub kategori", () => {
  const d = data({
    anggaran_pos: [
      pos({ sub_kategori_id: "sTanah", kuantitas_total: 10 }),
      pos({ sub_kategori_id: "sTanah2", kuantitas_total: 2 }),
      pos({ sub_kategori_id: "sTk1", kuantitas_total: null }),
      pos({ sub_kategori_id: "sTk2", kuantitas_total: 4 }),
      pos({ sub_kategori_id: "sKas", kuantitas_total: 1 }),
    ],
    transaksi: [
      tr({ sub_kategori_id: "sTanah", jumlah: 9500 }),
      tr({ sub_kategori_id: "sTanah2", jumlah: 2500 }),
      tr({ sub_kategori_id: "sTk2", jumlah: 4000 }),
      tr({ sub_kategori_id: "sKas", jumlah: 300 }),
      tr({ sub_kategori_id: "sOps", jumlah: 700 }),
    ],
  });
  const h = hitung(d);

  it("urutan kategori, lalu sub kategorinya menurut urutan daftar", () => {
    expect(h.per_kategori.map((b) => b.kategori_id)).toEqual(["kTanah", "kTk", "kSap", "kSewa", "kOps", "kKas"]);
    expect(h.per_sub_kategori.map((b) => b.sub_kategori_id)).toEqual(["sTanah", "sTanah2", "sTk1", "sTk2", "sSap", "sSewa", "sOps", "sKas"]);
  });

  it("rencana, realisasi, selisih, persen bila rencana > 0, dan status", () => {
    const kat = Object.fromEntries(h.per_kategori.map((b) => [b.kategori_id, b]));
    expect(kat.kTanah).toMatchObject({ rencana: 12_000, realisasi: 12_000, selisih: 0, persen: 1, status: "sesuai" });
    expect(kat.kTk).toMatchObject({ rencana: 4000, realisasi: 4000, pos_belum_diketahui: 1, status: "rencana_belum_lengkap" });
    expect(kat.kOps).toMatchObject({ rencana: 0, realisasi: 700, persen: null, status: "tidak_dianggarkan" });
    // Kasbon Pengelola dikenali dari peran: kategori dan sub kategorinya "Piutang".
    expect(kat.kKas.status).toBe("piutang");
    expect(h.per_sub_kategori.find((b) => b.sub_kategori_id === "sKas")!.status).toBe("piutang");
    const sub = Object.fromEntries(h.per_sub_kategori.map((b) => [b.sub_kategori_id, b]));
    expect(sub.sTanah).toMatchObject({ rencana: 10_000, realisasi: 9500, selisih: 500, persen: 0.95, status: "hampir_habis" });
    expect(sub.sTanah2).toMatchObject({ rencana: 2000, realisasi: 2500, status: "melebihi" });
    expect(sub.sTk1).toMatchObject({ rencana: 0, pos_belum_diketahui: 1, status: "rencana_belum_lengkap" });
    expect(sub.sSap).toMatchObject({ rencana: 0, realisasi: 0, status: "nihil" });
  });

  it("kategori dan sub kategori tidak aktif tanpa angka tidak ditampilkan; yang masih berangka tetap ada", () => {
    const d2 = data({
      kategori: [...KATEGORI, { id: "kMati", nama: "K-X", peran: null, urutan: 9, aktif: false }],
      sub_kategori: [
        ...SUB.map((s) => (s.id === "sSap" ? { ...s, aktif: false } : s)),
        { id: "sMati", kategori_id: "kMati", nama: "S9", jenis: "biaya_umum", urutan: 9, aktif: false },
        { id: "sMati2", kategori_id: "kOps", nama: "S10", jenis: "biaya_umum", urutan: 10, aktif: false },
      ],
      transaksi: [tr({ sub_kategori_id: "sMati2", jumlah: 10 })],
    });
    const h2 = hitung(d2);
    expect(h2.per_kategori.map((b) => b.kategori_id)).not.toContain("kMati");
    expect(h2.per_sub_kategori.map((b) => b.sub_kategori_id)).not.toContain("sSap");
    expect(h2.per_sub_kategori.map((b) => b.sub_kategori_id)).toContain("sMati2");
  });
});

describe("AG-9: baris Belum diklasifikasi", () => {
  it("nihil bila semua pos dan transaksi terklasifikasi", () => {
    const h = hitung(data({ anggaran_pos: [pos({})], transaksi: [tr({ jumlah: 5 })] }));
    expect(h.belum_diklasifikasi).toEqual({ rencana: 0, realisasi: 0, selisih: 0, persen: null, status: "nihil" });
  });

  it("pos tanpa sub kategori: rencana = total rencana − Σ rencana kategori; status belum_dirinci", () => {
    const h = hitung(data({ anggaran_pos: [pos({ kuantitas_total: 2 }), pos({ sub_kategori_id: null, kuantitas_total: 3 })] }));
    expect(h.total_rencana).toBe(5000);
    expect(h.belum_diklasifikasi).toMatchObject({ rencana: 3000, realisasi: 0, persen: 0, status: "belum_dirinci" });
  });

  it("transaksi tanpa sub kategori (atau sub kategori tak dikenal): realisasi; status perlu_diklasifikasi", () => {
    const h = hitung(
      data({
        anggaran_pos: [pos({ sub_kategori_id: null, kuantitas_total: 3 })],
        transaksi: [tr({ sub_kategori_id: null, jumlah: 400 }), tr({ sub_kategori_id: "tidak-ada", jumlah: 100 }), tr({ jumlah: 50 })],
      }),
    );
    expect(h.belum_diklasifikasi).toMatchObject({ rencana: 3000, realisasi: 500, selisih: 2500, status: "perlu_diklasifikasi" });
    expect(h.belum_diklasifikasi.persen).toBeCloseTo(500 / 3000, 12);
    // Σ kategori + Belum diklasifikasi = Total.
    const sumKat = h.per_kategori.reduce((s, b) => s + b.realisasi, 0);
    expect(sumKat + h.belum_diklasifikasi.realisasi).toBe(h.total.realisasi);
  });
});

// ---------------------------------------------------------------------------
// AG-8
// ---------------------------------------------------------------------------

describe("AG-8: lima sub kategori paling melebihi", () => {
  it("hanya yang melebihi, di luar Kasbon Pengelola dan tanpa pos belum diketahui; seri: letak lebih akhir dulu", () => {
    const d = data({
      anggaran_pos: [pos({ sub_kategori_id: "sTk1", kuantitas_total: null }), pos({ sub_kategori_id: "sSewa", kuantitas_total: 1 })],
      transaksi: [
        tr({ sub_kategori_id: "sTanah", jumlah: 300 }), // lebih 300, letak 0
        tr({ sub_kategori_id: "sTanah2", jumlah: 300 }), // lebih 300, letak 1 (didahulukan)
        tr({ sub_kategori_id: "sTk1", jumlah: 9000 }), // pos belum diketahui: tidak ikut
        tr({ sub_kategori_id: "sTk2", jumlah: 100 }),
        tr({ sub_kategori_id: "sSap", jumlah: 50 }),
        tr({ sub_kategori_id: "sSewa", jumlah: 1000 }), // sama dengan rencana: tidak ikut
        tr({ sub_kategori_id: "sOps", jumlah: 700 }),
        tr({ sub_kategori_id: "sKas", jumlah: 99_999 }), // Kasbon Pengelola: tidak ikut
      ],
    });
    const h = hitung(d);
    expect(h.paling_melebihi.map((x) => x.sub_kategori_id)).toEqual(["sOps", "sTanah2", "sTanah", "sTk2", "sSap"]);
    expect(h.paling_melebihi[0]).toEqual({ sub_kategori_id: "sOps", kategori_id: "kOps", rencana: 0, realisasi: 700, lebih: 700 });
  });

  it("paling banyak lima", () => {
    const subs = ["sTanah", "sTanah2", "sTk1", "sTk2", "sSap", "sSewa", "sOps"];
    const h = hitung(data({ transaksi: subs.map((s, i) => tr({ sub_kategori_id: s, jumlah: 100 + i })) }));
    expect(h.paling_melebihi).toHaveLength(5);
    expect(h.paling_melebihi.map((x) => x.lebih)).toEqual([106, 105, 104, 103, 102]);
  });
});

// ---------------------------------------------------------------------------
// AG-10
// ---------------------------------------------------------------------------

describe("AG-10: persen biaya usahatani dari rencana", () => {
  it("Σ BU ÷ rencana kategori berperan Tenaga Kerja, Saprodi, dan Sewa (bukan menurut nama)", () => {
    const d = data({
      anggaran_pos: [
        pos({ sub_kategori_id: "sTk2", kuantitas_total: 2 }),
        pos({ sub_kategori_id: "sSap", kuantitas_total: 1 }),
        pos({ sub_kategori_id: "sSewa", kuantitas_total: 1 }),
        pos({ sub_kategori_id: "sTanah", kuantitas_total: 50 }), // bukan penyebut
      ],
      transaksi: [tr({ sub_kategori_id: "sTk2", jumlah: 1500 }), tr({ sub_kategori_id: "sSap", jumlah: 1500 }), tr({ sub_kategori_id: "sOps", jumlah: 9999 })],
    });
    expect(hitung(d).persen_bu_dari_rencana).toBeCloseTo(3000 / 4000, 12);
    // Nama kategori diganti: hasil sama.
    const ganti = { ...d, kategori: d.kategori.map((k) => ({ ...k, nama: `${k.nama}-baru` })) };
    expect(hitung(ganti).persen_bu_dari_rencana).toBeCloseTo(0.75, 12);
  });

  it("kosong bila rencana penyebut 0", () => {
    const d = data({ anggaran_pos: [pos({ sub_kategori_id: "sTanah" })], transaksi: [tr({ sub_kategori_id: "sTk2", jumlah: 10 })] });
    expect(hitung(d).persen_bu_dari_rencana).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// AG-11
// ---------------------------------------------------------------------------

describe("AG-11: biaya kumulatif per minggu (AK-1)", () => {
  const d = data({
    anggaran_pos: [pos({ cara_kuantitas: "lumpsum", jumlah: 10_000 })],
    transaksi: [
      tr({ tanggal: "2026-12-30", jumlah: 1000 }), // Rabu; minggu 28 Des 2026 sampai 3 Jan 2027
      tr({ tanggal: "2027-01-03", jumlah: 500 }), // Minggu, masih minggu yang sama
      tr({ tanggal: "2027-01-04", jumlah: 2000 }), // Senin berikutnya
      tr({ tanggal: "2027-03-01", jumlah: 4000 }), // minggu ke-10, di luar 8 minggu Excel
    ],
  });

  it("Sawala: minggu sampai data terakhir atau hariIni; minggu melewati 31 Desember", () => {
    const h = hitung(d, { hariIni: "2027-01-06" });
    expect(h.kumulatif_mingguan).toHaveLength(10);
    expect(h.kumulatif_mingguan.slice(0, 2)).toEqual([
      { minggu: "2026-12-28", kumulatif: 1500, persen: 0.15 },
      { minggu: "2027-01-04", kumulatif: 3500, persen: 0.35 },
    ]);
    expect(h.kumulatif_mingguan[9]).toEqual({ minggu: "2027-03-01", kumulatif: 7500, persen: 0.75 });
  });

  it("setia: tepat 8 minggu; transaksi di luar minggu itu tidak terhitung", () => {
    const h = hitung(d, { hariIni: "2027-01-06", setia: true });
    expect(h.kumulatif_mingguan).toHaveLength(8);
    expect(h.kumulatif_mingguan[7]).toEqual({ minggu: "2027-02-15", kumulatif: 3500, persen: 0.35 });
  });

  it("total rencana 0: Sawala kosong, setia 0 (Excel IFERROR)", () => {
    const tanpaRencana = { ...d, anggaran_pos: [] };
    expect(hitung(tanpaRencana).kumulatif_mingguan[0].persen).toBeNull();
    expect(hitung(tanpaRencana, { setia: true }).kumulatif_mingguan[0].persen).toBe(0);
  });
});

// Dipindah dari uji/tinjau/kode.test.ts (cacat 3) sesudah AG-7 membandingkan pada presisi Excel.
describe("AG-7 pecahan biner", () => {
  it("rencana 1,1 × 3.000 dan realisasi 3.300: 'sesuai' (butir 6), bukan 'hampir_habis'; rencana tetap apa adanya", () => {
    const data = dataHitungUji({
      ...REFERENSI_TINJAU,
      anggaran_pos: [
        {
          id: "ap1",
          kelompok: null,
          uraian: "U1",
          satuan_id: "sat-l",
          harga_satuan: 3000,
          cara_kuantitas: "total",
          kebutuhan_per_1000: null,
          cara_pembulatan: "atas_per_unit",
          kuantitas_total: 1.1,
          jumlah: null,
          sub_kategori_id: "sk-sp",
          siklus_id: "s1",
          urutan: 1,
        },
      ],
      transaksi: [txTinjau({ id: "t1", jumlah: 3300 })],
    });
    const h = hitungInti(data, opsiUji());
    const baris = h.anggaran.per_sub_kategori.find((b) => b.sub_kategori_id === "sk-sp")!;
    expect(baris.rencana).toBeCloseTo(3300, 9);
    expect(baris.status).toBe("sesuai");
    expect(statusAnggaran({ rencana: 3300.0000000000005, realisasi: 3300, pos_belum_diketahui: 0 })).toBe("sesuai");
    expect(statusAnggaran({ rencana: 3300, realisasi: 3300.01, pos_belum_diketahui: 0 })).toBe("melebihi");
  });
});

// ---------------------------------------------------------------------------
// AG-12 musim × sub kategori (rancangan Tahap 6 D-30; kritik benar B-10, B-11). Tanpa sel Excel, tidak di MESIN_AG.
// ---------------------------------------------------------------------------

describe("AG-12: musim × sub kategori", () => {
  const S0 = {
    id: "s0",
    nama: "Persiapan",
    komoditas: null,
    jenis: "persiapan" as const,
    tahun_usaha_id: "th1",
    tanggung_biaya_bersama: false,
    status: "terbuka" as const,
    tanggal_buka: "2026-08-01",
    tanggal_tutup: null,
    gagal_panen: false,
    urutan: 0,
  };
  const dAg12 = () =>
    data({
      siklus: [...dataHitungUji().siklus, S0],
      anggaran_pos: [
        pos({ siklus_id: "s1", sub_kategori_id: "sTk1", kuantitas_total: 10 }),
        pos({ siklus_id: "s1", sub_kategori_id: "sSap", kuantitas_total: null }),
        pos({ siklus_id: "s0", sub_kategori_id: "sTk1", kuantitas_total: 3 }),
        pos({ siklus_id: "s0", sub_kategori_id: "sTanah", kuantitas_total: 7 }),
        pos({ siklus_id: null, sub_kategori_id: "sOps", kuantitas_total: 2 }),
        // Sub tidak dikenal → sisa belum diklasifikasi musim s1.
        pos({ siklus_id: "s1", sub_kategori_id: "hilang", kuantitas_total: 4 }),
      ],
      transaksi: [
        tr({ siklus_id: "s1", sub_kategori_id: "sTk1", jumlah: 12_000 }),
        tr({ siklus_id: "s1", sub_kategori_id: "sSewa", jumlah: 500 }),
        tr({ siklus_id: "s0", sub_kategori_id: "sTanah", jumlah: 6000 }),
        tr({ siklus_id: null, sub_kategori_id: "sKas", jumlah: 2000 }),
        tr({ siklus_id: "s1", sub_kategori_id: null, jumlah: 900 }),
        // Rujukan siklus tidak dikenal → Umum (kunci AG-5).
        tr({ siklus_id: "lenyap", sub_kategori_id: "sOps", jumlah: 100 }),
      ],
    });

  it("baris hanya untuk pasangan (musim, sub) yang punya pos atau realisasi; urutan musim AG-5 lalu sub AG-6", () => {
    const h = hitung(dAg12());
    expect(h.per_musim_sub.map((b) => `${b.siklus_id ?? "umum"} ${b.sub_kategori_id}`)).toEqual([
      "s0 sTanah",
      "s0 sTk1",
      "s1 sTk1",
      "s1 sSap",
      "s1 sSewa",
      "umum sOps",
      "umum sKas",
    ]);
    const s1Tk = h.per_musim_sub.find((b) => b.siklus_id === "s1" && b.sub_kategori_id === "sTk1")!;
    expect(s1Tk).toMatchObject({ kategori_id: "kTk", rencana: 10_000, realisasi: 12_000, selisih: -2000, status: "melebihi" });
    expect(h.per_musim_sub.find((b) => b.sub_kategori_id === "sSap")).toMatchObject({ pos_belum_diketahui: 1, status: "rencana_belum_lengkap" });
    expect(h.per_musim_sub.find((b) => b.sub_kategori_id === "sKas")).toMatchObject({ realisasi: 2000, status: "piutang" });
  });

  it("identitas: Σ musim per sub = AG-6; Σ sub per musim + belum diklasifikasi = AG-5", () => {
    const h = hitung(dAg12());
    for (const b of h.per_sub_kategori) {
      const xs = h.per_musim_sub.filter((x) => x.sub_kategori_id === b.sub_kategori_id);
      expect(xs.reduce((n, x) => n + x.rencana, 0), b.sub_kategori_id).toBeCloseTo(b.rencana, 9);
      expect(xs.reduce((n, x) => n + x.realisasi, 0), b.sub_kategori_id).toBeCloseTo(b.realisasi, 9);
      expect(xs.reduce((n, x) => n + x.pos_belum_diketahui, 0), b.sub_kategori_id).toBe(b.pos_belum_diketahui);
    }
    expect(h.per_musim_belum_diklasifikasi.map((b) => b.siklus_id)).toEqual(h.per_musim.map((b) => b.siklus_id));
    for (const m of h.per_musim) {
      const xs = h.per_musim_sub.filter((x) => x.siklus_id === m.siklus_id);
      const sisa = h.per_musim_belum_diklasifikasi.find((x) => x.siklus_id === m.siklus_id)!;
      expect(xs.reduce((n, x) => n + x.rencana, 0) + sisa.rencana, String(m.siklus_id)).toBeCloseTo(m.rencana, 9);
      expect(xs.reduce((n, x) => n + x.realisasi, 0) + sisa.realisasi, String(m.siklus_id)).toBeCloseTo(m.realisasi, 9);
      expect(xs.reduce((n, x) => n + x.pos_belum_diketahui, 0) + sisa.pos_belum_diketahui).toBe(m.pos_belum_diketahui);
    }
    expect(h.per_musim_belum_diklasifikasi.find((x) => x.siklus_id === "s1")).toEqual({ siklus_id: "s1", rencana: 4000, realisasi: 900, pos_belum_diketahui: 0 });
    expect(h.per_musim_belum_diklasifikasi.find((x) => x.siklus_id === null)).toEqual({ siklus_id: null, rencana: 0, realisasi: 0, pos_belum_diketahui: 0 });
  });

  it("tanpa pos dan transaksi: tidak ada baris sub; sisa nol per musim; setia sama", () => {
    const h = hitung(data());
    expect(h.per_musim_sub).toEqual([]);
    expect(h.per_musim_belum_diklasifikasi).toEqual([
      { siklus_id: "s1", rencana: 0, realisasi: 0, pos_belum_diketahui: 0 },
      { siklus_id: null, rencana: 0, realisasi: 0, pos_belum_diketahui: 0 },
    ]);
    const setia = hitung(dAg12(), { setia: true });
    const sawala = hitung(dAg12());
    expect(setia.per_musim_sub).toEqual(sawala.per_musim_sub);
    expect(setia.per_musim_belum_diklasifikasi).toEqual(sawala.per_musim_belum_diklasifikasi);
  });
});
