/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah tutup buku dan pembatalannya, slice K (rancangan Tahap 4 §4.1, §8.3, D-9, D-11, D-12, D-14; kritik bocor
 * W-1, S-7; kritik ux W-2, W-3; kritik akuntansi W-2). Angka sintetis; uji berjalan berurutan atas satu kebun.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { bacaAngkaTutupBuku, tulisAngkaTutupBuku } from "@/inti/hitung";
import { tutupBukuMusim, batalkanTutupBuku, JENIS_TUTUP_BUKU, JENIS_BATAL_TUTUP_BUKU } from "@/inti/catat/tutup/tutup";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import { PESAN_BATAL_BUKAN_TERAKHIR, PESAN_SIDIK_BASI, TEKS_ALASAN_TUTUP } from "@/inti/tampil/laporan/nama";
import { pesanBatalAdaPembayaran } from "@/inti/tampil/laporan/teks";
import { PESAN_BERJALAN_TIDAK_SAH, PESAN_SUDAH_DIBATALKAN } from "@/inti/catat/musim/teks";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2027-02-10";
const T1 = "2027-01-15";
const T2 = "2027-02-05";
const SIDIK_PALSU = "0000000000000000";
const kunci = (n: number) => (0x7b000 + n).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nomor = 0;

const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
const trx = (nilai: Record<string, unknown>) =>
  b(S.transaksi, { no_bukti: `TT-${++nomor}`, sumber_dana: "kas_pemodal", lingkup_unit: "umum", ...nilai });
const hapus = (tabel: any, rid: string) => A.hapus(P, "atur_usaha", tabel, rid);
const kxP = () => A.konteksUsaha(u.db, k.pemodal, k.usaha);
const ambilSiklus = (sid: string) => A.ambil(P, S.siklus, sid);

async function pratinjau(siklus_id: string, tanggal: string) {
  return pratinjauTutup({ data: await A.muatDataHitung(P), hariIni: HARI, siklus_id, tanggal });
}
/** Tutup dengan sidik pratinjau terbaru (atau sidik palsu bila pratinjau tidak boleh). */
async function tutup(siklus_id: string, tanggal: string, n: number | undefined, lain: Record<string, unknown> = {}) {
  const p = await pratinjau(siklus_id, tanggal);
  return tutupBukuMusim(P, { siklus_id, tanggal_tutup: tanggal, sidik: p.sidik ?? SIDIK_PALSU, ...lain }, { hariIni: HARI, kunci: n == null ? undefined : kunci(n) });
}
const batal = (tutup_buku_id: string, n?: number) =>
  batalkanTutupBuku(P, { tutup_buku_id }, { hariIni: HARI, kunci: n == null ? undefined : kunci(n) });
