/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah tanam slice C1 (rancangan Tahap 5 §4.1, §8.4, §8.6, D-4, D-5, D-7, D-20; keputusan kritik bocor W-1,
 * S-3 a; cocok S-9): aturLahanMusim, catatTanam, catatKeluarRambut.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { aturLahanMusim, catatKeluarRambut, catatTanam, peringatanIkut, JENIS_TANAM_CATAT } from "@/modul/tanaman/catat/tanam";
import { SkemaAturLahanMusim, SkemaCatatKeluarRambut, SkemaCatatTanam } from "@/modul/tanaman/catat/skema";
import {
  PESAN_BUKAN_BERJALAN,
  PESAN_MUSIM_PERSIAPAN,
  PESAN_RAMBUT_SEBELUM_TANAM,
  PESAN_RAMBUT_TANPA_TANAM,
  pesanBelumIkut,
  pesanKeluarkanBertanggal,
  pesanLahanNonaktif,
} from "@/modul/tanaman/catat/teks";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-10";
let nKunci = 0;
const kunci = () => (0xc1a000 + ++nKunci).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const kodePeringatan = (h: { peringatan: { kode: string }[] }) => h.peringatan.map((p) => p.kode);
const barisTanam = (sik: string) => A.daftar(P, T.tanam, { saring: eq(T.tanam.siklus_id, sik) });
const barisTanamTermasukHapus = (sik: string) => A.daftar(P, T.tanam, { saring: eq(T.tanam.siklus_id, sik), termasukTerhapus: true });
const lahanIkut = async (sik: string) => (await barisTanam(sik)).map((t) => t.unit_id).sort();
const riwayatTanam = () => A.riwayatUsaha(P, { tabel: "tanam", batas: 1000 });
const bukuKiriman = async (kx: A.Konteks) =>
  (await u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, kx.usaha_id), eq(S.kiriman_klien.pengguna_id, kx.pengguna.id)))).length;
const kxSegar = () => A.konteksUsaha(u.db, k.pemodal, k.usaha);
const opsi = (kc?: string) => ({ hariIni: HARI, kunci: kc ?? kunci() });

