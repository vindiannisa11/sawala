/**
 * Aturan murni kunci kegiatan per lahan (rancangan Tahap 6 D-28; slice F0). F0 memberi himpunan lahan null di semua
 * pemanggil (perilaku sama dengan kunci tanggal); kasus himpunan terisi menguji aturan yang akan dipakai slice LP.
 */
import { describe, it, expect } from "vitest";
import { kegiatanDalamJendela, lahanDalamCakupan, type JendelaKegiatan } from "@/inti/catat/bersama/kunci-kegiatan";
import { unitDicakupTutup } from "@/inti/catat/tutup/periksa";

type DataCakupan = Parameters<typeof unitDicakupTutup>[0];
import { alasanTerkunci, jendelaKegiatanKunci, KONTEKS_KUNCI_KOSONG, PESAN_TERKUNCI, type KonteksKunci } from "@/inti/catat/bersama/kunci-musim";

const MT1: JendelaKegiatan = { buka: "2026-11-01", tutup: "2026-11-30", unit: null };

describe("kegiatanDalamJendela", () => {
  it("himpunan null: kunci menurut tanggal saja (batas termasuk)", () => {
    expect(kegiatanDalamJendela({ tanggal: "2026-11-01", unit_id: "A" }, [MT1])).toBe(true);
    expect(kegiatanDalamJendela({ tanggal: "2026-11-30", unit_id: null }, [MT1])).toBe(true);
    expect(kegiatanDalamJendela({ tanggal: "2026-12-01", unit_id: "A" }, [MT1])).toBe(false);
    expect(kegiatanDalamJendela({ tanggal: null, unit_id: "A" }, [MT1])).toBe(false);
    expect(kegiatanDalamJendela({ tanggal: "2026-11-15" }, [])).toBe(false);
  });

  it("himpunan terisi: lahan di dalam terkunci, lahan lain bebas, kegiatan tanpa lahan tetap terkunci", () => {
    const j = [{ ...MT1, unit: new Set(["A"]) }];
    expect(kegiatanDalamJendela({ tanggal: "2026-11-20", unit_id: "A" }, j)).toBe(true);
    expect(kegiatanDalamJendela({ tanggal: "2026-11-20", unit_id: "B" }, j)).toBe(false);
    expect(kegiatanDalamJendela({ tanggal: "2026-11-20", unit_id: null }, j)).toBe(true);
  });
});

describe("kunci musim memakai aturan yang sama", () => {
  const ctx: KonteksKunci = {
    ...KONTEKS_KUNCI_KOSONG,
    siklus: new Map([["m1", { id: "m1", jenis: "produksi", status: "ditutup", tanggal_buka: "2026-11-01", tanggal_tutup: "2026-11-30" }]]),
    tutup: new Map(),
    dicakup: new Set(),
  };

  it("tanpa himpunan lahan (F0): sama dengan kunci tanggal, unit_id tidak berpengaruh", () => {
    expect(jendelaKegiatanKunci(ctx)).toEqual([{ buka: "2026-11-01", tutup: "2026-11-30", unit: null }]);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-11-20", unit_id: "B" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-11-20" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-12-01", unit_id: "B" }, ctx)).toBeNull();
  });

  it("dengan himpunan lahan per musim: lahan lain bebas", () => {
    const perLahan: KonteksKunci = { ...ctx, unit: new Map([["m1", new Set(["A"])]]) };
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-11-20", unit_id: "A" }, perLahan)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-11-20", unit_id: "B" }, perLahan)).toBeNull();
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-11-20", unit_id: null }, perLahan)).toBe(PESAN_TERKUNCI);
  });
});

// Perbaikan tinjauan Tahap 6 (temuan 12): tautan S-5 ke Buku › Kegiatan (`cakupan=<musim>`) menyaring dengan aturan yang
// sama dengan hitungan S-5, jadi jumlah daftar = hitungan.
describe("saringan cakupan Buku › Kegiatan = hitungan S-5", () => {
  it("MT1 ikut {A}: 1 rencana di A, 2 di B, 1 tanpa lahan → S-5 dan daftar sama-sama 2", () => {
    const data = { masukan_modul: { keikutsertaan: [{ siklus_id: "mt1", unit_id: "A" }] } } as unknown as DataCakupan;
    const unit = unitDicakupTutup(data, "mt1");
    const himpunan = unit ? new Set(unit) : null;
    const [buka, T] = ["2026-11-01", "2026-11-30"];
    const rencana = [
      { tanggal: "2026-11-10", unit_id: "A" },
      { tanggal: "2026-11-11", unit_id: "B" },
      { tanggal: "2026-11-12", unit_id: "B" },
      { tanggal: "2026-11-13", unit_id: null },
      { tanggal: "2026-12-02", unit_id: "A" },
    ];
    const s5 = rencana.filter((g) => kegiatanDalamJendela(g, [{ buka, tutup: T, unit: himpunan }])).length;
    const daftar = rencana.filter((g) => g.tanggal >= buka && g.tanggal <= T && lahanDalamCakupan(g.unit_id, himpunan)).length;
    expect([s5, daftar]).toEqual([2, 2]);
    // Tanpa keikutsertaan: tanpa saringan lahan di kedua sisi.
    expect(unitDicakupTutup({ masukan_modul: { keikutsertaan: [] } } as unknown as DataCakupan, "mt1")).toBeNull();
    expect(lahanDalamCakupan("B", null)).toBe(true);
  });
});