const tutupBerlaku = (siklus_id: string) =>
  A.daftar(P, S.tutup_buku).then((r) => r.filter((t) => t.siklus_id === siklus_id && !t.dibatalkan_pada));

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.persiapan = await b(S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", urutan: 0, status: "terbuka", tanggal_buka: "2026-09-01" });
  id.s1 = await b(S.siklus, { nama: "Satu", tahun_usaha_id: id.th, jenis: "produksi", urutan: 1, status: "terbuka", tanggal_buka: "2026-09-05" });
  id.s2 = await b(S.siklus, { nama: "Dua", tahun_usaha_id: id.th, jenis: "produksi", urutan: 2, status: "terbuka", tanggal_buka: "2027-01-20" });
  id.s3 = await b(S.siklus, { nama: "Tiga", tahun_usaha_id: id.th, jenis: "produksi", urutan: 3 });
  const katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  const katTenaga = await b(S.kategori, { nama: "Tenaga", peran: "tenaga_kerja" });
  const katUmum = await b(S.kategori, { nama: "Umum" });
  id.pupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: katSaprodi, jenis: "biaya_usahatani" });
  id.upah = await b(S.sub_kategori, { nama: "Upah", kategori_id: katTenaga, jenis: "biaya_usahatani" });
  id.listrik = await b(S.sub_kategori, { nama: "Listrik", kategori_id: katUmum, jenis: "biaya_umum" });
  id.trxPupuk = await trx({ tanggal: "2026-10-01", sub_kategori_id: id.pupuk, lingkup_unit: "unit", unit_id: id.unit, siklus_id: id.s1, jumlah: 1_000_000 });
  id.trxBu1 = await trx({ tanggal: "2026-11-01", sub_kategori_id: id.listrik, jumlah: 300_000 });
  id.jualS2 = await b(S.penjualan, { tanggal: "2027-02-01", unit_id: id.unit, siklus_id: id.s2, berat_kg: 100, harga_per_kg: 5000 });
  // Musim kebun B (berjalan_baru kebun lain, id tutup buku kebun lain).
  const thB = ((await A.buat(d.kxB, "atur_usaha", S.tahun_usaha, { nama: "B", mulai: "2026-01-01", akhir: "2026-12-31" })) as any).id;
  id.sB = ((await A.buat(d.kxB, "atur_usaha", S.siklus, { nama: "Musim B", tahun_usaha_id: thB, status: "terbuka", tanggal_buka: "2026-02-01" })) as any).id;
  id.tbB = ((await A.buat(d.kxB, "atur_usaha", S.tutup_buku, {
    siklus_id: id.sB, tanggal_tutup: "2026-06-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
  })) as any).id;
});
afterAll(() => u?.tutup());

describe("tutupBukuMusim: butir wajib P-1..P-7 menolak dengan kalimatnya (D-11)", () => {
  it("P-1: musim persiapan → alasan BH-9; musim rencana → 'Musim belum dibuka'", async () => {
    await expect(tutup(id.persiapan, T1, 1)).rejects.toThrow(TEKS_ALASAN_TUTUP.bukan_musim_produksi);
    await expect(tutup(id.s3, T1, 1)).rejects.toThrow("Musim belum dibuka. Buka musim di Pengaturan");
  });

  it("P-2: musim produksi sebelumnya belum ditutup (nama musimnya disebut)", async () => {
    await expect(tutup(id.s2, T2, 2)).rejects.toThrow("Musim Satu belum ditutup. Tutup buku musim itu dulu.");
  });

  it("P-3: belum ada penjualan dan tidak gagal panen", async () => {
    await expect(tutup(id.s1, T1, 3)).rejects.toThrow("Belum ada penjualan.");
  });

  it("P-4: penjualan tanpa berat", async () => {
    id.jualS1 = await b(S.penjualan, { tanggal: "2026-12-15", unit_id: id.unit, siklus_id: id.s1, berat_kg: 1000, harga_per_kg: 5000 });
    const kurang = await b(S.penjualan, { tanggal: "2026-12-16", unit_id: id.unit, siklus_id: id.s1, berat_kg: null, harga_per_kg: 5000 });
    await expect(tutup(id.s1, T1, 4)).rejects.toThrow("1 penjualan belum lengkap");
    await hapus(S.penjualan, kurang);
  });

  it("P-5: tanggal sebelum batas bawah (penjualan terakhir) atau sesudah hari ini", async () => {
    await expect(tutup(id.s1, "2026-12-01", 5)).rejects.toThrow("Tanggal tutup tidak sah. Pilih tanggal");
    await expect(tutup(id.s1, "2027-02-11", 5)).rejects.toThrow("Tanggal tutup tidak sah.");
  });

  it("P-6: kasbon upah musim ini masih terbuka", async () => {
    const kas = await trx({ tanggal: "2026-12-20", sub_kategori_id: id.upah, lingkup_unit: "unit", unit_id: id.unit, siklus_id: id.s1, status: "kasbon", jumlah: 50_000 });
    await expect(tutup(id.s1, T1, 6)).rejects.toThrow("1 kasbon upah masih terbuka");
    await hapus(S.transaksi, kas);
  });

  it("P-7: transaksi bermusim ini tanpa sub kategori", async () => {
    const tanpa = await trx({ tanggal: "2026-12-20", siklus_id: id.s1, lingkup_unit: "unit", unit_id: id.unit, jumlah: 10_000 });
    await expect(tutup(id.s1, T1, 7)).rejects.toThrow("Ada 1 transaksi bermusim Satu tanpa sub kategori");
    await hapus(S.transaksi, tanpa);
    // Penolakan tidak meninggalkan tulisan apa pun.
    expect(await tutupBerlaku(id.s1)).toHaveLength(0);
    expect(await ambilSiklus(id.s1)).toMatchObject({ status: "terbuka", tanggal_tutup: null });
  });
});

