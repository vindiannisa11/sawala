/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah fase tanam slice C1 (rancangan Tahap 5 §4.1, §8.4, §8.6, D-7, D-16; keputusan kritik bocor S-5, cocok S-9):
 * tambahFase, ubahFase, hapusFase, urutkanFase, salinFase.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, asc, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { tambahFase, ubahFase, hapusFase, urutkanFase, salinFase, periksaFase, normalkanFase } from "@/modul/tanaman/catat/fase";
import { SkemaTambahFase, SkemaUrutkanFase } from "@/modul/tanaman/catat/skema";
import {
  PESAN_FASE_KEMBAR,
  PESAN_FASE_PANEN_RAMBUT,
  PESAN_FASE_SUDAH_ADA,
  PESAN_FASE_TIDAK_ADA,
  PESAN_PERSIAPAN_FASE,
  PESAN_SUMBER_TANPA_FASE,
  PESAN_TEMPLAT_TANPA_FASE,
  PESAN_URUT_FASE_BERUBAH,
  pesanFaseDipakai,
  pesanFaseHstSama,
  pesanFasePanenKedua,
  pesanFaseRambutKedua,
} from "@/modul/tanaman/catat/teks";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-10";
let nKunci = 0;
const kunci = () => (0xc1f000 + ++nKunci).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const opsi = (kc?: string) => ({ hariIni: HARI, kunci: kc ?? kunci() });
const kode = (h: { peringatan: { kode: string }[] }) => h.peringatan.map((p) => p.kode);
const faseMusim = (sik: string, kx: A.Konteks = P) =>
  A.daftar(kx, T.fase_tanam, { saring: eq(T.fase_tanam.siklus_id, sik), urut: [asc(T.fase_tanam.urutan), asc(T.fase_tanam.dibuat_pada)] });
const riwayatFase = () => A.riwayatUsaha(P, { tabel: "fase_tanam", batas: 1000 });
const bukuKiriman = async (kx: A.Konteks) =>
  (await u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, kx.usaha_id), eq(S.kiriman_klien.pengguna_id, kx.pengguna.id)))).length;

async function galat(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error("seharusnya ditolak");
}

