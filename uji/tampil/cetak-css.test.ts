/**
 * Primitif cetak (rancangan Tahap 6 D-23, §8.6; slice F0).
 *
 * - `src/app/globals.css`: ada `@media print`, `@page`, `@page lebar`; `print-color-adjust: exact` hanya pada
 *   `[data-tanda]`, `[data-jalur]`, `[data-cetak-warna]`; tidak ada aturan cetak yang menyasar `.hidden`, `[hidden]`,
 *   atau `[aria-hidden]` (gerbang data di server, CSS tidak boleh memunculkan yang tersembunyi); html/body tanpa
 *   `print-color-adjust`.
 * - `saatCetakWib`, `stempelWib`: zona WIB walau proses berjalan di zona lain.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { saatCetakWib, stempelWib } from "@/inti/waktu";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Isi blok `@media print { … }` (kurung berpasangan). */
function blokCetak(teks: string): string {
  const awal = teks.indexOf("@media print");
  if (awal < 0) return "";
  const buka = teks.indexOf("{", awal);
  let dalam = 0;
  for (let i = buka; i < teks.length; i++) {
    if (teks[i] === "{") dalam++;
    else if (teks[i] === "}" && --dalam === 0) return teks.slice(buka + 1, i);
  }
  return "";
}

/** Aturan dalam blok: [pemilih, deklarasi]. */
function aturan(blok: string): [string, string][] {
  const hasil: [string, string][] = [];
  const pola = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = pola.exec(blok); m; m = pola.exec(blok)) hasil.push([m[1].trim(), m[2].trim()]);
  return hasil;
}

describe("globals.css cetak", () => {
  const blok = blokCetak(css);
  const semua = aturan(blok);

  it("memuat @media print, @page, dan @page lebar", () => {
    expect(blok.length).toBeGreaterThan(0);
    expect(css).toMatch(/@page\s*\{/);
    expect(css).toMatch(/@page\s+lebar\s*\{/);
    expect(blok).toMatch(/\.cetak-lebar\s*\{\s*page:\s*lebar/);
  });

  it("print-color-adjust: exact hanya pada tanda, jalur, dan data-cetak-warna", () => {
    const dengan = semua.filter(([, d]) => /print-color-adjust/.test(d));
    expect(dengan.length).toBe(1);
    const pemilih = dengan[0][0].split(",").map((s) => s.trim()).sort();
    expect(pemilih).toEqual(["[data-cetak-warna]", "[data-jalur]", "[data-tanda]"]);
    expect(dengan[0][1]).toMatch(/(^|[^-])print-color-adjust:\s*exact/);
    // Di luar blok cetak pun tidak ada print-color-adjust lain.
    expect(css.match(/(^|[^-])print-color-adjust/g)?.length).toBe(1);
  });

  it("tidak ada aturan cetak yang menyasar .hidden, [hidden], atau [aria-hidden]", () => {
    for (const [p] of semua) {
      expect(p).not.toMatch(/\.hidden\b/);
      expect(p).not.toMatch(/\[hidden\]/);
      expect(p).not.toMatch(/\[aria-hidden/);
    }
  });

  it("html dan body tanpa print-color-adjust", () => {
    for (const [p, d] of semua) {
      if (/(^|,)\s*(html|body)\s*(,|$)/.test(p)) expect(d).not.toMatch(/color-adjust/);
    }
  });

  it("kontrol dan kerangka disembunyikan saat cetak", () => {
    const sembunyi = semua.find(([, d]) => /display:\s*none\s*!important/.test(d));
    expect(sembunyi?.[0]).toMatch(/\bnav\b/);
    expect(sembunyi?.[0]).toMatch(/\bbutton\b/);
  });
});

describe("waktu cetak WIB", () => {
  it("saatCetakWib", () => {
    expect(saatCetakWib(new Date("2026-12-05T07:05:00Z"))).toBe("5 Desember 2026 14.05 WIB");
    expect(saatCetakWib(new Date("2026-12-05T17:30:00Z"))).toBe("6 Desember 2026 00.30 WIB");
    expect(saatCetakWib(new Date("2026-01-01T16:59:00Z"))).toBe("1 Januari 2026 23.59 WIB");
    expect(saatCetakWib(new Date("2026-01-01T17:00:00Z"))).toBe("2 Januari 2026 00.00 WIB");
  });

  it("stempelWib", () => {
    expect(stempelWib(new Date("2026-12-05T17:30:00Z"))).toBe("20261206-0030");
    expect(stempelWib(new Date("2026-03-09T02:07:00Z"))).toBe("20260309-0907");
  });
});
