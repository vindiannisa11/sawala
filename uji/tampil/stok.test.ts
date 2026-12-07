/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Projector Stok dan Kasbon pribadi (rancangan Tahap 2 §4, §7 `uji/tampil/*`, alur S5, C7):
 * - kunci DTO tetap (allowlist), angka ST-1..4 sama dengan mesin hitung;
 * - riwayat beli-pakai: pembelian Kas Pemodal milik Pemodal tidak terlihat oleh Pengelola "Operasional saja"
 *   (tanpa id, penerima, nomor bukti, rupiah), hanya baris gabungan "Pembelian lain" berisi jumlah; dengan
 *   "Semua terbuka" barisnya muncul; pembelian dana operasional yang dicatat Pemodal tetap terlihat;
 * - saldo berjalan berakhir di ST-3;
 * - kasbon pribadi: KA-7 satu angka, baris Kas Pemodal milik Pemodal disembunyikan dari Pengelola.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { potongStok, riwayatBahan } from "@/inti/tampil/stok";
import { potongKasbonPribadi } from "@/inti/tampil/kasbon";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-03"; // Kamis; Senin minggu ini 2026-11-30.

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

async function segarkan() {
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
}

async function setelan(nilai: Record<string, boolean>) {
  await A.ubahPengaturanUsaha(P, nilai as any);
  await segarkan();
}

const hitung = (kx: A.Konteks) => A.hitungUsaha(kx, { hariIni: HARI });
const pembelian = (kx: A.Konteks, bahan_id: string) => A.daftar(kx, S.transaksi, { saring: eq(S.transaksi.bahan_id, bahan_id) });

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  await segarkan();
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.kg = await b(S.satuan, { nama: "kg" });
  id.karung = await b(S.satuan, { nama: "karung" });
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.katKasbon = await b(S.kategori, { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" });
  id.subPribadi = await b(S.sub_kategori, { nama: "Makan", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.urea = await b(S.bahan, { nama: "Urea", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung, isi_per_kemasan: 50, stok_awal: 10, batas_menipis: 20 });
  id.kapur = await b(S.bahan, { nama: "Kapur", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung });
  id.benih = await b(S.bahan, { nama: "Benih", satuan_pakai_id: id.kg });
  id.lamaNol = await b(S.bahan, { nama: "Lama Nol", satuan_pakai_id: id.kg, aktif: false });
  id.lamaSisa = await b(S.bahan, { nama: "Lama Sisa", satuan_pakai_id: id.kg, stok_awal: 5, aktif: false });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });

  const beli = (kx: A.Konteks, tindakan: A.Tindakan, nilai: any) => A.buat(kx, tindakan, S.transaksi, { sub_kategori_id: id.subPupuk, lingkup_unit: "umum", ...nilai });
  id.t1 = (await beli(G, "catat_belanja_dana_operasional", {
    tanggal: "2026-11-20", no_bukti: "TR-101", sumber_dana: "dana_operasional", bahan_id: id.urea, satuan_beli: "kemasan", kuantitas: 2, jumlah: 300000, dibayar_ke: "Toko Pengelola",
  })).id;
  id.t2 = (await beli(P, "catat_kas_pemodal", {
    tanggal: "2026-11-25", no_bukti: "TR-777", sumber_dana: "kas_pemodal", bahan_id: id.urea, satuan_beli: "kemasan", kuantitas: 3, jumlah: 987654, dibayar_ke: "Toko Rahasia", uraian: "Urea rahasia",
  })).id;
  id.t3 = (await beli(P, "catat_belanja_dana_operasional", {
    tanggal: "2026-11-26", no_bukti: "TR-102", sumber_dana: "dana_operasional", bahan_id: id.urea, satuan_beli: "pakai", kuantitas: 5, jumlah: 15000, dibayar_ke: "Kios DO",
  })).id;
  id.t4 = (await beli(G, "catat_belanja_dana_operasional", {
    tanggal: "2026-11-27", no_bukti: "TR-103", sumber_dana: "dana_operasional", bahan_id: id.kapur, satuan_beli: "kemasan", kuantitas: 1, jumlah: 40000, dibayar_ke: "Toko Kapur",
  })).id;

  id.kegSelesai = (await A.buat(G, "catat_kegiatan", S.kegiatan, { tanggal: "2026-11-28", unit_id: id.unit, uraian: "Tabur urea", status: "selesai" })).id;
  await A.buat(G, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: id.kegSelesai, bahan_id: id.urea, jumlah: 40 });
  id.kegRencana = (await A.buat(G, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-05", unit_id: id.unit, uraian: "Susulan", status: "rencana" })).id;
  await A.buat(G, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: id.kegRencana, bahan_id: id.urea, jumlah: 30 });

  // Kasbon pribadi: dua milik Pengelola (minggu ini dan sebelumnya), satu Kas Pemodal milik Pemodal.
  const pribadi = (kx: A.Konteks, tindakan: A.Tindakan, nilai: any) => A.buat(kx, tindakan, S.transaksi, { sub_kategori_id: id.subPribadi, lingkup_unit: "umum", ...nilai });
  id.p1 = (await pribadi(G, "catat_belanja_pribadi", { tanggal: "2026-12-01", no_bukti: "TR-201", sumber_dana: "dana_operasional", jumlah: 50000, uraian: "Makan siang" })).id;
  id.p2 = (await pribadi(G, "catat_belanja_pribadi", { tanggal: "2026-11-20", no_bukti: "TR-202", sumber_dana: "dana_operasional", jumlah: 70000, uraian: "Kopi" })).id;
  id.p3 = (await pribadi(P, "catat_kas_pemodal", { tanggal: "2026-12-02", no_bukti: "TR-778", sumber_dana: "kas_pemodal", jumlah: 123456, uraian: "Pinjaman rahasia", dibayar_ke: "Penerima Rahasia" })).id;
});

