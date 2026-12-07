/**
 * Uji satuan keluarga SR (sorotan dan peringatan, ATURAN §16.2): SR-1 sampai SR-10 dan baris ringkasan.
 *
 * Hasil lewat hitungInti atas kebun uji kecil (uji/bantu/kebun-ringkas.ts; hariIni 2026-12-02, kiriman dana
 * 1.000.000 pada 23 November sehingga laju DO-7 = belanja ÷ 10 hari). Kasus: setiap batas ambang (dan ambang yang
 * diubah pengguna), hutang lewat jatuh tempo, talangan, laju 0 (INFO), kasbon kategori lain, baris total anggaran
 * (mode setia), kemasan tanpa isi, enam bahan pertama (mode setia), lahan belum mulai, kegiatan berstatus rencana,
 * nilai kosong pada transaksi (keputusan C1), neraca tidak seimbang, INFO tidak dihitung di ringkasan.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungSorotan,
  teksRingkasanSorotan,
  type DataHitung,
  type HasilHitungInti,
  type KodeSorotan,
  type Sorotan,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { hitungInti } from "@/inti/hitung";
import { alasanBelumLengkap } from "@/inti/hitung/transaksi";
import { REFERENSI_TINJAU, txTinjau, type TxTinjau } from "../bantu/data-tinjau";
import { kebunRingkas, hitungKebun, tx, hutang, kegiatan, bahan, pos } from "../bantu/kebun-ringkas";

function sr(h: HasilHitungInti, kode: KodeSorotan): Sorotan {
  const s = h.sorotan.sorotan.find((x) => x.kode === kode);
  if (!s) throw new Error(`${kode} tidak ada`);
  return s;
}

function statusDari(d: DataHitung, kode: KodeSorotan, setia = false): Sorotan["status"] {
  return sr(hitungKebun(d, setia), kode).status;
}

/** Belanja dari dana operasional sebesar `belanja` (laju = belanja ÷ 10 hari). */
function denganBelanja(belanja: number): DataHitung {
  return kebunRingkas({ transaksi: belanja > 0 ? [tx({ id: "do-belanja", jumlah: belanja, sumber_dana: "dana_operasional" })] : [] });
}

/**
 * Kebun yang semua indikatornya aman: belanja 200.000 dari dana operasional (laju 20.000/hari, sisa 800.000),
 * rencana Saprodi 200.000 terealisasi tepat, kegiatan hari ini tanpa pekerja harian, tanpa hutang dan bahan.
 */
function kebunAman(): DataHitung {
  return kebunRingkas({
    transaksi: [tx({ id: "bu", sub_kategori_id: "sub-sapro", jumlah: 200_000, sumber_dana: "dana_operasional" })],
    anggaran_pos: [pos({ id: "pos-sapro", sub_kategori_id: "sub-sapro", jumlah: 200_000 })],
    kegiatan: [kegiatan({ pekerja_harian: false })],
  });
}

