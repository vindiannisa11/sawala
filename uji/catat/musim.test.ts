/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah musim slice K (rancangan Tahap 4 §4.1, §8.3, D-13, D-16, D-17; kritik bocor W-1, S-5, S-7; kritik ux W-1):
 * bukaMusim dan tandaiGagalPanen, serta penyunting umum Pengaturan › Musim yang tidak lagi menulis status/tanggal buka.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { bukaMusim, tandaiGagalPanen, bawaanJadikanBerjalan, JENIS_BUKA_MUSIM } from "@/inti/catat/musim/musim";
import { SkemaBukaMusim } from "@/inti/catat/musim/skema";
import { PESAN_GAGAL_PANEN_BELUM_DIBUKA } from "@/inti/catat/musim/teks";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

vi.mock("server-only", () => ({}));
const { konfigDaftar, muatPilihan } = await import("@/app/k/[usahaId]/pengaturan/_editor/konfigurasi");
const { uraiIsian } = await import("@/app/k/[usahaId]/pengaturan/_editor/urai");

const HARI = "2026-12-04";
const kunci = (n: number) => (0x4b000 + n).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

/** Konteks Pemodal segar (pengaturan terbaru, misalnya siklus_berjalan_id). */
const kxP = () => A.konteksUsaha(u.db, k.pemodal, k.usaha);
const ambilSiklus = (sid: string) => A.ambil(P, S.siklus, sid);
const riwayatSiklus = (sid: string) => A.riwayatUsaha(P, { tabel: "siklus", baris_id: sid });
const kodePeringatan = (h: { peringatan: { kode: string }[] }) => h.peringatan.map((p) => p.kode);

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.persiapan = await b(S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", urutan: 0 });
  id.s1 = await b(S.siklus, { nama: "Musim 1", tahun_usaha_id: id.th, jenis: "produksi", urutan: 1 });
  id.s2 = await b(S.siklus, { nama: "Musim 2", tahun_usaha_id: id.th, jenis: "produksi", urutan: 2 });
  id.s3 = await b(S.siklus, { nama: "Musim 3", tahun_usaha_id: id.th, jenis: "produksi", urutan: 3 });
  id.tutup = await b(S.siklus, { nama: "Musim Lama", tahun_usaha_id: id.th, jenis: "produksi", urutan: 4, status: "terbuka", tanggal_buka: "2026-09-02" });
  await A.buat(P, "atur_usaha", S.tutup_buku, {
    siklus_id: id.tutup, tanggal_tutup: "2026-10-31", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
  });
  // Musim kebun B (untuk TidakDitemukan).
  const thB = ((await A.buat(d.kxB, "atur_usaha", S.tahun_usaha, { nama: "B", mulai: "2026-01-01", akhir: "2026-12-31" })) as any).id;
  id.sB = ((await A.buat(d.kxB, "atur_usaha", S.siklus, { nama: "Musim B", tahun_usaha_id: thB })) as any).id;
});
afterAll(() => u?.tutup());

describe("SkemaBukaMusim (aman untuk klien)", () => {
  it("jadikan_berjalan kosong → undefined (bawaan perintah); 'ya'/'tidak' → boolean; tanggal wajib", () => {
    expect(SkemaBukaMusim.parse({ siklus_id: "x", tanggal_buka: "2026-09-01" }).jadikan_berjalan).toBeUndefined();
    expect(SkemaBukaMusim.parse({ siklus_id: "x", tanggal_buka: "2026-09-01", jadikan_berjalan: "" }).jadikan_berjalan).toBeUndefined();
    expect(SkemaBukaMusim.parse({ siklus_id: "x", tanggal_buka: "2026-09-01", jadikan_berjalan: "ya" }).jadikan_berjalan).toBe(true);
    expect(SkemaBukaMusim.parse({ siklus_id: "x", tanggal_buka: "2026-09-01", jadikan_berjalan: "tidak" }).jadikan_berjalan).toBe(false);
    expect(SkemaBukaMusim.safeParse({ siklus_id: "x" }).success).toBe(false);
    expect(SkemaBukaMusim.safeParse({ siklus_id: "x", tanggal_buka: "2026-02-30" }).success).toBe(false);
  });

  it("bawaanJadikanBerjalan: kosong, tak dikenal, atau ditutup → ya; musim terbuka → tidak", () => {
    const musim = [
      { id: "a", status: "terbuka" as const },
      { id: "b", status: "ditutup" as const },
      { id: "c", status: "terbuka" as const },
    ];
    expect(bawaanJadikanBerjalan(null, musim, new Set())).toBe(true);
    expect(bawaanJadikanBerjalan("z", musim, new Set())).toBe(true);
    expect(bawaanJadikanBerjalan("b", musim, new Set())).toBe(true);
    expect(bawaanJadikanBerjalan("c", musim, new Set(["c"]))).toBe(true);
    expect(bawaanJadikanBerjalan("a", musim, new Set())).toBe(false);
  });
});

