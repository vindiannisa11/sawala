/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Daftar Catatan (RANCANGAN §7.2 "daftar semua entri sendiri"; rancangan Tahap 2 §5, alur S4):
 * - saringan query string: bawaan, nilai tidak dikenal, rentang, alamat bolak-balik;
 * - hanya transaksi dan penjualan milik akun ini, walau baris dana operasional Pemodal terlihat di layar lain;
 * - kegiatan sendiri, atau semua orang dengan sakelar (nama pembuat tampil);
 * - saringan jenis (pribadi, belanja, kasbon, rencana), lahan, dan tanggal; batas baris dan `lebih`;
 * - ikon kunci untuk musim yang ditutup.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { alamatCatatan, entriKegiatan, muatCatatan, uraiSaringCatatan, LANGKAH_BARIS, type SaringCatatan } from "@/inti/tampil/catatan";
import { muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

const HARI = "2026-12-03";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const saring = (q: Record<string, string> = {}): SaringCatatan => uraiSaringCatatan({ tgl: "semua", ...q }, HARI);
const kunciEntri = (d: Awaited<ReturnType<typeof muatCatatan>>) => d.entri.map((e) => e.kunci);

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.kg = await b(S.satuan, { nama: "kg" });
  id.urea = await b(S.bahan, { nama: "Urea", satuan_pakai_id: id.kg });
  id.kat = await b(S.kategori, { nama: "Operasional" });
  id.sub = await b(S.sub_kategori, { nama: "Bensin", kategori_id: id.kat, jenis: "biaya_umum" });
  id.katTk = await b(S.kategori, { nama: "Tenaga Kerja", peran: "tenaga_kerja" });
  id.subTk = await b(S.sub_kategori, { nama: "Harian", kategori_id: id.katTk, jenis: "biaya_usahatani" });
  id.katKasbon = await b(S.kategori, { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" });
  id.subPribadi = await b(S.sub_kategori, { nama: "Makan", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.l1 = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.l2 = await b(S.unit, { kode: "L2", ukuran: 1000 });
  id.jk = await b(S.jenis_kegiatan, { nama: "Penyiangan" });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-06-01", akhir: "2027-05-31" });
  id.musim = await b(S.siklus, { nama: "M2", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01" });
  id.musimTutup = await b(S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-06-01" });
  await b(S.tutup_buku, { siklus_id: id.musimTutup, tanggal_tutup: "2026-09-30", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  id.bentuk = await b(S.pilihan, { daftar: "bentuk_hasil", nama: "Tongkol" });

  const tx = (kx: A.Konteks, tindakan: A.Tindakan, nilai: any) => A.buat(kx, tindakan, S.transaksi, { sumber_dana: "dana_operasional", lingkup_unit: "umum", ...nilai });
  id.tBensin = (await tx(G, "catat_belanja_dana_operasional", { tanggal: HARI, no_bukti: "TR-001", sub_kategori_id: id.sub, jumlah: 20000, uraian: "Bensin pompa", dibayar_ke: "SPBU" })).id;
  id.tPribadi = (await tx(G, "catat_belanja_pribadi", { tanggal: "2026-12-02", no_bukti: "TR-002", sub_kategori_id: id.subPribadi, jumlah: 15000 })).id;
  id.tKasbon = (await tx(G, "catat_belanja_dana_operasional", {
    tanggal: "2026-11-20", no_bukti: "TR-003", sub_kategori_id: id.subTk, status: "kasbon", lingkup_unit: "unit", unit_id: id.l1, kuantitas: 2, harga_satuan: 100000,
  })).id;
  id.tTerkunci = (await tx(G, "catat_belanja_dana_operasional", { tanggal: "2026-09-10", no_bukti: "TR-004", sub_kategori_id: id.sub, jumlah: 5000, siklus_id: id.musimTutup })).id;
  // Dana operasional yang dicatat Pemodal: terlihat oleh Pengelola di Buku, tetapi bukan entri sendiri.
  id.tPemodal = (await tx(P, "catat_belanja_dana_operasional", { tanggal: HARI, no_bukti: "TR-005", sub_kategori_id: id.sub, jumlah: 30000, uraian: "Belanja Pemodal" })).id;

  id.kSaya = (await A.buat(G, "catat_kegiatan", S.kegiatan, {
    tanggal: HARI, unit_id: id.l2, jenis_kegiatan_id: id.jk, jumlah_pekerja: 3, porsi_hok: 0.5, pekerja_harian: true, uraian: "Gulma barat",
  })).id;
  await A.buat(G, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: id.kSaya, bahan_id: id.urea, jumlah: 2.5 });
  id.kRencana = (await A.buat(G, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-06", unit_id: id.l1, uraian: "Pupuk susulan", status: "rencana" })).id;
  id.kPemodal = (await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-01", unit_id: id.l1, uraian: "Cek pompa" })).id;

  id.jSaya = (await A.buat(G, "catat_penjualan", S.penjualan, { tanggal: "2026-12-01", unit_id: id.l1, siklus_id: id.musim, bentuk_id: id.bentuk, berat_kg: 100, harga_per_kg: 3000, potongan_per_kg: 100 })).id;
  id.jPemodal = (await A.buat(P, "catat_penjualan", S.penjualan, { tanggal: "2026-12-01", unit_id: id.l1, siklus_id: id.musim, berat_kg: 50 })).id;
});

afterAll(() => u?.tutup());

describe("uraiSaringCatatan dan alamatCatatan", () => {
  it("bawaan 30 hari terakhir, semua jenis; nilai tidak dikenal kembali ke bawaan", () => {
    expect(uraiSaringCatatan({}, HARI)).toEqual({ tgl: "30", dari: "2026-11-04", sampai: null, lahan: null, jenis: "semua", semua_orang: false, n: LANGKAH_BARIS });
    expect(uraiSaringCatatan({ tgl: "kemarin", jenis: "aneh", lahan: "../x", n: "-3" }, HARI)).toMatchObject({ tgl: "30", jenis: "semua", lahan: null, n: 50 });
    expect(uraiSaringCatatan({ tgl: "hari" }, HARI)).toMatchObject({ dari: HARI, sampai: HARI });
    expect(uraiSaringCatatan({ tgl: "7" }, HARI)).toMatchObject({ dari: "2026-11-27", sampai: null });
    expect(uraiSaringCatatan({ n: "9999" }, HARI).n).toBe(500);
    expect(uraiSaringCatatan({ n: "70" }, HARI).n).toBe(100);
  });

  it("rentang: tanggal tidak sah dibuang, terbalik ditukar, kosong menjadi semua", () => {
    expect(uraiSaringCatatan({ tgl: "rentang", dari: "2026-12-05", sampai: "2026-11-01" }, HARI)).toMatchObject({ tgl: "rentang", dari: "2026-11-01", sampai: "2026-12-05" });
    expect(uraiSaringCatatan({ tgl: "rentang", dari: "2026-02-31" }, HARI)).toMatchObject({ tgl: "semua", dari: null, sampai: null });
  });

  it("alamat bolak-balik; nilai bawaan tidak ditulis; n kembali ke bawaan saat saringan lain berubah", () => {
    const s = uraiSaringCatatan({ tgl: "rentang", dari: "2026-11-01", sampai: "2026-11-30", lahan: "umum", jenis: "pribadi", orang: "semua", n: "100" }, HARI);
    const alamat = alamatCatatan("/k/u/catatan", s, { n: s.n });
    const q = Object.fromEntries(new URL(alamat, "http://x").searchParams);
    expect(uraiSaringCatatan(q, HARI)).toEqual(s);
    expect(alamatCatatan("/k/u/catatan", uraiSaringCatatan({}, HARI))).toBe("/k/u/catatan");
    expect(new URL(alamatCatatan("/k/u/catatan", s, { jenis: "semua" }), "http://x").searchParams.has("n")).toBe(false);
  });
});

describe("muatCatatan", () => {
  it("hanya entri sendiri: baris dana operasional dan kegiatan milik Pemodal tidak ikut", async () => {
    const d = await muatCatatan(G, saring());
    const kunci = kunciEntri(d);
    expect(kunci).toEqual(
      expect.arrayContaining([`transaksi:${id.tBensin}`, `transaksi:${id.tPribadi}`, `transaksi:${id.tKasbon}`, `kegiatan:${id.kSaya}`, `kegiatan:${id.kRencana}`, `penjualan:${id.jSaya}`]),
    );
    for (const lain of [id.tPemodal, id.kPemodal, id.jPemodal]) expect(kunci.some((x) => x.endsWith(lain))).toBe(false);
    expect(JSON.stringify(d)).not.toContain("Belanja Pemodal");
    // Urut tanggal turun.
    const tgl = d.entri.map((e) => e.tanggal);
    expect([...tgl].sort().reverse()).toEqual(tgl);
  });

  it("isi baris: tanda, judul, rinci, nilai, keping, kunci musim, alamat formulir", async () => {
    const d = await muatCatatan(G, saring());
    const e = (x: string) => d.entri.find((y) => y.kunci.endsWith(x))!;
    expect(e(id.tBensin)).toMatchObject({ tanda: "BLJ", judul: "Bensin pompa", lahan: "Umum", nilai: "Rp 20.000", keping: [], milik: true, terkunci: false, href: `/k/${k.usaha}/catatan/belanja/${id.tBensin}` });
    expect(e(id.tBensin).rinci).toBe("Bensin · SPBU · TR-001");
    expect(e(id.tPribadi)).toMatchObject({ tanda: "PRB", judul: "Makan", lahan: null, nilai: "Rp 15.000" });
    expect(e(id.tKasbon)).toMatchObject({ tanda: "BLJ", lahan: "L1", nilai: "Rp 200.000", keping: ["Kasbon"] });
    expect(e(id.tTerkunci).terkunci).toBe(true);
    expect(e(id.kSaya)).toMatchObject({ tanda: "KEG", judul: "Gulma barat", lahan: "L2", nilai: "1,5 HOK", nilaiSub: "3 org · harian", keping: [], oleh: null, href: `/k/${k.usaha}/catatan/kegiatan/${id.kSaya}` });
    expect(e(id.kSaya).rinci).toBe("Penyiangan · Urea 2,5 kg");
    expect(e(id.kRencana)).toMatchObject({ keping: ["Rencana"], judul: "Pupuk susulan", lahan: "L1" });
    expect(e(id.jSaya)).toMatchObject({ tanda: "JUAL", judul: "Penjualan Tongkol", lahan: "L1", nilai: "Rp 290.000", href: `/k/${k.usaha}/catatan/penjualan/${id.jSaya}` });
  });

  it("kegiatan semua orang: kegiatan Pemodal ikut dengan nama pembuatnya; transaksinya tetap tidak", async () => {
    const d = await muatCatatan(G, saring({ orang: "semua" }));
    const kp = d.entri.find((e) => e.kunci === `kegiatan:${id.kPemodal}`)!;
    expect(kp).toMatchObject({ milik: false, oleh: "Pemodal Uji" });
    expect(kunciEntri(d).some((x) => x.endsWith(id.tPemodal))).toBe(false);
  });

  it("saringan jenis", async () => {
    expect(kunciEntri(await muatCatatan(G, saring({ jenis: "pribadi" })))).toEqual([`transaksi:${id.tPribadi}`]);
    expect(kunciEntri(await muatCatatan(G, saring({ jenis: "kasbon" })))).toEqual([`transaksi:${id.tKasbon}`]);
    expect(kunciEntri(await muatCatatan(G, saring({ jenis: "rencana" })))).toEqual([`kegiatan:${id.kRencana}`]);
    expect(kunciEntri(await muatCatatan(G, saring({ jenis: "penjualan" })))).toEqual([`penjualan:${id.jSaya}`]);
    const belanja = kunciEntri(await muatCatatan(G, saring({ jenis: "belanja" })));
    expect(belanja.sort()).toEqual([`transaksi:${id.tBensin}`, `transaksi:${id.tKasbon}`, `transaksi:${id.tTerkunci}`].sort());
    const keg = kunciEntri(await muatCatatan(G, saring({ jenis: "kegiatan" })));
    expect(keg.sort()).toEqual([`kegiatan:${id.kSaya}`, `kegiatan:${id.kRencana}`].sort());
  });

  it("saringan lahan dan tanggal", async () => {
    const l1 = kunciEntri(await muatCatatan(G, saring({ lahan: id.l1 })));
    expect(l1.sort()).toEqual([`transaksi:${id.tKasbon}`, `kegiatan:${id.kRencana}`, `penjualan:${id.jSaya}`].sort());
    const umum = kunciEntri(await muatCatatan(G, saring({ lahan: "umum" })));
    expect(umum.sort()).toEqual([`transaksi:${id.tBensin}`, `transaksi:${id.tPribadi}`, `transaksi:${id.tTerkunci}`].sort());
    const hari = kunciEntri(await muatCatatan(G, uraiSaringCatatan({ tgl: "hari" }, HARI)));
    expect(hari.sort()).toEqual([`transaksi:${id.tBensin}`, `kegiatan:${id.kSaya}`].sort());
    const tigaPuluh = kunciEntri(await muatCatatan(G, uraiSaringCatatan({}, HARI)));
    expect(tigaPuluh).not.toContain(`transaksi:${id.tTerkunci}`);
  });

  it("batas baris: lebih benar bila ada baris di luar n; pilihan lahan dari data", async () => {
    const semua = await muatCatatan(G, saring());
    expect(semua.lebih).toBe(false);
    const sedikit = await muatCatatan(G, { ...saring(), n: 2 });
    expect(sedikit.entri).toHaveLength(2);
    expect(sedikit.lebih).toBe(true);
    expect(semua.lahan.map((l) => l.kode)).toEqual(["L1", "L2"]);
  });

  it("kegiatan tanpa jenis dan uraian kosong tetap berjudul 'Kegiatan'", async () => {
    const ref = { sub: new Map(), unit: new Map([[id.l1, "L1"]]), jenisKegiatan: new Map(), pilihan: new Map(), bahan: new Map(), pengguna: new Map() };
    const g = { ...(await A.ambil(G, S.kegiatan, id.kRencana))!, uraian: "   ", jenis_kegiatan_id: null };
    expect(entriKegiatan(G, g, [], ref, await muatKonteksKunci(G))).toMatchObject({ judul: "Kegiatan", lahan: "L1" });
  });

  it("Pemodal: entri Pemodal sendiri saja", async () => {
    const d = await muatCatatan(P, saring());
    expect(kunciEntri(d).sort()).toEqual([`transaksi:${id.tPemodal}`, `kegiatan:${id.kPemodal}`, `penjualan:${id.jPemodal}`].sort());
    expect(d.entri.find((e) => e.kunci.endsWith(id.jPemodal))).toMatchObject({ nilai: null, keping: ["Belum lengkap"] });
  });
});
