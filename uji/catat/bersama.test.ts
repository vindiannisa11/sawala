/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Bagian bersama perintah catat Tahap 2 (§3.3, Kritik 9, 10; K-7): pemeriksa transaksi dan hutang, Tindakan dari isi,
 * kunci musim dengan baris tutup_buku buatan, syarat entri, urai FormData, urai angka, potongan zod, dan peringatan.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { periksaTransaksi } from "@/inti/catat/bersama/transaksi";
import { periksaHutang } from "@/inti/catat/bersama/hutang";
import { SkemaHutang } from "@/inti/catat/hutang/skema";
import { tindakanTransaksi, tindakanUbahTransaksi } from "@/inti/catat/bersama/tindakan";
import { alasanTerkunci, muatKonteksKunci, KONTEKS_KUNCI_KOSONG, PESAN_TERKUNCI, type KonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { syaratEntri, bolehUbahEntri, PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import { uraiFormData, zRupiah, zRupiahWajib, zDesimal, zBulat, zBool, zTanggal, zTeks, zTeksWajib, pesanGalatZod } from "@/inti/catat/bersama/form";
import { peringatanTanggal, peringatanGanda, peringatanTalangan, peringatanJatah, gabungPeringatan } from "@/inti/catat/bersama/peringatan";
import { uraiRupiah, uraiDesimal, formatRupiah, formatAngka } from "@/inti/angka";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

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
  id.katUpah = await b(S.kategori, { nama: "Upah", peran: "tenaga_kerja" });
  id.katAlat = await b(S.kategori, { nama: "Alat", peran: "alat" });
  id.katSewa = await b(S.kategori, { nama: "Sewa", peran: "sewa" });
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katKasbon = await b(S.kategori, { nama: "Kasbon", peran: "kasbon_pengelola" });
  id.subUpah = await b(S.sub_kategori, { nama: "Harian", kategori_id: id.katUpah, jenis: "biaya_usahatani" });
  id.subAlat = await b(S.sub_kategori, { nama: "Cangkul", kategori_id: id.katAlat, jenis: "investasi" });
  id.subSewa = await b(S.sub_kategori, { nama: "Sewa Lahan", kategori_id: id.katSewa, jenis: "biaya_umum" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subLama = await b(S.sub_kategori, { nama: "Pupuk Lama", kategori_id: id.katSaprodi, jenis: "biaya_usahatani", aktif: false });
  id.subPribadi = await b(S.sub_kategori, { nama: "Pribadi", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.kg = await b(S.satuan, { nama: "kg" });
  id.karung = await b(S.satuan, { nama: "karung" });
  id.hok = await b(S.satuan, { nama: "HOK", tanda_hok: true });
  id.urea = await b(S.bahan, { nama: "Urea", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung });
  id.kapur = await b(S.bahan, { nama: "Kapur", satuan_pakai_id: id.kg });
  id.aset = await b(S.aset, { nama: "Traktor" });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.unitMati = await b(S.unit, { kode: "L2", ukuran: 500, aktif: false });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.musim = await b(S.siklus, { nama: "M2", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01" });
  id.musimTutup = await b(S.siklus, {
    nama: "M0", tahun_usaha_id: id.th, jenis: "produksi", status: "ditutup", tanggal_buka: "2026-06-01", tanggal_tutup: "2026-08-31",
  });
  // Musim dengan tutup buku berlaku (status belum "ditutup": tutup buku saja sudah mengunci).
  id.musimTb = await b(S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-09-01" });
  // Musim dengan tutup buku yang sudah dibatalkan (tidak mengunci).
  id.musimBatal = await b(S.siklus, { nama: "MB", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-01-01" });
});
afterAll(() => u?.tutup());

const dasar = { tanggal: "2026-12-03", sumber_dana: "dana_operasional" as const };

describe("periksaTransaksi (§3.3)", () => {
  it("tanggal dan sumber dana wajib; angka ≥ 0; rupiah bulat, banyaknya boleh desimal", async () => {
    await expect(periksaTransaksi(G, { ...dasar, tanggal: "2026-02-30", jumlah: 1 })).rejects.toThrow(/Tanggal/);
    await expect(periksaTransaksi(G, { tanggal: "2026-12-03", jumlah: 1 })).rejects.toThrow(/sumber dana/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: -1 })).rejects.toThrow(/kurang dari 0/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1.5 })).rejects.toThrow(/rupiah bulat/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, harga_satuan: 2.5, kuantitas: 1 })).rejects.toThrow(/rupiah bulat/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, kuantitas: -0.5 })).rejects.toThrow(/Banyaknya/);
    const r = await periksaTransaksi(G, { ...dasar, jumlah: 1000, kuantitas: 1.5 });
    expect(r.peringatan).toEqual([]);
  });

  it("aset hanya untuk Alat/Infrastruktur; aset lama dilepas dengan peringatan saat kategori pindah (Kritik 10)", async () => {
    await expect(periksaTransaksi(P, { ...dasar, jumlah: 1, sub_kategori_id: id.subPupuk, aset_id: id.aset })).rejects.toThrow(/Aset hanya/);
    await expect(periksaTransaksi(P, { ...dasar, jumlah: 1, aset_id: id.aset })).rejects.toThrow(/Aset hanya/);
    const ok = await periksaTransaksi(P, { ...dasar, jumlah: 1, sub_kategori_id: id.subAlat, aset_id: id.aset });
    expect(ok.nilai.aset_id).toBe(id.aset);
    expect(ok.kategori?.peran).toBe("alat");
    const lama = { ...dasar, id: "x", jumlah: 1, sub_kategori_id: id.subAlat, aset_id: id.aset } as any;
    const pindah = await periksaTransaksi(P, { sub_kategori_id: id.subPupuk }, lama);
    expect(pindah.nilai.aset_id).toBeNull();
    expect(pindah.peringatan.map((p) => p.kode)).toEqual(["W-ASET"]);
    // Aset lain yang baru dipilih pada kategori bukan aset tetap ditolak.
    await expect(periksaTransaksi(P, { sub_kategori_id: id.subPupuk, aset_id: "aset-lain" }, lama)).rejects.toThrow(/Aset hanya/);
  });

  it("lahan: unit_id ⇔ lingkup 'unit'; lingkup diisi otomatis bila tidak dikirim; lahan nonaktif hanya boleh bila tidak berubah", async () => {
    const r = await periksaTransaksi(G, { ...dasar, jumlah: 1, unit_id: id.unit });
    expect(r.nilai.lingkup_unit).toBe("unit");
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, unit_id: id.unit, lingkup_unit: "umum" })).rejects.toThrow(/lingkupnya/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, lingkup_unit: "unit" })).rejects.toThrow(/Pilih lahan/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, unit_id: id.unitMati })).rejects.toThrow(/nonaktif/);
    const lama = { ...dasar, jumlah: 1, unit_id: id.unitMati, lingkup_unit: "unit" } as any;
    await expect(periksaTransaksi(G, { jumlah: 2 }, lama)).resolves.toBeTruthy();
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, unit_id: d.kxB.usaha_id })).rejects.toThrow(/tidak ditemukan/);
  });

  it("bahan butuh banyaknya dan satuan beli; satuan_id diisi dari bahan", async () => {
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, bahan_id: id.urea, satuan_beli: "kemasan" })).rejects.toThrow(/banyaknya Urea/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, bahan_id: id.urea, kuantitas: 2 })).rejects.toThrow(/satuan beli Urea/);
    const kemasan = await periksaTransaksi(G, { ...dasar, jumlah: 1, bahan_id: id.urea, kuantitas: 2, satuan_beli: "kemasan", satuan_id: id.hok });
    expect(kemasan.nilai.satuan_id).toBe(id.karung);
    expect(kemasan.bahan?.id).toBe(id.urea);
    const pakai = await periksaTransaksi(G, { ...dasar, jumlah: 1, bahan_id: id.urea, kuantitas: 2, satuan_beli: "pakai" });
    expect(pakai.nilai.satuan_id).toBe(id.kg);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, bahan_id: id.kapur, kuantitas: 2, satuan_beli: "kemasan" })).rejects.toThrow(/kemasan beli/);
  });

  it("HOK di tenaga kerja butuh banyaknya; sewa butuh tahun usaha", async () => {
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, sub_kategori_id: id.subUpah, satuan_id: id.hok })).rejects.toThrow(/HOK/);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: 3 })).resolves.toBeTruthy();
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, sub_kategori_id: id.subPupuk, satuan_id: id.hok })).resolves.toBeTruthy();
    await expect(periksaTransaksi(P, { ...dasar, jumlah: 1, sub_kategori_id: id.subSewa })).rejects.toThrow(/tahun usaha/);
    await expect(periksaTransaksi(P, { ...dasar, jumlah: 1, sub_kategori_id: id.subSewa, tahun_usaha_id: id.th })).resolves.toBeTruthy();
  });

  it("jumlah kosong hanya dengan banyaknya × harga, atau oleh Pemodal (Lengkapi data)", async () => {
    await expect(periksaTransaksi(G, { ...dasar })).rejects.toThrow(/jumlah dibayar/);
    await expect(periksaTransaksi(G, { ...dasar, kuantitas: 2 })).rejects.toThrow(/jumlah dibayar/);
    await expect(periksaTransaksi(G, { ...dasar, kuantitas: 2, harga_satuan: 5000 })).resolves.toBeTruthy();
    await expect(periksaTransaksi(P, { ...dasar })).resolves.toBeTruthy();
  });

  it("rujukan nonaktif baru ditolak, yang lama tetap boleh; musim baru yang ditutup ditolak", async () => {
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, sub_kategori_id: id.subLama })).rejects.toThrow(/nonaktif/);
    const lama = { ...dasar, jumlah: 1, sub_kategori_id: id.subLama, siklus_id: id.musimTutup } as any;
    await expect(periksaTransaksi(G, { uraian: "ubah" }, lama)).resolves.toBeTruthy();
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, siklus_id: id.musimTutup })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, siklus_id: id.musim })).resolves.toBeTruthy();
    await expect(periksaTransaksi(G, { ...dasar, jumlah: 1, sub_kategori_id: "tidak-ada" })).rejects.toThrow(/tidak ditemukan/);
  });

  it("Tindakan dihitung dari nilai akhir (baris lama + perubahan)", async () => {
    expect((await periksaTransaksi(G, { ...dasar, jumlah: 1 })).tindakan).toBe("catat_belanja_dana_operasional");
    expect((await periksaTransaksi(G, { ...dasar, jumlah: 1, sub_kategori_id: id.subPribadi })).tindakan).toBe("catat_belanja_pribadi");
    const lama = { ...dasar, jumlah: 1 } as any;
    expect((await periksaTransaksi(P, { sumber_dana: "kas_pemodal" }, lama)).tindakan).toBe("catat_kas_pemodal");
    expect((await periksaTransaksi(P, { status: "cicilan_hutang" }, lama)).tindakan).toBe("kelola_dana_hutang");
  });
});