describe("bukaMusim (D-16)", () => {
  it("rencana → terbuka dengan tanggal buka; berjalan kosong → dijadikan musim berjalan (bawaan) + riwayat", async () => {
    expect((await kxP()).pengaturan.siklus_berjalan_id).toBeNull();
    const h = await bukaMusim(P, { siklus_id: id.s1, tanggal_buka: "2026-09-05" }, { hariIni: HARI, kunci: kunci(1) });
    expect(h).toMatchObject({ id: id.s1, ulang: false, langkah: "buka" });
    expect(await ambilSiklus(id.s1)).toMatchObject({ status: "terbuka", tanggal_buka: "2026-09-05" });
    expect((await kxP()).pengaturan.siklus_berjalan_id).toBe(id.s1);
    const rw = await riwayatSiklus(id.s1);
    expect(rw.filter((r) => r.aksi === "ubah")).toHaveLength(1);
    const peng = await A.riwayatUsaha(P, { tabel: "pengaturan_usaha" });
    expect(peng.some((r) => JSON.parse(r.sesudah ?? "{}").siklus_berjalan_id === id.s1)).toBe(true);
  });

  it("kirim ulang dengan kunci sama → ulang, tidak menulis riwayat kedua", async () => {
    const h = await bukaMusim(P, { siklus_id: id.s1, tanggal_buka: "2026-09-05" }, { hariIni: HARI, kunci: kunci(1) });
    expect(h).toMatchObject({ ulang: true, langkah: null, peringatan: [] });
    expect((await riwayatSiklus(id.s1)).filter((r) => r.aksi === "ubah")).toHaveLength(1);
  });

  it("musim terbuka tanpa tutup buku: perintah yang sama mengubah tanggal buka (riwayat ubah)", async () => {
    const h = await bukaMusim(P, { siklus_id: id.s1, tanggal_buka: "2026-09-01" }, { hariIni: HARI, kunci: kunci(2) });
    expect(h.langkah).toBe("ubah_tanggal");
    expect(await ambilSiklus(id.s1)).toMatchObject({ status: "terbuka", tanggal_buka: "2026-09-01" });
    expect((await riwayatSiklus(id.s1)).filter((r) => r.aksi === "ubah")).toHaveLength(2);
    // Tanggal sama → tidak menulis apa pun.
    const sama = await bukaMusim(P, { siklus_id: id.s1, tanggal_buka: "2026-09-01" }, { hariIni: HARI, kunci: kunci(3) });
    expect(sama.langkah).toBe("tetap");
    expect((await riwayatSiklus(id.s1)).filter((r) => r.aksi === "ubah")).toHaveLength(2);
  });

  it("musim kedua dibuka saat musim pertama terbuka: peringatan tumpang tindih (D-17), musim berjalan tidak diganti (bawaan)", async () => {
    const h = await bukaMusim(P, { siklus_id: id.s2, tanggal_buka: "2027-01-05" }, { hariIni: "2027-01-05", kunci: kunci(4) });
    expect(kodePeringatan(h)).toContain("W-BUKA-TUMPANG");
    expect(h.peringatan.find((p) => p.kode === "W-BUKA-TUMPANG")?.pesan).toContain("Musim 1");
    expect((await kxP()).pengaturan.siklus_berjalan_id).toBe(id.s1);
  });

  it("jadikan_berjalan eksplisit menulis musim berjalan; 'tidak' tidak menulis", async () => {
    await bukaMusim(P, { siklus_id: id.s2, tanggal_buka: "2027-01-05", jadikan_berjalan: "ya" }, { hariIni: "2027-01-05", kunci: kunci(5) });
    expect((await kxP()).pengaturan.siklus_berjalan_id).toBe(id.s2);
    await bukaMusim(P, { siklus_id: id.s1, tanggal_buka: "2026-09-01", jadikan_berjalan: "tidak" }, { hariIni: HARI, kunci: kunci(6) });
    expect((await kxP()).pengaturan.siklus_berjalan_id).toBe(id.s2);
  });

  it("peringatan: di luar tahun usaha, lebih dari 30 hari ke depan; tetap disimpan", async () => {
    const h = await bukaMusim(P, { siklus_id: id.s3, tanggal_buka: "2027-10-01", jadikan_berjalan: "tidak" }, { hariIni: HARI, kunci: kunci(7) });
    expect(kodePeringatan(h)).toEqual(expect.arrayContaining(["W-BUKA-TAHUN", "W-BUKA-JAUH"]));
    expect(await ambilSiklus(id.s3)).toMatchObject({ status: "terbuka", tanggal_buka: "2027-10-01" });
  });

  it("musim persiapan boleh dibuka dan tidak pernah dijadikan musim berjalan", async () => {
    const sebelum = (await kxP()).pengaturan.siklus_berjalan_id;
    const h = await bukaMusim(P, { siklus_id: id.persiapan, tanggal_buka: "2026-09-01", jadikan_berjalan: "ya" }, { hariIni: HARI, kunci: kunci(8) });
    expect(h.langkah).toBe("buka");
    expect(await ambilSiklus(id.persiapan)).toMatchObject({ status: "terbuka" });
    expect((await kxP()).pengaturan.siklus_berjalan_id).toBe(sebelum);
  });

  it("musim ditutup (status atau tutup buku berlaku) → PESAN_TERKUNCI, tanpa tulisan", async () => {
    await expect(bukaMusim(P, { siklus_id: id.tutup, tanggal_buka: "2026-09-01" }, { hariIni: HARI, kunci: kunci(9) })).rejects.toThrow(PESAN_TERKUNCI);
    expect(await ambilSiklus(id.tutup)).toMatchObject({ tanggal_buka: "2026-09-02" });
    // Kiriman gagal tidak meninggalkan baris buku kiriman: kunci yang sama masih bisa dipakai perintah lain.
    const h = await bukaMusim(P, { siklus_id: id.s3, tanggal_buka: "2027-02-01", jadikan_berjalan: "tidak" }, { hariIni: "2027-02-01", kunci: kunci(9) });
    expect(h.ulang).toBe(false);
  });

  it("musim kebun lain → TidakDitemukan; isian tidak sah → GalatData", async () => {
    await expect(bukaMusim(P, { siklus_id: id.sB, tanggal_buka: "2026-09-01" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
    expect(await A.ambil(d.kxB, S.siklus, id.sB)).toMatchObject({ status: "rencana", tanggal_buka: null });
    await expect(bukaMusim(P, { siklus_id: id.s1 }, { hariIni: HARI })).rejects.toBeInstanceOf(A.GalatData);
  });

  it("kunci yang sama untuk jenis lain → 'sudah dipakai untuk catatan lain' (bocor S-7)", async () => {
    await expect(tandaiGagalPanen(P, { siklus_id: id.s1, gagal_panen: "ya" }, { hariIni: HARI, kunci: kunci(1) })).rejects.toThrow(
      /sudah dipakai untuk catatan lain/,
    );
    expect(JENIS_BUKA_MUSIM).toBe("buka_musim");
  });
});

describe("tandaiGagalPanen (D-13)", () => {
  it("menandai dan membatalkan tanda; ulang tidak menulis lagi", async () => {
    const h = await tandaiGagalPanen(P, { siklus_id: id.s2, gagal_panen: "ya" }, { hariIni: HARI, kunci: kunci(20) });
    expect(h.ulang).toBe(false);
    expect(await ambilSiklus(id.s2)).toMatchObject({ gagal_panen: true });
    expect((await tandaiGagalPanen(P, { siklus_id: id.s2, gagal_panen: "ya" }, { hariIni: HARI, kunci: kunci(20) })).ulang).toBe(true);
    await tandaiGagalPanen(P, { siklus_id: id.s2, gagal_panen: "tidak" }, { hariIni: HARI, kunci: kunci(21) });
    expect(await ambilSiklus(id.s2)).toMatchObject({ gagal_panen: false });
  });

  it("musim yang sudah punya penjualan: tetap disimpan dengan peringatan", async () => {
    await A.buat(P, "catat_penjualan", S.penjualan, { tanggal: "2027-01-10", unit_id: id.unit, siklus_id: id.s2, berat_kg: 10, harga_per_kg: 1000 });
    const h = await tandaiGagalPanen(P, { siklus_id: id.s2, gagal_panen: "ya" }, { hariIni: HARI, kunci: kunci(22) });
    expect(kodePeringatan(h)).toEqual(["W-GAGAL-ADA-JUAL"]);
    await tandaiGagalPanen(P, { siklus_id: id.s2, gagal_panen: "tidak" }, { hariIni: HARI, kunci: kunci(23) });
  });

  it("musim ditutup → PESAN_TERKUNCI; musim persiapan ditolak; kebun lain → TidakDitemukan", async () => {
    await expect(tandaiGagalPanen(P, { siklus_id: id.tutup, gagal_panen: "ya" }, { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(tandaiGagalPanen(P, { siklus_id: id.persiapan, gagal_panen: "ya" }, { hariIni: HARI })).rejects.toThrow(/musim produksi/);
    await expect(tandaiGagalPanen(P, { siklus_id: id.sB, gagal_panen: "ya" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("musim rencana (belum dibuka): tanda ditolak dan baris tetap; menghapus tanda tetap boleh", async () => {
    const rencana = ((await A.buat(P, "atur_usaha", S.siklus, { nama: "Musim Rencana", tahun_usaha_id: id.th, jenis: "produksi", urutan: 9 })) as any)
      .id as string;
    expect(await ambilSiklus(rencana)).toMatchObject({ status: "rencana", gagal_panen: false });
    await expect(tandaiGagalPanen(P, { siklus_id: rencana, gagal_panen: "ya" }, { hariIni: HARI, kunci: kunci(24) })).rejects.toThrow(
      PESAN_GAGAL_PANEN_BELUM_DIBUKA,
    );
    expect(await ambilSiklus(rencana)).toMatchObject({ status: "rencana", gagal_panen: false });
    // Tanda lama (tersimpan sebelum perbaikan) bisa dibersihkan.
    await A.ubah(P, "atur_usaha", S.siklus, rencana, { gagal_panen: true });
    await tandaiGagalPanen(P, { siklus_id: rencana, gagal_panen: "tidak" }, { hariIni: HARI, kunci: kunci(25) });
    expect(await ambilSiklus(rencana)).toMatchObject({ gagal_panen: false });
    await A.hapus(P, "atur_usaha", S.siklus, rencana);
  });
});

describe("batas peran (kritik bocor W-1)", () => {
  it("Pengelola dengan semua sakelar dan izin menyala → AksesDitolak sebelum apa pun dibaca; pesan tanpa angka; baris tetap", async () => {
    const GT: A.Konteks = {
      ...G,
      pengaturan: { ...G.pengaturan, ...A.SETELAN_CEPAT.semua_terbuka, izin_catat_kas_pemodal: true, izin_catat_penjualan: true, izin_ubah_timeline: true },
    };
    const sebelum = JSON.stringify(await A.daftar(P, S.siklus));
    for (const panggil of [
      () => bukaMusim(GT, { siklus_id: id.s3, tanggal_buka: "2026-09-01" }, { hariIni: HARI, kunci: kunci(30) }),
      // Isian yang akan gagal (musim ditutup, musim kebun lain): penolakan akses tetap lebih dulu.
      () => bukaMusim(GT, { siklus_id: id.tutup, tanggal_buka: "2026-09-01" }, { hariIni: HARI }),
      () => bukaMusim(GT, { siklus_id: id.sB }, { hariIni: HARI }),
      () => tandaiGagalPanen(GT, { siklus_id: id.s2, gagal_panen: "ya" }, { hariIni: HARI, kunci: kunci(31) }),
    ]) {
      const e = await panggil().then(
        () => null,
        (x: unknown) => x,
      );
      expect(e).toBeInstanceOf(A.AksesDitolak);
      expect((e as Error).message).not.toMatch(/\d/);
    }
    expect(JSON.stringify(await A.daftar(P, S.siklus))).toBe(sebelum);
    const buku = await u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, k.usaha), eq(S.kiriman_klien.pengguna_id, k.pengelola.id)));
    expect(buku).toHaveLength(0);
  });
});

describe("penyunting umum Pengaturan › Musim (kritik ux W-1, bocor S-5)", () => {
  it("kolom status dan tanggal_buka tidak diurai: FormData rakitan tidak bisa membuka musim", async () => {
    const kfg = konfigDaftar("musim")!;
    expect(kfg.kolom.map((c) => c.kunci)).not.toEqual(expect.arrayContaining(["status"]));
    expect(kfg.kolom.map((c) => c.kunci)).not.toContain("tanggal_buka");
    const fd = new FormData();
    fd.set("nama", "Musim Rakitan");
    fd.set("jenis", "produksi");
    fd.set("tahun_usaha_id", id.th);
    fd.set("status", "terbuka");
    fd.set("tanggal_buka", "2026-09-01");
    fd.set("tanggal_tutup", "2026-12-01");
    const r = uraiIsian(kfg, await muatPilihan(P, kfg), fd);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.nilai).not.toHaveProperty("status");
      expect(r.nilai).not.toHaveProperty("tanggal_buka");
      expect(r.nilai).not.toHaveProperty("tanggal_tutup");
    }
  });
});