afterAll(() => u?.tutup());

describe("potongStok", () => {
  it("kunci DTO tetap dan angka sama dengan ST-1..4 mesin hitung", async () => {
    const hasil = await hitung(G);
    const s = potongStok(G, hasil);
    expect(Object.keys(s).sort()).toEqual(["bahan", "perlu_dicek", "ringkas"]);
    for (const b of s.bahan) expect(Object.keys(b).sort()).toEqual(["aktif", "dibeli", "dipakai", "id", "label", "nama", "persen", "satuan", "sisa", "status"]);
    for (const r of s.ringkas) expect(Object.keys(r).sort()).toEqual(["banyak", "label", "status"]);

    const urea = s.bahan.find((b) => b.id === id.urea)!;
    const mesin = hasil.inti.stok.bahan.find((b) => b.bahan_id === id.urea)!;
    expect(urea).toMatchObject({ dibeli: 265, dipakai: 40, sisa: 225, status: "aman", label: "Aman", satuan: "kg", persen: 85 });
    expect([urea.dibeli, urea.dipakai, urea.sisa]).toEqual([mesin.dibeli, mesin.dipakai, mesin.sisa]);
    expect(s.bahan.find((b) => b.id === id.kapur)).toMatchObject({ status: "isi_kemasan_kosong", label: "Isi kemasan belum diketahui" });
    expect(s.bahan.find((b) => b.id === id.benih)).toMatchObject({ status: "belum_dibeli", label: "Belum dibeli", persen: null });
  });

  it("bahan nonaktif hanya tampil bila sisanya bukan 0; ringkasan per status", async () => {
    const s = potongStok(G, await hitung(G));
    const ids = s.bahan.map((b) => b.id);
    expect(ids).not.toContain(id.lamaNol);
    expect(ids).toContain(id.lamaSisa);
    expect(s.bahan.find((b) => b.id === id.lamaSisa)!.aktif).toBe(false);
    const ringkas = Object.fromEntries(s.ringkas.map((r) => [r.status, r.banyak]));
    expect(ringkas).toEqual({ aman: 2, isi_kemasan_kosong: 1, belum_dibeli: 1 });
    expect(s.ringkas.map((r) => r.status)).toEqual(["aman", "isi_kemasan_kosong", "belum_dibeli"]);
    expect(s.perlu_dicek).toBe(1);
  });

  it("Pengelola dan Pemodal melihat angka stok yang sama (stok selalu terlihat, §3.3)", async () => {
    expect(potongStok(G, await hitung(G)).bahan).toEqual(potongStok(P, await hitung(P)).bahan);
  });
});

