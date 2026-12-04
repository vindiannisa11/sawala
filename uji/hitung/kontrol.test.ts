/**
 * Uji satuan keluarga KD (kontrol data, ATURAN §17): KD-1 sampai KD-10, cabang Sawala dan mode setia.
 *
 * Semua hasil lewat hitungInti atas kebun uji kecil (uji/bantu/kebun-ringkas.ts), sehingga ketergantungan (TX, HT, AG,
 * PL, LB, NR) adalah keluarga yang sebenarnya. Kasus: data bersih (semua OK), transaksi tanpa jenis, sub kategori
 * kosong, lahan tidak aktif (KD-3 setia), BU tanpa musim dan sewa tanpa tahun usaha (KD-4 Sawala dan setia), neraca
 * tidak seimbang, musim ditutup tanpa panen (tutup buku, gagal panen), nomor bukti ganda (beda huruf besar-kecil),
 * rencana belum diklasifikasi.
 */
import { describe, it, expect } from "vitest";
import type { HasilKontrol, KodeKontrol, TutupBukuHitung } from "@/inti/hitung";
import { kebunRingkas, hitungKebun, tx, hutang, pos } from "../bantu/kebun-ringkas";
import { ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

function kd(h: HasilKontrol, kode: KodeKontrol) {
  const r = h.kontrol.find((x) => x.kode === kode);
  if (!r) throw new Error(`${kode} tidak ada`);
  return r;
}

function tutup(siklus_id: string, panen_kg: number): TutupBukuHitung {
  return {
    id: `tb-${siklus_id}`,
    siklus_id,
    tanggal_tutup: "2026-11-30",
    angka: { ...ANGKA_TUTUP_BUKU_NOL, laba: { ...ANGKA_TUTUP_BUKU_NOL.laba, panen_kg } },
    transaksi_dicakup: [],
  };
}

/** Kebun bersih: BU bermusim, sewa bertahun usaha, Biaya Umum dalam musim terbuka, investasi, piutang. */
function kebunBersih() {
  return kebunRingkas({
    transaksi: [
      tx({ id: "bu", sub_kategori_id: "sub-sapro", lingkup_unit: "unit", unit_id: "A", jumlah: 300_000 }),
      tx({ id: "sewa", sub_kategori_id: "sub-sewa", siklus_id: null, tahun_usaha_id: "th1", lingkup_unit: "unit", unit_id: "A", jumlah: 900_000 }),
      tx({ id: "umum", sub_kategori_id: "sub-umum", siklus_id: null, jumlah: 50_000 }),
      tx({ id: "alat", sub_kategori_id: "sub-alat", siklus_id: null, jumlah: 400_000 }),
      tx({ id: "piutang", sub_kategori_id: "sub-piutang", siklus_id: null, jumlah: 25_000 }),
    ],
  });
}

describe("KD: data bersih", () => {
  it("KD-1 sampai KD-10 semuanya OK dan berurutan, di Sawala dan mode setia", () => {
    for (const setia of [false, true]) {
      const h = hitungKebun(kebunBersih(), setia).kontrol;
      expect(h.kontrol.map((r) => r.kode)).toEqual(["KD-1", "KD-2", "KD-3", "KD-4", "KD-5", "KD-6", "KD-7", "KD-8", "KD-9", "KD-10"]);
      expect(h.kontrol.filter((r) => r.status === "cek").map((r) => r.kode)).toEqual([]);
      expect(h.ada_cek).toBe(false);
      expect(kd(h, "KD-1").selisih).toBe(0);
      expect(kd(h, "KD-2").selisih).toBe(0);
      expect(kd(h, "KD-3").selisih).toBe(0);
      expect(kd(h, "KD-10").selisih).toBe(0);
    }
  });
});

describe("KD-1, KD-2, KD-5: transaksi tanpa jenis", () => {
  it("sub kategori tak dikenal: KD-1, KD-2, KD-3 dan KD-5 CEK dengan selisih nilainya; KD-6 tetap OK", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "asing", sub_kategori_id: "sub-hilang", jumlah: 70_000 }));
    const h = hitungKebun(d).kontrol;
    expect(kd(h, "KD-1")).toMatchObject({ status: "cek", selisih: 70_000, rincian: ["asing"] });
    expect(kd(h, "KD-2")).toMatchObject({ status: "cek", selisih: 70_000, rincian: ["asing"] });
    expect(kd(h, "KD-3").status).toBe("cek");
    expect(kd(h, "KD-5").status).toBe("cek");
    expect(kd(h, "KD-6").status).toBe("ok");
    expect(h.ada_cek).toBe(true);
  });

  it("KD-1 selisih kurang dari 1 tetap OK", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "asing", sub_kategori_id: "sub-hilang", jumlah: 0.5 }));
    const h = hitungKebun(d).kontrol;
    expect(kd(h, "KD-1")).toMatchObject({ status: "ok", selisih: 0.5, rincian: [] });
  });
});