describe("SR: urutan dan ringkasan", () => {
  it("SR-1 sampai SR-10 berurutan; kebun aman memberi semua OK dan 'Semua indikator aman'", () => {
    const h = hitungKebun(kebunAman());
    expect(h.sorotan.sorotan.map((s) => s.kode)).toEqual(["SR-1", "SR-2", "SR-3", "SR-4", "SR-5", "SR-6", "SR-7", "SR-8", "SR-9", "SR-10"]);
    expect(h.sorotan.sorotan.filter((s) => s.status !== "ok").map((s) => `${s.kode} ${s.status}`)).toEqual([]);
    expect(h.sorotan.ringkasan).toEqual({ kritis: 0, perhatian: 0 });
    expect(teksRingkasanSorotan(h.sorotan.ringkasan)).toBe("Semua indikator aman");
    expect(teksRingkasanSorotan(h.sorotan.ringkasan, "excel")).toBe("✓ Semua indikator aman");
  });

  it("INFO (SR-2 tanpa kiriman) tidak dihitung di ringkasan", () => {
    const d = kebunAman();
    d.dana_operasional = [];
    d.transaksi = [tx({ id: "bu", sub_kategori_id: "sub-sapro", jumlah: 200_000 })];
    const h = hitungKebun(d);
    expect(sr(h, "SR-2").status).toBe("info");
    expect(h.sorotan.ringkasan).toEqual({ kritis: 0, perhatian: 0 });
  });

  it("ringkasan menghitung KRITIS dan PERHATIAN; teks Sawala dan Excel", () => {
    const d = kebunAman();
    d.hutang = [hutang({ id: "h1", jatuh_tempo: "2026-11-30" })]; // SR-1 KRITIS; masuk DN-1, jadi SR-9 PERHATIAN
    d.masukan_modul = { keikutsertaan: null, unit_belum_mulai: ["A"] }; // SR-7 PERHATIAN
    const h = hitungKebun(d);
    expect(h.sorotan.sorotan.filter((s) => s.status !== "ok").map((s) => `${s.kode} ${s.status}`)).toEqual([
      "SR-1 kritis",
      "SR-7 perhatian",
      "SR-9 perhatian",
    ]);
    expect(h.sorotan.ringkasan).toEqual({ kritis: 1, perhatian: 2 });
    expect(teksRingkasanSorotan(h.sorotan.ringkasan)).toBe("1 hal kritis dan 2 hal perlu perhatian");
    expect(teksRingkasanSorotan({ kritis: 2, perhatian: 0 })).toBe("2 hal kritis");
    expect(teksRingkasanSorotan(h.sorotan.ringkasan, "excel")).toBe("⚠ 1 hal KRITIS dan 2 hal PERHATIAN, lihat Sorotan & Peringatan");
    expect(teksRingkasanSorotan({ kritis: 0, perhatian: 6 })).toBe("6 hal perlu perhatian");
  });
});

describe("SR-1: hutang jatuh tempo terdekat", () => {
  const dengan = (jatuh_tempo: string | null, o: Partial<Parameters<typeof hutang>[0]> = {}) =>
    kebunRingkas({ hutang: [hutang({ id: "h1", jatuh_tempo, ...o })] });

  it("lewat jatuh tempo KRITIS dengan hari negatif; batas 7 dan 30 hari termasuk", () => {
    const lewat = sr(hitungKebun(dengan("2026-11-25")), "SR-1");
    expect(lewat).toMatchObject({ status: "kritis", nilai: 1_000_000, pendukung: "2026-11-25", rincian: ["h1"], hitungan: { hari: -7 } });
    expect(statusDari(dengan("2026-12-09"), "SR-1")).toBe("kritis");
    expect(statusDari(dengan("2026-12-10"), "SR-1")).toBe("perhatian");
    expect(statusDari(dengan("2027-01-01"), "SR-1")).toBe("perhatian");
    expect(statusDari(dengan("2027-01-02"), "SR-1")).toBe("ok");
  });

  it("tanpa hutang berjatuh tempo: OK, nilai 0; hutang lunas (sisa 0) diabaikan", () => {
    expect(sr(hitungKebun(dengan(null)), "SR-1")).toMatchObject({ status: "ok", nilai: 0, pendukung: null });
    expect(sr(hitungKebun(dengan("2026-11-25", { jumlah_awal: 0 })), "SR-1")).toMatchObject({ status: "ok", pendukung: null });
  });

  it("nilai = Σ sisa semua hutang yang jatuh tempo pada tanggal terdekat", () => {
    const d = kebunRingkas({
      hutang: [
        hutang({ id: "h1", jatuh_tempo: "2026-12-20", jumlah_awal: 300_000 }),
        hutang({ id: "h2", jatuh_tempo: "2026-12-20", jumlah_awal: 200_000 }),
        hutang({ id: "h3", jatuh_tempo: "2026-12-25", jumlah_awal: 900_000 }),
      ],
    });
    expect(sr(hitungKebun(d), "SR-1")).toMatchObject({ status: "perhatian", nilai: 500_000, rincian: ["h1", "h2"], hitungan: { hari: 18 } });
  });

  it("ambang dari pengaturan usaha", () => {
    const d = dengan("2026-12-09");
    d.pengaturan.ambang_sorotan = { ...d.pengaturan.ambang_sorotan, hutang_kritis_hari: 2, hutang_perhatian_hari: 5 };
    expect(statusDari(d, "SR-1")).toBe("ok");
    d.pengaturan.ambang_sorotan.hutang_perhatian_hari = 7;
    expect(statusDari(d, "SR-1")).toBe("perhatian");
  });
});

