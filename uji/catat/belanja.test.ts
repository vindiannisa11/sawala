/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah belanja K2 (rancangan Tahap 2 §3.3, §3.4, §7; Kritik 3, 5, 10, 20): nomor bukti, Tindakan dari isi,
 * bahan saprodi, nota (kunci_asal, baris ketiga, gabung nota orang lain, ubah tanggal nota), kunci musim, DP → hutang,
 * aset, isian upah, tandai lunas kasbon, diperiksa, foto, hapus, kiriman ulang, peringatan, dan sisa dana operasional
 * sesudah simpan (hitungUsaha).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { catatBelanja, ubahBelanja, hapusBelanja, simpanBelanja } from "@/inti/catat/belanja/belanja";
import { tandaiKasbonLunas } from "@/inti/catat/belanja/kasbon";
import { isianUpah } from "@/inti/catat/belanja/upah";
import { peringatanBiayaUmum, peringatanDanaOperasional } from "@/inti/catat/belanja/peringatan";
import { MenungguKirimanAsal } from "@/inti/catat/bersama/galat";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-03";
const opsi = (o: Record<string, unknown> = {}) => ({ hariIni: HARI, ...o });
const kunci = () => crypto.randomBytes(16).toString("hex");
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const foto = () => new Blob([JPEG], { type: "image/jpeg" });

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
let akar: string;
const akarLama = process.env.SAWALA_BERKAS_DIR;
const id: Record<string, string> = {};

async function segarkan() {
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
}

async function hitung(kx: A.Konteks = P) {
  return A.hitungUsaha(kx, { hariIni: HARI });
}

