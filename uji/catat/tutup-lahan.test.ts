/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tahap 6 slice LP: saran S-3 "semua lahan sudah dipanen" (rancangan Tahap 6 D-29) dan kunci kegiatan per lahan saat
 * tutup buku (D-28; kritik benar BB-6, BB-7), §8.3 baris "S-3" dan "Per-lahan lock".
 *
 * Bagian 1 murni (data tangan): S-3 dengan lahan §8.2 (L1 5.147, L2 6.645, L3 5.144 m², semua ikut), S-5/I-2 per
 * lahan, himpunan `unitDicakupTutup`, sidik, `kunciLain` dengan himpunan tersimpan.
 * Bagian 2 basis data (perintah nyata): MT1 {A, C} ditutup 2026-11-01..2026-11-30, MT2 {B} terbuka sejak 2026-11-15;
 * C dinonaktifkan sebelum tutup (BB-6). Hitungan I-2 pratinjau = banyaknya kegiatan yang sesudah tutup ditolak.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { buatKonteksHitung, hitungIntiDariKonteks, type DataHitung, type KegiatanHitung, type PenjualanHitung, type SiklusHitung, type UnitHitung } from "@/inti/hitung";
import { kunciLain, periksaTutup, unitDicakupTutup, type ButirPeriksa, type KodePeriksa } from "@/inti/catat/tutup/periksa";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import { sidikTutup } from "@/inti/catat/tutup/sidik";
import { tutupBukuMusim, batalkanTutupBuku } from "@/inti/catat/tutup/tutup";
import { PESAN_TERKUNCI, alasanTerkunci, muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { catatKegiatan, ubahKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { aturLahanMusim } from "@/modul/tanaman/catat/tanam";
import { PESAN_SIDIK_BASI } from "@/inti/tampil/laporan/nama";
import { dataHitungUji } from "../bantu/data-hitung";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

// ---------------------------------------------------------------------------------------------------------------
// Bagian 1: murni
// ---------------------------------------------------------------------------------------------------------------

const HARI_MURNI = "2027-01-10";
let nomor = 0;

function lahan(id: string, kode: string, ukuran: number, urutan: number, aktif = true): UnitHitung {
  return { id, kode, nama: null, kepemilikan: "sewa", ukuran, aktif, urutan };
}
function jual(unit_id: string | null, berat_kg: number | null, siklus_id = "s1"): PenjualanHitung {
  nomor++;
  return { id: `j${nomor}`, tanggal: "2026-12-15", unit_id, siklus_id, berat_kg, harga_per_kg: 5_000, potongan_per_kg: 0 };
}
function kegiatan(tanggal: string, unit_id: string | null, status: "selesai" | "rencana" = "selesai"): KegiatanHitung {
  nomor++;
  return { id: `g${nomor}`, tanggal, unit_id, jenis_kegiatan_id: null, uraian: null, jumlah_pekerja: null, pekerja_harian: false, porsi_hok: null, status, kondisi: null };
}
function musim(o: Partial<SiklusHitung> & { id: string; urutan: number }): SiklusHitung {
  return { nama: `Musim ${o.id}`, komoditas: null, jenis: "produksi", tahun_usaha_id: "th1", tanggung_biaya_bersama: true, status: "terbuka", tanggal_buka: "2026-11-14", tanggal_tutup: null, gagal_panen: false, ...o };
}

/** Lahan §8.2; `ikut` = baris keikutsertaan musim s1 (null = tanpa catatan, semua lahan aktif ikut). */
function kebun(o: Partial<DataHitung> = {}, ikut: string[] | null = ["L1", "L2", "L3"], s1: Partial<SiklusHitung> = {}): DataHitung {
  const d = dataHitungUji({
    unit: [lahan("L1", "L1", 5147, 1), lahan("L2", "L2", 6645, 2), lahan("L3", "L3", 5144, 3)],
    siklus: [musim({ id: "s1", urutan: 1, ...s1 })],
    ...o,
  });
  return {
    ...d,
    masukan_modul: { ...d.masukan_modul, keikutsertaan: ikut ? ikut.map((unit_id) => ({ siklus_id: "s1", unit_id })) : null },
  };
}

function periksa(d: DataHitung, siklus_id = "s1", T = "2026-12-31"): Record<KodePeriksa, ButirPeriksa> {
  const k = buatKonteksHitung(d, { hariIni: HARI_MURNI, setia: false });
  return Object.fromEntries(periksaTutup(k, hitungIntiDariKonteks(k), siklus_id, T).map((b) => [b.kode, b])) as Record<KodePeriksa, ButirPeriksa>;
}

describe("S-3 semua lahan sudah dipanen (D-29, §8.3)", () => {
  it("tanpa penjualan: saran, banyak 3, ids {L1, L2, L3}", () => {
    expect(periksa(kebun())["S-3"]).toEqual({ kode: "S-3", tingkat: "saran", lulus: false, banyak: 3, nilai: 0, ids: ["L1", "L2", "L3"] });
  });

  it("penjualan L2 100 kg → banyak 2; penjualan tanpa berat tidak dihitung dipanen", () => {
    expect(periksa(kebun({ penjualan: [jual("L2", 100)] }))["S-3"]).toMatchObject({ lulus: false, banyak: 2, ids: ["L1", "L3"] });
    expect(periksa(kebun({ penjualan: [jual("L2", 100), jual("L1", null), jual("L3", 0)] }))["S-3"]).toMatchObject({ banyak: 2, ids: ["L1", "L3"] });
  });

  it("satu penjualan tanpa lahan → nilai 1 (teks tambahan diuji di laporan-teks)", () => {
    expect(periksa(kebun({ penjualan: [jual("L2", 100), jual(null, 50)] }))["S-3"]).toMatchObject({ lulus: false, banyak: 2, nilai: 1 });
  });

  it("L1 dan L3 juga terjual → lulus; penjualan musim lain tidak dihitung", () => {
    expect(periksa(kebun({ penjualan: [jual("L1", 10), jual("L2", 100), jual("L3", 5)] }))["S-3"]).toMatchObject({ lulus: true, banyak: 0, ids: [] });
    const lain = kebun({ siklus: [musim({ id: "s1", urutan: 1 }), musim({ id: "s2", urutan: 2 })], penjualan: [jual("L1", 10, "s2")] });
    expect(periksa(lain)["S-3"]).toMatchObject({ lulus: false, banyak: 3 });
  });

  it("gagal panen → lulus", () => {
    expect(periksa(kebun({}, ["L1", "L2", "L3"], { gagal_panen: true }))["S-3"]).toMatchObject({ lulus: true, banyak: 0 });
  });

  it("musim tanpa baris tanam → semua lahan AKTIF (L3 nonaktif tidak dihitung)", () => {
    const d = kebun({ unit: [lahan("L1", "L1", 5147, 1), lahan("L2", "L2", 6645, 2), lahan("L3", "L3", 5144, 3, false)] }, null);
    expect(periksa(d)["S-3"]).toMatchObject({ lulus: false, banyak: 2, ids: ["L1", "L2"] });
  });
});

describe("himpunan lahan tutup buku, S-5 dan I-2 per lahan (D-28; BB-6, BB-7)", () => {
  // s1 {L1} dibuka 11-14, ditutup pada T 12-31; L2 ikut musim lain.
  const dasar = (keg: KegiatanHitung[], ikut: string[] | null = ["L1"]) => kebun({ kegiatan: keg }, ikut);

  it("unitDicakupTutup: catatan keikutsertaan unik dan terurut; tanpa catatan → null", () => {
    expect(unitDicakupTutup(kebun({}, ["L3", "L1", "L3"]), "s1")).toEqual(["L1", "L3"]);
    expect(unitDicakupTutup(kebun({}, null), "s1")).toBeNull();
    expect(unitDicakupTutup(kebun({}, ["L1"]), "s2")).toBeNull();
  });

  it("S-5 hanya rencana yang akan terkunci (lahan musim ini atau tanpa lahan); rencana lahan lain lulus (BB-7)", () => {
    const rL2 = kegiatan("2026-12-01", "L2", "rencana");
    expect(periksa(dasar([rL2]))["S-5"]).toMatchObject({ lulus: true, banyak: 0 });
    const rL1 = kegiatan("2026-12-01", "L1", "rencana");
    const rNull = kegiatan("2026-12-02", null, "rencana");
    expect(periksa(dasar([rL2, rL1, rNull]))["S-5"]).toMatchObject({ lulus: false, banyak: 2, ids: [rL1.id, rNull.id] });
    // Tanpa catatan keikutsertaan: kunci tanggal saja, semua rencana di rentang dihitung (perilaku Tahap 4).
    expect(periksa(dasar([rL2, rL1, rNull], null))["S-5"]).toMatchObject({ banyak: 3 });
  });

  it("I-2 menghitung kegiatan lahan musim ini + tanpa lahan; nilai = banyaknya lahan (null = tanggal saja)", () => {
    const g = [kegiatan("2026-11-20", "L1"), kegiatan("2026-11-20", "L2"), kegiatan("2026-11-21", null), kegiatan("2027-01-05", "L1")];
    expect(periksa(dasar(g))["I-2"]).toMatchObject({ lulus: true, banyak: 2, nilai: 1, ids: [g[0].id, g[2].id] });
    expect(periksa(dasar(g, null))["I-2"]).toMatchObject({ banyak: 3, nilai: null });
  });

  it("pratinjau: unit_dicakup = himpunan yang sama; sidik mengikat himpunan; tanpa himpunan sidik sama dengan Tahap 4", () => {
    const d = kebun({ penjualan: [jual("L1", 100)] }, ["L1"]);
    const p = pratinjauTutup({ data: d, hariIni: HARI_MURNI, siklus_id: "s1", tanggal: "2026-12-31" });
    expect(p.boleh).toBe(true);
    expect(p.unit_dicakup).toEqual(["L1"]);
    const h = p.hasil!;
    if (!h.boleh) throw new Error("tidak boleh");
    expect(p.sidik).toBe(sidikTutup(h.angka, h.transaksi_dicakup, "2026-12-31", ["L1"]));
    expect(p.sidik).not.toBe(sidikTutup(h.angka, h.transaksi_dicakup, "2026-12-31"));
    expect(p.sidik).not.toBe(sidikTutup(h.angka, h.transaksi_dicakup, "2026-12-31", ["L1", "L2"]));
    expect(sidikTutup(h.angka, h.transaksi_dicakup, "2026-12-31", ["L2", "L1"])).toBe(sidikTutup(h.angka, h.transaksi_dicakup, "2026-12-31", ["L1", "L2"]));
    expect(sidikTutup(h.angka, h.transaksi_dicakup, "2026-12-31", null)).toBe(sidikTutup(h.angka, h.transaksi_dicakup, "2026-12-31"));
    // Hitungan kunci pratinjau = I-2.
    expect(p.kunci?.kegiatan).toBe(p.periksa.find((b) => b.kode === "I-2")!.banyak);
  });

  it("kunciLain memakai himpunan tersimpan musim lain; NULL tersimpan = kunci tanggal", () => {
    const siklus = [musim({ id: "m1", urutan: 1, status: "ditutup", tanggal_buka: "2026-11-01", tanggal_tutup: "2026-11-30" }), musim({ id: "m2", urutan: 2 })];
    const tb = { siklus_id: "m1", tanggal_tutup: "2026-11-30", transaksi_dicakup: [] as string[] };
    const perLahan = kunciLain({ siklus, tutup_buku: [{ ...tb, unit_dicakup: ["A"] }] }, "m2");
    expect(perLahan.kegiatan({ tanggal: "2026-11-20", unit_id: "A" })).toBe(true);
    expect(perLahan.kegiatan({ tanggal: "2026-11-20", unit_id: "B" })).toBe(false);
    expect(perLahan.kegiatan({ tanggal: "2026-11-20", unit_id: null })).toBe(true);
    const lama = kunciLain({ siklus, tutup_buku: [{ ...tb, unit_dicakup: null }] }, "m2");
    expect(lama.kegiatan({ tanggal: "2026-11-20", unit_id: "B" })).toBe(true);
    expect(kunciLain({ siklus, tutup_buku: [tb] }, "m2").kegiatan({ tanggal: "2026-11-20", unit_id: "B" })).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Bagian 2: perintah nyata (MT1 {A, C} ditutup, MT2 {B} terbuka)
// ---------------------------------------------------------------------------------------------------------------

const HARI = "2026-12-10";
const T1 = "2026-11-30";
const kunci = (n: number) => (0x6c000 + n).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
const pratinjau = async () => pratinjauTutup({ data: await A.muatDataHitung(P), hariIni: HARI, siklus_id: id.mt1, tanggal: T1 });
const opsi = (n: number) => ({ hariIni: HARI, kunci: kunci(n) });
/** Kegiatan yang ditolak kunci musim sekarang (konteks kunci segar). */
async function terkunci(): Promise<string[]> {
  const ctx = await muatKonteksKunci(P);
  return (await A.daftar(P, S.kegiatan)).filter((g) => alasanTerkunci("kegiatan", g, ctx) != null).map((g) => g.id).sort();
}
const ubahUraian = (kx: A.Konteks, gid: string, tanggal: string, unit_id: string | null, n: number) =>
  ubahKegiatan(kx, { id: gid, tanggal, unit_id, uraian: `ubah ${n}` }, opsi(n));

beforeAll(async () => {
  u = await dbUji();
  const k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" });
  id.A = await b(S.unit, { kode: "A", ukuran: 1000, urutan: 1 });
  id.B = await b(S.unit, { kode: "B", ukuran: 1000, urutan: 2 });
  id.C = await b(S.unit, { kode: "C", ukuran: 1000, urutan: 3 });
  id.mt1 = await b(S.siklus, { nama: "MT1", tahun_usaha_id: id.th, jenis: "produksi", urutan: 1, status: "terbuka", tanggal_buka: "2026-11-01" });
  id.mt2 = await b(S.siklus, { nama: "MT2", tahun_usaha_id: id.th, jenis: "produksi", urutan: 2, status: "terbuka", tanggal_buka: "2026-11-15" });
  await aturLahanMusim(P, { siklus_id: id.mt1, unit_ids: [id.A, id.C] }, opsi(1));
  await aturLahanMusim(P, { siklus_id: id.mt2, unit_ids: [id.B] }, opsi(2));
  await b(S.penjualan, { tanggal: "2026-11-25", unit_id: id.A, siklus_id: id.mt1, berat_kg: 100, harga_per_kg: 5000 });
  const g = async (unit_id: string | null, status: "selesai" | "rencana", tanggal = "2026-11-20") =>
    ((await A.buat(G, "catat_kegiatan", S.kegiatan, { tanggal, unit_id, status })) as any).id as string;
  id.gA = await g(id.A, "selesai");
  id.gB = await g(id.B, "selesai");
  id.gN = await g(null, "selesai");
  id.gC = await g(id.C, "selesai");
  id.rA = await g(id.A, "rencana", "2026-11-22");
  id.rB = await g(id.B, "rencana", "2026-11-22");
  id.gLuar = await g(id.A, "selesai", "2026-12-05");
  // BB-6: C dinonaktifkan sebelum tutup; kegiatannya di rentang MT1 tetap terkunci.
  await A.ubah(P, "atur_usaha", S.unit, id.C, { aktif: false });
}, 120_000);
afterAll(() => u?.tutup());

describe("tutup buku per lahan lewat perintah (D-28, §8.3)", () => {
  it("pratinjau: himpunan {A, C}; I-2 = 4 (A, tanpa lahan, C nonaktif, rencana A); S-5 hanya rencana A; S-3 C belum dipanen", async () => {
    const p = await pratinjau();
    expect(p.boleh).toBe(true);
    expect(p.unit_dicakup).toEqual([id.A, id.C].sort());
    const per = Object.fromEntries(p.periksa.map((x) => [x.kode, x]));
    expect([...per["I-2"].ids].sort()).toEqual([id.gA, id.gN, id.gC, id.rA].sort());
    expect(p.kunci?.kegiatan).toBe(4);
    expect(per["S-5"]).toMatchObject({ lulus: false, banyak: 1, ids: [id.rA] });
    expect(per["S-3"]).toMatchObject({ lulus: false, banyak: 1, ids: [id.C], nilai: 0 });
    expect(await terkunci()).toEqual([]);
  });

  it("keikutsertaan berubah sesudah pratinjau → PESAN_SIDIK_BASI, tanpa tulisan", async () => {
    const lama = await pratinjau();
    await aturLahanMusim(P, { siklus_id: id.mt1, unit_ids: [id.A] }, opsi(3));
    await expect(tutupBukuMusim(P, { siklus_id: id.mt1, tanggal_tutup: T1, sidik: lama.sidik }, opsi(4))).rejects.toThrow(PESAN_SIDIK_BASI);
    expect(await A.daftar(P, S.tutup_buku)).toHaveLength(0);
    // C nonaktif tidak bisa diikutkan lagi lewat perintah; kembalikan barisnya langsung (keadaan pratinjau pertama).
    await u.db.run(sql`UPDATE tanam SET dihapus_pada = NULL WHERE unit_id = ${id.C} AND siklus_id = ${id.mt1}`);
    expect((await pratinjau()).unit_dicakup).toEqual([id.A, id.C].sort());
  });

  it("tutup menyimpan unit_dicakup; I-2 pratinjau = banyaknya kegiatan yang sesudahnya ditolak", async () => {
    const p = await pratinjau();
    const i2 = [...p.periksa.find((x) => x.kode === "I-2")!.ids].sort();
    const h = await tutupBukuMusim(P, { siklus_id: id.mt1, tanggal_tutup: T1, sidik: p.sidik }, opsi(5));
    id.tb = h.id;
    const [baris] = await u.db.select().from(S.tutup_buku).where(eq(S.tutup_buku.id, h.id));
    expect(JSON.parse(baris.unit_dicakup!)).toEqual([id.A, id.C].sort());
    expect(await terkunci()).toEqual(i2);
  });

  it("kegiatan B di rentang MT1 bisa diubah; A, tanpa lahan, dan C (nonaktif) ditolak; memindah B ke A ditolak", async () => {
    await expect(ubahUraian(G, id.gB, "2026-11-20", id.B, 10)).resolves.toMatchObject({ id: id.gB });
    await expect(ubahUraian(G, id.gA, "2026-11-20", id.A, 11)).rejects.toThrow(PESAN_TERKUNCI);
    await expect(ubahUraian(G, id.gN, "2026-11-20", null, 12)).rejects.toThrow(PESAN_TERKUNCI);
    await expect(ubahUraian(P, id.gC, "2026-11-20", id.C, 13)).rejects.toThrow(PESAN_TERKUNCI);
    await expect(ubahUraian(G, id.gB, "2026-11-20", id.A, 14)).rejects.toThrow(PESAN_TERKUNCI);
    // Kegiatan baru: lahan B boleh, lahan A dan tanpa lahan ditolak.
    await expect(catatKegiatan(G, { tanggal: "2026-11-21", unit_id: id.B, uraian: "baru B" }, opsi(15))).resolves.toBeTruthy();
    await expect(catatKegiatan(G, { tanggal: "2026-11-21", unit_id: id.A, uraian: "baru A" }, opsi(16))).rejects.toThrow(PESAN_TERKUNCI);
    await expect(catatKegiatan(G, { tanggal: "2026-11-21", uraian: "baru tanpa lahan" }, opsi(17))).rejects.toThrow(PESAN_TERKUNCI);
    // Di luar rentang MT1: lahan A bebas.
    await expect(ubahUraian(G, id.gLuar, "2026-12-05", id.A, 18)).resolves.toMatchObject({ id: id.gLuar });
  });

  it("tutup buku lama tanpa unit_dicakup (NULL) → kunci tanggal, B ikut terkunci", async () => {
    await u.db.run(sql`UPDATE tutup_buku SET unit_dicakup = NULL WHERE id = ${id.tb}`);
    await expect(ubahUraian(G, id.gB, "2026-11-20", id.B, 20)).rejects.toThrow(PESAN_TERKUNCI);
    await u.db.run(sql`UPDATE tutup_buku SET unit_dicakup = ${JSON.stringify([id.A, id.C].sort())} WHERE id = ${id.tb}`);
    await expect(ubahUraian(G, id.gB, "2026-11-20", id.B, 21)).resolves.toMatchObject({ id: id.gB });
  });

  it("pratinjau MT2 sesudah MT1 ditutup: kegiatan A yang sudah terkunci MT1 tidak dihitung lagi di I-2", async () => {
    const p = pratinjauTutup({ data: await A.muatDataHitung(P), hariIni: HARI, siklus_id: id.mt2, tanggal: HARI });
    const i2 = p.periksa.find((x) => x.kode === "I-2")!;
    expect(i2.ids).not.toContain(id.gA);
    expect(i2.ids).not.toContain(id.gN);
    expect(i2.ids).toContain(id.gB);
  });

  it("batalkan tutup buku → semua kegiatan bisa diubah lagi", async () => {
    await batalkanTutupBuku(P, { tutup_buku_id: id.tb }, opsi(30));
    expect(await terkunci()).toEqual([]);
    await expect(ubahUraian(G, id.gA, "2026-11-20", id.A, 31)).resolves.toMatchObject({ id: id.gA });
    await expect(ubahUraian(G, id.gB, "2026-11-20", id.B, 32)).resolves.toMatchObject({ id: id.gB });
  });
});