describe("KD-3: total per lahan", () => {
  it("transaksi lahan tidak aktif: Sawala OK (kolom lahan tetap ada), mode setia CEK (kolom Excel kosong)", () => {
    const d = kebunBersih();
    d.unit.push({ id: "C", kode: "Lahan C", nama: null, kepemilikan: "sewa", ukuran: null, aktif: false, urutan: 3 });
    d.transaksi.push(tx({ id: "di-c", lingkup_unit: "unit", unit_id: "C", jumlah: 120_000 }));
    expect(kd(hitungKebun(d, false).kontrol, "KD-3")).toMatchObject({ status: "ok", selisih: 0 });
    const setia = kd(hitungKebun(d, true).kontrol, "KD-3");
    expect(setia.status).toBe("cek");
    expect(setia.selisih).toBeCloseTo(120_000, 6);
  });
});

describe("KD-4: biaya terbebankan ke musim", () => {
  it("Sawala: BU tanpa musim (bukan sewa) membuat CEK dengan id transaksinya", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "bu-lepas", siklus_id: null, jumlah: 80_000 }));
    expect(kd(hitungKebun(d).kontrol, "KD-4")).toMatchObject({ status: "cek", rincian: ["bu-lepas"] });
  });

  it("Sawala: transaksi dan hutang sewa tanpa tahun usaha membuat CEK", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "sewa-lepas", sub_kategori_id: "sub-sewa", siklus_id: null, tahun_usaha_id: null, jumlah: 60_000 }));
    d.hutang.push(hutang({ id: "h-sewa", terkait: "sewa", tahun_usaha_id: null }));
    const r = kd(hitungKebun(d).kontrol, "KD-4");
    expect(r.status).toBe("cek");
    expect(r.rincian).toEqual(["sewa-lepas", "h-sewa"]);
  });

  it("Sawala: sisa sewa pada tahun usaha yang semua musim penanggungnya sudah ditutup membuat CEK", () => {
    const d = kebunBersih();
    d.hutang.push(hutang({ id: "h-sewa", terkait: "sewa", tahun_usaha_id: "th1", unit_id: "A", jumlah_awal: 600_000 }));
    d.siklus = d.siklus.map((s) => (s.id === "s1" ? { ...s, status: "ditutup", tanggal_tutup: "2026-11-30" } : s));
    d.tutup_buku = [tutup("s1", 500)];
    const r = kd(hitungKebun(d).kontrol, "KD-4");
    expect(r.status).toBe("cek");
    expect(r.rincian).toContain("th1");
    expect(Math.abs(r.selisih ?? 0)).toBeGreaterThanOrEqual(1);
  });

  it("Sawala: Biaya Umum tanpa musim tujuan (musim tanpa tanggal buka, LB-8) membuat CEK", () => {
    const d = kebunBersih();
    d.siklus = d.siklus.map((s) => ({ ...s, tanggal_buka: null }));
    const r = kd(hitungKebun(d).kontrol, "KD-4");
    expect(r.status).toBe("cek");
    expect(r.rincian).toContain("umum");
  });

  it("mode setia: OK bila Σ BU + sisa hutang sewa = Σ (LB-2 + LB-3 + LB-4); sewa tanpa tahun usaha tetap OK", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "sewa-lepas", sub_kategori_id: "sub-sewa", siklus_id: null, tahun_usaha_id: null, jumlah: 60_000 }));
    d.hutang.push(hutang({ id: "h-sewa", terkait: "sewa", uraian: "sisa sewa", tahun_usaha_id: null, jumlah_awal: 500_000 }));
    expect(kd(hitungKebun(d, false).kontrol, "KD-4").status).toBe("cek");
    expect(kd(hitungKebun(d, true).kontrol, "KD-4")).toMatchObject({ status: "ok" });
  });

  it("mode setia: BU tanpa musim tidak masuk LB-2 sehingga CEK dengan selisih sebesar nilainya", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "bu-lepas", siklus_id: null, jumlah: 80_000 }));
    const r = kd(hitungKebun(d, true).kontrol, "KD-4");
    expect(r.status).toBe("cek");
    expect(r.selisih).toBeCloseTo(80_000, 6);
  });
});

