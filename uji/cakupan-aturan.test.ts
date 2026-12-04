/**
 * Gerbang kelengkapan mesin hitung (ATURAN-HITUNG bagian 1 sampai 17).
 *
 * Setiap kode aturan pada tabel aturan harus muncul sebagai token utuh:
 * - di sedikitnya satu berkas sumber mesin hitung (src/inti/hitung atau src/modul/tanaman/hitung), dan
 * - di sedikitnya satu berkas uji (uji/**\/*.test.ts, selain berkas ini dan selain uji/acuan, uji/bantu).
 *
 * Gerbang ini SENGAJA merah sampai semua keluarga aturan selesai: pesan gagalnya adalah daftar kode yang belum
 * tercakup, dikelompokkan per keluarga. Rentang seperti "DO-1..11" pada komentar tidak dihitung; tulis tiap kode.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const AKAR = path.resolve(__dirname, "..");
const BERKAS_INI = path.resolve(__filename);

/** Kode aturan pada sel pertama baris tabel, hanya di bagian bernomor 1 sampai 17. */
function kodeAturan(): string[] {
  const baris = fs.readFileSync(path.join(AKAR, "docs/ATURAN-HITUNG.md"), "utf8").split(/\r?\n/);
  const kode: string[] = [];
  let bagian = -1;
  for (const b of baris) {
    const judul = /^##\s+(\d+)\./.exec(b);
    if (judul) {
      bagian = Number(judul[1]);
      continue;
    }
    if (/^##\s/.test(b)) {
      bagian = -1;
      continue;
    }
    if (bagian < 1 || bagian > 17) continue;
    const m = /^\|\s*\**([A-Z]{2}-\d+(?:\.\d+)?)\**\s*\|/.exec(b);
    if (m && !kode.includes(m[1])) kode.push(m[1]);
  }
  return kode;
}

function semuaBerkas(dir: string, cocok: (nama: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? semuaBerkas(p, cocok) : cocok(e.name) ? [p] : [];
  });
}

/** Token utuh: PL-3 tidak terhitung oleh PL-33, NR-1 tidak oleh NR-1.1, tetapi "NR-1." di akhir kalimat terhitung. */
function adaToken(isi: string, kode: string): boolean {
  const k = kode.replace(/\./g, "\\.");
  return new RegExp(`(?<![A-Za-z0-9_-])${k}(?!\\.?\\d)`).test(isi);
}

function kodeYangHilang(kode: string[], berkas: string[]): string[] {
  const isi = berkas.map((f) => fs.readFileSync(f, "utf8"));
  return kode.filter((c) => !isi.some((t) => adaToken(t, c)));
}

/** "TX: TX-3 TX-4" per keluarga, urutan mengikuti dokumen. */
function laporan(sisi: string, hilang: string[]): string[] {
  const kelompok = new Map<string, string[]>();
  for (const c of hilang) {
    const kel = c.slice(0, 2);
    kelompok.set(kel, [...(kelompok.get(kel) ?? []), c]);
  }
  return [...kelompok].map(([kel, daftar]) => `${kel} (${sisi}, ${daftar.length}): ${daftar.join(" ")}`);
}

const KODE = kodeAturan();
const SUMBER = [
  ...semuaBerkas(path.join(AKAR, "src/inti/hitung"), (n) => /\.(ts|tsx)$/.test(n)),
  ...semuaBerkas(path.join(AKAR, "src/modul/tanaman/hitung"), (n) => /\.(ts|tsx)$/.test(n)),
];
const UJI = semuaBerkas(path.join(AKAR, "uji"), (n) => n.endsWith(".test.ts")).filter((f) => {
  const rel = path.relative(path.join(AKAR, "uji"), f).split(path.sep);
  return path.resolve(f) !== BERKAS_INI && rel[0] !== "acuan" && rel[0] !== "bantu";
});

describe("cakupan aturan hitung", () => {
  it("pengurai menemukan kode aturan bagian 1 sampai 17", () => {
    expect(KODE.length).toBeGreaterThan(150);
    for (const c of ["TX-1", "DO-11", "NR-1", "NR-1.2", "NR-4.4", "AG-11", "PL-33", "TL-8", "SR-10", "KD-10"]) expect(KODE).toContain(c);
    // Baris angka acuan bagian 18 (misalnya "| NR-1.1 Kas ... |") tidak boleh ikut
    expect(new Set(KODE).size).toBe(KODE.length);
    expect(SUMBER.length).toBeGreaterThan(5);
    expect(UJI.length).toBeGreaterThan(3);
    expect(adaToken("PL-33", "PL-3")).toBe(false);
    expect(adaToken("DO-11", "DO-1")).toBe(false);
    expect(adaToken("NR-1.1", "NR-1")).toBe(false);
    expect(adaToken("lihat NR-1.", "NR-1")).toBe(true);
    expect(adaToken("'BH-4'", "BH-4")).toBe(true);
  });

  it("setiap kode aturan muncul di sumber mesin hitung dan di uji", () => {
    const hilang = [...laporan("src", kodeYangHilang(KODE, SUMBER)), ...laporan("uji", kodeYangHilang(KODE, UJI))];
    expect(hilang, `Kode aturan belum tercakup:\n${hilang.join("\n")}`).toHaveLength(0);
  });
});
