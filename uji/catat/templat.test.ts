/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perintah templat timeline (rancangan Tahap 5 §4.2, §8.4): tambah/ubah dengan parameter, nama unik, arsip, gandakan,
 * hapus beruntun, baris templat, dan aturan fase templat. Nama sintetis.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import {
  arsipkanTemplat,
  buatTemplat,
  gandakanTemplat,
  hapusBarisTemplat,
  hapusFaseTemplat,
  hapusTemplat,
  simpanBarisTemplat,
  simpanFaseTemplat,
  simpanTemplat,
  ubahTemplat,
  JENIS_TEMPLAT_BUAT,
  JENIS_TEMPLAT_UBAH,
} from "@/modul/tanaman/catat/templat";
import {
  PERINGATAN_FASE_PANEN_HST,
  PESAN_DOSIS_TANPA_BAHAN,
  PESAN_FASE_PANEN_DAN_RAMBUT,
  PESAN_FASE_PANEN_GANDA,
  PESAN_FASE_RAMBUT_GANDA,
  PESAN_HST_WAJIB,
  PESAN_PINDAH_TEMPLAT,
  PESAN_TEMPLAT_TIDAK_ADA,
  pesanFaseHstKembar,
  pesanFaseTemplatDipakai,
  pesanFaseTemplatKembar,
  pesanTemplatKembar,
} from "@/modul/tanaman/catat/teks-timeline";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun } from "../bantu/kebun";

let urut = 0x9000;
const kunci = () => (++urut).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let P: A.Konteks;
let G: A.Konteks;
let B: A.Konteks;
const id: Record<string, string> = {};

beforeAll(async () => {
  u = await dbUji();
  const k = await siapkanKebunKosong(u.db);
  B = (await siapkanDuaKebun(u.db)).kxB;
  P = k.kxPemodal;
  G = k.kxPengelola;
  id.kg = ((await A.buat(P, "atur_usaha", S.satuan, { nama: "kg" })) as any).id;
  id.alfa = ((await A.buat(P, "atur_usaha", S.bahan, { nama: "Alfa", satuan_pakai_id: id.kg })) as any).id;
});
afterAll(() => u?.tutup());

const daftarFase = (templat_id: string) => A.daftar(P, T.templat_fase, { saring: eq(T.templat_fase.templat_id, templat_id) });
const daftarBaris = (templat_id: string) => A.daftar(P, T.templat_timeline_baris, { saring: eq(T.templat_timeline_baris.templat_id, templat_id) });

