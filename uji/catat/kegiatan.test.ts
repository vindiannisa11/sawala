/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah Catat kegiatan (rancangan Tahap 2 §3.4, §7 baris K1; alur S2, S7, C2–C4): pemakaian bahan dan efeknya pada
 * stok (ST-2, ST-3 lewat hitungUsaha), Orang-HOK (TK-1), atribut cuaca lewat modul, status rencana/selesai, kunci
 * musim menurut rentang tanggal, entri sendiri, kiriman sekali tulis, foto, isolasi kebun, dan izin peran.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { orangHok } from "@/inti/hitung/indeks";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import {
  catatKegiatan,
  ubahKegiatan,
  simpanKegiatan,
  tandaiSelesai,
  hapusKegiatan,
  fotoKegiatan,
  uraiAtribut,
  JENIS_KIRIM_KEGIATAN,
} from "@/inti/catat/kegiatan/kegiatan";
import { gabungBahan, peringatanStok } from "@/inti/catat/kegiatan/peringatan";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-03";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const foto = () => new Blob([JPEG], { type: "image/jpeg" });

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
let akar: string;
const akarLama = process.env.SAWALA_BERKAS_DIR;
const id: Record<string, string> = {};
let nKunci = 0;
const kunciBaru = () => (++nKunci).toString(16).padStart(32, "0");

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-kegiatan-"));
  process.env.SAWALA_BERKAS_DIR = akar;
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.kg = await b(S.satuan, { nama: "kg" });
  id.liter = await b(S.satuan, { nama: "liter" });
  id.pupuk = await b(S.bahan, { nama: "Pupuk Uji", satuan_pakai_id: id.kg, stok_awal: 10 });
  id.kapur = await b(S.bahan, { nama: "Kapur Uji", satuan_pakai_id: id.kg, stok_awal: 5 });
  id.obat = await b(S.bahan, { nama: "Obat Uji", satuan_pakai_id: id.liter, stok_awal: 2 });
  id.bahanMati = await b(S.bahan, { nama: "Bahan Lama", satuan_pakai_id: id.kg, aktif: false });
  id.l1 = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.l2 = await b(S.unit, { kode: "L2", ukuran: 500 });
  id.lMati = await b(S.unit, { kode: "L0", ukuran: 100, aktif: false });
  id.jk = await b(S.jenis_kegiatan, { nama: "Pemupukan Uji" });
  id.jkMati = await b(S.jenis_kegiatan, { nama: "Kerja Lama", aktif: false });
  id.cerah = await b(S.pilihan, { daftar: "cuaca", nama: "Cerah" });
  id.hujan = await b(S.pilihan, { daftar: "cuaca", nama: "Hujan" });
  id.cuacaMati = await b(S.pilihan, { daftar: "cuaca", nama: "Kabut", aktif: false });
  id.bentuk = await b(S.pilihan, { daftar: "bentuk_hasil", nama: "Tongkol" });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-01-01", akhir: "2027-12-31" });
  // Musim produksi ditutup: kegiatan bertanggal di rentangnya terkunci.
  id.mTutup = await b(S.siklus, {
    nama: "M0", tahun_usaha_id: id.th, jenis: "produksi", status: "ditutup", tanggal_buka: "2026-06-01", tanggal_tutup: "2026-08-31",
  });
  // Musim persiapan ditutup: tidak mengunci kegiatan (kunci kegiatan hanya musim produksi).
  id.mPersiapan = await b(S.siklus, {
    nama: "P0", tahun_usaha_id: id.th, jenis: "persiapan", status: "ditutup", tanggal_buka: "2026-09-01", tanggal_tutup: "2026-09-30",
  });
  // Musim produksi dengan tutup buku berlaku (status belum ditutup, tanpa tanggal tutup): rentang sampai tanggal tutup buku.
  id.mTb = await b(S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-10-01" });
  await b(S.tutup_buku, { siklus_id: id.mTb, tanggal_tutup: "2026-10-31", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  id.mJalan = await b(S.siklus, { nama: "M2", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-11-01" });
});
afterAll(() => {
  u?.tutup();
  if (akarLama === undefined) delete process.env.SAWALA_BERKAS_DIR;
  else process.env.SAWALA_BERKAS_DIR = akarLama;
  fs.rmSync(akar, { recursive: true, force: true });
});

const opsi = (lain: Partial<{ kunci: string; tanpaPeringatan: boolean; hariIni: string }> = {}) => ({ hariIni: HARI, ...lain });

async function stok(kx: A.Konteks, bahan_id: string) {
  const h = await A.hitungUsaha(kx, { hariIni: HARI });
  return h.inti.stok.bahan.find((s) => s.bahan_id === bahan_id)!;
}

async function pemakaian(kegiatan_id: string, kx: A.Konteks = P) {
  return A.daftar(kx, S.pemakaian_bahan, { saring: eq(S.pemakaian_bahan.kegiatan_id, kegiatan_id) });
}

const kode = (r: { peringatan: { kode: string }[] }) => r.peringatan.map((p) => p.kode);

describe("catatKegiatan", () => {
  it("dari FormData: bahan, foto, cuaca; ST-2/ST-3 dan Orang-HOK; tawaran upah", async () => {
    const sebelum = await stok(G, id.pupuk);
    const fd = new FormData();
    fd.set("tanggal", HARI);
    fd.set("unit_id", id.l1);
    fd.set("jenis_kegiatan_id", id.jk);
    fd.set("uraian", "  Pupuk susulan  ");
    fd.set("jumlah_pekerja", "3");
    fd.set("pekerja_harian", "on");
    fd.set("porsi_hok", "0,5");
    fd.set("status", "selesai");
    fd.set("atribut.cuaca", id.cerah);
    fd.set("atribut.asing", id.hujan); // kunci yang tidak dinyatakan modul dibuang
    fd.set("bahan.0.bahan_id", id.pupuk);
    fd.set("bahan.0.jumlah", "2,5");
    fd.set("bahan.3.bahan_id", id.kapur); // indeks bolong dirapatkan
    fd.set("bahan.3.jumlah", "1");
    fd.set("bahan.4.bahan_id", ""); // baris kosong dibuang
    fd.append("foto", new File([JPEG], "a.jpg", { type: "image/jpeg" }));
    const r = await catatKegiatan(G, uraiFormData(fd), opsi());
    expect(r.ulang).toBe(false);
    expect(r.peringatan).toEqual([]);
    expect(r.tawaran).toEqual({ jenis: "upah", kegiatan_id: r.id });
    expect(r.ids).toEqual({ kegiatan: r.id });

    const keg = (await A.ambil(G, S.kegiatan, r.id))!;
    expect(keg).toMatchObject({ uraian: "Pupuk susulan", jumlah_pekerja: 3, pekerja_harian: true, porsi_hok: 0.5, status: "selesai", dibuat_oleh: G.pengguna.id });
    expect(uraiAtribut(keg.atribut)).toEqual({ cuaca: id.cerah });
    expect(orangHok(keg)).toBe(1.5);
    const pb = await pemakaian(r.id);
    expect(pb.map((p) => [p.bahan_id, p.jumlah]).sort()).toEqual([[id.kapur, 1], [id.pupuk, 2.5]].sort());
    const ft = await fotoKegiatan(G, r.id);
    expect(ft).toHaveLength(1);
    expect(ft[0]).toMatchObject({ pemilik_jenis: "kegiatan", jenis_mime: "image/jpeg" });

    const sesudah = await stok(G, id.pupuk);
    expect(sesudah.dipakai).toBeCloseTo(sebelum.dipakai + 2.5);
    expect(sesudah.sisa).toBeCloseTo(sebelum.sisa - 2.5);
  });

  it("Umum (tanpa lahan), tanpa jenis kegiatan, tanpa pekerja: diterima; atribut kosong disimpan null; tanpa tawaran", async () => {
    const r = await catatKegiatan(G, { tanggal: HARI, uraian: "Cek kebun" }, opsi());
    const keg = (await A.ambil(G, S.kegiatan, r.id))!;
    expect(keg).toMatchObject({ unit_id: null, jenis_kegiatan_id: null, atribut: null, status: "selesai", pekerja_harian: false });
    expect(orangHok(keg)).toBeNull();
    expect(r.tawaran).toBeUndefined();
    expect(r.peringatan).toEqual([]);
  });

  it("atribut: pilihan daftar lain, kebun lain, atau nonaktif ditolak", async () => {
    const dasar = { tanggal: HARI, unit_id: id.l1 };
    await expect(catatKegiatan(G, { ...dasar, atribut: { cuaca: id.bentuk } }, opsi())).rejects.toThrow(/Pilihan Cuaca tidak sah/);
    const [cuacaB] = await A.daftar(d.kxA, S.pilihan, { saring: eq(S.pilihan.daftar, "cuaca") });
    await expect(catatKegiatan(G, { ...dasar, atribut: { cuaca: cuacaB.id } }, opsi())).rejects.toThrow(/Cuaca tidak ditemukan di kebun ini/);
    await expect(catatKegiatan(G, { ...dasar, atribut: { cuaca: id.cuacaMati } }, opsi())).rejects.toThrow(/nonaktif/);
    await expect(catatKegiatan(G, { ...dasar, atribut: { "Cu aca": id.cerah } }, opsi())).rejects.toThrow(/atribut tidak sah/);
  });

  it("rujukan nonaktif, bahan kebun lain, dan bentuk isian salah ditolak", async () => {
    await expect(catatKegiatan(G, { tanggal: HARI, unit_id: id.lMati }, opsi())).rejects.toThrow(/Lahan sudah nonaktif/);
    await expect(catatKegiatan(G, { tanggal: HARI, jenis_kegiatan_id: id.jkMati }, opsi())).rejects.toThrow(/Jenis kegiatan sudah nonaktif/);
    await expect(catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: id.bahanMati, jumlah: 1 }] }, opsi())).rejects.toThrow(/Bahan sudah nonaktif/);
    const [bahanA] = await A.daftar(d.kxA, S.bahan);
    await expect(catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: bahanA.id, jumlah: 1 }] }, opsi())).rejects.toThrow(/Bahan tidak ditemukan di kebun ini/);
    await expect(catatKegiatan(G, { tanggal: "2026-02-30" }, opsi())).rejects.toThrow(/Tanggal/);
    await expect(catatKegiatan(G, {}, opsi())).rejects.toThrow(/Tanggal wajib/);
    await expect(catatKegiatan(G, { tanggal: HARI, status: "batal" }, opsi())).rejects.toThrow(/Status/);
    await expect(catatKegiatan(G, { tanggal: HARI, jumlah_pekerja: "1,5" }, opsi())).rejects.toThrow(/bulat/);
    await expect(catatKegiatan(G, { tanggal: HARI, jumlah_pekerja: "-1" }, opsi())).rejects.toThrow(/angka/);
    await expect(catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: id.pupuk, jumlah: "-1" }] }, opsi())).rejects.toThrow(/angka/);
    await expect(catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: "", jumlah: "2" }] }, opsi())).rejects.toThrow(/Pilih bahan/);
    await expect(catatKegiatan(G, { tanggal: HARI, foto: [foto(), foto(), foto(), foto()] }, opsi())).rejects.toThrow(/3 foto/);
  });

  it("peringatan: W-STOK, W-TGL, W-HARIAN-0, W-BAHAN-GANDA (digabung), W-BAHAN-KOSONG, W-PORSI; tetap tersimpan", async () => {
    const s = await stok(G, id.obat);
    const r = await catatKegiatan(
      G,
      {
        tanggal: "2026-11-20",
        pekerja_harian: "ya",
        jumlah_pekerja: "0",
        porsi_hok: "6",
        bahan: [
          { bahan_id: id.obat, jumlah: String(s.sisa) },
          { bahan_id: id.obat, jumlah: "1" },
          { bahan_id: id.kapur, jumlah: "" },
        ],
      },
      opsi(),
    );
    expect(kode(r)).toEqual(["W-TGL", "W-STOK", "W-HARIAN-0", "W-BAHAN-GANDA", "W-BAHAN-KOSONG", "W-PORSI"]);
    expect(r.peringatan.find((p) => p.kode === "W-STOK")!.pesan).toMatch(/Obat Uji melebihi sisa stok \(2 liter\)/);
    expect(r.tawaran).toBeUndefined();
    const pb = await pemakaian(r.id);
    expect(pb.map((p) => [p.bahan_id, p.jumlah]).sort()).toEqual([[id.kapur, null], [id.obat, s.sisa + 1]].sort());
    expect((await stok(G, id.obat)).status).toBe("minus");
    // Uji D2 boleh melewati pengumpulan bahan peringatan stok.
    const r2 = await catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: id.obat, jumlah: 50 }] }, opsi({ tanpaPeringatan: true }));
    expect(kode(r2)).not.toContain("W-STOK");
    await hapusKegiatan(G, { id: r2.id }, opsi());
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("tawaran upah hanya untuk pekerja harian; porsi tepat 4 tanpa W-PORSI", async () => {
    // Borongan atau dikerjakan Pengelola sendiri (RANCANGAN §7.4): Pekerja harian = Tidak, tanpa upah HOK.
    const r = await catatKegiatan(G, { tanggal: HARI, jumlah_pekerja: 3, porsi_hok: "4" }, opsi());
    expect(r.tawaran).toBeUndefined();
    expect(r.peringatan).toEqual([]);
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("rencana: tanggal depan tanpa W-TGL, bahan tidak dihitung ST-2, tanpa W-STOK, W-BAHAN-KOSONG, dan tawaran", async () => {
    const sebelum = await stok(G, id.kapur);
    const r = await catatKegiatan(
      G,
      {
        tanggal: "2026-12-10",
        status: "rencana",
        jumlah_pekerja: 2,
        pekerja_harian: true,
        bahan: [{ bahan_id: id.kapur, jumlah: 999 }, { bahan_id: id.pupuk, jumlah: "" }],
      },
      opsi(),
    );
    expect(r.peringatan).toEqual([]);
    expect(r.tawaran).toBeUndefined();
    const sesudah = await stok(G, id.kapur);
    expect(sesudah.dipakai).toBeCloseTo(sebelum.dipakai);
    await hapusKegiatan(G, { id: r.id }, opsi());
  });
});

