/**
 * Rotasi cadangan GFS murni (rancangan Tahap 6 §8.2 `uji/ops/rotasi.test.ts`; catatan-ops §1 langkah 8).
 */
import { describe, it, expect } from "vitest";
import { pilihSimpan, ATURAN_SIMPAN_BAWAAN } from "@/inti/akses/cadangan";

/** Stempel WIB harian 21:00 dari `mulai` sebanyak `n` hari. */
function harian(mulai: string, n: number): string[] {
  const t0 = Date.parse(`${mulai}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(t0 + i * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
    return `${d}-2100`;
  });
}

describe("pilihSimpan 7/4/12", () => {
  it("40 snapshot harian 2026-10-27..2026-12-05: 10 disimpan, 30 dilepas", () => {
    const semua = harian("2026-10-27", 40);
    expect(semua[0]).toBe("20261027-2100");
    expect(semua.at(-1)).toBe("20261205-2100");
    const simpan = pilihSimpan(semua, ATURAN_SIMPAN_BAWAAN);
    expect(simpan).toEqual([
      // bulanan: 10-31 (11-30 dan 12-05 sudah tersimpan)
      "20261031-2100",
      // mingguan ISO: 11-15 dan 11-22 (11-29 dan 12-05 sudah tersimpan)
      "20261115-2100",
      "20261122-2100",
      // harian: 11-29..12-05
      "20261129-2100",
      "20261130-2100",
      "20261201-2100",
      "20261202-2100",
      "20261203-2100",
      "20261204-2100",
      "20261205-2100",
    ]);
    expect(semua.length - simpan.length).toBe(30);
  });

  it("dua snapshot di hari yang sama: harian menyimpan yang terakhir; akhiran -2 terurut sesudah stempel dasarnya", () => {
    const s = ["20261204-1000", "20261204-2100", "20261205-2100", "20261205-2100-2"];
    expect(pilihSimpan(s, { harian: 2, mingguan: 0, bulanan: 0 })).toEqual(["20261204-2100", "20261205-2100-2"]);
  });

  it("snapshot terbaru selalu disimpan, juga dengan aturan 0/0/0", () => {
    expect(pilihSimpan(["20261201-2100", "20261202-2100"], { harian: 0, mingguan: 0, bulanan: 0 })).toEqual(["20261202-2100"]);
  });

  it("stempel yang tidak terbaca tidak pernah dilepas", () => {
    const s = ["catatan", "20261301-2100", "20261201-2100", "20261202-2100"];
    expect(pilihSimpan(s, { harian: 1, mingguan: 0, bulanan: 0 })).toEqual(["catatan", "20261301-2100", "20261202-2100"]);
  });

  it("minggu ISO melintasi tahun: 2026-12-31 (Kamis) dan 2027-01-03 (Minggu) satu minggu (2026-W53)", () => {
    const s = ["20261228-2100", "20261231-2100", "20270103-2100", "20270104-2100"];
    expect(pilihSimpan(s, { harian: 0, mingguan: 2, bulanan: 0 })).toEqual(["20270103-2100", "20270104-2100"]);
  });
});
