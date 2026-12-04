/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tambah baru dari formulir catat (rancangan Tahap 2 §3.4 `tambahDaftarLapangan`; RANCANGAN §7.3 akhir, §3.2; alur
 * C10, U-5): whitelist kolom per jenis, batas Pengelola (tanpa tanda HOK, stok awal hanya 0), pilihan hanya untuk
 * daftar yang dinyatakan modul, rujukan aktif kebun ini, nama kembar, urutan, kiriman sekali tulis, dan isolasi kebun.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { tambahDaftarLapangan, JENIS_KIRIM_DAFTAR } from "@/inti/catat/daftar/daftar";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun } from "../bantu/kebun";

const HARI = "2026-12-03";
const opsi = (kunci?: string) => ({ hariIni: HARI, ...(kunci ? { kunci } : {}) });

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nKunci = 0;
const kunciBaru = () => (++nKunci).toString(16).padStart(32, "a");

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.kg = await b(S.satuan, { nama: "kg", urutan: 5 });
  id.sak = await b(S.satuan, { nama: "sak", urutan: 2 });
  id.satMati = await b(S.satuan, { nama: "ons", aktif: false });
  id.kat = await b(S.kategori, { nama: "Upah", peran: "tenaga_kerja" });
  id.sub = await b(S.sub_kategori, { nama: "Harian", kategori_id: id.kat, jenis: "biaya_usahatani" });
  id.subMati = await b(S.sub_kategori, { nama: "Borongan", kategori_id: id.kat, jenis: "biaya_usahatani", aktif: false });
  id.bahanMati = await b(S.bahan, { nama: "Pupuk Lama", satuan_pakai_id: id.kg, aktif: false });
});
afterAll(() => u?.tutup());

