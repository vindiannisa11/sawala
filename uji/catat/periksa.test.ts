/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tanda diperiksa (Tahap 2 K-13, slice L5b; rancangan §3.4 `tandaiDiperiksa`, §7): banyak baris dalam satu transaksi,
 * riwayat per baris, idempoten, Pengelola ditolak, boleh pada baris yang terkunci musim.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { tandaiDiperiksa, BATAS_PERIKSA } from "@/inti/catat/periksa/periksa";
import { alasanTerkunci, muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-04";
let urut = 0;
const kunci = () => (++urut).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nomor = 0;

/** Transaksi baru langsung lewat lapisan akses (nomor bukti uji sendiri). */
async function tx(kx: A.Konteks, lain: Record<string, unknown> = {}): Promise<string> {
  const b = await A.buat(kx, "catat_belanja_dana_operasional", S.transaksi, {
    tanggal: HARI,
    no_bukti: `UJI-${++nomor}`,
    sub_kategori_id: id.sub,
    jumlah: 10_000,
    sumber_dana: "dana_operasional",
    lingkup_unit: "umum",
    ...lain,
  } as any);
  return b.id;
}

const baris = async (tid: string) => (await A.ambil(P, S.transaksi, tid))!;
const riwayatUbah = async (tid: string) => (await A.riwayatUsaha(P, { tabel: "transaksi", baris_id: tid })).filter((r: any) => r.aksi === "ubah").length;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.kat = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.sub = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.kat, jenis: "biaya_usahatani" });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.musim = await b(S.siklus, { nama: "M0", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-06-01" });
  const katB = ((await A.buat(d.kxB, "atur_usaha", S.kategori, { nama: "Saprodi", peran: "saprodi" })) as any).id;
  const subB = ((await A.buat(d.kxB, "atur_usaha", S.sub_kategori, { nama: "Pupuk", kategori_id: katB, jenis: "biaya_usahatani" })) as any).id;
  id.txB = (
    await A.buat(d.kxB, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: HARI, no_bukti: "B-1", sub_kategori_id: subB, jumlah: 5_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
    })
  ).id;
});
afterAll(() => u?.tutup());

