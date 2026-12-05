/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah parameter tanam slice C1 (rancangan Tahap 5 §4.1, §8.4, §8.6, D-7, D-10; keputusan kritik bocor S-5,
 * cocok S-9): simpanParameterTanam, salinParameterTanam.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { simpanParameterTanam, salinParameterTanam } from "@/modul/tanaman/catat/parameter";
import { SkemaParameterTanam, SkemaSalinParameterTanam, zDaftarSensitivitas } from "@/modul/tanaman/catat/skema";
import { muatDataTanaman } from "@/modul/tanaman/hitung/muat";
import type { DataTanaman } from "@/modul/tanaman/hitung/jenis";
import {
  PESAN_PARAMETER_SUDAH_ADA,
  PESAN_PERSIAPAN_PARAMETER,
  PESAN_POTENSI_TERBALIK,
  PESAN_RAMBUT_TERBALIK,
  PESAN_SALIN_SAMA,
  PESAN_SALIN_SATU_SUMBER,
  PESAN_SUMBER_TANPA_PARAMETER,
  PESAN_TEMPLAT_TANPA_PARAMETER,
  PESAN_UMUR_TERBALIK,
} from "@/modul/tanaman/catat/teks";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-10";
let nKunci = 0;
const kunci = () => (0xc1b000 + ++nKunci).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const opsi = (kc?: string) => ({ hariIni: HARI, kunci: kc ?? kunci() });
const kode = (h: { peringatan: { kode: string }[] }) => h.peringatan.map((p) => p.kode);
const paramMusim = (sik: string) => A.daftar(P, T.parameter_tanam, { saring: eq(T.parameter_tanam.siklus_id, sik) });
const riwayatParam = () => A.riwayatUsaha(P, { tabel: "parameter_tanam", batas: 1000 });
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

