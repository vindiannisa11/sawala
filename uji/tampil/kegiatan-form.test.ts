/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Pemuat pilihan formulir Catat kegiatan (slice L2; rancangan Tahap 2 §4 "Form option loaders", §6.0; alur S2, C2,
 * C3, C7, C8): DTO dengan kolom tetap (allowlist), tanpa isi transaksi untuk Pengelola, daftar aktif saja kecuali yang
 * dipegang catatan yang diubah, sisa stok, saran uraian per jenis, lahan terakhir, dan alasan hanya-baca.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { muatKonteksKunci, PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import {
  muatOpsiKegiatan,
  muatAwalKegiatan,
  alasanBacaSaja,
  KOLOM_OPSI_KEGIATAN,
  KOLOM_AWAL_KEGIATAN,
} from "@/app/k/[usahaId]/catatan/kegiatan/opsi";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-03";
let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nKunci = 0;
const kunciBaru = () => (++nKunci).toString(16).padStart(32, "0");

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (kx: A.Konteks, t: A.Tindakan, tabel: any, nilai: any) => ((await A.buat(kx, t, tabel, nilai)) as any).id as string;
  id.kg = await b(P, "atur_usaha", S.satuan, { nama: "kg" });
  id.satuanMati = await b(P, "atur_usaha", S.satuan, { nama: "karung lama", aktif: false });
  id.pupuk = await b(P, "atur_usaha", S.bahan, { nama: "Pupuk Uji", satuan_pakai_id: id.kg, stok_awal: 10 });
  id.bahanMati = await b(P, "atur_usaha", S.bahan, { nama: "Bahan Lama", satuan_pakai_id: id.kg, aktif: false });
  id.l1 = await b(P, "atur_usaha", S.unit, { kode: "L1", ukuran: 1000 });
  id.l2 = await b(P, "atur_usaha", S.unit, { kode: "L2", ukuran: 500 });
  id.lMati = await b(P, "atur_usaha", S.unit, { kode: "L0", ukuran: 100, aktif: false });
  id.jk = await b(P, "atur_usaha", S.jenis_kegiatan, { nama: "Pemupukan Uji" });
  id.jk2 = await b(P, "atur_usaha", S.jenis_kegiatan, { nama: "Semprot Uji" });
  id.jkMati = await b(P, "atur_usaha", S.jenis_kegiatan, { nama: "Kerja Lama", aktif: false });
  id.cerah = await b(P, "atur_usaha", S.pilihan, { daftar: "cuaca", nama: "Cerah" });
  id.cuacaMati = await b(P, "atur_usaha", S.pilihan, { daftar: "cuaca", nama: "Kabut", aktif: false });
  id.bentuk = await b(P, "atur_usaha", S.pilihan, { daftar: "bentuk_hasil", nama: "Tongkol" });
  id.th = await b(P, "atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-01-01", akhir: "2027-12-31" });
  id.mTutup = await b(P, "atur_usaha", S.siklus, {
    nama: "M0", tahun_usaha_id: id.th, jenis: "produksi", status: "ditutup", tanggal_buka: "2026-06-01", tanggal_tutup: "2026-08-31",
  });
  id.mTb = await b(P, "atur_usaha", S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-10-01" });
  await b(P, "atur_usaha", S.tutup_buku, {
    siklus_id: id.mTb, tanggal_tutup: "2026-10-31", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
  });
  // Transaksi Kas Pemodal: tidak boleh muncul sedikit pun di DTO formulir Pengelola.
  id.katUpah = await b(P, "atur_usaha", S.kategori, { nama: "Upah", peran: "tenaga_kerja" });
  id.sub = await b(P, "atur_usaha", S.sub_kategori, { nama: "Harian", kategori_id: id.katUpah, jenis: "biaya_usahatani" });
  await b(P, "catat_kas_pemodal", S.transaksi, {
    tanggal: "2026-12-01", no_bukti: "TR-001", sumber_dana: "kas_pemodal", sub_kategori_id: id.sub, lingkup_unit: "umum",
    dibayar_ke: "Pak Rahasia Kas", uraian: "Upah rahasia kas", jumlah: 7654321,
  });

  const catat = (kx: A.Konteks, isian: Record<string, unknown>) => catatKegiatan(kx, isian, { hariIni: HARI, kunci: kunciBaru() });
  // Pemodal: kegiatan selesai memakai 3 kg pupuk di L1 (sisa 7), cuaca cerah.
  id.kP = (await catat(P, {
    tanggal: "2026-12-02", unit_id: id.l1, jenis_kegiatan_id: id.jk, uraian: "Pupuk susulan", jumlah_pekerja: "2", pekerja_harian: "ya",
    status: "selesai", atribut: { cuaca: id.cerah }, bahan: [{ bahan_id: id.pupuk, jumlah: "3" }],
  })).id;
  // Pengelola: tujuh kegiatan jenis pertama (saran paling banyak 5) lalu satu di L2 (lahan terakhir).
  for (let i = 1; i <= 7; i++) {
    await catat(G, { tanggal: `2026-11-${String(10 + i).padStart(2, "0")}`, unit_id: id.l1, jenis_kegiatan_id: id.jk, uraian: `Uraian ${i}`, status: "selesai" });
  }
  await catat(G, { tanggal: "2026-11-20", unit_id: id.l1, jenis_kegiatan_id: id.jk, uraian: "uraian 7", status: "selesai" });
  id.kG = (await catat(G, { tanggal: "2026-12-03", unit_id: id.l2, jenis_kegiatan_id: id.jk2, uraian: "Semprot gulma", status: "rencana" })).id;
});
afterAll(() => u?.tutup());

