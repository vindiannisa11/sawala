/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji regresi temuan tinjauan keamanan Tahap 0: tautan dan undangan diperiksa ulang saat dipakai,
 * pencabutan saat anggota dikeluarkan, pembatas masuk serentak, tujuan "lanjut", dan pemilik lampiran.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { jalurLokal } from "@/app/_server/jalur";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun, isiSemuaTabel } from "./bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let idA: Record<string, string>;
let idB: Record<string, string>;
let nomor = 0;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  idA = await isiSemuaTabel(k.kxA);
  idB = await isiSemuaTabel(k.kxB);
});
afterAll(() => u?.tutup());

/** Anggota baru lewat undangan dari konteks yang diberikan. */
async function anggotaBaru(kx: A.Konteks, peran: "pemodal" | "pengelola") {
  nomor += 1;
  const { token } = await A.buatUndanganAnggota(kx, { peran });
  const sesi = await A.terimaUndanganAkunBaru(u.db, token, {
    nama: `Orang ${nomor}`,
    pengenal: `orang${nomor}@contoh.test`,
    sandi: "sandi-rahasia-9",
  });
  return (await A.penggunaDariToken(u.db, sesi.token))!;
}

async function idAnggota(usaha_id: string, pengguna_id: string) {
  const [a] = await u.db
    .select({ id: S.anggota.id })
    .from(S.anggota)
    .where(and(eq(S.anggota.usaha_id, usaha_id), eq(S.anggota.pengguna_id, pengguna_id)));
  return a.id;
}

describe("tautan atur ulang buatan Pemodal diperiksa ulang saat dipakai", () => {
  it("gugur bila sasaran bergabung ke kebun lain lewat undangan", async () => {
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const reset = await A.buatTautanAturUlang(k.kxA, pekerja.id);
    const undB = await A.buatUndanganAnggota(k.kxB, { peran: "pengelola" });
    await A.terimaUndanganAkunAda(u.db, undB.token, pekerja);
    expect((await A.infoUndangan(u.db, reset.token)).sah).toBe(false);
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });

  it("ditolak saat dipakai meski tidak sempat dicabut", async () => {
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const reset = await A.buatTautanAturUlang(k.kxA, pekerja.id);
    // Langsung di basis data, tanpa jalur yang mencabut tautan: yang diuji pemeriksaan saat dipakai.
    await u.db.insert(S.anggota).values({ usaha_id: k.usahaB, pengguna_id: pekerja.id, peran: "pengelola" });
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });

  it("ditolak bila sasaran kini admin situs", async () => {
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const reset = await A.buatTautanAturUlang(k.kxA, pekerja.id);
    await u.db.update(S.pengguna).set({ admin_situs: true }).where(eq(S.pengguna.id, pekerja.id));
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });
});

