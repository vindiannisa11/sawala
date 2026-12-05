/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Kebun walkthrough Laporan dan tutup buku (rancangan Tahap 4 §8.7 langkah 1-2, slice D).
 *
 * Uji biasa: `semaiKebunSimulasi` berjalan di basis data sementara. Penyemai sendiri menolak bila neraca E0 (tanggal
 * digeser satu tahun) berbeda dari fixture; di sini diperiksa juga bahan walkthrough tambahan: Musim 3 rencana di tahun
 * usaha kedua, Lengkapi L-10/L-19/L-20/L-26/L-27 muncul, dan kegiatan terbaca di Laporan › Tenaga kerja.
 *
 * SAWALA_ALUR_KELUAR=<folder di luar repo> juga menulis basis data, folder berkas, angka harapan, dan berkas akun uji
 * (sandi acak) untuk server `sawala-laporan` (`.claude/launch.json`, port 3103). hariIni = `tanggalWib()`, sama dengan
 * server dev.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tanggalWib } from "@/inti/waktu";
import { muatDashboard, penontonDari, potongLengkapi } from "@/inti/tampil/dashboard";
import { potongTenagaKerja } from "@/inti/tampil/laporan";
import { dbUji } from "../bantu/db";
import { HARI_E0_JALAN, eksporLaporan, geserTanggal, semaiKebunSimulasi, type KebunSimulasi } from "../bantu/kebun-simulasi";

vi.mock("server-only", () => ({}));

const WAKTU = 120_000;
/** Hari tetap di dalam tahun usaha kedua (uji tidak bergantung pada tanggal sungguhan). */
const HARI = "2026-12-05";

describe("kebun walkthrough Laporan (§8.7)", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  let kb: KebunSimulasi;

  beforeAll(async () => {
    u = await dbUji();
    kb = await semaiKebunSimulasi(u.db, HARI);
  }, WAKTU);
  afterAll(() => u?.tutup());

  it("geserTanggal: mundur satu tahun, menolak 29 Februari", () => {
    expect(geserTanggal("2027-06-05")).toBe("2026-06-05");
    expect(HARI_E0_JALAN).toBe("2026-06-05");
    expect(() => geserTanggal("2028-02-29")).toThrow();
  });

  it("dua musim ditutup tanpa pembayaran; Musim 3 rencana di tahun usaha kedua", async () => {
    const musim = await A.daftar(kb.P, S.siklus);
    const status = Object.fromEntries(musim.map((m) => [m.id, m.status]));
    expect([status[kb.id.s1], status[kb.id.s2], status[kb.id.s3]]).toEqual(["ditutup", "ditutup", "rencana"]);
    expect(musim.find((m) => m.id === kb.id.s3)?.tahun_usaha_id).toBe(kb.id.th2);
    expect((await A.daftar(kb.P, S.tutup_buku)).filter((t) => !t.dibatalkan_pada)).toHaveLength(2);
    expect(await A.daftar(kb.P, S.pembayaran_bagi_hasil)).toHaveLength(0);
    const h = await A.hitungUsaha(kb.P, { hariIni: HARI });
    expect(h.inti.neraca.status).toBe("seimbang");
  });

  it("Lengkapi memuat L-19, L-20, L-26, L-27; Tenaga kerja membaca kegiatan", async () => {
    const h = await A.hitungUsaha(kb.P, { hariIni: HARI });
    const p = penontonDari(kb.P);
    const l = potongLengkapi(p, h, await muatDashboard(kb.P, HARI), { batasContoh: 5 });
    const kode = (l?.butir ?? []).map((b: any) => b.kode);
    expect(kode).toEqual(expect.arrayContaining(["L-10", "L-19", "L-20", "L-26", "L-27"]));
    const tk = potongTenagaKerja(p, h);
    expect(tk?.kegiatan.orang_hok).toBeGreaterThan(0);
    expect(tk?.kegiatan.per_jenis.some((b) => b.tanpa_jenis)).toBe(true);
  });
});

describe("ekspor walkthrough Laporan", () => {
  it.skipIf(!process.env.SAWALA_ALUR_KELUAR?.trim())(
    "ekspor walkthrough Laporan (SAWALA_ALUR_KELUAR)",
    async () => {
      const berkas = await eksporLaporan(process.env.SAWALA_ALUR_KELUAR!.trim(), tanggalWib());
      expect(berkas).toHaveLength(3);
    },
    WAKTU,
  );
});
