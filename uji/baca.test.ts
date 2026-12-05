/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Bacaan Tahap 2 (§4, §6.0; Kritik 4, 7, 8): nomor bukti, aturan siapa melihat transaksi dan lampiran, daftar
 * transaksi dengan saringan dan Σ kaki tabel, saran isian, pemeriksaan ganda, nilai terakhir, dan pilihan yang
 * dipakai di atribut kegiatan.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { dbUji } from "./bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun } from "./bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
/** Konteks Pemodal (P) dan Pengelola (G) kebun uji. */
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

/** Pengelola yang sama dengan sakelar "lihat semua transaksi" menyala (tanpa menyentuh basis data). */
const gTerbuka = () => ({ ...G, pengaturan: { ...G.pengaturan, lihat_semua_transaksi: true } }) as A.Konteks;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (kx: A.Konteks, t: A.Tindakan, tabel: any, nilai: any) => ((await A.buat(kx, t, tabel, nilai)) as any).id as string;
  id.katUpah = await b(P, "atur_usaha", S.kategori, { nama: "Upah", peran: "tenaga_kerja" });
  id.subHarian = await b(P, "atur_usaha", S.sub_kategori, { nama: "Harian", kategori_id: id.katUpah, jenis: "biaya_usahatani" });
  id.katAlat = await b(P, "atur_usaha", S.kategori, { nama: "Alat", peran: "alat" });
  id.subCangkul = await b(P, "atur_usaha", S.sub_kategori, { nama: "Cangkul", kategori_id: id.katAlat, jenis: "investasi" });
  id.unit = await b(P, "atur_usaha", S.unit, { kode: "L1", ukuran: 1000 });
  id.th = await b(P, "atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.musim = await b(P, "atur_usaha", S.siklus, { nama: "M1", tahun_usaha_id: id.th });
  id.notaCampur = await b(P, "atur_usaha", S.nota, { tanggal: "2026-12-01" });
  id.notaDo = await b(P, "atur_usaha", S.nota, { tanggal: "2026-12-02" });

  // t1: Kas Pemodal oleh Pemodal (tersembunyi dari Pengelola).
  id.t1 = await b(P, "catat_kas_pemodal", S.transaksi, {
    tanggal: "2026-12-01", no_bukti: "TR-001", sumber_dana: "kas_pemodal", sub_kategori_id: id.subHarian, lingkup_unit: "umum",
    dibayar_ke: "Pak Rahasia", uraian: "Upah rahasia", jumlah: 100000, nota_id: id.notaCampur,
  });
  // t2: dana operasional oleh Pemodal (terlihat oleh Pengelola).
  id.t2 = await b(P, "catat_kas_pemodal", S.transaksi, {
    tanggal: "2026-12-02", no_bukti: "TR-002", sumber_dana: "dana_operasional", sub_kategori_id: id.subHarian, lingkup_unit: "unit",
    unit_id: id.unit, siklus_id: id.musim, dibayar_ke: "Toko Tani", uraian: "Upah harian", jumlah: 50000, status: "kasbon", nota_id: id.notaDo,
  });
  // t3: entri Pengelola sendiri (Kas Pemodal), jumlah kosong → nilai kuantitas × harga (TX-1), DP, aset kosong.
  id.t3 = await b(G, "catat_belanja_pribadi", S.transaksi, {
    tanggal: "2026-12-03", no_bukti: "TR-003", sumber_dana: "kas_pemodal", sub_kategori_id: id.subCangkul, lingkup_unit: "belum",
    dibayar_ke: " toko tani ", uraian: "Cangkul 50% persen_bukan_pola", kuantitas: 2, harga_satuan: 7000, status: "dp", nota_id: id.notaCampur,
  });
  // t4: terhapus (nomornya tetap dihitung).
  id.t4 = await b(P, "catat_kas_pemodal", S.transaksi, {
    tanggal: "2026-12-04", no_bukti: "TR-010", sumber_dana: "kas_pemodal", dibayar_ke: "Terhapus", jumlah: 999,
  });
  await A.hapus(P, "catat_kas_pemodal", S.transaksi, id.t4);
  // t5: nomor bukan pola TR-angka.
  id.t5 = await b(P, "catat_kas_pemodal", S.transaksi, {
    tanggal: "2026-12-05", no_bukti: "LAMA-99", sumber_dana: "kas_pemodal", lingkup_unit: "umum", jumlah: 1000,
  });
});
afterAll(() => u?.tutup());