async function opsiUntuk(kx: A.Konteks, lama?: { kegiatan_id: string }) {
  const hasil = await A.hitungUsaha(kx, { hariIni: HARI });
  if (!lama) return muatOpsiKegiatan(kx, hasil, HARI);
  const kg = (await A.ambil(kx, S.kegiatan, lama.kegiatan_id))!;
  const awal = await muatAwalKegiatan(kx, kg);
  return muatOpsiKegiatan(kx, hasil, HARI, { kegiatan: kg, bahanIds: awal.bahan.map((b) => b.bahan_id) });
}

describe("muatOpsiKegiatan: allowlist DTO", () => {
  it("kolom DTO tetap, butir hanya kolom yang perlu", async () => {
    const o = await opsiUntuk(G);
    expect(Object.keys(o).sort()).toEqual([...KOLOM_OPSI_KEGIATAN].sort());
    for (const l of o.lahan) expect(Object.keys(l).sort()).toEqual(["id", "kode", "nama", "nonaktif"]);
    for (const j of o.jenis) expect(Object.keys(j).sort()).toEqual(["id", "nama", "nonaktif"]);
    for (const b of o.bahan) expect(Object.keys(b).sort()).toEqual(["id", "nama", "nonaktif", "satuan", "sisa", "status"]);
    for (const g of o.atribut) {
      expect(Object.keys(g).sort()).toEqual(["daftar", "kunci", "label", "pilihan"]);
      for (const p of g.pilihan) expect(Object.keys(p).sort()).toEqual(["id", "nama", "nonaktif"]);
    }
  });

  it("Pengelola: tidak memuat transaksi Kas Pemodal (penerima, uraian, jumlah, no bukti)", async () => {
    const teks = JSON.stringify(await opsiUntuk(G));
    expect(teks).not.toContain("Rahasia");
    expect(teks).not.toContain("rahasia");
    expect(teks).not.toContain("7654321");
    expect(teks).not.toContain("TR-001");
    expect(teks).not.toContain(id.sub);
  });

  it("daftar aktif saja; bentuk_hasil bukan atribut kegiatan; istilah umur dari modul", async () => {
    const o = await opsiUntuk(G);
    expect(o.lahan.map((l) => l.kode)).toEqual(["L1", "L2"]);
    expect(o.jenis.map((j) => j.id)).toEqual([id.jk, id.jk2]);
    expect(o.bahan.map((b) => b.id)).toEqual([id.pupuk]);
    expect(o.satuan.map((s) => s.id)).toEqual([id.kg]);
    expect(o.atribut).toHaveLength(1);
    expect(o.atribut[0]).toMatchObject({ kunci: "cuaca", daftar: "cuaca" });
    expect(o.atribut[0].pilihan.map((p) => p.id)).toEqual([id.cerah]);
    expect(o.umur?.singkat).toBeTruthy();
    expect(o.bolehTambah).toBe(true);
    expect(o.hariIni).toBe(HARI);
  });

  it("sisa stok ST-3 dan satuan pakai per bahan", async () => {
    const o = await opsiUntuk(G);
    const pupuk = o.bahan.find((b) => b.id === id.pupuk)!;
    expect(pupuk.sisa).toBe(7);
    expect(pupuk.satuan).toBe("kg");
    expect(typeof pupuk.status).toBe("string");
  });

  it("saran uraian per jenis: terbaru dulu, berbeda, paling banyak 5; lahan terakhir milik akun sendiri", async () => {
    const o = await opsiUntuk(G);
    const s = o.saranPerJenis[id.jk];
    expect(s.length).toBe(5);
    // Semua kegiatan terlihat semua peran (§3.3): uraian Pemodal 2 Des terbaru, lalu "uraian 7" (20 Nov, tanpa kembar).
    expect(s.slice(0, 2)).toEqual(["Pupuk susulan", "uraian 7"]);
    expect(new Set(s.map((x) => x.toLowerCase())).size).toBe(s.length);
    expect(o.saranUraian.length).toBeGreaterThan(0);
    expect(o.lahanTerakhir).toBe(id.l2);
    expect((await opsiUntuk(P)).lahanTerakhir).toBe(id.l1);
  });

  it("formulir ubah: baris nonaktif yang dipegang catatan muncul bertanda nonaktif", async () => {
    const kid = (await catatKegiatan(P, {
      tanggal: "2026-11-30", unit_id: id.l1, jenis_kegiatan_id: id.jk, status: "rencana", atribut: { cuaca: id.cerah },
      bahan: [{ bahan_id: id.pupuk, jumlah: "1" }],
    }, { hariIni: HARI, kunci: kunciBaru() })).id;
    // Rujukan dinonaktifkan sesudah dicatat.
    await A.ubah(P, "atur_usaha", S.unit, id.l1, { aktif: false });
    await A.ubah(P, "atur_usaha", S.pilihan, id.cerah, { aktif: false });
    try {
      const baru = await opsiUntuk(P);
      expect(baru.lahan.some((l) => l.id === id.l1)).toBe(false);
      expect(baru.lahanTerakhir).toBeNull();
      const ubah = await opsiUntuk(P, { kegiatan_id: kid });
      expect(ubah.lahan.find((l) => l.id === id.l1)?.nonaktif).toBe(true);
      expect(ubah.atribut[0].pilihan.find((p) => p.id === id.cerah)?.nonaktif).toBe(true);
      expect(ubah.lahan.some((l) => l.id === id.lMati)).toBe(false);
    } finally {
      await A.ubah(P, "atur_usaha", S.unit, id.l1, { aktif: true });
      await A.ubah(P, "atur_usaha", S.pilihan, id.cerah, { aktif: true });
    }
  });
});

