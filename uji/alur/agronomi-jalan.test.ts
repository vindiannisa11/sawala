/**
 * Kebun walkthrough Agronomi (rancangan Tahap 5 §8.9 langkah 1-2, slice D).
 *
 * Uji biasa (basis data sementara `dbUji`): Kebun Templat §8.2 dan Kebun Alfa §8.3 dibangun dalam SATU basis data
 * (Pemodal dan Pengelola yang sama, kebun kedua lewat `buatUsaha` + `terimaUndanganAkunAda`), Kebun Alfa digeser
 * tanggalnya. Diperiksa: dua kebun, Pengelola anggota keduanya, dan jadwal Kebun Alfa yang digeser sama dengan §8.3
 * (tujuh entri, HST dan urutan sama) sehingga angka relatif HST di berkas walkthrough dapat dibandingkan dengan §8.3.
 *
 * SAWALA_ALUR_KELUAR=<folder di luar repo> juga menulis basis data, angka harapan, dan berkas akun uji (sandi acak)
 * untuk server `sawala-agronomi` (`.claude/launch.json`, port 3105). hariIni = `tanggalWib()`, sama dengan server dev.
 * Tanpa variabel itu tidak ada berkas yang ditulis.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tanggalWib } from "@/inti/waktu";
import { selisihHari } from "@/inti/hitung/bantu";
import { bolehTanamanKx, masukanTanaman, potongJadwal } from "@/modul/tanaman/tampil";
import { penontonDari } from "@/inti/tampil/dashboard";
import { dbUji } from "../bantu/db";
import { TANGGAL_ALFA, eksporAgronomi, siapkanKebunAlfa, siapkanKebunTemplat, tanggalAlfa, type KebunAgronomi } from "../bantu/kebun-agronomi";

const WAKTU = 120_000;
/** Hari tetap (uji tidak bergantung pada tanggal sungguhan): Kebun Alfa digeser ke sini. */
const HARI = "2026-12-05";
const GESER = selisihHari(TANGGAL_ALFA.hariIni, HARI);

describe("kebun walkthrough Agronomi (§8.9)", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  let templat: KebunAgronomi;
  let alfa: KebunAgronomi;

  beforeAll(async () => {
    u = await dbUji();
    templat = await siapkanKebunTemplat({ db: u.db });
    alfa = await siapkanKebunAlfa({ parameter: true, geser: GESER, tempat: { db: u.db, pendahulu: templat } });
  }, WAKTU);
  afterAll(() => u?.tutup());

  it("tanggalAlfa: geser 0 sama dengan skenario; hariIni jatuh pada hari yang diminta", () => {
    expect(tanggalAlfa(0)).toEqual(TANGGAL_ALFA);
    expect(tanggalAlfa(GESER).hariIni).toBe(HARI);
    expect(GESER).toBeLessThan(0);
  });

  it("dua kebun dalam satu basis data; Pemodal dan Pengelola sama di keduanya", async () => {
    const [n] = await u.db.select({ n: sql<number>`count(*)` }).from(S.usaha);
    expect(Number(n.n)).toBe(2);
    expect(alfa.k.pemodal.id).toBe(templat.k.pemodal.id);
    expect(alfa.k.pengelola.id).toBe(templat.k.pengelola.id);
    expect(alfa.G.peran).toBe("pengelola");
    expect(alfa.P.usaha_id).not.toBe(templat.P.usaha_id);
  });

  it("Kebun Alfa digeser: jadwal tujuh entri dengan HST dan urutan §8.3", async () => {
    const hasil = await A.hitungUsaha(alfa.G, { hariIni: HARI });
    const dto = potongJadwal(masukanTanaman(hasil), penontonDari(alfa.G), bolehTanamanKx(alfa.G), HARI);
    const e = dto.hari.flatMap((h) => h.entri);
    expect(e.map((x) => [x.kode, x.hst, x.kegiatan])).toEqual([
      ["A1", 10, "Cek hama"],
      ["A2", 7, "Siram Alfa"],
      ["A1", 14, "Semprot Beta"],
      ["A2", 10, "Cek hama"],
      ["A2", 14, "Semprot Beta"],
      ["A1", 21, "Sebar Alfa"],
      ["A1", 23, "Tabur Delta"],
    ]);
  });
});

describe("ekspor walkthrough Agronomi", () => {
  it.skipIf(!process.env.SAWALA_ALUR_KELUAR?.trim())(
    "ekspor walkthrough Agronomi (SAWALA_ALUR_KELUAR)",
    async () => {
      const berkas = await eksporAgronomi(process.env.SAWALA_ALUR_KELUAR!.trim(), tanggalWib());
      expect(berkas).toHaveLength(3);
    },
    WAKTU,
  );
});