describe("templat", () => {
  it("hanya Pemodal; tambah dengan parameter; pasangan terbalik ditolak; nama unik tanpa beda huruf besar", async () => {
    await expect(simpanTemplat(G, { nama: "Templat A" })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(simpanTemplat(P, { nama: "Templat A", umur_panen_awal_hst: "60", umur_panen_akhir_hst: "50" })).rejects.toThrow(/Umur panen akhir/);
    await expect(simpanTemplat(P, { nama: "A" })).rejects.toThrow(/paling sedikit 2/);
    const h = await buatTemplat(P, { nama: "  Templat   A ", komoditas: "Uji", umur_panen_awal_hst: "50", umur_panen_akhir_hst: "60" }, { kunci: kunci() });
    id.t = h.id;
    expect(await A.ambil(P, T.templat_timeline, h.id)).toMatchObject({ nama: "Templat A", umur_panen_awal_hst: 50, diarsipkan: false });
    await expect(simpanTemplat(P, { nama: "templat a" })).rejects.toThrow(pesanTemplatKembar("templat a"));
    await expect(buatTemplat(P, { id: id.t, nama: "X1" })).rejects.toThrow(A.GalatData);
    await expect(ubahTemplat(P, { nama: "X1" })).rejects.toThrow(A.GalatData);
    expect([JENIS_TEMPLAT_BUAT, JENIS_TEMPLAT_UBAH]).toEqual(["templat_buat", "templat_ubah"]);
  });

  it("ubah: nama sendiri boleh, kolom yang dikosongkan menjadi kosong; tanpa perubahan tidak menulis riwayat", async () => {
    await ubahTemplat(P, { id: id.t, nama: "Templat A", komoditas: "", umur_panen_awal_hst: "50", umur_panen_akhir_hst: "60" });
    expect(await A.ambil(P, T.templat_timeline, id.t)).toMatchObject({ komoditas: null });
    const riwayat = async () => (await A.riwayatUsaha(P, { tabel: "templat_timeline" })).length;
    const sebelum = await riwayat();
    await ubahTemplat(P, { id: id.t, nama: "Templat A", umur_panen_awal_hst: "50", umur_panen_akhir_hst: "60" });
    expect(await riwayat()).toBe(sebelum);
    await expect(ubahTemplat(B, { id: id.t, nama: "Curian" })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("fase templat: nama kembar, panen ganda, rambut ganda, panen+rambut, HST mulai kembar; panen tanpa HST + peringatan", async () => {
    const f = (o: Record<string, unknown>) => simpanFaseTemplat(P, { templat_id: id.t, nama: "Tunas", hst_mulai: "0", ...o });
    id.fTunas = (await f({})).id;
    await expect(f({ nama: "tunas" })).rejects.toThrow(pesanFaseTemplatKembar("tunas"));
    await expect(f({ nama: "Kuncup" })).rejects.toThrow(pesanFaseHstKembar("Tunas"));
    const panen = await f({ nama: "Petik", hst_mulai: "40", tanda_panen: "on" });
    expect(panen.peringatan).toEqual([{ kode: "W-FASE-PANEN-HST", pesan: PERINGATAN_FASE_PANEN_HST }]);
    id.fPetik = panen.id;
    expect((await A.ambil(P, T.templat_fase, panen.id))!.hst_mulai).toBeNull();
    await expect(f({ nama: "Petik 2", hst_mulai: "", tanda_panen: "on" })).rejects.toThrow(PESAN_FASE_PANEN_GANDA);
    await expect(f({ nama: "Rambut", hst_mulai: "30", tanda_panen: "on", tanda_rambut: "on" })).rejects.toThrow(PESAN_FASE_PANEN_DAN_RAMBUT);
    await f({ nama: "Rambut", hst_mulai: "30", tanda_rambut: "on" });
    await expect(f({ nama: "Rambut 2", hst_mulai: "31", tanda_rambut: "on" })).rejects.toThrow(PESAN_FASE_RAMBUT_GANDA);
    await expect(simpanFaseTemplat(P, { templat_id: id.t, nama: "Jauh", hst_mulai: "3651" })).rejects.toThrow(A.GalatData);
  });

  it("baris templat: HST wajib kecuali fase panen; dosis tanpa bahan; tidak bisa pindah templat; urutan max + 1", async () => {
    const r = (o: Record<string, unknown>) => simpanBarisTemplat(P, { templat_id: id.t, hst: "3", kegiatan: "Siram", fase_nama: "Tunas", ...o });
    await expect(r({ hst: "" })).rejects.toThrow(PESAN_HST_WAJIB);
    await expect(r({ dosis_per_1000: "1" })).rejects.toThrow(PESAN_DOSIS_TANPA_BAHAN);
    id.b1 = (await r({ bahan_id: id.alfa, dosis_per_1000: "2", sumber: "Catatan lapangan" }, )).id;
    id.b2 = (await r({ hst: "", fase_nama: "petik", kegiatan: "Petik" })).id;
    expect((await daftarBaris(id.t)).map((x) => x.urutan).sort()).toEqual([1, 2]);
    const lain = await simpanTemplat(P, { nama: "Templat Lain" });
    await expect(r({ id: id.b1, templat_id: lain.id })).rejects.toThrow(PESAN_PINDAH_TEMPLAT);
    await expect(r({ templat_id: "tidak-ada" })).rejects.toThrow(PESAN_TEMPLAT_TIDAK_ADA);
    id.tLain = lain.id;
  });

  it("ganti nama fase ikut mengganti baris; fase yang dipakai baris tidak bisa dihapus", async () => {
    await simpanFaseTemplat(P, { id: id.fTunas, templat_id: id.t, nama: "Tunas Muda", hst_mulai: "0" });
    expect((await A.ambil(P, T.templat_timeline_baris, id.b1))!.fase_nama).toBe("Tunas Muda");
    await expect(hapusFaseTemplat(P, { id: id.fTunas })).rejects.toThrow(pesanFaseTemplatDipakai(1));
    await expect(simpanFaseTemplat(P, { id: id.fTunas, templat_id: id.tLain, nama: "X", hst_mulai: "0" })).rejects.toThrow(PESAN_PINDAH_TEMPLAT);
  });

  it("arsip dan pulihkan; gandakan membawa fase dan baris tanpa kode asal", async () => {
    await arsipkanTemplat(P, { id: id.t, diarsipkan: "on" }, { kunci: kunci() });
    expect((await A.ambil(P, T.templat_timeline, id.t))!.diarsipkan).toBe(true);
    await arsipkanTemplat(P, { id: id.t });
    expect((await A.ambil(P, T.templat_timeline, id.t))!.diarsipkan).toBe(false);
    const g = await gandakanTemplat(P, { id: id.t }, { kunci: kunci() });
    expect(await A.ambil(P, T.templat_timeline, g.id)).toMatchObject({ nama: "Templat A (salinan)", kode_asal: null, umur_panen_awal_hst: 50 });
    expect((await daftarFase(g.id)).map((f) => f.nama).sort()).toEqual((await daftarFase(id.t)).map((f) => f.nama).sort());
    expect(await daftarBaris(g.id)).toHaveLength(2);
    await expect(gandakanTemplat(P, { id: id.t })).rejects.toThrow(/sudah ada/);
    id.tSalin = g.id;
  });

  it("hapus baris; hapus templat beruntun (baris dan fase dulu) dalam satu kiriman", async () => {
    await hapusBarisTemplat(P, { id: id.b2 });
    expect(await daftarBaris(id.t)).toHaveLength(1);
    await hapusTemplat(P, { id: id.t }, { kunci: kunci() });
    expect(await A.ambil(P, T.templat_timeline, id.t)).toBeNull();
    expect(await daftarBaris(id.t)).toEqual([]);
    expect(await daftarFase(id.t)).toEqual([]);
    // Salinannya tetap utuh.
    expect(await daftarBaris(id.tSalin)).toHaveLength(2);
    await expect(hapusTemplat(P, { id: id.t })).rejects.toBeInstanceOf(A.TidakDitemukan);
  });
});
