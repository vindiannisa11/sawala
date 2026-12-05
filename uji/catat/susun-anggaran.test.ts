/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Susun pos anggaran dari timeline (rancangan Tahap 5 D-14, §4.2, §8.2, §8.4; keputusan kritik cocok S-5, S-6, S-7).
 *
 * Angka: luas lahan 18.9 di ATURAN (L1 5.147, L2 6.645, L3 5.144; total 16.936) dan timeline yang dibangun uji ini
 * (dosis per 1.000 m² sama dengan §8.2: Urea 6,7 + 6,7 + 6,6 = 20; NPK 8,3 + 8,3 + 8,4 = 25; SP-36 15; KCl 5 + 5 = 10;
 * pupuk kandang 1.000; Marshal tanpa dosis). Pembelian sintetis: 6 kemasan × 150.000 = 900.000, isi 50 per kemasan.
 * - Urea per lahan bulat-atas(20 × luas ÷ 1.000): 102,94 → 103; 132,9 → 133; 102,88 → 103 = 339; harga saran
 *   900.000 ÷ (6 × 50) = 3.000 → AG-3 339 × 3.000 = 1.017.000.
 * - NPK 25: 128,675 → 129; 166,125 → 167; 128,6 → 129 = 425. SP-36 15: 77,205 → 78; 99,675 → 100; 77,16 → 78 = 256.
 *   KCl 10: 51,47 → 52; 66,45 → 67; 51,44 → 52 = 171. Pupuk kandang 1.000: 5.147 + 6.645 + 5.144 = 16.936.
 * - Marshal (dosis kosong) masuk "Belum bisa disusun" (cocok S-5).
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
import { simpanPosAnggaran, lepasDariTimeline, PESAN_POS_SUSUN } from "@/inti/catat/anggaran/anggaran";
import { susunAnggaranDariTimeline, JENIS_SUSUN_ANGGARAN } from "@/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun, type DtoSusunPos } from "@/modul/tanaman/catat/susun-muat";
import { pratinjauSusun } from "@/modul/tanaman/catat/susun-pratinjau";
import {
  PESAN_SIDIK_SUSUN,
  PESAN_SUSUN_PERSIAPAN,
  PESAN_SUSUN_PILIHAN_ASING,
  PESAN_SUSUN_PILIHAN_KEMBAR,
  PESAN_TAUTKAN_TIDAK_SAH,
  pesanTautkanSatuan,
} from "@/modul/tanaman/catat/teks-timeline";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-04";
let urut = 0x5000;
const kunci = () => (++urut).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const b = async (tabel: any, nilai: any, tindakan: A.Tindakan = "atur_usaha") => ((await A.buat(P, tindakan, tabel, nilai)) as any).id as string;