describe("KD-6, KD-7", () => {
  it("KD-6 CEK untuk transaksi tanpa sub kategori, dengan id-nya", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "tanpa-sub", sub_kategori_id: null, jumlah: 10_000 }));
    const h = hitungKebun(d).kontrol;
    expect(kd(h, "KD-6")).toMatchObject({ status: "cek", rincian: ["tanpa-sub"] });
  });

  it("KD-7 selalu OK: kategori diturunkan dari sub kategori (keputusan C2)", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "tanpa-sub", sub_kategori_id: null }), tx({ id: "asing", sub_kategori_id: "sub-hilang" }));
    for (const setia of [false, true]) expect(kd(hitungKebun(d, setia).kontrol, "KD-7")).toMatchObject({ status: "ok", rincian: [] });
  });
});

describe("KD-8: musim ditutup sudah ada hasil panen", () => {
  it("tutup buku dengan panen 0 kg: CEK; ditandai gagal panen: OK; ada panen: OK", () => {
    const tanpaPanen = kebunBersih();
    tanpaPanen.tutup_buku = [tutup("s1", 0)];
    tanpaPanen.siklus = tanpaPanen.siklus.map((s) => (s.id === "s1" ? { ...s, status: "ditutup", tanggal_tutup: "2026-11-30" } : s));
    expect(kd(hitungKebun(tanpaPanen).kontrol, "KD-8")).toMatchObject({ status: "cek", rincian: ["s1"] });

    const gagal = structuredClone(tanpaPanen);
    gagal.siklus = gagal.siklus.map((s) => (s.id === "s1" ? { ...s, gagal_panen: true } : s));
    expect(kd(hitungKebun(gagal).kontrol, "KD-8").status).toBe("ok");

    const panen = structuredClone(tanpaPanen);
    panen.tutup_buku = [tutup("s1", 500)];
    expect(kd(hitungKebun(panen).kontrol, "KD-8").status).toBe("ok");
  });

  it("mode setia: musim berstatus ditutup tanpa penjualan (tanpa baris tutup buku) CEK; musim terbuka tidak diperiksa", () => {
    const d = kebunBersih();
    expect(kd(hitungKebun(d, true).kontrol, "KD-8").status).toBe("ok");
    d.siklus = d.siklus.map((s) => (s.id === "s1" ? { ...s, status: "ditutup" } : s));
    expect(kd(hitungKebun(d, true).kontrol, "KD-8")).toMatchObject({ status: "cek", rincian: ["s1"] });
    d.penjualan = [{ id: "j1", tanggal: "2026-11-20", unit_id: "A", siklus_id: "s1", berat_kg: 100, harga_per_kg: 4000, potongan_per_kg: 0 }];
    expect(kd(hitungKebun(d, true).kontrol, "KD-8").status).toBe("ok");
  });
});

describe("KD-9: nomor bukti ganda", () => {
  it("nomor sama persis: CEK dengan kedua id; nomor kosong diabaikan", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "x1", no_bukti: "TR-9" }), tx({ id: "x2", no_bukti: "TR-9" }), tx({ id: "k1", no_bukti: "" }), tx({ id: "k2", no_bukti: "" }));
    expect(kd(hitungKebun(d).kontrol, "KD-9")).toMatchObject({ status: "cek", rincian: ["x1", "x2"] });
  });

  it("beda huruf besar-kecil: Sawala OK, mode setia CEK (COUNTIF Excel tidak membedakan huruf)", () => {
    const d = kebunBersih();
    d.transaksi.push(tx({ id: "x1", no_bukti: "tr-9" }), tx({ id: "x2", no_bukti: "TR-9 " }));
    expect(kd(hitungKebun(d, false).kontrol, "KD-9").status).toBe("ok");
    expect(kd(hitungKebun(d, true).kontrol, "KD-9")).toMatchObject({ status: "cek", rincian: ["x1", "x2"] });
  });
});

describe("KD-10: total rencana = jumlah per kategori", () => {
  it("pos rencana tanpa sub kategori membuat CEK dengan selisih sebesar rencananya", () => {
    const d = kebunBersih();
    d.anggaran_pos.push(pos({ id: "pos-lepas", sub_kategori_id: null, jumlah: 250_000, urutan: 9 }));
    const r = kd(hitungKebun(d).kontrol, "KD-10");
    expect(r.status).toBe("cek");
    expect(r.selisih).toBeCloseTo(250_000, 6);
  });
});