describe("tutupBukuMusim: sidik, cakupan, dan angka tersimpan (D-9; akuntansi W-2; ux W-2, W-3)", () => {
  it("sidik basi (angka berubah sejak pratinjau) → PESAN_SIDIK_BASI, tanpa tulisan", async () => {
    const lama = await pratinjau(id.s1, T1);
    expect(lama.boleh).toBe(true);
    id.trxBu2 = await trx({ tanggal: "2027-01-10", sub_kategori_id: id.listrik, jumlah: 200_000 });
    await expect(
      tutupBukuMusim(P, { siklus_id: id.s1, tanggal_tutup: T1, sidik: lama.sidik }, { hariIni: HARI, kunci: kunci(10) }),
    ).rejects.toThrow(PESAN_SIDIK_BASI);
    await expect(
      tutupBukuMusim(P, { siklus_id: id.s1, tanggal_tutup: T1, sidik: SIDIK_PALSU }, { hariIni: HARI, kunci: kunci(10) }),
    ).rejects.toThrow(PESAN_SIDIK_BASI);
    expect(await tutupBerlaku(id.s1)).toHaveLength(0);
  });

  it("butir saran (S-5 kegiatan rencana) tidak pernah menolak; angka tersimpan = angka pratinjau pada T < hari ini", async () => {
    await b(S.kegiatan, { tanggal: "2026-12-01", unit_id: id.unit, status: "rencana" });
    // Biaya Umum di (T, hari ini]: tidak ikut cakupan T, sehingga angka tersimpan bukan angka hidup (akuntansi W-2).
    id.trxBuSesudah = await trx({ tanggal: "2027-02-01", sub_kategori_id: id.listrik, jumlah: 400_000 });
    const p = await pratinjau(id.s1, T1);
    expect(p.periksa.find((x) => x.kode === "S-5")).toMatchObject({ tingkat: "saran", lulus: false, banyak: 1 });
    expect(p.boleh).toBe(true);
    const hs = p.hasil;
    if (!hs?.boleh) throw new Error("pratinjau harus boleh");
    const peng0 = (await A.riwayatUsaha(P, { tabel: "pengaturan_usaha" })).length;

    const h = await tutupBukuMusim(
      P,
      { siklus_id: id.s1, tanggal_tutup: T1, sidik: p.sidik, berjalan_baru: id.s2 },
      { hariIni: HARI, kunci: kunci(11) },
    );
    expect(h).toMatchObject({ ulang: false, musim: "Satu", tanggal_tutup: T1, dibayarkan: hs.angka.bagi_hasil.dibayarkan ?? 0 });
    expect(Object.keys(h).sort()).toEqual(["dibayarkan", "id", "ids", "musim", "peringatan", "tanggal_tutup", "ulang"]);
    id.tb1 = h.id;

    const tb = (await A.ambil(P, S.tutup_buku, h.id))!;
    expect(tb).toMatchObject({ siklus_id: id.s1, tanggal_tutup: T1, ditutup_oleh: k.pemodal.id, dibatalkan_pada: null });
    expect(bacaAngkaTutupBuku(tb.angka)).toEqual(hs.angka);
    expect(tb.angka).toBe(tulisAngkaTutupBuku(hs.angka));
    const dicakup: string[] = JSON.parse(tb.transaksi_dicakup);
    expect(dicakup).toEqual([...hs.transaksi_dicakup].sort());
    expect(dicakup).toEqual(expect.arrayContaining([id.trxBu1, id.trxBu2]));
    expect(dicakup).not.toContain(id.trxBuSesudah);
    // Semua id cakupan milik kebun ini.
    for (const t of dicakup) {
      expect(await A.ambil(P, S.transaksi, t)).not.toBeNull();
      expect(await A.ambil(d.kxB, S.transaksi, t)).toBeNull();
    }
    // Hitungan kunci pratinjau (ux W-3) cocok dengan yang benar-benar terkunci: tiga hitungan transaksi saling lepas,
    // jumlahnya = semua baris terkunci (biaya umum dan kasbon tidak ikut "transaksi musim ini").
    const terkunci = new Set([id.trxPupuk, ...dicakup]).size;
    expect(p.kunci).toMatchObject({ biaya_umum: 2, kegiatan: 1, penjualan: 1, transaksi: terkunci - 2 - p.kunci!.kasbon_pribadi });
    expect(p.kunci!.transaksi + p.kunci!.biaya_umum + p.kunci!.kasbon_pribadi).toBe(terkunci);

    expect(await ambilSiklus(id.s1)).toMatchObject({ status: "ditutup", tanggal_tutup: T1 });
    // ux W-2: musim berjalan diganti dalam kiriman yang sama, satu baris riwayat pengaturan.
    expect((await kxP()).pengaturan.siklus_berjalan_id).toBe(id.s2);
    expect((await A.riwayatUsaha(P, { tabel: "pengaturan_usaha" })).length).toBe(peng0 + 1);
  });

  it("kirim ulang dengan kunci sama → ulang, nilai tampil sama, tanpa baris kedua", async () => {
    const h = await tutup(id.s1, T1, 11);
    expect(h).toMatchObject({ id: id.tb1, ulang: true, musim: "Satu", tanggal_tutup: T1 });
    expect(await tutupBerlaku(id.s1)).toHaveLength(1);
  });

  it("musim yang sudah ditutup → 'sudah ditutup'; indeks unik menolak baris kedua langsung", async () => {
    await expect(tutup(id.s1, T1, 12)).rejects.toThrow(TEKS_ALASAN_TUTUP.sudah_ditutup);
    await expect(
      A.buat(P, "atur_usaha", S.tutup_buku, {
        siklus_id: id.s1, tanggal_tutup: T1, angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
      }),
    ).rejects.toThrow("Data yang sama sudah ada.");
  });

  it("kunci kiriman tutup dipakai untuk batal → 'sudah dipakai untuk catatan lain' (bocor S-7)", async () => {
    expect(JENIS_TUTUP_BUKU).not.toBe(JENIS_BATAL_TUTUP_BUKU);
    await expect(batal(id.tb1, 11)).rejects.toThrow(/sudah dipakai untuk catatan lain/);
  });

  it("berjalan_baru tidak sah (kebun lain, musim rencana, musim yang ditutup sendiri) → GalatData, tanpa tulisan", async () => {
    for (const berjalan_baru of [id.sB, id.s3, id.s2, id.s1]) {
      await expect(tutup(id.s2, T2, 13, { berjalan_baru })).rejects.toThrow(PESAN_BERJALAN_TIDAK_SAH);
    }
    expect(await tutupBerlaku(id.s2)).toHaveLength(0);
    expect(await ambilSiklus(id.s2)).toMatchObject({ status: "terbuka" });
  });

  it("musim berikutnya ditutup tanpa berjalan_baru: pengaturan tidak disentuh", async () => {
    const peng0 = (await A.riwayatUsaha(P, { tabel: "pengaturan_usaha" })).length;
    const h = await tutup(id.s2, T2, 14);
    id.tb2 = h.id;
    expect(await ambilSiklus(id.s2)).toMatchObject({ status: "ditutup", tanggal_tutup: T2 });
    expect((await A.riwayatUsaha(P, { tabel: "pengaturan_usaha" })).length).toBe(peng0);
  });
});