describe("Tindakan transaksi", () => {
  const pribadi = { jenis: "piutang_pengelola" as const };
  const biasa = { jenis: "biaya_usahatani" as const };

  it("tabel tindakanTransaksi", () => {
    expect(tindakanTransaksi({ status: "cicilan_hutang", sumber_dana: "kas_pemodal" }, pribadi)).toBe("kelola_dana_hutang");
    expect(tindakanTransaksi({ sumber_dana: "kas_pemodal" }, pribadi)).toBe("catat_kas_pemodal");
    expect(tindakanTransaksi({ sumber_dana: "dana_operasional" }, pribadi)).toBe("catat_belanja_pribadi");
    expect(tindakanTransaksi({ sumber_dana: "dana_operasional" }, biasa)).toBe("catat_belanja_dana_operasional");
    expect(tindakanTransaksi({ sumber_dana: "dana_operasional" }, null)).toBe("catat_belanja_dana_operasional");
  });

  it("perubahan: Tindakan lama DAN baru harus boleh (Pengelola tidak bisa memindahkan ke Kas Pemodal)", () => {
    const op = { isi: { sumber_dana: "dana_operasional" }, sub: biasa };
    const kas = { isi: { sumber_dana: "kas_pemodal" }, sub: biasa };
    expect(() => tindakanUbahTransaksi(G, op, kas)).toThrow(A.AksesDitolak);
    expect(() => tindakanUbahTransaksi(G, kas, op)).toThrow(A.AksesDitolak);
    expect(tindakanUbahTransaksi(G, op, { isi: op.isi, sub: pribadi })).toBe("catat_belanja_pribadi");
    expect(tindakanUbahTransaksi(P, op, kas)).toBe("catat_kas_pemodal");
    expect(() => tindakanUbahTransaksi(G, op, { isi: { status: "cicilan_hutang" }, sub: biasa })).toThrow(A.AksesDitolak);
  });
});