describe("tandaiSelesai", () => {
  it("rencana → selesai: ST-2 berubah, tanggal bawaan, pekerja dan bahan dari isian, atribut tetap, tawaran upah", async () => {
    const sebelum = await stok(G, id.pupuk);
    const r = await catatKegiatan(
      G,
      { tanggal: "2026-12-01", status: "rencana", unit_id: id.l1, atribut: { cuaca: id.hujan }, bahan: [{ bahan_id: id.pupuk, jumlah: 1 }] },
      opsi(),
    );
    expect((await stok(G, id.pupuk)).dipakai).toBeCloseTo(sebelum.dipakai);
    const s = await tandaiSelesai(G, { id: r.id, jumlah_pekerja: "2", pekerja_harian: "on", bahan: [{ bahan_id: id.pupuk, jumlah: "1,5" }] }, opsi());
    expect(s.tawaran).toEqual({ jenis: "upah", kegiatan_id: r.id });
    const keg = (await A.ambil(G, S.kegiatan, r.id))!;
    expect(keg).toMatchObject({ status: "selesai", tanggal: "2026-12-01", jumlah_pekerja: 2, pekerja_harian: true, unit_id: id.l1 });
    expect(uraiAtribut(keg.atribut)).toEqual({ cuaca: id.hujan });
    expect((await stok(G, id.pupuk)).dipakai).toBeCloseTo(sebelum.dipakai + 1.5);
    await expect(tandaiSelesai(G, { id: r.id }, opsi())).rejects.toThrow(/sudah ditandai selesai/);
    await hapusKegiatan(G, { id: r.id }, opsi());
    expect((await stok(G, id.pupuk)).dipakai).toBeCloseTo(sebelum.dipakai);
  });

  it("rencana bertanggal depan → tanggal hari ini; bahan tidak dikirim = bahan rencana tetap; tanpa_bahan = kosong", async () => {
    const r = await catatKegiatan(G, { tanggal: "2026-12-20", status: "rencana", bahan: [{ bahan_id: id.kapur, jumlah: 1 }] }, opsi());
    await tandaiSelesai(G, { id: r.id }, opsi());
    expect((await A.ambil(G, S.kegiatan, r.id))!.tanggal).toBe(HARI);
    expect((await pemakaian(r.id)).map((p) => [p.bahan_id, p.jumlah])).toEqual([[id.kapur, 1]]);
    const r2 = await catatKegiatan(G, { tanggal: HARI, status: "rencana", bahan: [{ bahan_id: id.kapur, jumlah: 1 }] }, opsi());
    await tandaiSelesai(G, { id: r2.id, tanpa_bahan: "1", tanggal: "2026-12-02" }, opsi());
    expect(await pemakaian(r2.id)).toEqual([]);
    expect((await A.ambil(G, S.kegiatan, r2.id))!.tanggal).toBe("2026-12-02");
    await hapusKegiatan(G, { id: r.id }, opsi());
    await hapusKegiatan(G, { id: r2.id }, opsi());
  });

  it("dua kiriman bersamaan berbeda kunci: hanya satu yang menandai selesai dan menawarkan upah", async () => {
    const r = await catatKegiatan(G, { tanggal: "2026-12-01", status: "rencana", jumlah_pekerja: 2, pekerja_harian: true }, opsi());
    const hasil = await Promise.allSettled([
      tandaiSelesai(G, { id: r.id, jumlah_pekerja: "3" }, opsi({ kunci: kunciBaru() })),
      tandaiSelesai(P, { id: r.id, jumlah_pekerja: "5" }, opsi({ kunci: kunciBaru() })),
    ]);
    const lolos = hasil.filter((h) => h.status === "fulfilled");
    const tolak = hasil.filter((h) => h.status === "rejected");
    expect(lolos).toHaveLength(1);
    expect(lolos[0].value.tawaran).toEqual({ jenis: "upah", kegiatan_id: r.id });
    expect(lolos[0].value.ids).toEqual({ kegiatan: r.id });
    expect(tolak).toHaveLength(1);
    expect(String(tolak[0].reason)).toMatch(/sudah ditandai selesai/);
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("kiriman ulang tandai selesai (jawaban pertama hilang) tetap membawa tawaran upah", async () => {
    const r = await catatKegiatan(G, { tanggal: "2026-12-01", status: "rencana", jumlah_pekerja: 2, pekerja_harian: true }, opsi());
    const kunci = kunciBaru();
    const s1 = await tandaiSelesai(G, { id: r.id }, opsi({ kunci }));
    const s2 = await tandaiSelesai(G, { id: r.id }, opsi({ kunci }));
    expect(s1.tawaran).toEqual({ jenis: "upah", kegiatan_id: r.id });
    expect(s2).toMatchObject({ id: r.id, ids: { kegiatan: r.id }, ulang: true, peringatan: [], tawaran: { jenis: "upah", kegiatan_id: r.id } });
    expect(s2.ids).toEqual({ kegiatan: r.id });
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("W-STOK saat menandai selesai melebihi sisa", async () => {
    const s = await stok(G, id.kapur);
    const r = await catatKegiatan(G, { tanggal: HARI, status: "rencana", bahan: [{ bahan_id: id.kapur, jumlah: s.sisa + 1 }] }, opsi());
    const t = await tandaiSelesai(G, { id: r.id }, opsi());
    expect(kode(t)).toContain("W-STOK");
    await hapusKegiatan(G, { id: r.id }, opsi());
  });
});

describe("ubahKegiatan", () => {
  it("selisih bahan (ubah, tambah, hapus), W-STOK menambahkan kembali pemakaian lama, stok mengikuti", async () => {
    const awal = await stok(G, id.pupuk);
    const r = await catatKegiatan(G, { tanggal: HARI, unit_id: id.l2, bahan: [{ bahan_id: id.pupuk, jumlah: awal.sisa - 1 }, { bahan_id: id.kapur, jumlah: 1 }] }, opsi());
    const [pupukLama] = (await pemakaian(r.id)).filter((p) => p.bahan_id === id.pupuk);
    expect((await stok(G, id.pupuk)).sisa).toBeCloseTo(1);

    // Naik sampai tepat seluruh stok: sisa sebelum entri ini = 1 + pemakaian lama → tanpa W-STOK.
    const u1 = await ubahKegiatan(G, { id: r.id, tanggal: HARI, unit_id: id.l2, bahan: [{ bahan_id: id.pupuk, jumlah: awal.sisa }, { bahan_id: id.obat, jumlah: 0.5 }] }, opsi());
    expect(kode(u1)).not.toContain("W-STOK");
    expect(u1.tawaran).toBeUndefined(); // sudah selesai sebelumnya: tidak menawarkan upah lagi
    const pb = await pemakaian(r.id);
    expect(pb.map((p) => [p.bahan_id, p.jumlah]).sort()).toEqual([[id.obat, 0.5], [id.pupuk, awal.sisa]].sort());
    expect(pb.find((p) => p.bahan_id === id.pupuk)!.id).toBe(pupukLama.id); // baris lama diubah, bukan dibuat ulang
    expect((await stok(G, id.pupuk)).sisa).toBeCloseTo(0);

    const u2 = await ubahKegiatan(G, { id: r.id, tanggal: HARI, unit_id: id.l2, bahan: [{ bahan_id: id.pupuk, jumlah: awal.sisa + 1 }] }, opsi());
    expect(kode(u2)).toContain("W-STOK");
    // Daftar bahan kosong = tidak ada bahan.
    await ubahKegiatan(G, { id: r.id, tanggal: HARI, unit_id: id.l2 }, opsi());
    expect(await pemakaian(r.id)).toEqual([]);
    expect((await stok(G, id.pupuk)).sisa).toBeCloseTo(awal.sisa);
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("rencana → selesai lewat ubah memberi tawaran upah; rujukan nonaktif lama yang tidak berubah tetap boleh", async () => {
    const lahan = await A.buat(P, "atur_usaha", S.unit, { kode: "L7", ukuran: 10 });
    const r = await catatKegiatan(G, { tanggal: HARI, status: "rencana", unit_id: lahan.id, atribut: { cuaca: id.hujan } }, opsi());
    await A.ubah(P, "atur_usaha", S.unit, lahan.id, { aktif: false });
    const cuaca = await A.buat(P, "atur_usaha", S.pilihan, { daftar: "cuaca", nama: "Gerimis" });
    await ubahKegiatan(G, { id: r.id, tanggal: HARI, status: "rencana", unit_id: lahan.id, atribut: { cuaca: cuaca.id } }, opsi());
    await A.ubah(P, "atur_usaha", S.pilihan, cuaca.id, { aktif: false });
    const u1 = await ubahKegiatan(
      G,
      { id: r.id, tanggal: HARI, status: "selesai", unit_id: lahan.id, atribut: { cuaca: cuaca.id }, jumlah_pekerja: 1, pekerja_harian: true },
      opsi(),
    );
    expect(u1.tawaran).toEqual({ jenis: "upah", kegiatan_id: r.id });
    await expect(ubahKegiatan(G, { id: r.id, tanggal: HARI, unit_id: id.lMati }, opsi())).rejects.toThrow(/Lahan sudah nonaktif/);
    // Atribut yang dikosongkan disimpan null.
    await ubahKegiatan(G, { id: r.id, tanggal: HARI, unit_id: lahan.id }, opsi());
    expect((await A.ambil(G, S.kegiatan, r.id))!.atribut).toBeNull();
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("foto: tambah sampai 3 termasuk yang ada; hapus_foto hanya foto catatan ini", async () => {
    const r = await catatKegiatan(G, { tanggal: HARI, foto: [foto(), foto()] }, opsi());
    const lain = await catatKegiatan(G, { tanggal: HARI, foto: [foto()] }, opsi());
    await expect(ubahKegiatan(G, { id: r.id, tanggal: HARI, foto: [foto(), foto()] }, opsi())).rejects.toThrow(/3 foto/);
    expect(await fotoKegiatan(G, r.id)).toHaveLength(2);
    const [fotoLain] = await fotoKegiatan(G, lain.id);
    await expect(ubahKegiatan(G, { id: r.id, tanggal: HARI, hapus_foto: [fotoLain.id] }, opsi())).rejects.toThrow(/Foto lama tidak ditemukan/);
    const [f1] = await fotoKegiatan(G, r.id);
    await ubahKegiatan(G, { id: r.id, tanggal: HARI, hapus_foto: f1.id, foto: [foto(), foto()] }, opsi());
    const kini = await fotoKegiatan(G, r.id);
    expect(kini).toHaveLength(3);
    expect(kini.map((f) => f.id)).not.toContain(f1.id);
    await hapusKegiatan(G, { id: r.id }, opsi());
    await hapusKegiatan(G, { id: lain.id }, opsi());
  });

  it("mengubah kegiatan yang sudah selesai dengan pekerja harian tidak menawarkan upah lagi", async () => {
    const isi = { tanggal: HARI, jumlah_pekerja: 2, pekerja_harian: true };
    const r = await catatKegiatan(G, isi, opsi());
    expect(r.tawaran).toEqual({ jenis: "upah", kegiatan_id: r.id });
    const u1 = await ubahKegiatan(G, { ...isi, id: r.id, uraian: "diperbaiki" }, opsi());
    expect(u1.tawaran).toBeUndefined();
    expect(u1.ids).toEqual({ kegiatan: r.id });
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("simpanKegiatan: tanpa id → catat, dengan id → ubah", async () => {
    const r = await simpanKegiatan(G, { tanggal: HARI, uraian: "a", id: "" }, opsi());
    const u1 = await simpanKegiatan(G, { id: r.id, tanggal: HARI, uraian: "b" }, opsi());
    expect(u1.id).toBe(r.id);
    expect((await A.ambil(G, S.kegiatan, r.id))!.uraian).toBe("b");
    await expect(ubahKegiatan(G, { tanggal: HARI }, opsi())).rejects.toThrow(/Pilih kegiatan/);
    await hapusKegiatan(G, { id: r.id }, opsi());
  });
});

describe("hapusKegiatan", () => {
  it("menghapus pemakaian bahan dan foto (lunak, berkas tetap) bersama kegiatannya; stok kembali", async () => {
    const sebelum = await stok(G, id.kapur);
    const r = await catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: id.kapur, jumlah: 1 }], foto: [foto()] }, opsi());
    const [f] = await fotoKegiatan(G, r.id);
    await hapusKegiatan(G, { id: r.id }, opsi());
    expect(await A.ambil(G, S.kegiatan, r.id)).toBeNull();
    expect(await pemakaian(r.id)).toEqual([]);
    expect(await A.ambil(G, S.lampiran, f.id)).toBeNull();
    const terhapus = await A.daftar(P, S.pemakaian_bahan, { termasukTerhapus: true, saring: eq(S.pemakaian_bahan.kegiatan_id, r.id) });
    expect(terhapus).toHaveLength(1);
    expect(fs.existsSync(path.join(akar, f.berkas))).toBe(true);
    expect((await stok(G, id.kapur)).dipakai).toBeCloseTo(sebelum.dipakai);
    await expect(hapusKegiatan(G, { id: r.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
  });
});

describe("entri sendiri dan izin peran (§3.2, C2)", () => {
  it("Pengelola tidak bisa mengubah, menandai selesai, atau menghapus entri Pemodal; Pemodal boleh mengubah entri Pengelola", async () => {
    const milikP = await catatKegiatan(P, { tanggal: HARI, status: "rencana" }, opsi());
    await expect(ubahKegiatan(G, { id: milikP.id, tanggal: HARI }, opsi())).rejects.toThrow(PESAN_BUKAN_MILIK);
    await expect(ubahKegiatan(G, { id: milikP.id, tanggal: HARI }, opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(tandaiSelesai(G, { id: milikP.id }, opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(hapusKegiatan(G, { id: milikP.id }, opsi())).rejects.toBeInstanceOf(A.AksesDitolak);

    const milikG = await catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: id.kapur, jumlah: 1 }] }, opsi());
    await ubahKegiatan(P, { id: milikG.id, tanggal: HARI, uraian: "Diperbaiki Pemodal", bahan: [{ bahan_id: id.kapur, jumlah: 2 }] }, opsi());
    const keg = (await A.ambil(P, S.kegiatan, milikG.id))!;
    expect(keg).toMatchObject({ uraian: "Diperbaiki Pemodal", dibuat_oleh: G.pengguna.id });
    // Pengelola tetap pemilik entrinya, termasuk baris bahan yang ditambahkan Pemodal.
    await ubahKegiatan(G, { id: milikG.id, tanggal: HARI, bahan: [] }, opsi());
    await hapusKegiatan(G, { id: milikG.id }, opsi());
    await hapusKegiatan(P, { id: milikP.id }, opsi());
  });

  it("kedua peran boleh mencatat kegiatan (catat_kegiatan); Pengelola tanpa ubah_entri_orang_lain", () => {
    expect(A.bolehKx(G, "catat_kegiatan")).toBe(true);
    expect(A.bolehKx(P, "catat_kegiatan")).toBe(true);
    expect(A.bolehKx(G, "ubah_entri_orang_lain")).toBe(false);
  });
});

describe("kunci musim menurut rentang tanggal (§3.3, C3)", () => {
  it("catat di rentang musim produksi ditutup atau bertutup buku ditolak; musim persiapan tidak mengunci", async () => {
    for (const kx of [G, P]) {
      await expect(catatKegiatan(kx, { tanggal: "2026-07-15" }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
      await expect(catatKegiatan(kx, { tanggal: "2026-10-15" }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    }
    const r = await catatKegiatan(G, { tanggal: "2026-09-15" }, opsi());
    // Memindahkan ke rentang terkunci ditolak.
    await expect(ubahKegiatan(G, { id: r.id, tanggal: "2026-08-01" }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await hapusKegiatan(G, { id: r.id }, opsi());
  });

  it("kegiatan yang sudah terkunci tidak bisa diubah, ditandai selesai, atau dihapus (juga oleh Pemodal)", async () => {
    // Baris lama dibuat langsung (seperti data sebelum musim ditutup).
    const keg = await A.buat(G, "catat_kegiatan", S.kegiatan, { tanggal: "2026-07-01", status: "rencana" });
    await A.buat(G, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: keg.id, bahan_id: id.kapur, jumlah: 1 });
    await expect(ubahKegiatan(G, { id: keg.id, tanggal: HARI }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await expect(ubahKegiatan(P, { id: keg.id, tanggal: "2026-07-01", bahan: [] }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await expect(tandaiSelesai(G, { id: keg.id, tanggal: HARI }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await expect(hapusKegiatan(P, { id: keg.id }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    expect(await pemakaian(keg.id)).toHaveLength(1);
  });
});

describe("kiriman sekali tulis (K-1, Kritik 2)", () => {
  it("kunci sama dua kali → satu kegiatan, ulang:true, id sama; tanpa peringatan pada ulangan", async () => {
    const kunci = kunciBaru();
    const isian = { tanggal: "2026-11-01", uraian: "kirim ulang", jumlah_pekerja: 2, pekerja_harian: true, bahan: [{ bahan_id: id.kapur, jumlah: 1 }] };
    const r1 = await catatKegiatan(G, isian, opsi({ kunci }));
    const r2 = await catatKegiatan(G, isian, opsi({ kunci }));
    expect(r1.ulang).toBe(false);
    expect(kode(r1)).toContain("W-TGL");
    expect(r2).toMatchObject({ id: r1.id, ulang: true, peringatan: [], tawaran: { jenis: "upah", kegiatan_id: r1.id } });
    const semua = await A.daftar(G, S.kegiatan, { saring: eq(S.kegiatan.uraian, "kirim ulang") });
    expect(semua).toHaveLength(1);
    expect(await pemakaian(r1.id)).toHaveLength(1);
  });

  it("kiriman ganda bersamaan (Promise.all) → satu baris, keduanya mendapat id yang sama", async () => {
    const kunci = kunciBaru();
    const isian = { tanggal: HARI, uraian: "ganda bersamaan", foto: [foto()] };
    const [a, b] = await Promise.all([catatKegiatan(G, isian, opsi({ kunci })), catatKegiatan(G, isian, opsi({ kunci }))]);
    expect(a.id).toBe(b.id);
    expect([a.ulang, b.ulang].sort()).toEqual([false, true]);
    expect(await A.daftar(G, S.kegiatan, { saring: eq(S.kegiatan.uraian, "ganda bersamaan") })).toHaveLength(1);
    expect(await fotoKegiatan(G, a.id)).toHaveLength(1);
  });

  it("ubah, tandai selesai, dan hapus dengan kunci yang dikirim ulang tidak menulis lagi; kunci jenis lain ditolak", async () => {
    const r = await catatKegiatan(G, { tanggal: HARI, status: "rencana", uraian: "u0" }, opsi());
    const kU = kunciBaru();
    await ubahKegiatan(G, { id: r.id, tanggal: HARI, status: "rencana", uraian: "u1", foto: [foto()] }, opsi({ kunci: kU }));
    const ul = await ubahKegiatan(G, { id: r.id, tanggal: HARI, status: "rencana", uraian: "u1", foto: [foto()] }, opsi({ kunci: kU }));
    expect(ul.ulang).toBe(true);
    expect(await fotoKegiatan(G, r.id)).toHaveLength(1);

    const kS = kunciBaru();
    await tandaiSelesai(G, { id: r.id }, opsi({ kunci: kS }));
    expect((await tandaiSelesai(G, { id: r.id }, opsi({ kunci: kS }))).ulang).toBe(true); // bukan "sudah ditandai selesai"

    await expect(hapusKegiatan(G, { id: r.id }, opsi({ kunci: kS }))).rejects.toThrow(/sudah dipakai untuk catatan lain/);
    const kH = kunciBaru();
    await hapusKegiatan(G, { id: r.id }, opsi({ kunci: kH }));
    const h2 = await hapusKegiatan(G, { id: r.id }, opsi({ kunci: kH }));
    expect(h2).toMatchObject({ id: r.id, ulang: true });
    const buku = await A.hasilKiriman(G, kH);
    expect(buku).toEqual({ jenis: JENIS_KIRIM_KEGIATAN.hapus, hasil: { kegiatan: r.id } });
  });

  it("kunci yang sama milik pengguna lain menulis terpisah", async () => {
    const kunci = kunciBaru();
    const a = await catatKegiatan(G, { tanggal: HARI, uraian: "kunci bersama" }, opsi({ kunci }));
    const b = await catatKegiatan(P, { tanggal: HARI, uraian: "kunci bersama" }, opsi({ kunci }));
    expect(a.id).not.toBe(b.id);
    expect(b.ulang).toBe(false);
  });
});

describe("isolasi kebun", () => {
  it("kebun B tidak bisa mengubah, menandai selesai, atau menghapus kegiatan kebun A, dan tidak bisa memakai rujukannya", async () => {
    const r = await catatKegiatan(G, { tanggal: HARI, status: "rencana", uraian: "milik kebun uji" }, opsi());
    await expect(ubahKegiatan(d.kxB, { id: r.id, tanggal: HARI }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(tandaiSelesai(d.kxB, { id: r.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(hapusKegiatan(d.kxB, { id: r.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(catatKegiatan(d.kxB, { tanggal: HARI, unit_id: id.l1 }, opsi())).rejects.toThrow(/Lahan tidak ditemukan di kebun ini/);
    await expect(catatKegiatan(d.kxB, { tanggal: HARI, jenis_kegiatan_id: id.jk }, opsi())).rejects.toThrow(/tidak ditemukan di kebun ini/);
    await expect(catatKegiatan(d.kxB, { tanggal: HARI, atribut: { cuaca: id.cerah } }, opsi())).rejects.toThrow(/tidak ditemukan di kebun ini/);
    // hapus_foto dengan lampiran kebun lain
    const f = await catatKegiatan(G, { tanggal: HARI, foto: [foto()] }, opsi());
    const [lf] = await fotoKegiatan(G, f.id);
    const milikB = await catatKegiatan(d.kxB, { tanggal: HARI }, opsi());
    await expect(ubahKegiatan(d.kxB, { id: milikB.id, tanggal: HARI, hapus_foto: [lf.id] }, opsi())).rejects.toThrow(/Foto lama tidak ditemukan/);
    expect((await A.ambil(G, S.kegiatan, r.id))!.uraian).toBe("milik kebun uji");
    expect(await A.ambil(G, S.lampiran, lf.id)).not.toBeNull();
    // Riwayat ditulis di kebun B untuk baris B saja.
    const rw = await A.riwayatUsaha(d.kxB, { tabel: "kegiatan", baris_id: r.id });
    expect(rw).toEqual([]);
  });
});

describe("fungsi murni peringatan", () => {
  it("gabungBahan menjumlah, kosong tetap kosong bila semua kosong", () => {
    expect(
      gabungBahan([
        { bahan_id: "a", jumlah: 1 },
        { bahan_id: "b", jumlah: null },
        { bahan_id: "a", jumlah: 2 },
        { bahan_id: "b", jumlah: null },
        { bahan_id: "c", jumlah: null },
        { bahan_id: "c", jumlah: 3 },
      ]),
    ).toEqual({
      bahan: [
        { bahan_id: "a", jumlah: 3 },
        { bahan_id: "b", jumlah: null },
        { bahan_id: "c", jumlah: 3 },
      ],
      ganda: ["a", "b", "c"],
    });
  });

  it("peringatanStok memakai sisa + pemakaian lama dan mengabaikan galat biner", () => {
    const info = new Map([["a", { bahan_id: "a", nama: "A", satuan: "kg" }]]);
    const sisa = new Map([["a", 0.3 - (0.1 + 0.2)]]);
    expect(peringatanStok({ bahan: [{ bahan_id: "a", jumlah: 0 }], sisa, pakaiLama: new Map(), info })).toEqual([]);
    // 0,3 − 0,1 = 0,19999999999999998: memakai 0,2 bukan melebihi stok.
    expect(peringatanStok({ bahan: [{ bahan_id: "a", jumlah: 0.2 }], sisa: new Map([["a", 0.3 - 0.1]]), pakaiLama: new Map(), info })).toEqual([]);
    expect(peringatanStok({ bahan: [{ bahan_id: "a", jumlah: 2 }], sisa: new Map([["a", 1]]), pakaiLama: new Map([["a", 1]]), info })).toEqual([]);
    expect(peringatanStok({ bahan: [{ bahan_id: "a", jumlah: 2.5 }], sisa: new Map([["a", 1]]), pakaiLama: new Map([["a", 1]]), info })).toHaveLength(1);
  });
});

// Pastikan uji tidak pernah menulis ke data/.
describe("berkas uji", () => {
  it("foto kegiatan ditulis di bawah SAWALA_BERKAS_DIR sementara", async () => {
    const r = await catatKegiatan(G, { tanggal: HARI, foto: [foto()] }, opsi());
    const [f] = await A.daftar(G, S.lampiran, { saring: and(eq(S.lampiran.pemilik_jenis, "kegiatan"), eq(S.lampiran.pemilik_id, r.id)) });
    expect(fs.existsSync(path.join(akar, f.berkas))).toBe(true);
    expect(A.akarBerkas()).toBe(akar);
  });
});
