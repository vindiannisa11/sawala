/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Pengaturan › Anggaran (rancangan Tahap 4 §4.4, §8.3 baris A, D-18, D-19; kritik bocor W-1, W-2, W-3, S-7; ux S-8,
 * S-9): perintah `simpanPosAnggaran`/`hapusPosAnggaran` dan proyektor `potongPosAnggaran`.
 *
 * - Tiap cara menghasilkan AG-1..AG-3 mesin yang diharapkan; kolom yang diabaikan mesin dikosongkan di baris tersimpan.
 * - Per lahan: tanpa lahan ditolak; lahan dilepas lalu dipasang lagi (indeks parsial 0003); lahan baru nonaktif ditolak.
 * - Sub kategori wajib (KD-10), kunci musim (nilai lama dan baru, A4), hapus beruntun + riwayat, kiriman ulang.
 * - Pengelola: AksesDitolak sebelum pemeriksaan apa pun (pesan tanpa angka) dan tanpa baris kiriman.
 * - Proyektor: hanya Pemodal; jangkar `pos-{id}` tampil pada halaman yang dipilih `hrefAnggaran`; acuan 18.7.
 *
 * Angka kebun hanya yang sudah terbit di ATURAN 18.7 (54.746.500, 1 pos belum diketahui); workbook dibaca saat uji.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { kiriman_klien } from "@/inti/skema/kiriman";
import { hitungInti, tulisAngkaTutupBuku } from "@/inti/hitung";
import {
  hapusPosAnggaran,
  lepasDariTimeline,
  muatAsalPos,
  simpanPosAnggaran,
  JENIS_KIRIM_POS_ANGGARAN,
  PESAN_BUKAN_POS_SUSUN,
  PESAN_PER_LAHAN_KOSONG,
  PESAN_POS_SUSUN,
} from "@/inti/catat/anggaran/anggaran";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { penontonDari, type Penonton } from "@/inti/tampil/dashboard/jenis";
import { potongPosAnggaran, PESAN_POS_TERKUNCI } from "@/inti/tampil/laporan/anggaran-pos";
import {
  KUNCI_DTO_POS_ANGGARAN,
  TEKS_BAGI_LAHAN,
  TEKS_BAGI_LAHAN_IKUT,
  TEKS_POS_SUSUN,
  type DtoPosAnggaran,
} from "@/inti/tampil/laporan/anggaran-pos-jenis";
import * as T from "@/modul/tanaman/skema";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BagianSusun } from "@/app/k/[usahaId]/pengaturan/anggaran/form-pos";
import { hrefAnggaran } from "@/inti/tampil/laporan/tujuan";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook } from "../excel/baca";