describe("periksaHutang dan SkemaHutang (Kritik 9)", () => {
  let dp: string;
  let lunas: string;
  beforeAll(async () => {
    dp = ((await A.buat(P, "catat_kas_pemodal", S.transaksi, { tanggal: "2026-12-03", no_bukti: "TR-501", sumber_dana: "kas_pemodal", jumlah: 1000, status: "dp" })) as any).id;
    lunas = ((await A.buat(P, "catat_kas_pemodal", S.transaksi, { tanggal: "2026-12-03", no_bukti: "TR-502", sumber_dana: "kas_pemodal", jumlah: 1000 })) as any).id;
  });

  it("jumlah > 0 rupiah bulat; sewa butuh tahun usaha", async () => {
    await expect(periksaHutang(P, { jumlah_awal: 0 })).rejects.toThrow(/lebih dari 0/);
    await expect(periksaHutang(P, { jumlah_awal: 1.5 })).rejects.toThrow(/lebih dari 0/);
    await expect(periksaHutang(P, { jumlah_awal: 1000, terkait: "sewa" })).rejects.toThrow(/tahun usaha/);
    await expect(periksaHutang(P, { jumlah_awal: 1000, terkait: "sewa", tahun_usaha_id: id.th })).resolves.toBeUndefined();
  });

  it("transaksi asal: hidup, berstatus DP, dan belum punya hutang hidup lain", async () => {
    await expect(periksaHutang(P, { jumlah_awal: 1000, transaksi_asal_id: "tidak-ada" })).rejects.toThrow(/tidak ditemukan/);
    await expect(periksaHutang(P, { jumlah_awal: 1000, transaksi_asal_id: lunas })).rejects.toThrow(/TR-502 bukan pembayaran DP/);
    await expect(periksaHutang(P, { jumlah_awal: 1000, transaksi_asal_id: dp })).resolves.toBeUndefined();
    const h: any = await A.buat(P, "kelola_dana_hutang", S.hutang, { tanggal: "2026-12-03", pihak: "Toko", jumlah_awal: 1000, transaksi_asal_id: dp });
    await expect(periksaHutang(P, { jumlah_awal: 1000, transaksi_asal_id: dp })).rejects.toThrow(/sudah punya hutang sisa \(Toko\)/);
    await expect(periksaHutang(P, { jumlah_awal: 2000 }, h)).resolves.toBeUndefined();
    await expect(periksaHutang(d.kxB, { jumlah_awal: 1000, transaksi_asal_id: dp })).rejects.toThrow(/tidak ditemukan/);
  });

  it("SkemaHutang mengurai isian formulir", () => {
    const r = SkemaHutang.parse({ tanggal: "2026-12-03", pihak: " Toko ", jumlah_awal: "Rp 1.500.000", jatuh_tempo: "", tahun_usaha_id: "" });
    expect(r).toMatchObject({ pihak: "Toko", jumlah_awal: 1500000, jatuh_tempo: null, terkait: "lainnya", tahun_usaha_id: null });
    const g = SkemaHutang.safeParse({ tanggal: "2026-12-03", pihak: "Toko", jumlah_awal: "0" });
    expect(g.success).toBe(false);
    expect(pesanGalatZod(g.error!)).toMatch(/lebih dari 0/);
  });
});