describe("nomorBuktiBerikut (K-2)", () => {
  it("angka terbesar + 1, baris terhapus ikut dihitung, nomor bukan pola diabaikan, per kebun", async () => {
    expect(await A.nomorBuktiBerikut(P)).toBe("TR-011");
    expect(await A.nomorBuktiBerikut(G)).toBe("TR-011");
    expect(await A.nomorBuktiBerikut(d.kxB)).toBe("TR-001");
  });
});

describe("aturan terlihat transaksi", () => {
  const t = (dibuat_oleh: string, sumber_dana: "kas_pemodal" | "dana_operasional") => ({ dibuat_oleh, sumber_dana });

  it("matriks: Pemodal semua; Pengelola milik sendiri dan dana operasional; sakelar membuka semua", () => {
    const pemodal = k.pemodal.id;
    const pengelola = k.pengelola.id;
    expect(A.transaksiTerlihat(P, t(pengelola, "kas_pemodal"))).toBe(true);
    expect(A.transaksiTerlihat(G, t(pemodal, "kas_pemodal"))).toBe(false);
    expect(A.transaksiTerlihat(G, t(pemodal, "dana_operasional"))).toBe(true);
    expect(A.transaksiTerlihat(G, t(pengelola, "kas_pemodal"))).toBe(true);
    expect(A.transaksiTerlihat(gTerbuka(), t(pemodal, "kas_pemodal"))).toBe(true);
  });

  it("penjualan: Pemodal, milik sendiri, atau sakelar laba dan bagi hasil", () => {
    expect(A.penjualanTerlihat(P, { dibuat_oleh: k.pengelola.id })).toBe(true);
    expect(A.penjualanTerlihat(G, { dibuat_oleh: k.pemodal.id })).toBe(false);
    expect(A.penjualanTerlihat(G, { dibuat_oleh: k.pengelola.id })).toBe(true);
    const gLaba = { ...G, pengaturan: { ...G.pengaturan, lihat_laba_bagi_hasil: true } } as A.Konteks;
    expect(A.penjualanTerlihat(gLaba, { dibuat_oleh: k.pemodal.id })).toBe(true);
  });

  it("ambilTransaksiTerlihat: null untuk yang tersembunyi, terhapus, atau milik kebun lain", async () => {
    expect((await A.ambilTransaksiTerlihat(P, id.t1))?.id).toBe(id.t1);
    expect(await A.ambilTransaksiTerlihat(G, id.t1)).toBeNull();
    expect((await A.ambilTransaksiTerlihat(G, id.t2))?.id).toBe(id.t2);
    expect((await A.ambilTransaksiTerlihat(G, id.t3))?.id).toBe(id.t3);
    expect(await A.ambilTransaksiTerlihat(P, id.t4)).toBeNull();
    expect(await A.ambilTransaksiTerlihat(d.kxB, id.t1)).toBeNull();
  });

  it("sakelar lihat semua transaksi lewat pengaturan kebun berlaku pada konteks baru", async () => {
    await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: true });
    try {
      const G2 = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
      expect((await A.ambilTransaksiTerlihat(G2, id.t1))?.id).toBe(id.t1);
      expect((await A.daftarTransaksiTerlihat(G2)).banyak).toBe(4);
    } finally {
      await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: false });
    }
    const G3 = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
    expect(await A.ambilTransaksiTerlihat(G3, id.t1)).toBeNull();
  });
});

