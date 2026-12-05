/**
 * Tanggal WIB tidak bergantung pada zona waktu server (rancangan Tahap 6 §7.1, catatan-ops §4.5 / T15). `process.env.TZ`
 * tidak bisa diganti di tengah proses, jadi batas tanggal diuji lewat nilai saat yang dipilih: 16:59Z dan 17:00Z
 * (= 23:59 dan 00:00 WIB), 17:30Z. Butuh Node dengan ICU penuh (build resmi).
 */
import { describe, it, expect } from "vitest";
import { tanggalWib, stempelWib, saatCetakWib } from "@/inti/waktu";

describe("WIB lepas dari zona server", () => {
  it("batas tanggal di 17:00Z", () => {
    expect(tanggalWib(new Date("2026-12-05T16:59:59Z"))).toBe("2026-12-05");
    expect(tanggalWib(new Date("2026-12-05T17:00:00Z"))).toBe("2026-12-06");
    expect(tanggalWib(new Date("2026-12-05T17:30:00Z"))).toBe("2026-12-06");
    expect(tanggalWib(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
  });

  it("stempel cadangan memakai jam WIB (21:00 WIB = 14:00Z)", () => {
    expect(stempelWib(new Date("2026-12-05T14:00:00Z"))).toBe("20261205-2100");
    expect(stempelWib(new Date("2026-12-05T16:59:00Z"))).toBe("20261205-2359");
    expect(stempelWib(new Date("2026-12-05T17:00:00Z"))).toBe("20261206-0000");
  });

  it("ICU penuh: nama bulan Indonesia tersedia", () => {
    expect(saatCetakWib(new Date("2026-12-05T07:05:00Z"))).toBe("5 Desember 2026 14.05 WIB");
  });
});
