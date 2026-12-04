/**
 * Kiriman sekali tulis (Tahap 2 K-1, Kritik 1, 2, 6): buku kiriman_klien, penulisan serentak, dan pemeriksaan kiriman
 * di Server Action.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import { bukaDb } from "@/inti/akses/db";
import * as S from "@/inti/skema";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun } from "./bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let urut = 0;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
});
afterAll(() => u?.tutup());

/** Kunci 32 heks yang berbeda tiap panggilan. */
function kunciBaru(): string {
  urut += 1;
  return urut.toString(16).padStart(32, "0");
}

const tunggu = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function banyakDana(kx: A.Konteks, uraian: string) {
  const rows = await A.daftar(kx, S.dana_operasional, { saring: eq(S.dana_operasional.uraian, uraian) });
  return rows.length;
}

async function banyakBuku(usaha_id: string, kunci: string) {
  const [r] = await u.db
    .select({ n: sql<number>`count(*)` })
    .from(S.kiriman_klien)
    .where(and(eq(S.kiriman_klien.usaha_id, usaha_id), eq(S.kiriman_klien.kunci, kunci)));
  return Number(r.n);
}

/** Kerja contoh: satu kiriman dana, dengan jeda agar transaksi lain sempat berebut. */
function kerjaDana(uraian: string, jeda = 15) {
  return async (tkx: A.Konteks) => {
    const d = await A.buat(tkx, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-03", jumlah: 100000, uraian });
    await tunggu(jeda);
    return { dana: d.id };
  };
}

describe("sekaliKirim", () => {
  it("kunci yang sama dua kali: satu tulisan, kiriman kedua ulang dengan id yang sama", async () => {
    const kunci = kunciBaru();
    const a = await A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("ulang-1"));
    const b = await A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("ulang-1"));
    expect(a.ulang).toBe(false);
    expect(b.ulang).toBe(true);
    expect(b.hasil).toEqual(a.hasil);
    expect(await banyakDana(k.kxA, "ulang-1")).toBe(1);
    expect(await banyakBuku(k.usahaA, kunci)).toBe(1);
  });

  it("kiriman ganda serentak (Promise.all): satu tulisan, keduanya selesai dengan id yang sama, tanpa SQLITE_BUSY", async () => {
    const kunci = kunciBaru();
    const [a, b] = await Promise.all([
      A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("serentak-1", 30)),
      A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("serentak-1", 30)),
    ]);
    expect(a.hasil).toEqual(b.hasil);
    expect([a.ulang, b.ulang].sort()).toEqual([false, true]);
    expect(await banyakDana(k.kxA, "serentak-1")).toBe(1);
  });

  it("dua transaksi tulis serentak dengan kunci berbeda keduanya berhasil, juga saat potret muatDataUsaha terbuka", async () => {
    const hasil = await Promise.all([
      A.muatDataUsaha(k.kxA),
      A.sekaliKirim(k.kxA, kunciBaru(), "dana", kerjaDana("beda-1", 20)),
      A.sekaliKirim(k.kxA, kunciBaru(), "dana", kerjaDana("beda-2", 20)),
      A.dalamTransaksi(k.kxA, kerjaDana("beda-3", 20)),
      A.muatDataUsaha(k.kxPA),
      A.buat(k.kxA, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-03", jumlah: 1, uraian: "beda-4" }),
    ]);
    expect(hasil).toHaveLength(6);
    for (const x of ["beda-1", "beda-2", "beda-3", "beda-4"]) expect(await banyakDana(k.kxA, x)).toBe(1);
  });

  it("busy_timeout berlaku di setiap koneksi kumpulan, bukan hanya koneksi pertama (perebutan antar-proses, Kritik 1)", async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-kumpulan-"));
    const { client } = await bukaDb("file:" + path.join(folder, "kumpulan.db").split(path.sep).join("/"));
    try {
      // Dua transaksi baca terbuka bersamaan memegang dua koneksi berbeda dari kumpulan.
      const t1 = await client.transaction("read");
      const t2 = await client.transaction("read");
      try {
        for (const t of [t1, t2]) {
          const [baris] = (await t.execute("PRAGMA busy_timeout")).rows;
          expect(Number(Object.values(baris)[0])).toBe(5000);
        }
      } finally {
        t1.close();
        t2.close();
      }
    } finally {
      client.close();
      try {
        fs.rmSync(folder, { recursive: true, force: true });
      } catch {
        /* Windows kadang masih mengunci berkas WAL */
      }
    }
  });

  it("kerja yang gagal tidak meninggalkan baris buku maupun data; kunci yang sama bisa dikirim lagi", async () => {
    const kunci = kunciBaru();
    await expect(
      A.sekaliKirim(k.kxA, kunci, "dana", async (tkx) => {
        await kerjaDana("gagal-1", 0)(tkx);
        throw new A.GalatData("Sengaja gagal.");
      }),
    ).rejects.toThrow("Sengaja gagal.");
    expect(await banyakBuku(k.usahaA, kunci)).toBe(0);
    expect(await banyakDana(k.kxA, "gagal-1")).toBe(0);
    const lagi = await A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("gagal-1", 0));
    expect(lagi.ulang).toBe(false);
    expect(await banyakDana(k.kxA, "gagal-1")).toBe(1);
  });

  it("kunci sama pada pengguna lain atau kebun lain adalah kiriman terpisah", async () => {
    const kunci = kunciBaru();
    const a = await A.sekaliKirim(k.kxA, kunci, "kegiatan", async (tkx) => ({
      kegiatan: (await A.buat(tkx, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "pisah" })).id,
    }));
    const p = await A.sekaliKirim(k.kxPA, kunci, "kegiatan", async (tkx) => ({
      kegiatan: (await A.buat(tkx, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "pisah" })).id,
    }));
    const b = await A.sekaliKirim(k.kxB, kunci, "kegiatan", async (tkx) => ({
      kegiatan: (await A.buat(tkx, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "pisah" })).id,
    }));
    expect([a.ulang, p.ulang, b.ulang]).toEqual([false, false, false]);
    expect(new Set([a.hasil.kegiatan, p.hasil.kegiatan, b.hasil.kegiatan]).size).toBe(3);
  });

  it("pengguna yang sama di dua kebun: kunci yang sama adalah kiriman terpisah, hasilnya tidak terbaca dari kebun lain", async () => {
    // Satu Pemodal dengan dua kebun (kasus nyata). Saringan pengguna saja tidak cukup; buku harus tersaring per kebun.
    const usahaA2 = await A.buatUsaha(u.db, k.pemodalA, { nama: "Kebun A2", modul: "tanaman", isi_awal: null });
    const kxA2 = await A.konteksUsaha(u.db, k.pemodalA, usahaA2);
    const kunci = kunciBaru();
    const a = await A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("dua-kebun", 0));
    expect(await A.hasilKiriman(kxA2, kunci)).toBeNull();
    const a2 = await A.sekaliKirim(kxA2, kunci, "dana", kerjaDana("dua-kebun", 0));
    expect([a.ulang, a2.ulang]).toEqual([false, false]);
    expect(a2.hasil.dana).not.toBe(a.hasil.dana);
    expect(await banyakDana(k.kxA, "dua-kebun")).toBe(1);
    expect(await banyakDana(kxA2, "dua-kebun")).toBe(1);
    expect((await A.hasilKiriman(kxA2, kunci))?.hasil).toEqual(a2.hasil);
  });

  it("hasilKiriman hanya membaca kiriman pengguna dan kebun sendiri", async () => {
    const kunci = kunciBaru();
    const a = await A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("baca-1", 0));
    expect(await A.hasilKiriman(k.kxA, kunci)).toEqual({ jenis: "dana", hasil: a.hasil });
    expect(await A.hasilKiriman(k.kxPA, kunci)).toBeNull();
    expect(await A.hasilKiriman(k.kxB, kunci)).toBeNull();
    expect(await A.hasilKiriman(k.kxA, "bukan-kunci")).toBeNull();
  });

  it("kunci yang sama untuk jenis lain ditolak; kunci rusak ditolak", async () => {
    const kunci = kunciBaru();
    await A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("jenis-1", 0));
    await expect(A.sekaliKirim(k.kxA, kunci, "belanja", kerjaDana("jenis-1", 0))).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.sekaliKirim(k.kxA, "ABC", "dana", kerjaDana("jenis-2", 0))).rejects.toBeInstanceOf(A.GalatData);
    expect(await banyakDana(k.kxA, "jenis-2")).toBe(0);
  });

  it("tanpa kunci (hanya uji perintah) kerja berjalan biasa", async () => {
    const r = await A.sekaliKirim(k.kxA, undefined, "dana", kerjaDana("tanpa-kunci", 0));
    expect(r.ulang).toBe(false);
    expect(await banyakDana(k.kxA, "tanpa-kunci")).toBe(1);
  });

  it("bentrok UNIQUE buku kiriman dikenali sebelum diterjemahkan; bentrok tabel lain tidak", async () => {
    const kunci = kunciBaru();
    await A.sekaliKirim(k.kxA, kunci, "dana", kerjaDana("unik-1", 0));
    let galatBuku: unknown;
    try {
      await u.db.insert(S.kiriman_klien).values({ usaha_id: k.usahaA, pengguna_id: k.pemodalA.id, kunci, jenis: "dana", hasil: "{}" });
    } catch (e) {
      galatBuku = e;
    }
    expect(galatBuku).toBeDefined();
    expect(A.galatKunciKembar(galatBuku)).toBe(true);
    let galatLain: unknown;
    try {
      await u.db.insert(S.transaksi).values({ usaha_id: k.usahaA, tanggal: "2026-12-03", no_bukti: "TR-777", sumber_dana: "kas_pemodal" });
      await u.db.insert(S.transaksi).values({ usaha_id: k.usahaA, tanggal: "2026-12-03", no_bukti: "TR-777", sumber_dana: "kas_pemodal" });
    } catch (e) {
      galatLain = e;
    }
    expect(galatLain).toBeDefined();
    expect(A.galatKunciKembar(galatLain)).toBe(false);
  });
});

