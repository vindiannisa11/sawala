/**
 * Antarmuka penyimpanan foto (rancangan Tahap 6 D-7, §8.2 `uji/ops/penyimpanan.test.ts`; kritik aman AB-16). Uji
 * `uji/berkas.test.ts` dan `uji/lampiran.test.ts` kini berjalan lewat `PenyimpananLokal` (berkas.ts memanggilnya).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as A from "@/inti/akses";
import { catatBerkasTertunda, buangBerkasTertunda } from "@/inti/akses/berkas";
import { penyimpananLokal, penyimpananAplikasi, kunciPenyimpananSah, PESAN_PENYIMPANAN_BELUM } from "@/inti/akses/penyimpanan";
import { dbUji } from "../bantu/db";
import { siapkanDuaKebun } from "../bantu/kebun";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const envLama = { ...process.env };
let akar: string;
let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-simpan-"));
  process.env.SAWALA_BERKAS_DIR = akar;
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
});

afterAll(() => {
  u?.tutup();
  process.env = envLama;
  fs.rmSync(akar, { recursive: true, force: true });
});

describe("PenyimpananLokal", () => {
  it("tulis atomik, tidak menimpa; baca null bila tidak ada; hapus diam bila tidak ada", async () => {
    const p = penyimpananLokal(path.join(akar, "lokal"));
    await p.tulis("lampiran/x/a.jpg", JPEG, "image/jpeg");
    expect(Array.from((await p.baca("lampiran/x/a.jpg"))!)).toEqual(Array.from(JPEG));
    await expect(p.tulis("lampiran/x/a.jpg", JPEG, "image/jpeg")).rejects.toMatchObject({ code: "EEXIST" });
    expect(fs.readdirSync(path.join(akar, "lokal", "lampiran", "x"))).toEqual(["a.jpg"]);
    expect(await p.baca("lampiran/x/tidak-ada.jpg")).toBeNull();
    await p.hapus("lampiran/x/a.jpg");
    await p.hapus("lampiran/x/a.jpg");
    expect(await p.baca("lampiran/x/a.jpg")).toBeNull();
  });

  it("kunci keluar akar, mutlak, atau berakhiran .tmp ditolak", async () => {
    const p = penyimpananLokal(path.join(akar, "lokal"));
    for (const kunci of ["../luar.jpg", "lampiran/../../luar.jpg", "/etc/passwd", "C:/x.jpg", "lampiran\\x.jpg", "a.jpg.tmp", "", "lampiran//a.jpg"]) {
      expect(kunciPenyimpananSah(kunci)).toBe(false);
      await expect(p.baca(kunci)).rejects.toThrow(A.GalatKunciPenyimpanan);
    }
    expect(kunciPenyimpananSah("lampiran/abc-1/0123456789abcdef0123456789abcdef.jpg")).toBe(true);
  });

  it("berkas tertunda disimpan sebagai KUNCI dan dihapus lewat penyimpanan saat transaksi gagal", async () => {
    const p = penyimpananAplikasi();
    await p.tulis("lampiran/tunda/b.jpg", JPEG, "image/jpeg");
    const tx = { rollback: () => undefined };
    catatBerkasTertunda(tx, "lampiran/tunda/b.jpg", p);
    await buangBerkasTertunda(tx);
    expect(await p.baca("lampiran/tunda/b.jpg")).toBeNull();
  });
});

describe("berkas.ts di atas penyimpanan (AB-16)", () => {
  it("kunci kebun lain lewat antarmuka → TidakDitemukan; milik sendiri terbaca", async () => {
    const { berkas } = await A.simpanBerkasLampiran(k.kxA, JPEG);
    expect(berkas.startsWith(`lampiran/${k.usahaA}/`)).toBe(true);
    expect(Array.from(await A.bacaBerkasLampiran(k.kxA, berkas))).toEqual(Array.from(JPEG));
    await expect(A.bacaBerkasLampiran(k.kxB, berkas)).rejects.toThrow(A.TidakDitemukan);
    await expect(A.hapusBerkasLampiran(k.kxB, berkas)).rejects.toThrow(A.TidakDitemukan);
    expect(Array.from(await A.bacaBerkasLampiran(k.kxA, berkas))).toEqual(Array.from(JPEG));
  });

  it("SAWALA_BERKAS_JENIS=objek → galat konfigurasi yang jelas", async () => {
    process.env.SAWALA_BERKAS_JENIS = "objek";
    try {
      expect(() => penyimpananAplikasi()).toThrow(PESAN_PENYIMPANAN_BELUM);
      await expect(A.simpanBerkasLampiran(k.kxA, JPEG)).rejects.toThrow(/Penyimpanan objek belum dipasang/);
    } finally {
      delete process.env.SAWALA_BERKAS_JENIS;
    }
  });
});