describe("daftarTransaksiTerlihat (Kritik 4)", () => {
  const ids = (h: A.HalamanTransaksi) => h.baris.map((b) => b.id);

  it("Pemodal: semua baris hidup, terbaru dulu, Σ memakai kuantitas × harga bila jumlah kosong", async () => {
    const h = await A.daftarTransaksiTerlihat(P);
    expect(ids(h)).toEqual([id.t5, id.t3, id.t2, id.t1]);
    expect(h).toMatchObject({ banyak: 4, total_jumlah: 100000 + 50000 + 14000 + 1000, halaman: 1, per_halaman: 50 });
  });

  it("Pengelola tanpa sakelar: hanya dana operasional dan entri sendiri, Σ ikut tersaring", async () => {
    const h = await A.daftarTransaksiTerlihat(G);
    expect(ids(h)).toEqual([id.t3, id.t2]);
    expect(h.total_jumlah).toBe(64000);
    expect((await A.daftarTransaksiTerlihat(gTerbuka())).banyak).toBe(4);
  });

  it("halaman: Σ dan banyak tetap atas semua halaman", async () => {
    const h2 = await A.daftarTransaksiTerlihat(P, { per_halaman: 3, halaman: 2 });
    expect(ids(h2)).toEqual([id.t1]);
    expect(h2).toMatchObject({ banyak: 4, total_jumlah: 165000, halaman: 2, per_halaman: 3 });
    expect((await A.daftarTransaksiTerlihat(P, { per_halaman: 10_000 })).per_halaman).toBe(500);
    expect((await A.daftarTransaksiTerlihat(P, { halaman: 0 })).halaman).toBe(1);
  });

  it("setiap saringan", async () => {
    const cek = async (o: A.SaringTransaksi, harap: string[], kx = P) => expect(ids(await A.daftarTransaksiTerlihat(kx, o)), JSON.stringify(o)).toEqual(harap);
    await cek({ cari: "toko TANI" }, [id.t3, id.t2]);
    await cek({ cari: "tr-001" }, [id.t1]);
    await cek({ cari: "50%" }, [id.t3]);
    await cek({ cari: "_" }, [id.t3]);
    await cek({ cari: "rahasia" }, [], G);
    await cek({ kategori_id: id.katUpah }, [id.t2, id.t1]);
    await cek({ sub_kategori_id: id.subCangkul }, [id.t3]);
    await cek({ lahan: "umum" }, [id.t5, id.t1]);
    await cek({ lahan: "belum" }, [id.t3]);
    await cek({ lahan: id.unit }, [id.t2]);
    await cek({ musim: id.musim }, [id.t2]);
    await cek({ musim: "umum" }, [id.t5, id.t3, id.t1]);
    await cek({ sumber_dana: "dana_operasional" }, [id.t2]);
    await cek({ status: "kasbon" }, [id.t2]);
    await cek({ dari: "2026-12-02", sampai: "2026-12-03" }, [id.t3, id.t2]);
    await cek({ pembuat: k.pengelola.id }, [id.t3]);
    await cek({ nota_id: id.notaCampur }, [id.t3, id.t1]);
    await cek({ nota_id: id.notaCampur }, [id.t3], G);
    await cek({ aset_kosong: true }, [id.t3]);
    await cek({ kasbon_terbuka: true }, [id.t2]);
    await cek({ dp_tanpa_hutang: true }, [id.t3]);
    await cek({ diperiksa: "sudah" }, []);
    await cek({ diperiksa: "belum" }, [id.t5, id.t3, id.t2, id.t1]);
    await cek({ diperiksa: "semua" }, [id.t5, id.t3, id.t2, id.t1]);
    const h = await A.daftarTransaksiTerlihat(P, { kategori_id: id.katUpah });
    expect(h.total_jumlah).toBe(150000);
  });

  it("diperiksa dan DP yang sudah punya hutang berubah sesuai data", async () => {
    await A.ubah(P, "catat_kas_pemodal", S.transaksi, id.t1, { diperiksa_pada: "2026-12-04T00:00:00.000Z" });
    expect(ids(await A.daftarTransaksiTerlihat(P, { diperiksa: "sudah" }))).toEqual([id.t1]);
    const h = (await A.buat(P, "kelola_dana_hutang", S.hutang, {
      tanggal: "2026-12-03", pihak: "Toko Tani", jumlah_awal: 7000, transaksi_asal_id: id.t3,
    })) as any;
    expect(ids(await A.daftarTransaksiTerlihat(P, { dp_tanpa_hutang: true }))).toEqual([]);
    await A.hapus(P, "kelola_dana_hutang", S.hutang, h.id);
    expect(ids(await A.daftarTransaksiTerlihat(P, { dp_tanpa_hutang: true }))).toEqual([id.t3]);
  });

  it("saringan aset_id (Tahap 4 D-20): hanya baris tertaut aset itu, tetap dalam usaha konteks", async () => {
    const asetIni = ((await A.buat(P, "atur_usaha", S.aset, { nama: "Pompa uji" })) as any).id as string;
    const asetLain = ((await A.buat(d.kxA, "atur_usaha", S.aset, { nama: "Aset kebun lain" })) as any).id as string;
    expect(ids(await A.daftarTransaksiTerlihat(P, { aset_id: asetIni }))).toEqual([]);
    await A.ubah(P, "catat_kas_pemodal", S.transaksi, id.t5, { aset_id: asetIni });
    try {
      const h = await A.daftarTransaksiTerlihat(P, { aset_id: asetIni });
      expect(ids(h)).toEqual([id.t5]);
      expect(h).toMatchObject({ banyak: 1, total_jumlah: 1000 });
      // Aturan lihat tetap berlaku: t5 Kas Pemodal milik Pemodal tersembunyi dari Pengelola tanpa sakelar.
      expect(ids(await A.daftarTransaksiTerlihat(G, { aset_id: asetIni }))).toEqual([]);
      // Id aset kebun lain tidak membuka apa pun di kebun ini.
      expect(ids(await A.daftarTransaksiTerlihat(P, { aset_id: asetLain }))).toEqual([]);
    } finally {
      await A.ubah(P, "catat_kas_pemodal", S.transaksi, id.t5, { aset_id: null });
    }
  });
});

