/**
 * Uji PR-1 sampai PR-11 proyeksi laba musim berjalan [Modul Tanaman] (ATURAN §11.2) dengan kebun kecil
 * (uji/bantu/data-kelayakan.ts), lewat mesin inti yang sebenarnya lalu hitungTanaman.
 *
 * Kasus: setiap kode Sawala dan setia; perkiraan biaya umum musim per sub kategori (rencana di atas realisasi, realisasi
 * tanpa rencana, pos Umum tidak ikut); PR-9 pada tiga perlakuan rugi, rugi dibawa dari musim ditutup lalu tertutup
 * laba proyeksi, dan rumus setia; PR-10 tanpa bagian Pemodal; produktivitas dan harga kosong; daftar sensitivitas
 * sendiri dan bawaan; tanpa musim penanggung (setia 0); kemandirian dari nama.
 */
import { describe, it, expect } from "vitest";
import { SENSITIVITAS_HARGA_BAWAAN, SENSITIVITAS_PRODUKTIVITAS_BAWAAN, type HasilProyeksi } from "@/modul/tanaman/hitung";
import {
  jalankanKebun,
  kebunKelayakan,
  posUji,
  siklusUji,
  trUji,
  type KebunUji,
} from "../bantu/data-kelayakan";

const pr = (x: KebunUji, setia = false): HasilProyeksi => jalankanKebun(x, setia).h.proyeksi;
const dekat = (a: number | null | undefined, b: number, tol = 1e-6) => {
  expect(a).not.toBeNull();
  expect(Math.abs((a ?? NaN) - b), `${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
};

/** AS-3 kebun bawaan: 1.000.000 ÷ (2 tahun × 3 musim). */
const AS3 = 1_000_000 / 6;
/** PR-3 Sawala bawaan: KL-2 528.800 + biaya umum musim 110.000 + AS-3. */
const PR3 = 528_800 + 110_000 + AS3;
/** PR-3 setia bawaan: KL-2 setia 585.000 + Σ Biaya Umum 100.000 ÷ 2 + AS-3. */
const PR3_SETIA = 585_000 + 50_000 + AS3;

describe("PR Sawala (kebun bawaan: KL-1 1 ha, produktivitas 10, harga proyeksi 4.000)", () => {
  const p = pr(kebunKelayakan());

  it("PR-1, PR-2: volume 10.000 kg, penerimaan 40.000.000; masukan tercatat", () => {
    expect(p.siklus_id).toBe("s1");
    expect([p.produktivitas_ton_ha, p.harga_jual_per_kg]).toEqual([10, 4000]);
    dekat(p.volume_kg, 10_000);
    dekat(p.penerimaan, 40_000_000);
  });

  it("PR-3: KL-2 + Σ maks(rencana, LB-8) per sub kategori Biaya Umum (40.000 di atas 30.000; 70.000 tanpa rencana) + AS-3", () => {
    dekat(p.biaya_umum_musim, 110_000);
    dekat(p.penyusutan, AS3);
    dekat(p.biaya_total, PR3);
  });

  it("PR-4 sampai PR-8", () => {
    dekat(p.laba, 40_000_000 - PR3);
    dekat(p.margin, (40_000_000 - PR3) / 40_000_000);
    dekat(p.rc, 40_000_000 / PR3);
    dekat(p.biaya_pokok_per_kg, PR3 / 10_000);
    dekat(p.impas_produktivitas_ton_ha, PR3 / 4000 / 1000 / 1);
  });

  it("PR-9 (dibawa, tanpa saldo rugi): Pengelola dan Pemodal masing-masing setengah PR-4", () => {
    dekat(p.bagian_pengelola, (40_000_000 - PR3) / 2);
    dekat(p.bagian_pemodal, (40_000_000 - PR3) / 2);
  });

  it("PR-10: Σ Investasi 1.000.000 ÷ bagian Pemodal", () => {
    dekat(p.balik_modal_musim, 1_000_000 / p.bagian_pemodal);
  });

  it("PR-11: daftar kosong memakai bawaan Excel; laba = KL-1 × produktivitas × 1.000 × harga − PR-3", () => {
    expect(p.sensitivitas.produktivitas).toEqual([...SENSITIVITAS_PRODUKTIVITAS_BAWAAN]);
    expect(p.sensitivitas.harga).toEqual([...SENSITIVITAS_HARGA_BAWAAN]);
    expect(p.sensitivitas.laba).toHaveLength(12);
    expect(p.sensitivitas.laba.every((r) => r.length === 5)).toBe(true);
    dekat(p.sensitivitas.laba[0][0], 1 * 4 * 1000 * 3000 - PR3);
    dekat(p.sensitivitas.laba[11][4], 1 * 25 * 1000 * 7000 - PR3);
  });

  it("PR-11: daftar dari parameter tanam", () => {
    const x = kebunKelayakan((k) => {
      k.tanaman.parameter_tanam[0].sensitivitas_produktivitas = [5, 15];
      k.tanaman.parameter_tanam[0].sensitivitas_harga = [2000];
    });
    const s = pr(x).sensitivitas;
    expect([s.produktivitas, s.harga]).toEqual([[5, 15], [2000]]);
    dekat(s.laba[1][0], 15 * 1000 * 2000 - PR3);
  });
});

describe("PR mode setia (kebun bawaan)", () => {
  const p = pr(kebunKelayakan(), true);

  it("PR-3 setia = KL-2 setia + Σ Biaya Umum ÷ n + AS-3", () => {
    dekat(p.biaya_umum_musim, 50_000);
    dekat(p.biaya_total, PR3_SETIA);
  });

  it("PR-1, PR-2, PR-4 sampai PR-8, PR-10, PR-11 memakai PR-3 setia", () => {
    dekat(p.volume_kg, 10_000);
    dekat(p.laba, 40_000_000 - PR3_SETIA);
    dekat(p.rc, 40_000_000 / PR3_SETIA);
    dekat(p.biaya_pokok_per_kg, PR3_SETIA / 10_000);
    dekat(p.impas_produktivitas_ton_ha, PR3_SETIA / 4_000_000);
    dekat(p.margin, (40_000_000 - PR3_SETIA) / 40_000_000);
    dekat(p.balik_modal_musim, 1_000_000 / p.bagian_pemodal);
    dekat(p.sensitivitas.laba[0][0], 12_000_000 - PR3_SETIA);
  });

  it("PR-9 setia: laba positif → PR-4 × porsi", () => {
    dekat(p.bagian_pengelola, (40_000_000 - PR3_SETIA) / 2);
    dekat(p.bagian_pemodal, (40_000_000 - PR3_SETIA) / 2);
  });

  it("tanpa musim penanggung: biaya umum setia 0 (IFERROR ÷ 0), bukan ÷ maks(1, n)", () => {
    const x = kebunKelayakan((k) => {
      for (const s of k.inti.siklus) s.tanggung_biaya_bersama = false;
    });
    expect(pr(x, true).biaya_umum_musim).toBe(0);
  });
});

describe("PR-9 bagian Pengelola dan Pemodal", () => {
  /** Harga proyeksi 10: PR-2 = 100.000, sehingga proyeksi rugi. */
  const rugi = (perlakuan: "dibawa" | "ditanggung_pemodal" | "dibagi_porsi") =>
    kebunKelayakan((k) => {
      k.inti.pengaturan.perlakuan_rugi = perlakuan;
      k.tanaman.parameter_tanam[0].harga_jual_proyeksi_per_kg = 10;
    });
  const L = 100_000 - PR3;

  it("proyeksi rugi, dibawa: Pengelola 0, Pemodal 0 (rugi menjadi saldo dibawa, tidak dibagi)", () => {
    const p = pr(rugi("dibawa"));
    dekat(p.laba, L);
    expect([p.bagian_pengelola, p.bagian_pemodal]).toEqual([0, 0]);
    expect(p.balik_modal_musim).toBeNull();
  });

  it("proyeksi rugi, ditanggung Pemodal: Pengelola 0, Pemodal = rugi", () => {
    const p = pr(rugi("ditanggung_pemodal"));
    expect(p.bagian_pengelola).toBe(0);
    dekat(p.bagian_pemodal, L);
    expect(p.balik_modal_musim).toBeNull();
  });

  it("proyeksi rugi, dibagi sesuai porsi: masing-masing setengah rugi", () => {
    const p = pr(rugi("dibagi_porsi"));
    dekat(p.bagian_pengelola, L / 2);
    dekat(p.bagian_pemodal, L / 2);
  });

  it("mode setia: rugi tanpa ikut menanggung → Pengelola 0, Pemodal = rugi; ikut menanggung (dibagi porsi) → rugi × porsi", () => {
    const L_SETIA = 100_000 - PR3_SETIA;
    const a = pr(rugi("ditanggung_pemodal"), true);
    expect(a.bagian_pengelola).toBe(0);
    dekat(a.bagian_pemodal, L_SETIA);
    const b = pr(rugi("dibagi_porsi"), true);
    dekat(b.bagian_pengelola, L_SETIA / 2);
    dekat(b.bagian_pemodal, L_SETIA / 2);
    // Setia tidak mengenal rugi dibawa: perlakuan "dibawa" diperlakukan seperti tidak ikut menanggung.
    const c = pr(rugi("dibawa"), true);
    expect(c.bagian_pengelola).toBe(0);
    dekat(c.bagian_pemodal, L_SETIA);
  });

  /**
   * Musim s0 (bukan penanggung) ditutup 2026-08-31 dengan BU 1.000.000 dan tanpa penjualan: saldo rugi dibawa
   * 1.000.000 (BH-8). PR-9 dibawa memakai saldo itu sebagai saldo rugi awal.
   */
  const denganRugiDibawa = (perlakuan: "dibawa" | "ditanggung_pemodal", harga: number) =>
    kebunKelayakan((k) => {
      k.inti.pengaturan.perlakuan_rugi = perlakuan;
      k.inti.siklus.unshift(
        siklusUji("s0", "produksi", 0, {
          tanggung_biaya_bersama: false,
          status: "ditutup",
          tanggal_buka: "2026-06-01",
          tanggal_tutup: "2026-08-31",
        }),
      );
      k.inti.transaksi.push(trUji("tS0", { sub_kategori_id: "sTk", siklus_id: "s0", tanggal: "2026-07-01", jumlah: 1_000_000 }));
      k.tanaman.parameter_tanam[0].harga_jual_proyeksi_per_kg = harga;
    });

  it("rugi dibawa 1.000.000 lalu tertutup laba proyeksi: dasar = PR-4 − 1.000.000, dibagi setengah", () => {
    const j = jalankanKebun(denganRugiDibawa("dibawa", 4000));
    dekat(j.inti.bagi_hasil.saldo_rugi_kini, 1_000_000);
    const p = j.h.proyeksi;
    dekat(p.laba, 40_000_000 - PR3);
    dekat(p.bagian_pengelola, (40_000_000 - PR3 - 1_000_000) / 2);
    dekat(p.bagian_pemodal, (40_000_000 - PR3 - 1_000_000) / 2);
  });

  it("rugi dibawa belum tertutup (laba proyeksi < saldo rugi): Pengelola dan Pemodal 0", () => {
    // Harga 100: PR-2 = 1.000.000; PR-4 = 1.000.000 − PR-3 > 0 tetapi < saldo rugi 1.000.000.
    const p = pr(denganRugiDibawa("dibawa", 100));
    expect(p.laba).toBeGreaterThan(0);
    expect([p.bagian_pengelola, p.bagian_pemodal]).toEqual([0, 0]);
  });

  it("saldo rugi hanya dipakai pada perlakuan dibawa", () => {
    const j = jalankanKebun(denganRugiDibawa("ditanggung_pemodal", 4000));
    expect(j.inti.bagi_hasil.saldo_rugi_kini).toBe(0);
    dekat(j.h.proyeksi.bagian_pengelola, (40_000_000 - PR3) / 2);
  });
});

describe("PR kasus tepi", () => {
  it("produktivitas kosong: volume 0, penerimaan 0, PR-5 dan PR-7 kosong; PR-3 tetap", () => {
    const p = pr(
      kebunKelayakan((k) => {
        k.tanaman.parameter_tanam[0].produktivitas_acuan_ton_ha = null;
      }),
    );
    expect(p.produktivitas_ton_ha).toBeNull();
    expect([p.volume_kg, p.penerimaan]).toEqual([0, 0]);
    expect(p.margin).toBeNull();
    expect(p.biaya_pokok_per_kg).toBeNull();
    dekat(p.biaya_total, PR3);
    dekat(p.laba, -PR3);
  });

  it("harga jual proyeksi kosong: penerimaan 0, PR-8 kosong", () => {
    const p = pr(
      kebunKelayakan((k) => {
        k.tanaman.parameter_tanam[0].harga_jual_proyeksi_per_kg = null;
      }),
    );
    expect(p.harga_jual_per_kg).toBeNull();
    expect(p.penerimaan).toBe(0);
    expect(p.impas_produktivitas_ton_ha).toBeNull();
    expect(p.rc).toBe(0);
  });

  it("luas musim 0: PR-8 kosong (pembagi KL-1)", () => {
    const p = pr(
      kebunKelayakan((k) => {
        for (const u of k.inti.unit) u.ukuran = null;
      }),
    );
    expect(p.volume_kg).toBe(0);
    expect(p.impas_produktivitas_ton_ha).toBeNull();
  });

  it("PR-3 Sawala: pos Biaya Umum bermusim Umum dan pos BU musim berjalan tidak ikut perkiraan biaya umum", () => {
    const p = pr(
      kebunKelayakan((k) => {
        k.inti.anggaran_pos.push(posUji("pUmum", { sub_kategori_id: "sOps2", siklus_id: null, cara_kuantitas: "lumpsum", jumlah: 900_000 }));
      }),
    );
    dekat(p.biaya_umum_musim, 110_000);
  });

  it("PR-3 Sawala: rencana pos belum diketahui dihitung 0, realisasinya tetap dipakai", () => {
    const p = pr(
      kebunKelayakan((k) => {
        k.inti.anggaran_pos.find((x) => x.id === "pOps")!.jumlah = null;
      }),
    );
    dekat(p.biaya_umum_musim, 30_000 + 70_000);
  });

  it("tanpa musim berjalan: biaya umum musim 0; KL-2 0; PR-3 = AS-3", () => {
    const p = pr(
      kebunKelayakan((k) => {
        k.inti.pengaturan.siklus_berjalan_id = null;
      }),
    );
    expect(p.siklus_id).toBeNull();
    expect(p.biaya_umum_musim).toBe(0);
    dekat(p.biaya_total, AS3);
    expect(p.produktivitas_ton_ha).toBeNull();
  });

  it("kemandirian dari nama", () => {
    const asli = pr(kebunKelayakan());
    const x = kebunKelayakan((k) => {
      for (const c of k.inti.kategori) c.nama = `Biaya Umum ${c.nama}`;
      for (const s of k.inti.sub_kategori) s.nama = `Investasi ${s.nama}`;
    });
    expect(pr(x)).toEqual(asli);
  });
});