describe("tandaiDiperiksa", () => {
  it("menandai banyak baris sekaligus: oleh/pada terisi, satu riwayat ubah per baris", async () => {
    const ids = [await tx(P), await tx(P), await tx(G)];
    const h = await tandaiDiperiksa(P, ids, true, { kunci: kunci() });
    expect(h).toEqual({ berubah: 3, tetap: 0, ulang: false });
    for (const t of ids) {
      const r = await baris(t);
      expect(r.diperiksa_oleh).toBe(k.pemodal.id);
      expect(r.diperiksa_pada).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(await riwayatUbah(t)).toBe(1);
    }
    // Baris buatan Pengelola tetap miliknya; hanya kolom diperiksa yang berubah.
    expect((await baris(ids[2])).dibuat_oleh).toBe(k.pengelola.id);
  });

  it("kunci yang sama dikirim ulang: ulang, tanpa riwayat baru", async () => {
    const t = await tx(P);
    const kc = kunci();
    await tandaiDiperiksa(P, [t], true, { kunci: kc });
    const r = await tandaiDiperiksa(P, [t], false, { kunci: kc });
    expect(r.ulang).toBe(true);
    expect((await baris(t)).diperiksa_pada).not.toBeNull();
    expect(await riwayatUbah(t)).toBe(1);
  });

  it("idempoten dengan kunci baru: baris yang sudah ditandai dilewati dan tandanya tidak ditimpa", async () => {
    const t = await tx(P);
    await tandaiDiperiksa(P, [t], true, { kunci: kunci() });
    const pada = (await baris(t)).diperiksa_pada;
    const t2 = await tx(P);
    const h = await tandaiDiperiksa(P, [t, t2, t2], true, { kunci: kunci() });
    expect(h).toEqual({ berubah: 1, tetap: 1, ulang: false });
    expect((await baris(t)).diperiksa_pada).toBe(pada);
    expect(await riwayatUbah(t)).toBe(1);
  });

  it("lepas tanda mengosongkan oleh dan pada; lepas lagi tidak menulis", async () => {
    const t = await tx(P);
    await tandaiDiperiksa(P, [t], true, { kunci: kunci() });
    expect(await tandaiDiperiksa(P, [t], false, { kunci: kunci() })).toMatchObject({ berubah: 1 });
    const r = await baris(t);
    expect(r.diperiksa_oleh).toBeNull();
    expect(r.diperiksa_pada).toBeNull();
    expect(await tandaiDiperiksa(P, [t], false, { kunci: kunci() })).toMatchObject({ berubah: 0, tetap: 1 });
    expect(await riwayatUbah(t)).toBe(2);
  });

  it("Pengelola ditolak (periksa_entri), tanpa perubahan dan tanpa baris buku kiriman", async () => {
    const t = await tx(G);
    const kc = kunci();
    await expect(tandaiDiperiksa(G, [t], true, { kunci: kc })).rejects.toBeInstanceOf(A.AksesDitolak);
    expect((await baris(t)).diperiksa_pada).toBeNull();
    expect(await A.hasilKiriman(G, kc)).toBeNull();
    expect(A.bolehKx(G, "periksa_entri")).toBe(false);
  });

  it("boleh pada baris yang terkunci musim (tutup buku)", async () => {
    const t = await tx(P, { siklus_id: id.musim });
    await A.buat(P, "atur_usaha", S.tutup_buku, {
      siklus_id: id.musim, tanggal_tutup: "2026-11-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
    });
    await A.ubah(P, "kelola_musim", S.siklus, id.musim, { status: "ditutup" });
    const ctx = await muatKonteksKunci(P);
    expect(alasanTerkunci("transaksi", await baris(t), ctx)).not.toBeNull();
    expect(await tandaiDiperiksa(P, [t], true, { kunci: kunci() })).toMatchObject({ berubah: 1 });
    expect(await tandaiDiperiksa(P, [t], false, { kunci: kunci() })).toMatchObject({ berubah: 1 });
  });

  it("satu baris tidak ditemukan (kebun lain atau terhapus): seluruh kiriman batal", async () => {
    const t = await tx(P);
    await expect(tandaiDiperiksa(P, [t, id.txB], true, { kunci: kunci() })).rejects.toBeInstanceOf(A.TidakDitemukan);
    expect((await baris(t)).diperiksa_pada).toBeNull();
    const dihapus = await tx(P);
    await A.hapus(P, "catat_belanja_dana_operasional", S.transaksi, dihapus);
    await expect(tandaiDiperiksa(P, [t, dihapus], true, { kunci: kunci() })).rejects.toBeInstanceOf(A.TidakDitemukan);
    expect((await baris(t)).diperiksa_pada).toBeNull();
    expect(await riwayatUbah(t)).toBe(0);
    // Baris kebun B tidak berubah.
    expect((await A.ambil(d.kxB, S.transaksi, id.txB))!.diperiksa_pada).toBeNull();
  });

  it("isian tidak sah ditolak sebagai GalatData", async () => {
    await expect(tandaiDiperiksa(P, [], true, { kunci: kunci() })).rejects.toBeInstanceOf(A.GalatData);
    await expect(tandaiDiperiksa(P, [""], true, { kunci: kunci() })).rejects.toBeInstanceOf(A.GalatData);
    await expect(tandaiDiperiksa(P, ["x"], "ya" as any, { kunci: kunci() })).rejects.toBeInstanceOf(A.GalatData);
    const banyak = Array.from({ length: BATAS_PERIKSA + 1 }, (_, i) => `id-${i}`);
    await expect(tandaiDiperiksa(P, banyak, true, { kunci: kunci() })).rejects.toBeInstanceOf(A.GalatData);
  });
});