describe("lampiranTerlihat (Kritik 7)", () => {
  const lampir = async (kx: A.Konteks, pemilik_jenis: string, pemilik_id: string) =>
    ((await A.buat(kx, "atur_usaha", S.lampiran, { pemilik_jenis, pemilik_id, berkas: "x.jpg" } as any)) as any).id as string;

  it("matriks kegiatan, transaksi, nota campur, nota dana operasional, nota kosong", async () => {
    const keg = (await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "Siram" })) as any;
    const notaKosongP = (await A.buat(P, "atur_usaha", S.nota, { tanggal: "2026-12-03" })) as any;
    const notaKosongG = (await A.buat(G, "catat_belanja_pribadi", S.nota, { tanggal: "2026-12-03" })) as any;
    const l = {
      keg: await lampir(P, "kegiatan", keg.id),
      t1: await lampir(P, "transaksi", id.t1),
      t2: await lampir(P, "transaksi", id.t2),
      t3: await lampir(P, "transaksi", id.t3),
      campur: await lampir(P, "nota", id.notaCampur),
      ndo: await lampir(P, "nota", id.notaDo),
      kosongP: await lampir(P, "nota", notaKosongP.id),
      kosongG: await lampir(P, "nota", notaKosongG.id),
    };
    const harapG: Record<keyof typeof l, boolean> = {
      keg: true, t1: false, t2: true, t3: true, campur: false, ndo: true, kosongP: false, kosongG: true,
    };
    for (const [n, lid] of Object.entries(l) as [keyof typeof l, string][]) {
      expect((await A.lampiranTerlihat(P, lid))?.id, `Pemodal ${n}`).toBe(lid);
      expect((await A.lampiranTerlihat(gTerbuka(), lid))?.id, `Pengelola terbuka ${n}`).toBe(lid);
      expect(!!(await A.lampiranTerlihat(G, lid)), `Pengelola ${n}`).toBe(harapG[n]);
      expect(await A.lampiranTerlihat(d.kxB, lid), `kebun B ${n}`).toBeNull();
    }

    // Pemilik terhapus atau lampiran terhapus → null.
    await A.hapus(P, "catat_kegiatan", S.kegiatan, keg.id);
    expect(await A.lampiranTerlihat(P, l.keg)).toBeNull();
    await A.hapus(P, "atur_usaha", S.lampiran, l.t2);
    expect(await A.lampiranTerlihat(P, l.t2)).toBeNull();
    expect(await A.lampiranTerlihat(P, "tidak-ada")).toBeNull();
  });
});

