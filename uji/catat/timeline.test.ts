/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah timeline (rancangan Tahap 5 §4.2, §8.4, D-8, D-9; keputusan kritik ux W-2, W-3, bocor S-5, cocok S-9):
 * simpan/hapus baris, geser HST, naik/turun dalam kelompok HST, Pakai templat, Salin dari musim lain, Simpan sebagai
 * templat. Nama fase, bahan, dan kegiatan di uji ini sintetis.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { kiriman_klien } from "@/inti/skema/kiriman";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import {
  geserHst,
  hapusBarisTimeline,
  salinTimeline,
  simpanBarisTimeline,
  terapkanTemplat,
  urutkanBarisTimeline,
  urutTampil,
  JENIS_TIMELINE_BARIS,
} from "@/modul/tanaman/catat/timeline";
import {
  arsipkanTemplat,
  gandakanTemplat,
  hapusBarisTemplat,
  hapusFaseTemplat,
  hapusTemplat,
  simpanBarisTemplat,
  simpanFaseTemplat,
  simpanSebagaiTemplat,
  simpanTemplat,
} from "@/modul/tanaman/catat/templat";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { lepasDariTimeline } from "@/inti/catat/anggaran/anggaran";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import { sidikTimeline } from "@/modul/tanaman/catat/sidik-timeline";
import { SkemaBarisTimeline, pilihKolom } from "@/modul/tanaman/catat/skema-timeline";
import {
  PESAN_DOSIS_TANPA_BAHAN,
  PESAN_FASE_BUKAN_MUSIM,
  PESAN_HST_WAJIB,
  PESAN_MUSIM_PERSIAPAN,
  PESAN_PINDAH_MUSIM,
  PESAN_SIDIK_TIMELINE,
  PESAN_SUMBER_KOSONG,
  PESAN_SUMBER_SAMA,
  PESAN_SUMBER_TEMPLAT_KOSONG,
  PESAN_SUMBER_TIDAK_ADA,
  PESAN_TEMPLAT_ARSIP,
  PESAN_TEMPLAT_KOSONG,
  PERINGATAN_DOSIS_KOSONG,
  pesanBahanNonaktif,
  pesanTanpaKemasan,
  pesanUrutTepiAtas,
  pesanUrutTepiBawah,
} from "@/modul/tanaman/catat/teks-timeline";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

let urut = 0x7000;
const kunci = () => (++urut).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let P: A.Konteks;
let G: A.Konteks;
let GT: A.Konteks;
let B: A.Konteks;
const id: Record<string, string> = {};

const b = async (tabel: any, nilai: any, tindakan: A.Tindakan = "atur_usaha") => ((await A.buat(P, tindakan, tabel, nilai)) as any).id as string;