describe("tautan buatan Pemodal yang sudah tidak berwenang", () => {
  it("undangan dan tautan atur ulang ditolak bila pembuatnya bukan lagi Pemodal aktif", async () => {
    const p2 = await anggotaBaru(k.kxA, "pemodal");
    const kx2 = await A.konteksUsaha(u.db, p2, k.usahaA);
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const und = await A.buatUndanganAnggota(kx2, { peran: "pengelola" });
    const reset = await A.buatTautanAturUlang(kx2, pekerja.id);
    await u.db
      .update(S.anggota)
      .set({ aktif: false })
      .where(and(eq(S.anggota.usaha_id, k.usahaA), eq(S.anggota.pengguna_id, p2.id)));
    await expect(
      A.terimaUndanganAkunBaru(u.db, und.token, { nama: "Penyusup", pengenal: "penyusup@contoh.test", sandi: "sandi-rahasia-9" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });

  it("mengeluarkan anggota mencabut tautan yang dibuatnya dan yang ditujukan kepadanya", async () => {
    const p3 = await anggotaBaru(k.kxA, "pemodal");
    const kx3 = await A.konteksUsaha(u.db, p3, k.usahaA);
    const dariP3 = await A.buatUndanganAnggota(kx3, { peran: "pengelola" });
    const untukP3 = await A.buatTautanAturUlang(k.kxA, p3.id);
    await A.keluarkanAnggota(k.kxA, await idAnggota(k.usahaA, p3.id));
    expect((await A.infoUndangan(u.db, dariP3.token)).sah).toBe(false);
    expect((await A.infoUndangan(u.db, untukP3.token)).sah).toBe(false);
  });
});

describe("riwayat keanggotaan dan undangan", () => {
  it("riwayat anggota menunjuk baris anggota yang sebenarnya", async () => {
    const jejak = await A.riwayatUsaha(k.kxA, { tabel: "anggota" });
    const baris = await u.db.select({ id: S.anggota.id }).from(S.anggota).where(eq(S.anggota.usaha_id, k.usahaA));
    const ids = new Set(baris.map((b) => b.id));
    expect(jejak.length).toBeGreaterThan(0);
    for (const j of jejak) expect(ids.has(j.baris_id)).toBe(true);
  });

  it("pencabutan undangan tercatat di riwayat", async () => {
    const und = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    await A.cabutUndangan(k.kxA, und.undangan.id);
    const jejak = await A.riwayatUsaha(k.kxA, { tabel: "undangan", baris_id: und.undangan.id });
    expect(jejak.map((j) => j.aksi).sort()).toEqual(["buat", "hapus"]);
    // Mencabut dua kali ditolak dan tidak menambah riwayat
    await expect(A.cabutUndangan(k.kxA, und.undangan.id)).rejects.toBeInstanceOf(A.GalatData);
    expect(await A.riwayatUsaha(k.kxA, { tabel: "undangan", baris_id: und.undangan.id })).toHaveLength(2);
    // Undangan kebun lain tidak bisa dicabut dari kebun ini
    const undB = await A.buatUndanganAnggota(k.kxB, { peran: "pengelola" });
    await expect(A.cabutUndangan(k.kxA, undB.undangan.id)).rejects.toBeInstanceOf(A.GalatData);
    expect((await A.infoUndangan(u.db, undB.token)).sah).toBe(true);
  });
});

describe("pemilik lampiran", () => {
  it("harus catatan hidup di kebun yang sama", async () => {
    await expect(
      A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "transaksi", pemilik_id: idB.transaksi, berkas: "y.jpg" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    await expect(
      A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "pengguna" as any, pemilik_id: k.pemodalA.id, berkas: "y.jpg" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    // Tabel milik kebun yang bukan pemilik lampiran juga ditolak
    await expect(
      A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "kategori" as any, pemilik_id: idA.kategori, berkas: "y.jpg" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.ubah(k.kxA, "atur_usaha", S.lampiran, idA.lampiran, { pemilik_id: idB.transaksi })).rejects.toBeInstanceOf(
      A.GalatData,
    );
    const sah: any = await A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "transaksi", pemilik_id: idA.transaksi, berkas: "z.jpg" });
    expect(sah.usaha_id).toBe(k.usahaA);
  });
});

describe("tujuan sesudah masuk", () => {
  it("hanya jalur lokal yang diterima", () => {
    for (const buruk of [
      "//situs-lain.test",
      "/\t/situs-lain.test",
      "/\n/situs-lain.test",
      "/\\situs-lain.test",
      "/.//situs-lain.test",
      "https://situs-lain.test",
      "javascript:alert(1)",
      "situs-lain.test",
      "",
      null,
    ]) {
      expect(jalurLokal(buruk)).toBe("/");
    }
    expect(jalurLokal("/k/abc/pengaturan?tab=1#atas")).toBe("/k/abc/pengaturan?tab=1#atas");
    expect(jalurLokal("/undangan/xyz")).toBe("/undangan/xyz");
  });
});

describe("pembatas percobaan masuk", () => {
  it("percobaan serentak tetap terhitung", async () => {
    const hasil = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => A.masuk(u.db, "0812-1111-2222", "salah-" + i)));
    expect(hasil.filter((h) => h.status === "fulfilled").length).toBeLessThanOrEqual(5);
    await expect(A.masuk(u.db, "0812-1111-2222", "sandi-rahasia-1")).rejects.toBeInstanceOf(A.GalatData);
  });
});
