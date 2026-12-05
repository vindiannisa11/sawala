/**
 * Walkthrough Tahap 6 "Siap dipakai bersama" (rancangan Tahap 6 §8.9 langkah 1; keputusan kritik §3; slice D).
 *
 * Uji biasa: `eksporBersama` ditulis ke folder sementara OS (di luar repo) dengan hari tetap 2026-12-05. Diperiksa:
 * dua kebun, foto nota tersimpan di folder berkas walkthrough, dua pasangan Terlewat ditangani (satu Tidak dikerjakan,
 * satu dicatat), berkas akun memuat lima akun dan satu tautan undangan terbuka, dan berkas angka harapan tidak memuat
 * sandi.
 *
 * SAWALA_ALUR_KELUAR=<folder di luar repo> menulis seed sungguhan untuk server `sawala-bersama` (`.claude/launch.json`,
 * port 3106) dengan hariIni = `tanggalWib()`, sama dengan hari server. Tanpa variabel itu hanya folder sementara ditulis.
 */
import { describe, it, expect, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { tanggalWib } from "@/inti/waktu";
import { eksporBersama } from "../bantu/kebun-agronomi";

const WAKTU = 180_000;
const HARI = "2026-12-05";

describe("ekspor walkthrough Tahap 6 (folder sementara)", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-bersama-"));
  // Windows kadang masih mengunci berkas basis data sesaat sesudah ditutup: bersih-bersih tidak boleh menggagalkan uji.
  afterAll(() => {
    try {
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    } catch {
      /* folder sementara OS; dibersihkan OS */
    }
  });

  it(
    "dua kebun, foto nota, Terlewat ditangani, akun dan tautan undangan; angka harapan tanpa sandi",
    async () => {
      const h = await eksporBersama(folder, HARI);
      expect(h.usaha).toBe(2);
      expect(h.berkas).toHaveLength(3);
      for (const b of h.berkas) expect(fs.existsSync(b)).toBe(true);
      expect(fs.existsSync(h.foto)).toBe(true);
      expect(h.foto.startsWith(path.join(folder, "berkas"))).toBe(true);
      expect(h.terlewat_awal).toBeGreaterThanOrEqual(2);
      expect(h.terlewat_akhir).toBe(h.terlewat_awal - 2);

      const akun = fs.readFileSync(h.berkas[2], "utf8");
      const baris = akun.split("\n").filter((b) => b.startsWith("| ") && !b.startsWith("| Akun"));
      expect(baris).toHaveLength(5);
      const sandi = baris.map((b) => b.split("|")[3].trim());
      expect(new Set(sandi).size).toBe(5);
      expect(akun).toMatch(/http:\/\/localhost:3106\/undangan\/\S+/);

      const md = fs.readFileSync(h.berkas[1], "utf8");
      for (const s of sandi) expect(md.includes(s)).toBe(false);
      expect(md).toContain("Kebun Templat · Pemodal › Jadwal");
      expect(md).toContain("Kebun Dua");
    },
    WAKTU,
  );
});

describe("ekspor walkthrough Tahap 6 (SAWALA_ALUR_KELUAR)", () => {
  it.skipIf(!process.env.SAWALA_ALUR_KELUAR?.trim())(
    "seed sawala-bersama untuk hari server",
    async () => {
      const h = await eksporBersama(process.env.SAWALA_ALUR_KELUAR!.trim(), tanggalWib());
      expect(h.usaha).toBe(2);
      expect(fs.existsSync(h.foto)).toBe(true);
    },
    WAKTU,
  );
});