describe("SR-2: sisa dana operasional", () => {
  it("talangan KRITIS; laju 0 INFO; sisa < 3 × laju KRITIS; < 7 × laju PERHATIAN; selain itu OK", () => {
    expect(statusDari(denganBelanja(1_200_000), "SR-2")).toBe("kritis");
    expect(statusDari(denganBelanja(0), "SR-2")).toBe("info");
    expect(statusDari(denganBelanja(900_000), "SR-2")).toBe("kritis"); // sisa 100.000 < 270.000
    expect(statusDari(denganBelanja(600_000), "SR-2")).toBe("perhatian"); // 400.000 < 420.000
    expect(statusDari(denganBelanja(500_000), "SR-2")).toBe("ok"); // 500.000 ≥ 350.000
  });

  it("nilai = DO-5 (negatif saat talangan), pendukung = DO-9, hitungan laju dan talangan", () => {
    const h = hitungKebun(denganBelanja(1_200_000));
    expect(sr(h, "SR-2")).toMatchObject({ nilai: -200_000, pendukung: 1, hitungan: { talangan: 200_000 } });
    const s = sr(hitungKebun(denganBelanja(600_000)), "SR-2");
    expect(s.nilai).toBe(400_000);
    expect(s.pendukung).toBeCloseTo(0.6, 12);
    expect(s.hitungan.laju_per_hari).toBeCloseTo(60_000, 9);
  });

  it("tanpa kiriman sama sekali: INFO; pendukung kosong di Sawala, 0 di mode setia (IFERROR Excel)", () => {
    const d = kebunRingkas({ dana_operasional: [] });
    expect(sr(hitungKebun(d), "SR-2")).toMatchObject({ status: "info", pendukung: null });
    expect(sr(hitungKebun(d, true), "SR-2")).toMatchObject({ status: "info", pendukung: 0 });
  });

  it("ambang dari pengaturan usaha", () => {
    const d = denganBelanja(600_000);
    d.pengaturan.ambang_sorotan = { ...d.pengaturan.ambang_sorotan, dana_kritis_kali_laju: 7, dana_perhatian_kali_laju: 10 };
    expect(statusDari(d, "SR-2")).toBe("kritis");
  });
});

describe("SR-3, SR-4: upah dan kasbon", () => {
  it("SR-3 PERHATIAN bila TK-7 > 0; nilai TK-8, pendukung TK-7", () => {
    const d = kebunRingkas({ kegiatan: [kegiatan({ jumlah_pekerja: 2 })] });
    expect(sr(hitungKebun(d), "SR-3")).toMatchObject({ status: "perhatian", nilai: 200_000, pendukung: 2 });
    d.transaksi = [tx({ id: "upah", sub_kategori_id: "sub-tk", satuan_id: "sat-hok", kuantitas: 2, jumlah: 200_000, tanggal: "2026-12-02" })];
    expect(sr(hitungKebun(d), "SR-3")).toMatchObject({ status: "ok", nilai: 0, pendukung: 0 });
  });

  it("SR-4 PERHATIAN untuk kasbon kategori berperan tenaga kerja; kasbon kategori lain diabaikan", () => {
    const d = kebunRingkas({
      transaksi: [
        tx({ id: "kb1", sub_kategori_id: "sub-tk", status: "kasbon", jumlah: 150_000 }),
        tx({ id: "kb-lain", sub_kategori_id: "sub-sapro", status: "kasbon", jumlah: 999_000 }),
      ],
    });
    expect(sr(hitungKebun(d), "SR-4")).toMatchObject({ status: "perhatian", nilai: 150_000, pendukung: 1, rincian: ["kb1"] });
    d.transaksi = d.transaksi.filter((t) => t.id !== "kb1");
    expect(sr(hitungKebun(d), "SR-4")).toMatchObject({ status: "ok", nilai: 0, pendukung: 0, rincian: [] });
  });
});