describe("riwayatBahan: aturan terlihat (C7)", () => {
  it("Pengelola Operasional saja: Kas Pemodal milik Pemodal hanya jadi 'Pembelian lain' tanpa rincian", async () => {
    await setelan({ lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false });
    const hasil = await hitung(G);
    const r = riwayatBahan(G, hasil, id.urea, await pembelian(G, id.urea))!;
    expect(Object.keys(r).sort()).toEqual(["bahan", "baris", "pembelian_lain"]);
    for (const x of r.baris) expect(Object.keys(x).sort()).toEqual(["catatan", "href", "jenis", "judul", "keluar", "kunci", "masuk", "rinci", "saldo", "tanggal"]);

    const teks = JSON.stringify(r);
    for (const rahasia of [id.t2, "TR-777", "Toko Rahasia", "Urea rahasia", "987654", "987.654"]) expect(teks).not.toContain(rahasia);
    expect(r.pembelian_lain).toEqual({ jumlah: 150, satuan: "kg" });
    const lain = r.baris.find((x) => x.jenis === "beli_lain")!;
    expect(lain).toMatchObject({ tanggal: null, rinci: null, masuk: 150, href: null });
    expect(lain.judul).toBe("Pembelian lain: 150 kg");

    // Milik sendiri dan dana operasional yang dicatat Pemodal tetap terlihat lengkap.
    const beli = r.baris.filter((x) => x.jenis === "beli");
    expect(beli.map((x) => x.kunci)).toEqual([`beli:${id.t1}`, `beli:${id.t3}`]);
    expect(beli[0]).toMatchObject({ masuk: 100, judul: "Beli dari Toko Pengelola" });
    expect(beli[0].rinci).toContain("TR-101");
    expect(beli[0].rinci).toContain("2 karung × isi 50 kg");
    expect(beli[1]).toMatchObject({ masuk: 5, judul: "Beli dari Kios DO" });
  });

  it("saldo berjalan: stok awal, pembelian lain, lalu urut tanggal; berakhir di ST-3; rencana tidak dihitung", async () => {
    const hasil = await hitung(G);
    const r = riwayatBahan(G, hasil, id.urea, await pembelian(G, id.urea))!;
    expect(r.baris.map((x) => x.jenis)).toEqual(["awal", "beli_lain", "beli", "beli", "pakai", "rencana"]);
    expect(r.baris.map((x) => x.saldo)).toEqual([10, 160, 260, 265, 225, null]);
    const terakhirDihitung = [...r.baris].reverse().find((x) => x.saldo != null)!;
    expect(terakhirDihitung.saldo).toBe(hasil.inti.stok.bahan.find((b) => b.bahan_id === id.urea)!.sisa);
    const rencana = r.baris.at(-1)!;
    expect(rencana).toMatchObject({ keluar: 30, catatan: "Direncanakan; belum dihitung.", href: `/k/${k.usaha}/catatan/kegiatan/${id.kegRencana}` });
    expect(r.bahan).toMatchObject({ sisa: 225, stok_awal: 10, kemasan: "karung isi 50 kg", batas_menipis: 20 });
  });

  it("Semua terbuka: pembelian Kas Pemodal tampil lengkap dan tidak ada baris gabungan", async () => {
    await setelan({ lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true });
    try {
      const r = riwayatBahan(G, await hitung(G), id.urea, await pembelian(G, id.urea))!;
      expect(r.pembelian_lain).toBeNull();
      expect(r.baris.some((x) => x.jenis === "beli_lain")).toBe(false);
      const t2 = r.baris.find((x) => x.kunci === `beli:${id.t2}`)!;
      expect(t2).toMatchObject({ masuk: 150, judul: "Beli dari Toko Rahasia" });
      expect(t2.rinci).toContain("TR-777");
      expect(t2.rinci).toContain("987.654");
    } finally {
      await setelan({ lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false });
    }
  });

  it("Pemodal melihat semua pembelian; bahan kebun lain atau tidak ada → null", async () => {
    const hasil = await hitung(P);
    const r = riwayatBahan(P, hasil, id.urea, await pembelian(P, id.urea))!;
    expect(r.pembelian_lain).toBeNull();
    expect(r.baris.filter((x) => x.jenis === "beli")).toHaveLength(3);
    expect(riwayatBahan(P, hasil, "tidak-ada", [])).toBeNull();
  });

  it("kemasan tanpa isi: pembelian terlihat tetapi tidak dihitung, dengan catatan", async () => {
    const r = riwayatBahan(G, await hitung(G), id.kapur, await pembelian(G, id.kapur))!;
    const beli = r.baris.find((x) => x.jenis === "beli")!;
    expect(beli).toMatchObject({ masuk: null, catatan: "Isi kemasan belum diketahui; tidak dihitung ke stok." });
    expect(beli.rinci).toContain("1 karung × isi ? kg");
    expect(r.bahan.kemasan).toBe("karung (isi belum diketahui)");
  });

  it("pembelian yang diteruskan untuk bahan lain diabaikan", async () => {
    const semua = await A.daftar(G, S.transaksi, { saring: inArray(S.transaksi.id, [id.t1, id.t4]) });
    const r = riwayatBahan(G, await hitung(G), id.urea, semua)!;
    expect(r.baris.filter((x) => x.jenis === "beli").map((x) => x.kunci)).toEqual([`beli:${id.t1}`]);
  });
});

