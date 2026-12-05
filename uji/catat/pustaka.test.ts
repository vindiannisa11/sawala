/**
 * Perintah pustaka budidaya slice C1 (rancangan Tahap 5 §4.1, §8.4, §8.6, D-4, D-21): tambahPustaka, ubahPustaka,
 * hapusPustaka.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { tambahPustaka, ubahPustaka, hapusPustaka } from "@/modul/tanaman/catat/pustaka";
import { PESAN_PUSTAKA_KEMBAR, PESAN_PUSTAKA_TIDAK_ADA } from "@/modul/tanaman/catat/teks";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun } from "../bantu/kebun";

let nKunci = 0;
const kunci = () => (0xc1d000 + ++nKunci).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
let idB = "";

const opsi = (kc?: string) => ({ kunci: kc ?? kunci() });
const halaman = (kx: A.Konteks = P) => A.daftar(kx, T.pustaka);
const riwayat = () => A.riwayatUsaha(P, { tabel: "pustaka", batas: 1000 });
const bukuKiriman = async (kx: A.Konteks) =>
  (await u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, kx.usaha_id), eq(S.kiriman_klien.pengguna_id, kx.pengguna.id)))).length;

async function galat(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error("seharusnya ditolak");
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  idB = (await A.buat(d.kxB, "atur_usaha", T.pustaka, { judul: "Halaman B", isi: "Isi B" })).id;
});
afterAll(() => u?.tutup());

describe("tambahPustaka", () => {
  it("Pengelola ditolak lebih dulu (AksesDitolak tanpa angka, tanpa baris atau buku kiriman)", async () => {
    const buku = await bukuKiriman(G);
    for (const p of [
      tambahPustaka(G, { judul: "Judul", isi: "Isi" }, opsi()),
      ubahPustaka(G, { id: "x", judul: "Judul", isi: "Isi" }, opsi()),
      hapusPustaka(G, { id: "x" }, opsi()),
    ]) {
      const e = await galat(p);
      expect(e).toBeInstanceOf(A.AksesDitolak);
      expect(e.message).not.toMatch(/\d/);
    }
    expect(await halaman()).toHaveLength(0);
    expect(await bukuKiriman(G)).toBe(buku);
  });

  it("teks polos disimpan apa adanya (D-21); judul dirapikan; sumber kosong → NULL", async () => {
    const isi = "Baris satu\n\n<script>alert(1)</script>\n**bukan markdown**";
    const r = await tambahPustaka(P, { judul: "  Catatan   Lapangan ", isi, sumber: "" }, opsi());
    expect(r).toMatchObject({ ulang: false, peringatan: [] });
    const [h] = await halaman();
    expect(h).toMatchObject({ id: r.id, judul: "Catatan Lapangan", isi, sumber: null });
  });

  it("judul unik tanpa beda huruf besar/kecil dan spasi; judul kebun lain tidak dihitung", async () => {
    expect((await galat(tambahPustaka(P, { judul: "catatan  LAPANGAN", isi: "x" }, opsi()))).message).toBe(PESAN_PUSTAKA_KEMBAR);
    await tambahPustaka(P, { judul: "Halaman B", isi: "Boleh, kebun B terpisah" }, opsi());
    expect(await halaman()).toHaveLength(2);
  });

  it("batas panjang: isi 20.000 huruf boleh, 20.001 ditolak; judul dan isi wajib; kunci asing ditolak", async () => {
    await tambahPustaka(P, { judul: "Panjang", isi: "a".repeat(20_000) }, opsi());
    expect(await galat(tambahPustaka(P, { judul: "Terlalu panjang", isi: "a".repeat(20_001) }, opsi()))).toBeInstanceOf(A.GalatData);
    expect(await galat(tambahPustaka(P, { judul: "", isi: "x" }, opsi()))).toBeInstanceOf(A.GalatData);
    expect(await galat(tambahPustaka(P, { judul: "Tanpa isi", isi: "  " }, opsi()))).toBeInstanceOf(A.GalatData);
    expect(await galat(tambahPustaka(P, { judul: "Asing", isi: "x", usaha_id: d.kxB.usaha_id }, opsi()))).toBeInstanceOf(A.GalatData);
    expect((await halaman()).map((h) => h.judul).sort()).toEqual(["Catatan Lapangan", "Halaman B", "Panjang"]);
  });
});

describe("ubahPustaka dan hapusPustaka", () => {
  it("ubah: isian sama tanpa riwayat; judul sendiri boleh, judul halaman lain ditolak; id kebun lain → TidakDitemukan", async () => {
    const h = (await halaman()).find((x) => x.judul === "Catatan Lapangan")!;
    const n = (await riwayat()).length;
    await ubahPustaka(P, { id: h.id, judul: h.judul, isi: h.isi, sumber: "" }, opsi());
    expect((await riwayat()).length).toBe(n);
    await ubahPustaka(P, { id: h.id, judul: "CATATAN LAPANGAN", isi: "Isi baru", sumber: "Buku petani" }, opsi());
    expect((await riwayat()).length).toBe(n + 1);
    expect((await halaman()).find((x) => x.id === h.id)).toMatchObject({ judul: "CATATAN LAPANGAN", isi: "Isi baru", sumber: "Buku petani" });
    expect((await galat(ubahPustaka(P, { id: h.id, judul: "panjang", isi: "x" }, opsi()))).message).toBe(PESAN_PUSTAKA_KEMBAR);
    expect(await galat(ubahPustaka(P, { id: idB, judul: "Dicuri", isi: "x" }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect((await halaman(d.kxB))[0]).toMatchObject({ judul: "Halaman B", isi: "Isi B" });
  });

  it("hapus: lunak, dua kali → TidakDitemukan; id kebun lain → TidakDitemukan; judulnya boleh dipakai lagi", async () => {
    const h = (await halaman()).find((x) => x.judul === "Panjang")!;
    await hapusPustaka(P, { id: h.id }, opsi());
    expect((await halaman()).map((x) => x.id)).not.toContain(h.id);
    expect((await galat(hapusPustaka(P, { id: h.id }, opsi()))).message).toBe(PESAN_PUSTAKA_TIDAK_ADA);
    expect(await galat(hapusPustaka(P, { id: idB }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect(await halaman(d.kxB)).toHaveLength(1);
    await tambahPustaka(P, { judul: "Panjang", isi: "Baru" }, opsi());
    expect((await riwayat()).some((r) => r.aksi === "hapus" && r.baris_id === h.id)).toBe(true);
  });
});

describe("idempotensi (§8.6)", () => {
  it("kunci sama → hasil sama tanpa tulis ulang; kunci dipakai jenis lain ditolak; penolakan tidak memakan buku", async () => {
    const kc = kunci();
    const a = await tambahPustaka(P, { judul: "Sekali", isi: "x" }, opsi(kc));
    const n = (await riwayat()).length;
    const b = await tambahPustaka(P, { judul: "Sekali", isi: "x" }, opsi(kc));
    expect(b).toMatchObject({ ulang: true, id: a.id });
    expect((await riwayat()).length).toBe(n);
    expect((await halaman()).filter((h) => h.judul === "Sekali")).toHaveLength(1);
    expect((await galat(hapusPustaka(P, { id: a.id }, opsi(kc)))).message).toMatch(/sudah dipakai untuk catatan lain/);
    const buku = await bukuKiriman(P);
    await galat(tambahPustaka(P, { judul: "sekali", isi: "y" }, opsi()));
    expect(await bukuKiriman(P)).toBe(buku);
  });
});