const fase = (siklus_id: string, nama: string, x: Record<string, unknown> = {}) => ({ siklus_id, nama, hst_mulai: "", tanda_panen: "", tanda_rambut: "", ...x });

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any, kx: A.Konteks = P) => ((await A.buat(kx, "atur_usaha", tabel, nilai)) as any).id as string;
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.persiapan = await b(S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", urutan: 0 });
  id.lama = await b(S.siklus, { nama: "Musim Lama", tahun_usaha_id: id.th, urutan: 1, status: "terbuka", tanggal_buka: "2026-09-01" });
  id.s1 = await b(S.siklus, { nama: "Musim Satu", tahun_usaha_id: id.th, urutan: 2, status: "terbuka", tanggal_buka: "2026-12-01" });
  id.s2 = await b(S.siklus, { nama: "Musim Dua", tahun_usaha_id: id.th, urutan: 3 });
  id.s3 = await b(S.siklus, { nama: "Musim Tiga", tahun_usaha_id: id.th, urutan: 4 });
  id.s4 = await b(S.siklus, { nama: "Musim Empat", tahun_usaha_id: id.th, urutan: 5 });
  id.s5 = await b(S.siklus, { nama: "Musim Lima", tahun_usaha_id: id.th, urutan: 6 });
  await b(T.fase_tanam, { siklus_id: id.lama, nama: "Fase L1", hst_mulai: 0, urutan: 1 });
  await b(T.fase_tanam, { siklus_id: id.lama, nama: "Fase L2", tanda_panen: true, urutan: 2 });
  await b(S.tutup_buku, { siklus_id: id.lama, tanggal_tutup: "2026-11-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s1 });
  await b(T.parameter_tanam, { siklus_id: id.s1, umur_panen_awal_hst: 60, umur_panen_akhir_hst: 70 });
  id.tpl = await b(T.templat_timeline, { nama: "Templat Uji" });
  await b(T.templat_fase, { templat_id: id.tpl, nama: "Fase T2", tanda_panen: true, hst_mulai: 40, urutan: 7 });
  await b(T.templat_fase, { templat_id: id.tpl, nama: "Fase T1", hst_mulai: 0, tanda_rambut: true, urutan: 3 });
  id.tplKosong = await b(T.templat_timeline, { nama: "Templat Kosong" });
  id.tplRusak = await b(T.templat_timeline, { nama: "Templat Rusak" });
  await b(T.templat_fase, { templat_id: id.tplRusak, nama: "Fase R1", tanda_panen: true, urutan: 1 });
  await b(T.templat_fase, { templat_id: id.tplRusak, nama: "Fase R2", tanda_panen: true, urutan: 2 });
  // Kebun B.
  const thB = await b(S.tahun_usaha, { nama: "B", mulai: "2026-01-01", akhir: "2026-12-31" }, d.kxB);
  id.sB = await b(S.siklus, { nama: "Musim B", tahun_usaha_id: thB }, d.kxB);
  id.faseB = await b(T.fase_tanam, { siklus_id: id.sB, nama: "Fase B", hst_mulai: 0 }, d.kxB);
  id.tplB = await b(T.templat_timeline, { nama: "Templat B" }, d.kxB);
  await b(T.templat_fase, { templat_id: id.tplB, nama: "Fase TB", hst_mulai: 0 }, d.kxB);
});
afterAll(() => u?.tutup());

describe("skema dan aturan murni", () => {
  it("HST mulai 0..3650, kunci asing ditolak, urutkan butuh daftar", () => {
    expect(SkemaTambahFase.safeParse(fase("s", "A", { hst_mulai: "3650" })).success).toBe(true);
    expect(SkemaTambahFase.safeParse(fase("s", "A", { hst_mulai: "3651" })).success).toBe(false);
    expect(SkemaTambahFase.safeParse(fase("s", "A", { hst_mulai: "-1" })).success).toBe(false);
    expect(SkemaTambahFase.safeParse(fase("s", "")).success).toBe(false);
    expect(SkemaTambahFase.safeParse({ ...fase("s", "A"), usaha_id: "x" }).success).toBe(false);
    expect(SkemaUrutkanFase.safeParse({ siklus_id: "s", ids: [] }).success).toBe(false);
    expect(SkemaUrutkanFase.parse({ siklus_id: "s", ids: "a" }).ids).toEqual(["a"]);
  });

  it("periksaFase: panen+rambut, nama kembar, panen/rambut kedua, HST nonpanen sama", () => {
    const f = (nama: string, hst: number | null, panen = false, rambut = false) => ({ nama, hst_mulai: hst, tanda_panen: panen, tanda_rambut: rambut });
    const lain = [f("Satu", 0), f("Dua", 20, false, true), f("Tiga", null, true)];
    expect(periksaFase(f("X", null, true, true), [])).toBe(PESAN_FASE_PANEN_RAMBUT);
    expect(periksaFase(f("  satu ", 5), lain)).toBe(PESAN_FASE_KEMBAR);
    expect(periksaFase(f("X", null, true), lain)).toBe(pesanFasePanenKedua("Tiga"));
    expect(periksaFase(f("X", 30, false, true), lain)).toBe(pesanFaseRambutKedua("Dua"));
    expect(periksaFase(f("X", 20), lain)).toBe(pesanFaseHstSama("Dua", 20));
    expect(periksaFase(f("X", 30), lain)).toBeNull();
    expect(normalkanFase(f(" Panen  Raya ", 50, true))).toEqual({ nilai: f("Panen Raya", null, true), dikosongkan: true });
  });
});

describe("hanya Pemodal (atur_usaha), diperiksa lebih dulu", () => {
  it("Pengelola: AksesDitolak tanpa angka untuk semua perintah, tanpa baris atau buku kiriman", async () => {
    const buku = await bukuKiriman(G);
    const semua = [
      tambahFase(G, fase(id.s2, "Fase G"), opsi()),
      ubahFase(G, { id: "x", nama: "Fase G", tanda_panen: "", tanda_rambut: "" }, opsi()),
      hapusFase(G, { id: "x" }, opsi()),
      urutkanFase(G, { siklus_id: id.s2, ids: ["x"] }, opsi()),
      salinFase(G, { dari_templat_id: id.tpl, ke_siklus_id: id.s2 }, opsi()),
    ];
    for (const p of semua) {
      const e = await galat(p);
      expect(e).toBeInstanceOf(A.AksesDitolak);
      expect(e.message).not.toMatch(/\d/);
    }
    expect(await faseMusim(id.s2)).toHaveLength(0);
    expect(await bukuKiriman(G)).toBe(buku);
  });
});

describe("tambahFase", () => {
  it("menambah di akhir urutan; peringatan tanpa panen, HST panen dikosongkan, lewat umur panen", async () => {
    const a = await tambahFase(P, fase(id.s1, "Fase Awal", { hst_mulai: "0" }), opsi());
    expect(kode(a)).toEqual(["W-FASE-TANPA-PANEN"]);
    expect(a.ids.siklus).toBe(id.s1);
    const b = await tambahFase(P, fase(id.s1, "Fase Tengah", { hst_mulai: "20", tanda_rambut: "on" }), opsi());
    expect(kode(b)).toEqual(["W-FASE-TANPA-PANEN"]);
    const c = await tambahFase(P, fase(id.s1, "  Fase   Petik ", { hst_mulai: "50", tanda_panen: "on" }), opsi());
    expect(kode(c)).toEqual(["W-FASE-PANEN-HST"]);
    const e = await tambahFase(P, fase(id.s1, "Fase Akhir", { hst_mulai: "65" }), opsi());
    expect(kode(e)).toEqual(["W-FASE-LEWAT-PANEN"]);
    expect(e.peringatan[0].pesan).toContain("60");
    const semua = await faseMusim(id.s1);
    expect(semua.map((f) => [f.nama, f.hst_mulai, f.tanda_panen, f.tanda_rambut, f.urutan])).toEqual([
      ["Fase Awal", 0, false, false, 1],
      ["Fase Tengah", 20, false, true, 2],
      ["Fase Petik", null, true, false, 3],
      ["Fase Akhir", 65, false, false, 4],
    ]);
  });

  it("aturan himpunan fase ditolak tanpa menulis", async () => {
    const riwayat = (await riwayatFase()).length;
    const pesan = async (x: Record<string, unknown>, nama = "Fase Baru") => (await galat(tambahFase(P, fase(id.s1, nama, x), opsi()))).message;
    expect(await pesan({ hst_mulai: "5" }, " fase AWAL ")).toBe(PESAN_FASE_KEMBAR);
    expect(await pesan({ tanda_panen: "on" })).toBe(pesanFasePanenKedua("Fase Petik"));
    expect(await pesan({ tanda_rambut: "on", hst_mulai: "30" })).toBe(pesanFaseRambutKedua("Fase Tengah"));
    expect(await pesan({ tanda_panen: "on", tanda_rambut: "on" })).toBe(PESAN_FASE_PANEN_RAMBUT);
    expect(await pesan({ hst_mulai: "20" })).toBe(pesanFaseHstSama("Fase Tengah", 20));
    expect(await faseMusim(id.s1)).toHaveLength(4);
    expect((await riwayatFase()).length).toBe(riwayat);
  });

  it("musim persiapan, musim ditutup, musim kebun lain ditolak", async () => {
    expect((await galat(tambahFase(P, fase(id.persiapan, "Fase X"), opsi()))).message).toBe(PESAN_PERSIAPAN_FASE);
    expect((await galat(tambahFase(P, fase(id.lama, "Fase X"), opsi()))).message).toBe(PESAN_TERKUNCI);
    expect(await galat(tambahFase(P, fase(id.sB, "Fase X"), opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect(await faseMusim(id.sB, d.kxB)).toHaveLength(1);
  });
});

describe("ubahFase dan hapusFase", () => {
  it("ubah: nama sendiri boleh, isian sama tanpa riwayat, bentrok ditolak, fase kebun lain → TidakDitemukan", async () => {
    const [awal, tengah] = await faseMusim(id.s1);
    const riwayat = (await riwayatFase()).length;
    await ubahFase(P, { id: awal.id, nama: "fase awal", hst_mulai: "0", tanda_panen: "", tanda_rambut: "" }, opsi());
    expect((await riwayatFase()).length).toBe(riwayat + 1);
    await ubahFase(P, { id: awal.id, nama: "fase awal", hst_mulai: "0", tanda_panen: "", tanda_rambut: "" }, opsi());
    expect((await riwayatFase()).length).toBe(riwayat + 1);
    expect((await galat(ubahFase(P, { id: awal.id, nama: "Fase Awal", hst_mulai: "20", tanda_panen: "", tanda_rambut: "" }, opsi()))).message).toBe(
      pesanFaseHstSama("Fase Tengah", 20),
    );
    // Memindah penanda rambut ke fase yang sama tetap boleh (dirinya tidak dihitung).
    const r = await ubahFase(P, { id: tengah.id, nama: "Fase Tengah", hst_mulai: "22", tanda_panen: "", tanda_rambut: "on" }, opsi());
    expect(r.ids.fase_tanam).toBe(tengah.id);
    expect(await galat(ubahFase(P, { id: id.faseB, nama: "Fase B", hst_mulai: "1", tanda_panen: "", tanda_rambut: "" }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect((await faseMusim(id.sB, d.kxB))[0].hst_mulai).toBe(0);
    expect((await faseMusim(id.s1)).find((f) => f.id === awal.id)!.nama).toBe("fase awal");
  });

  it("hapus: fase yang dipakai timeline ditolak dengan banyaknya baris; hapus dua kali → TidakDitemukan", async () => {
    const [, tengah, , akhir] = await faseMusim(id.s1);
    await A.buat(P, "atur_usaha", T.timeline, { siklus_id: id.s1, fase_id: tengah.id, hst: 21, kegiatan: "K1", urutan: 1 });
    await A.buat(P, "atur_usaha", T.timeline, { siklus_id: id.s1, fase_id: tengah.id, hst: 25, kegiatan: "K2", urutan: 2 });
    expect((await galat(hapusFase(P, { id: tengah.id }, opsi()))).message).toBe(pesanFaseDipakai(2));
    await hapusFase(P, { id: akhir.id }, opsi());
    expect((await faseMusim(id.s1)).map((f) => f.id)).not.toContain(akhir.id);
    expect((await galat(hapusFase(P, { id: akhir.id }, opsi()))).message).toBe(PESAN_FASE_TIDAK_ADA);
    expect(await galat(hapusFase(P, { id: id.faseB }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
  });
});

describe("urutkanFase", () => {
  it("daftar harus tepat semua fase hidup; hanya yang berubah ditulis", async () => {
    const semua = await faseMusim(id.s1);
    const ids = semua.map((f) => f.id);
    expect(ids).toHaveLength(3);
    const tolak = async (x: string[]) => (await galat(urutkanFase(P, { siklus_id: id.s1, ids: x }, opsi()))).message;
    expect(await tolak(ids.slice(0, 2))).toBe(PESAN_URUT_FASE_BERUBAH);
    expect(await tolak([ids[0], ids[0], ids[1]])).toBe(PESAN_URUT_FASE_BERUBAH);
    expect(await tolak([ids[0], ids[1], id.faseB])).toBe(PESAN_URUT_FASE_BERUBAH);
    expect(await tolak([...ids, id.faseB])).toBe(PESAN_URUT_FASE_BERUBAH);
    const riwayat = (await riwayatFase()).length;
    // Urutan kini 1, 2, 3; tukar dua terakhir → dua baris berubah.
    await urutkanFase(P, { siklus_id: id.s1, ids: [ids[0], ids[2], ids[1]] }, opsi());
    expect((await riwayatFase()).length).toBe(riwayat + 2);
    expect((await faseMusim(id.s1)).map((f) => [f.id, f.urutan])).toEqual([
      [ids[0], 1],
      [ids[2], 2],
      [ids[1], 3],
    ]);
  });
});

describe("salinFase (bocor S-5)", () => {
  it("tujuan yang sudah punya fase ditolak; sumber kebun lain → TidakDitemukan; sumber kosong → GalatData; tanpa jejak", async () => {
    const buku = await bukuKiriman(P);
    const riwayat = (await riwayatFase()).length;
    expect((await galat(salinFase(P, { dari_templat_id: id.tpl, ke_siklus_id: id.s1 }, opsi()))).message).toBe(PESAN_FASE_SUDAH_ADA);
    expect(await galat(salinFase(P, { dari_siklus_id: id.sB, ke_siklus_id: id.s2 }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect(await galat(salinFase(P, { dari_templat_id: id.tplB, ke_siklus_id: id.s2 }, opsi()))).toBeInstanceOf(A.TidakDitemukan);
    expect((await galat(salinFase(P, { dari_siklus_id: id.s4, ke_siklus_id: id.s2 }, opsi()))).message).toBe(PESAN_SUMBER_TANPA_FASE);
    expect((await galat(salinFase(P, { dari_templat_id: id.tplKosong, ke_siklus_id: id.s2 }, opsi()))).message).toBe(PESAN_TEMPLAT_TANPA_FASE);
    expect((await galat(salinFase(P, { dari_templat_id: id.tplRusak, ke_siklus_id: id.s2 }, opsi()))).message).toBe(pesanFasePanenKedua("Fase R1"));
    expect((await galat(salinFase(P, { dari_templat_id: id.tpl, ke_siklus_id: id.persiapan }, opsi()))).message).toBe(PESAN_PERSIAPAN_FASE);
    expect((await galat(salinFase(P, { dari_templat_id: id.tpl, ke_siklus_id: id.lama }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect(await faseMusim(id.s2)).toHaveLength(0);
    expect((await riwayatFase()).length).toBe(riwayat);
    expect(await bukuKiriman(P)).toBe(buku);
  });

  it("dari templat: tanda dan urutan ikut, HST fase panen dikosongkan", async () => {
    const r = await salinFase(P, { dari_templat_id: id.tpl, ke_siklus_id: id.s2 }, opsi());
    expect(r.peringatan).toEqual([]);
    expect((await faseMusim(id.s2)).map((f) => [f.nama, f.hst_mulai, f.tanda_panen, f.tanda_rambut, f.urutan])).toEqual([
      ["Fase T1", 0, false, true, 3],
      ["Fase T2", null, true, false, 7],
    ]);
  });

  it("dari musim yang sudah ditutup (membaca boleh)", async () => {
    await salinFase(P, { dari_siklus_id: id.lama, ke_siklus_id: id.s3 }, opsi());
    expect((await faseMusim(id.s3)).map((f) => [f.nama, f.tanda_panen, f.urutan])).toEqual([
      ["Fase L1", false, 1],
      ["Fase L2", true, 2],
    ]);
  });
});

describe("kunci musim (D-7) untuk semua peran, terbuka lagi sesudah tutup buku dibatalkan", () => {
  it("musim ditutup: tambah/ubah/hapus/urutkan/salin ditolak; Pengelola tetap AksesDitolak; sesudah batal boleh lagi", async () => {
    const tutup = (await A.buat(P, "atur_usaha", S.tutup_buku, {
      siklus_id: id.s2, tanggal_tutup: "2027-02-28", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]",
    })) as any;
    const potret = JSON.stringify(await faseMusim(id.s2));
    const [t1, t2] = await faseMusim(id.s2);
    expect((await galat(tambahFase(P, fase(id.s2, "Fase X", { hst_mulai: "9" }), opsi()))).message).toBe(PESAN_TERKUNCI);
    expect((await galat(ubahFase(P, { id: t1.id, nama: "Fase Y", hst_mulai: "0", tanda_panen: "", tanda_rambut: "on" }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect((await galat(hapusFase(P, { id: t1.id }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect((await galat(urutkanFase(P, { siklus_id: id.s2, ids: [t2.id, t1.id] }, opsi()))).message).toBe(PESAN_TERKUNCI);
    expect(await galat(tambahFase(G, fase(id.s2, "Fase X"), opsi()))).toBeInstanceOf(A.AksesDitolak);
    expect(JSON.stringify(await faseMusim(id.s2))).toBe(potret);
    await A.ubah(P, "atur_usaha", S.tutup_buku, tutup.id, { dibatalkan_pada: "2027-03-01T00:00:00.000Z" } as any);
    await tambahFase(P, fase(id.s2, "Fase X", { hst_mulai: "9" }), opsi());
    expect(await faseMusim(id.s2)).toHaveLength(3);
  });
});

describe("idempotensi (§8.6)", () => {
  it("kunci sama → hasil sama tanpa tulis ulang; kunci dipakai jenis lain ditolak; penolakan tidak memakan buku", async () => {
    const kc = kunci();
    const a = await tambahFase(P, fase(id.s5, "Fase I", { hst_mulai: "0" }), opsi(kc));
    expect(a.ulang).toBe(false);
    const riwayat = (await riwayatFase()).length;
    const b = await tambahFase(P, fase(id.s5, "Fase I", { hst_mulai: "0" }), opsi(kc));
    expect(b).toMatchObject({ ulang: true, id: a.id, peringatan: [] });
    expect(await faseMusim(id.s5)).toHaveLength(1);
    expect((await riwayatFase()).length).toBe(riwayat);
    expect((await galat(hapusFase(P, { id: a.id }, opsi(kc)))).message).toMatch(/sudah dipakai untuk catatan lain/);
    const buku = await bukuKiriman(P);
    await galat(tambahFase(P, fase(id.s5, "fase i"), opsi()));
    await galat(salinFase(P, { dari_templat_id: id.tpl, ke_siklus_id: id.s5 }, opsi()));
    expect(await bukuKiriman(P)).toBe(buku);
  });
});