beforeAll(async () => {
  u = await dbUji();
  const k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  id.kat = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.kat, jenis: "biaya_usahatani" });
  id.subObat = await b(S.sub_kategori, { nama: "Obat", kategori_id: id.kat, jenis: "biaya_usahatani" });
  id.kg = await b(S.satuan, { nama: "kg" });
  id.karung = await b(S.satuan, { nama: "Karung" });
  id.bks = await b(S.satuan, { nama: "bungkus" });
  id.urea = await b(S.bahan, { nama: "Urea", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung, isi_per_kemasan: 50, urutan: 1 });
  id.npk = await b(S.bahan, { nama: "NPK", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung, urutan: 2 });
  id.sp36 = await b(S.bahan, { nama: "SP-36", satuan_pakai_id: id.kg, urutan: 3 });
  id.kcl = await b(S.bahan, { nama: "KCl", satuan_pakai_id: id.kg, urutan: 4 });
  id.kandang = await b(S.bahan, { nama: "Pupuk Kandang", satuan_pakai_id: id.kg, urutan: 5 });
  id.marshal = await b(S.bahan, { nama: "Marshal", satuan_pakai_id: id.bks, urutan: 6 });
  id.L1 = await b(S.unit, { kode: "L1", ukuran: 5147, urutan: 1 });
  id.L2 = await b(S.unit, { kode: "L2", ukuran: 6645, urutan: 2 });
  id.L3 = await b(S.unit, { kode: "L3", ukuran: 5144, urutan: 3 });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.persiapan = await b(S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", status: "terbuka", tanggal_buka: "2026-12-01", urutan: 0 });
  id.musim = await b(S.siklus, { nama: "Musim Hujan", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01", urutan: 1 });
  id.musim2 = await b(S.siklus, { nama: "Musim Kemarau", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 2 });
  id.musimTb = await b(S.siklus, { nama: "Musim Tb", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01", urutan: 3 });
  await A.buat(P, "atur_usaha", S.tutup_buku, {
    siklus_id: id.musimTb, tanggal_tutup: "2026-12-03", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
  });
  for (const L of [id.L1, id.L2, id.L3]) await b(T.tanam, { siklus_id: id.musim, unit_id: L }, "kelola_musim");
  // Timeline musim (dosis per 1.000 m²; satuan pakai).
  const baris: [number, string | null, number | null][] = [
    [-14, id.kandang, 1000],
    [0, id.marshal, null],
    [0, id.sp36, 15],
    [0, id.npk, 8.3],
    [7, id.urea, 6.7],
    [15, id.npk, 8.3],
    [15, id.urea, 6.7],
    [15, id.kcl, 5],
    [30, id.npk, 8.4],
    [30, id.urea, 6.6],
    [30, id.kcl, 5],
    [16, null, null],
  ];
  let i = 0;
  for (const [hst, bahan_id, dosis] of baris) {
    const r = await b(T.timeline, { siklus_id: id.musim, urutan: ++i, hst, kegiatan: `Kegiatan ${i}`, bahan_id, dosis_per_1000: dosis }, "ubah_timeline");
    if (bahan_id === id.urea && hst === 30) id.barisUrea30 = r;
  }
  // Pembelian sintetis: 6 kemasan × 150.000.
  await b(S.transaksi, {
    tanggal: "2026-12-02", no_bukti: "TR-1", sumber_dana: "kas_pemodal", sub_kategori_id: id.subPupuk, lingkup_unit: "umum", siklus_id: id.musim,
    satuan_id: id.karung, kuantitas: 6, harga_satuan: 150_000, jumlah: 900_000, bahan_id: id.urea, satuan_beli: "kemasan",
  });
});
afterAll(() => u?.tutup());

const pratinjau = async (kx: A.Konteks = P, siklus_id = id.musim) => muatPratinjauSusun(kx, await A.hitungUsaha(kx, { hariIni: HARI }), siklus_id);
const pr = async () => (await pratinjau())!;
const baris = (p: DtoSusunPos, bahan_id: string) => p.baris.find((x) => x.bahan_id === bahan_id)!;
const kuantitas = (p: DtoSusunPos, bahan_id: string) => baris(p, bahan_id).per_lahan.map((x) => x.kuantitas);
const posSusun = async () => (await A.daftar(P, S.anggaran_pos)).filter((x) => x.asal === "susun" && x.siklus_id === id.musim);
const riwayat = async () => (await A.riwayatUsaha(P, { tabel: "anggaran_pos" })).length + (await A.riwayatUsaha(P, { tabel: "anggaran_pos_unit" })).length;
const banyakKiriman = async (kx: A.Konteks) =>
  (await u.db.select().from(kiriman_klien).where(and(eq(kiriman_klien.usaha_id, kx.usaha_id), eq(kiriman_klien.pengguna_id, kx.pengguna.id)))).length;
const pilih = (bahan_id: string, o: Record<string, unknown> = {}) => ({ bahan_id, pilih: true, sub_kategori_id: id.subPupuk, ...o });

describe("pratinjau", () => {
  it("Pengelola menerima null; Pemodal melihat kelompok Baru dan Belum bisa disusun dengan angka §8.2", async () => {
    expect(await pratinjau(G)).toBeNull();
    const p = await pr();
    expect(p.kosong).toBeNull();
    expect(p.sidik).toMatch(/^[0-9a-f]{16}$/);
    expect(p.semua_lahan_aktif).toBe(false);
    expect(p.lahan.map((x) => x.kode)).toEqual(["L1", "L2", "L3"]);
    expect(p.baris.filter((x) => x.kelompok === "baru").map((x) => x.bahan)).toEqual(["Urea", "NPK", "SP-36", "KCl", "Pupuk Kandang"]);
    expect(p.baris.filter((x) => x.kelompok === "belum_bisa").map((x) => x.bahan_id)).toEqual([id.marshal]);
    expect(baris(p, id.urea).per_1000).toBeCloseTo(20, 9);
    expect(kuantitas(p, id.urea)).toEqual([103, 133, 103]);
    expect(baris(p, id.urea).kuantitas_total).toBe(339);
    expect(kuantitas(p, id.npk)).toEqual([129, 167, 129]);
    expect(baris(p, id.sp36).kuantitas_total).toBe(256);
    expect(baris(p, id.kcl).kuantitas_total).toBe(171);
    expect(baris(p, id.kandang).kuantitas_total).toBe(16_936);
    // Saran harga dalam satuan pos (cocok S-7): 900.000 ÷ (6 × 50); sub dari pembelian terakhir.
    expect(baris(p, id.urea).saran).toMatchObject({ harga_satuan: 3000, sub_kategori_id: id.subPupuk, uraian: "Urea" });
    expect(baris(p, id.urea).jumlah_sesudah).toBe(1_017_000);
    expect(baris(p, id.npk).saran.harga_satuan).toBeNull();
    expect(baris(p, id.urea).satuan).toBe("kg");
    expect(p.total).toMatchObject({ sebelum: 0, sesudah: 1_017_000, belum_diketahui_sesudah: 5 });
  });

  it("musim persiapan dan musim terkunci: pratinjau kosong", async () => {
    expect((await pratinjau(P, id.persiapan))!.kosong).toBe("persiapan");
    expect((await pratinjau(P, id.musimTb))!.kosong).toBe("terkunci");
  });
});

describe("susunAnggaranDariTimeline", () => {
  it("Pengelola ditolak di baris pertama tanpa baris kiriman", async () => {
    const sebelum = await banyakKiriman(G);
    await expect(susunAnggaranDariTimeline(G, { siklus_id: id.musim, sidik: "0".repeat(16), pilihan: [] }, { kunci: kunci() })).rejects.toBeInstanceOf(A.AksesDitolak);
    expect(await banyakKiriman(G)).toBe(sebelum);
  });

  it("kunci asing, persiapan, musim terkunci, sidik basi, pilihan asing/kembar ditolak", async () => {
    const p = await pr();
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [], kunci_kirim: "x" })).rejects.toThrow(A.GalatData);
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.persiapan, sidik: p.sidik, pilihan: [] })).rejects.toThrow(PESAN_SUSUN_PERSIAPAN);
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musimTb, sidik: p.sidik, pilihan: [] })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: "0".repeat(16), pilihan: [] })).rejects.toThrow(PESAN_SIDIK_SUSUN);
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [pilih(id.marshal)] })).rejects.toThrow(PESAN_SUSUN_PILIHAN_ASING);
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [pilih(id.urea), pilih(id.urea)] })).rejects.toThrow(PESAN_SUSUN_PILIHAN_KEMBAR);
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [pilih(id.urea, { sub_kategori_id: "" })] })).rejects.toThrow(/sub kategori/);
    expect(await posSusun()).toEqual([]);
  });

  it("tautkan hanya ke pos isian musim ini dengan sub kategori yang sama", async () => {
    id.posIsianObat = (await simpanPosAnggaran(P, { uraian: "Obat lain", sub_kategori_id: id.subObat, siklus_id: id.musim, cara_kuantitas: "lumpsum", jumlah: "50.000" }, { hariIni: HARI })).id;
    const p = await pr();
    expect(p.pos_isian.map((x) => x.id)).toContain(id.posIsianObat);
    expect(baris(p, id.urea).kandidat_tautkan).toEqual([]);
    await expect(
      susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [pilih(id.urea, { tautkan_pos_id: id.posIsianObat })] }),
    ).rejects.toThrow(PESAN_TAUTKAN_TIDAK_SAH);
  });

  it("susun pertama: pos per lahan asal susun dengan angka §8.2; kiriman ulang = satu tulisan", async () => {
    const p = await pr();
    const k = kunci();
    const isian = {
      siklus_id: id.musim,
      sidik: p.sidik,
      pilihan: [pilih(id.urea, { harga_satuan: "3.000" }), pilih(id.npk), pilih(id.sp36), pilih(id.kcl), pilih(id.kandang)],
    };
    const h = await susunAnggaranDariTimeline(P, isian, { kunci: k });
    expect(h.ulang).toBe(false);
    expect(h.ids).toMatchObject({ dibuat: "5", diperbarui: "0", dihapus: "0" });
    expect(h.peringatan.map((w) => w.kode)).toEqual(["W-SUSUN-BELUM"]);
    const ulang = await susunAnggaranDariTimeline(P, isian, { kunci: k });
    expect(ulang.ulang).toBe(true);
    expect(await posSusun()).toHaveLength(5);

    const ag = (await A.hitungUsaha(P, { hariIni: HARI })).inti.anggaran;
    const urea = (await posSusun()).find((x) => x.bahan_id === id.urea)!;
    expect(urea).toMatchObject({ cara_kuantitas: "per_unit", satuan_id: id.kg, harga_satuan: 3000, sub_kategori_id: id.subPupuk, uraian: "Urea", kebutuhan_per_1000: null });
    const m = ag.pos.find((x) => x.pos_id === urea.id)!;
    expect(m.kuantitas_per_unit).toEqual({ [id.L1]: 103, [id.L2]: 133, [id.L3]: 103 });
    expect(m.jumlah).toBe(1_017_000);
    const musim = ag.per_musim.find((x) => x.siklus_id === id.musim)!;
    expect(musim.rencana).toBe(1_017_000 + 50_000);
    expect(musim.pos_belum_diketahui).toBe(4);
    const kandang = (await posSusun()).find((x) => x.bahan_id === id.kandang)!;
    expect(ag.pos.find((x) => x.pos_id === kandang.id)!.kuantitas_total).toBe(16_936);
  });

  it("susun ulang tanpa perubahan: semua Tetap, tidak ada tulisan dan tidak ada riwayat", async () => {
    const p = await pr();
    expect(p.baris.filter((x) => x.kelompok === "tetap")).toHaveLength(5);
    const sebelum = await riwayat();
    const h = await susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [] }, { kunci: kunci() });
    expect(h.peringatan.map((w) => w.kode)).toEqual(["W-SUSUN-TETAP"]);
    expect(await riwayat()).toBe(sebelum);
    // Pilihan untuk bahan Tetap = asing.
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [pilih(id.urea)] })).rejects.toThrow(PESAN_SUSUN_PILIHAN_ASING);
  });

  it("dosis diubah: Diperbarui hanya kuantitas per lahan; harga, sub, uraian tetap; sidik lama basi", async () => {
    const lama = await pr();
    await A.ubah(P, "ubah_timeline", T.timeline, id.barisUrea30, { dosis_per_1000: 7.6 });
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: lama.sidik, pilihan: [pilih(id.urea)] })).rejects.toThrow(PESAN_SIDIK_SUSUN);
    const p = await pr();
    expect(baris(p, id.urea).kelompok).toBe("diperbarui");
    expect(baris(p, id.urea).per_1000).toBeCloseTo(21, 9);
    // 21 × 5,147 = 108,087 → 109; 21 × 6,645 = 139,545 → 140; 21 × 5,144 = 108,024 → 109.
    expect(kuantitas(p, id.urea)).toEqual([109, 140, 109]);
    expect(baris(p, id.urea).jumlah_sebelum).toBe(1_017_000);
    expect(baris(p, id.urea).jumlah_sesudah).toBe(358 * 3000);
    const h = await susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [{ bahan_id: id.urea, pilih: "on", harga_satuan: "9.999", sub_kategori_id: id.subObat }] });
    expect(h.ids).toMatchObject({ dibuat: "0", diperbarui: "1" });
    const urea = (await posSusun()).find((x) => x.bahan_id === id.urea)!;
    expect(urea).toMatchObject({ harga_satuan: 3000, sub_kategori_id: id.subPupuk, uraian: "Urea" });
    const m = (await A.hitungUsaha(P, { hariIni: HARI })).inti.anggaran.pos.find((x) => x.pos_id === urea.id)!;
    expect(m.kuantitas_total).toBe(358);
  });

  it("formulir pos tidak bisa mengubah kuantitas per lahan pos susun; uraian dan harga boleh", async () => {
    const urea = (await posSusun()).find((x) => x.bahan_id === id.urea)!;
    const rows = await A.daftar(P, S.anggaran_pos_unit, { saring: eq(S.anggaran_pos_unit.pos_id, urea.id) });
    const lahan = rows.map((r) => ({ unit_id: r.unit_id, berlaku: true, kuantitas: r.kuantitas }));
    const isian = { id: urea.id, uraian: "Urea susulan", sub_kategori_id: id.subPupuk, siklus_id: id.musim, cara_kuantitas: "per_unit", satuan_id: id.kg, harga_satuan: "3.100", lahan };
    await expect(simpanPosAnggaran(P, { ...isian, lahan: lahan.map((x, i) => (i === 0 ? { ...x, kuantitas: 1 } : x)) }, { hariIni: HARI })).rejects.toThrow(PESAN_POS_SUSUN);
    await expect(simpanPosAnggaran(P, { ...isian, cara_kuantitas: "total", kuantitas_total: "358" }, { hariIni: HARI })).rejects.toThrow(PESAN_POS_SUSUN);
    await simpanPosAnggaran(P, isian, { hariIni: HARI });
    expect(await A.ambil(P, S.anggaran_pos, urea.id)).toMatchObject({ uraian: "Urea susulan", harga_satuan: 3100, asal: "susun", bahan_id: id.urea });
  });

  it("bahan keluar dari timeline: Tidak lagi di timeline; Simpan menahan pos, tanpa Simpan dihapus lunak", async () => {
    const kclRows = (await A.daftar(P, T.timeline)).filter((x) => x.bahan_id === id.kcl);
    for (const r of kclRows) await A.hapus(P, "ubah_timeline", T.timeline, r.id);
    const sp = (await A.daftar(P, T.timeline)).filter((x) => x.bahan_id === id.sp36);
    for (const r of sp) await A.hapus(P, "ubah_timeline", T.timeline, r.id);
    let p = await pr();
    expect(p.baris.filter((x) => x.kelompok === "tidak_lagi").map((x) => x.bahan_id).sort()).toEqual([id.kcl, id.sp36].sort());
    const h = await susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [{ bahan_id: id.kcl, simpan_lama: "on" }] });
    expect(h.ids).toMatchObject({ dihapus: "1" });
    const sisa = (await posSusun()).map((x) => x.bahan_id);
    expect(sisa).toContain(id.kcl);
    expect(sisa).not.toContain(id.sp36);
    p = await pr();
    expect(p.baris.filter((x) => x.kelompok === "tidak_lagi").map((x) => x.bahan_id)).toEqual([id.kcl]);
  });

  it("dosis kosong pada bahan yang sudah punya pos: Belum bisa disusun dan posnya tidak diubah", async () => {
    const npkRow = (await A.daftar(P, T.timeline)).find((x) => x.bahan_id === id.npk)!;
    await A.ubah(P, "ubah_timeline", T.timeline, npkRow.id, { dosis_per_1000: null });
    const p = await pr();
    expect(baris(p, id.npk).kelompok).toBe("belum_bisa");
    expect(baris(p, id.npk).pos).not.toBeNull();
    await expect(susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [pilih(id.npk)] })).rejects.toThrow(PESAN_SUSUN_PILIHAN_ASING);
    const sebelum = await riwayat();
    await susunAnggaranDariTimeline(P, { siklus_id: id.musim, sidik: p.sidik, pilihan: [{ bahan_id: id.kcl, simpan_lama: true }] });
    expect(await riwayat()).toBe(sebelum);
    expect((await posSusun()).map((x) => x.bahan_id)).toContain(id.npk);
    await A.ubah(P, "ubah_timeline", T.timeline, npkRow.id, { dosis_per_1000: 8.3 });
  });

  it("lahan ikut sebagian: kuantitas hanya untuk lahan yang ikut (per lahan); tautkan pos isian sub sama", async () => {
    // Musim kedua: hanya L1 dan L3 ikut; pos isian pupuk untuk ditautkan.
    for (const L of [id.L1, id.L3]) await b(T.tanam, { siklus_id: id.musim2, unit_id: L }, "kelola_musim");
    await b(T.timeline, { siklus_id: id.musim2, urutan: 1, hst: 0, kegiatan: "Pupuk", bahan_id: id.sp36, dosis_per_1000: 15 }, "ubah_timeline");
    const isian = (await simpanPosAnggaran(P, { uraian: "SP-36 manual", sub_kategori_id: id.subPupuk, siklus_id: id.musim2, cara_kuantitas: "total", satuan_id: id.kg, harga_satuan: "4.000", kuantitas_total: "100" }, { hariIni: HARI })).id;
    const p = (await pratinjau(P, id.musim2))!;
    expect(p.semua_lahan_aktif).toBe(false);
    expect(kuantitas(p, id.sp36)).toEqual([78, 78]);
    expect(baris(p, id.sp36).per_lahan.map((x) => x.kode)).toEqual(["L1", "L3"]);
    expect(baris(p, id.sp36).kandidat_tautkan).toEqual([isian]);
    const h = await susunAnggaranDariTimeline(P, { siklus_id: id.musim2, sidik: p.sidik, pilihan: [{ bahan_id: id.sp36, pilih: true, tautkan_pos_id: isian }] });
    expect(h.ids).toMatchObject({ dibuat: "0", diperbarui: "1" });
    expect(await A.ambil(P, S.anggaran_pos, isian)).toMatchObject({ asal: "susun", bahan_id: id.sp36, cara_kuantitas: "per_unit", harga_satuan: 4000, uraian: "SP-36 manual", kuantitas_total: null });
    const rows = await A.daftar(P, S.anggaran_pos_unit, { saring: eq(S.anggaran_pos_unit.pos_id, isian) });
    expect(rows.map((r) => [r.unit_id, r.kuantitas]).sort()).toEqual([[id.L1, 78], [id.L3, 78]].sort());
  });

  it("tautkan hanya ke pos isian bersatuan sama (temuan tinjauan): calon disaring, perintah menolak satuan lain", async () => {
    const r = await b(T.timeline, { siklus_id: id.musim2, urutan: 9, hst: 1, kegiatan: "KCl", bahan_id: id.kcl, dosis_per_1000: 10 }, "ubah_timeline");
    const karung = (await simpanPosAnggaran(P, { uraian: "KCl karung", sub_kategori_id: id.subPupuk, siklus_id: id.musim2, cara_kuantitas: "total", satuan_id: id.karung, harga_satuan: "250.000", kuantitas_total: "2" }, { hariIni: HARI })).id;
    const p = (await pratinjau(P, id.musim2))!;
    expect(baris(p, id.kcl)).toMatchObject({ kelompok: "baru", satuan_id: id.kg });
    expect(baris(p, id.kcl).kandidat_tautkan).not.toContain(karung);
    await expect(
      susunAnggaranDariTimeline(P, { siklus_id: id.musim2, sidik: p.sidik, pilihan: [{ bahan_id: id.kcl, pilih: true, tautkan_pos_id: karung, harga_satuan: "1.000" }] }),
    ).rejects.toThrow(pesanTautkanSatuan("KCl"));
    expect(await A.ambil(P, S.anggaran_pos, karung)).toMatchObject({ asal: "isian", satuan_id: id.karung, harga_satuan: 250_000 });
    await A.hapus(P, "ubah_timeline", T.timeline, r);
    await A.hapus(P, "atur_usaha", S.anggaran_pos, karung);
  });

  it("kemasan tanpa isi: satuan pos = kemasan beli; campuran kemasan dan pakai tanpa isi = Belum bisa disusun", async () => {
    const r1 = await b(T.timeline, { siklus_id: id.musim2, urutan: 2, hst: 5, kegiatan: "NPK", bahan_id: id.npk, dosis_per_1000: 0.5, satuan_dosis: "kemasan" }, "ubah_timeline");
    let p = (await pratinjau(P, id.musim2))!;
    expect(baris(p, id.npk)).toMatchObject({ kelompok: "baru", satuan_dosis: "kemasan", satuan_id: id.karung, satuan: "Karung" });
    // 0,5 × 5,147 = 2,5735 → 3; 0,5 × 5,144 = 2,572 → 3.
    expect(kuantitas(p, id.npk)).toEqual([3, 3]);
    // Pos per kemasan tidak memakai saran dari pembelian satuan pakai; tanpa pembelian NPK: kosong.
    expect(baris(p, id.npk).saran.harga_satuan).toBeNull();
    await b(T.timeline, { siklus_id: id.musim2, urutan: 3, hst: 9, kegiatan: "NPK 2", bahan_id: id.npk, dosis_per_1000: 2 }, "ubah_timeline");
    p = (await pratinjau(P, id.musim2))!;
    expect(baris(p, id.npk).kelompok).toBe("belum_bisa");
    expect(baris(p, id.npk).alasan).toMatch(/Isi kemasan NPK/);
    await A.hapus(P, "ubah_timeline", T.timeline, r1);
  });

  it("lepasDariTimeline: pos susun menjadi pos isian; susun ulang memperlakukan bahannya sebagai Baru", async () => {
    const kcl = (await posSusun()).find((x) => x.bahan_id === id.kcl)!;
    await expect(lepasDariTimeline(G, { id: kcl.id })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(lepasDariTimeline(P, { id: kcl.id, asal: "isian" })).rejects.toThrow(A.GalatData);
    await lepasDariTimeline(P, { id: kcl.id }, { kunci: kunci() });
    expect(await A.ambil(P, S.anggaran_pos, kcl.id)).toMatchObject({ asal: "isian", bahan_id: null });
    await expect(lepasDariTimeline(P, { id: kcl.id })).rejects.toThrow(/tidak disusun dari timeline/);
    const p = await pr();
    expect(p.baris.find((x) => x.bahan_id === id.kcl)).toBeUndefined();
    expect(p.pos_isian.map((x) => x.id)).toContain(kcl.id);
  });

  it("indeks unik parsial: pos susun kedua untuk bahan dan musim yang sama ditolak basis data", async () => {
    await expect(
      A.buat(P, "atur_usaha", S.anggaran_pos, { uraian: "Ganda", cara_kuantitas: "lumpsum", sub_kategori_id: id.subPupuk, siklus_id: id.musim, asal: "susun", bahan_id: id.urea }),
    ).rejects.toThrow();
  });

  it("pratinjau murni tanpa data modul: tidak ada baris", () => {
    const p = pratinjauSusun(
      {
        data: { siklus: [], unit: [], bahan: [], satuan: [], kategori: [], sub_kategori: [], transaksi: [], anggaran_pos: [], anggaran_pos_unit: [], tutup_buku: [] },
        data_modul: null,
        meta_pos: [],
      },
      "x",
    );
    expect(p.kosong).toBe("tanpa_musim");
  });

  it("jenis kiriman sendiri", () => {
    expect(JENIS_SUSUN_ANGGARAN).toBe("susun_anggaran_timeline");
  });
});