async function galat(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error("seharusnya ditolak");
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any, kx: A.Konteks = P) => ((await A.buat(kx, "atur_usaha", tabel, nilai)) as any).id as string;
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.L1 = await b(S.unit, { kode: "L1", ukuran: 5000, urutan: 1 });
  id.L2 = await b(S.unit, { kode: "L2", ukuran: 6000, urutan: 2 });
  id.L3 = await b(S.unit, { kode: "L3", urutan: 3 });
  id.L4 = await b(S.unit, { kode: "L4", ukuran: 1000, urutan: 4, aktif: false });
  id.persiapan = await b(S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", urutan: 0 });
  id.lama = await b(S.siklus, { nama: "Musim Lama", tahun_usaha_id: id.th, urutan: 1, status: "terbuka", tanggal_buka: "2026-09-01" });
  id.s1 = await b(S.siklus, { nama: "Musim Satu", tahun_usaha_id: id.th, urutan: 2, status: "terbuka", tanggal_buka: "2026-12-01" });
  id.s2 = await b(S.siklus, { nama: "Musim Dua", tahun_usaha_id: id.th, urutan: 3 });
  id.s3 = await b(S.siklus, { nama: "Musim Tiga", tahun_usaha_id: id.th, urutan: 4, status: "terbuka", tanggal_buka: "2027-03-01" });
  // Musim Lama: L1 bertanggal tanam 2026-12-20 (untuk W-TANAM-TUMPANG), lalu ditutup bukunya.
  await b(T.tanam, { siklus_id: id.lama, unit_id: id.L1, tanggal_tanam: "2026-12-20" });
  await b(S.tutup_buku, { siklus_id: id.lama, tanggal_tutup: "2026-11-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s1 });
  P = await kxSegar();
  // Rencana per ukuran di Musim Dua (PL-33 sebelum/sesudah pembentukan baris tanam).
  const kat = await b(S.kategori, { nama: "Kategori Uji" });
  id.sub = await b(S.sub_kategori, { nama: "Sub Uji", kategori_id: kat, jenis: "biaya_usahatani" });
  id.sat = await b(S.satuan, { nama: "satuan-uji" });
  await b(S.anggaran_pos, {
    uraian: "Pos uji", cara_kuantitas: "per_ukuran", siklus_id: id.s2, sub_kategori_id: id.sub, satuan_id: id.sat, harga_satuan: 1000, kebutuhan_per_1000: 3,
  });
  // Kebun B (TidakDitemukan / GalatData).
  const thB = await b(S.tahun_usaha, { nama: "B", mulai: "2026-01-01", akhir: "2026-12-31" }, d.kxB);
  id.sB = await b(S.siklus, { nama: "Musim B", tahun_usaha_id: thB }, d.kxB);
  id.uB = await b(S.unit, { kode: "LB", ukuran: 100 }, d.kxB);
});
afterAll(() => u?.tutup());

describe("skema tanam (aman untuk klien, .strict())", () => {
  it("unit_ids: satu teks atau larik, kosong → [], unik; kunci asing ditolak", () => {
    expect(SkemaAturLahanMusim.parse({ siklus_id: "s", unit_ids: "a" }).unit_ids).toEqual(["a"]);
    expect(SkemaAturLahanMusim.parse({ siklus_id: "s", unit_ids: ["a", "b", "a", ""] }).unit_ids).toEqual(["a", "b"]);
    expect(SkemaAturLahanMusim.parse({ siklus_id: "s" }).unit_ids).toEqual([]);
    expect(SkemaAturLahanMusim.safeParse({ siklus_id: "s", kunci_kirim: "x" }).success).toBe(false);
    expect(SkemaAturLahanMusim.safeParse({ siklus_id: "s", unit_ids: Array.from({ length: 201 }, (_, i) => `u${i}`) }).success).toBe(false);
  });

  it("catat tanam: kunci tidak dikirim = tidak berubah, \"\" = dikosongkan; siklus/unit wajib", () => {
    expect(SkemaCatatTanam.parse({ siklus_id: "s", unit_id: "u" })).toEqual({ siklus_id: "s", unit_id: "u" });
    expect(SkemaCatatTanam.parse({ siklus_id: "s", unit_id: "u", tanggal_tanam: "", varietas: " " })).toEqual({
      siklus_id: "s", unit_id: "u", tanggal_tanam: null, varietas: null,
    });
    expect(SkemaCatatTanam.safeParse({ siklus_id: "s", unit_id: "u", tanggal_tanam: "2026-02-30" }).success).toBe(false);
    expect(SkemaCatatTanam.safeParse({ siklus_id: "s", unit_id: "u", varietas: "x".repeat(81) }).success).toBe(false);
    expect(SkemaCatatTanam.safeParse({ unit_id: "u" }).success).toBe(false);
  });

  it("keluar rambut: musim dan tanggal wajib dari klien (bocor S-3 a)", () => {
    expect(SkemaCatatKeluarRambut.safeParse({ siklus_id: "s", unit_id: "u" }).success).toBe(false);
    expect(SkemaCatatKeluarRambut.safeParse({ unit_id: "u", tanggal_keluar_rambut: "2026-12-01" }).success).toBe(false);
    expect(SkemaCatatKeluarRambut.safeParse({ siklus_id: "s", unit_id: "u", tanggal_keluar_rambut: "2026-12-01" }).success).toBe(true);
  });

  it("peringatanIkut murni: pertama, kosong, luas kosong", () => {
    const lahan = [
      { id: "a", kode: "A", aktif: true, ukuran: 100 },
      { id: "b", kode: "B", aktif: true, ukuran: null },
    ];
    expect(peringatanIkut(0, [], lahan).map((p) => p.kode)).toEqual(["W-IKUT-KOSONG"]);
    expect(peringatanIkut(0, ["a"], lahan).map((p) => p.kode)).toEqual(["W-IKUT-PERTAMA"]);
    expect(peringatanIkut(0, ["a", "b"], lahan).map((p) => p.kode)).toEqual(["W-LUAS-KOSONG"]);
    expect(peringatanIkut(2, ["a"], lahan).map((p) => p.kode)).toEqual([]);
  });
});

describe("aturLahanMusim (kelola_musim, D-20)", () => {
  it("Pengelola ditolak lebih dulu: AksesDitolak tanpa angka, tanpa baris, tanpa buku kiriman", async () => {
    const buku = await bukuKiriman(G);
    const e = await galat(aturLahanMusim(G, { siklus_id: id.s1, unit_ids: [id.L1] }, opsi()));
    expect(e).toBeInstanceOf(A.AksesDitolak);
    expect(e.message).not.toMatch(/\d/);
    expect(await barisTanam(id.s1)).toHaveLength(0);
    expect(await bukuKiriman(G)).toBe(buku);
  });

  it("musim persiapan, musim ditutup, musim/lahan kebun lain, lahan baru nonaktif ditolak", async () => {
    expect((await galat(aturLahanMusim(P, { siklus_id: id.persiapan, unit_ids: [id.L1] }, opsi()))).message).toBe(PESAN_MUSIM_PERSIAPAN);
    expect((await galat(aturLahanMusim(P, { siklus_id: id.lama, unit_ids: [id.L1] }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect(await galat(aturLahanMusim(P, { siklus_id: id.sB, unit_ids: [id.L1] }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect(await galat(aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.uB] }, opsi()))).toBeInstanceOf(A.GalatData);
    expect((await galat(aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L1, id.L4] }, opsi()))).message).toBe(pesanLahanNonaktif("L4"));
    expect(await barisTanam(id.s1)).toHaveLength(0);
    expect(await A.daftar(d.kxB, T.tanam)).toHaveLength(0);
  });

  it("himpunan: buat yang baru, hapus lunak yang keluar, ikutkan lagi sesudah dikeluarkan (0004)", async () => {
    const r1 = await aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L1, id.L2] }, opsi());
    expect(r1.id).toBe(id.s1);
    expect(kodePeringatan(r1)).toEqual(["W-IKUT-PERTAMA"]);
    expect(await lahanIkut(id.s1)).toEqual([id.L1, id.L2].sort());

    // Himpunan sama: tidak menulis apa pun.
    const riwayat = (await riwayatTanam()).length;
    const r2 = await aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L2, id.L1] }, opsi());
    expect(r2.peringatan).toEqual([]);
    expect((await riwayatTanam()).length).toBe(riwayat);

    // L2 keluar, L3 (tanpa luas) masuk.
    const r3 = await aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L1, id.L3] }, opsi());
    expect(kodePeringatan(r3)).toEqual(["W-LUAS-KOSONG"]);
    expect(await lahanIkut(id.s1)).toEqual([id.L1, id.L3].sort());
    const terhapus = (await barisTanamTermasukHapus(id.s1)).filter((t) => t.dihapus_pada);
    expect(terhapus.map((t) => t.unit_id)).toEqual([id.L2]);

    // L2 diikutkan lagi: indeks unik parsial menerima baris hidup baru.
    await aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L1, id.L2, id.L3] }, opsi());
    expect(await lahanIkut(id.s1)).toEqual([id.L1, id.L2, id.L3].sort());
    const r = await riwayatTanam();
    expect(r.filter((x) => x.aksi === "hapus")).toHaveLength(1);
    expect(r.filter((x) => x.aksi === "buat" && x.baris_id && JSON.parse(x.sesudah!).siklus_id === id.s1)).toHaveLength(4);
  });

  it("mengeluarkan lahan bertanggal tanam butuh yakin", async () => {
    await catatTanam(P, { siklus_id: id.s1, unit_id: id.L3, tanggal_tanam: "2026-12-05" }, opsi());
    const e = await galat(aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L1, id.L2] }, opsi()));
    expect(e.message).toBe(pesanKeluarkanBertanggal("L3"));
    expect(await lahanIkut(id.s1)).toEqual([id.L1, id.L2, id.L3].sort());
    await aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L1, id.L2], yakin: "ya" }, opsi());
    expect(await lahanIkut(id.s1)).toEqual([id.L1, id.L2].sort());
  });

  it("himpunan kosong → W-IKUT-KOSONG, semua baris musim itu dihapus lunak", async () => {
    const r = await aturLahanMusim(P, { siklus_id: id.s3, unit_ids: [id.L1] }, opsi());
    expect(kodePeringatan(r)).toEqual(["W-IKUT-PERTAMA"]);
    const kosong = await aturLahanMusim(P, { siklus_id: id.s3, unit_ids: [] }, opsi());
    expect(kodePeringatan(kosong)).toEqual(["W-IKUT-KOSONG"]);
    expect(await barisTanam(id.s3)).toHaveLength(0);
  });

  it("idempotensi (§8.6): kunci sama → ulang, satu tulisan; kunci untuk jenis lain ditolak; gagal tanpa buku; kiriman ulang sesudah perubahan lain tidak membalik", async () => {
    const kc = kunci();
    const a = await aturLahanMusim(P, { siklus_id: id.s3, unit_ids: [id.L1, id.L2] }, opsi(kc));
    expect(a.ulang).toBe(false);
    const riwayat = (await riwayatTanam()).length;
    await aturLahanMusim(P, { siklus_id: id.s3, unit_ids: [id.L1] }, opsi());
    const ulang = await aturLahanMusim(P, { siklus_id: id.s3, unit_ids: [id.L1, id.L2] }, opsi(kc));
    expect(ulang.ulang).toBe(true);
    expect(ulang.peringatan).toEqual([]);
    expect(await lahanIkut(id.s3)).toEqual([id.L1]);
    expect((await riwayatTanam()).length).toBe(riwayat + 1);
    const e = await galat(catatTanam(P, { siklus_id: id.s3, unit_id: id.L1, varietas: "x" }, opsi(kc)));
    expect(e.message).toMatch(/Kunci kiriman ini sudah dipakai untuk catatan lain/);
    const buku = await bukuKiriman(P);
    await galat(aturLahanMusim(P, { siklus_id: id.s3, unit_ids: [id.L4] }, opsi()));
    expect(await bukuKiriman(P)).toBe(buku);
  });
});

