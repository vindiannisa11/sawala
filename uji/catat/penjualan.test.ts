/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah K3: catat, ubah, hapus penjualan (Tahap 2 S10, S14; §3.4, §7). Efek ke mesin hitung (LB-1, LB-6,
 * penjualan belum lengkap, dana operasional tidak berubah) dibaca lewat hitungUsaha di luar sekaliKirim.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { penerimaanPenjualan } from "@/inti/hitung/indeks";
import { catatPenjualan, ubahPenjualan, hapusPenjualan, daftarBentukHasil } from "@/inti/catat/penjualan/penjualan";
import { SkemaPenjualan } from "@/inti/catat/penjualan/skema";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-04";
const TGL = "2026-12-03";
const kunci = (n: number) => n.toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const hitung = async () => (await A.hitungUsaha(P, { hariIni: HARI })).inti;
const kodePeringatan = (h: { peringatan: { kode: string }[] }) => h.peringatan.map((p) => p.kode);
const dasar = () => ({ tanggal: TGL, unit_id: id.unit, siklus_id: id.musim });
const konteksPengelola = () => A.konteksUsaha(u.db, k.pengelola, k.usaha);

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  const daftar = daftarBentukHasil(P)!;
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.unit2 = await b(S.unit, { kode: "L2", ukuran: 800 });
  id.unitMati = await b(S.unit, { kode: "L3", ukuran: 500, aktif: false });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.musim = await b(S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01" });
  id.musimTutup = await b(S.siklus, { nama: "M0", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-06-01" });
  id.bentuk = await b(S.pilihan, { daftar, nama: "Tongkol" });
  id.bentukMati = await b(S.pilihan, { daftar, nama: "Lama", aktif: false });
  id.cuaca = await b(S.pilihan, { daftar: "cuaca", nama: "Cerah" });
  // Penjualan lama di musim yang kemudian ditutup.
  id.jualLama = (
    await A.buat(P, "catat_penjualan", S.penjualan, { tanggal: "2026-08-01", unit_id: id.unit, siklus_id: id.musimTutup, berat_kg: 100, harga_per_kg: 3000 })
  ).id;
  await A.buat(P, "atur_usaha", S.tutup_buku, {
    siklus_id: id.musimTutup, tanggal_tutup: "2026-08-31", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
  });
  // Dana operasional untuk memastikan penjualan tidak mengubahnya.
  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-01", jumlah: 1_000_000 });
});
afterAll(() => u?.tutup());

describe("SkemaPenjualan (aman untuk klien)", () => {
  it("lahan dan musim wajib; potongan ≤ harga; potongan kosong = 0; cara jual bawaan timbang", () => {
    expect(SkemaPenjualan.safeParse({ tanggal: TGL, siklus_id: "x" }).success).toBe(false);
    expect(SkemaPenjualan.safeParse({ tanggal: TGL, unit_id: "x" }).success).toBe(false);
    const r = SkemaPenjualan.safeParse({ tanggal: TGL, unit_id: "u", siklus_id: "s", berat_kg: "1.250,5", harga_per_kg: "Rp 4.000", potongan_per_kg: "" });
    expect(r.success && r.data).toMatchObject({ berat_kg: 1250.5, harga_per_kg: 4000, potongan_per_kg: 0, cara_jual: "timbang", bentuk_id: null });
    const salah = SkemaPenjualan.safeParse({ tanggal: TGL, unit_id: "u", siklus_id: "s", harga_per_kg: "1000", potongan_per_kg: "1500" });
    expect(salah.success).toBe(false);
    expect(!salah.success && salah.error.issues[0].message).toBe("Potongan per kg tidak boleh melebihi harga per kg.");
    expect(SkemaPenjualan.safeParse({ tanggal: TGL, unit_id: "u", siklus_id: "s", cara_jual: "borong" }).success).toBe(false);
  });
});

describe("catatPenjualan (S10)", () => {
  it("menulis penjualan; LB-1 = berat × harga − berat × potongan; LB-6 panen; dana operasional tidak berubah", async () => {
    const sebelum = await hitung();
    const r = await catatPenjualan(
      P,
      { ...dasar(), bentuk_id: id.bentuk, berat_kg: "1.200", harga_per_kg: "4.500", potongan_per_kg: "200", pembeli: "Pak Tengkulak" },
      { hariIni: HARI, kunci: kunci(1) },
    );
    expect(r.ulang).toBe(false);
    expect(r.peringatan).toEqual([]);
    id.jual1 = r.id;
    expect(await A.ambil(P, S.penjualan, r.id)).toMatchObject({ cara_jual: "timbang", berat_kg: 1200, harga_per_kg: 4500, potongan_per_kg: 200, dibuat_oleh: k.pemodal.id });
    const sesudah = await hitung();
    const m = sesudah.laba.musim.find((x) => x.siklus_id === id.musim)!;
    expect(m.penerimaan_bersih).toBe(1200 * 4500 - 1200 * 200);
    expect(m.panen_kg).toBe(1200);
    expect(penerimaanPenjualan({ id: "x", tanggal: TGL, unit_id: null, siklus_id: null, berat_kg: 1200, harga_per_kg: 4500, potongan_per_kg: 200 }).penerimaan_bersih).toBe(
      m.penerimaan_bersih,
    );
    expect(sesudah.dana.sisa_bersih).toBe(sebelum.dana.sisa_bersih);
    expect(sesudah.dana.diterima).toBe(sebelum.dana.diterima);
  });

  it("kunci yang sama dua kali → satu baris", async () => {
    const r = await catatPenjualan(P, { ...dasar(), berat_kg: "1.200", harga_per_kg: "4.500" }, { hariIni: HARI, kunci: kunci(1) });
    expect(r).toMatchObject({ id: id.jual1, ulang: true, peringatan: [] });
    expect(await A.daftar(P, S.penjualan)).toHaveLength(2);
  });

  it("berat/harga boleh kosong → W-BELUM-LENGKAP dan masuk daftar penjualan belum lengkap (BH-9)", async () => {
    const r = await catatPenjualan(P, { ...dasar(), unit_id: id.unit2, berat_kg: "300" }, { hariIni: HARI });
    expect(kodePeringatan(r)).toEqual(["W-BELUM-LENGKAP"]);
    const i = await hitung();
    expect(i.laba.penjualan_belum_lengkap).toContain(r.id);
    expect(i.laba.musim.find((x) => x.siklus_id === id.musim)!.penerimaan_bersih).toBe(1200 * 4300);
    id.belumLengkap = r.id;
  });

  it("W-GANDA-JUAL (tanggal + lahan + berat sama) dan W-TGL; tidak menghalangi", async () => {
    const r = await catatPenjualan(P, { ...dasar(), berat_kg: 1200, harga_per_kg: 4000 }, { hariIni: HARI });
    expect(kodePeringatan(r)).toEqual(["W-GANDA-JUAL"]);
    await hapusPenjualan(P, r.id);
    const t = await catatPenjualan(P, { ...dasar(), tanggal: "2026-12-09", berat_kg: 10, harga_per_kg: 4000 }, { hariIni: HARI });
    expect(kodePeringatan(t)).toEqual(["W-TGL"]);
    await hapusPenjualan(P, t.id);
  });

  it("bentuk hasil harus dari daftar bentuk modul dan aktif; lahan nonaktif dan rujukan kebun lain ditolak", async () => {
    expect(daftarBentukHasil(P)).toBe("bentuk_hasil");
    await expect(catatPenjualan(P, { ...dasar(), bentuk_id: id.cuaca }, { hariIni: HARI })).rejects.toThrow(/daftar bentuk hasil/);
    await expect(catatPenjualan(P, { ...dasar(), bentuk_id: id.bentukMati }, { hariIni: HARI })).rejects.toThrow(/nonaktif/);
    await expect(catatPenjualan(P, { ...dasar(), unit_id: id.unitMati }, { hariIni: HARI })).rejects.toThrow(/Lahan sudah nonaktif/);
    await expect(catatPenjualan(d.kxB, { ...dasar() }, { hariIni: HARI })).rejects.toThrow(/tidak ditemukan di kebun ini/);
    await expect(catatPenjualan(P, { ...dasar(), harga_per_kg: 1000, potongan_per_kg: 1001 }, { hariIni: HARI })).rejects.toThrow(/Potongan per kg/);
    await expect(catatPenjualan(P, { tanggal: TGL, unit_id: id.unit }, { hariIni: HARI })).rejects.toThrow(/Pilih musim/);
  });

  it("kebun yang modulnya tidak punya daftar bentuk: bentuk harus kosong", async () => {
    const tanpaDaftar = { ...P, usaha: { ...P.usaha, modul: "modul-tanpa-daftar" } } as A.Konteks;
    expect(daftarBentukHasil(tanpaDaftar)).toBeNull();
    await expect(catatPenjualan(tanpaDaftar, { ...dasar(), bentuk_id: id.bentuk }, { hariIni: HARI })).rejects.toThrow(/tidak memakai daftar bentuk hasil/);
  });

  it("ubah penjualan lama tanpa mengubah tanggal: tanpa W-TGL", async () => {
    const lama = await catatPenjualan(P, { ...dasar(), tanggal: "2026-11-20", berat_kg: 5, harga_per_kg: 4000 }, { hariIni: HARI });
    expect(kodePeringatan(lama)).toEqual(["W-TGL"]);
    const r = await ubahPenjualan(P, lama.id, { pembeli: "Pasar" }, { hariIni: HARI });
    expect(r.peringatan).toEqual([]);
    await hapusPenjualan(P, lama.id);
  });

  it("musim yang sudah ditutup ditolak, juga untuk Pemodal", async () => {
    await expect(catatPenjualan(P, { ...dasar(), siklus_id: id.musimTutup }, { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(ubahPenjualan(P, id.jualLama, { pembeli: "x" }, { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
    // Memindahkan baris terkunci ke musim yang masih terbuka juga ditolak (kunci baris lama).
    await expect(ubahPenjualan(P, id.jualLama, { siklus_id: id.musim }, { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(hapusPenjualan(P, id.jualLama)).rejects.toThrow(PESAN_TERKUNCI);
    await expect(ubahPenjualan(P, id.jual1, { siklus_id: id.musimTutup }, { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
  });
});

describe("Pengelola dan sakelar izin_catat_penjualan", () => {
  it("bawaan boleh; entri sendiri bisa diubah (kolom lain tetap) dan dihapus", async () => {
    const r = await catatPenjualan(G, { ...dasar(), berat_kg: "50", harga_per_kg: "4.000", pembeli: "Warung" }, { hariIni: HARI, kunci: kunci(10) });
    id.jualG = r.id;
    const u1 = await ubahPenjualan(G, r.id, { harga_per_kg: "4.200" }, { hariIni: HARI, kunci: kunci(11) });
    expect(u1.peringatan).toEqual([]);
    expect(await A.ambil(P, S.penjualan, r.id)).toMatchObject({ berat_kg: 50, harga_per_kg: 4200, pembeli: "Warung", dibuat_oleh: k.pengelola.id });
    const u2 = await ubahPenjualan(G, r.id, { harga_per_kg: "" }, { hariIni: HARI });
    expect(kodePeringatan(u2)).toEqual(["W-BELUM-LENGKAP"]);
  });

  it("penjualan Pemodal: tidak terlihat → TidakDitemukan; terlihat (laba_bagi_hasil) tetapi bukan milik → AksesDitolak", async () => {
    await expect(ubahPenjualan(G, id.jual1, { pembeli: "x" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(hapusPenjualan(G, id.jual1)).rejects.toBeInstanceOf(A.TidakDitemukan);
    await A.ubahPengaturanUsaha(P, { lihat_laba_bagi_hasil: true });
    const G2 = await konteksPengelola();
    await expect(ubahPenjualan(G2, id.jual1, { pembeli: "x" }, { hariIni: HARI })).rejects.toThrow(PESAN_BUKAN_MILIK);
    await expect(hapusPenjualan(G2, id.jual1)).rejects.toBeInstanceOf(A.AksesDitolak);
    await A.ubahPengaturanUsaha(P, { lihat_laba_bagi_hasil: false });
    // Pemodal boleh mengubah entri Pengelola.
    await ubahPenjualan(P, id.jualG, { harga_per_kg: "4.100" }, { hariIni: HARI });
  });

  it("sakelar mati → catat, ubah, hapus ditolak; Pemodal tetap boleh", async () => {
    await A.ubahPengaturanUsaha(P, { izin_catat_penjualan: false });
    const G3 = await konteksPengelola();
    await expect(catatPenjualan(G3, { ...dasar() }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(ubahPenjualan(G3, id.jualG, { pembeli: "x" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(hapusPenjualan(G3, id.jualG)).rejects.toBeInstanceOf(A.AksesDitolak);
    await A.ubahPengaturanUsaha(P, { izin_catat_penjualan: true });
    const G4 = await konteksPengelola();
    expect(await hapusPenjualan(G4, id.jualG, { kunci: kunci(12) })).toEqual({ id: id.jualG, ulang: false });
    expect(await hapusPenjualan(G4, id.jualG, { kunci: kunci(12) })).toEqual({ id: id.jualG, ulang: true });
    expect(await A.ambil(P, S.penjualan, id.jualG)).toBeNull();
  });

  it("kebun lain tidak bisa mengubah atau menghapus", async () => {
    await expect(ubahPenjualan(d.kxB, id.jual1, { pembeli: "x" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(hapusPenjualan(d.kxB, id.jual1)).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("ubah oleh Pemodal: LB-1 ikut berubah; tanggal lama tanpa W-TGL", async () => {
    const r = await ubahPenjualan(P, id.belumLengkap, { harga_per_kg: "4.000", potongan_per_kg: "100" }, { hariIni: HARI });
    expect(r.peringatan).toEqual([]);
    const i = await hitung();
    expect(i.laba.penjualan_belum_lengkap).not.toContain(id.belumLengkap);
    expect(i.laba.musim.find((x) => x.siklus_id === id.musim)!.penerimaan_bersih).toBe(1200 * 4300 + 300 * 3900);
  });
});
