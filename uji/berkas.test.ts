/**
 * Penyimpanan berkas lampiran (Tahap 2 §6.1, K-5, Kritik 16): magic bytes, batas ukuran, jalur aman, tmp → rename,
 * dan pembersihan berkas saat transaksi gagal.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { lampirkanFoto, hapusLampiranPemilik } from "@/inti/catat/bersama/lampiran";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun } from "./bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let akar: string;
const akarLama = process.env.SAWALA_BERKAS_DIR;

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = new Uint8Array([...Buffer.from("RIFF"), 0x24, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]);
const GIF = new Uint8Array([...Buffer.from("GIF89a"), 1, 0, 1, 0]);

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-berkas-"));
  process.env.SAWALA_BERKAS_DIR = akar;
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
});
afterAll(() => {
  u?.tutup();
  if (akarLama === undefined) delete process.env.SAWALA_BERKAS_DIR;
  else process.env.SAWALA_BERKAS_DIR = akarLama;
  fs.rmSync(akar, { recursive: true, force: true });
});

function semuaBerkas(dir = akar): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? semuaBerkas(p) : [p];
  });
}

describe("jenis gambar dari magic bytes", () => {
  it("JPEG, PNG, WebP diterima; GIF, teks, dan isi pendek ditolak", () => {
    expect(A.jenisGambar(JPEG)?.ext).toBe("jpg");
    expect(A.jenisGambar(PNG)?.ext).toBe("png");
    expect(A.jenisGambar(WEBP)?.ext).toBe("webp");
    expect(A.jenisGambar(GIF)).toBeNull();
    expect(A.jenisGambar(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(A.jenisGambar(new Uint8Array([0xff, 0xd8]))).toBeNull();
    // Awalan yang hanya sebagian cocok tetap ditolak.
    expect(A.jenisGambar(new Uint8Array([0xff, 0xfe, 0x00, 0x3c, 0x73, 0x76, 0x67]))).toBeNull();
    expect(A.jenisGambar(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(A.jenisGambar(new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WAVE")]))).toBeNull();
  });
});

describe("simpan dan baca berkas", () => {
  it("menyimpan di lampiran/<usaha>/<32 heks>.<ext> di bawah SAWALA_BERKAS_DIR, tanpa sisa .tmp; isi terbaca lagi", async () => {
    const b = await A.simpanBerkasLampiran(k.kxA, new Blob([PNG]));
    expect(b.berkas).toMatch(new RegExp(`^lampiran/${k.usahaA}/[0-9a-f]{32}\\.png$`));
    expect(b).toMatchObject({ jenis_mime: "image/png", ukuran: PNG.length });
    expect(fs.existsSync(path.join(akar, b.berkas))).toBe(true);
    expect(semuaBerkas().some((p) => p.endsWith(".tmp"))).toBe(false);
    expect(Array.from(await A.bacaBerkasLampiran(k.kxA, b.berkas))).toEqual(Array.from(PNG));
  });

  it("menolak bukan gambar, berkas kosong, dan lebih dari 2 MB", async () => {
    await expect(A.simpanBerkasLampiran(k.kxA, GIF)).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.simpanBerkasLampiran(k.kxA, new Uint8Array())).rejects.toBeInstanceOf(A.GalatData);
    const besar = new Uint8Array(A.BATAS_FOTO_BYTE + 1);
    besar.set(JPEG);
    await expect(A.simpanBerkasLampiran(k.kxA, besar)).rejects.toThrow(/2 MB/);
    await expect(A.simpanBerkasLampiran(k.kxA, new Blob([besar]))).rejects.toThrow(/2 MB/);
    const pas = new Uint8Array(A.BATAS_FOTO_BYTE);
    pas.set(JPEG);
    expect((await A.simpanBerkasLampiran(k.kxA, pas)).ukuran).toBe(A.BATAS_FOTO_BYTE);
  });

  it("jalur ../, jalur mutlak, dan jalur kebun lain ditolak saat dibaca", async () => {
    const b = await A.simpanBerkasLampiran(k.kxA, JPEG);
    fs.writeFileSync(path.join(akar, "rahasia.txt"), "rahasia");
    for (const buruk of [
      "../rahasia.txt",
      `lampiran/${k.usahaA}/../../rahasia.txt`,
      `lampiran/${k.usahaA}/..%2f..%2frahasia.txt`,
      path.join(akar, "rahasia.txt"),
      `lampiran/${k.usahaA}\\..\\..\\rahasia.txt`,
      "",
    ]) {
      await expect(A.bacaBerkasLampiran(k.kxA, buruk), buruk).rejects.toBeInstanceOf(A.TidakDitemukan);
    }
    // Jalur sah milik kebun A tidak bisa dibaca lewat konteks kebun B.
    await expect(A.bacaBerkasLampiran(k.kxB, b.berkas)).rejects.toBeInstanceOf(A.TidakDitemukan);
    // Berkas yang tidak ada: TidakDitemukan, bukan galat sistem.
    await expect(A.bacaBerkasLampiran(k.kxA, `lampiran/${k.usahaA}/${"0".repeat(32)}.jpg`)).rejects.toBeInstanceOf(A.TidakDitemukan);
  });
});

describe("berkas dan transaksi", () => {
  it("berkas dihapus lagi bila transaksi gagal sesudah berkas ditulis; tetap ada bila berhasil", async () => {
    let gagal: A.BerkasTersimpan | undefined;
    await expect(
      A.dalamTransaksi(k.kxA, async (tkx) => {
        gagal = await A.simpanBerkasLampiran(tkx, JPEG);
        throw new A.GalatData("gagal sesudah menulis");
      }),
    ).rejects.toThrow("gagal sesudah menulis");
    expect(gagal).toBeDefined();
    expect(fs.existsSync(path.join(akar, gagal!.berkas))).toBe(false);

    const jadi = await A.dalamTransaksi(k.kxA, (tkx) => A.simpanBerkasLampiran(tkx, JPEG));
    expect(fs.existsSync(path.join(akar, jadi.berkas))).toBe(true);
  });

  it("transaksi bersarang yang berhasil lalu transaksi luarnya gagal: berkas tetap dibersihkan", async () => {
    let dalam: A.BerkasTersimpan | undefined;
    await expect(
      A.dalamTransaksi(k.kxA, async (tkx) => {
        dalam = await A.dalamTransaksi(tkx, (t2) => A.simpanBerkasLampiran(t2, WEBP));
        throw new Error("luar gagal");
      }),
    ).rejects.toThrow("luar gagal");
    expect(fs.existsSync(path.join(akar, dalam!.berkas))).toBe(false);
  });

  it("lampirkanFoto: baris lampiran dan berkas dalam satu transaksi; gagal di akhir kiriman membersihkan keduanya", async () => {
    const keg = await A.buat(k.kxA, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "foto" });
    const sebelum = semuaBerkas().length;
    await expect(
      A.sekaliKirim(k.kxA, "c".repeat(32), "kegiatan", async (tkx) => {
        await lampirkanFoto(tkx, "catat_kegiatan", { jenis: "kegiatan", id: keg.id }, [new Blob([JPEG]), new Blob([PNG])]);
        throw new A.GalatData("nomor bukti gagal");
      }),
    ).rejects.toThrow("nomor bukti gagal");
    expect(semuaBerkas().length).toBe(sebelum);
    const lampiran = await A.daftar(k.kxA, S.lampiran, { saring: and(eq(S.lampiran.pemilik_jenis, "kegiatan"), eq(S.lampiran.pemilik_id, keg.id)) });
    expect(lampiran).toHaveLength(0);

    const r = await A.sekaliKirim(k.kxA, "c".repeat(32), "kegiatan", async (tkx) => {
      const ids = await lampirkanFoto(tkx, "catat_kegiatan", { jenis: "kegiatan", id: keg.id }, [new Blob([JPEG]), new Blob([PNG])]);
      return { lampiran: ids.join(",") };
    });
    expect(r.hasil.lampiran.split(",")).toHaveLength(2);
    expect(semuaBerkas().length).toBe(sebelum + 2);
    const l = await A.ambil(k.kxA, S.lampiran, r.hasil.lampiran.split(",")[0]);
    expect(l).toMatchObject({ pemilik_jenis: "kegiatan", jenis_mime: "image/jpeg" });
  });

  it("paling banyak 3 foto per catatan (termasuk yang sudah ada); hapusLampiranPemilik menghapus lunak, berkas tetap", async () => {
    const keg = await A.buat(k.kxA, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "tiga" });
    const pemilik = { jenis: "kegiatan" as const, id: keg.id };
    await A.dalamTransaksi(k.kxA, (tkx) => lampirkanFoto(tkx, "catat_kegiatan", pemilik, [JPEG, PNG].map((b) => new Blob([b]))));
    await expect(
      A.dalamTransaksi(k.kxA, (tkx) => lampirkanFoto(tkx, "catat_kegiatan", pemilik, [JPEG, PNG].map((b) => new Blob([b])))),
    ).rejects.toThrow(/Paling banyak 3/);
    const sebelum = semuaBerkas().length;
    expect(await A.dalamTransaksi(k.kxA, (tkx) => hapusLampiranPemilik(tkx, "catat_kegiatan", pemilik))).toBe(2);
    expect(semuaBerkas().length).toBe(sebelum);
    const sisa = await A.daftar(k.kxA, S.lampiran, { saring: eq(S.lampiran.pemilik_id, keg.id) });
    expect(sisa).toHaveLength(0);
  });

  it("kebun B tidak bisa melampirkan foto ke catatan kebun A; berkas yang sempat ditulis dihapus lagi", async () => {
    const keg = await A.buat(k.kxA, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "milik A" });
    const sebelum = semuaBerkas().length;
    await expect(
      A.dalamTransaksi(k.kxB, (tkx) => lampirkanFoto(tkx, "catat_kegiatan", { jenis: "kegiatan", id: keg.id }, [new Blob([JPEG])])),
    ).rejects.toBeInstanceOf(A.GalatData);
    expect(semuaBerkas().length).toBe(sebelum);
  });

  it("Pengelola tidak bisa melampirkan foto di bawah Tindakan yang tidak boleh", async () => {
    const t = await A.buat(k.kxA, "catat_kas_pemodal", S.transaksi, { tanggal: "2026-12-03", no_bukti: "TR-801", sumber_dana: "kas_pemodal", jumlah: 1 });
    await expect(
      A.dalamTransaksi(k.kxPA, (tkx) => lampirkanFoto(tkx, "catat_kas_pemodal", { jenis: "transaksi", id: t.id }, [new Blob([JPEG])])),
    ).rejects.toBeInstanceOf(A.AksesDitolak);
  });
});