describe("catatTanam (catat_tanam, D-5)", () => {
  it("Pengelola pada musim tanpa baris tanam ditolak; tidak ada baris yang dibentuk", async () => {
    const e = await galat(catatTanam(G, { siklus_id: id.s2, unit_id: id.L1, tanggal_tanam: "2026-12-05" }, opsi()));
    expect(e).toBeInstanceOf(A.GalatData);
    expect(e.message).toBe(pesanBelumIkut("L1", false));
    expect(await barisTanam(id.s2)).toHaveLength(0);
  });

  it("Pemodal pada musim tanpa baris: semua lahan aktif dibentuk (kelola_musim), W-IKUT-DIBENTUK, PL-33 tetap", async () => {
    const sebelum = (await A.hitungUsaha(P, { hariIni: HARI })).inti.biaya_unit.rencana_realisasi_musim;
    expect(sebelum.some((b) => b.siklus_id === id.s2)).toBe(true);
    const r = await catatTanam(P, { siklus_id: id.s2, unit_id: id.L2, tanggal_tanam: "2026-12-08" }, opsi());
    expect(kodePeringatan(r)).toEqual(expect.arrayContaining(["W-IKUT-DIBENTUK", "W-TANAM-RENCANA"]));
    expect(await lahanIkut(id.s2)).toEqual([id.L1, id.L2, id.L3].sort());
    const sesudah = (await A.hitungUsaha(P, { hariIni: HARI })).inti.biaya_unit.rencana_realisasi_musim;
    expect(sesudah).toEqual(sebelum);
    const b = (await barisTanam(id.s2)).find((t) => t.unit_id === id.L2)!;
    expect(b.tanggal_tanam).toBe("2026-12-08");
    const buat = (await riwayatTanam()).filter((x) => x.aksi === "buat" && JSON.parse(x.sesudah!).siklus_id === id.s2);
    expect(buat).toHaveLength(3);
  });

  it("Pengelola mengubah tanggal pada baris yang ada; lahan tak ikut ditolak; siklus/unit tidak pernah ditulis", async () => {
    const r = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2026-12-02", varietas: "Varietas Uji" }, opsi());
    expect(r.ulang).toBe(false);
    const b = (await barisTanam(id.s1)).find((t) => t.unit_id === id.L1)!;
    expect(b).toMatchObject({ tanggal_tanam: "2026-12-02", varietas: "Varietas Uji", siklus_id: id.s1, unit_id: id.L1 });
    const ubah = (await riwayatTanam()).find((x) => x.aksi === "ubah" && x.baris_id === b.id)!;
    expect(JSON.parse(ubah.sebelum!).tanggal_tanam).toBeNull();
    expect(JSON.parse(ubah.sesudah!).tanggal_tanam).toBe("2026-12-02");
    // L3 sudah dikeluarkan dari Musim Satu: tidak ikut → ditolak untuk semua peran (Pemodal tidak membentuk ulang).
    expect((await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L3, tanggal_tanam: "2026-12-02" }, opsi()))).message).toBe(pesanBelumIkut("L3", false));
    expect((await galat(catatTanam(P, { siklus_id: id.s1, unit_id: id.L3, tanggal_tanam: "2026-12-02" }, opsi()))).message).toBe(pesanBelumIkut("L3", true));
    // Kunci asing (siklus/unit lain sebagai kolom) tidak bisa lewat skema .strict().
    expect(await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2026-12-02", siklus_id_baru: id.s2 } as any, opsi()))).toBeInstanceOf(A.GalatData);
  });

  it("musim/lahan kebun lain → TidakDitemukan; persiapan ditolak", async () => {
    expect(await galat(catatTanam(G, { siklus_id: id.sB, unit_id: id.L1, tanggal_tanam: "2026-12-02" }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect(await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.uB, tanggal_tanam: "2026-12-02" }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect(await galat(catatTanam(G, { siklus_id: id.persiapan, unit_id: id.L1, tanggal_tanam: "2026-12-02" }, opsi()))).toBeInstanceOf(A.GalatData);
  });

  it("aturan tanggal pada nilai gabungan: rambut tanpa tanam, rambut ≤ tanam, tanam dipindah melewati rambut", async () => {
    expect((await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L2, tanggal_keluar_rambut: "2027-01-20" }, opsi()))).message).toBe(PESAN_RAMBUT_TANPA_TANAM);
    expect(
      (await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_keluar_rambut: "2026-12-02" }, opsi()))).message,
    ).toBe(PESAN_RAMBUT_SEBELUM_TANAM);
    await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_keluar_rambut: "2027-01-20" }, opsi());
    expect((await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2027-01-21" }, opsi()))).message).toBe(PESAN_RAMBUT_SEBELUM_TANAM);
    // Mengosongkan tanam sementara rambut terisi juga ditolak.
    expect((await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "" }, opsi()))).message).toBe(PESAN_RAMBUT_TANPA_TANAM);
  });

  it("kunci tidak dikirim = tetap; \"\" = dikosongkan (W-TANAM-KOSONGKAN); tanpa perubahan = tanpa riwayat", async () => {
    await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, catatan: "Catatan uji" }, opsi());
    let b = (await barisTanam(id.s1)).find((t) => t.unit_id === id.L1)!;
    expect(b).toMatchObject({ tanggal_tanam: "2026-12-02", tanggal_keluar_rambut: "2027-01-20", varietas: "Varietas Uji", catatan: "Catatan uji" });
    const riwayat = (await riwayatTanam()).length;
    const sama = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, varietas: "Varietas Uji" }, opsi());
    expect(sama.peringatan).toEqual([]);
    expect((await riwayatTanam()).length).toBe(riwayat);
    const r = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_keluar_rambut: "", tanggal_tanam: "", varietas: "" }, opsi());
    expect(kodePeringatan(r)).toContain("W-TANAM-KOSONGKAN");
    b = (await barisTanam(id.s1)).find((t) => t.unit_id === id.L1)!;
    expect(b).toMatchObject({ tanggal_tanam: null, tanggal_keluar_rambut: null, varietas: null, catatan: "Catatan uji" });
  });

  it("peringatan tanggal: sebelum buka, jauh ke depan, tumpang musim lebih awal, rambut di depan", async () => {
    const sebelum = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2026-11-25" }, opsi());
    // L1 juga tercatat 2026-12-20 di Musim Lama, jadi tanggal ini sekaligus tumpang.
    expect(kodePeringatan(sebelum)).toEqual(["W-TANAM-SEBELUM-BUKA", "W-TANAM-TUMPANG"]);
    // Pengelola (tanpa kelola_musim) tidak diarahkan ke Pengaturan (ux S-4); Pemodal diarahkan ke menu yang benar.
    expect(sebelum.peringatan[0].pesan).toContain("minta Pemodal mengubah tanggal buka");
    expect(sebelum.peringatan[0].pesan).not.toContain("Pengaturan");
    const sebelumP = await catatTanam(P, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2026-11-24" }, opsi());
    expect(sebelumP.peringatan.find((w) => w.kode === "W-TANAM-SEBELUM-BUKA")?.pesan).toContain("Pengaturan › Tahun usaha dan musim");
    const jauh = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L2, tanggal_tanam: "2027-01-10" }, opsi());
    expect(kodePeringatan(jauh)).toEqual(["W-TANAM-JAUH"]);
    // Musim Lama (lebih awal, sudah ditutup) mencatat L1 ditanam 2026-12-20: tanggal 2026-12-15 di Musim Satu tumpang.
    const tumpang = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2026-12-15" }, opsi());
    expect(kodePeringatan(tumpang)).toEqual(["W-TANAM-TUMPANG"]);
    expect(tumpang.peringatan[0].pesan).toContain("Musim Lama");
    const depan = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2026-11-01", tanggal_keluar_rambut: "2026-12-20" }, opsi());
    expect(kodePeringatan(depan)).toEqual(expect.arrayContaining(["W-TANAM-SEBELUM-BUKA", "W-RAMBUT-DEPAN"]));
  });

  it("W-RAMBUT-MELESET dari parameter efektif (cocok S-9): bawaan, lalu parameter musim", async () => {
    // Tanpa parameter: bawaan Sawala. HST rambut 49 di dalam jendela bawaan; HST 30 di luar.
    const tanam = "2026-11-01";
    const dalam = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: tanam, tanggal_keluar_rambut: "2026-12-20" }, opsi());
    expect(kodePeringatan(dalam)).not.toContain("W-RAMBUT-MELESET");
    const luar = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_keluar_rambut: "2026-12-01" }, opsi());
    expect(kodePeringatan(luar)).toContain("W-RAMBUT-MELESET");
    // Parameter musim: umur 100..110, rambut 20..30 → jendela HST 70..90. HST 49 kini di luar, HST 80 di dalam.
    await A.buat(P, "atur_usaha", T.parameter_tanam, {
      siklus_id: id.s1, umur_panen_awal_hst: 100, umur_panen_akhir_hst: 110, hari_rambut_ke_panen_awal: 20, hari_rambut_ke_panen_akhir: 30,
    });
    const r49 = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_keluar_rambut: "2026-12-20" }, opsi());
    expect(kodePeringatan(r49)).toContain("W-RAMBUT-MELESET");
    expect(r49.peringatan.find((p) => p.kode === "W-RAMBUT-MELESET")!.pesan).toContain("70–90");
    const r80 = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, tanggal_tanam: "2026-10-01", tanggal_keluar_rambut: "2026-12-20" }, opsi());
    expect(kodePeringatan(r80)).not.toContain("W-RAMBUT-MELESET");
  });

  it("idempotensi (§8.6) catatTanam", async () => {
    const kc = kunci();
    const a = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L2, catatan: "Pertama" }, opsi(kc));
    const riwayat = (await riwayatTanam()).length;
    const b = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L2, catatan: "Pertama" }, opsi(kc));
    expect(b).toMatchObject({ ulang: true, id: a.id, peringatan: [] });
    expect((await riwayatTanam()).length).toBe(riwayat);
    const e = await galat(catatKeluarRambut(G, { siklus_id: id.s1, unit_id: id.L2, tanggal_keluar_rambut: "2027-02-01" }, opsi(kc)));
    expect(e.message).toMatch(/Kunci kiriman ini sudah dipakai untuk catatan lain/);
    const buku = await bukuKiriman(G);
    await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L3, catatan: "x" }, opsi()));
    expect(await bukuKiriman(G)).toBe(buku);
    const h = await u.db.select().from(S.kiriman_klien).where(eq(S.kiriman_klien.kunci, kc));
    expect(h.map((x) => x.jenis)).toEqual([JENIS_TANAM_CATAT]);
  });
});