describe("saran isian, transaksi serupa, terakhir dipakai", () => {
  it("saranTeks: berbeda tanpa membedakan huruf, hanya baris hidup yang terlihat, per kebun, berbatas", async () => {
    const p = (await A.saranTeks(P, "transaksi.dibayar_ke")).map((s) => s.toLowerCase()).sort();
    expect(p).toEqual(["pak rahasia", "toko tani"]);
    const g = await A.saranTeks(G, "transaksi.dibayar_ke");
    expect(g.map((s) => s.toLowerCase())).toEqual(["toko tani"]);
    expect(g.join()).not.toMatch(/Rahasia/);
    expect(await A.saranTeks(G, "transaksi.uraian")).not.toContain("Upah rahasia");
    expect(await A.saranTeks(P, "transaksi.dibayar_ke", { batas: 1 })).toHaveLength(1);
    expect(await A.saranTeks(d.kxB, "transaksi.dibayar_ke")).toEqual([]);
    await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "Semprot" });
    expect(await A.saranTeks(G, "kegiatan.uraian")).toContain("Semprot");
    expect(await A.saranTeks(G, "kegiatan.uraian")).not.toContain("Siram");
  });

  it("saranTeks penjualan.pembeli: pembeli penjualan Pemodal tersembunyi dari Pengelola tanpa sakelar laba (§6.0)", async () => {
    const bentuk = (await A.buat(P, "atur_usaha", S.pilihan, { daftar: "bentuk_hasil", nama: "Tongkol" })) as any;
    await A.buat(P, "catat_penjualan", S.penjualan, {
      tanggal: "2026-12-03", unit_id: id.unit, siklus_id: id.musim, bentuk_id: bentuk.id, pembeli: "Pembeli Rahasia",
    });
    expect(await A.saranTeks(P, "penjualan.pembeli")).toContain("Pembeli Rahasia");
    expect(await A.saranTeks(G, "penjualan.pembeli")).not.toContain("Pembeli Rahasia");
    const gLaba = { ...G, pengaturan: { ...G.pengaturan, lihat_laba_bagi_hasil: true } } as A.Konteks;
    expect(await A.saranTeks(gLaba, "penjualan.pembeli")).toContain("Pembeli Rahasia");
    expect(await A.saranTeks(d.kxB, "penjualan.pembeli")).not.toContain("Pembeli Rahasia");
  });

  it("adaTransaksiSerupa: tanggal + jumlah + penerima, kecuali baris atau nota yang sama", async () => {
    const dasar = { tanggal: "2026-12-02", jumlah: 50000, dibayar_ke: " TOKO tani" };
    expect(await A.adaTransaksiSerupa(G, dasar)).toBe(true);
    expect(await A.adaTransaksiSerupa(P, { ...dasar, kecuali_id: id.t2 })).toBe(false);
    expect(await A.adaTransaksiSerupa(P, { ...dasar, kecuali_nota_id: id.notaDo })).toBe(false);
    expect(await A.adaTransaksiSerupa(P, { ...dasar, kecuali_nota_id: id.notaCampur })).toBe(true);
    expect(await A.adaTransaksiSerupa(P, { ...dasar, jumlah: null })).toBe(false);
    expect(await A.adaTransaksiSerupa(P, { ...dasar, tanggal: "2026-12-09" })).toBe(false);
    expect(await A.adaTransaksiSerupa(P, { ...dasar, dibayar_ke: "Lain" })).toBe(false);
    expect(await A.adaTransaksiSerupa(P, { tanggal: "2026-12-04", jumlah: 999, dibayar_ke: "Terhapus" })).toBe(false);
    expect(await A.adaTransaksiSerupa(d.kxB, dasar)).toBe(false);
  });

  it("terakhirDipakai: baris hidup terakhir buatan pengguna sendiri", async () => {
    expect((await A.terakhirDipakai(G, S.transaksi))?.id).toBe(id.t3);
    expect((await A.terakhirDipakai(P, S.transaksi, eq(S.transaksi.sumber_dana, "dana_operasional")))?.id).toBe(id.t2);
    expect((await A.terakhirDipakai(P, S.transaksi))?.id).toBe(id.t5);
    expect(await A.terakhirDipakai(d.kxB, S.transaksi)).toBeNull();
  });
});