const HARI = "2026-12-04";
let urut = 0;
const kunci = () => (++urut).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katOps = await b(S.kategori, { nama: "Operasional", peran: null });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subBibit = await b(S.sub_kategori, { nama: "Bibit", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subLama = await b(S.sub_kategori, { nama: "Pupuk Lama", kategori_id: id.katSaprodi, jenis: "biaya_usahatani", aktif: false });
  id.subUmum = await b(S.sub_kategori, { nama: "Listrik", kategori_id: id.katOps, jenis: "biaya_umum" });
  id.kg = await b(S.satuan, { nama: "kg" });
  id.L1 = await b(S.unit, { kode: "L1", ukuran: 1000, urutan: 1 });
  id.L2 = await b(S.unit, { kode: "L2", ukuran: 420, urutan: 2 });
  id.L9 = await b(S.unit, { kode: "L9", ukuran: 300, aktif: false, urutan: 9 });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" });
  id.th2 = await b(S.tahun_usaha, { nama: "2027/28", mulai: "2027-09-01", akhir: "2028-08-31" });
  id.persiapan = await b(S.siklus, { nama: "Persiapan 2026", tahun_usaha_id: id.th, jenis: "persiapan", status: "terbuka", tanggal_buka: "2026-09-01", urutan: 0 });
  id.musim = await b(S.siklus, { nama: "Musim Hujan", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-11-01", urutan: 1 });
  id.musimTutup = await b(S.siklus, {
    nama: "Musim Lalu", tahun_usaha_id: id.th, jenis: "produksi", status: "ditutup", tanggal_buka: "2026-09-01", tanggal_tutup: "2026-10-31", urutan: 2,
  });
  id.musimTb = await b(S.siklus, { nama: "Musim Tb", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-09-15", urutan: 3 });
  id.musimDepan = await b(S.siklus, { nama: "Musim Depan", tahun_usaha_id: id.th2, jenis: "produksi", status: "rencana", urutan: 4 });
  await A.buat(P, "atur_usaha", S.tutup_buku, {
    siklus_id: id.musimTb, tanggal_tutup: "2026-10-15", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
  });
  // Pos lama yang sudah ada di musim ditutup (data sebelum kunci, mis. workbook): hanya bisa dilihat.
  id.posTutup = await b(S.anggaran_pos, { uraian: "Pos musim lalu", cara_kuantitas: "lumpsum", jumlah: 100_000, sub_kategori_id: id.subPupuk, siklus_id: id.musimTutup });
});
afterAll(() => u?.tutup());

const dasar = (o: Record<string, unknown> = {}) => ({
  uraian: "Pupuk dasar",
  sub_kategori_id: id.subPupuk,
  siklus_id: id.musim,
  cara_kuantitas: "per_ukuran",
  satuan_id: id.kg,
  harga_satuan: "10.000",
  kebutuhan_per_1000: "10",
  ...o,
});

const hitung = async () => (await A.hitungUsaha(P, { hariIni: HARI })).inti.anggaran;
const posMesin = async (pid: string) => (await hitung()).pos.find((p) => p.pos_id === pid)!;
const pos = async (pid: string) => (await A.ambil(P, S.anggaran_pos, pid, { termasukTerhapus: true }))!;
const barisLahan = async (pid: string, termasukTerhapus = false) =>
  A.daftar(P, S.anggaran_pos_unit, { saring: eq(S.anggaran_pos_unit.pos_id, pid), termasukTerhapus });
const banyakKiriman = async (kx: A.Konteks) =>
  (await u.db.select().from(kiriman_klien).where(and(eq(kiriman_klien.usaha_id, kx.usaha_id), eq(kiriman_klien.pengguna_id, kx.pengguna.id)))).length;
const lahan = (unit_id: string, kuantitas: unknown) => ({ unit_id, berlaku: true, kuantitas });

describe("simpanPosAnggaran: tiap cara = AG-1..AG-3 mesin", () => {
  it("per ukuran, bulat ke atas per lahan: L1 10, L2 4,2 → 5; total 15 × 10.000; lahan nonaktif tidak ikut", async () => {
    const h = await simpanPosAnggaran(P, dasar({ kuantitas_total: "99", jumlah: "1" }), { hariIni: HARI, kunci: kunci() });
    expect(h.ulang).toBe(false);
    expect(h.peringatan).toEqual([]);
    const m = await posMesin(h.id);
    expect(m.kuantitas_per_unit).toEqual({ [id.L1]: 10, [id.L2]: 5 });
    expect(m.kuantitas_total).toBe(15);
    expect(m.jumlah).toBe(150_000);
    // Kolom yang diabaikan mesin dikosongkan.
    expect(await pos(h.id)).toMatchObject({ kuantitas_total: null, jumlah: null, cara_pembulatan: "atas_per_unit", harga_satuan: 10_000, kebutuhan_per_1000: 10 });
    id.posUkuran = h.id;
  });

  it("per ukuran, bulat total: 14,2 → 14", async () => {
    const h = await simpanPosAnggaran(P, dasar({ id: id.posUkuran, cara_pembulatan: "bulat_total" }), { hariIni: HARI, kunci: kunci() });
    expect(h.id).toBe(id.posUkuran);
    const m = await posMesin(h.id);
    expect(m.kuantitas_total).toBe(14);
    expect(m.jumlah).toBe(140_000);
  });

  it("total: kuantitas pecahan dengan koma desimal; lumpsum: jumlah langsung, satuan dan harga dikosongkan", async () => {
    const t = await simpanPosAnggaran(P, dasar({ cara_kuantitas: "total", kuantitas_total: "2,5", harga_satuan: "1.000", kebutuhan_per_1000: "7" }), { hariIni: HARI, kunci: kunci() });
    expect((await posMesin(t.id)).jumlah).toBe(2_500);
    expect(await pos(t.id)).toMatchObject({ kuantitas_total: 2.5, kebutuhan_per_1000: null, jumlah: null });
    // Total → lumpsum: kuantitas_total lama tidak tertinggal.
    await simpanPosAnggaran(P, dasar({ id: t.id, cara_kuantitas: "lumpsum", jumlah: "750.000", harga_satuan: "1.000" }), { hariIni: HARI, kunci: kunci() });
    expect((await posMesin(t.id)).jumlah).toBe(750_000);
    expect(await pos(t.id)).toMatchObject({ cara_kuantitas: "lumpsum", jumlah: 750_000, kuantitas_total: null, harga_satuan: null, satuan_id: null });
  });

  it("per lahan: baris kosong = belum diketahui (peringatan), lalu diisi; lahan dilepas lalu dipasang lagi (0003)", async () => {
    const h = await simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", harga_satuan: "1.000", lahan: [lahan(id.L1, "3"), lahan(id.L2, "")] }), {
      hariIni: HARI,
      kunci: kunci(),
    });
    expect(h.peringatan.map((p) => p.kode)).toEqual(["W-AG-BELUM"]);
    let m = await posMesin(h.id);
    expect(m.kuantitas_per_unit).toEqual({ [id.L1]: 3, [id.L2]: null });
    expect(m.jumlah).toBeNull();
    expect(await pos(h.id)).toMatchObject({ kebutuhan_per_1000: null, kuantitas_total: null });

    await simpanPosAnggaran(P, dasar({ id: h.id, cara_kuantitas: "per_unit", harga_satuan: "1.000", lahan: [lahan(id.L1, "3"), lahan(id.L2, "2")] }), { hariIni: HARI, kunci: kunci() });
    expect((await posMesin(h.id)).jumlah).toBe(5_000);

    // Lepas L2.
    await simpanPosAnggaran(P, dasar({ id: h.id, cara_kuantitas: "per_unit", harga_satuan: "1.000", lahan: [lahan(id.L1, "3")] }), { hariIni: HARI, kunci: kunci() });
    m = await posMesin(h.id);
    expect(m.kuantitas_per_unit).toEqual({ [id.L1]: 3 });
    // Pasang lagi L2: baris baru (yang lama tetap terhapus lunak).
    await simpanPosAnggaran(P, dasar({ id: h.id, cara_kuantitas: "per_unit", harga_satuan: "1.000", lahan: [lahan(id.L1, "3"), lahan(id.L2, "4")] }), { hariIni: HARI, kunci: kunci() });
    m = await posMesin(h.id);
    expect(m.kuantitas_per_unit).toEqual({ [id.L1]: 3, [id.L2]: 4 });
    expect(m.jumlah).toBe(7_000);
    expect((await barisLahan(h.id)).length).toBe(2);
    expect((await barisLahan(h.id, true)).length).toBe(3);
    id.posLahan = h.id;
  });

  it("per lahan: tanpa lahan ditolak; lahan ganda ditolak; lahan baru nonaktif ditolak; baris lama lahan nonaktif tetap boleh", async () => {
    await expect(simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", lahan: [] }), { hariIni: HARI })).rejects.toThrow(PESAN_PER_LAHAN_KOSONG);
    await expect(simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", lahan: [lahan(id.L1, "1"), lahan(id.L1, "2")] }), { hariIni: HARI })).rejects.toThrow(/dua kali/);
    await expect(simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", lahan: [lahan(id.L9, "1")] }), { hariIni: HARI })).rejects.toThrow(/nonaktif/);
    await expect(simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", lahan: [lahan(d.usahaB, "1")] }), { hariIni: HARI })).rejects.toThrow(/tidak ditemukan/);
    // Baris lama untuk lahan yang kemudian dinonaktifkan tetap boleh disimpan ulang.
    const h = await simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", lahan: [lahan(id.L2, "1")] }), { hariIni: HARI });
    const L = ((await A.buat(P, "atur_usaha", S.unit, { kode: "LX", ukuran: 10 })) as any).id as string;
    await simpanPosAnggaran(P, dasar({ id: h.id, cara_kuantitas: "per_unit", lahan: [lahan(id.L2, "1"), lahan(L, "1")] }), { hariIni: HARI });
    await A.ubah(P, "atur_usaha", S.unit, L, { aktif: false });
    await expect(simpanPosAnggaran(P, dasar({ id: h.id, cara_kuantitas: "per_unit", lahan: [lahan(id.L2, "2"), lahan(L, "1")] }), { hariIni: HARI })).resolves.toBeTruthy();
    // Berganti dari per lahan: semua baris per lahan terhapus lunak.
    await simpanPosAnggaran(P, dasar({ id: h.id, cara_kuantitas: "total", kuantitas_total: "1" }), { hariIni: HARI });
    expect(await barisLahan(h.id)).toEqual([]);
    await hapusPosAnggaran(P, { id: h.id });
  });

  it("sub kategori wajib (KD-10); sub nonaktif hanya bila sama dengan nilai lama", async () => {
    await expect(simpanPosAnggaran(P, dasar({ sub_kategori_id: "" }), { hariIni: HARI })).rejects.toThrow(/sub kategori/i);
    await expect(simpanPosAnggaran(P, dasar({ sub_kategori_id: id.subLama }), { hariIni: HARI })).rejects.toThrow(/nonaktif/);
    const h = await simpanPosAnggaran(P, dasar({ sub_kategori_id: id.subBibit }), { hariIni: HARI });
    await A.ubah(P, "atur_usaha", S.sub_kategori, id.subBibit, { aktif: false });
    await expect(simpanPosAnggaran(P, dasar({ id: h.id, sub_kategori_id: id.subBibit, uraian: "Bibit diubah" }), { hariIni: HARI })).resolves.toBeTruthy();
    await A.ubah(P, "atur_usaha", S.sub_kategori, id.subBibit, { aktif: true });
    await hapusPosAnggaran(P, { id: h.id });
    // AG-9 tetap 0: tidak ada pos tanpa sub kategori.
    expect((await hitung()).belum_diklasifikasi.rencana).toBe(0);
  });

  it("peringatan: pos Biaya Umum tanpa musim; lahan aktif tanpa luas pada per ukuran; tetap tersimpan", async () => {
    const h = await simpanPosAnggaran(P, dasar({ sub_kategori_id: id.subUmum, siklus_id: "", cara_kuantitas: "lumpsum", jumlah: "" }), { hariIni: HARI });
    expect(h.peringatan.map((p) => p.kode)).toEqual(["W-AG-BU", "W-AG-BELUM"]);
    expect((await pos(h.id)).siklus_id).toBeNull();
    const L = ((await A.buat(P, "atur_usaha", S.unit, { kode: "L0" })) as any).id as string;
    const h2 = await simpanPosAnggaran(P, dasar(), { hariIni: HARI });
    expect(h2.peringatan.map((p) => p.pesan)).toEqual(["Kuantitas lahan L0 belum diketahui sampai luasnya diisi.", expect.stringMatching(/belum diketahui/)]);
    await A.ubah(P, "atur_usaha", S.unit, L, { aktif: false });
    await hapusPosAnggaran(P, { id: h.id });
    await hapusPosAnggaran(P, { id: h2.id });
  });

  it("musim lain kebun atau tidak dikenal ditolak", async () => {
    const thB = ((await A.buat(d.kxB, "atur_usaha", S.tahun_usaha, { nama: "B", mulai: "2026-01-01", akhir: "2026-12-31" })) as any).id;
    const sB = ((await A.buat(d.kxB, "atur_usaha", S.siklus, { nama: "MB", tahun_usaha_id: thB, jenis: "produksi" })) as any).id;
    await expect(simpanPosAnggaran(P, dasar({ siklus_id: sB }), { hariIni: HARI })).rejects.toThrow("Musim tidak ditemukan di kebun ini.");
  });
});

describe("Ubah tanpa perubahan dan baris lahan tidak dicentang", () => {
  it("isian sama dengan baris tersimpan (pecahan, lewat teks gaya formulir) tidak menulis riwayat baru", async () => {
    const pecahan = 1000 / 3;
    const teks = (n: number) => String(n).replace(".", ",");
    const isian = (pid?: string) =>
      dasar({ id: pid, cara_kuantitas: "per_unit", harga_satuan: "1.000", lahan: [lahan(id.L1, teks(pecahan)), lahan(id.L2, "")] });
    const h = await simpanPosAnggaran(P, isian(), { hariIni: HARI, kunci: kunci() });
    const [b] = (await barisLahan(h.id)).filter((x) => x.unit_id === id.L1);
    expect(b.kuantitas).toBe(pecahan);
    const riwayat = async () => (await A.riwayatUsaha(P, { tabel: "anggaran_pos" })).length + (await A.riwayatUsaha(P, { tabel: "anggaran_pos_unit" })).length;
    const sebelum = await riwayat();
    const u2 = await simpanPosAnggaran(P, isian(h.id), { hariIni: HARI, kunci: kunci() });
    expect(u2.ulang).toBe(false);
    expect(await riwayat()).toBe(sebelum);
    // per ukuran dengan kebutuhan pecahan juga utuh.
    const g = await simpanPosAnggaran(P, dasar({ kebutuhan_per_1000: teks(pecahan) }), { hariIni: HARI, kunci: kunci() });
    expect((await pos(g.id)).kebutuhan_per_1000).toBe(pecahan);
    const sebelum2 = await riwayat();
    await simpanPosAnggaran(P, dasar({ id: g.id, kebutuhan_per_1000: teks(pecahan) }), { hariIni: HARI, kunci: kunci() });
    expect(await riwayat()).toBe(sebelum2);
    await hapusPosAnggaran(P, { id: h.id });
    await hapusPosAnggaran(P, { id: g.id });
  });

  it("isian kuantitas tidak sah pada lahan yang tidak dicentang tidak menggagalkan simpan", async () => {
    const h = await simpanPosAnggaran(
      P,
      dasar({ cara_kuantitas: "per_unit", lahan: [lahan(id.L1, "2"), { unit_id: id.L2, kuantitas: "abc" }, { unit_id: id.L9, berlaku: "", kuantitas: "x" }] }),
      { hariIni: HARI },
    );
    expect((await barisLahan(h.id)).map((b) => b.unit_id)).toEqual([id.L1]);
    await expect(simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", lahan: [lahan(id.L1, "abc")] }), { hariIni: HARI })).rejects.toThrow(/Kuantitas lahan/);
    await hapusPosAnggaran(P, { id: h.id });
  });
});

describe("kunci musim (A4): pos di musim ditutup", () => {
  it("musim ditutup atau bertutup buku tidak bisa dipilih untuk pos baru", async () => {
    await expect(simpanPosAnggaran(P, dasar({ siklus_id: id.musimTutup }), { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(simpanPosAnggaran(P, dasar({ siklus_id: id.musimTb }), { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
  });

  it("pos lama di musim ditutup: ubah (juga pindah ke musim terbuka) dan hapus ditolak; tidak ada yang tertulis", async () => {
    const sebelum = await pos(id.posTutup);
    await expect(simpanPosAnggaran(P, dasar({ id: id.posTutup, siklus_id: id.musim }), { hariIni: HARI, kunci: kunci() })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(hapusPosAnggaran(P, { id: id.posTutup }, { kunci: kunci() })).rejects.toThrow(PESAN_TERKUNCI);
    expect(await pos(id.posTutup)).toEqual(sebelum);
  });

  it("pos terbuka tidak bisa dipindah ke musim ditutup", async () => {
    await expect(simpanPosAnggaran(P, dasar({ id: id.posUkuran, siklus_id: id.musimTutup }), { hariIni: HARI })).rejects.toThrow(PESAN_TERKUNCI);
  });
});

describe("hapus, kiriman ulang, batas peran", () => {
  it("hapus: baris per lahan lebih dulu, lalu pos; riwayat tercatat; hapus lagi → TidakDitemukan", async () => {
    const h = await simpanPosAnggaran(P, dasar({ cara_kuantitas: "per_unit", lahan: [lahan(id.L1, "1"), lahan(id.L2, "2")] }), { hariIni: HARI });
    const kh = kunci();
    const r = await hapusPosAnggaran(P, { id: h.id }, { kunci: kh });
    expect(r).toEqual({ id: h.id, ulang: false });
    expect((await pos(h.id)).dihapus_pada).not.toBeNull();
    expect(await barisLahan(h.id)).toEqual([]);
    expect((await barisLahan(h.id, true)).every((b) => b.dihapus_pada != null)).toBe(true);
    const riwayat = await A.riwayatUsaha(P, { tabel: "anggaran_pos", baris_id: h.id });
    expect(riwayat.map((x: any) => x.aksi).sort()).toEqual(["buat", "hapus"]);
    expect((await A.riwayatUsaha(P, { tabel: "anggaran_pos_unit" })).filter((x: any) => x.aksi === "hapus").length).toBeGreaterThanOrEqual(2);
    // Kiriman ulang dengan kunci yang sama: tidak menulis lagi.
    expect(await hapusPosAnggaran(P, { id: h.id }, { kunci: kh })).toEqual({ id: h.id, ulang: true });
    await expect(hapusPosAnggaran(P, { id: h.id }, { kunci: kunci() })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("kunci yang sama dikirim dua kali hanya menulis sekali; kunci dipakai lintas jenis ditolak", async () => {
    const kk = kunci();
    const a = await simpanPosAnggaran(P, dasar({ uraian: "Sekali saja" }), { hariIni: HARI, kunci: kk });
    const b = await simpanPosAnggaran(P, dasar({ uraian: "Sekali saja" }), { hariIni: HARI, kunci: kk });
    expect(b).toEqual({ ...a, ulang: true, peringatan: [] });
    const semua = await A.daftar(P, S.anggaran_pos, { saring: eq(S.anggaran_pos.uraian, "Sekali saja") });
    expect(semua.length).toBe(1);
    expect((await A.riwayatUsaha(P, { tabel: "anggaran_pos", baris_id: a.id })).length).toBe(1);
    await expect(hapusPosAnggaran(P, { id: a.id }, { kunci: kk })).rejects.toThrow(/sudah dipakai untuk catatan lain/);
    expect(JENIS_KIRIM_POS_ANGGARAN).toBe("anggaran_pos");
    // Urutan Tambah berikutnya di musim yang sama.
    const c = await simpanPosAnggaran(P, dasar({ uraian: "Sesudahnya" }), { hariIni: HARI });
    expect((await pos(c.id)).urutan).toBeGreaterThan((await pos(a.id)).urutan);
  });

  it("Pengelola (semua sakelar dan izin menyala): AksesDitolak sebelum pemeriksaan data, tanpa angka, tanpa baris kiriman", async () => {
    const kxG: A.Konteks = {
      ...G,
      pengaturan: {
        ...G.pengaturan,
        lihat_semua_transaksi: true,
        lihat_laba_bagi_hasil: true,
        lihat_neraca_anggaran: true,
        izin_catat_kas_pemodal: true,
        izin_catat_penjualan: true,
        izin_ubah_timeline: true,
      },
    };
    const kirimanAwal = await banyakKiriman(kxG);
    const posAwal = (await A.daftar(P, S.anggaran_pos)).length;
    const gagal = [
      () => simpanPosAnggaran(kxG, dasar({ siklus_id: id.musimTutup }), { hariIni: HARI, kunci: kunci() }),
      () => simpanPosAnggaran(kxG, dasar({ id: id.posTutup }), { hariIni: HARI, kunci: kunci() }),
      () => simpanPosAnggaran(kxG, dasar({ sub_kategori_id: "" }), { hariIni: HARI, kunci: kunci() }),
      () => hapusPosAnggaran(kxG, { id: id.posTutup }, { kunci: kunci() }),
      () => hapusPosAnggaran(kxG, { id: id.posUkuran }, { kunci: kunci() }),
    ];
    for (const f of gagal) {
      const e = await f().catch((x) => x);
      expect(e).toBeInstanceOf(A.AksesDitolak);
      expect(String(e.message)).not.toMatch(/\d/);
    }
    expect(await banyakKiriman(kxG)).toBe(kirimanAwal);
    expect((await A.daftar(P, S.anggaran_pos)).length).toBe(posAwal);
  });

  it("jalur aksi (bocor W-2): FormData tanpa kunci_kirim atau dengan kebun lain ditolak; FormData lembar terurai benar", async () => {
    const fd = new FormData();
    for (const [kk, v] of Object.entries(dasar({ cara_kuantitas: "per_unit" }))) fd.set(kk, String(v));
    fd.set("lahan.0.unit_id", id.L1);
    fd.set("lahan.0.berlaku", "ya");
    fd.set("lahan.0.kuantitas", "1,5");
    fd.set("lahan.1.unit_id", id.L2);
    fd.set("lahan.1.kuantitas", "9"); // tidak dicentang: tidak berlaku
    fd.set("pengguna_draf", P.pengguna.id);
    fd.set("usaha_draf", P.usaha_id);
    expect(() => periksaKiriman(P, P.usaha_id, fd)).toThrow(A.GalatData);
    fd.set("kunci_kirim", kunci());
    expect(() => periksaKiriman(P, d.usahaB, fd)).toThrow(A.AksesDitolak);
    fd.set("usaha_draf", d.usahaB);
    expect(() => periksaKiriman(P, P.usaha_id, fd)).toThrow(A.AksesDitolak);
    fd.set("usaha_draf", P.usaha_id);
    const kr = periksaKiriman(P, P.usaha_id, fd);
    const h = await simpanPosAnggaran(P, uraiFormData(fd), { hariIni: HARI, kunci: kr.kunci });
    expect((await posMesin(h.id)).kuantitas_per_unit).toEqual({ [id.L1]: 1.5 });
    await hapusPosAnggaran(P, { id: h.id });
  });
});

describe("potongPosAnggaran (proyektor Pengaturan › Anggaran)", () => {
  let hasil: A.HasilHitungUsaha;
  let dto: DtoPosAnggaran;
  const semuaTerbuka = (): Penonton => ({
    peran: "pengelola",
    sakelar: { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true },
    usaha_id: P.usaha_id,
  });

  beforeAll(async () => {
    // Pos Umum dan pos Persiapan agar setiap kelompok terwakili.
    id.posUmum = (await simpanPosAnggaran(P, dasar({ uraian: "Listrik", sub_kategori_id: id.subUmum, siklus_id: "", cara_kuantitas: "lumpsum", jumlah: "50.000" }), { hariIni: HARI })).id;
    id.posPersiapan = (await simpanPosAnggaran(P, dasar({ uraian: "Kapur", siklus_id: id.persiapan, cara_kuantitas: "total", kuantitas_total: "", harga_satuan: "" }), { hariIni: HARI })).id;
    hasil = await A.hitungUsaha(P, { hariIni: HARI });
    dto = potongPosAnggaran(penontonDari(P), hasil)!;
  });

  it("hanya Pemodal: Pengelola tanpa sakelar, N saja, dan Semua terbuka menerima null (bocor W-3, W-4)", () => {
    expect(Object.keys(dto)).toEqual([...KUNCI_DTO_POS_ANGGARAN]);
    expect(potongPosAnggaran(penontonDari(G), hasil)).toBeNull();
    expect(potongPosAnggaran({ ...semuaTerbuka(), sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: true } }, hasil)).toBeNull();
    expect(potongPosAnggaran(semuaTerbuka(), hasil)).toBeNull();
  });

  it("DTO tanpa subpohon hasil mesin", () => {
    const teks = JSON.stringify(dto);
    for (const kunciTerlarang of ['"data"', '"inti"', '"modul"', '"angka"', '"transaksi_dicakup"', '"kuantitas_per_unit"']) expect(teks).not.toContain(kunciTerlarang);
  });

  it("kaki halaman = AG-4 dan pos belum diketahui seluruh kebun; kelompok menurut AG-5 dengan Umum terakhir", () => {
    const ag = hasil.inti.anggaran;
    expect(dto.total_rencana).toBe(ag.total_rencana);
    expect(dto.pos_belum_diketahui).toBe(ag.pos_belum_diketahui);
    expect(dto.banyak_pos).toBe(ag.pos.length);
    const urutAg5 = ag.per_musim.filter((m) => m.banyak_pos > 0).map((m) => m.siklus_id);
    expect(dto.kelompok.map((x) => x.siklus_id)).toEqual(urutAg5);
    expect(dto.kelompok.at(-1)!.siklus_id).toBeNull();
    expect(dto.kelompok.at(-1)!.nama).toBe("Umum (semua tahun)");
    for (const x of dto.kelompok) {
      const m = ag.per_musim.find((y) => y.siklus_id === x.siklus_id)!;
      expect(x).toMatchObject({ rencana: m.rencana, banyak_pos: m.banyak_pos, belum_diketahui: m.pos_belum_diketahui });
      expect(x.status.kode).toBe(m.status);
    }
  });

  it("baris pos: isian mentah + angka mesin; pos musim ditutup terkunci dengan PESAN_TERKUNCI", () => {
    expect(PESAN_POS_TERKUNCI).toBe(PESAN_TERKUNCI);
    const semua = dto.kelompok.flatMap((x) => x.baris);
    const tutup = semua.find((b) => b.id === id.posTutup)!;
    expect(tutup.terkunci).toBe(PESAN_TERKUNCI);
    expect(dto.kelompok.find((x) => x.siklus_id === id.musimTutup)!.terkunci).toBe(true);
    const lahanPos = semua.find((b) => b.id === id.posLahan)!;
    expect(lahanPos).toMatchObject({ cara: "per_unit", cara_label: "Per lahan", kuantitas_total: 7, jumlah: 7_000, terkunci: null, anchor: `pos-${id.posLahan}` });
    expect(lahanPos.per_lahan.map((x) => [x.kode, x.berlaku, x.kuantitas])).toEqual([
      ["L1", true, 3],
      ["L2", true, 4],
    ]);
    const persiapan = semua.find((b) => b.id === id.posPersiapan)!;
    expect(persiapan).toMatchObject({ jumlah: null, belum_diketahui: "kuantitas_kosong", kategori: "Saprodi", sub_kategori: "Pupuk" });
    expect(semua.find((b) => b.id === id.posUmum)).toMatchObject({ siklus_id: null, jumlah_isian: 50_000, jumlah: 50_000, belum_diketahui: null });
  });

  it("pilihan formulir dari data kebun: musim ditutup terkunci, sub nonaktif hanya bila dipakai, lahan aktif saja", () => {
    const f = dto.pilihan_form;
    expect(f.musim[0]).toEqual({ id: null, nama: "Umum (semua tahun)", terkunci: false, bagi_lahan: TEKS_BAGI_LAHAN });
    expect(f.musim.find((m) => m.id === id.musimTutup)?.terkunci).toBe(true);
    expect(f.musim.find((m) => m.id === id.musimTb)?.terkunci).toBe(true);
    expect(f.musim.find((m) => m.id === id.musim)?.terkunci).toBe(false);
    expect(f.sub_kategori.map((s) => s.label)).toContain("Saprodi › Pupuk");
    expect(f.sub_kategori.some((s) => s.id === id.subLama)).toBe(false);
    expect(f.lahan_aktif.map((x) => x.kode)).toEqual(["L1", "L2"]);
  });

  it("jangkar (ux S-8): setiap baris tampil pada halaman yang dipilih hrefAnggaran(…, { musim: siklus_id ?? 'umum', pos })", () => {
    const pemodal = penontonDari(P);
    for (const b of dto.kelompok.flatMap((x) => x.baris)) {
      const href = hrefAnggaran(`/k/${P.usaha_id}`, { musim: b.siklus_id ?? "umum", pos: b.id });
      const url = new URL(href, "http://contoh.test");
      expect(url.hash).toBe(`#${b.anchor}`);
      const t = potongPosAnggaran(pemodal, hasil, { musim: url.searchParams.get("musim"), tahun: url.searchParams.get("tahun") })!;
      expect(t.saring.musim).toBe(url.searchParams.get("musim"));
      expect(t.kelompok.flatMap((x) => x.baris).some((x) => x.anchor === b.anchor)).toBe(true);
    }
  });

  it("saringan: persiapan, umum, tahun (Umum selalu ikut), tahun diabaikan bila musim diberikan, nilai tak dikenal → null", () => {
    const p = penontonDari(P);
    expect(potongPosAnggaran(p, hasil, { musim: "persiapan" })!.kelompok.map((x) => x.siklus_id)).toEqual([id.persiapan]);
    expect(potongPosAnggaran(p, hasil, { musim: "umum" })!.kelompok.map((x) => x.siklus_id)).toEqual([null]);
    const th2 = potongPosAnggaran(p, hasil, { tahun: id.th2 })!;
    expect(th2.kelompok.map((x) => x.siklus_id)).toEqual([id.musimDepan, null]);
    expect(th2.kelompok[0].baris).toEqual([]);
    expect(th2.saring.pilihan_tahun.find((x) => x.nilai === id.th2)?.terpilih).toBe(true);
    const keduanya = potongPosAnggaran(p, hasil, { musim: id.musim, tahun: id.th2 })!;
    expect(keduanya.saring).toMatchObject({ musim: id.musim, tahun: null });
    expect(keduanya.kelompok.map((x) => x.siklus_id)).toEqual([id.musim]);
    expect(potongPosAnggaran(p, hasil, { musim: "tidak-ada" })!.saring.musim).toBeNull();
    expect(potongPosAnggaran(p, hasil, { tahun: "tidak-ada" })!.saring.tahun).toBeNull();
    expect(dto.saring.pilihan_musim.map((x) => x.label)).toEqual(["Semua", "Persiapan", "Musim Hujan", "Musim Lalu", "Musim Tb", "Musim Depan", "Umum"]);
  });

  it("kebun tanpa pos: daftar kosong, AG-4 0", async () => {
    const h = await A.hitungUsaha(d.kxB, { hariIni: HARI });
    const t = potongPosAnggaran(penontonDari(d.kxB), h)!;
    expect(t).toMatchObject({ kelompok: [], total_rencana: 0, pos_belum_diketahui: 0, banyak_pos: 0 });
  });
});

describe("Tahap 5: asal pos (keputusan kritik bocor S-9)", () => {
  it("isian formulir tidak bisa menulis asal atau bahan_id; Lepas dari timeline hanya untuk pos susun", async () => {
    const bhn = ((await A.buat(P, "atur_usaha", S.bahan, { nama: "Bahan S9", satuan_pakai_id: id.kg })) as any).id as string;
    const h = await simpanPosAnggaran(P, dasar({ uraian: "Pos S9", asal: "susun", bahan_id: bhn }), { hariIni: HARI, kunci: kunci() });
    expect(await pos(h.id)).toMatchObject({ asal: "isian", bahan_id: null });
    await simpanPosAnggaran(P, dasar({ id: h.id, uraian: "Pos S9", asal: "susun", bahan_id: bhn }), { hariIni: HARI });
    expect(await pos(h.id)).toMatchObject({ asal: "isian", bahan_id: null });
    await expect(lepasDariTimeline(P, { id: h.id })).rejects.toThrow(PESAN_BUKAN_POS_SUSUN);
    await expect(lepasDariTimeline(G, { id: h.id })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(lepasDariTimeline(P, { id: h.id, kunci_kirim: "x" })).rejects.toThrow(A.GalatData);
  });

  it("pos susun: cara, satuan, musim, dan baris per lahan dijaga; uraian dan harga boleh; Lepas lalu bebas diubah; musim ditutup terkunci", async () => {
    const bhn = ((await A.buat(P, "atur_usaha", S.bahan, { nama: "Bahan Susun", satuan_pakai_id: id.kg })) as any).id as string;
    const susun = ((await A.buat(P, "atur_usaha", S.anggaran_pos, {
      uraian: "Pos susun", cara_kuantitas: "per_unit", satuan_id: id.kg, harga_satuan: 1000, sub_kategori_id: id.subPupuk, siklus_id: id.musim, asal: "susun", bahan_id: bhn,
    })) as any).id as string;
    await A.buat(P, "atur_usaha", S.anggaran_pos_unit, { pos_id: susun, unit_id: id.L1, kuantitas: 4 });
    const isian = dasar({ id: susun, uraian: "Pos susun", cara_kuantitas: "per_unit", harga_satuan: "1.000", lahan: [lahan(id.L1, "4")] });
    await expect(simpanPosAnggaran(P, { ...isian, lahan: [lahan(id.L1, "5")] }, { hariIni: HARI })).rejects.toThrow(PESAN_POS_SUSUN);
    await expect(simpanPosAnggaran(P, { ...isian, lahan: [lahan(id.L1, "4"), lahan(id.L2, "1")] }, { hariIni: HARI })).rejects.toThrow(PESAN_POS_SUSUN);
    await expect(simpanPosAnggaran(P, { ...isian, satuan_id: "" }, { hariIni: HARI })).rejects.toThrow(PESAN_POS_SUSUN);
    await expect(simpanPosAnggaran(P, { ...isian, siklus_id: "" }, { hariIni: HARI })).rejects.toThrow(PESAN_POS_SUSUN);
    await expect(simpanPosAnggaran(P, { ...isian, cara_kuantitas: "per_ukuran" }, { hariIni: HARI })).rejects.toThrow(PESAN_POS_SUSUN);
    await simpanPosAnggaran(P, { ...isian, uraian: "Pos susun baru", harga_satuan: "1.200" }, { hariIni: HARI });
    expect(await pos(susun)).toMatchObject({ uraian: "Pos susun baru", harga_satuan: 1200, asal: "susun", bahan_id: bhn });
    const k = kunci();
    const l = await lepasDariTimeline(P, { id: susun }, { kunci: k });
    expect((await lepasDariTimeline(P, { id: susun }, { kunci: k })).ulang).toBe(true);
    expect(l.ids).toEqual({ anggaran_pos: susun });
    expect(await pos(susun)).toMatchObject({ asal: "isian", bahan_id: null });
    await simpanPosAnggaran(P, { ...isian, uraian: "Pos susun baru", lahan: [lahan(id.L1, "5")] }, { hariIni: HARI });
    expect((await barisLahan(susun))[0].kuantitas).toBe(5);
    // Pos susun di musim ditutup: Lepas ditolak dengan pesan kunci.
    const tutup = ((await A.buat(P, "atur_usaha", S.anggaran_pos, {
      uraian: "Susun lama", cara_kuantitas: "lumpsum", jumlah: 1, sub_kategori_id: id.subPupuk, siklus_id: id.musimTutup, asal: "susun", bahan_id: bhn,
    })) as any).id as string;
    await expect(lepasDariTimeline(P, { id: tutup })).rejects.toThrow(PESAN_TERKUNCI);
  });

  it("teks pos susun di formulir sama dengan pesan perintah", () => {
    expect(TEKS_POS_SUSUN).toBe(PESAN_POS_SUSUN);
  });

  it("proyektor: dari_timeline dari asal pos; kalimat bagi lahan per musim mengikuti catatan lahan yang ikut", async () => {
    const bhn = ((await A.buat(P, "atur_usaha", S.bahan, { nama: "Bahan Proyektor", satuan_pakai_id: id.kg })) as any).id as string;
    const mIkut = ((await A.buat(P, "atur_usaha", S.siklus, { nama: "Musim Ikut", tahun_usaha_id: id.th2, jenis: "produksi", status: "rencana", urutan: 5 })) as any).id as string;
    await A.buat(P, "kelola_musim", T.tanam, { siklus_id: mIkut, unit_id: id.L1 });
    const susun = ((await A.buat(P, "atur_usaha", S.anggaran_pos, {
      uraian: "Pos proyektor", cara_kuantitas: "per_unit", satuan_id: id.kg, harga_satuan: 10, sub_kategori_id: id.subPupuk, siklus_id: mIkut, asal: "susun", bahan_id: bhn,
    })) as any).id as string;
    await A.buat(P, "atur_usaha", S.anggaran_pos_unit, { pos_id: susun, unit_id: id.L1, kuantitas: 3 });
    const asal = await muatAsalPos(P);
    expect(asal.find((x) => x.id === susun)).toEqual({ id: susun, asal: "susun", bahan_id: bhn });
    const set = new Set(asal.filter((x) => x.asal === "susun").map((x) => x.id));
    const hasil = await A.hitungUsaha(P, { hariIni: HARI });
    const t = potongPosAnggaran(penontonDari(P), hasil, {}, set)!;
    const semua = t.kelompok.flatMap((x) => x.baris);
    expect(semua.find((b) => b.id === susun)!.dari_timeline).toBe(true);
    expect(semua.filter((b) => b.id !== susun && !set.has(b.id)).every((b) => b.dari_timeline === false)).toBe(true);
    // Tanpa himpunan: tidak ada pos dari timeline (pemanggil lama).
    expect(potongPosAnggaran(penontonDari(P), hasil)!.kelompok.flatMap((x) => x.baris).some((b) => b.dari_timeline)).toBe(false);
    const musim = new Map(t.pilihan_form.musim.map((m) => [m.id, m.bagi_lahan]));
    expect(musim.get(mIkut)).toBe(TEKS_BAGI_LAHAN_IKUT);
    expect(musim.get(id.musim)).toBe(TEKS_BAGI_LAHAN);
    expect(musim.get(null)).toBe(TEKS_BAGI_LAHAN);
  });

  it("pulang-pergi formulir: isian tersembunyi lembar pos susun (koma desimal) → uraiFormData → perintah; ubah uraian lolos, ubah kuantitas ditolak", async () => {
    const bhn = ((await A.buat(P, "atur_usaha", S.bahan, { nama: "Bahan Formulir", satuan_pakai_id: id.kg })) as any).id as string;
    const susun = ((await A.buat(P, "atur_usaha", S.anggaran_pos, {
      uraian: "Pos formulir", cara_kuantitas: "per_unit", satuan_id: id.kg, harga_satuan: 2000, sub_kategori_id: id.subPupuk, siklus_id: id.musim, asal: "susun", bahan_id: bhn,
    })) as any).id as string;
    await A.buat(P, "atur_usaha", S.anggaran_pos_unit, { pos_id: susun, unit_id: id.L1, kuantitas: 4 });
    await A.buat(P, "atur_usaha", S.anggaran_pos_unit, { pos_id: susun, unit_id: id.L2, kuantitas: 2.5 });
    const set = new Set((await muatAsalPos(P)).filter((x) => x.asal === "susun").map((x) => x.id));
    const t = potongPosAnggaran(penontonDari(P), await A.hitungUsaha(P, { hariIni: HARI }), {}, set)!;
    const baris = t.kelompok.flatMap((x) => x.baris).find((b) => b.id === susun)!;
    const html = renderToStaticMarkup(createElement(BagianSusun, { awal: baris, namaMusim: "Musim Hujan" }));
    expect(html).toContain(TEKS_POS_SUSUN);
    const tersembunyi = [...html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)"\/>/g)].map((m) => [m[1], m[2].replace(/&amp;/g, "&")] as const);
    expect(tersembunyi.find(([n]) => n === "lahan.1.kuantitas")?.[1]).toBe("2,5");
    const kirim = (ubah: (fd: FormData) => void) => {
      const fd = new FormData();
      for (const [n, v] of tersembunyi) fd.append(n, v);
      fd.append("id", susun);
      fd.append("kelompok", "");
      fd.append("uraian", "Pos formulir diubah");
      fd.append("sub_kategori_id", id.subPupuk);
      fd.append("harga_satuan", "2.500");
      ubah(fd);
      return simpanPosAnggaran(P, uraiFormData(fd), { hariIni: HARI });
    };
    await kirim(() => {});
    expect(await pos(susun)).toMatchObject({ uraian: "Pos formulir diubah", harga_satuan: 2500, asal: "susun", cara_kuantitas: "per_unit", satuan_id: id.kg });
    expect((await barisLahan(susun)).map((b) => b.kuantitas).sort()).toEqual([2.5, 4]);
    await expect(kirim((fd) => fd.set("lahan.1.kuantitas", "3"))).rejects.toThrow(PESAN_POS_SUSUN);
    await expect(kirim((fd) => fd.set("satuan_id", ""))).rejects.toThrow(PESAN_POS_SUSUN);
  });
});

const status = periksaAcuan();

describe("acuan 18.7 lewat proyektor (workbook dibaca saat uji)", () => {
  it("workbook tersedia, atau dilewati secara sadar", () => {
    pastikanAcuan(status);
  });

  it.skipIf(!status.ada)("kaki halaman: AG-4 54.746.500 dan 1 pos belum diketahui; setiap jangkar terjangkau", async () => {
    const baca = await bacaWorkbook(status.jalur);
    const data = baca.data.inti;
    const inti = hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const p: Penonton = {
      peran: "pemodal",
      sakelar: { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true },
      usaha_id: data.usaha_id,
    };
    const t = potongPosAnggaran(p, { data, inti, modul: null })!;
    expect(t.total_rencana).toBe(54_746_500);
    expect(t.pos_belum_diketahui).toBe(1);
    expect(t.kelompok.flatMap((x) => x.baris).filter((b) => b.jumlah == null).length).toBe(1);
    expect(t.kelompok.reduce((s, x) => s + x.baris.length, 0)).toBe(data.anggaran_pos.length);
    for (const b of t.kelompok.flatMap((x) => x.baris)) {
      const q = potongPosAnggaran(p, { data, inti, modul: null }, { musim: b.siklus_id ?? "umum" })!;
      expect(q.kelompok.flatMap((x) => x.baris).some((x) => x.anchor === b.anchor)).toBe(true);
    }
  });
});