async function baris(tid: string) {
  return (await A.ambil(P, S.transaksi, tid, { termasukTerhapus: true }))!;
}

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-belanja-"));
  process.env.SAWALA_BERKAS_DIR = akar;
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  await segarkan();
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katUpah = await b(S.kategori, { nama: "Tenaga Kerja", peran: "tenaga_kerja" });
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katAlat = await b(S.kategori, { nama: "Alat", peran: "alat" });
  id.katTanah = await b(S.kategori, { nama: "Tanah", peran: "tanah" });
  id.katKasbon = await b(S.kategori, { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" });
  id.katLain = await b(S.kategori, { nama: "Lain-lain" });
  id.subUpah = await b(S.sub_kategori, { nama: "Harian", kategori_id: id.katUpah, jenis: "biaya_usahatani" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subAlat = await b(S.sub_kategori, { nama: "Peralatan", kategori_id: id.katAlat, jenis: "investasi" });
  id.subTanah = await b(S.sub_kategori, { nama: "Beli Tanah", kategori_id: id.katTanah, jenis: "investasi" });
  id.subPribadi = await b(S.sub_kategori, { nama: "Pribadi", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.subUmum = await b(S.sub_kategori, { nama: "Umum", kategori_id: id.katLain, jenis: "biaya_umum" });
  id.kg = await b(S.satuan, { nama: "kg", urutan: 1 });
  id.karung = await b(S.satuan, { nama: "karung", urutan: 2 });
  id.hok = await b(S.satuan, { nama: "HOK", tanda_hok: true, urutan: 3 });
  id.urea = await b(S.bahan, { nama: "Urea", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung, isi_per_kemasan: 50 });
  id.kapur = await b(S.bahan, { nama: "Kapur", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.musim = await b(S.siklus, { nama: "M2", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01" });
  id.musimTutup = await b(S.siklus, {
    nama: "M0", tahun_usaha_id: id.th, jenis: "produksi", status: "ditutup", tanggal_buka: "2026-06-01", tanggal_tutup: "2026-08-31",
  });
  id.musimTb = await b(S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-09-01" });
  await b(S.tutup_buku, { siklus_id: id.musimTb, tanggal_tutup: "2026-11-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  id.jk = await b(S.jenis_kegiatan, { nama: "Penyiangan", sub_kategori_upah_id: id.subUpah });
  id.keg = await b(S.kegiatan, { tanggal: "2026-12-02", unit_id: id.unit, jenis_kegiatan_id: id.jk, jumlah_pekerja: 3, porsi_hok: 0.5, pekerja_harian: true });
  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-11-30", jumlah: 5_000_000 });
  await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.musim });
  await segarkan();
});

afterAll(() => {
  u?.tutup();
  if (akarLama === undefined) delete process.env.SAWALA_BERKAS_DIR;
  else process.env.SAWALA_BERKAS_DIR = akarLama;
  fs.rmSync(akar, { recursive: true, force: true });
});

const pupuk = (o: Record<string, unknown> = {}) => ({
  tanggal: HARI,
  sub_kategori_id: id.subPupuk,
  jumlah: "150.000",
  dibayar_ke: "Toko Tani",
  siklus_id: id.musim,
  ...o,
});

describe("catatBelanja: nomor bukti, kolom yang boleh ditulis, kiriman ulang", () => {
  it("nomor bukti dibuat server; no_bukti, diperiksa, hutang_id, dibuat_oleh dari isian dibuang", async () => {
    const r1 = await catatBelanja(G, pupuk({ dibayar_ke: "Toko A", no_bukti: "TR-999", diperiksa_oleh: k.pemodal.id, dibuat_oleh: k.pemodal.id }), opsi());
    const r2 = await catatBelanja(G, pupuk({ dibayar_ke: "Toko B" }), opsi());
    expect(r1.no_bukti).toMatch(/^TR-\d{3,}$/);
    expect(Number(r2.no_bukti!.slice(3))).toBe(Number(r1.no_bukti!.slice(3)) + 1);
    const t = await baris(r1.id);
    expect(t.no_bukti).toBe(r1.no_bukti);
    expect(t.diperiksa_oleh).toBeNull();
    expect(t.dibuat_oleh).toBe(k.pengelola.id);
    expect(t.hutang_id).toBeNull();
    expect(t.jumlah).toBe(150000);
    expect(t.lingkup_unit).toBe("umum");
    expect(t.status).toBe("lunas");
    expect(t.sumber_dana).toBe("dana_operasional");
  });

  it("status cicilan_hutang tidak bisa dipilih; sub kategori wajib", async () => {
    await expect(catatBelanja(P, pupuk({ status: "cicilan_hutang" }), opsi())).rejects.toThrow(/status pembayaran/);
    await expect(catatBelanja(P, pupuk({ sub_kategori_id: "" }), opsi())).rejects.toThrow(/sub kategori/);
  });

  it("kunci sama dua kali → satu baris, ulang:true, no_bukti sama; kunci jenis lain ditolak", async () => {
    const kn = kunci();
    const a = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Ulang" }), opsi({ kunci: kn }));
    const b = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Ulang" }), opsi({ kunci: kn }));
    expect(a.ulang).toBe(false);
    expect(b).toMatchObject({ id: a.id, no_bukti: a.no_bukti, ulang: true, peringatan: [] });
    const semua = await A.daftar(P, S.transaksi, { saring: eq(S.transaksi.dibayar_ke, "Toko Ulang") });
    expect(semua).toHaveLength(1);
    await expect(tandaiKasbonLunas(G, { id: a.id }, opsi({ kunci: kn }))).rejects.toThrow(/catatan lain/);
  });

  it("lahan mengisi lingkup unit; simpanBelanja memilih buat atau ubah dari id", async () => {
    const r = await simpanBelanja(G, pupuk({ dibayar_ke: "Toko Lahan", unit_id: id.unit }), opsi());
    expect((await baris(r.id)).lingkup_unit).toBe("unit");
    const r2 = await simpanBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko Lahan", jumlah: "160.000" }), opsi());
    expect(r2.id).toBe(r.id);
    const t = await baris(r.id);
    expect(t.jumlah).toBe(160000);
    expect(t.lingkup_unit).toBe("umum");
  });
});

describe("Tindakan dari isi (§3.3)", () => {
  it("Pengelola Kas Pemodal ditolak bila izin mati, boleh bila izin hidup; ubah ke Kas Pemodal ditolak", async () => {
    await expect(catatBelanja(G, pupuk({ sumber_dana: "kas_pemodal", dibayar_ke: "Toko KP" }), opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
    const r = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Balik" }), opsi());
    await expect(ubahBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko Balik", sumber_dana: "kas_pemodal" }), opsi())).rejects.toBeInstanceOf(
      A.AksesDitolak,
    );
    expect((await baris(r.id)).sumber_dana).toBe("dana_operasional");

    await A.ubahPengaturanUsaha(P, { izin_catat_kas_pemodal: true });
    await segarkan();
    const ok = await catatBelanja(G, pupuk({ sumber_dana: "kas_pemodal", dibayar_ke: "Toko KP" }), opsi());
    expect((await baris(ok.id)).sumber_dana).toBe("kas_pemodal");
    await A.ubahPengaturanUsaha(P, { izin_catat_kas_pemodal: false });
    await segarkan();
    // Baris Kas Pemodal milik sendiri tidak bisa diubah lagi sesudah izin dimatikan (Tindakan baris lama).
    await expect(ubahBelanja(G, pupuk({ id: ok.id, dibayar_ke: "Toko KP" }), opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  it("Pengelola tidak bisa mengubah entri Pemodal", async () => {
    const r = await catatBelanja(P, pupuk({ dibayar_ke: "Toko Pemodal" }), opsi());
    await expect(ubahBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko Pemodal", jumlah: 1 }), opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(hapusBelanja(G, { id: r.id }, opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
  });
});

describe("saprodi bahan + satuan beli", () => {
  it("satuan_id diisi dari bahan; kemasan tanpa isi memberi W-KEMASAN; bahan tanpa banyaknya ditolak", async () => {
    const a = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Bahan 1", bahan_id: id.urea, satuan_beli: "kemasan", kuantitas: "2", satuan_id: id.hok }), opsi());
    expect((await baris(a.id)).satuan_id).toBe(id.karung);
    expect(a.peringatan.map((p) => p.kode)).not.toContain("W-KEMASAN");
    const b = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Bahan 2", bahan_id: id.kapur, satuan_beli: "pakai", kuantitas: "10" }), opsi());
    expect((await baris(b.id)).satuan_id).toBe(id.kg);
    const c = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Bahan 3", bahan_id: id.kapur, satuan_beli: "kemasan", kuantitas: "1" }), opsi());
    expect(c.peringatan.map((p) => p.kode)).toContain("W-KEMASAN");
    await expect(catatBelanja(G, pupuk({ dibayar_ke: "Toko Bahan 4", bahan_id: id.urea, satuan_beli: "pakai" }), opsi())).rejects.toThrow(/banyaknya/);
    // Stok bertambah: 2 karung × 50 kg Urea (ST-1).
    const h = await hitung();
    expect(h.inti.stok.bahan.find((x: any) => x.bahan_id === id.urea)?.dibeli).toBe(100);
  });
});

describe("nota (Kritik 3)", () => {
  it("baris kedua lewat kunci_asal membuat nota; baris ketiga ke baris pertama memakai nota yang sama", async () => {
    const k1 = kunci();
    const l1 = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Nota", jumlah: "10.000" }), opsi({ kunci: k1 }));
    expect((await baris(l1.id)).nota_id).toBeNull();
    expect(l1.tawaran).toBeUndefined();
    // Tanggal dan dibayar ke baris kedua dipaksa dari baris pertama.
    const l2 = await catatBelanja(G, pupuk({ dibayar_ke: "Lain", tanggal: "2026-12-01", jumlah: "20.000" }), opsi({ kunci: kunci(), kunci_asal: k1 }));
    const t1 = await baris(l1.id);
    const t2 = await baris(l2.id);
    expect(t1.nota_id).toBeTruthy();
    expect(t2.nota_id).toBe(t1.nota_id);
    expect(t2).toMatchObject({ tanggal: HARI, dibayar_ke: "Toko Nota" });
    expect(l2.tawaran).toMatchObject({ jenis: "nota", nota_id: t1.nota_id });
    const k3 = kunci();
    const l3 = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Nota", jumlah: "30.000" }), opsi({ kunci: k3, kunci_asal: k1 }));
    expect((await baris(l3.id)).nota_id).toBe(t1.nota_id);
    const nota = await A.daftar(P, S.nota, { saring: eq(S.nota.dibayar_ke, "Toko Nota") });
    expect(nota).toHaveLength(1);
    // Baris dengan jumlah sama di nota yang sama bukan entri ganda.
    const l4 = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Nota", jumlah: "30.000" }), opsi({ kunci_asal: k3 }));
    expect(l4.peringatan.map((p) => p.kode)).not.toContain("W-GANDA");
  });

  it("kunci_asal yang belum sampai → MenungguKirimanAsal", async () => {
    await expect(catatBelanja(G, pupuk({ dibayar_ke: "Toko Tunggu" }), opsi({ kunci: kunci(), kunci_asal: kunci() }))).rejects.toBeInstanceOf(
      MenungguKirimanAsal,
    );
  });

  it("foto belanja selalu milik nota; Pengelola tidak bisa menambah barang ke nota berisi baris Pemodal", async () => {
    const r = await catatBelanja(P, pupuk({ dibayar_ke: "Toko Foto", foto: [foto()] }), opsi());
    const t = await baris(r.id);
    expect(t.nota_id).toBeTruthy();
    const lamp = await A.daftar(P, S.lampiran, { saring: and(eq(S.lampiran.pemilik_jenis, "nota"), eq(S.lampiran.pemilik_id, t.nota_id!)) });
    expect(lamp).toHaveLength(1);
    expect(r.tawaran).toMatchObject({ jenis: "nota", nota_id: t.nota_id });
    await expect(catatBelanja(G, pupuk({ nota_id: t.nota_id, jumlah: "1.000" }), opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
    // Pemodal boleh.
    const r2 = await catatBelanja(P, pupuk({ nota_id: t.nota_id, jumlah: "1.000", dibayar_ke: "abaikan" }), opsi());
    expect(await baris(r2.id)).toMatchObject({ nota_id: t.nota_id, dibayar_ke: "Toko Foto" });
  });

  it("ubah tanggal satu baris nota mengubah semua baris; ditolak bila ada baris orang lain", async () => {
    const k1 = kunci();
    const a = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Tgl", jumlah: "11.000" }), opsi({ kunci: k1 }));
    const b = await catatBelanja(G, pupuk({ jumlah: "12.000" }), opsi({ kunci_asal: k1 }));
    await ubahBelanja(G, pupuk({ id: a.id, dibayar_ke: "Toko Tgl", jumlah: "11.000", tanggal: "2026-12-02" }), opsi());
    const tb = await baris(b.id);
    expect(tb.tanggal).toBe("2026-12-02");
    expect((await A.ambil(P, S.nota, tb.nota_id!))?.tanggal).toBe("2026-12-02");
    // Pemodal menambah baris ke nota Pengelola; sesudah itu Pengelola tidak bisa mengubah tanggal nota.
    await catatBelanja(P, pupuk({ nota_id: tb.nota_id, jumlah: "13.000" }), opsi());
    await expect(ubahBelanja(G, pupuk({ id: a.id, dibayar_ke: "Toko Tgl", jumlah: "11.000", tanggal: "2026-12-03" }), opsi())).rejects.toBeInstanceOf(
      A.AksesDitolak,
    );
    expect((await baris(a.id)).tanggal).toBe("2026-12-02");
    // Menambah foto ke nota yang berisi baris Pemodal juga ditolak.
    await expect(
      ubahBelanja(G, pupuk({ id: a.id, dibayar_ke: "Toko Tgl", jumlah: "11.000", tanggal: "2026-12-02", foto: [foto()] }), opsi()),
    ).rejects.toBeInstanceOf(A.AksesDitolak);
    // Mengubah kolom lain baris sendiri tetap boleh.
    await ubahBelanja(G, pupuk({ id: a.id, dibayar_ke: "Toko Tgl", jumlah: "11.500", tanggal: "2026-12-02" }), opsi());
    expect((await baris(a.id)).jumlah).toBe(11500);
  });

  it("hapus baris terakhir nota ikut menghapus foto dan notanya", async () => {
    const r = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Hapus", foto: [foto()] }), opsi());
    const notaId = (await baris(r.id)).nota_id!;
    const h = await hapusBelanja(G, { id: r.id }, opsi({ kunci: kunci() }));
    expect(h.ids.nota).toBe(notaId);
    expect(await A.ambil(P, S.nota, notaId)).toBeNull();
    const lamp = await A.daftar(P, S.lampiran, { saring: eq(S.lampiran.pemilik_id, notaId) });
    expect(lamp).toHaveLength(0);
    await expect(hapusBelanja(G, { id: r.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
  });
});

describe("kunci musim (Kritik 5)", () => {
  it("buat dengan musim ditutup atau bertutup buku → GalatData", async () => {
    await expect(catatBelanja(P, pupuk({ siklus_id: id.musimTutup, dibayar_ke: "Toko Tutup" }), opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await expect(catatBelanja(P, pupuk({ siklus_id: id.musimTb, dibayar_ke: "Toko Tutup" }), opsi())).rejects.toThrow(PESAN_TERKUNCI);
  });
});

describe("DP → hutang sisa (§7.4)", () => {
  it("Pemodal: hutang = harga total − DP, HT-1 tidak menghitung DP; Pengelola: tanpa hutang, dengan pesan", async () => {
    const r = await catatBelanja(
      P,
      pupuk({ sub_kategori_id: id.subTanah, siklus_id: "", status: "dp", jumlah: "1.000.000", dibayar_ke: "Pak Tanah", dp: { harga_total: "4.000.000", jatuh_tempo: "2027-01-31" } }),
      opsi(),
    );
    expect(r.ids.hutang).toBeTruthy();
    const h = (await A.ambil(P, S.hutang, r.ids.hutang))!;
    expect(h).toMatchObject({ pihak: "Pak Tanah", jumlah_awal: 3_000_000, terkait: "tanah", transaksi_asal_id: r.id, jatuh_tempo: "2027-01-31" });
    expect((await baris(r.id)).hutang_id).toBeNull();
    const ht = (await hitung()).inti.hutang.hutang.find((x) => x.hutang_id === h.id)!;
    expect(ht).toMatchObject({ dibayar: 0, sisa: 3_000_000 });
    // DP asal hutang tidak bisa dihapus; ubah jumlahnya memberi peringatan hutang tidak ikut berubah.
    await expect(hapusBelanja(P, { id: r.id }, opsi())).rejects.toThrow(/asal hutang Pak Tanah/);
    const ub = await ubahBelanja(P, pupuk({ id: r.id, sub_kategori_id: id.subTanah, siklus_id: "", status: "dp", jumlah: "1.500.000", dibayar_ke: "Pak Tanah" }), opsi());
    expect(ub.peringatan.map((p) => p.kode)).toContain("W-DP-HUTANG");

    const g = await catatBelanja(G, pupuk({ status: "dp", jumlah: "50.000", dibayar_ke: "Toko DP", dp: { harga_total: "90.000" } }), opsi());
    expect(g.ids.hutang).toBeUndefined();
    expect(g.peringatan.map((p) => p.kode)).toContain("W-DP");
    expect(await A.daftar(P, S.hutang, { saring: eq(S.hutang.transaksi_asal_id, g.id) })).toHaveLength(0);
  });

  it("harga total harus lebih besar dari DP", async () => {
    await expect(
      catatBelanja(P, pupuk({ status: "dp", jumlah: "50.000", dibayar_ke: "Toko DP2", dp: { harga_total: "50.000" } }), opsi()),
    ).rejects.toThrow(/Harga total/);
  });
});

describe("aset (Kritik 10)", () => {
  it("aset baru dan tambahan pada aset yang ada (AS-1); aset pada kategori lain ditolak", async () => {
    const r = await catatBelanja(G, pupuk({ sub_kategori_id: id.subAlat, siklus_id: "", jumlah: "2.000.000", dibayar_ke: "Toko Alat", uraian: "Pompa air", aset: { pilihan: "baru", umur_tahun: "5" } }), opsi());
    const asetId = r.ids.aset;
    expect(await A.ambil(P, S.aset, asetId)).toMatchObject({ nama: "Pompa air", umur_tahun: 5 });
    expect((await baris(r.id)).aset_id).toBe(asetId);
    await catatBelanja(G, pupuk({ sub_kategori_id: id.subAlat, siklus_id: "", jumlah: "500.000", dibayar_ke: "Toko Alat 2", aset: { pilihan: "ada", aset_id: asetId } }), opsi());
    const as = (await hitung()).inti.aset.aset.find((x) => x.aset_id === asetId)!;
    expect(as.nilai_perolehan).toBe(2_500_000);
    const bukan = await catatBelanja(G, pupuk({ sub_kategori_id: id.subAlat, siklus_id: "", jumlah: "1.000", dibayar_ke: "Toko Alat 3", aset: { pilihan: "bukan" } }), opsi());
    expect((await baris(bukan.id)).aset_id).toBeNull();
    await expect(catatBelanja(G, pupuk({ dibayar_ke: "Toko Alat 4", aset: { pilihan: "baru", nama: "X" } }), opsi())).rejects.toThrow(/Alat atau Infrastruktur/);
    await expect(catatBelanja(G, pupuk({ dibayar_ke: "Toko Alat 5", aset: { pilihan: "ada", aset_id: asetId } }), opsi())).rejects.toThrow(/Alat atau Infrastruktur/);
    // Ubah ke kategori lain melepas aset dengan peringatan.
    const ub = await ubahBelanja(G, pupuk({ id: bukan.id, dibayar_ke: "Toko Alat 3", jumlah: "1.000", aset: { pilihan: "ada", aset_id: asetId }, sub_kategori_id: id.subAlat, siklus_id: "" }), opsi());
    expect((await baris(bukan.id)).aset_id).toBe(asetId);
    const lepas = await ubahBelanja(G, pupuk({ id: bukan.id, dibayar_ke: "Toko Alat 3", jumlah: "1.000" }), opsi());
    expect(lepas.peringatan.map((p) => p.kode)).toContain("W-ASET");
    expect((await baris(bukan.id)).aset_id).toBeNull();
    expect(ub.ulang).toBe(false);
  });
});

describe("isianUpah", () => {
  it("sub dari jenis kegiatan, satuan HOK, Orang-HOK, upah per HOK, lahan, musim berjalan, tanggal kegiatan", async () => {
    const i = await isianUpah(G, id.keg);
    expect(i).toMatchObject({
      kegiatan_id: id.keg,
      tanggal: "2026-12-02",
      sub_kategori_id: id.subUpah,
      satuan_id: id.hok,
      kuantitas: 1.5,
      harga_satuan: 100000,
      jumlah: 150000,
      lingkup_unit: "unit",
      unit_id: id.unit,
      siklus_id: id.musim,
      status: "lunas",
      sumber_dana: "dana_operasional",
    });
    await expect(isianUpah(G, "tidak-ada")).rejects.toBeInstanceOf(A.TidakDitemukan);
    // Isian awal langsung bisa disimpan sebagai belanja.
    const r = await catatBelanja(G, { ...i, dibayar_ke: "Pekerja Upah" }, opsi());
    expect((await baris(r.id)).kuantitas).toBe(1.5);
  });

  it("musim berjalan yang ditutup jatuh ke Umum", async () => {
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.musimTb });
    await segarkan();
    expect((await isianUpah(G, id.keg)).siklus_id).toBeNull();
    // Musim berjalan yang masih rencana juga jatuh ke Umum.
    const rencana = ((await A.buat(P, "atur_usaha", S.siklus, { nama: "M3", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana" })) as any).id;
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: rencana });
    await segarkan();
    expect((await isianUpah(G, id.keg)).siklus_id).toBeNull();
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.musim });
    await segarkan();
  });

  it("sub kategori upah yang nonaktif tidak diisikan", async () => {
    const sub = ((await A.buat(P, "atur_usaha", S.sub_kategori, { nama: "Harian Lama", kategori_id: id.katUpah, jenis: "biaya_usahatani", aktif: false })) as any).id;
    const jk = ((await A.buat(P, "atur_usaha", S.jenis_kegiatan, { nama: "Pembumbunan", sub_kategori_upah_id: sub })) as any).id;
    const keg = ((await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-02", jenis_kegiatan_id: jk, jumlah_pekerja: 2, porsi_hok: 1, pekerja_harian: true })) as any).id;
    const i = await isianUpah(G, keg);
    expect(i).toMatchObject({ sub_kategori_id: null, kuantitas: 2, lingkup_unit: "umum", unit_id: null });
  });
});

describe("tandaiKasbonLunas", () => {
  it("hapus dari TK-12, hanya status yang berubah; boleh untuk kasbon terlihat milik akun lain; bukan kasbon ditolak", async () => {
    const r = await catatBelanja(
      P,
      pupuk({ sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "2", harga_satuan: "100.000", jumlah: "200.000", status: "kasbon", dibayar_ke: "Pekerja Kasbon" }),
      opsi(),
    );
    const sebelum = (await hitung()).inti.tenaga_kerja.kasbon;
    const lama = await baris(r.id);
    const kn = kunci();
    const l = await tandaiKasbonLunas(G, { id: r.id }, opsi({ kunci: kn }));
    expect(l).toMatchObject({ id: r.id, no_bukti: r.no_bukti, ulang: false });
    expect((await tandaiKasbonLunas(G, { id: r.id }, opsi({ kunci: kn }))).ulang).toBe(true);
    const baru = await baris(r.id);
    const sesudah = (await hitung()).inti.tenaga_kerja.kasbon;
    expect(sesudah.banyak).toBe(sebelum.banyak - 1);
    expect(sesudah.jumlah).toBe(sebelum.jumlah - 200000);
    const { status: s1, diubah_pada: d1, ...isiLama } = lama;
    const { status: s2, diubah_pada: d2, ...isiBaru } = baru;
    expect([s1, s2]).toEqual(["kasbon", "lunas"]);
    expect(d2).not.toBe(d1);
    expect(isiBaru).toEqual(isiLama);
    await expect(tandaiKasbonLunas(G, { id: r.id }, opsi())).rejects.toThrow(/bukan kasbon/);
    const bukanUpah = await catatBelanja(G, pupuk({ status: "kasbon", dibayar_ke: "Toko Kasbon" }), opsi());
    await expect(tandaiKasbonLunas(G, { id: bukanUpah.id }, opsi())).rejects.toThrow(/tenaga kerja/);
  });

  it("banyaknya HOK boleh ikut diubah; kasbon Kas Pemodal tidak terlihat Pengelola → TidakDitemukan", async () => {
    const r = await catatBelanja(
      P,
      pupuk({ sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "3", harga_satuan: "100.000", jumlah: "300.000", status: "kasbon", dibayar_ke: "Pekerja 2" }),
      opsi(),
    );
    await tandaiKasbonLunas(P, { id: r.id, kuantitas: "2,5" }, opsi());
    expect(await baris(r.id)).toMatchObject({ status: "lunas", kuantitas: 2.5, jumlah: 300000 });
    const kp = await catatBelanja(
      P,
      pupuk({ sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "1", jumlah: "100.000", status: "kasbon", sumber_dana: "kas_pemodal", dibayar_ke: "Pekerja 3" }),
      opsi(),
    );
    await expect(tandaiKasbonLunas(G, { id: kp.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
  });
});

describe("diperiksa (§3.3)", () => {
  it("ubah oleh pengguna selain pemeriksa mengosongkan tanda diperiksa; ubah oleh pemeriksa tidak", async () => {
    const r = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Periksa" }), opsi());
    await A.ubah(P, "periksa_entri", S.transaksi, r.id, { diperiksa_oleh: k.pemodal.id, diperiksa_pada: "2026-12-03T00:00:00Z" });
    await ubahBelanja(P, pupuk({ id: r.id, dibayar_ke: "Toko Periksa", uraian: "oleh pemeriksa" }), opsi());
    expect((await baris(r.id)).diperiksa_oleh).toBe(k.pemodal.id);
    await ubahBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko Periksa", uraian: "oleh Pengelola" }), opsi());
    expect(await baris(r.id)).toMatchObject({ diperiksa_oleh: null, diperiksa_pada: null });
  });
});

describe("peringatan dan sisa dana operasional sesudah simpan", () => {
  it("sisa DO (DO-5) turun tepat sebesar jumlah; W-TALANGAN bila melebihi sisa; ubah tidak menghitung baris lama dua kali", async () => {
    // Uji sebelumnya sudah memakai dana; kirim dana tambahan agar sisa tepat 1.000.000.
    const s0 = (await hitung()).inti.dana.sisa_bersih;
    await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-01", jumlah: 1_000_000 - s0 });
    const awal = (await hitung()).inti.dana.sisa_bersih;
    expect(awal).toBe(1_000_000);
    const r = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Sisa", jumlah: 123_000 }), opsi());
    expect(r.peringatan.map((p) => p.kode)).not.toContain("W-TALANGAN");
    const sesudah = await hitung(G);
    expect(sesudah.inti.dana.sisa_bersih).toBe(awal - 123_000);
    expect(sesudah.inti.kartu.sisa_dana_operasional.nilai).toBe(awal - 123_000);
    // Mengubah baris yang sama ke seluruh sisa (termasuk dirinya) tidak memicu talangan.
    const ub = await ubahBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko Sisa", jumlah: awal }), opsi());
    expect(ub.peringatan.map((p) => p.kode)).not.toContain("W-TALANGAN");
    expect((await hitung()).inti.dana.sisa_bersih).toBe(0);
    const lebih = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Lebih", jumlah: 10_000 }), opsi());
    expect(lebih.peringatan.find((p) => p.kode === "W-TALANGAN")?.pesan).toMatch(/Rp 10\.000/);
    expect((await hitung()).inti.dana.talangan).toBe(10_000);
    // Kas Pemodal tidak mengurangi dana operasional dan tanpa W-TALANGAN.
    const kp = await catatBelanja(P, pupuk({ dibayar_ke: "Toko Kas", sumber_dana: "kas_pemodal", jumlah: 1_000 }), opsi());
    expect(kp.peringatan.map((p) => p.kode)).not.toContain("W-TALANGAN");
    await hapusBelanja(G, { id: r.id }, opsi());
    await hapusBelanja(G, { id: lebih.id }, opsi());
    expect((await hitung()).inti.dana.sisa_bersih).toBe(awal);
  });

  it("W-GANDA, W-TGL, W-BU-UMUM, W-BELUM-BAYAR, W-JATAH", async () => {
    await catatBelanja(G, pupuk({ dibayar_ke: "Toko Ganda", jumlah: 77_000 }), opsi());
    const g = await catatBelanja(G, pupuk({ dibayar_ke: " toko ganda ", jumlah: 77_000 }), opsi());
    const kode = g.peringatan.map((p) => p.kode);
    expect(kode).toContain("W-GANDA");
    const t = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Lama", tanggal: "2026-11-01", siklus_id: "", status: "belum_bayar" }), opsi());
    expect(t.peringatan.map((p) => p.kode)).toEqual(expect.arrayContaining(["W-TGL", "W-BU-UMUM", "W-BELUM-BAYAR"]));
    const umum = await catatBelanja(G, pupuk({ sub_kategori_id: id.subUmum, siklus_id: "", dibayar_ke: "Toko Umum" }), opsi());
    expect(umum.peringatan.map((p) => p.kode)).not.toContain("W-BU-UMUM");
    // Jatah 400.000 per minggu (bawaan): pribadi 300.000 lalu 150.000 → W-JATAH pada yang kedua.
    const p1 = await catatBelanja(G, pupuk({ sub_kategori_id: id.subPribadi, siklus_id: "", dibayar_ke: "Warung", jumlah: 300_000 }), opsi());
    expect(p1.peringatan.map((p) => p.kode)).not.toContain("W-JATAH");
    const p2 = await catatBelanja(G, pupuk({ sub_kategori_id: id.subPribadi, siklus_id: "", dibayar_ke: "Warung 2", jumlah: 150_000 }), opsi());
    expect(p2.peringatan.map((p) => p.kode)).toContain("W-JATAH");
    // Tanpa peringatan (uji D2): bahan peringatan basis data dilewati.
    const tp = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Ganda", jumlah: 77_000 }), opsi({ tanpaPeringatan: true }));
    expect(tp.peringatan.map((p) => p.kode)).not.toContain("W-GANDA");
  });
});

describe("kiriman ulang, baris tak terlihat, cicilan, nota kosong, DP Pengelola", () => {
  it("kiriman ulang tetap berhasil walau izin sudah dimatikan sesudah kiriman pertama", async () => {
    await A.ubahPengaturanUsaha(P, { izin_catat_kas_pemodal: true });
    await segarkan();
    const kn = kunci();
    const a = await catatBelanja(G, pupuk({ sumber_dana: "kas_pemodal", dibayar_ke: "Toko Ulang KP" }), opsi({ kunci: kn }));
    await A.ubahPengaturanUsaha(P, { izin_catat_kas_pemodal: false });
    await segarkan();
    const b = await catatBelanja(G, pupuk({ sumber_dana: "kas_pemodal", dibayar_ke: "Toko Ulang KP" }), opsi({ kunci: kn }));
    expect(b).toMatchObject({ id: a.id, no_bukti: a.no_bukti, ulang: true });
  });

  it("baris Kas Pemodal milik Pemodal tidak terlihat Pengelola → TidakDitemukan (bukan AksesDitolak)", async () => {
    const r = await catatBelanja(P, pupuk({ sumber_dana: "kas_pemodal", dibayar_ke: "Toko Rahasia" }), opsi());
    await expect(ubahBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko Rahasia" }), opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(hapusBelanja(G, { id: r.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("baris pembayaran hutang (cicilan) tidak bisa diubah lewat belanja, juga oleh Pemodal", async () => {
    const h = await A.buat(P, "kelola_dana_hutang", S.hutang, { tanggal: HARI, pihak: "Pak Cicil", jumlah_awal: 500_000 });
    const c = await A.buat(P, "kelola_dana_hutang", S.transaksi, {
      tanggal: HARI, no_bukti: "CIC-1", sub_kategori_id: id.subTanah, jumlah: 100_000, status: "cicilan_hutang", hutang_id: h.id,
      sumber_dana: "kas_pemodal", lingkup_unit: "umum",
    });
    await expect(ubahBelanja(P, pupuk({ id: c.id, sub_kategori_id: id.subTanah, siklus_id: "", sumber_dana: "kas_pemodal", status: "lunas" }), opsi())).rejects.toThrow(
      /Buku › Hutang/,
    );
    expect((await baris(c.id))).toMatchObject({ status: "cicilan_hutang", hutang_id: h.id });
  });

  it("nota tanpa baris hidup buatan akun lain tidak bisa dimasuki Pengelola", async () => {
    const n = await A.buat(P, "catat_belanja_dana_operasional", S.nota, { tanggal: HARI, dibayar_ke: "Toko Kosong" });
    await expect(catatBelanja(G, pupuk({ nota_id: n.id }), opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  it("Pengelola mengubah baris sendiri menjadi DP: tersimpan tanpa hutang, dengan W-DP", async () => {
    const r = await catatBelanja(G, pupuk({ dibayar_ke: "Toko DP Ubah", jumlah: "40.000" }), opsi());
    const ub = await ubahBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko DP Ubah", jumlah: "40.000", status: "dp", dp: { harga_total: "100.000" } }), opsi());
    expect(ub.peringatan.map((p) => p.kode)).toContain("W-DP");
    expect(ub.ids.hutang).toBeUndefined();
    expect((await baris(r.id)).status).toBe("dp");
    expect(await A.daftar(P, S.hutang, { saring: eq(S.hutang.transaksi_asal_id, r.id) })).toHaveLength(0);
  });

  it("catatBelanja dengan id ditolak; tandai lunas kasbon Kas Pemodal milik sendiri ditolak sesudah izin dimatikan", async () => {
    const r = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Id" }), opsi());
    await expect(catatBelanja(G, pupuk({ id: r.id, dibayar_ke: "Toko Id" }), opsi())).rejects.toThrow(/perubahan/);
    await A.ubahPengaturanUsaha(P, { izin_catat_kas_pemodal: true });
    await segarkan();
    const kb = await catatBelanja(
      G,
      pupuk({ sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "1", jumlah: "100.000", status: "kasbon", sumber_dana: "kas_pemodal", dibayar_ke: "Pekerja KP" }),
      opsi(),
    );
    await A.ubahPengaturanUsaha(P, { izin_catat_kas_pemodal: false });
    await segarkan();
    await expect(tandaiKasbonLunas(G, { id: kb.id }, opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
    expect((await baris(kb.id)).status).toBe("kasbon");
  });

  it("W-GANDA tidak menunjuk baris itu sendiri (ubah) atau baris pertama nota yang sama (kunci_asal)", async () => {
    const k1 = kunci();
    const a = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Swa", jumlah: "33.000" }), opsi({ kunci: k1 }));
    const b = await catatBelanja(G, pupuk({ jumlah: "33.000" }), opsi({ kunci_asal: k1 }));
    expect(b.peringatan.map((p) => p.kode)).not.toContain("W-GANDA");
    const c = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Swa Lain", jumlah: "34.000" }), opsi());
    const ub = await ubahBelanja(G, pupuk({ id: c.id, dibayar_ke: "Toko Swa Lain", jumlah: "34.000", uraian: "ubah" }), opsi());
    expect(ub.peringatan.map((p) => p.kode)).not.toContain("W-GANDA");
    expect(a.ulang).toBe(false);
  });

  it("tandai lunas oleh selain pemeriksa mengosongkan tanda diperiksa", async () => {
    const r = await catatBelanja(
      G,
      pupuk({ sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "1", harga_satuan: "100.000", jumlah: "100.000", status: "kasbon", dibayar_ke: "Pekerja Periksa" }),
      opsi(),
    );
    await A.ubah(P, "periksa_entri", S.transaksi, r.id, { diperiksa_oleh: k.pemodal.id, diperiksa_pada: "2026-12-03T00:00:00Z" });
    await tandaiKasbonLunas(G, { id: r.id }, opsi());
    expect(await baris(r.id)).toMatchObject({ status: "lunas", diperiksa_oleh: null, diperiksa_pada: null });
  });
});

describe("peringatan murni (belanja/peringatan.ts)", () => {
  const minggu = "2026-11-30";
  const potret = { sisa_bersih: 1_000_000, jatah_per_minggu: 400_000, pribadi_per_minggu: new Map([[minggu, 300_000]]), sisa_jatah_minggu_ini: 100_000 };
  const dampak = (nilai: number, pribadi: boolean, tanggal = HARI) => ({ nilai, sumber_dana: "dana_operasional", pribadi, tanggal });
  it("W-JATAH: ubah baris pribadi minggu yang sama tidak menghitung nilai lamanya dua kali", () => {
    expect(peringatanDanaOperasional(dampak(350_000, true), dampak(300_000, true), potret).map((p) => p.kode)).not.toContain("W-JATAH");
    expect(peringatanDanaOperasional(dampak(350_000, true), null, potret).map((p) => p.kode)).toContain("W-JATAH");
    // Baris lama di minggu lain tidak dikurangkan.
    expect(peringatanDanaOperasional(dampak(350_000, true), dampak(300_000, true, "2026-11-20"), potret).map((p) => p.kode)).toContain("W-JATAH");
  });
  it("W-JATAH hanya untuk belanja pribadi; W-BU-UMUM tidak untuk sewa", () => {
    expect(peringatanDanaOperasional(dampak(350_000, false), null, potret).map((p) => p.kode)).not.toContain("W-JATAH");
    expect(peringatanBiayaUmum({ jenis: "biaya_usahatani", siklus_id: null, peran: "sewa" })).toEqual([]);
    expect(peringatanBiayaUmum({ jenis: "biaya_usahatani", siklus_id: null, peran: "saprodi" }).map((p) => p.kode)).toEqual(["W-BU-UMUM"]);
  });
});

describe("nota: dua baris serentak menunjuk baris pertama yang sama (Kritik 3)", () => {
  it("tetap satu nota untuk ketiga baris", async () => {
    const k1 = kunci();
    const l1 = await catatBelanja(G, pupuk({ dibayar_ke: "Toko Balapan", jumlah: "1.000" }), opsi({ kunci: k1 }));
    const [l2, l3] = await Promise.all([
      catatBelanja(G, pupuk({ jumlah: "2.000" }), opsi({ kunci: kunci(), kunci_asal: k1 })),
      catatBelanja(G, pupuk({ jumlah: "3.000" }), opsi({ kunci: kunci(), kunci_asal: k1 })),
    ]);
    const semua = await Promise.all([l1, l2, l3].map((r) => baris(r.id)));
    expect(semua[0].nota_id).toBeTruthy();
    expect(new Set(semua.map((t) => t.nota_id)).size).toBe(1);
    expect(await A.daftar(P, S.nota, { saring: eq(S.nota.dibayar_ke, "Toko Balapan") })).toHaveLength(1);
  });
});

describe("kunci musim pada ubah, hapus, tandai lunas, dan bergabung ke nota (Kritik 5; berlaku juga untuk Pemodal)", () => {
  it("baris di musim yang sudah bertutup buku tidak bisa diubah, dihapus, ditandai lunas, atau ditambah barang", async () => {
    const musim = ((await A.buat(P, "atur_usaha", S.siklus, {
      nama: "M-Kunci", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01",
    })) as any).id as string;
    const polos = await catatBelanja(P, pupuk({ siklus_id: musim, dibayar_ke: "Toko Kunci" }), opsi());
    const kasbon = await catatBelanja(
      P,
      pupuk({ sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "1", harga_satuan: "100.000", jumlah: "100.000", status: "kasbon", siklus_id: musim, dibayar_ke: "Pekerja Kunci" }),
      opsi(),
    );
    const berfoto = await catatBelanja(P, pupuk({ siklus_id: musim, dibayar_ke: "Toko Kunci Foto", foto: [foto()] }), opsi());
    const notaId = (await baris(berfoto.id)).nota_id!;
    await A.buat(P, "atur_usaha", S.tutup_buku, { siklus_id: musim, tanggal_tutup: HARI, angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
    await segarkan();

    await expect(ubahBelanja(P, pupuk({ id: polos.id, siklus_id: musim, dibayar_ke: "Toko Kunci", jumlah: "1" }), opsi())).rejects.toThrow(PESAN_TERKUNCI);
    // Memindahkan ke musim terbuka juga ditolak (baris lamanya terkunci).
    await expect(ubahBelanja(P, pupuk({ id: polos.id, dibayar_ke: "Toko Kunci" }), opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await expect(hapusBelanja(P, { id: polos.id }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await expect(tandaiKasbonLunas(P, { id: kasbon.id }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    await expect(catatBelanja(P, pupuk({ nota_id: notaId, jumlah: "1.000" }), opsi())).rejects.toThrow(PESAN_TERKUNCI);
    expect(await baris(polos.id)).toMatchObject({ jumlah: 150000, dihapus_pada: null });
    expect((await baris(kasbon.id)).status).toBe("kasbon");
    expect(await A.daftar(P, S.transaksi, { saring: eq(S.transaksi.nota_id, notaId) })).toHaveLength(1);
  });
});

describe("isolasi kebun (Kritik 11): id kebun A tidak bisa dipakai dari kebun B", () => {
  it("ubah, hapus, tandai lunas, nota, sub, lahan, musim, aset, kunci_asal, isian upah", async () => {
    const usahaB = await A.buatUsaha(u.db, k.pemodal, { nama: "Kebun B", modul: "tanaman", isi_awal: null });
    const B = await A.konteksUsaha(u.db, k.pemodal, usahaB);
    const kat = ((await A.buat(B, "atur_usaha", S.kategori, { nama: "Saprodi", peran: "saprodi" })) as any).id as string;
    const subB = ((await A.buat(B, "atur_usaha", S.sub_kategori, { nama: "Pupuk", kategori_id: kat, jenis: "biaya_usahatani" })) as any).id as string;
    const katAlat = ((await A.buat(B, "atur_usaha", S.kategori, { nama: "Alat", peran: "alat" })) as any).id as string;
    const subAlatB = ((await A.buat(B, "atur_usaha", S.sub_kategori, { nama: "Peralatan", kategori_id: katAlat, jenis: "investasi" })) as any).id as string;

    // Baris di kebun A (oleh Pemodal yang sama, agar buku kiriman pengguna yang sama ikut diuji).
    const kA = kunci();
    const rA = await catatBelanja(P, pupuk({ dibayar_ke: "Toko A", foto: [foto()] }), opsi({ kunci: kA }));
    const notaA = (await baris(rA.id)).nota_id!;
    const kasbonA = await catatBelanja(
      P,
      pupuk({ sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "1", jumlah: "100.000", status: "kasbon", dibayar_ke: "Pekerja A" }),
      opsi(),
    );
    const asetA = ((await A.buat(P, "catat_belanja_dana_operasional", S.aset, { nama: "Aset A" })) as any).id as string;

    const isianB = (o: Record<string, unknown> = {}) => ({ tanggal: HARI, sub_kategori_id: subB, jumlah: "1.000", dibayar_ke: "Toko B", ...o });
    await expect(ubahBelanja(B, isianB({ id: rA.id }), opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(hapusBelanja(B, { id: rA.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(tandaiKasbonLunas(B, { id: kasbonA.id }, opsi())).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(catatBelanja(B, isianB({ nota_id: notaA }), opsi())).rejects.toThrow(/Nota tidak ditemukan/);
    await expect(catatBelanja(B, isianB({ sub_kategori_id: id.subPupuk }), opsi())).rejects.toBeInstanceOf(A.GalatData);
    await expect(catatBelanja(B, isianB({ unit_id: id.unit }), opsi())).rejects.toBeInstanceOf(A.GalatData);
    await expect(catatBelanja(B, isianB({ siklus_id: id.musim }), opsi())).rejects.toBeInstanceOf(A.GalatData);
    await expect(catatBelanja(B, isianB({ sub_kategori_id: subAlatB, aset: { pilihan: "ada", aset_id: asetA } }), opsi())).rejects.toBeInstanceOf(A.GalatData);
    await expect(catatBelanja(B, isianB(), opsi({ kunci: kunci(), kunci_asal: kA }))).rejects.toBeInstanceOf(MenungguKirimanAsal);
    await expect(isianUpah(B, id.keg)).rejects.toBeInstanceOf(A.TidakDitemukan);

    // Kebun A tidak berubah; kebun B tidak mendapat baris dari percobaan di atas.
    expect(await baris(rA.id)).toMatchObject({ dibayar_ke: "Toko A", dihapus_pada: null });
    expect((await baris(kasbonA.id)).status).toBe("kasbon");
    expect(await A.daftar(B, S.transaksi)).toHaveLength(0);
  });
});