describe("muatAwalKegiatan", () => {
  it("kolom tetap; pemakaian lama hanya untuk catatan selesai", async () => {
    const kP = (await A.ambil(P, S.kegiatan, id.kP))!;
    const a = await muatAwalKegiatan(P, kP);
    expect(Object.keys(a).sort()).toEqual([...KOLOM_AWAL_KEGIATAN].sort());
    expect(a.bahan).toEqual([{ bahan_id: id.pupuk, jumlah: 3 }]);
    expect(a.pakaiLama).toEqual({ [id.pupuk]: 3 });
    expect(a.atribut).toEqual({ cuaca: id.cerah });
    const kG = (await A.ambil(G, S.kegiatan, id.kG))!;
    expect((await muatAwalKegiatan(G, kG)).pakaiLama).toEqual({});
  });
});

describe("alasanBacaSaja (C2, C3)", () => {
  it("Pengelola melihat kegiatan Pemodal: hanya-baca; Pemodal boleh mengubah entri orang lain", async () => {
    const ctxG = await muatKonteksKunci(G);
    const kP = (await A.ambil(G, S.kegiatan, id.kP))!;
    const kG = (await A.ambil(G, S.kegiatan, id.kG))!;
    expect(alasanBacaSaja(G, kP, ctxG)).toBe(PESAN_BUKAN_MILIK);
    expect(alasanBacaSaja(G, kG, ctxG)).toBeNull();
    expect(alasanBacaSaja(P, kG, await muatKonteksKunci(P))).toBe(A.bolehKx(P, "ubah_entri_orang_lain") ? null : PESAN_BUKAN_MILIK);
  });

  it("tanggal di musim produksi yang ditutup (status atau tutup buku): terkunci untuk semua peran", async () => {
    const ctx = await muatKonteksKunci(P);
    const milikG = { dibuat_oleh: G.pengguna.id };
    expect(alasanBacaSaja(G, { ...milikG, tanggal: "2026-07-15" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanBacaSaja(P, { ...milikG, tanggal: "2026-10-15" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanBacaSaja(G, { ...milikG, tanggal: "2026-11-15" }, ctx)).toBeNull();
  });
});