beforeAll(async () => {
  u = await dbUji();
  const k = await siapkanKebunKosong(u.db);
  const d = await siapkanDuaKebun(u.db);
  B = d.kxB;
  P = k.kxPemodal;
  G = k.kxPengelola;
  GT = { ...G, pengaturan: { ...G.pengaturan, izin_ubah_timeline: true } };
  id.kg = await b(S.satuan, { nama: "kg" });
  id.sak = await b(S.satuan, { nama: "sak" });
  id.alfa = await b(S.bahan, { nama: "Alfa", satuan_pakai_id: id.kg, kemasan_beli_id: id.sak, urutan: 1 });
  id.beta = await b(S.bahan, { nama: "Beta", satuan_pakai_id: id.kg, urutan: 2 });
  id.mati = await b(S.bahan, { nama: "Gamma", satuan_pakai_id: id.kg, aktif: false, urutan: 3 });
  id.jk = await b(T.jenis_kerja, { nama: "Garap", cara_hok: "per_luas" });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.persiapan = await b(S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", status: "terbuka", urutan: 0 });
  id.m1 = await b(S.siklus, { nama: "Musim Satu", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", urutan: 1 });
  id.m2 = await b(S.siklus, { nama: "Musim Dua", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 2 });
  id.m3 = await b(S.siklus, { nama: "Musim Tiga", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 3 });
  id.mTb = await b(S.siklus, { nama: "Musim Tutup", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", urutan: 4 });
  await A.buat(P, "atur_usaha", S.tutup_buku, { siklus_id: id.mTb, tanggal_tutup: "2026-12-03", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  id.fTunas = await b(T.fase_tanam, { siklus_id: id.m1, nama: "Tunas", hst_mulai: 0, urutan: 1 });
  id.fPetik = await b(T.fase_tanam, { siklus_id: id.m1, nama: "Petik", tanda_panen: true, urutan: 2 });
  id.fLain = await b(T.fase_tanam, { siklus_id: id.m2, nama: "Tunas", hst_mulai: 0, urutan: 1 });
  await b(T.parameter_tanam, { siklus_id: id.m1, umur_panen_awal_hst: 50, umur_panen_akhir_hst: 60 });
});
afterAll(() => u?.tutup());

const baris = (o: Record<string, unknown> = {}) => ({ siklus_id: id.m1, hst: "3", kegiatan: "Siram", ...o });
const hidup = async (siklus_id: string) => urutTampil(await A.daftar(P, T.timeline, { saring: eq(T.timeline.siklus_id, siklus_id) }));
const banyakKiriman = async (kx: A.Konteks) =>
  (await u.db.select().from(kiriman_klien).where(and(eq(kiriman_klien.usaha_id, kx.usaha_id), eq(kiriman_klien.pengguna_id, kx.pengguna.id)))).length;

describe("simpanBarisTimeline", () => {
  it("Pengelola tanpa izin ditolak di baris pertama tanpa baris kiriman; dengan izin boleh", async () => {
    const GX: A.Konteks = { ...G, pengaturan: { ...G.pengaturan, izin_ubah_timeline: false } };
    const sebelum = await banyakKiriman(GX);
    await expect(simpanBarisTimeline(GX, baris(), { kunci: kunci() })).rejects.toBeInstanceOf(A.AksesDitolak);
    expect(await banyakKiriman(GX)).toBe(sebelum);
    const h = await simpanBarisTimeline(GT, baris({ kegiatan: "Siram pagi" }), { kunci: kunci() });
    expect((await A.ambil(P, T.timeline, h.id))).toMatchObject({ urutan: 1, hst: 3, kegiatan: "Siram pagi" });
    id.r1 = h.id;
  });

  it("kunci asing ditolak; pilihKolom membuang kunci kiriman", async () => {
    await expect(simpanBarisTimeline(P, { ...baris(), kunci_kirim: "x" })).rejects.toThrow(A.GalatData);
    expect(pilihKolom(SkemaBarisTimeline, { ...baris(), kunci_kirim: "x", pengguna_draf: "y" })).toEqual(baris());
  });

  it("aturan isi: fase musim lain, HST wajib kecuali fase panen, dosis tanpa bahan, kemasan tanpa kemasan beli, bahan nonaktif, batas HST", async () => {
    await expect(simpanBarisTimeline(P, baris({ fase_id: id.fLain }))).rejects.toThrow(PESAN_FASE_BUKAN_MUSIM);
    await expect(simpanBarisTimeline(P, baris({ hst: "" }))).rejects.toThrow(PESAN_HST_WAJIB);
    await expect(simpanBarisTimeline(P, baris({ dosis_per_1000: "2" }))).rejects.toThrow(PESAN_DOSIS_TANPA_BAHAN);
    await expect(simpanBarisTimeline(P, baris({ bahan_id: id.beta, dosis_per_1000: "1", satuan_dosis: "kemasan" }))).rejects.toThrow(pesanTanpaKemasan("Beta"));
    await expect(simpanBarisTimeline(P, baris({ bahan_id: id.mati, dosis_per_1000: "1" }))).rejects.toThrow(pesanBahanNonaktif("Gamma"));
    await expect(simpanBarisTimeline(P, baris({ hst: "-91" }))).rejects.toThrow(/HST/);
    await expect(simpanBarisTimeline(P, baris({ hst: "3651" }))).rejects.toThrow(/HST/);
    await expect(simpanBarisTimeline(P, baris({ siklus_id: id.persiapan }))).rejects.toThrow(PESAN_MUSIM_PERSIAPAN);
    await expect(simpanBarisTimeline(P, baris({ siklus_id: id.mTb }))).rejects.toThrow(PESAN_TERKUNCI);
    await expect(simpanBarisTimeline(P, baris({ fase_id: id.fLain.replace(/./, "z") }))).rejects.toThrow(A.GalatData);
    await expect(simpanBarisTimeline(B, baris())).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("fase panen boleh tanpa HST; HST −90 dan 3.650 diterima; dosis kosong dan patokan kosong = peringatan", async () => {
    const panen = await simpanBarisTimeline(P, baris({ hst: "", fase_id: id.fPetik, kegiatan: "Petik" }), { kunci: kunci() });
    expect((await A.ambil(P, T.timeline, panen.id))!.hst).toBeNull();
    id.rPanen = panen.id;
    const h = await simpanBarisTimeline(P, baris({ hst: "−90", bahan_id: id.alfa, satuan_dosis: "kemasan", jenis_kerja_id: id.jk, kegiatan: "Pupuk" }));
    expect(h.peringatan.map((w) => w.kode).sort()).toEqual(["W-TL-DOSIS-KOSONG", "W-TL-ISI-KEMASAN", "W-TL-PATOKAN"]);
    expect(h.peringatan.find((w) => w.kode === "W-TL-DOSIS-KOSONG")!.pesan).toBe(PERINGATAN_DOSIS_KOSONG);
    id.rMin = h.id;
    id.rMaks = (await simpanBarisTimeline(P, baris({ hst: "3650", kegiatan: "Jauh" }))).id;
  });

  it("urutan = max + 1 tanpa penomoran ulang; ubah tidak bisa memindah musim; bahan nonaktif lama tetap boleh", async () => {
    const rows = await hidup(id.m1);
    expect(rows.map((r) => r.urutan).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    await expect(simpanBarisTimeline(P, baris({ id: id.r1, siklus_id: id.m2 }))).rejects.toThrow(PESAN_PINDAH_MUSIM);
    // Bahan yang lalu dinonaktifkan tetap boleh di baris lamanya.
    const r = await simpanBarisTimeline(P, baris({ hst: "5", bahan_id: id.beta, dosis_per_1000: "1", kegiatan: "Beta" }));
    await A.ubah(P, "atur_usaha", S.bahan, id.beta, { aktif: false });
    await simpanBarisTimeline(P, baris({ id: r.id, hst: "5", bahan_id: id.beta, dosis_per_1000: "2", kegiatan: "Beta" }));
    expect((await A.ambil(P, T.timeline, r.id))!.dosis_per_1000).toBe(2);
    await A.ubah(P, "atur_usaha", S.bahan, id.beta, { aktif: true });
    id.r5 = r.id;
    expect((await A.ambil(P, T.timeline, r.id))!.urutan).toBe(5);
  });

  it("kiriman ulang: satu baris", async () => {
    const k = kunci();
    const a = await simpanBarisTimeline(P, baris({ hst: "9", kegiatan: "Ulang" }), { kunci: k });
    const c = await simpanBarisTimeline(P, baris({ hst: "9", kegiatan: "Ulang" }), { kunci: k });
    expect(c).toMatchObject({ id: a.id, ulang: true });
    expect((await hidup(id.m1)).filter((r) => r.kegiatan === "Ulang")).toHaveLength(1);
    await hapusBarisTimeline(P, { id: a.id });
    await expect(simpanBarisTimeline(P, baris(), { kunci: k })).resolves.toMatchObject({ ulang: true });
    expect(JENIS_TIMELINE_BARIS).toBe("timeline_baris");
  });
});

describe("geserHst dan urutkanBarisTimeline", () => {
  it("geser: batas −90..3.650, baris tanpa HST dilewati, baris musim lain ditolak", async () => {
    await expect(geserHst(P, { siklus_id: id.m1, ids: [id.r1, id.rMaks], hari: "1" })).rejects.toThrow(/di luar batas/);
    await expect(geserHst(P, { siklus_id: id.m1, ids: [id.r1], hari: "0" })).rejects.toThrow(A.GalatData);
    await expect(geserHst(P, { siklus_id: id.m1, ids: [id.r1], hari: "121" })).rejects.toThrow(A.GalatData);
    await expect(geserHst(P, { siklus_id: id.m2, ids: [id.r1], hari: "1" })).rejects.toThrow(A.GalatData);
    const h = await geserHst(P, { siklus_id: id.m1, ids: [id.r1, id.rPanen], hari: "2" }, { kunci: kunci() });
    expect(h.peringatan.map((w) => w.kode)).toEqual(["W-TL-GESER-TANPA-HST"]);
    expect((await A.ambil(P, T.timeline, id.r1))!.hst).toBe(5);
    expect((await A.ambil(P, T.timeline, id.rPanen))!.hst).toBeNull();
  });

  it("naik/turun hanya di dalam kelompok HST yang sama; tepi ditolak; urutan sama dibalik tanpa penomoran ulang", async () => {
    // r1 (HST 5, urutan 1) dan r5 (HST 5, urutan 5) satu kelompok.
    const kelompok = async () => (await hidup(id.m1)).filter((r) => r.hst === 5).map((r) => r.id);
    expect(await kelompok()).toEqual([id.r1, id.r5]);
    await expect(urutkanBarisTimeline(P, { id: id.r1, arah: "naik" })).rejects.toThrow(pesanUrutTepiAtas(5));
    await expect(urutkanBarisTimeline(P, { id: id.r5, arah: "turun" })).rejects.toThrow(pesanUrutTepiBawah(5));
    await expect(urutkanBarisTimeline(P, { id: id.rPanen, arah: "naik" })).rejects.toThrow(pesanUrutTepiAtas(null));
    await urutkanBarisTimeline(P, { id: id.r5, arah: "naik" }, { kunci: kunci() });
    expect(await kelompok()).toEqual([id.r5, id.r1]);
    // Urutan sama: tetangga digeser satu.
    await A.ubah(P, "ubah_timeline", T.timeline, id.r1, { urutan: 7 });
    await A.ubah(P, "ubah_timeline", T.timeline, id.r5, { urutan: 7 });
    const [atas, bawah] = await kelompok();
    await urutkanBarisTimeline(P, { id: bawah, arah: "naik" });
    expect(await kelompok()).toEqual([bawah, atas]);
  });
});

describe("Pakai templat, Salin, Simpan sebagai templat", () => {
  it("simpan sebagai templat: musim tidak dikenal → TidakDitemukan, musim kosong → GalatData; membawa fase, parameter, sumber", async () => {
    await expect(simpanSebagaiTemplat(P, { siklus_id: "tidak-ada", nama: "Templat X" })).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(simpanSebagaiTemplat(P, { siklus_id: id.m3, nama: "Templat X" })).rejects.toThrow(PESAN_SUMBER_TEMPLAT_KOSONG);
    await expect(simpanSebagaiTemplat(G, { siklus_id: id.m1, nama: "Templat X" })).rejects.toBeInstanceOf(A.AksesDitolak);
    const h = await simpanSebagaiTemplat(P, { siklus_id: id.m1, nama: "Templat Satu", komoditas: "Uji" }, { kunci: kunci() });
    id.tpl = h.id;
    expect(await A.ambil(P, T.templat_timeline, h.id)).toMatchObject({ nama: "Templat Satu", umur_panen_awal_hst: 50, umur_panen_akhir_hst: 60, kode_asal: null });
    const fase = await A.daftar(P, T.templat_fase, { saring: eq(T.templat_fase.templat_id, h.id) });
    expect(fase.map((f) => [f.nama, f.tanda_panen]).sort()).toEqual([["Petik", true], ["Tunas", false]]);
    const rows = await A.daftar(P, T.templat_timeline_baris, { saring: eq(T.templat_timeline_baris.templat_id, h.id) });
    expect(rows).toHaveLength((await hidup(id.m1)).length);
    expect(rows.every((r) => r.sumber === "Musim Musim Satu")).toBe(true);
    expect(rows.find((r) => r.kegiatan === "Petik")).toMatchObject({ fase_nama: "Petik", hst: null });
  });

  it("Pakai templat oleh Pengelola (izin timeline): fase yang tidak ada → tanpa fase + peringatan, parameter tidak dibuat", async () => {
    const sidik = await sidikTimeline(P, id.m2);
    const h = await terapkanTemplat(GT, { siklus_id: id.m2, templat_id: id.tpl, cara: "ganti", sidik_lama: sidik }, { kunci: kunci() });
    expect(h.peringatan.map((w) => w.kode)).toContain("W-TL-FASE-TANPA-PADANAN");
    expect(h.peringatan.find((w) => w.kode === "W-TL-FASE-TANPA-PADANAN")!.pesan).toMatch(/Petik/);
    const rows = await hidup(id.m2);
    // Baris panen tanpa HST tidak ditulis tanpa fase panen (temuan tinjauan): dilewati + peringatan.
    expect(rows.find((r) => r.kegiatan === "Petik")).toBeUndefined();
    expect(h.peringatan.map((w) => w.kode)).toContain("W-TL-PANEN-TANPA-FASE");
    expect(h.ids.baris).toBe(String(rows.length));
    expect(rows.find((r) => r.kegiatan === "Siram pagi")!.fase_id).toBeNull();
    expect(await A.daftar(P, T.parameter_tanam, { saring: eq(T.parameter_tanam.siklus_id, id.m2) })).toEqual([]);
    expect((await A.daftar(P, T.fase_tanam, { saring: eq(T.fase_tanam.siklus_id, id.m2) })).map((f) => f.nama)).toEqual(["Tunas"]);
  });

  it("Ganti terikat sidik; Tambah melanjutkan urutan; Pemodal: fase dan parameter dibuat (D-8)", async () => {
    await expect(terapkanTemplat(P, { siklus_id: id.m2, templat_id: id.tpl, cara: "ganti", sidik_lama: "0".repeat(16) })).rejects.toThrow(PESAN_SIDIK_TIMELINE);
    const sebelum = await hidup(id.m2);
    const h = await terapkanTemplat(P, { siklus_id: id.m2, templat_id: id.tpl, cara: "tambah", sidik_lama: "0".repeat(16) });
    const sesudah = await hidup(id.m2);
    // Pemodal: fase panen templat dibuat bertanda panen, jadi semua baris templat (termasuk panen tanpa HST) ditulis.
    const barisTemplat = await A.daftar(P, T.templat_timeline_baris, { saring: eq(T.templat_timeline_baris.templat_id, id.tpl) });
    expect(sesudah).toHaveLength(sebelum.length + barisTemplat.length);
    expect(h.ids.baris).toBe(String(barisTemplat.length));
    expect(Math.min(...sesudah.filter((r) => !sebelum.some((x) => x.id === r.id)).map((r) => r.urutan))).toBe(Math.max(...sebelum.map((r) => r.urutan)) + 1);
    expect(h.peringatan.map((w) => w.kode)).toEqual(expect.arrayContaining(["W-TL-FASE-DITAMBAH", "W-TL-PARAMETER"]));
    const fase = await A.daftar(P, T.fase_tanam, { saring: eq(T.fase_tanam.siklus_id, id.m2) });
    expect(fase.map((f) => f.nama).sort()).toEqual(["Petik", "Tunas"]);
    expect(fase.find((f) => f.nama === "Petik")!.tanda_panen).toBe(true);
    expect((await A.daftar(P, T.parameter_tanam, { saring: eq(T.parameter_tanam.siklus_id, id.m2) }))[0]).toMatchObject({ umur_panen_awal_hst: 50 });
  });

  it("templat diarsipkan atau kosong ditolak; templat kebun lain tidak ditemukan", async () => {
    const kosong = await b(T.templat_timeline, { nama: "Kosong" });
    await expect(terapkanTemplat(P, { siklus_id: id.m3, templat_id: kosong, cara: "tambah", sidik_lama: "0".repeat(16) })).rejects.toThrow(PESAN_TEMPLAT_KOSONG);
    await A.ubah(P, "atur_usaha", T.templat_timeline, id.tpl, { diarsipkan: true });
    await expect(terapkanTemplat(P, { siklus_id: id.m3, templat_id: id.tpl, cara: "tambah", sidik_lama: "0".repeat(16) })).rejects.toThrow(PESAN_TEMPLAT_ARSIP);
    await A.ubah(P, "atur_usaha", T.templat_timeline, id.tpl, { diarsipkan: false });
    await expect(terapkanTemplat(B, { siklus_id: id.m3, templat_id: id.tpl, cara: "tambah", sidik_lama: "0".repeat(16) })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("salin: sumber sama/asing/kosong ditolak; dari musim ditutup boleh, ke musim ditutup ditolak; fase panen tanpa HST", async () => {
    const sidik = await sidikTimeline(P, id.m3);
    await expect(salinTimeline(P, { dari_siklus_id: id.m3, ke_siklus_id: id.m3, cara: "ganti", sidik_lama: sidik })).rejects.toThrow(PESAN_SUMBER_SAMA);
    await expect(salinTimeline(P, { dari_siklus_id: "asing", ke_siklus_id: id.m3, cara: "ganti", sidik_lama: sidik })).rejects.toThrow(PESAN_SUMBER_TIDAK_ADA);
    await expect(salinTimeline(P, { dari_siklus_id: id.persiapan, ke_siklus_id: id.m3, cara: "ganti", sidik_lama: sidik })).rejects.toThrow(PESAN_SUMBER_KOSONG);
    await expect(salinTimeline(P, { dari_siklus_id: id.m1, ke_siklus_id: id.mTb, cara: "tambah", sidik_lama: sidik })).rejects.toThrow(PESAN_TERKUNCI);
    // Musim ditutup sebagai sumber: barisnya dibuat lewat A.buat sebelum ditutup tidak bisa, jadi baris dibuat langsung.
    await u.db.insert(T.timeline).values({ usaha_id: P.usaha_id, siklus_id: id.mTb, urutan: 1, hst: 1, kegiatan: "Dari tutup" } as any);
    const h = await salinTimeline(P, { dari_siklus_id: id.mTb, ke_siklus_id: id.m3, cara: "ganti", sidik_lama: sidik }, { kunci: kunci() });
    expect(h.ids.baris).toBe("1");
    expect((await hidup(id.m3)).map((r) => r.kegiatan)).toEqual(["Dari tutup"]);
    // Salin m1 → m3 (ganti): fase Tunas dan Petik dibuat, baris panen tetap tanpa HST.
    const h2 = await salinTimeline(P, { dari_siklus_id: id.m1, ke_siklus_id: id.m3, cara: "ganti", sidik_lama: await sidikTimeline(P, id.m3) });
    expect(h2.ids.baris).toBe(String((await hidup(id.m1)).length));
    const rows = await hidup(id.m3);
    expect(rows.find((r) => r.kegiatan === "Petik")!.hst).toBeNull();
    expect(rows.some((r) => r.kegiatan === "Dari tutup")).toBe(false);
    const fase = await A.daftar(P, T.fase_tanam, { saring: eq(T.fase_tanam.siklus_id, id.m3) });
    expect(rows.find((r) => r.kegiatan === "Petik")!.fase_id).toBe(fase.find((f) => f.nama === "Petik")!.id);
  });

  it("salin ke musim yang sudah punya fase panen: tanda panen dilepas dengan peringatan; HST mulai bentrok dikosongkan", async () => {
    const m4 = await b(S.siklus, { nama: "Musim Empat", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 5 });
    await b(T.fase_tanam, { siklus_id: m4, nama: "Panen Lain", tanda_panen: true, urutan: 1 });
    await b(T.fase_tanam, { siklus_id: m4, nama: "Kuncup", hst_mulai: 0, urutan: 2 });
    const h = await salinTimeline(P, { dari_siklus_id: id.m1, ke_siklus_id: m4, cara: "tambah", sidik_lama: "0".repeat(16) });
    expect(h.peringatan.map((w) => w.kode)).toEqual(expect.arrayContaining(["W-TL-FASE-TANDA", "W-TL-FASE-HST"]));
    const fase = await A.daftar(P, T.fase_tanam, { saring: eq(T.fase_tanam.siklus_id, m4) });
    expect(fase.filter((f) => f.tanda_panen)).toHaveLength(1);
    expect(fase.find((f) => f.nama === "Tunas")!.hst_mulai).toBeNull();
  });

  it("bahan yang sudah dihapus dikosongkan dengan peringatan", async () => {
    const tpl = await b(T.templat_timeline, { nama: "Templat Bahan" });
    const hapusan = await b(S.bahan, { nama: "Delta", satuan_pakai_id: id.kg, urutan: 9 });
    await b(T.templat_timeline_baris, { templat_id: tpl, urutan: 1, hst: 2, kegiatan: "Pakai Delta", bahan_id: hapusan, dosis_per_1000: 3 });
    // A.hapus menolak bahan yang masih dirujuk baris templat; data lama (misalnya pulihan) bisa tetap begitu.
    await expect(A.hapus(P, "atur_usaha", S.bahan, hapusan)).rejects.toThrow();
    await u.db.update(S.bahan).set({ dihapus_pada: "2026-12-04T00:00:00.000Z" } as any).where(eq(S.bahan.id, hapusan));
    expect(await A.ambil(P, S.bahan, hapusan)).toBeNull();
    const m5 = await b(S.siklus, { nama: "Musim Lima", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 6 });
    const h = await terapkanTemplat(P, { siklus_id: m5, templat_id: tpl, cara: "tambah", sidik_lama: "0".repeat(16) });
    const [r] = await hidup(m5);
    expect(h.peringatan.map((w) => w.kode)).toContain("W-TL-BAHAN-HILANG");
    expect(r).toMatchObject({ bahan_id: null, dosis_per_1000: null, kegiatan: "Pakai Delta" });
  });
});

/**
 * Idempotensi §8.6 untuk setiap perintah tulis C2: kunci sama → `ulang:true` tanpa riwayat baru; kunci yang sama untuk
 * perintah lain (jenis lain) ditolak; galat yang terjadi DI DALAM transaksi tulis (bukan penolakan baris pertama) tidak
 * meninggalkan baris buku kiriman. Ditambah kasus rancangan: Pakai templat "Ganti" dikirim ulang sesudah suntingan
 * berikutnya → `ulang:true` dan suntingan itu tetap ada.
 */
describe("idempotensi §8.6 (semua perintah C2)", () => {
  const ix: Record<string, string> = {};
  const nol = "0".repeat(16);
  const banyakRiwayat = async () => (await u.db.select().from(S.riwayat).where(eq(S.riwayat.usaha_id, P.usaha_id))).length;

  beforeAll(async () => {
    ix.m = await b(S.siklus, { nama: "Musim Idem", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 20 });
    ix.mTuju = await b(S.siklus, { nama: "Musim Idem Tuju", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 21 });
    ix.mKosong = await b(S.siklus, { nama: "Musim Idem Kosong", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 22 });
    ix.rGeser = await b(T.timeline, { siklus_id: ix.m, urutan: 1, hst: 1, kegiatan: "Geser" }, "ubah_timeline");
    ix.rAtas = await b(T.timeline, { siklus_id: ix.m, urutan: 2, hst: 8, kegiatan: "Atas" }, "ubah_timeline");
    ix.rBawah = await b(T.timeline, { siklus_id: ix.m, urutan: 3, hst: 8, kegiatan: "Bawah" }, "ubah_timeline");
    ix.rHapus = await b(T.timeline, { siklus_id: ix.m, urutan: 4, hst: 9, kegiatan: "Hapus" }, "ubah_timeline");
    ix.tpl = await b(T.templat_timeline, { nama: "Templat Idem" });
    ix.tfDipakai = await b(T.templat_fase, { templat_id: ix.tpl, nama: "Dipakai", hst_mulai: 0, urutan: 1 });
    ix.tfHapus = await b(T.templat_fase, { templat_id: ix.tpl, nama: "Buang", hst_mulai: 30, urutan: 2 });
    await b(T.templat_timeline_baris, { templat_id: ix.tpl, urutan: 1, hst: 2, fase_nama: "Dipakai", kegiatan: "Baris templat" });
    ix.tbHapus = await b(T.templat_timeline_baris, { templat_id: ix.tpl, urutan: 2, hst: 3, kegiatan: "Baris buang" });
    ix.tplArsip = await b(T.templat_timeline, { nama: "Templat Arsip Idem" });
    ix.tplHapus = await b(T.templat_timeline, { nama: "Templat Hapus Idem" });
    ix.kat = await b(S.kategori, { nama: "Kategori Idem", peran: null });
    ix.sub = await b(S.sub_kategori, { nama: "Sub Idem", kategori_id: ix.kat, jenis: "biaya_usahatani" });
    ix.posSusun = await b(S.anggaran_pos, { uraian: "Pos susun idem", cara_kuantitas: "lumpsum", jumlah: 1, sub_kategori_id: ix.sub, siklus_id: ix.m, asal: "susun", bahan_id: id.alfa });
    ix.posIsian = await b(S.anggaran_pos, { uraian: "Pos isian idem", cara_kuantitas: "lumpsum", jumlah: 1, sub_kategori_id: ix.sub, siklus_id: ix.m });
  });

  type Perintah = (kx: A.Konteks, isian: unknown, opsi: { kunci?: string }) => Promise<HasilCatat>;
  const kasus: { nama: string; f: Perintah; isian: () => Record<string, unknown>; galat: () => Record<string, unknown> }[] = [
    { nama: "simpanBarisTimeline", f: simpanBarisTimeline, isian: () => ({ siklus_id: ix.m, hst: "4", kegiatan: "Idem" }), galat: () => ({ siklus_id: ix.m, hst: "4", kegiatan: "X", fase_id: id.fLain }) },
    { nama: "hapusBarisTimeline", f: hapusBarisTimeline, isian: () => ({ id: ix.rHapus }), galat: () => ({ id: "tidak-ada" }) },
    { nama: "geserHst", f: geserHst, isian: () => ({ siklus_id: ix.m, ids: [ix.rGeser], hari: "1" }), galat: () => ({ siklus_id: ix.m, ids: ["asing"], hari: "1" }) },
    { nama: "urutkanBarisTimeline", f: urutkanBarisTimeline, isian: () => ({ id: ix.rBawah, arah: "naik" }), galat: () => ({ id: ix.rBawah, arah: "naik" }) },
    { nama: "terapkanTemplat", f: terapkanTemplat, isian: () => ({ siklus_id: ix.m, templat_id: ix.tpl, cara: "tambah", sidik_lama: nol }), galat: () => ({ siklus_id: ix.m, templat_id: ix.tpl, cara: "ganti", sidik_lama: nol }) },
    { nama: "salinTimeline", f: salinTimeline, isian: () => ({ dari_siklus_id: ix.m, ke_siklus_id: ix.mTuju, cara: "tambah", sidik_lama: nol }), galat: () => ({ dari_siklus_id: ix.mKosong, ke_siklus_id: ix.mTuju, cara: "tambah", sidik_lama: nol }) },
    { nama: "simpanSebagaiTemplat", f: simpanSebagaiTemplat, isian: () => ({ siklus_id: ix.m, nama: "Simpanan Idem" }), galat: () => ({ siklus_id: ix.mKosong, nama: "Simpanan Gagal" }) },
    { nama: "simpanTemplat", f: simpanTemplat, isian: () => ({ nama: "Templat Baru Idem", umur_panen_awal_hst: "50" }), galat: () => ({ nama: "templat idem" }) },
    { nama: "arsipkanTemplat", f: arsipkanTemplat, isian: () => ({ id: ix.tplArsip, diarsipkan: "ya" }), galat: () => ({ id: "tidak-ada", diarsipkan: "ya" }) },
    { nama: "gandakanTemplat", f: gandakanTemplat, isian: () => ({ id: ix.tpl, nama: "Gandaan Idem" }), galat: () => ({ id: ix.tpl, nama: "Templat Idem" }) },
    { nama: "simpanBarisTemplat", f: simpanBarisTemplat, isian: () => ({ templat_id: ix.tpl, hst: "5", kegiatan: "Baris idem" }), galat: () => ({ templat_id: ix.tpl, kegiatan: "Tanpa HST" }) },
    { nama: "hapusBarisTemplat", f: hapusBarisTemplat, isian: () => ({ id: ix.tbHapus }), galat: () => ({ id: "tidak-ada" }) },
    { nama: "simpanFaseTemplat", f: simpanFaseTemplat, isian: () => ({ templat_id: ix.tpl, nama: "Fase Idem", hst_mulai: "40" }), galat: () => ({ templat_id: ix.tpl, nama: "dipakai" }) },
    { nama: "hapusFaseTemplat", f: hapusFaseTemplat, isian: () => ({ id: ix.tfHapus }), galat: () => ({ id: ix.tfDipakai }) },
    { nama: "hapusTemplat", f: hapusTemplat, isian: () => ({ id: ix.tplHapus }), galat: () => ({ id: "tidak-ada" }) },
    { nama: "lepasDariTimeline", f: lepasDariTimeline, isian: () => ({ id: ix.posSusun }), galat: () => ({ id: ix.posIsian }) },
  ];

  it.each(kasus.map((x) => [x.nama, x] as const))("%s: kunci sama = ulang tanpa riwayat; kunci jenis lain ditolak; galat di dalam transaksi tanpa buku kiriman", async (_n, x) => {
    const k = kunci();
    const pertama = await x.f(P, x.isian(), { kunci: k });
    expect(pertama.ulang).toBe(false);
    const riwayat = await banyakRiwayat();
    const kiriman = await banyakKiriman(P);
    const kedua = await x.f(P, x.isian(), { kunci: k });
    expect(kedua).toMatchObject({ ulang: true, id: pertama.id });
    expect(await banyakRiwayat()).toBe(riwayat);
    expect(await banyakKiriman(P)).toBe(kiriman);
    // Kunci yang sama untuk perintah lain.
    const lain: Perintah = x.f === simpanBarisTimeline ? geserHst : simpanBarisTimeline;
    const isianLain = x.f === simpanBarisTimeline ? { siklus_id: ix.m, ids: [ix.rGeser], hari: "1" } : { siklus_id: ix.m, hst: "6", kegiatan: "Lain" };
    await expect(lain(P, isianLain, { kunci: k })).rejects.toThrow(/sudah dipakai untuk catatan lain/);
    expect(await banyakRiwayat()).toBe(riwayat);
    // Galat di dalam transaksi tulis: tanpa baris kiriman, tanpa riwayat.
    await expect(x.f(P, x.galat(), { kunci: kunci() })).rejects.toThrow();
    expect(await banyakKiriman(P)).toBe(kiriman);
    expect(await banyakRiwayat()).toBe(riwayat);
  });

  it("susun dengan sidik basi: galat di dalam transaksi tanpa buku kiriman", async () => {
    const kiriman = await banyakKiriman(P);
    await expect(susunAnggaranDariTimeline(P, { siklus_id: ix.m, sidik: nol, pilihan: [] }, { kunci: kunci() })).rejects.toThrow(A.GalatData);
    expect(await banyakKiriman(P)).toBe(kiriman);
  });

  it("Pakai templat Ganti dikirim ulang sesudah suntingan berikutnya: ulang, suntingan tetap ada", async () => {
    const k = kunci();
    const h = await terapkanTemplat(P, { siklus_id: ix.mTuju, templat_id: ix.tpl, cara: "ganti", sidik_lama: await sidikTimeline(P, ix.mTuju) }, { kunci: k });
    const sunting = await simpanBarisTimeline(P, { siklus_id: ix.mTuju, hst: "7", kegiatan: "Suntingan sesudah" }, { kunci: kunci() });
    const sebelum = (await hidup(ix.mTuju)).map((r) => r.id).sort();
    const ulang = await terapkanTemplat(P, { siklus_id: ix.mTuju, templat_id: ix.tpl, cara: "ganti", sidik_lama: nol }, { kunci: k });
    expect(ulang).toMatchObject({ ulang: true, id: h.id });
    expect((await hidup(ix.mTuju)).map((r) => r.id).sort()).toEqual(sebelum);
    expect(sebelum).toContain(sunting.id);
  });
});
