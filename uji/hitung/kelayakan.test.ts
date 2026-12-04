/**
 * Uji KL-1 sampai KL-6 kelayakan musim berjalan [Modul Tanaman] (ATURAN §11.1) dengan kebun kecil
 * (uji/bantu/data-kelayakan.ts), lewat mesin inti yang sebenarnya lalu hitungTanaman.
 *
 * Kasus: aturan Sawala dan mode setia untuk tiap kode; keikutsertaan sebagian (KL-1 dan KL-2 memakai lahan yang sama);
 * luas kosong (KL-3 kosong, bukan pembagian dengan 0; setia 0); tanpa musim berjalan; musim berjalan berupa siklus
 * persiapan; harga acuan kosong; tanpa musim penanggung (setia: suku persiapan 0, bukan ÷ maks(1, n)); musim batal
 * (baris musim tidak dimuat); penjualan (KL-6); kemandirian dari nama.
 */
import { describe, it, expect } from "vitest";
import type { HasilKelayakan } from "@/modul/tanaman/hitung";
import { jalankanKebun, kebunKelayakan, tanamUji, type KebunUji } from "../bantu/data-kelayakan";

const kl = (x: KebunUji, setia = false): HasilKelayakan => jalankanKebun(x, setia).h.kelayakan;
const dekat = (a: number | null, b: number, tol = 1e-6) => {
  expect(a).not.toBeNull();
  expect(Math.abs((a ?? NaN) - b), `${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
};

describe("KL Sawala (kebun bawaan)", () => {
  const h = kl(kebunKelayakan());

  it("KL-1: luas lahan aktif yang ikut musim berjalan; lahan tidak aktif tidak ikut; luas ditanam terpisah", () => {
    expect(h.siklus_id).toBe("s1");
    dekat(h.luas_ha, 1);
    dekat(h.luas_ditanam_ha, 0.4);
  });

  it("KL-2 = Σ PL-32 lahan yang ikut (A 140.000 + 4.000 + 150.000; B 230.000 + 4.800)", () => {
    const j = jalankanKebun(kebunKelayakan());
    const ikut = j.inti.perkiraan_biaya.unit.filter((u) => u.ikut);
    expect(ikut.map((u) => u.unit_id)).toEqual(["A", "B"]);
    dekat(ikut[0].perkiraan_biaya_akhir, 294_000);
    dekat(ikut[1].perkiraan_biaya_akhir, 234_800);
    dekat(h.perkiraan_biaya, 528_800);
  });

  it("KL-3, KL-4, KL-5: per hektar, titik impas volume (harga acuan 5.000) dan produktivitas", () => {
    dekat(h.biaya_per_ha, 528_800);
    dekat(h.impas_volume_kg, 105.76);
    dekat(h.impas_produktivitas_ton_ha, 0.10576);
  });

  it("KL-6: tanpa penjualan, R/C realisasi 0 (pembagi LB-2 + LB-3 + LB-4 tidak 0)", () => {
    expect(h.rc_realisasi).toBe(0);
  });

  it("KL-6: LB-1 ÷ (LB-2 + LB-3 + LB-4) musim berjalan", () => {
    const x = kebunKelayakan((k) => {
      k.inti.penjualan = [{ id: "j1", tanggal: "2026-12-01", unit_id: "A", siklus_id: "s1", berat_kg: 1000, harga_per_kg: 1000, potongan_per_kg: 0 }];
    });
    dekat(kl(x).rc_realisasi, 1_000_000 / (130_000 + 8_800 + 150_000));
  });
});

describe("KL mode setia (kebun bawaan)", () => {
  const h = kl(kebunKelayakan(), true);

  it("KL-1 setia = luas total lahan aktif (19 no. 22)", () => {
    dekat(h.luas_ha, 1);
  });

  it("KL-2 setia = rencana musim berjalan 390.000 + persiapan di luar Tanah 90.000 ÷ 2 + LB-4 setia 150.000", () => {
    dekat(h.perkiraan_biaya, 585_000);
  });

  it("KL-3 sampai KL-6 setia", () => {
    dekat(h.biaya_per_ha, 585_000);
    dekat(h.impas_volume_kg, 117);
    dekat(h.impas_produktivitas_ton_ha, 0.117);
    expect(h.rc_realisasi).toBe(0);
  });
});

describe("KL kasus tepi", () => {
  it("keikutsertaan sebagian: hanya A ikut; KL-1 = luas A, KL-2 = PL-32 A saja (lumpsum Saprodi seluruhnya ke A); setia tetap luas total", () => {
    const x = kebunKelayakan((k) => {
      k.tanaman.tanam = [tanamUji("s1", "A", "2026-11-20")];
    });
    const j = jalankanKebun(x);
    dekat(j.h.kelayakan.luas_ha, 0.4);
    dekat(j.h.kelayakan.luas_ditanam_ha, 0.4);
    expect(j.inti.perkiraan_biaya.unit.filter((u) => u.ikut).map((u) => u.unit_id)).toEqual(["A"]);
    // A: Tenaga Kerja maks(100.000, 120.000) + Saprodi maks(50.000, 4.000) + LB-3 4.000 + LB-4 150.000.
    dekat(j.h.kelayakan.perkiraan_biaya, 324_000);
    dekat(j.h.kelayakan.biaya_per_ha, 324_000 / 0.4);
    dekat(kl(x, true).luas_ha, 1);
  });

  it("luas kosong: KL-1 = 0, KL-3 dan KL-5 kosong (bukan pembagian dengan 0); mode setia 0 (IFERROR)", () => {
    const x = kebunKelayakan((k) => {
      for (const u of k.inti.unit) u.ukuran = null;
    });
    const h = kl(x);
    expect(h.luas_ha).toBe(0);
    expect(h.biaya_per_ha).toBeNull();
    expect(h.impas_produktivitas_ton_ha).toBeNull();
    expect(h.impas_volume_kg).not.toBeNull();
    const s = kl(x, true);
    expect(s.biaya_per_ha).toBe(0);
    expect(s.impas_produktivitas_ton_ha).toBe(0);
  });

  it("harga jual acuan kosong: KL-4 dan KL-5 kosong; setia 0", () => {
    const x = kebunKelayakan((k) => {
      k.tanaman.parameter_tanam[0].harga_jual_acuan_per_kg = null;
    });
    expect(kl(x).impas_volume_kg).toBeNull();
    expect(kl(x).impas_produktivitas_ton_ha).toBeNull();
    expect(kl(x, true).impas_volume_kg).toBe(0);
    expect(kl(x, true).impas_produktivitas_ton_ha).toBe(0);
  });

  it("tanpa parameter tanam musim berjalan: harga acuan kosong", () => {
    const x = kebunKelayakan((k) => {
      k.tanaman.parameter_tanam = [];
    });
    expect(kl(x).impas_volume_kg).toBeNull();
  });

  it("tanpa musim berjalan: Sawala KL-1 = KL-2 = 0, KL-6 kosong; setia memakai luas total dan suku persiapan saja", () => {
    const x = kebunKelayakan((k) => {
      k.inti.pengaturan.siklus_berjalan_id = null;
    });
    const h = kl(x);
    expect(h.siklus_id).toBeNull();
    expect([h.luas_ha, h.perkiraan_biaya]).toEqual([0, 0]);
    expect(h.biaya_per_ha).toBeNull();
    expect(h.rc_realisasi).toBeNull();
    const s = kl(x, true);
    dekat(s.luas_ha, 1);
    dekat(s.perkiraan_biaya, 45_000);
    expect(s.rc_realisasi).toBe(0);
  });

  it("musim berjalan berupa siklus persiapan: KL-6 kosong (bukan musim produksi); tanpa baris tanam KL-1 dan KL-2 = 0", () => {
    const x = kebunKelayakan((k) => {
      k.inti.pengaturan.siklus_berjalan_id = "p1";
    });
    const j = jalankanKebun(x);
    const h = j.h.kelayakan;
    expect(h.siklus_id).toBe("p1");
    expect(h.rc_realisasi).toBeNull();
    // PL-32 tetap membagi pos ke semua lahan aktif (cadangan ix.unit_ikut untuk PL-33/KD-3) ...
    expect(j.inti.perkiraan_biaya.unit.filter((u) => u.ikut).map((u) => u.unit_id)).toEqual(["A", "B"]);
    // ... tetapi KL-1 hanya menghitung lahan yang punya catatan tanam pada musim itu (tidak ada), dan KL-2 memakai
    // himpunan yang sama (ATURAN §11.1 KL-1; temuan tinjauan S4). Sebelumnya cadangan itu memberi 1 ha.
    expect(h.luas_ha).toBe(0);
    expect(h.perkiraan_biaya).toBe(0);
    expect(h.biaya_per_ha).toBeNull();
    expect(kl(x, true).rc_realisasi).toBe(0);
  });

  it("tanpa musim penanggung: setia KL-2 tanpa suku persiapan (IFERROR ÷ 0, bukan ÷ maks(1, n)) dan tanpa LB-4", () => {
    const x = kebunKelayakan((k) => {
      for (const s of k.inti.siklus) s.tanggung_biaya_bersama = false;
    });
    dekat(kl(x, true).perkiraan_biaya, 390_000);
  });

  it("musim batal (s2 tidak dimuat): n = 1; setia 390.000 + 90.000 + 300.000; Sawala LB-3 dan LB-4 ke s1 saja", () => {
    const x = kebunKelayakan((k) => {
      k.inti.siklus = k.inti.siklus.filter((s) => s.id !== "s2");
    });
    dekat(kl(x, true).perkiraan_biaya, 780_000);
    // A: 140.000 + 8.000 + 300.000; B: 230.000 + 72.000 ÷ 15 (lahan milik: 15 slot).
    dekat(kl(x).perkiraan_biaya, 448_000 + 234_800);
  });

  it("kemandirian dari nama: mengganti nama kategori, sub kategori, siklus, dan lahan tidak mengubah hasil", () => {
    const asli = kl(kebunKelayakan());
    const x = kebunKelayakan((k) => {
      for (const c of k.inti.kategori) c.nama = `x-${c.nama}-tanah`;
      for (const s of k.inti.sub_kategori) s.nama = `Sewa ${s.nama}`;
      for (const s of k.inti.siklus) s.nama = "Persiapan 2026";
      for (const u of k.inti.unit) u.kode = `Umum-${u.kode}`;
    });
    expect(kl(x)).toEqual(asli);
  });
});

// Dipindah dari uji/tinjau/spek.test.ts (temuan S2, S4, S5, S6) sesudah diperbaiki.
describe("tinjauan: lahan ikut musim (KL-1, KL-2), SR-7, parameter panen bawaan", () => {
  it("S2 SR-7: lahan aktif tanpa tanggal tanam memunculkan PERHATIAN walau lahan lain sudah punya baris tanam", () => {
    const j = jalankanKebun(
      kebunKelayakan((x) => {
        x.tanaman.tanam = [tanamUji("s1", "A", "2026-11-20")];
      }),
    );
    // PL-4 melaporkan B "Belum ada tanggal tanam", dan SR-7 ("Ada lahan aktif tanpa tanggal tanam") ikut.
    expect(j.h.pantau.unit.find((u) => u.unit_id === "B")!.fase.kode).toBe("belum_ada_tanggal_tanam");
    const sr7 = j.inti.sorotan.sorotan.find((s) => s.kode === "SR-7")!;
    expect(sr7.status).toBe("perhatian");
    expect(sr7.rincian).toEqual(["B"]);
  });

  it("S4 KL-1: musim berjalan tanpa catatan tanam sama sekali memberi luas musim 0 dan KL-2 0", () => {
    const j = jalankanKebun(
      kebunKelayakan((x) => {
        x.tanaman.tanam = [];
      }),
    );
    // KL-1: "Lahan ikut musim bila punya catatan tanam pada musim itu." Cadangan semua lahan aktif hanya untuk PL-33.
    expect(j.h.kelayakan.luas_ha).toBe(0);
    expect(j.h.kelayakan.perkiraan_biaya).toBe(0);
    expect(j.h.kelayakan.biaya_per_ha).toBeNull();
    expect(j.inti.perkiraan_biaya.unit.some((u) => u.ikut)).toBe(true);
  });

  it("S5 KL-1: lahan tidak aktif yang punya catatan tanam musim berjalan ikut dihitung, seperti di KL-2", () => {
    const asli = jalankanKebun(kebunKelayakan());
    const j = jalankanKebun(
      kebunKelayakan((x) => {
        x.tanaman.tanam.push(tanamUji("s1", "C", "2026-11-20")); // C 2.000 m², tidak aktif
      }),
    );
    const c = j.inti.perkiraan_biaya.unit.find((u) => u.unit_id === "C");
    expect(c?.ikut).toBe(true);
    expect(j.h.kelayakan.luas_ha).toBeCloseTo(1.2, 9);
    expect(j.h.kelayakan.luas_ditanam_ha).toBeCloseTo(asli.h.kelayakan.luas_ditanam_ha + 0.2, 9);
    // KL-2 = Σ PL-32 lahan yang ikut, termasuk C.
    dekat(
      j.h.kelayakan.perkiraan_biaya,
      j.inti.perkiraan_biaya.unit.filter((u) => ["A", "B", "C"].includes(u.unit_id)).reduce((a, u) => a + u.perkiraan_biaya_akhir, 0),
    );
  });

  it("S6 PL-3/PL-5: parameter umur panen yang belum diisi memakai bawaan 68 dan 78 HST", () => {
    const j = jalankanKebun(
      kebunKelayakan((x) => {
        x.tanaman.parameter_tanam = [];
      }),
    );
    const a = j.h.pantau.unit.find((u) => u.unit_id === "A")!; // tanggal tanam 2026-11-20
    // §13.1: "Parameter umur panen bawaan 68 dan 78 HST": 2026-11-20 + 68 = 2027-01-27, + 78 = 2027-02-06.
    expect(a.umur_panen).toEqual({ awal: 68, akhir: 78 });
    expect(a.panen).toMatchObject({ mulai: "2027-01-27", selesai: "2027-02-06" });
  });
});