describe("pilihan yang dipakai di atribut kegiatan (K-15)", () => {
  it("tidak bisa dihapus selama dipakai kegiatan hidup; atribut rusak tidak mengganggu", async () => {
    const cerah = (await A.buat(P, "atur_usaha", S.pilihan, { daftar: "cuaca", nama: "Cerah" })) as any;
    const hujan = (await A.buat(P, "atur_usaha", S.pilihan, { daftar: "cuaca", nama: "Hujan" })) as any;
    const keg = (await A.buat(P, "catat_kegiatan", S.kegiatan, {
      tanggal: "2026-12-03", uraian: "Atribut", atribut: JSON.stringify({ cuaca: cerah.id }),
    })) as any;
    await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "Rusak", atribut: "{bukan json" });
    expect(await A.pilihanDipakaiAtribut(P, cerah.id)).toBe(true);
    expect(await A.pilihanDipakaiAtribut(d.kxB, cerah.id)).toBe(false);
    await expect(A.hapus(P, "atur_usaha", S.pilihan, cerah.id)).rejects.toThrow(/dipakai di catatan kegiatan/);
    await A.hapus(P, "atur_usaha", S.pilihan, hujan.id);
    await A.hapus(P, "catat_kegiatan", S.kegiatan, keg.id);
    expect(await A.pilihanDipakaiAtribut(P, cerah.id)).toBe(false);
    await A.hapus(P, "atur_usaha", S.pilihan, cerah.id);
  });
});

describe("nomor bukti melewati 999", () => {
  it("TR-999 lalu TR-1000; huruf kecil tetap dihitung", async () => {
    await A.buat(P, "catat_kas_pemodal", S.transaksi, { tanggal: "2026-12-06", no_bukti: "tr-999", sumber_dana: "kas_pemodal" });
    expect(await A.nomorBuktiBerikut(P)).toBe("TR-1000");
    await A.dalamTransaksi(P, async (tkx) => {
      const no = await A.nomorBuktiBerikut(tkx);
      await A.buat(tkx, "catat_kas_pemodal", S.transaksi, { tanggal: "2026-12-06", no_bukti: no, sumber_dana: "kas_pemodal" });
    });
    expect(await A.nomorBuktiBerikut(P)).toBe("TR-1001");
  });
});