describe("SR-5: realisasi dibanding rencana", () => {
  // Rencana bawaan: Tenaga Kerja 2.000.000, Saprodi 1.000.000.
  it("KRITIS bila total realisasi > total rencana", () => {
    const d = kebunRingkas({ transaksi: [tx({ sub_kategori_id: "sub-sapro", jumlah: 3_500_000 })] });
    const s = sr(hitungKebun(d), "SR-5");
    expect(s).toMatchObject({ status: "kritis", nilai: 3_500_000, hitungan: { melebihi: 1 } });
    expect(s.pendukung).toBeCloseTo(3_500_000 / 3_000_000, 12);
  });

  it("PERHATIAN untuk sub kategori melebihi, tidak dianggarkan, atau pos rencana belum diketahui", () => {
    const melebihi = kebunRingkas({ transaksi: [tx({ sub_kategori_id: "sub-sapro", jumlah: 1_200_000 })] });
    expect(sr(hitungKebun(melebihi), "SR-5")).toMatchObject({
      status: "perhatian",
      rincian: ["sub-sapro"],
      hitungan: { melebihi: 1, tidak_dianggarkan: 0, pos_belum_diketahui: 0 },
    });
    const tidak = kebunRingkas({ transaksi: [tx({ sub_kategori_id: "sub-umum", siklus_id: null, jumlah: 50_000 })] });
    expect(sr(hitungKebun(tidak), "SR-5")).toMatchObject({ status: "perhatian", rincian: ["sub-umum"], hitungan: { tidak_dianggarkan: 1 } });
    const belum = kebunRingkas({ anggaran_pos: [pos({ id: "pos-x", jumlah: null })] });
    expect(sr(hitungKebun(belum), "SR-5")).toMatchObject({ status: "perhatian", hitungan: { pos_belum_diketahui: 1 } });
    expect(statusDari(kebunRingkas(), "SR-5")).toBe("ok");
  });

  it("Kasbon Pengelola berstatus Piutang tidak disorot", () => {
    const d = kebunRingkas({ transaksi: [tx({ sub_kategori_id: "sub-piutang", siklus_id: null, jumlah: 50_000 })] });
    expect(sr(hitungKebun(d), "SR-5")).toMatchObject({ status: "ok", rincian: [] });
  });

  it("mode setia: baris total ikut dihitung COUNTIFS Excel (tanpa rencana sama sekali: tidak dianggarkan 2, Sawala 1)", () => {
    const d = kebunRingkas({ anggaran_pos: [], transaksi: [tx({ sub_kategori_id: "sub-sapro", jumlah: 100_000 })] });
    expect(sr(hitungKebun(d, false), "SR-5")).toMatchObject({ status: "kritis", hitungan: { tidak_dianggarkan: 1 } });
    expect(sr(hitungKebun(d, true), "SR-5")).toMatchObject({ status: "kritis", hitungan: { tidak_dianggarkan: 2 } });
  });

  it("mode setia: baris total berstatus Melebihi ikut dihitung (melebihi 2, Sawala 1)", () => {
    const d = kebunRingkas({ transaksi: [tx({ sub_kategori_id: "sub-sapro", jumlah: 3_500_000 })] });
    expect(sr(hitungKebun(d, false), "SR-5")).toMatchObject({ status: "kritis", hitungan: { melebihi: 1 } });
    expect(sr(hitungKebun(d, true), "SR-5")).toMatchObject({ status: "kritis", hitungan: { melebihi: 2 } });
  });
});