/** Isian lengkap formulir parameter (semua kolom; kosong = NULL). */
function isianParam(siklus_id: string, ubah: Record<string, unknown> = {}) {
  return {
    siklus_id,
    umur_panen_awal_hst: "60",
    umur_panen_akhir_hst: "70",
    hari_rambut_ke_panen_awal: "15",
    hari_rambut_ke_panen_akhir: "20",
    potensi_hasil_min_ton_ha: "10",
    potensi_hasil_maks_ton_ha: "12,5",
    produktivitas_acuan_ton_ha: "9",
    harga_jual_acuan_per_kg: "Rp 4.000",
    harga_jual_proyeksi_per_kg: "4.500",
    sensitivitas_produktivitas: "8; 6; 4,5",
    sensitivitas_harga: "3.000; 5.000",
    ...ubah,
  };
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any, kx: A.Konteks = P) => ((await A.buat(kx, "atur_usaha", tabel, nilai)) as any).id as string;
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.persiapan = await b(S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", urutan: 0 });
  id.lama = await b(S.siklus, { nama: "Musim Lama", tahun_usaha_id: id.th, urutan: 1, status: "terbuka", tanggal_buka: "2026-09-01" });
  id.s1 = await b(S.siklus, { nama: "Musim Satu", tahun_usaha_id: id.th, urutan: 2, status: "terbuka", tanggal_buka: "2026-12-01" });
  id.s2 = await b(S.siklus, { nama: "Musim Dua", tahun_usaha_id: id.th, urutan: 3 });
  id.s3 = await b(S.siklus, { nama: "Musim Tiga", tahun_usaha_id: id.th, urutan: 4 });
  id.s4 = await b(S.siklus, { nama: "Musim Empat", tahun_usaha_id: id.th, urutan: 5 });
  await b(T.parameter_tanam, { siklus_id: id.lama, umur_panen_awal_hst: 50, umur_panen_akhir_hst: 55, produktivitas_acuan_ton_ha: 7, sensitivitas_harga: "[1000,2000]" });
  await b(S.tutup_buku, { siklus_id: id.lama, tanggal_tutup: "2026-11-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s1 });
  id.tpl = await b(T.templat_timeline, { nama: "Templat Uji", umur_panen_awal_hst: 40, umur_panen_akhir_hst: 45, potensi_hasil_maks_ton_ha: 3 });
  id.tplKosong = await b(T.templat_timeline, { nama: "Templat Kosong" });
  // Fase panen + baris timeline panen ber-HST di Musim Satu (W-PARAM-PANEN-TIMELINE).
  const fasePanen = await b(T.fase_tanam, { siklus_id: id.s1, nama: "Petik", tanda_panen: true, urutan: 9 });
  await b(T.timeline, { siklus_id: id.s1, fase_id: fasePanen, hst: 62, kegiatan: "Petik", urutan: 1 });
  // Kebun B.
  const thB = await b(S.tahun_usaha, { nama: "B", mulai: "2026-01-01", akhir: "2026-12-31" }, d.kxB);
  id.sB = await b(S.siklus, { nama: "Musim B", tahun_usaha_id: thB }, d.kxB);
  await b(T.parameter_tanam, { siklus_id: id.sB, umur_panen_awal_hst: 33 }, d.kxB);
  id.tplB = await b(T.templat_timeline, { nama: "Templat B", umur_panen_awal_hst: 33 }, d.kxB);
});
afterAll(() => u?.tutup());

describe("skema parameter (aman untuk klien)", () => {
  it("daftar sensitivitas: titik koma, koma desimal, urut naik, kosong → null; kembar/terlalu banyak/bukan angka ditolak", () => {
    const z = zDaftarSensitivitas("Daftar");
    expect(z.parse("8; 6; 4,5")).toEqual([4.5, 6, 8]);
    expect(z.parse("3.000;\n5.000")).toEqual([3000, 5000]);
    expect(z.parse("")).toBeNull();
    expect(z.parse(" ; ")).toBeNull();
    expect(z.parse(undefined)).toBeNull();
    expect(z.safeParse("4; 4").success).toBe(false);
    expect(z.safeParse("4; x").success).toBe(false);
    expect(z.safeParse("0; 4").success).toBe(false);
    expect(z.safeParse(Array.from({ length: 21 }, (_, i) => String(i + 1)).join(";")).success).toBe(false);
    expect(z.safeParse(Array.from({ length: 20 }, (_, i) => String(i + 1)).join(";")).success).toBe(true);
  });

  it("pasangan terbalik dan batas angka ditolak; kunci asing ditolak", () => {
    const pesan = (x: Record<string, unknown>) => SkemaParameterTanam.safeParse(isianParam("s", x)).error?.issues[0]?.message;
    expect(pesan({ umur_panen_awal_hst: "70", umur_panen_akhir_hst: "60" })).toBe(PESAN_UMUR_TERBALIK);
    expect(pesan({ hari_rambut_ke_panen_awal: "21" })).toBe(PESAN_RAMBUT_TERBALIK);
    expect(pesan({ potensi_hasil_min_ton_ha: "13" })).toBe(PESAN_POTENSI_TERBALIK);
    expect(SkemaParameterTanam.safeParse(isianParam("s", { umur_panen_akhir_hst: "3651" })).success).toBe(false);
    expect(SkemaParameterTanam.safeParse(isianParam("s", { umur_panen_akhir_hst: "3650" })).success).toBe(true);
    expect(SkemaParameterTanam.safeParse(isianParam("s", { umur_panen_awal_hst: "0" })).success).toBe(false);
    expect(SkemaParameterTanam.safeParse(isianParam("s", { harga_jual_acuan_per_kg: "0" })).success).toBe(false);
    expect(SkemaParameterTanam.safeParse(isianParam("s", { kunci_kirim: "x" })).success).toBe(false);
  });

  it("salin: tepat satu sumber, sumber ≠ tujuan", () => {
    const pesan = (x: Record<string, unknown>) => SkemaSalinParameterTanam.safeParse(x).error?.issues[0]?.message;
    expect(pesan({ ke_siklus_id: "a" })).toBe(PESAN_SALIN_SATU_SUMBER);
    expect(pesan({ dari_siklus_id: "b", dari_templat_id: "t", ke_siklus_id: "a" })).toBe(PESAN_SALIN_SATU_SUMBER);
    expect(pesan({ dari_siklus_id: "a", ke_siklus_id: "a" })).toBe(PESAN_SALIN_SAMA);
    expect(SkemaSalinParameterTanam.safeParse({ dari_templat_id: "t", ke_siklus_id: "a" }).success).toBe(true);
  });
});

describe("simpanParameterTanam (atur_usaha)", () => {
  it("Pengelola ditolak lebih dulu (AksesDitolak tanpa angka, tanpa baris, tanpa buku kiriman)", async () => {
    const buku = await bukuKiriman(G);
    const e = await galat(simpanParameterTanam(G, isianParam(id.s1), opsi()));
    expect(e).toBeInstanceOf(A.AksesDitolak);
    expect(e.message).not.toMatch(/\d/);
    expect(await paramMusim(id.s1)).toHaveLength(0);
    expect(await bukuKiriman(G)).toBe(buku);
    expect(await galat(salinParameterTanam(G, { dari_templat_id: id.tpl, ke_siklus_id: id.s3 }, opsi()))).toBeInstanceOf(A.AksesDitolak);
  });

  it("persiapan, musim ditutup, musim kebun lain ditolak", async () => {
    expect((await galat(simpanParameterTanam(P, isianParam(id.persiapan), opsi()))).message).toBe(PESAN_PERSIAPAN_PARAMETER);
    expect((await galat(simpanParameterTanam(P, isianParam(id.lama), opsi()))).message).toBe(PESAN_TERKUNCI);
    expect(await galat(simpanParameterTanam(P, isianParam(id.sB), opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect((await A.daftar(d.kxB, T.parameter_tanam))[0].umur_panen_awal_hst).toBe(33);
  });

  it("buat: daftar ditulis ulang sebagai JSON urut naik, pemuat membacanya; baris panen timeline memberi peringatan", async () => {
    const r = await simpanParameterTanam(P, isianParam(id.s1), opsi());
    expect(kode(r)).toEqual(["W-PARAM-PANEN-TIMELINE"]);
    const [p] = await paramMusim(id.s1);
    expect(p).toMatchObject({
      umur_panen_awal_hst: 60,
      potensi_hasil_maks_ton_ha: 12.5,
      harga_jual_acuan_per_kg: 4000,
      harga_jual_proyeksi_per_kg: 4500,
      sensitivitas_produktivitas: "[4.5,6,8]",
      sensitivitas_harga: "[3000,5000]",
    });
    const dm = (await A.hitungUsaha(P, { hariIni: HARI })).data_modul as DataTanaman;
    expect(dm.parameter_tanam.find((x) => x.siklus_id === id.s1)!.sensitivitas_produktivitas).toEqual([4.5, 6, 8]);
  });

  it("upsert: tetap satu baris; isian sama tidak menulis riwayat; kosong → NULL (pemuat memakai bawaan)", async () => {
    const riwayat = (await riwayatParam()).length;
    await simpanParameterTanam(P, isianParam(id.s1), opsi());
    expect((await riwayatParam()).length).toBe(riwayat);
    const r = await simpanParameterTanam(
      P,
      isianParam(id.s1, { umur_panen_awal_hst: "62", sensitivitas_produktivitas: "", produktivitas_acuan_ton_ha: "", potensi_hasil_min_ton_ha: undefined }),
      opsi(),
    );
    expect(r.peringatan).toEqual([]);
    const baris = await paramMusim(id.s1);
    expect(baris).toHaveLength(1);
    expect(baris[0]).toMatchObject({ umur_panen_awal_hst: 62, sensitivitas_produktivitas: null, produktivitas_acuan_ton_ha: null, potensi_hasil_min_ton_ha: null, siklus_id: id.s1 });
    const rw = (await riwayatParam()).filter((x) => x.baris_id === baris[0].id);
    expect(rw.filter((x) => x.aksi === "ubah")).toHaveLength(1);
    expect(rw.filter((x) => x.aksi === "buat")).toHaveLength(1);
    const dm = await muatDataTanaman(P);
    expect(dm.parameter_tanam.find((x) => x.siklus_id === id.s1)!.sensitivitas_produktivitas.length).toBeGreaterThan(0);
  });

  it("isian rusak tidak pernah sampai ke pemuat: daftar tidak sah ditolak, baris tetap", async () => {
    const sebelum = JSON.stringify(await paramMusim(id.s1));
    expect(await galat(simpanParameterTanam(P, isianParam(id.s1, { sensitivitas_harga: "[1,2]" }), opsi()))).toBeInstanceOf(A.GalatData);
    expect(await galat(simpanParameterTanam(P, isianParam(id.s1, { sensitivitas_harga: "1; -2" }), opsi()))).toBeInstanceOf(A.GalatData);
    expect(JSON.stringify(await paramMusim(id.s1))).toBe(sebelum);
    await expect(muatDataTanaman(P)).resolves.toBeTruthy();
  });

  it("musim bukan berjalan → W-PARAM-BUKAN-BERJALAN", async () => {
    const r = await simpanParameterTanam(P, isianParam(id.s2), opsi());
    expect(kode(r)).toEqual(["W-PARAM-BUKAN-BERJALAN"]);
  });

  it("idempotensi (§8.6)", async () => {
    const kc = kunci();
    const a = await simpanParameterTanam(P, isianParam(id.s2, { produktivitas_acuan_ton_ha: "11" }), opsi(kc));
    const riwayat = (await riwayatParam()).length;
    const b = await simpanParameterTanam(P, isianParam(id.s2, { produktivitas_acuan_ton_ha: "11" }), opsi(kc));
    expect(b).toMatchObject({ ulang: true, id: a.id, peringatan: [] });
    expect((await riwayatParam()).length).toBe(riwayat);
    expect((await galat(salinParameterTanam(P, { dari_siklus_id: id.s1, ke_siklus_id: id.s4 }, opsi(kc)))).message).toMatch(/sudah dipakai untuk catatan lain/);
    const buku = await bukuKiriman(P);
    await galat(simpanParameterTanam(P, isianParam(id.lama), opsi()));
    expect(await bukuKiriman(P)).toBe(buku);
  });
});

describe("salinParameterTanam (bocor S-5)", () => {
  it("tujuan yang sudah punya parameter ditolak", async () => {
    expect((await galat(salinParameterTanam(P, { dari_templat_id: id.tpl, ke_siklus_id: id.s1 }, opsi()))).message).toBe(PESAN_PARAMETER_SUDAH_ADA);
  });

  it("sumber kebun lain → TidakDitemukan; sumber kosong → GalatData; tanpa baris, riwayat, atau buku kiriman", async () => {
    const buku = await bukuKiriman(P);
    const riwayat = (await riwayatParam()).length;
    expect(await galat(salinParameterTanam(P, { dari_siklus_id: id.sB, ke_siklus_id: id.s3 }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect(await galat(salinParameterTanam(P, { dari_templat_id: id.tplB, ke_siklus_id: id.s3 }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect((await galat(salinParameterTanam(P, { dari_siklus_id: id.s4, ke_siklus_id: id.s3 }, opsi()))).message).toBe(PESAN_SUMBER_TANPA_PARAMETER);
    expect((await galat(salinParameterTanam(P, { dari_templat_id: id.tplKosong, ke_siklus_id: id.s3 }, opsi()))).message).toBe(PESAN_TEMPLAT_TANPA_PARAMETER);
    expect(await paramMusim(id.s3)).toHaveLength(0);
    expect((await riwayatParam()).length).toBe(riwayat);
    expect(await bukuKiriman(P)).toBe(buku);
  });

  it("dari templat: hanya enam kolom agronomi", async () => {
    const r = await salinParameterTanam(P, { dari_templat_id: id.tpl, ke_siklus_id: id.s3 }, opsi());
    expect(kode(r)).toEqual(["W-PARAM-BUKAN-BERJALAN"]);
    const [p] = await paramMusim(id.s3);
    expect(p).toMatchObject({
      umur_panen_awal_hst: 40, umur_panen_akhir_hst: 45, potensi_hasil_maks_ton_ha: 3, hari_rambut_ke_panen_awal: null,
      produktivitas_acuan_ton_ha: null, harga_jual_acuan_per_kg: null, sensitivitas_harga: null,
    });
  });

  it("dari musim yang sudah ditutup (membaca boleh): semua kolom, termasuk daftar sensitivitas", async () => {
    await salinParameterTanam(P, { dari_siklus_id: id.lama, ke_siklus_id: id.s4 }, opsi());
    const [p] = await paramMusim(id.s4);
    expect(p).toMatchObject({ siklus_id: id.s4, umur_panen_awal_hst: 50, umur_panen_akhir_hst: 55, produktivitas_acuan_ton_ha: 7, sensitivitas_harga: "[1000,2000]" });
  });
});