describe("catatKeluarRambut (daring saja, bocor S-3 a)", () => {
  it("hanya musim berjalan; musim yang berganti sesudah halaman dibuka ditolak", async () => {
    await catatTanam(G, { siklus_id: id.s1, unit_id: id.L2, tanggal_tanam: "2026-11-01", tanggal_keluar_rambut: "" }, opsi());
    expect((await galat(catatKeluarRambut(G, { siklus_id: id.s2, unit_id: id.L2, tanggal_keluar_rambut: "2026-12-20" }, opsi()))).message).toBe(PESAN_BUKAN_BERJALAN);
    expect((await galat(catatKeluarRambut(G, { siklus_id: id.sB, unit_id: id.L2, tanggal_keluar_rambut: "2026-12-20" }, opsi()))).message).toBe(PESAN_BUKAN_BERJALAN);
    const r = await catatKeluarRambut(G, { siklus_id: id.s1, unit_id: id.L2, tanggal_keluar_rambut: "2026-12-20" }, opsi());
    expect(r.ulang).toBe(false);
    expect((await barisTanam(id.s1)).find((t) => t.unit_id === id.L2)!.tanggal_keluar_rambut).toBe("2026-12-20");
    // Musim berjalan diganti; kiriman yang masih membawa Musim Satu ditolak, tidak ditulis ke musim lain.
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s2 });
    expect((await galat(catatKeluarRambut(G, { siklus_id: id.s1, unit_id: id.L2, tanggal_keluar_rambut: "2026-12-21" }, opsi()))).message).toBe(PESAN_BUKAN_BERJALAN);
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s1 });
  });

  it("tidak pernah membentuk baris; aturan tanggal sama dengan catatTanam", async () => {
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s3 });
    // Musim Tiga punya satu baris (L1). L2 tidak ikut → ditolak, tanpa baris baru.
    expect((await galat(catatKeluarRambut(P, { siklus_id: id.s3, unit_id: id.L2, tanggal_keluar_rambut: "2027-03-20" }, opsi()))).message).toBe(pesanBelumIkut("L2", true));
    expect((await galat(catatKeluarRambut(G, { siklus_id: id.s3, unit_id: id.L1, tanggal_keluar_rambut: "2027-03-20" }, opsi()))).message).toBe(PESAN_RAMBUT_TANPA_TANAM);
    expect(await lahanIkut(id.s3)).toEqual([id.L1]);
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s1 });
  });
});