describe("tambahDaftarLapangan", () => {
  it("Pengelola menambah bahan dari FormData: kolom di-whitelist, stok awal 0, urutan di akhir; bisa langsung dipakai kegiatan", async () => {
    const fd = new FormData();
    fd.set("jenis", "bahan");
    fd.set("nama", "  Pupuk   Daun ");
    fd.set("satuan_pakai_id", id.kg);
    fd.set("kemasan_beli_id", id.sak);
    fd.set("isi_per_kemasan", "25");
    fd.set("batas_menipis", "2,5");
    fd.set("dibuat_oleh", P.pengguna.id); // dibuang
    fd.set("aktif", "false"); // dibuang
    const r = await tambahDaftarLapangan(G, uraiFormData(fd), opsi());
    expect(r).toMatchObject({ jenis: "bahan", label: "Pupuk Daun", ulang: false, peringatan: [] });
    expect(r.ids).toEqual({ bahan: r.id });
    const baris = (await A.ambil(G, S.bahan, r.id))!;
    expect(baris).toMatchObject({
      nama: "Pupuk Daun",
      satuan_pakai_id: id.kg,
      kemasan_beli_id: id.sak,
      isi_per_kemasan: 25,
      batas_menipis: 2.5,
      stok_awal: 0,
      aktif: true,
      dibuat_oleh: G.pengguna.id,
    });
    const semua = await A.daftar(G, S.bahan);
    expect(baris.urutan).toBe(Math.max(...semua.filter((x) => x.id !== r.id).map((x) => x.urutan)) + 1);
    const keg = await catatKegiatan(G, { tanggal: HARI, bahan: [{ bahan_id: r.id, jumlah: 1 }] }, opsi());
    expect(keg.id).toBeTruthy();
  });

  it("Pengelola: tanda HOK dan stok awal ≠ 0 ditolak (AksesDitolak); Pemodal boleh", async () => {
    await expect(tambahDaftarLapangan(G, { jenis: "satuan", nama: "HOK2", tanda_hok: "on" }, opsi())).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(tambahDaftarLapangan(G, { jenis: "bahan", nama: "Kapur Baru", satuan_pakai_id: id.kg, stok_awal: "3" }, opsi())).rejects.toThrow(
      /Stok awal hanya bisa diisi Pemodal/,
    );
    const s0 = await tambahDaftarLapangan(G, { jenis: "bahan", nama: "Kapur Nol", satuan_pakai_id: id.kg, stok_awal: "0" }, opsi());
    expect((await A.ambil(G, S.bahan, s0.id))!.stok_awal).toBe(0);
    const sat = await tambahDaftarLapangan(G, { jenis: "satuan", nama: "ikat" }, opsi());
    expect((await A.ambil(G, S.satuan, sat.id))!.tanda_hok).toBe(false);

    const hok = await tambahDaftarLapangan(P, { jenis: "satuan", nama: "HOK", tanda_hok: "on" }, opsi());
    expect((await A.ambil(P, S.satuan, hok.id))!.tanda_hok).toBe(true);
    const stok = await tambahDaftarLapangan(P, { jenis: "bahan", nama: "Kapur Stok", satuan_pakai_id: id.kg, stok_awal: "3" }, opsi());
    expect((await A.ambil(P, S.bahan, stok.id))!.stok_awal).toBe(3);
  });

  it("jenis kegiatan dengan sub kategori upah aktif; sub nonaktif atau kebun lain ditolak", async () => {
    const r = await tambahDaftarLapangan(G, { jenis: "jenis_kegiatan", nama: "Penyiangan", sub_kategori_upah_id: id.sub, tanda_olah_lahan: "on" }, opsi());
    expect(await A.ambil(G, S.jenis_kegiatan, r.id)).toMatchObject({ nama: "Penyiangan", sub_kategori_upah_id: id.sub, tanda_olah_lahan: false });
    await expect(tambahDaftarLapangan(G, { jenis: "jenis_kegiatan", nama: "X", sub_kategori_upah_id: id.subMati }, opsi())).rejects.toThrow(/nonaktif/);
    const [subA] = await A.daftar(d.kxA, S.sub_kategori);
    await expect(tambahDaftarLapangan(G, { jenis: "jenis_kegiatan", nama: "Y", sub_kategori_upah_id: subA.id }, opsi())).rejects.toThrow(
      /tidak ditemukan di kebun ini/,
    );
  });

  it("pilihan hanya untuk daftar yang dinyatakan modul; Pengelola boleh menambah", async () => {
    const r = await tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "cuaca", nama: "Mendung" }, opsi());
    expect(await A.ambil(G, S.pilihan, r.id)).toMatchObject({ daftar: "cuaca", nama: "Mendung", aktif: true });
    const bh = await tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "bentuk_hasil", nama: "Tongkol" }, opsi());
    expect(bh.jenis).toBe("pilihan");
    await expect(tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "warna", nama: "Merah" }, opsi())).rejects.toThrow(/Daftar pilihan tidak dikenal/);
    await expect(tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "Cuaca X", nama: "Merah" }, opsi())).rejects.toThrow(/Daftar pilihan tidak sah/);
  });

  it("bentuk isian dan rujukan: jenis tak dikenal, nama kosong, satuan nonaktif atau kebun lain, isi kemasan 0", async () => {
    await expect(tambahDaftarLapangan(G, { jenis: "kategori", nama: "X" }, opsi())).rejects.toThrow(/Jenis daftar tidak sah/);
    await expect(tambahDaftarLapangan(G, { nama: "X" }, opsi())).rejects.toThrow(/Jenis daftar tidak sah/);
    await expect(tambahDaftarLapangan(G, { jenis: "satuan", nama: "  " }, opsi())).rejects.toThrow(/wajib diisi/);
    await expect(tambahDaftarLapangan(G, { jenis: "bahan", nama: "Z" }, opsi())).rejects.toThrow(/satuan pakai/);
    await expect(tambahDaftarLapangan(G, { jenis: "bahan", nama: "Z", satuan_pakai_id: id.satMati }, opsi())).rejects.toThrow(/Satuan pakai sudah nonaktif/);
    const [satA] = await A.daftar(d.kxA, S.satuan);
    await expect(tambahDaftarLapangan(G, { jenis: "bahan", nama: "Z", satuan_pakai_id: satA.id }, opsi())).rejects.toThrow(/tidak ditemukan di kebun ini/);
    await expect(tambahDaftarLapangan(G, { jenis: "bahan", nama: "Z", satuan_pakai_id: id.kg, kemasan_beli_id: satA.id }, opsi())).rejects.toThrow(
      /Kemasan beli tidak ditemukan/,
    );
    await expect(tambahDaftarLapangan(G, { jenis: "bahan", nama: "Z", satuan_pakai_id: id.kg, isi_per_kemasan: "0" }, opsi())).rejects.toThrow(/lebih dari 0/);
  });

  it("nama yang sudah ada (tanpa beda huruf/spasi) mengembalikan baris lama; nama nonaktif ditolak", async () => {
    const ada = await tambahDaftarLapangan(G, { jenis: "satuan", nama: " KG " }, opsi());
    expect(ada).toMatchObject({ id: id.kg, label: "kg", ulang: false });
    expect(ada.peringatan.map((p) => p.kode)).toEqual(["W-SUDAH-ADA"]);
    expect((await A.daftar(G, S.satuan, { saring: eq(S.satuan.nama, " KG ") })).length).toBe(0);
    await expect(tambahDaftarLapangan(G, { jenis: "bahan", nama: "pupuk lama", satuan_pakai_id: id.kg }, opsi())).rejects.toThrow(/nonaktif/);
    // Pilihan: nama sama di daftar lain bukan kembar.
    const a = await tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "cuaca", nama: "Sama" }, opsi());
    const b = await tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "bentuk_hasil", nama: "Sama" }, opsi());
    expect(a.id).not.toBe(b.id);
  });

  it("kunci sama dua kali → satu baris dan label yang sama; Promise.all juga satu baris", async () => {
    const kunci = kunciBaru();
    const r1 = await tambahDaftarLapangan(G, { jenis: "satuan", nama: "tangkai" }, opsi(kunci));
    const r2 = await tambahDaftarLapangan(G, { jenis: "satuan", nama: "tangkai" }, opsi(kunci));
    expect(r2).toMatchObject({ id: r1.id, label: "tangkai", jenis: "satuan", ulang: true, peringatan: [] });
    expect((await A.hasilKiriman(G, kunci))?.jenis).toBe(JENIS_KIRIM_DAFTAR);

    const k2 = kunciBaru();
    const [a, b] = await Promise.all([
      tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "cuaca", nama: "Panas" }, opsi(k2)),
      tambahDaftarLapangan(G, { jenis: "pilihan", daftar: "cuaca", nama: "Panas" }, opsi(k2)),
    ]);
    expect(a.id).toBe(b.id);
    expect(await A.daftar(G, S.pilihan, { saring: eq(S.pilihan.nama, "Panas") })).toHaveLength(1);
  });

  it("isolasi kebun: kebun B menambah ke kebunnya sendiri; kunci yang sama di kebun lain terpisah", async () => {
    const kunci = kunciBaru();
    const a = await tambahDaftarLapangan(G, { jenis: "satuan", nama: "batang" }, opsi(kunci));
    const b = await tambahDaftarLapangan(d.kxB, { jenis: "satuan", nama: "batang" }, opsi(kunci));
    expect(a.id).not.toBe(b.id);
    expect(b.ulang).toBe(false);
    expect(await A.ambil(d.kxB, S.satuan, a.id)).toBeNull();
    expect(await A.ambil(G, S.satuan, b.id)).toBeNull();
  });
});
