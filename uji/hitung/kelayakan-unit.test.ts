/**
 * Uji PL-20 sampai PL-27 kelayakan per lahan [Modul Tanaman] (ATURAN §13.4) dengan kebun kecil
 * (uji/bantu/data-kelayakan.ts), lewat mesin inti yang sebenarnya lalu hitungTanaman.
 *
 * Kasus: setiap kode Sawala dan setia; pos persiapan Tanah tidak ikut PL-21 tetapi ikut hitungan pos dilewati; pos
 * dilewati pada lahan yang isiannya sendiri diketahui; pos lumpsum tanpa kuantitas lahan; sewa bermusim (setia
 * menghitungnya dua kali seperti Excel, Sawala tidak); lahan milik dengan pembagi masa manfaat; lahan tidak aktif;
 * musim berjalan bukan penanggung (PL-21 = 0); luas, produktivitas, harga kosong; tanpa musim berjalan; musim tutup
 * buku (PL-22 dan LB-3 dari angka tersimpan); kemandirian dari nama.
 */
import { describe, it, expect } from "vitest";
import { tulisAngkaTutupBuku, type AngkaTutupBuku } from "@/inti/hitung";
import type { KelayakanUnit } from "@/modul/tanaman/hitung";
import { jalankanKebun, kebunKelayakan, posUji, isianUji, tanamUji, trUji, type KebunUji } from "../bantu/data-kelayakan";