// Rancangan Tahap 3 §2, D-9, D-17. Baris baru bertanggal 2027 dan blok ini di akhir berkas, sehingga uji di atas
// (yang menegaskan daftar id persis) tidak terpengaruh.
describe("saringan Tahap 3: pembuat_peran, diperiksa_oleh/sejak, tanpa_sub, belum_lengkap", () => {
  const DARI = "2027-01-01";
  const ids = (h: A.HalamanTransaksi) => h.baris.map((b) => b.id);
  const cek = async (o: A.SaringTransaksi, harap: string[], kx = P) =>
    expect(ids(await A.daftarTransaksiTerlihat(kx, { dari: DARI, ...o })), JSON.stringify(o)).toEqual(harap);
  const b = async (kx: A.Konteks, t: A.Tindakan, nilai: Record<string, unknown>) =>
    ((await A.buat(kx, t, S.transaksi, nilai as any)) as any).id as string;
  let mantan: { id: string };

  beforeAll(async () => {
    // Mantan Pengelola: masuk lewat undangan, mencatat, lalu dikeluarkan (anggota.aktif = false).
    const und = await A.buatUndanganAnggota(P, { peran: "pengelola" });
    const sesi = await A.terimaUndanganAkunBaru(u.db, und.token, {
      nama: "Mantan Pengelola", pengenal: "mantan.pengelola@contoh.test", sandi: "sandi-rahasia-3",
    });
    mantan = (await A.penggunaDariToken(u.db, sesi.token))!;
    const kxMantan = await A.konteksUsaha(u.db, mantan as any, k.usaha);
    id.tMantan = await b(kxMantan, "catat_belanja_dana_operasional", {
      tanggal: "2027-01-02", no_bukti: "F0-1", sumber_dana: "dana_operasional", sub_kategori_id: id.subHarian, lingkup_unit: "umum", jumlah: 20_000,
    });
    const [a] = await u.db
      .select({ id: S.anggota.id })
      .from(S.anggota)
      .where(and(eq(S.anggota.usaha_id, k.usaha), eq(S.anggota.pengguna_id, mantan.id)));
    await A.keluarkanAnggota(P, a.id);

    // Pengelola aktif: kuantitas tanpa satuan (belum lengkap: satuan).
    id.tG = await b(G, "catat_belanja_pribadi", {
      tanggal: "2027-01-03", no_bukti: "F0-2", sumber_dana: "kas_pemodal", sub_kategori_id: id.subCangkul, lingkup_unit: "umum",
      jumlah: null, kuantitas: 2, harga_satuan: 5_000, satuan_id: null,
    });
    // Pemodal: tanpa sub kategori; lahan belum ditentukan; jumlah belum diketahui.
    id.tP = await b(P, "catat_kas_pemodal", { tanggal: "2027-01-04", no_bukti: "F0-3", sumber_dana: "kas_pemodal", lingkup_unit: "umum", jumlah: 1_000 });
    id.tQ = await b(P, "catat_kas_pemodal", {
      tanggal: "2027-01-05", no_bukti: "F0-4", sumber_dana: "kas_pemodal", sub_kategori_id: id.subHarian, lingkup_unit: "belum", jumlah: 1_000,
    });
    id.tR = await b(P, "catat_kas_pemodal", {
      tanggal: "2027-01-06", no_bukti: "F0-5", sumber_dana: "kas_pemodal", sub_kategori_id: id.subHarian, lingkup_unit: "umum", jumlah: null,
    });
  });

  it("pembuat_peran: hanya akun berperan Pengelola di kebun ini, termasuk mantan Pengelola; baris Pemodal tidak", async () => {
    await cek({ pembuat_peran: "pengelola" }, [id.tG, id.tMantan]);
    const semua = ids(await A.daftarTransaksiTerlihat(P, { pembuat_peran: "pengelola", per_halaman: 500 }));
    expect(semua).toContain(id.t3);
    for (const x of [id.t1, id.t2, id.t5, id.tP, id.tQ, id.tR]) expect(semua).not.toContain(x);
    // Aturan terlihat tetap berlaku: Pengelola tanpa sakelar melihat entri sendiri dan dana operasional saja.
    await cek({ pembuat_peran: "pengelola" }, [id.tG, id.tMantan], G);
    // Kebun lain tidak melihat apa pun dari kebun ini.
    expect(ids(await A.daftarTransaksiTerlihat(d.kxB, { pembuat_peran: "pengelola" }))).toEqual([]);
  });

  it("diperiksa_oleh dan diperiksa_sejak (panel Entri baru D-9)", async () => {
    await A.ubah(P, "catat_kas_pemodal", S.transaksi, id.tG, { diperiksa_pada: "2027-01-05T10:00:00.000Z", diperiksa_oleh: k.pemodal.id });
    await A.ubah(P, "catat_kas_pemodal", S.transaksi, id.tMantan, { diperiksa_pada: "2027-01-04T10:00:00.000Z", diperiksa_oleh: mantan.id });
    await cek({ diperiksa: "sudah", diperiksa_oleh: k.pemodal.id }, [id.tG]);
    await cek({ diperiksa_oleh: mantan.id }, [id.tMantan]);
    await cek({ diperiksa_sejak: "2027-01-05T00:00:00.000Z" }, [id.tG]);
    await cek({ diperiksa_sejak: "2027-01-04T00:00:00.000Z" }, [id.tG, id.tMantan]);
    await cek({ diperiksa_oleh: k.pemodal.id, diperiksa_sejak: "2027-01-06T00:00:00.000Z" }, []);
    await cek({ pembuat_peran: "pengelola", diperiksa: "belum" }, []);
    await cek({ pembuat_peran: "pengelola", diperiksa: "sudah", diperiksa_oleh: k.pemodal.id, diperiksa_sejak: "2027-01-05T00:00:00.000Z" }, [id.tG]);
  });

  it("tanpa_sub", async () => {
    await cek({ tanpa_sub: true }, [id.tP]);
    const semua = ids(await A.daftarTransaksiTerlihat(P, { tanpa_sub: true, per_halaman: 500 }));
    expect(semua).toContain(id.t5);
    expect(semua).not.toContain(id.t1);
  });

  it("belum_lengkap: tiap alasan, dan banyaknya = SR-10 nilai (Sawala) pada kebun yang sama", async () => {
    await cek({ belum_lengkap: true }, [id.tR, id.tQ, id.tP, id.tG]);
    const h = await A.daftarTransaksiTerlihat(P, { belum_lengkap: true, per_halaman: 500 });
    const hasil = await A.hitungUsaha(P, { hariIni: "2027-01-10" });
    const sr10 = hasil.inti.sorotan.sorotan.find((s) => s.kode === "SR-10")!;
    expect(h.banyak).toBeGreaterThan(4);
    expect(h.banyak).toBe(sr10.nilai);
    expect([...ids(h)].sort()).toEqual([...sr10.rincian].sort());
  });

  it("jenis: Σ per jenis = TX-3 mesin (ubin KA-4 Biaya umum), tanpa sub kategori tidak ikut, per kebun", async () => {
    const hasil = await A.hitungUsaha(P, { hariIni: "2027-01-10" });
    let banyakBerjenis = 0;
    for (const j of S.JENIS_AKUNTANSI) {
      const h = await A.daftarTransaksiTerlihat(P, { jenis: j, per_halaman: 500 });
      expect(h.total_jumlah, j).toBeCloseTo(hasil.inti.transaksi.per_jenis[j], 6);
      expect(ids(h), j).not.toContain(id.tP);
      banyakBerjenis += h.banyak;
    }
    const tanpaSub = (await A.daftarTransaksiTerlihat(P, { tanpa_sub: true, per_halaman: 500 })).banyak;
    expect(banyakBerjenis + tanpaSub).toBe((await A.daftarTransaksiTerlihat(P, { per_halaman: 500 })).banyak);
    expect(ids(await A.daftarTransaksiTerlihat(d.kxB, { jenis: "biaya_umum" }))).toEqual([]);
  });
});