describe("SR-6: stok saprodi", () => {
  /** b1..b7: stok awal; pemakaian 15 untuk b-minus. */
  function kebunStok(daftar: { id: string; stok_awal: number; kemasan?: boolean }[]): DataHitung {
    const d = kebunRingkas({
      bahan: daftar.map((b, i) =>
        bahan({ id: b.id, urutan: i + 1, stok_awal: b.stok_awal, kemasan_beli_id: b.kemasan ? "sat-kemasan" : null }),
      ),
      kegiatan: [kegiatan({ id: "g-pakai", pekerja_harian: false })],
      pemakaian_bahan: daftar.filter((b) => b.id === "b-minus").map((b) => ({ id: "pb1", kegiatan_id: "g-pakai", bahan_id: b.id, jumlah: 15 })),
      transaksi: daftar
        .filter((b) => b.kemasan)
        .map((b) => tx({ id: `beli-${b.id}`, bahan_id: b.id, satuan_beli: "kemasan", satuan_id: "sat-kemasan", kuantitas: 2 })),
    });
    return d;
  }

  it("Minus KRITIS; Menipis PERHATIAN; nilai = bahan disorot, pendukung = belum dibeli", () => {
    const minus = sr(hitungKebun(kebunStok([{ id: "b-minus", stok_awal: 10 }, { id: "b-aman", stok_awal: 100 }])), "SR-6");
    expect(minus).toMatchObject({ status: "kritis", nilai: 1, pendukung: 0, rincian: ["b-minus"], hitungan: { minus: 1 } });
    const tipis = sr(hitungKebun(kebunStok([{ id: "b-tipis", stok_awal: 4 }, { id: "b-nol", stok_awal: 0 }])), "SR-6");
    expect(tipis).toMatchObject({ status: "perhatian", nilai: 1, pendukung: 1, rincian: ["b-tipis"] });
    expect(statusDari(kebunStok([{ id: "b-aman", stok_awal: 100 }]), "SR-6")).toBe("ok");
  });

  it("kemasan tanpa isi: Sawala PERHATIAN (ATURAN 19 no. 1), mode setia OK", () => {
    const d = kebunStok([{ id: "b-kemasan", stok_awal: 0, kemasan: true }]);
    expect(sr(hitungKebun(d, false), "SR-6")).toMatchObject({ status: "perhatian", rincian: ["b-kemasan"], hitungan: { isi_kemasan_kosong: 1 } });
    expect(sr(hitungKebun(d, true), "SR-6")).toMatchObject({ status: "ok", nilai: 0, rincian: [] });
  });

  it("mode setia memantau 6 bahan pertama saja; Sawala semua bahan", () => {
    const enam = Array.from({ length: 6 }, (_, i) => ({ id: `b${i + 1}`, stok_awal: 100 }));
    const d = kebunStok([...enam, { id: "b-tipis", stok_awal: 3 }]);
    expect(sr(hitungKebun(d, true), "SR-6").status).toBe("ok");
    expect(sr(hitungKebun(d, false), "SR-6")).toMatchObject({ status: "perhatian", rincian: ["b-tipis"] });
  });
});

describe("SR-7: lahan aktif tanpa tanggal tanam", () => {
  it("masukan modul null: OK; daftar lahan belum mulai: PERHATIAN dengan id-nya; pendukung = lahan aktif", () => {
    expect(sr(hitungKebun(kebunRingkas()), "SR-7")).toMatchObject({ status: "ok", nilai: 0, pendukung: 2, rincian: [] });
    const d = kebunRingkas({ masukan_modul: { keikutsertaan: null, unit_belum_mulai: ["A", "B"] } });
    expect(sr(hitungKebun(d), "SR-7")).toMatchObject({ status: "perhatian", nilai: 2, pendukung: 2, rincian: ["A", "B"] });
    const kosong = kebunRingkas({ masukan_modul: { keikutsertaan: null, unit_belum_mulai: [] } });
    expect(statusDari(kosong, "SR-7")).toBe("ok");
  });
});