const ku = (x: KebunUji, setia = false): KelayakanUnit[] => jalankanKebun(x, setia).h.kelayakan_unit.unit;
const dekat = (a: number | null | undefined, b: number, tol = 1e-6) => {
  expect(a).not.toBeNull();
  expect(Math.abs((a ?? NaN) - b), `${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
};

describe("PL-20 sampai PL-27 Sawala (kebun bawaan)", () => {
  const j = jalankanKebun(kebunKelayakan());
  const [a, b] = j.h.kelayakan_unit.unit;

  it("satu baris per lahan aktif, urutan lahan; lahan tidak aktif tidak ikut", () => {
    expect(j.h.kelayakan_unit.siklus_id).toBe("s1");
    expect(j.h.kelayakan_unit.unit.map((u) => u.unit_id)).toEqual(["A", "B"]);
  });

  it("PL-20: Σ kuantitas lahan × harga pos musim berjalan yang kuantitas totalnya diketahui (lumpsum tanpa kuantitas lahan = 0)", () => {
    dekat(a.rencana_musim, 100_000);
    dekat(b.rencana_musim, 200_000);
  });

  it("PL-21: pos persiapan di luar Tanah ÷ pembagi LB-3 lahan itu (A sewa: 2 musim; B milik: 15 slot)", () => {
    dekat(a.bagian_rencana_persiapan, 30_000 / 2);
    dekat(b.bagian_rencana_persiapan, 60_000 / 15);
    const p = j.inti.laba.pembagi_persiapan;
    expect(p.find((x) => x.unit_id === "A")?.pembagi).toBe(2);
    expect(p.find((x) => x.unit_id === "B")?.pembagi).toBe(15);
  });

  it("PL-22 = LB-4 lahan itu (sama dengan PL-32)", () => {
    dekat(a.bagian_sewa, 150_000);
    expect(b.bagian_sewa).toBe(0);
    const pb = j.inti.perkiraan_biaya.unit;
    dekat(a.bagian_sewa, pb.find((u) => u.unit_id === "A")!.bagian_sewa);
  });

  it("PL-23: PL-20 + PL-21 + PL-22; pos dilewati = pos kuantitas total belum diketahui yang berlaku untuk lahan itu", () => {
    dekat(a.rencana_biaya, 100_000 + 15_000 + 150_000);
    dekat(b.rencana_biaya, 200_000 + 4_000);
    // pTanya: A belum diketahui, B diketahui (5), total belum diketahui: dilewati di kedua lahan.
    expect([a.pos_dilewati, b.pos_dilewati]).toEqual([1, 1]);
  });

  it("PL-24: BU lahan + BU Umum × porsi pada musim berjalan (tanpa Sewa) + LB-3 lahan + PL-22", () => {
    // A: 120.000 + 10.000 × 0,4 + 8.000 ÷ 2 + 150.000. B: 10.000 × 0,6 + 72.000 ÷ 15.
    dekat(a.realisasi_biaya, 124_000 + 4_000 + 150_000);
    dekat(b.realisasi_biaya, 6_000 + 4_800);
    dekat(a.realisasi_per_rencana, 278_000 / 265_000);
    dekat(b.realisasi_per_rencana, 10_800 / 204_000);
  });

  it("PL-25: luas ÷ 10.000 × produktivitas acuan × 1.000", () => {
    dekat(a.estimasi_hasil_kg, 4_000);
    dekat(b.estimasi_hasil_kg, 6_000);
  });

  it("PL-26: titik impas atas PL-32 lahan (A 294.000; B 234.800), harga acuan 5.000", () => {
    dekat(a.titik_impas.volume_kg, 294_000 / 5000);
    dekat(a.titik_impas.produktivitas_ton_ha, 294_000 / 5000 / 1000 / 0.4);
    dekat(a.titik_impas.rasio_aman, 4_000 / (294_000 / 5000));
    dekat(b.titik_impas.volume_kg, 234_800 / 5000);
  });

  it("PL-27: penerimaan, laba, biaya pokok, R/C atas PL-32", () => {
    dekat(a.estimasi.penerimaan, 4_000 * 4_000);
    dekat(a.estimasi.laba, 16_000_000 - 294_000);
    dekat(a.estimasi.biaya_pokok_per_kg, 294_000 / 4_000);
    dekat(a.estimasi.rc, 16_000_000 / 294_000);
    dekat(b.estimasi.laba, 24_000_000 - 234_800);
  });
});

describe("PL-20 sampai PL-27 mode setia (kebun bawaan)", () => {
  const [a, b] = ku(kebunKelayakan(), true);

  it("PL-20 sama dengan Sawala", () => {
    dekat(a.rencana_musim, 100_000);
    dekat(b.rencana_musim, 200_000);
  });

  it("PL-21 setia: semua persiapan ÷ maks(1, n) = 2, juga lahan milik", () => {
    dekat(a.bagian_rencana_persiapan, 15_000);
    dekat(b.bagian_rencana_persiapan, 30_000);
  });

  it("PL-22 setia: Σ transaksi Sewa lahan itu ÷ maks(1, n)", () => {
    dekat(a.bagian_sewa, 150_000);
    expect(b.bagian_sewa).toBe(0);
  });

  it("PL-23 setia dan pos dilewati", () => {
    dekat(a.rencana_biaya, 265_000);
    dekat(b.rencana_biaya, 230_000);
    expect([a.pos_dilewati, b.pos_dilewati]).toEqual([1, 1]);
  });

  it("PL-24 setia: semua BU musim berjalan termasuk Sewa bermusim (dihitung dua kali seperti Excel) + persiapan ÷ n", () => {
    // A: (120.000 + 300.000) + 4.000 + (0 + 20.000 × 0,4) ÷ 2 + 150.000.
    dekat(a.realisasi_biaya, 420_000 + 4_000 + 4_000 + 150_000);
    // B: 6.000 + (60.000 + 12.000) ÷ 2.
    dekat(b.realisasi_biaya, 6_000 + 36_000);
  });

  it("PL-26, PL-27 setia memakai PL-23 sebagai dasar", () => {
    dekat(a.titik_impas.volume_kg, 265_000 / 5000);
    dekat(a.estimasi.laba, 16_000_000 - 265_000);
    dekat(a.estimasi.rc, 16_000_000 / 265_000);
    dekat(b.estimasi.biaya_pokok_per_kg, 230_000 / 6_000);
  });

  it("PL-25 setia sama dengan Sawala", () => {
    dekat(a.estimasi_hasil_kg, 4_000);
  });
});

describe("PL-24 bagian BU berlahan Umum: lahan ikut musim, sama dengan PL-33 (keputusan 4 Desember 2026)", () => {
  const X = 90_000;
  /** Kebun bawaan dengan C (2.000 m²) aktif; `ubah` lalu dijalankan pada salinan. */
  const kebun3 = (ubah?: (x: KebunUji) => void, tambahUmum = false) =>
    kebunKelayakan((k) => {
      k.inti.unit.find((u) => u.id === "C")!.aktif = true;
      ubah?.(k);
      if (tambahUmum) k.inti.transaksi.push(trUji("tUmumX", { sub_kategori_id: "sSap", siklus_id: "s1", jumlah: X }));
    });
  /** Bagian Umum PL-24 per lahan sebagai selisih: transaksi BU Umum s1 bukan Sewa tidak mengubah LB-3, LB-4, PL-22. */
  const delta = (ubah?: (x: KebunUji) => void, setia = false): Record<string, number> => {
    const tanpa = ku(kebun3(ubah), setia);
    const dengan = ku(kebun3(ubah, true), setia);
    return Object.fromEntries(dengan.map((u, i) => [u.unit_id, u.realisasi_biaya - tanpa[i].realisasi_biaya]));
  };

  it("hanya A dan B punya baris tanam s1: bagian Umum menurut luas A dan B; C (aktif, tidak ikut) 0", () => {
    const d = delta();
    expect(Object.keys(d)).toEqual(["A", "B", "C"]);
    dekat(d.A, X * 0.4);
    dekat(d.B, X * 0.6);
    expect(d.C).toBe(0);
  });

  it("bagian Umum PL-24 per lahan = Σ realisasi_bersama PL-33 lahan itu pada musim berjalan (sub kategori bukan Sewa)", () => {
    const j = jalankanKebun(kebun3(undefined, true));
    const peranSub = new Map(j.k.data.sub_kategori.map((s) => [s.id, j.k.ix.kategori.get(s.kategori_id)?.peran ?? null]));
    const pb = j.inti.perkiraan_biaya.unit;
    for (const u of j.h.kelayakan_unit.unit) {
      const pl33 = j.inti.biaya_unit.rencana_realisasi_musim
        .filter((b) => b.unit_id === u.unit_id && b.siklus_id === "s1" && peranSub.get(b.sub_kategori_id) !== "sewa")
        .reduce((a, b) => a + b.realisasi_bersama, 0);
      const baris = pb.find((x) => x.unit_id === u.unit_id);
      const langsung = u.unit_id === "A" ? 120_000 : 0;
      const umum = u.realisasi_biaya - langsung - (baris?.beban_persiapan ?? 0) - u.bagian_sewa;
      dekat(umum, pl33);
    }
    // C tidak ikut s1 dan tidak punya angka sendiri: tanpa baris PL-33 s1, dan bagian Umum PL-24-nya 0 (dicek di atas).
    expect(j.inti.biaya_unit.rencana_realisasi_musim.filter((b) => b.unit_id === "C" && b.siklus_id === "s1")).toEqual([]);
  });

  it("musim tanpa baris tanam: semua lahan aktif menurut luas (A, B, C)", () => {
    const d = delta((k) => {
      k.tanaman.tanam = [];
    });
    dekat(d.A, (X * 4_000) / 12_000);
    dekat(d.B, (X * 6_000) / 12_000);
    dekat(d.C, (X * 2_000) / 12_000);
  });

  it("Σ luas lahan yang ikut 0: tidak terbagi, tanpa NaN", () => {
    const ubah = (k: KebunUji) => {
      k.inti.unit.find((u) => u.id === "C")!.ukuran = 0;
      k.tanaman.tanam = [tanamUji("s1", "C")];
    };
    const d = delta(ubah);
    expect(d).toEqual({ A: 0, B: 0, C: 0 });
    for (const u of ku(kebun3(ubah, true))) {
      expect(Number.isFinite(u.realisasi_biaya)).toBe(true);
      expect(u.realisasi_per_rencana === null || Number.isFinite(u.realisasi_per_rencana)).toBe(true);
    }
  });

  it("lahan tidak aktif yang punya baris tanam ikut Σ luas, sama dengan PL-33; PL-24 tetap hanya lahan aktif", () => {
    const ubah = (k: KebunUji) => {
      k.inti.unit.find((u) => u.id === "C")!.aktif = false;
      k.tanaman.tanam.push(tanamUji("s1", "C"));
    };
    const d = delta(ubah);
    expect(Object.keys(d)).toEqual(["A", "B"]);
    dekat(d.A, (X * 4_000) / 12_000);
    dekat(d.B, (X * 6_000) / 12_000);
    // Bagian C (tidak aktif) hanya ada di PL-33; untuk A dan B porsinya sama dengan PL-33 (selisih karena X juga).
    const bersama = (tambahUmum: boolean, u: string) =>
      jalankanKebun(kebun3(ubah, tambahUmum))
        .inti.biaya_unit.rencana_realisasi_musim.filter((b) => b.unit_id === u && b.siklus_id === "s1")
        .reduce((a, b) => a + b.realisasi_bersama, 0);
    const delta33 = (u: string) => bersama(true, u) - bersama(false, u);
    dekat(delta33("A"), d.A);
    dekat(delta33("B"), d.B);
    dekat(delta33("C"), (X * 2_000) / 12_000);
  });

  it("mode setia tetap porsi luas semua lahan aktif (Excel AL C110)", () => {
    const d = delta(undefined, true);
    dekat(d.A, (X * 4_000) / 12_000);
    dekat(d.B, (X * 6_000) / 12_000);
    dekat(d.C, (X * 2_000) / 12_000);
  });
});

describe("PL-20 sampai PL-27 kasus tepi", () => {
  it("pos persiapan Tanah dengan kuantitas belum diketahui: tidak ikut PL-21 tetapi ikut pos dilewati (Excel C109)", () => {
    const x = kebunKelayakan((k) => {
      k.inti.anggaran_pos_unit.push(isianUji("pTanah", "B", null));
    });
    const [a, b] = ku(x);
    expect([a.pos_dilewati, b.pos_dilewati]).toEqual([2, 2]);
    dekat(a.bagian_rencana_persiapan, 15_000);
  });

  it("pos musim berjalan per ukuran: kuantitas dari luas; kuantitas total belum diketahui melewati pos", () => {
    const x = kebunKelayakan((k) => {
      k.inti.anggaran_pos.push(
        posUji("pUk", { sub_kategori_id: "sSap", cara_kuantitas: "per_ukuran", kebutuhan_per_1000: 2, harga_satuan: 500 }),
        posUji("pUk2", { sub_kategori_id: "sSap", cara_kuantitas: "per_ukuran", kebutuhan_per_1000: null }),
      );
    });
    const [a, b] = ku(x);
    // A: 2 × 4 = 8 × 500; B: 2 × 6 = 12 × 500.
    dekat(a.rencana_musim, 100_000 + 4_000);
    dekat(b.rencana_musim, 200_000 + 6_000);
    expect([a.pos_dilewati, b.pos_dilewati]).toEqual([2, 2]);
  });

  it("harga satuan kosong dihitung 0", () => {
    const x = kebunKelayakan((k) => {
      k.inti.anggaran_pos.find((p) => p.id === "pTk")!.harga_satuan = null;
    });
    expect(ku(x)[0].rencana_musim).toBe(0);
  });

  it("musim berjalan bukan penanggung: PL-21 = 0 (tidak menerima LB-3), PL-22 = 0", () => {
    const x = kebunKelayakan((k) => {
      k.inti.siklus.find((s) => s.id === "s1")!.tanggung_biaya_bersama = false;
    });
    const [a] = ku(x);
    expect(a.bagian_rencana_persiapan).toBe(0);
    expect(a.bagian_sewa).toBe(0);
    expect(a.pos_dilewati).toBe(0);
  });

  it("luas kosong: PL-25 kosong; PL-26 produktivitas dan rasio kosong; PL-27 penerimaan kosong, laba = −dasar", () => {
    const x = kebunKelayakan((k) => {
      k.inti.unit.find((u) => u.id === "A")!.ukuran = null;
    });
    const j = jalankanKebun(x);
    const a = j.h.kelayakan_unit.unit[0];
    expect(a.estimasi_hasil_kg).toBeNull();
    expect(a.titik_impas.produktivitas_ton_ha).toBeNull();
    expect(a.titik_impas.rasio_aman).toBeNull();
    expect(a.estimasi.penerimaan).toBeNull();
    expect(a.estimasi.biaya_pokok_per_kg).toBeNull();
    const pl32 = j.inti.perkiraan_biaya.unit.find((u) => u.unit_id === "A")!.perkiraan_biaya_akhir;
    dekat(a.estimasi.laba, -pl32);
    dekat(a.estimasi.rc, 0);
  });

  it("produktivitas dan harga kosong: PL-25, PL-26 volume, PL-27 penerimaan kosong", () => {
    const x = kebunKelayakan((k) => {
      const p = k.tanaman.parameter_tanam[0];
      p.produktivitas_acuan_ton_ha = null;
      p.harga_jual_acuan_per_kg = null;
    });
    const [a] = ku(x);
    expect(a.estimasi_hasil_kg).toBeNull();
    expect(a.titik_impas).toEqual({ volume_kg: null, produktivitas_ton_ha: null, rasio_aman: null });
    expect(a.estimasi.penerimaan).toBeNull();
  });

  it("dasar 0 (setia, tanpa rencana): titik impas, R/C kosong", () => {
    const x = kebunKelayakan((k) => {
      k.inti.anggaran_pos = [];
      k.inti.transaksi = k.inti.transaksi.filter((t) => t.sub_kategori_id !== "sSewa");
    });
    const [a] = ku(x, true);
    expect(a.rencana_biaya).toBe(0);
    expect(a.titik_impas.volume_kg).toBeNull();
    expect(a.estimasi.rc).toBeNull();
    expect(a.realisasi_per_rencana).toBeNull();
  });

  it("tanpa musim berjalan: PL-20, PL-21, PL-22 0; PL-25 tanpa parameter kosong", () => {
    const x = kebunKelayakan((k) => {
      k.inti.pengaturan.siklus_berjalan_id = null;
    });
    const [a] = ku(x);
    expect([a.rencana_musim, a.bagian_rencana_persiapan, a.bagian_sewa, a.realisasi_biaya]).toEqual([0, 0, 0, 0]);
    expect(a.estimasi_hasil_kg).toBeNull();
  });

  it("musim tutup buku: PL-22 dan LB-3 di PL-24 dari angka tersimpan, bukan dihitung ulang", () => {
    const j0 = jalankanKebun(kebunKelayakan());
    const m = j0.inti.laba.musim.find((x) => x.siklus_id === "s1")!;
    const b = j0.inti.bagi_hasil.musim.find((x) => x.siklus_id === "s1")!;
    const angka: AngkaTutupBuku = {
      versi: 1,
      laba: {
        penerimaan_bersih: m.penerimaan_bersih,
        bu_langsung: m.bu_langsung,
        beban_persiapan: 1_000,
        bagian_sewa: 7_000,
        laba_usahatani: m.laba_usahatani,
        panen_kg: m.panen_kg,
        biaya_pokok_per_kg: m.biaya_pokok_per_kg,
        biaya_umum_musim: m.biaya_umum_musim,
        beban_persiapan_rinci: [{ unit_id: "A", siklus_persiapan_id: "p1", jumlah: 1_000 }],
        bagian_sewa_rinci: [{ unit_id: "A", tahun_usaha_id: "th1", jumlah: 7_000 }],
        biaya_umum_rinci: m.biaya_umum_rinci,
      },
      bagi_hasil: {
        bagian_biaya_umum: b.bagian_biaya_umum,
        penyusutan: b.penyusutan,
        laba_musim: b.laba_musim,
        saldo_rugi_awal: b.saldo_rugi_awal,
        dasar_bagi: b.dasar_bagi,
        saldo_rugi_akhir: b.saldo_rugi_akhir,
        bagian_pengelola: b.bagian_pengelola,
        bagian_pemodal: b.bagian_pemodal,
        keterangan: b.keterangan,
        saldo_piutang: 0,
        piutang_dipotong: 0,
        dibayarkan: b.bagian_pengelola,
        saldo_piutang_sesudah: 0,
      },
    };
    const x = kebunKelayakan((k) => {
      k.inti.tutup_buku = [{ id: "tb1", siklus_id: "s1", tanggal_tutup: "2026-12-01", angka, transaksi_dicakup: [] }];
    });
    // Angka tersimpan bisa dibaca ulang lewat simpanan (bentuk yang sama dengan yang disimpan aplikasi).
    expect(() => tulisAngkaTutupBuku(angka)).not.toThrow();
    const [a] = ku(x);
    dekat(a.bagian_sewa, 7_000);
    // PL-24 A: 124.000 + LB-3 tersimpan 1.000 + PL-22 7.000.
    dekat(a.realisasi_biaya, 124_000 + 1_000 + 7_000);
    // PL-21 tetap atas rencana: p1 muncul di rincian LB-3 tersimpan.
    dekat(a.bagian_rencana_persiapan, 15_000);
  });

  it("kemandirian dari nama", () => {
    const asli = ku(kebunKelayakan());
    const x = kebunKelayakan((k) => {
      for (const c of k.inti.kategori) c.nama = c.peran === "tanah" ? "Sewa" : "Tanah";
      for (const s of k.inti.siklus) s.nama = `Persiapan ${s.nama}`;
      for (const u of k.inti.unit) u.kode = "Umum";
    });
    expect(ku(x)).toEqual(asli);
  });
});