describe("batalkanTutupBuku (D-14)", () => {
  it("bukan tutup buku paling akhir → ditolak", async () => {
    await expect(batal(id.tb1, 20)).rejects.toThrow(PESAN_BATAL_BUKAN_TERAKHIR);
  });

  it("musim yang punya pembayaran bagi hasil hidup → ditolak dengan jumlahnya; sesudah dihapus → boleh", async () => {
    const bayar = await b(S.pembayaran_bagi_hasil, { tanggal: "2027-02-06", siklus_id: id.s2, jumlah_dibayar: 125_000 });
    await expect(batal(id.tb2, 21)).rejects.toThrow(pesanBatalAdaPembayaran(125_000));
    await hapus(S.pembayaran_bagi_hasil, bayar);
    const h = await batal(id.tb2, 21);
    expect(h).toMatchObject({ id: id.tb2, ulang: false, musim: "Dua" });
    expect(await A.ambil(P, S.tutup_buku, id.tb2)).toMatchObject({ dibatalkan_oleh: k.pemodal.id });
    expect((await A.ambil(P, S.tutup_buku, id.tb2))!.dibatalkan_pada).not.toBeNull();
    expect(await ambilSiklus(id.s2)).toMatchObject({ status: "terbuka", tanggal_tutup: null });
    expect((await batal(id.tb2, 21)).ulang).toBe(true);
  });

  it("id basi sesudah musim ditutup ulang → 'sudah dibatalkan'; tutup buku baru tetap berlaku", async () => {
    const baru = await tutup(id.s2, T2, 22);
    expect(baru.id).not.toBe(id.tb2);
    await expect(batal(id.tb2, 23)).rejects.toThrow(PESAN_SUDAH_DIBATALKAN);
    expect((await tutupBerlaku(id.s2)).map((t) => t.id)).toEqual([baru.id]);
    expect(await ambilSiklus(id.s2)).toMatchObject({ status: "ditutup" });
  });

  it("id tutup buku kebun lain → TidakDitemukan; isian kosong → GalatData", async () => {
    await expect(batal(id.tbB)).rejects.toBeInstanceOf(A.TidakDitemukan);
    expect((await A.ambil(d.kxB, S.tutup_buku, id.tbB))!.dibatalkan_pada).toBeNull();
    await expect(batalkanTutupBuku(P, {}, { hariIni: HARI })).rejects.toBeInstanceOf(A.GalatData);
  });

  it("musim kebun lain untuk tutup → TidakDitemukan", async () => {
    await expect(tutupBukuMusim(P, { siklus_id: id.sB, tanggal_tutup: T1, sidik: SIDIK_PALSU }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });
});

describe("batas peran (kritik bocor W-1)", () => {
  it("Pengelola dengan semua sakelar menyala → AksesDitolak, pesan tanpa angka, tanpa tulisan", async () => {
    const GT: A.Konteks = {
      ...G,
      pengaturan: { ...G.pengaturan, ...A.SETELAN_CEPAT.semua_terbuka, izin_catat_kas_pemodal: true, izin_catat_penjualan: true, izin_ubah_timeline: true },
    };
    const sebelum = JSON.stringify([await A.daftar(P, S.tutup_buku), await A.daftar(P, S.siklus)]);
    for (const panggil of [
      () => tutupBukuMusim(GT, { siklus_id: id.s3, tanggal_tutup: T2, sidik: SIDIK_PALSU }, { hariIni: HARI, kunci: kunci(30) }),
      () => tutupBukuMusim(GT, {}, { hariIni: HARI }),
      () => batalkanTutupBuku(GT, { tutup_buku_id: id.tb1 }, { hariIni: HARI, kunci: kunci(31) }),
    ]) {
      const e = await panggil().then(
        () => null,
        (x: unknown) => x,
      );
      expect(e).toBeInstanceOf(A.AksesDitolak);
      expect((e as Error).message).not.toMatch(/\d/);
    }
    expect(JSON.stringify([await A.daftar(P, S.tutup_buku), await A.daftar(P, S.siklus)])).toBe(sebelum);
    const buku = await u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, k.usaha), eq(S.kiriman_klien.pengguna_id, k.pengelola.id)));
    expect(buku).toHaveLength(0);
  });
});