describe("SR-8: update harian terakhir", () => {
  const pada = (tanggal: string, status: "selesai" | "rencana" = "selesai") =>
    kebunRingkas({ kegiatan: [kegiatan({ tanggal: "2026-11-01", pekerja_harian: false }), kegiatan({ tanggal, status, pekerja_harian: false })] });

  it("belum ada catatan: PERHATIAN tanpa nilai", () => {
    expect(sr(hitungKebun(kebunRingkas()), "SR-8")).toMatchObject({ status: "perhatian", nilai: null, pendukung: null });
  });

  it("0 dan 1 hari OK; 2 dan 3 hari PERHATIAN; lebih dari 3 hari KRITIS", () => {
    expect(sr(hitungKebun(pada("2026-12-02")), "SR-8")).toMatchObject({ status: "ok", nilai: 0, pendukung: "2026-12-02" });
    expect(statusDari(pada("2026-12-01"), "SR-8")).toBe("ok");
    expect(statusDari(pada("2026-11-30"), "SR-8")).toBe("perhatian");
    expect(statusDari(pada("2026-11-29"), "SR-8")).toBe("perhatian");
    expect(sr(hitungKebun(pada("2026-11-28")), "SR-8")).toMatchObject({ status: "kritis", nilai: 4 });
  });

  it("kegiatan berstatus rencana tidak dihitung", () => {
    expect(sr(hitungKebun(pada("2026-12-02", "rencana")), "SR-8")).toMatchObject({ status: "kritis", pendukung: "2026-11-01" });
  });

  it("ambang dari pengaturan usaha", () => {
    const d = pada("2026-11-28");
    d.pengaturan.ambang_sorotan = { ...d.pengaturan.ambang_sorotan, update_perhatian_hari: 3, update_kritis_hari: 7 };
    expect(statusDari(d, "SR-8")).toBe("perhatian");
  });
});

describe("SR-9: dana yang perlu disiapkan Pemodal", () => {
  it("PERHATIAN bila DN-6 > 0; nilai DN-6, pendukung DN-1", () => {
    const h = hitungKebun(kebunRingkas({ hutang: [hutang({ id: "h1", jatuh_tempo: "2026-12-20", jumlah_awal: 400_000 })] }));
    expect(sr(h, "SR-9")).toMatchObject({ status: "perhatian", nilai: h.kebutuhan_dana.perlu_disiapkan, pendukung: 400_000 });
    expect(h.kebutuhan_dana.perlu_disiapkan).toBeGreaterThan(0);
    expect(sr(hitungKebun(kebunAman()), "SR-9")).toMatchObject({ status: "ok", nilai: 0, pendukung: 0 });
  });
});

describe("SR-10: kualitas data", () => {
  it("kontrol data CEK: KRITIS, pendukung = banyaknya CEK", () => {
    const d = kebunAman();
    d.transaksi.push(tx({ id: "asing", sub_kategori_id: "sub-hilang", jumlah: 70_000 }));
    const h = hitungKebun(d);
    const cek = h.kontrol.kontrol.filter((r) => r.status === "cek").length;
    expect(cek).toBeGreaterThan(0);
    expect(sr(h, "SR-10")).toMatchObject({ status: "kritis", pendukung: cek, hitungan: { kontrol_cek: cek } });
  });

  it("neraca tidak seimbang: KRITIS walau semua kontrol OK", () => {
    const d = kebunAman();
    const h = hitungKebun(d);
    const k = buatKonteksHitung(d, opsiUji());
    const s = hitungSorotan(k, { ...h, neraca: { ...h.neraca, status: "selisih" } });
    expect(s.sorotan[9].status).toBe("kritis");
  });

  it("nilai transaksi belum diketahui: PERHATIAN di Sawala dan mode setia", () => {
    const d = kebunAman();
    d.transaksi.push(tx({ id: "kosong", jumlah: null, kuantitas: null }));
    for (const setia of [false, true]) {
      expect(sr(hitungKebun(d, setia), "SR-10")).toMatchObject({ status: "perhatian", nilai: 1, rincian: ["kosong"] });
    }
  });

  it("kuantitas tanpa satuan (keputusan C1): Sawala PERHATIAN, mode setia OK (bukan sel '?')", () => {
    const d = kebunAman();
    d.transaksi.push(tx({ id: "tanpa-satuan", kuantitas: 5, harga_satuan: 1000, jumlah: null, satuan_id: null }));
    expect(sr(hitungKebun(d, false), "SR-10")).toMatchObject({ status: "perhatian", nilai: 1, rincian: ["tanpa-satuan"] });
    expect(sr(hitungKebun(d, true), "SR-10")).toMatchObject({ status: "ok", nilai: 0, rincian: [] });
  });

  it("lahan belum ditentukan dan nilai kosong: Sawala satu transaksi, mode setia dua sel '?'", () => {
    const d = kebunAman();
    d.transaksi.push(tx({ id: "dua", lingkup_unit: "belum", jumlah: null }));
    expect(sr(hitungKebun(d, false), "SR-10")).toMatchObject({ status: "perhatian", nilai: 1, rincian: ["dua"] });
    expect(sr(hitungKebun(d, true), "SR-10")).toMatchObject({ status: "perhatian", nilai: 2, rincian: ["dua"] });
  });

  it("data bersih: OK", () => {
    expect(sr(hitungKebun(kebunAman()), "SR-10")).toMatchObject({ status: "ok", nilai: 0, pendukung: 0 });
  });
});

