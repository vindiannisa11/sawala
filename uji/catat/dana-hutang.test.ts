/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah K3: kiriman dana operasional dan hutang + pembayarannya (Tahap 2 S12, S13; §3.4, §7).
 * Efek ke mesin hitung (DO-1/3/5, HT-1..3) dibaca lewat hitungUsaha SESUDAH perintah, di luar sekaliKirim.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { kirimDana, ubahDana, hapusDana } from "@/inti/catat/dana/dana";
import {
  catatHutang,
  tambahHutang,
  ubahHutang,
  hapusHutang,
  bayarHutang,
  ubahBayarHutang,
  hapusBayarHutang,
  isianBayarHutang,
  isianHutangSisa,
  alasanAsalHutang,
  PESAN_HUTANG_DIBAYAR,
  PESAN_BUKAN_CICILAN,
} from "@/inti/catat/hutang/hutang";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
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
const tutupMusim = (siklus_id: string) =>
  A.buat(P, "atur_usaha", S.tutup_buku, { siklus_id, tanggal_tutup: "2026-11-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katSewa = await b(S.kategori, { nama: "Sewa", peran: "sewa" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subSewa = await b(S.sub_kategori, { nama: "Sewa Lahan", kategori_id: id.katSewa, jenis: "biaya_umum" });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.musim = await b(S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01" });
  id.musimLama = await b(S.siklus, { nama: "M0", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-06-01" });
  id.musimKunci = await b(S.siklus, { nama: "MK", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-09-01" });
  // DP sewa pada musim lama; musim itu ditutup SESUDAH DP dicatat, sehingga bawaan Bayar harus beralih ke Umum.
  id.dp = (
    await A.buat(P, "catat_kas_pemodal", S.transaksi, {
      tanggal: "2026-11-20", no_bukti: "TR-001", sumber_dana: "kas_pemodal", status: "dp", sub_kategori_id: id.subSewa,
      lingkup_unit: "unit", unit_id: id.unit, siklus_id: id.musimLama, tahun_usaha_id: id.th, jumlah: 500_000,
      dibayar_ke: "Pak Lahan", uraian: "DP sewa L1",
    })
  ).id;
  id.lunas = (
    await A.buat(P, "catat_kas_pemodal", S.transaksi, {
      tanggal: "2026-11-21", no_bukti: "TR-002", sumber_dana: "kas_pemodal", status: "lunas", sub_kategori_id: id.subPupuk,
      lingkup_unit: "umum", jumlah: 100_000, dibayar_ke: "Toko",
    })
  ).id;
  await tutupMusim(id.musimLama);
});
afterAll(() => u?.tutup());

// ---------------------------------------------------------------------------
// Dana operasional
// ---------------------------------------------------------------------------

describe("kirimDana / ubahDana / hapusDana (S12)", () => {
  it("Pengelola ditolak (kelola_dana_hutang)", async () => {
    await expect(kirimDana(G, { tanggal: TGL, jumlah: "1.000.000" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
    expect(await A.daftar(P, S.dana_operasional)).toHaveLength(0);
  });

  it("isian ditolak: jumlah 0, tanggal kosong", async () => {
    await expect(kirimDana(P, { tanggal: TGL, jumlah: "0" }, { hariIni: HARI })).rejects.toThrow(/lebih dari 0/);
    await expect(kirimDana(P, { jumlah: "1000" }, { hariIni: HARI })).rejects.toThrow(/Tanggal wajib/);
  });

  it("DO-1, DO-3, DO-5 sesudah kiriman, termasuk talangan", async () => {
    const r1 = await kirimDana(P, { tanggal: "2026-12-01", jumlah: "Rp 1.000.000", uraian: "Kiriman 1" }, { hariIni: HARI, kunci: kunci(1) });
    expect(r1.ulang).toBe(false);
    expect(r1.peringatan).toEqual([]);
    id.dana1 = r1.id;
    let dana = (await hitung()).dana;
    expect(dana.diterima).toBe(1_000_000);
    expect(dana.sisa).toBe(1_000_000);
    expect(dana.sisa_bersih).toBe(1_000_000);

    // Belanja dana operasional melebihi kiriman → talangan (DO-3), sisa bersih negatif (DO-5).
    id.belanjaDo = (
      await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, {
        tanggal: "2026-12-02", no_bukti: "TR-003", sumber_dana: "dana_operasional", sub_kategori_id: id.subPupuk, lingkup_unit: "umum", jumlah: 1_500_000,
      })
    ).id;
    dana = (await hitung()).dana;
    expect(dana.sisa).toBe(0);
    expect(dana.talangan).toBe(500_000);
    expect(dana.sisa_bersih).toBe(-500_000);

    const r2 = await kirimDana(P, { tanggal: TGL, jumlah: 2_000_000 }, { hariIni: HARI, kunci: kunci(2) });
    id.dana2 = r2.id;
    dana = (await hitung()).dana;
    expect(dana.diterima).toBe(3_000_000);
    expect(dana.sisa).toBe(1_500_000);
    expect(dana.talangan).toBe(0);
    expect(dana.sisa_bersih).toBe(1_500_000);
  });

  it("kunci yang sama dua kali → satu baris, id sama, ulang tanpa peringatan", async () => {
    const r = await kirimDana(P, { tanggal: TGL, jumlah: 2_000_000 }, { hariIni: HARI, kunci: kunci(2) });
    expect(r.ulang).toBe(true);
    expect(r.id).toBe(id.dana2);
    expect(r.peringatan).toEqual([]);
    expect(await A.daftar(P, S.dana_operasional)).toHaveLength(2);
    // Dua kiriman serentak dengan kunci sama juga hanya menulis sekali.
    const [a, b] = await Promise.all([
      kirimDana(P, { tanggal: "2026-12-04", jumlah: 10_000 }, { hariIni: HARI, kunci: kunci(3) }),
      kirimDana(P, { tanggal: "2026-12-04", jumlah: 10_000 }, { hariIni: HARI, kunci: kunci(3) }),
    ]);
    expect(a.id).toBe(b.id);
    expect([a.ulang, b.ulang].sort()).toEqual([false, true]);
    expect(await A.daftar(P, S.dana_operasional)).toHaveLength(3);
    await hapusDana(P, a.id);
  });

  it("peringatan W-GANDA-DANA (tanggal + jumlah sama) dan W-TGL; tidak menghalangi", async () => {
    const r = await kirimDana(P, { tanggal: TGL, jumlah: 2_000_000 }, { hariIni: HARI, kunci: kunci(4) });
    expect(r.ulang).toBe(false);
    expect(kodePeringatan(r)).toEqual(["W-GANDA-DANA"]);
    await hapusDana(P, r.id, { kunci: kunci(5) });
    const t = await kirimDana(P, { tanggal: "2026-12-10", jumlah: 1 }, { hariIni: HARI });
    expect(kodePeringatan(t)).toEqual(["W-TGL"]);
    await hapusDana(P, t.id);
  });

  it("ubahDana: kolom yang tidak dikirim tetap; ganda tidak menghitung dirinya; DO-1 ikut berubah", async () => {
    const r = await ubahDana(P, id.dana1, { jumlah: "1.200.000" }, { hariIni: HARI, kunci: kunci(6) });
    expect(r.peringatan).toEqual([]);
    const b = await A.ambil(P, S.dana_operasional, id.dana1);
    expect(b).toMatchObject({ jumlah: 1_200_000, uraian: "Kiriman 1", tanggal: "2026-12-01" });
    expect((await hitung()).dana.diterima).toBe(3_200_000);
    await expect(ubahDana(G, id.dana1, { jumlah: 1 }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(ubahDana(d.kxB, id.dana1, { jumlah: 1 }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("hapusDana: hapus lunak, kiriman ulang dengan kunci sama tidak gagal, Pengelola ditolak", async () => {
    await expect(hapusDana(G, id.dana2)).rejects.toBeInstanceOf(A.AksesDitolak);
    const h1 = await hapusDana(P, id.dana2, { kunci: kunci(7) });
    expect(h1).toEqual({ id: id.dana2, ulang: false });
    const h2 = await hapusDana(P, id.dana2, { kunci: kunci(7) });
    expect(h2).toEqual({ id: id.dana2, ulang: true });
    expect((await hitung()).dana.diterima).toBe(1_200_000);
    await expect(hapusDana(d.kxB, id.dana1)).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("ubahDana pada kiriman lama tanpa mengubah tanggal/jumlah: tanpa W-TGL dan tanpa W-GANDA-DANA atas dirinya", async () => {
    const lama = await kirimDana(P, { tanggal: "2026-11-01", jumlah: 777_000 }, { hariIni: HARI });
    expect(kodePeringatan(lama)).toEqual(["W-TGL"]);
    const r = await ubahDana(P, lama.id, { uraian: "Kiriman November" }, { hariIni: HARI });
    expect(r.peringatan).toEqual([]);
    await hapusDana(P, lama.id);
  });
});

// ---------------------------------------------------------------------------
// Hutang
// ---------------------------------------------------------------------------

describe("catatHutang / ubahHutang / hapusHutang (S13)", () => {
  it("Pengelola ditolak; sewa butuh tahun usaha; W-JATUH-TEMPO", async () => {
    await expect(catatHutang(G, { tanggal: TGL, pihak: "Toko", jumlah_awal: 1000 }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(catatHutang(P, { tanggal: TGL, pihak: "Pak Lahan", jumlah_awal: "2.000.000", terkait: "sewa" }, { hariIni: HARI })).rejects.toThrow(
      /tahun usaha/,
    );
    await expect(catatHutang(P, { tanggal: TGL, pihak: "Toko", jumlah_awal: "0" }, { hariIni: HARI })).rejects.toThrow(/lebih dari 0/);
    expect(tambahHutang).toBe(catatHutang);
    const r = await tambahHutang(
      P,
      { tanggal: TGL, pihak: "Toko Tani", uraian: "Bon pupuk", jumlah_awal: "300.000", jatuh_tempo: "2026-12-01" },
      { hariIni: HARI, kunci: kunci(20) },
    );
    expect(kodePeringatan(r)).toEqual(["W-JATUH-TEMPO"]);
    id.hutangToko = r.id;
    expect(await A.ambil(P, S.hutang, r.id)).toMatchObject({ terkait: "lainnya", jumlah_awal: 300_000, transaksi_asal_id: null });
    const ulang = await catatHutang(P, { tanggal: TGL, pihak: "Toko Tani", jumlah_awal: "300.000" }, { hariIni: HARI, kunci: kunci(20) });
    expect(ulang).toMatchObject({ id: r.id, ulang: true });
  });

  it("Buat hutang sisa: bukan DP ditolak; bawaan dari DP; DP yang sudah punya hutang ditolak", async () => {
    await expect(catatHutang(P, { tanggal: TGL, pihak: "Toko", jumlah_awal: 1000, transaksi_asal_id: id.lunas }, { hariIni: HARI })).rejects.toThrow(
      /bukan pembayaran DP/,
    );
    await expect(isianHutangSisa(P, id.lunas)).rejects.toThrow(/bukan pembayaran DP/);
    await expect(isianHutangSisa(G, id.dp)).rejects.toBeInstanceOf(A.AksesDitolak);
    const bawaan = await isianHutangSisa(P, id.dp);
    expect(bawaan).toMatchObject({
      transaksi_asal_id: id.dp, pihak: "Pak Lahan", terkait: "sewa", tahun_usaha_id: id.th, unit_id: id.unit, jumlah_awal: null, no_bukti_asal: "TR-001",
    });
    const r = await catatHutang(P, { ...bawaan, jumlah_awal: "1.500.000", jatuh_tempo: "2027-01-31" }, { hariIni: HARI, kunci: kunci(21) });
    // Tanggal bawaan = tanggal DP (lebih dari 7 hari lalu) → W-TGL saja.
    expect(kodePeringatan(r)).toEqual(["W-TGL"]);
    id.hutangSewa = r.id;
    await expect(catatHutang(P, { ...bawaan, jumlah_awal: 1000 }, { hariIni: HARI })).rejects.toThrow(/sudah punya hutang sisa/);
    await expect(isianHutangSisa(P, id.dp)).rejects.toThrow(/sudah punya hutang sisa/);
  });

  it("transaksi DP asal hutang: pesan khusus untuk penghapusan", async () => {
    expect(await alasanAsalHutang(P, id.dp)).toBe("Transaksi ini menjadi asal hutang Pak Lahan. Hapus atau ubah hutangnya dulu.");
    expect(await alasanAsalHutang(P, id.lunas)).toBeNull();
    expect(await alasanAsalHutang(d.kxB, id.dp)).toBeNull();
    // Lapisan akses tetap menolak penghapusannya (sudahDipakai).
    await expect(A.hapus(P, "catat_kas_pemodal", S.transaksi, id.dp)).rejects.toThrow(/dirujuk/);
  });

  it("ubahHutang: kolom yang tidak dikirim tetap (termasuk transaksi asal)", async () => {
    // Tanggal lama tidak diubah → tanpa W-TGL walau lebih dari 7 hari lalu.
    const r = await ubahHutang(P, id.hutangSewa, { uraian: "Sisa sewa L1" }, { hariIni: HARI, kunci: kunci(22) });
    expect(r.peringatan).toEqual([]);
    expect(await A.ambil(P, S.hutang, id.hutangSewa)).toMatchObject({ uraian: "Sisa sewa L1", transaksi_asal_id: id.dp, jumlah_awal: 1_500_000, terkait: "sewa" });
    await expect(ubahHutang(P, id.hutangSewa, { tahun_usaha_id: "" }, { hariIni: HARI })).rejects.toThrow(/tahun usaha/);
    await expect(ubahHutang(G, id.hutangSewa, { uraian: "x" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(ubahHutang(d.kxB, id.hutangSewa, { uraian: "x" }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });
});

describe("bayarHutang (S13): cicilan, bawaan, HT-1..3", () => {
  it("HT sebelum bayar: belum bayar", async () => {
    const r = (await hitung()).hutang.hutang.find((h) => h.hutang_id === id.hutangSewa)!;
    expect(r).toMatchObject({ dibayar: 0, sisa: 1_500_000, status: "belum_bayar" });
  });

  it("bawaan Bayar: sub dari DP asal, musim asal yang ditutup diganti Umum, lahan dan tahun dari hutang, jumlah = HT-2", async () => {
    const b = await isianBayarHutang(P, id.hutangSewa, { hariIni: HARI });
    expect(b).toMatchObject({
      hutang_id: id.hutangSewa, tanggal: HARI, jumlah: 1_500_000, sisa: 1_500_000, dibayar_ke: "Pak Lahan", sub_kategori_id: id.subSewa,
      lingkup_unit: "unit", unit_id: id.unit, siklus_id: null, tahun_usaha_id: id.th, sumber_dana: "kas_pemodal", uraian: "Cicilan Sisa sewa L1",
    });
    await expect(isianBayarHutang(G, id.hutangSewa, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  it("Pengelola ditolak; musim ditutup yang dipilih sendiri ditolak", async () => {
    await expect(bayarHutang(G, { hutang_id: id.hutangSewa, tanggal: TGL, jumlah: 1000 }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(bayarHutang(P, { hutang_id: id.hutangSewa, tanggal: TGL, jumlah: 1000, siklus_id: id.musimLama }, { hariIni: HARI })).rejects.toThrow(
      PESAN_TERKUNCI,
    );
    await expect(bayarHutang(d.kxB, { hutang_id: id.hutangSewa, tanggal: TGL, jumlah: 1000 }, { hariIni: HARI })).rejects.toThrow(/tidak ditemukan/);
  });

  it("cicilan pertama: transaksi cicilan_hutang dengan bawaan; kunci sama → satu baris; HT-1..3 dicicil", async () => {
    const r = await bayarHutang(P, { hutang_id: id.hutangSewa, tanggal: TGL, jumlah: "500.000" }, { hariIni: HARI, kunci: kunci(30) });
    expect(r.ulang).toBe(false);
    expect(r.no_bukti).toBe("TR-004");
    expect(r.peringatan).toEqual([]);
    id.cicilan1 = r.id;
    const t = await A.ambil(P, S.transaksi, r.id);
    expect(t).toMatchObject({
      status: "cicilan_hutang", hutang_id: id.hutangSewa, no_bukti: "TR-004", sumber_dana: "kas_pemodal", sub_kategori_id: id.subSewa,
      lingkup_unit: "unit", unit_id: id.unit, siklus_id: null, tahun_usaha_id: id.th, dibayar_ke: "Pak Lahan", jumlah: 500_000,
      uraian: "Cicilan Sisa sewa L1", dibuat_oleh: k.pemodal.id,
    });
    const ulang = await bayarHutang(P, { hutang_id: id.hutangSewa, tanggal: TGL, jumlah: "500.000" }, { hariIni: HARI, kunci: kunci(30) });
    expect(ulang).toMatchObject({ id: r.id, no_bukti: "TR-004", ulang: true, peringatan: [] });
    const cicilan = await A.daftar(P, S.transaksi, { saring: eq(S.transaksi.hutang_id, id.hutangSewa) });
    expect(cicilan).toHaveLength(1);
    const h = (await hitung()).hutang.hutang.find((x) => x.hutang_id === id.hutangSewa)!;
    expect(h).toMatchObject({ dibayar: 500_000, sisa: 1_000_000, status: "dicicil" });
  });

  it("melebihi sisa → W-LEBIH-HUTANG (tetap tersimpan); lunas lalu kelebihan bayar", async () => {
    const r = await bayarHutang(
      P,
      { hutang_id: id.hutangSewa, tanggal: TGL, jumlah: "1.100.000", sumber_dana: "kas_pemodal", unit_id: id.unit, sub_kategori_id: id.subSewa, tahun_usaha_id: id.th, siklus_id: "" },
      { hariIni: HARI, kunci: kunci(31) },
    );
    expect(kodePeringatan(r)).toEqual(["W-LEBIH-HUTANG"]);
    id.cicilan2 = r.id;
    const h = (await hitung()).hutang.hutang.find((x) => x.hutang_id === id.hutangSewa)!;
    expect(h).toMatchObject({ dibayar: 1_600_000, sisa: -100_000, status: "lunas" });
    const b = await isianBayarHutang(P, id.hutangSewa, { hariIni: HARI });
    expect(b.jumlah).toBeNull();
    expect(b.sisa).toBe(-100_000);
  });

  it("ubahBayarHutang: jumlah diubah, status/hutang/no_bukti tetap, tanda diperiksa dilepas", async () => {
    // Tanda diperiksa oleh pengguna lain (dipasang langsung untuk uji).
    await A.ubah(P, "kelola_dana_hutang", S.transaksi, id.cicilan2, { diperiksa_oleh: k.pengelola.id, diperiksa_pada: "2026-12-03T10:00:00Z" });
    const r = await ubahBayarHutang(P, id.cicilan2, { jumlah: "1.000.000", status: "lunas", hutang_id: id.hutangToko }, { hariIni: HARI, kunci: kunci(32) });
    expect(r.peringatan).toEqual([]);
    expect(r.no_bukti).toBe("TR-005");
    const t = await A.ambil(P, S.transaksi, id.cicilan2);
    expect(t).toMatchObject({ jumlah: 1_000_000, status: "cicilan_hutang", hutang_id: id.hutangSewa, no_bukti: "TR-005", diperiksa_oleh: null, diperiksa_pada: null });
    const h = (await hitung()).hutang.hutang.find((x) => x.hutang_id === id.hutangSewa)!;
    expect(h).toMatchObject({ dibayar: 1_500_000, sisa: 0, status: "lunas" });
    await expect(ubahBayarHutang(P, id.lunas, { jumlah: 1 }, { hariIni: HARI })).rejects.toThrow(PESAN_BUKAN_CICILAN);
    await expect(ubahBayarHutang(G, id.cicilan2, { jumlah: 1 }, { hariIni: HARI })).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  it("hutang tanpa asal: sub wajib pada bayar pertama, lalu bawaan dari pembayaran terakhir; sumber DO → W-TALANGAN bila melebihi sisa DO", async () => {
    await expect(bayarHutang(P, { hutang_id: id.hutangToko, tanggal: TGL, jumlah: 100_000 }, { hariIni: HARI })).rejects.toThrow(/Pilih sub kategori/);
    const r1 = await bayarHutang(P, { hutang_id: id.hutangToko, tanggal: TGL, jumlah: 100_000, sub_kategori_id: id.subPupuk }, { hariIni: HARI });
    const t1 = await A.ambil(P, S.transaksi, r1.id);
    expect(t1).toMatchObject({ lingkup_unit: "umum", unit_id: null, sub_kategori_id: id.subPupuk, dibayar_ke: "Toko Tani", uraian: "Cicilan Bon pupuk" });
    const sebelum = (await hitung()).dana;
    const jumlah = Math.max(0, sebelum.sisa_bersih) + 50_000;
    const r2 = await bayarHutang(P, { hutang_id: id.hutangToko, tanggal: TGL, jumlah, sumber_dana: "dana_operasional" }, { hariIni: HARI });
    expect(kodePeringatan(r2)).toEqual(["W-TALANGAN"]);
    expect(await A.ambil(P, S.transaksi, r2.id)).toMatchObject({ sub_kategori_id: id.subPupuk, sumber_dana: "dana_operasional", status: "cicilan_hutang" });
    expect((await hitung()).dana.talangan).toBe(sebelum.talangan + 50_000);
    const lebih = await bayarHutang(P, { hutang_id: id.hutangToko, tanggal: "2026-12-02", jumlah: 1_000_000 }, { hariIni: HARI });
    expect(kodePeringatan(lebih)).toEqual(["W-LEBIH-HUTANG"]);
    await hapusBayarHutang(P, lebih.id);
    id.cicilanToko1 = r1.id;
    id.cicilanToko2 = r2.id;
  });

  it("hapusHutang dengan pembayaran ditolak dengan pesan khusus; sesudah pembayarannya dihapus boleh", async () => {
    await expect(hapusHutang(P, id.hutangToko)).rejects.toThrow(PESAN_HUTANG_DIBAYAR);
    await expect(hapusBayarHutang(G, id.cicilanToko1)).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(hapusBayarHutang(P, id.lunas)).rejects.toThrow(PESAN_BUKAN_CICILAN);
    expect(await hapusBayarHutang(P, id.cicilanToko1, { kunci: kunci(40) })).toEqual({ id: id.cicilanToko1, ulang: false });
    expect(await hapusBayarHutang(P, id.cicilanToko1, { kunci: kunci(40) })).toEqual({ id: id.cicilanToko1, ulang: true });
    await hapusBayarHutang(P, id.cicilanToko2);
    expect(await A.daftar(P, S.transaksi, { saring: eq(S.transaksi.hutang_id, id.hutangToko) })).toHaveLength(0);
    expect(await hapusHutang(P, id.hutangToko, { kunci: kunci(41) })).toEqual({ id: id.hutangToko, ulang: false });
    expect(await A.ambil(P, S.hutang, id.hutangToko)).toBeNull();
    expect((await hitung()).hutang.hutang.find((x) => x.hutang_id === id.hutangToko)).toBeUndefined();
  });

  it("nilai dari kuantitas × harga (TX-1, baris workbook): 0,29 × 100.000 melunasi 29.000 tanpa sisa semu", async () => {
    const h = await catatHutang(P, { tanggal: TGL, pihak: "Tukang Las", jumlah_awal: "29.000" }, { hariIni: HARI });
    await expect(bayarHutang(P, { hutang_id: h.id, tanggal: TGL, sub_kategori_id: id.subPupuk, kuantitas: "0,29" }, { hariIni: HARI })).rejects.toThrow(
      "Isi jumlah dibayar.",
    );
    const r = await bayarHutang(P, { hutang_id: h.id, tanggal: TGL, sub_kategori_id: id.subPupuk, kuantitas: "0,29", harga_satuan: "100.000" }, { hariIni: HARI });
    expect(r.peringatan).toEqual([]);
    expect(await A.ambil(P, S.transaksi, r.id)).toMatchObject({ jumlah: null, kuantitas: 0.29, harga_satuan: 100_000, status: "cicilan_hutang" });
    const x = (await hitung()).hutang.hutang.find((y) => y.hutang_id === h.id)!;
    expect(x.dibayar).toBeCloseTo(29_000, 2);
    expect(x.sisa).toBe(0);
    expect(x.status).toBe("lunas");
    // Ubah tanpa mengirim jumlah: nilai lama (kuantitas × harga) tetap dipakai.
    const u2 = await ubahBayarHutang(P, r.id, { catatan: "dibayar tunai" }, { hariIni: HARI });
    expect(u2.peringatan).toEqual([]);
  });

  it("pembayaran di musim yang kemudian ditutup tidak bisa diubah atau dihapus (Pemodal juga)", async () => {
    const h = await catatHutang(P, { tanggal: TGL, pihak: "Bengkel", jumlah_awal: 200_000 }, { hariIni: HARI });
    const r = await bayarHutang(P, { hutang_id: h.id, tanggal: TGL, jumlah: 50_000, sub_kategori_id: id.subPupuk, siklus_id: id.musimKunci }, { hariIni: HARI });
    // Bawaan bayar berikutnya mengambil musim dari pembayaran terakhir selama musim itu belum ditutup.
    expect((await isianBayarHutang(P, h.id, { hariIni: HARI })).siklus_id).toBe(id.musimKunci);
    // Kunci yang dikirim kosong tetap kosong (musim Umum), tidak diganti bawaan; yang tidak dikirim diisi bawaan.
    const umum = await bayarHutang(P, { hutang_id: h.id, tanggal: "2026-12-01", jumlah: 10_000, siklus_id: "" }, { hariIni: HARI });
    expect(await A.ambil(P, S.transaksi, umum.id)).toMatchObject({ siklus_id: null, sub_kategori_id: id.subPupuk });
    expect((await isianBayarHutang(P, h.id, { hariIni: HARI })).siklus_id).toBe(id.musimKunci);
    await tutupMusim(id.musimKunci);
    expect((await isianBayarHutang(P, h.id, { hariIni: HARI })).siklus_id).toBeNull();
    await expect(ubahBayarHutang(P, r.id, { jumlah: 60_000 }, { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(hapusBayarHutang(P, r.id)).rejects.toThrow(PESAN_TERKUNCI);
    // Hutangnya sendiri tidak terkunci musim.
    await ubahHutang(P, h.id, { catatan: "tetap bisa diubah" }, { hariIni: HARI });
    const t = await A.daftar(P, S.transaksi, { saring: and(eq(S.transaksi.hutang_id, h.id), eq(S.transaksi.jumlah, 50_000)) });
    expect(t).toHaveLength(1);
  });

  it("ubah pembayaran DO tanpa mengubah nilai: tanpa W-TALANGAN/W-GANDA atas dirinya; W-LEBIH-BAYAR; sub nonaktif tidak jadi bawaan", async () => {
    const subServis = ((await A.buat(P, "atur_usaha", S.sub_kategori, { nama: "Servis", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" })) as any).id as string;
    const h = await catatHutang(P, { tanggal: TGL, pihak: "Bengkel Las", jumlah_awal: 2_000_000 }, { hariIni: HARI });
    await kirimDana(P, { tanggal: TGL, jumlah: 1_000_000 }, { hariIni: HARI });
    const sisa = (await hitung()).dana.sisa_bersih;
    expect(sisa).toBeGreaterThan(0);
    // Tepat sebesar sisa DO → tidak ada talangan.
    const r = await bayarHutang(P, { hutang_id: h.id, tanggal: TGL, jumlah: sisa, sub_kategori_id: subServis, sumber_dana: "dana_operasional" }, { hariIni: HARI });
    expect(r.peringatan).toEqual([]);
    // Mengubah catatan saja: nilai lama dikembalikan ke sisa DO dan baris itu sendiri bukan "ganda".
    const u2 = await ubahBayarHutang(P, r.id, { catatan: "nota menyusul" }, { hariIni: HARI });
    expect(u2.peringatan).toEqual([]);
    // Jumlah hutang diturunkan di bawah yang sudah dibayar → W-LEBIH-BAYAR (tetap tersimpan).
    const kecil = await ubahHutang(P, h.id, { jumlah_awal: sisa - 1 }, { hariIni: HARI });
    expect(kodePeringatan(kecil)).toEqual(["W-LEBIH-BAYAR"]);
    expect(await A.ambil(P, S.hutang, h.id)).toMatchObject({ jumlah_awal: sisa - 1 });
    // Sub pembayaran terakhir dinonaktifkan → bawaan sub kosong, bayar tanpa sub ditolak.
    await A.ubah(P, "atur_usaha", S.sub_kategori, subServis, { aktif: false });
    expect((await isianBayarHutang(P, h.id, { hariIni: HARI })).sub_kategori_id).toBeNull();
    await expect(bayarHutang(P, { hutang_id: h.id, tanggal: TGL, jumlah: 1000 }, { hariIni: HARI })).rejects.toThrow(/Pilih sub kategori/);
  });
});