describe("kunci musim", () => {
  let ctx: KonteksKunci;
  let tDicakup: string;

  beforeAll(async () => {
    tDicakup = ((await A.buat(P, "catat_kas_pemodal", S.transaksi, { tanggal: "2026-11-20", no_bukti: "TR-601", sumber_dana: "kas_pemodal", jumlah: 1 })) as any).id;
    const angka = tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL);
    await A.buat(P, "atur_usaha", S.tutup_buku, { siklus_id: id.musimTb, tanggal_tutup: "2026-11-30", angka, transaksi_dicakup: JSON.stringify([tDicakup]) });
    await A.buat(P, "atur_usaha", S.tutup_buku, {
      siklus_id: id.musimBatal, tanggal_tutup: "2026-05-31", angka, transaksi_dicakup: "[]", dibatalkan_pada: "2026-06-01T00:00:00.000Z",
    });
    ctx = await muatKonteksKunci(P);
  });

  it("muatKonteksKunci: musim, tutup buku berlaku saja, dan transaksi dicakup", () => {
    expect(ctx.siklus.get(id.musimTutup)?.status).toBe("ditutup");
    expect(ctx.tutup.get(id.musimTb)).toBe("2026-11-30");
    expect(ctx.tutup.has(id.musimBatal)).toBe(false);
    expect([...ctx.dicakup]).toEqual([tDicakup]);
  });

  it("periksaTransaksi memakai tafsir kunci yang sama: musim baru dengan tutup buku berlaku ditolak, yang dibatalkan boleh", async () => {
    expect(alasanTerkunci("transaksi", { siklus_id: id.musimTb }, ctx)).toBe(PESAN_TERKUNCI);
    await expect(periksaTransaksi(P, { ...dasar, jumlah: 1, siklus_id: id.musimTb })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(periksaTransaksi(P, { ...dasar, jumlah: 1, siklus_id: id.musimBatal })).resolves.toBeTruthy();
    // Baris lama yang sudah di musim itu: kuncinya urusan syaratEntri, bukan pemeriksa nilai.
    const lama = { ...dasar, jumlah: 1, siklus_id: id.musimTb } as any;
    await expect(periksaTransaksi(P, { uraian: "ubah" }, lama)).resolves.toBeTruthy();
  });

  it("transaksi dan penjualan: musim ditutup, tutup buku berlaku, atau dicakup", () => {
    expect(alasanTerkunci("transaksi", { siklus_id: id.musimTutup }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("transaksi", { siklus_id: id.musimTb }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("transaksi", { siklus_id: id.musimBatal }, ctx)).toBeNull();
    expect(alasanTerkunci("transaksi", { siklus_id: id.musim }, ctx)).toBeNull();
    expect(alasanTerkunci("transaksi", { id: tDicakup, siklus_id: null }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("transaksi", { id: "lain", siklus_id: null }, ctx)).toBeNull();
    expect(alasanTerkunci("penjualan", { siklus_id: id.musimTb }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("penjualan", { siklus_id: id.musim }, ctx)).toBeNull();
    expect(alasanTerkunci("transaksi", { siklus_id: id.musimTb }, KONTEKS_KUNCI_KOSONG)).toBeNull();
  });

  it("kegiatan: tanggal di dalam rentang musim produksi yang ditutup (tanggal tutup musim, atau tanggal tutup buku)", () => {
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-07-15" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-08-31" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-10-01" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-11-30" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-12-01" }, ctx)).toBeNull();
    expect(alasanTerkunci("kegiatan", { tanggal: "2026-03-01" }, ctx)).toBeNull();
    expect(alasanTerkunci("kegiatan", { tanggal: null }, ctx)).toBeNull();
    // Musim persiapan yang ditutup tidak mengunci kegiatan di rentangnya (hanya musim produksi).
    const persiapan: KonteksKunci = {
      siklus: new Map([["p", { id: "p", jenis: "persiapan", status: "ditutup", tanggal_buka: "2025-01-01", tanggal_tutup: "2025-03-31" }]]),
      tutup: new Map(),
      dicakup: new Set(),
    };
    expect(alasanTerkunci("kegiatan", { tanggal: "2025-02-01" }, persiapan)).toBeNull();
  });

  it("anggaran_pos (Tahap 4 D-18, A4): musim ditutup atau bertutup buku terkunci; musim terbuka, yang dibatalkan, dan Umum tidak", () => {
    expect(alasanTerkunci("anggaran_pos", { siklus_id: id.musimTutup }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("anggaran_pos", { siklus_id: id.musimTb }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("anggaran_pos", { siklus_id: id.musim }, ctx)).toBeNull();
    expect(alasanTerkunci("anggaran_pos", { siklus_id: id.musimBatal }, ctx)).toBeNull();
    expect(alasanTerkunci("anggaran_pos", { siklus_id: null }, ctx)).toBeNull();
    expect(alasanTerkunci("anggaran_pos", {}, ctx)).toBeNull();
    // Pos tidak ikut transaksi_dicakup: id pos yang kebetulan sama dengan id transaksi dicakup tidak mengunci.
    expect(alasanTerkunci("anggaran_pos", { id: tDicakup, siklus_id: id.musim }, ctx)).toBeNull();
  });

  it("nota terkunci bila salah satu transaksinya terkunci; dana operasional dan hutang tidak pernah", () => {
    expect(alasanTerkunci("nota", { transaksi: [{ id: "a", siklus_id: id.musim }, { id: tDicakup, siklus_id: null }] }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("nota", { transaksi: [{ id: "a", siklus_id: id.musim }] }, ctx)).toBeNull();
    expect(alasanTerkunci("nota", { transaksi: [] }, ctx)).toBeNull();
    expect(alasanTerkunci("dana_operasional", { siklus_id: id.musimTutup }, ctx)).toBeNull();
    expect(alasanTerkunci("hutang", { siklus_id: id.musimTutup }, ctx)).toBeNull();
  });
});

describe("syarat entri", () => {
  let ctx: KonteksKunci;
  let milikG: any;
  let milikP: any;
  let terkunciG: any;
  beforeAll(async () => {
    ctx = await muatKonteksKunci(P);
    milikG = await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, { tanggal: "2026-12-03", no_bukti: "TR-701", sumber_dana: "dana_operasional", jumlah: 1 });
    milikP = await A.buat(P, "catat_belanja_dana_operasional", S.transaksi, { tanggal: "2026-12-03", no_bukti: "TR-702", sumber_dana: "dana_operasional", jumlah: 1 });
    terkunciG = await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: "2026-07-03", no_bukti: "TR-703", sumber_dana: "dana_operasional", jumlah: 1, siklus_id: id.musimTutup,
    });
  });

  it("bolehUbahEntri: entri sendiri, atau boleh ubah entri orang lain", () => {
    expect(bolehUbahEntri(G, k.pengelola.id)).toBe(true);
    expect(bolehUbahEntri(G, k.pemodal.id)).toBe(false);
    expect(bolehUbahEntri(G, null)).toBe(false);
    expect(bolehUbahEntri(P, k.pengelola.id)).toBe(true);
  });

  it("menolak entri orang lain, baris lama terkunci, dan nilai baru yang terkunci", () => {
    const s = syaratEntri(G, "transaksi", ctx);
    expect(() => s(milikP)).toThrow(A.AksesDitolak);
    expect(() => s(milikP)).toThrow(PESAN_BUKAN_MILIK);
    expect(() => s(milikG, { uraian: "ok" })).not.toThrow();
    expect(() => s(terkunciG, { uraian: "ubah" })).toThrow(PESAN_TERKUNCI);
    expect(() => s(milikG, { siklus_id: id.musimTb })).toThrow(PESAN_TERKUNCI);
    expect(() => syaratEntri(P, "transaksi", ctx)(milikG)).not.toThrow();
    // Kunci musim berlaku juga untuk Pemodal.
    expect(() => syaratEntri(P, "transaksi", ctx)(terkunciG)).toThrow(A.GalatData);
    const nota = syaratEntri<any>(G, "nota", ctx, { muatBaris: () => ({ transaksi: [{ id: "x", siklus_id: id.musimTutup }] }) });
    expect(() => nota({ dibuat_oleh: k.pengelola.id })).toThrow(PESAN_TERKUNCI);
  });

  it("terpasang sebagai OpsiUbah.syarat pada A.ubah dan A.hapus", async () => {
    const syarat = syaratEntri(G, "transaksi", ctx);
    await expect(A.ubah(G, "catat_belanja_dana_operasional", S.transaksi, milikP.id, { uraian: "x" }, { syarat })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.ubah(G, "catat_belanja_dana_operasional", S.transaksi, milikG.id, { siklus_id: id.musimTutup }, { syarat })).rejects.toThrow(PESAN_TERKUNCI);
    await expect(A.hapus(G, "catat_belanja_dana_operasional", S.transaksi, terkunciG.id, { syarat })).rejects.toThrow(PESAN_TERKUNCI);
    const ubah = await A.ubah(G, "catat_belanja_dana_operasional", S.transaksi, milikG.id, { uraian: "boleh" }, { syarat });
    expect(ubah.uraian).toBe("boleh");
  });
});

describe("uraiFormData", () => {
  it("baris berindeks dirapatkan, kunci berulang menjadi larik, $ACTION dan kunci berbahaya dibuang", () => {
    const fd = new FormData();
    fd.set("$ACTION_ID_abc", "x");
    fd.set("tanggal", "2026-12-03");
    fd.append("label", "a");
    fd.append("label", "b");
    fd.set("bahan.0.bahan_id", "u1");
    fd.set("bahan.0.jumlah", "1,5");
    fd.set("bahan.3.bahan_id", "u2");
    fd.set("bahan.3.jumlah", "2");
    fd.set("pekerja.0.nama.depan", "Ali");
    fd.set("__proto__.polusi", "1");
    fd.set("a.constructor.prototype.polusi", "1");
    const r = uraiFormData(fd);
    expect(r).toEqual({
      tanggal: "2026-12-03",
      label: ["a", "b"],
      bahan: [
        { bahan_id: "u1", jumlah: "1,5" },
        { bahan_id: "u2", jumlah: "2" },
      ],
      pekerja: [{ nama: { depan: "Ali" } }],
    });
    expect(({} as any).polusi).toBeUndefined();
  });

  it("berkas dikumpulkan dalam larik; isian berkas kosong dibuang; pasangan dari draf juga diterima", () => {
    const fd = new FormData();
    fd.append("foto", new Blob([new Uint8Array([1, 2])]), "a.jpg");
    fd.append("foto", new Blob([]), "");
    fd.append("foto", new Blob([new Uint8Array([3])]), "b.jpg");
    fd.append("kosong", new Blob([]), "");
    const r = uraiFormData(fd);
    expect((r.foto as Blob[]).map((b) => b.size)).toEqual([2, 1]);
    expect(r.kosong).toBeUndefined();
    expect(uraiFormData([["x.0", "1"], ["x.1", "2"]])).toEqual({ x: ["1", "2"] });
  });
});

describe("urai dan format angka Indonesia", () => {
  it("uraiRupiah", () => {
    expect(uraiRupiah("1.250.000")).toBe(1250000);
    expect(uraiRupiah("Rp 20.000")).toBe(20000);
    expect(uraiRupiah("rp20000")).toBe(20000);
    expect(uraiRupiah("20.000,00")).toBe(20000);
    expect(uraiRupiah(" 1 250 000 ")).toBe(1250000);
    expect(uraiRupiah("")).toBeNull();
    expect(uraiRupiah(null)).toBeNull();
    for (const buruk of ["1,5", "12.34", "-5", "1.2.3", "abc", "01.000"]) expect(uraiRupiah(buruk), buruk).toBeNull();
  });

  it("uraiDesimal", () => {
    expect(uraiDesimal("1,5")).toBe(1.5);
    expect(uraiDesimal("1.000")).toBe(1000);
    expect(uraiDesimal("12.500")).toBe(12500);
    expect(uraiDesimal("0.250")).toBe(0.25);
    expect(uraiDesimal("1.5")).toBe(1.5);
    expect(uraiDesimal("1.250,5")).toBe(1250.5);
    expect(uraiDesimal(".5")).toBe(0.5);
    expect(uraiDesimal("3")).toBe(3);
    expect(uraiDesimal("")).toBeNull();
    for (const buruk of ["1,2,3", "12.34,5", "abc", "-1", ",5", "1,"]) expect(uraiDesimal(buruk), buruk).toBeNull();
  });

  it("formatRupiah dan formatAngka", () => {
    expect(formatRupiah(1250000)).toBe("Rp 1.250.000");
    expect(formatRupiah(-5000)).toBe("−Rp 5.000");
    expect(formatRupiah(-0.4)).toBe("Rp 0");
    expect(formatRupiah(null)).toBe("—");
    expect(formatAngka(1.5)).toBe("1,5");
    expect(formatAngka(1250)).toBe("1.250");
    expect(formatAngka(1.23456, 3)).toBe("1,235");
    expect(formatAngka(undefined)).toBe("—");
  });

  it("potongan zod: kosong → null, teks Indonesia terurai, pesan berbahasa Indonesia", () => {
    expect(zRupiah("Jumlah").parse("Rp 25.000")).toBe(25000);
    expect(zRupiah("Jumlah").parse("")).toBeNull();
    expect(zRupiah("Jumlah").safeParse("1,5").success).toBe(false);
    expect(zRupiah("Jumlah", { lebihDari: 0 }).safeParse("0").success).toBe(false);
    const w = zRupiahWajib("Jumlah").safeParse("");
    expect(w.success).toBe(false);
    expect(pesanGalatZod(w.error!)).toBe("Jumlah wajib diisi.");
    expect(zDesimal("Banyaknya").parse("1,5")).toBe(1.5);
    expect(zBulat("Banyak").safeParse("1,5").success).toBe(false);
    expect(zBool().parse("on")).toBe(true);
    expect(zBool().parse(undefined)).toBe(false);
    expect(zTanggal().safeParse("2026-02-30").success).toBe(false);
    expect(zTanggal().parse(" 2026-12-03 ")).toBe("2026-12-03");
    expect(zTeks("Uraian").parse("  ")).toBeNull();
    expect(zTeksWajib("Uraian").safeParse("").success).toBe(false);
    expect(zTeks("Uraian", 3).safeParse("abcd").success).toBe(false);
  });
});

describe("peringatan (tidak pernah menghalangi simpan)", () => {
  it("W-TGL: masa depan (kecuali rencana) dan lebih dari 7 hari lalu", () => {
    const hariIni = "2026-12-04";
    expect(peringatanTanggal("2026-12-05", hariIni).map((p) => p.kode)).toEqual(["W-TGL"]);
    expect(peringatanTanggal("2026-12-05", hariIni, { rencana: true })).toEqual([]);
    expect(peringatanTanggal("2026-11-27", hariIni)).toEqual([]);
    expect(peringatanTanggal("2026-11-26", hariIni).map((p) => p.kode)).toEqual(["W-TGL"]);
    expect(peringatanTanggal(hariIni, hariIni)).toEqual([]);
  });

  it("W-GANDA, W-TALANGAN, W-JATAH, dan penggabungan tanpa kembar", () => {
    expect(peringatanGanda(true).map((p) => p.kode)).toEqual(["W-GANDA"]);
    expect(peringatanGanda(false)).toEqual([]);
    expect(peringatanTalangan(150000, 100000)[0].pesan).toContain("Rp 50.000");
    expect(peringatanTalangan(150000, -20000)[0].pesan).toContain("Rp 150.000");
    expect(peringatanTalangan(100000, 100000)).toEqual([]);
    expect(peringatanTalangan(null, 1)).toEqual([]);
    expect(peringatanJatah({ jumlah: 60000, jatahPerMinggu: 100000, terpakaiMinggu: 50000 }).map((p) => p.kode)).toEqual(["W-JATAH"]);
    expect(peringatanJatah({ jumlah: 50000, jatahPerMinggu: 100000, terpakaiMinggu: 50000 })).toEqual([]);
    expect(peringatanJatah({ jumlah: 50000, jatahPerMinggu: null, terpakaiMinggu: 0 })).toEqual([]);
    expect(gabungPeringatan(peringatanGanda(true), peringatanGanda(true), peringatanTalangan(2, 1)).map((p) => p.kode)).toEqual(["W-GANDA", "W-TALANGAN"]);
  });
});