// Temuan tinjauan Tahap 3: panel Entri baru butuh urutan menurut saat dicatat di SQL, bukan tanggal transaksi.
describe("urut: \"dicatat\" (panel Entri baru D-9)", () => {
  it("catatan susulan bertanggal lama yang dicatat belakangan: pertama bila urut dicatat, terakhir bila bawaan", async () => {
    const baris = (tanggal: string, no: string) =>
      A.buat(P, "catat_kas_pemodal", S.transaksi, {
        tanggal, no_bukti: no, sumber_dana: "kas_pemodal", sub_kategori_id: id.subHarian, lingkup_unit: "umum", jumlah: 1_000,
      } as any).then((r: any) => r.id as string);
    const baru = await baris("2028-02-02", "UR-1");
    const susulan = await baris("2028-01-01", "UR-2");
    const o = { dari: "2028-01-01" } as const;
    expect((await A.daftarTransaksiTerlihat(P, o)).baris.map((b) => b.id)).toEqual([baru, susulan]);
    expect((await A.daftarTransaksiTerlihat(P, { ...o, urut: "dicatat" })).baris.map((b) => b.id)).toEqual([susulan, baru]);
    // Batas per halaman berlaku sesudah urutan: satu baris teratas = yang terakhir dicatat.
    expect((await A.daftarTransaksiTerlihat(P, { ...o, urut: "dicatat", per_halaman: 1 })).baris.map((b) => b.id)).toEqual([susulan]);
  });
});