// Dari uji/tinjau/kode.test.ts (cacat 5), dikoreksi: temuan itu bertentangan dengan acuan ATURAN 18.10/18.11.
describe("SR-10 Sawala: jumlah kosong menurut keputusan C1 = jumlah yang belum diketahui sesudah TX-1", () => {
  const sr10 = (t: Partial<TxTinjau>) =>
    sr(hitungInti(dataHitungUji({ ...REFERENSI_TINJAU, transaksi: [txTinjau({ id: "t1", ...t })] }), opsiUji()), "SR-10");

  it("jumlah kosong dengan kuantitas × harga terisi sudah diketahui (TX-1): OK", () => {
    // Workbook acuan punya banyak baris seperti ini (kolom K Excel = rumus kuantitas × harga) dan ATURAN 18.10 dengan
    // andaian 18.11 memberi SR-10 OK, sehingga "jumlah kosong" pada C1 tidak menghitung baris ini.
    expect(sr10({ jumlah: null, kuantitas: 2, harga_satuan: 1000, satuan_id: "sat-l" })).toMatchObject({
      status: "ok",
      hitungan: { nilai_belum_diketahui: 0 },
    });
  });

  it("jumlah kosong tanpa harga: belum diketahui → PERHATIAN", () => {
    expect(sr10({ jumlah: null, kuantitas: 2, harga_satuan: null, satuan_id: "sat-l" })).toMatchObject({
      status: "perhatian",
      hitungan: { nilai_belum_diketahui: 1 },
      rincian: ["t1"],
    });
  });
});

// Rancangan Tahap 3 D-17: SR-10 Sawala memakai alasanBelumLengkap (satu definisi dengan Lengkapi L-1..L-4 dan SQL).
describe("SR-10 Sawala = transaksi dengan alasanBelumLengkap tidak kosong", () => {
  it("nilai dan rincian sama dengan saringan alasanBelumLengkap atas indeks; mode setia tetap menghitung sel", () => {
    const d = kebunAman();
    d.transaksi.push(
      tx({ id: "a-jumlah", jumlah: null, kuantitas: null }),
      tx({ id: "a-sub", sub_kategori_id: null, jumlah: 1_000 }),
      tx({ id: "a-lahan", lingkup_unit: "belum", jumlah: 1_000 }),
      tx({ id: "a-satuan", jumlah: 1_000, kuantitas: 2, satuan_id: null }),
      tx({ id: "a-dua", lingkup_unit: "belum", jumlah: null, kuantitas: null }),
      tx({ id: "a-tx1", jumlah: null, kuantitas: 2, harga_satuan: 500, satuan_id: "sat-x" }),
    );
    const k = buatKonteksHitung(d, opsiUji());
    const harap = k.ix.transaksi.filter((t) => alasanBelumLengkap(t).length > 0).map((t) => t.id);
    expect(harap).toEqual(["a-jumlah", "a-sub", "a-lahan", "a-satuan", "a-dua"]);
    const s = sr(hitungKebun(d), "SR-10");
    expect(s.rincian).toEqual(harap);
    expect(s).toMatchObject({ nilai: 5, hitungan: { nilai_belum_diketahui: 5 } });
    // Mode setia: sel "?" (lahan 'belum' + nilai tak diketahui), tidak berubah oleh fungsi ini.
    expect(sr(hitungKebun(d, true), "SR-10")).toMatchObject({ nilai: 4 });
  });
});