describe("potongKasbonPribadi", () => {
  const pribadi = async (kx: A.Konteks) => A.daftar(kx, S.transaksi, { saring: eq(S.transaksi.sub_kategori_id, id.subPribadi) });

  it("kunci DTO tetap; KA-7 satu angka; minggu ini dan sebelumnya", async () => {
    const hasil = await hitung(G);
    const kb = potongKasbonPribadi(G, hasil, await pribadi(G), HARI);
    expect(Object.keys(kb).sort()).toEqual(["jatah_per_minggu", "minggu_ini", "piutang", "pribadi_minggu_ini", "sebelumnya", "senin"]);
    for (const b of [...kb.minggu_ini.baris, ...kb.sebelumnya.baris]) {
      expect(Object.keys(b).sort()).toEqual(["catatan", "href", "id", "judul", "nilai", "no_bukti", "sub", "tanggal"]);
    }
    expect(kb.piutang).toBe(hasil.inti.kartu.piutang_pengelola.nilai);
    expect(kb.piutang).toBe(50000 + 70000 + 123456);
    expect(kb.senin).toBe("2026-11-30");
    expect(kb.minggu_ini.baris.map((b) => b.id)).toEqual([id.p1]);
    expect(kb.minggu_ini.total).toBe(50000);
    expect(kb.sebelumnya).toMatchObject({ total: 70000, banyak: 1 });
    expect(kb.sebelumnya.baris[0]).toMatchObject({ id: id.p2, judul: "Kopi", sub: "Makan", nilai: 70000, catatan: null });
  });

  it("Pengelola Operasional saja tidak melihat kasbon Kas Pemodal milik Pemodal; Pemodal melihatnya", async () => {
    const kbG = potongKasbonPribadi(G, await hitung(G), await pribadi(G), HARI);
    const teks = JSON.stringify(kbG);
    for (const rahasia of [id.p3, "TR-778", "Pinjaman rahasia", "Penerima Rahasia"]) expect(teks).not.toContain(rahasia);

    const kbP = potongKasbonPribadi(P, await hitung(P), await pribadi(P), HARI);
    expect(kbP.minggu_ini.baris.map((b) => b.id).sort()).toEqual([id.p1, id.p3].sort());
    expect(kbP.minggu_ini.baris.find((b) => b.id === id.p3)!.catatan).toBe("Kas Pemodal");
  });

  it("baris yang bukan sub pribadi diabaikan walau ikut diteruskan", async () => {
    const semua = await A.daftar(G, S.transaksi);
    const kb = potongKasbonPribadi(G, await hitung(G), semua, HARI);
    expect([...kb.minggu_ini.baris, ...kb.sebelumnya.baris].map((b) => b.id).sort()).toEqual([id.p1, id.p2].sort());
  });
});