describe("periksaKiriman (Server Action)", () => {
  const sah = () => ({ kunci_kirim: "a".repeat(32), pengguna_draf: k.pemodalA.id, usaha_draf: k.usahaA });

  it("menerima kiriman yang lengkap, juga dari FormData; kunci_asal opsional", () => {
    expect(periksaKiriman(k.kxA, k.usahaA, sah())).toEqual({ kunci: "a".repeat(32) });
    const fd = new FormData();
    for (const [x, v] of Object.entries({ ...sah(), kunci_asal: "b".repeat(32) })) fd.set(x, v);
    expect(periksaKiriman(k.kxA, k.usahaA, fd)).toEqual({ kunci: "a".repeat(32), kunci_asal: "b".repeat(32) });
    expect(periksaKiriman(k.kxA, k.usahaA, { ...sah(), kunci_asal: "" })).toEqual({ kunci: "a".repeat(32) });
  });

  it("menolak kunci hilang atau rusak", () => {
    const { kunci_kirim: _, ...tanpa } = sah();
    void _;
    expect(() => periksaKiriman(k.kxA, k.usahaA, tanpa)).toThrow(A.GalatData);
    expect(() => periksaKiriman(k.kxA, k.usahaA, { ...sah(), kunci_kirim: "A".repeat(32) })).toThrow(A.GalatData);
    expect(() => periksaKiriman(k.kxA, k.usahaA, { ...sah(), kunci_asal: "zz" })).toThrow(A.GalatData);
  });

  it("menolak draf akun lain", () => {
    expect(() => periksaKiriman(k.kxA, k.usahaA, { ...sah(), pengguna_draf: k.pengelolaA.id })).toThrow(A.AksesDitolak);
  });

  it("menolak draf kebun lain, juga lewat aksi kebun lain (Kritik 6)", () => {
    expect(() => periksaKiriman(k.kxA, k.usahaA, { ...sah(), usaha_draf: k.usahaB })).toThrow(A.AksesDitolak);
    expect(() => periksaKiriman(k.kxA, k.usahaB, sah())).toThrow(A.AksesDitolak);
    expect(() => periksaKiriman(k.kxB, k.usahaB, { ...sah(), pengguna_draf: k.pemodalB.id })).toThrow(A.AksesDitolak);
  });
});