describe("kunci musim (D-7) untuk semua peran, terbuka lagi sesudah tutup buku dibatalkan", () => {
  it("musim ditutup: aturLahanMusim, catatTanam, catatKeluarRambut ditolak; sesudah batal boleh lagi", async () => {
    const tutup = (await A.buat(P, "atur_usaha", S.tutup_buku, {
      siklus_id: id.s1, tanggal_tutup: "2027-02-28", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
    })) as any;
    const potret = JSON.stringify(await barisTanam(id.s1));
    expect((await galat(aturLahanMusim(P, { siklus_id: id.s1, unit_ids: [id.L1] }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect((await galat(catatTanam(P, { siklus_id: id.s1, unit_id: id.L1, varietas: "Baru" }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect((await galat(catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, varietas: "Baru" }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect((await galat(catatKeluarRambut(G, { siklus_id: id.s1, unit_id: id.L2, tanggal_keluar_rambut: "2026-12-22" }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect(JSON.stringify(await barisTanam(id.s1))).toBe(potret);
    await A.ubah(P, "atur_usaha", S.tutup_buku, tutup.id, { dibatalkan_pada: "2027-03-01T00:00:00.000Z" } as any);
    const r = await catatTanam(G, { siklus_id: id.s1, unit_id: id.L1, varietas: "Baru" }, opsi());
    expect(r.ulang).toBe(false);
    expect((await barisTanam(id.s1)).find((t) => t.unit_id === id.L1)!.varietas).toBe("Baru");
  });
});
