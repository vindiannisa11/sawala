/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji regresi temuan tinjauan keamanan Tahap 0: tautan dan undangan diperiksa ulang saat dipakai,
 * pencabutan saat anggota dikeluarkan, pembatas masuk serentak, tujuan "lanjut", dan pemilik lampiran.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { and, eq, getTableName, sql } from "drizzle-orm";
import * as T from "@/modul/tanaman/skema";
import { salinFase, hapusFase } from "@/modul/tanaman/catat/fase";
import { salinParameterTanam } from "@/modul/tanaman/catat/parameter";
import { aturLahanMusim, catatTanam } from "@/modul/tanaman/catat/tanam";
import { hapusBarisTimeline, salinTimeline, simpanBarisTimeline, terapkanTemplat } from "@/modul/tanaman/catat/timeline";
import { hapusTemplat, simpanSebagaiTemplat } from "@/modul/tanaman/catat/templat";
import { hapusPustaka, ubahPustaka } from "@/modul/tanaman/catat/pustaka";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun } from "@/modul/tanaman/catat/susun-muat";
import { sidikTimeline } from "@/modul/tanaman/catat/sidik-timeline";
import {
  bolehTanamanKx,
  isianDariJadwal,
  masukanTanaman,
  muatHalamanPustaka,
  muatOpsiTimeline,
  muatPustaka,
  muatSidikTimeline,
  muatTemplat,
  potongJadwal,
  potongKartuLahan,
  potongLahan,
  potongTimeline,
} from "@/modul/tanaman/tampil";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { jalurLokal } from "@/app/_server/jalur";
import { penontonDari } from "@/inti/tampil/dashboard";
import { muatLaporan, muatTutupBuku, pilihMusimLaba, pilihMusimTutup, potongLaba, potongTutupBuku } from "@/inti/tampil/laporan";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun, isiSemuaTabel } from "./bantu/kebun";

vi.mock("server-only", () => ({}));

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let idA: Record<string, string>;
let idB: Record<string, string>;
let nomor = 0;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  idA = await isiSemuaTabel(k.kxA);
  idB = await isiSemuaTabel(k.kxB);
});
afterAll(() => u?.tutup());

/** Anggota baru lewat undangan dari konteks yang diberikan. */
async function anggotaBaru(kx: A.Konteks, peran: "pemodal" | "pengelola") {
  nomor += 1;
  const { token } = await A.buatUndanganAnggota(kx, { peran });
  const sesi = await A.terimaUndanganAkunBaru(u.db, token, {
    nama: `Orang ${nomor}`,
    pengenal: `orang${nomor}@contoh.test`,
    sandi: "sandi-rahasia-9",
  });
  return (await A.penggunaDariToken(u.db, sesi.token))!;
}

async function idAnggota(usaha_id: string, pengguna_id: string) {
  const [a] = await u.db
    .select({ id: S.anggota.id })
    .from(S.anggota)
    .where(and(eq(S.anggota.usaha_id, usaha_id), eq(S.anggota.pengguna_id, pengguna_id)));
  return a.id;
}

describe("tautan atur ulang buatan Pemodal diperiksa ulang saat dipakai", () => {
  it("gugur bila sasaran bergabung ke kebun lain lewat undangan", async () => {
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const reset = await A.buatTautanAturUlang(k.kxA, pekerja.id);
    const undB = await A.buatUndanganAnggota(k.kxB, { peran: "pengelola" });
    await A.terimaUndanganAkunAda(u.db, undB.token, pekerja);
    expect((await A.infoUndangan(u.db, reset.token)).sah).toBe(false);
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });

  it("ditolak saat dipakai meski tidak sempat dicabut", async () => {
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const reset = await A.buatTautanAturUlang(k.kxA, pekerja.id);
    // Langsung di basis data, tanpa jalur yang mencabut tautan: yang diuji pemeriksaan saat dipakai.
    await u.db.insert(S.anggota).values({ usaha_id: k.usahaB, pengguna_id: pekerja.id, peran: "pengelola" });
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });

  it("ditolak bila sasaran kini admin situs", async () => {
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const reset = await A.buatTautanAturUlang(k.kxA, pekerja.id);
    await u.db.update(S.pengguna).set({ admin_situs: true }).where(eq(S.pengguna.id, pekerja.id));
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });
});

describe("tautan buatan Pemodal yang sudah tidak berwenang", () => {
  it("undangan dan tautan atur ulang ditolak bila pembuatnya bukan lagi Pemodal aktif", async () => {
    const p2 = await anggotaBaru(k.kxA, "pemodal");
    const kx2 = await A.konteksUsaha(u.db, p2, k.usahaA);
    const pekerja = await anggotaBaru(k.kxA, "pengelola");
    const und = await A.buatUndanganAnggota(kx2, { peran: "pengelola" });
    const reset = await A.buatTautanAturUlang(kx2, pekerja.id);
    await u.db
      .update(S.anggota)
      .set({ aktif: false })
      .where(and(eq(S.anggota.usaha_id, k.usahaA), eq(S.anggota.pengguna_id, p2.id)));
    await expect(
      A.terimaUndanganAkunBaru(u.db, und.token, { nama: "Penyusup", pengenal: "penyusup@contoh.test", sandi: "sandi-rahasia-9" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.aturUlangSandi(u.db, reset.token, "sandi-ambil-alih")).rejects.toBeInstanceOf(A.GalatData);
  });

  it("mengeluarkan anggota mencabut tautan yang dibuatnya dan yang ditujukan kepadanya", async () => {
    const p3 = await anggotaBaru(k.kxA, "pemodal");
    const kx3 = await A.konteksUsaha(u.db, p3, k.usahaA);
    const dariP3 = await A.buatUndanganAnggota(kx3, { peran: "pengelola" });
    const untukP3 = await A.buatTautanAturUlang(k.kxA, p3.id);
    await A.keluarkanAnggota(k.kxA, await idAnggota(k.usahaA, p3.id));
    expect((await A.infoUndangan(u.db, dariP3.token)).sah).toBe(false);
    expect((await A.infoUndangan(u.db, untukP3.token)).sah).toBe(false);
  });
});

describe("riwayat keanggotaan dan undangan", () => {
  it("riwayat anggota menunjuk baris anggota yang sebenarnya", async () => {
    const jejak = await A.riwayatUsaha(k.kxA, { tabel: "anggota" });
    const baris = await u.db.select({ id: S.anggota.id }).from(S.anggota).where(eq(S.anggota.usaha_id, k.usahaA));
    const ids = new Set(baris.map((b) => b.id));
    expect(jejak.length).toBeGreaterThan(0);
    for (const j of jejak) expect(ids.has(j.baris_id)).toBe(true);
  });

  it("pencabutan undangan tercatat di riwayat", async () => {
    const und = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    await A.cabutUndangan(k.kxA, und.undangan.id);
    const jejak = await A.riwayatUsaha(k.kxA, { tabel: "undangan", baris_id: und.undangan.id });
    expect(jejak.map((j) => j.aksi).sort()).toEqual(["buat", "hapus"]);
    // Mencabut dua kali ditolak dan tidak menambah riwayat
    await expect(A.cabutUndangan(k.kxA, und.undangan.id)).rejects.toBeInstanceOf(A.GalatData);
    expect(await A.riwayatUsaha(k.kxA, { tabel: "undangan", baris_id: und.undangan.id })).toHaveLength(2);
    // Undangan kebun lain tidak bisa dicabut dari kebun ini
    const undB = await A.buatUndanganAnggota(k.kxB, { peran: "pengelola" });
    await expect(A.cabutUndangan(k.kxA, undB.undangan.id)).rejects.toBeInstanceOf(A.GalatData);
    expect((await A.infoUndangan(u.db, undB.token)).sah).toBe(true);
  });
});

describe("pemilik lampiran", () => {
  it("harus catatan hidup di kebun yang sama", async () => {
    await expect(
      A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "transaksi", pemilik_id: idB.transaksi, berkas: "y.jpg" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    await expect(
      A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "pengguna" as any, pemilik_id: k.pemodalA.id, berkas: "y.jpg" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    // Tabel milik kebun yang bukan pemilik lampiran juga ditolak
    await expect(
      A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "kategori" as any, pemilik_id: idA.kategori, berkas: "y.jpg" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.ubah(k.kxA, "atur_usaha", S.lampiran, idA.lampiran, { pemilik_id: idB.transaksi })).rejects.toBeInstanceOf(
      A.GalatData,
    );
    const sah: any = await A.buat(k.kxA, "atur_usaha", S.lampiran, { pemilik_jenis: "transaksi", pemilik_id: idA.transaksi, berkas: "z.jpg" });
    expect(sah.usaha_id).toBe(k.usahaA);
  });
});

describe("tujuan sesudah masuk", () => {
  it("hanya jalur lokal yang diterima", () => {
    for (const buruk of [
      "//situs-lain.test",
      "/\t/situs-lain.test",
      "/\n/situs-lain.test",
      "/\\situs-lain.test",
      "/.//situs-lain.test",
      "https://situs-lain.test",
      "javascript:alert(1)",
      "situs-lain.test",
      "",
      null,
    ]) {
      expect(jalurLokal(buruk)).toBe("/");
    }
    expect(jalurLokal("/k/abc/pengaturan?tab=1#atas")).toBe("/k/abc/pengaturan?tab=1#atas");
    expect(jalurLokal("/undangan/xyz")).toBe("/undangan/xyz");
  });
});

describe("pembatas percobaan masuk", () => {
  it("percobaan serentak tetap terhitung", async () => {
    const hasil = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => A.masuk(u.db, "0812-1111-2222", "salah-" + i)));
    expect(hasil.filter((h) => h.status === "fulfilled").length).toBeLessThanOrEqual(5);
    await expect(A.masuk(u.db, "0812-1111-2222", "sandi-rahasia-1")).rejects.toBeInstanceOf(A.GalatData);
  });
});

describe("bacaan dan kiriman Tahap 2 tidak menembus kebun lain", () => {
  it("transaksi, lampiran, saran, transaksi serupa, nomor bukti, dan daftar tersaring per kebun", async () => {
    const tA: any = await A.buat(k.kxA, "catat_kas_pemodal", S.transaksi, {
      tanggal: "2026-12-03", no_bukti: "TR-950", sumber_dana: "dana_operasional", dibayar_ke: "Penerima Kebun A", uraian: "Uraian Kebun A", jumlah: 4321,
    });
    expect(await A.ambilTransaksiTerlihat(k.kxB, tA.id)).toBeNull();
    expect(await A.ambilTransaksiTerlihat(k.kxB, idA.transaksi)).toBeNull();
    expect(await A.ambilPenjualanTerlihat(k.kxB, idA.penjualan)).toBeNull();
    expect(await A.lampiranTerlihat(k.kxB, idA.lampiran)).toBeNull();
    expect((await A.lampiranTerlihat(k.kxA, idA.lampiran))?.id).toBe(idA.lampiran);
    expect(await A.saranTeks(k.kxB, "transaksi.dibayar_ke")).not.toContain("Penerima Kebun A");
    expect(await A.saranTeks(k.kxB, "transaksi.uraian")).not.toContain("Uraian Kebun A");
    expect(await A.saranTeks(k.kxA, "transaksi.dibayar_ke")).toContain("Penerima Kebun A");
    expect(await A.adaTransaksiSerupa(k.kxB, { tanggal: "2026-12-03", jumlah: 4321, dibayar_ke: "Penerima Kebun A" })).toBe(false);
    expect(await A.adaTransaksiSerupa(k.kxA, { tanggal: "2026-12-03", jumlah: 4321, dibayar_ke: "Penerima Kebun A" })).toBe(true);
    expect(await A.nomorBuktiBerikut(k.kxA)).toBe("TR-951");
    expect(await A.nomorBuktiBerikut(k.kxB)).toBe("TR-901");
    const semuaB = await A.daftarTransaksiTerlihat(k.kxB);
    expect(semuaB.baris.map((b) => b.usaha_id).every((x) => x === k.usahaB)).toBe(true);
    expect(semuaB.baris.map((b) => b.id)).not.toContain(tA.id);
    // Saringan berisi id kebun lain tidak membuka baris kebun lain.
    expect((await A.daftarTransaksiTerlihat(k.kxB, { nota_id: idA.nota })).banyak).toBe(0);
    expect((await A.daftarTransaksiTerlihat(k.kxB, { kategori_id: idA.kategori })).banyak).toBe(0);
    expect((await A.daftarTransaksiTerlihat(k.kxB, { lahan: idA.unit })).banyak).toBe(0);
    expect(await A.terakhirDipakai(k.kxB, S.transaksi).then((t) => t?.usaha_id)).toBe(k.usahaB);
  });

  it("berkas lampiran kebun lain tidak terbaca (jalur ditolak sebelum menyentuh disk)", async () => {
    await expect(A.bacaBerkasLampiran(k.kxB, `lampiran/${k.usahaA}/${"a".repeat(32)}.jpg`)).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("buku kiriman dan pilihan atribut tersaring per kebun", async () => {
    const kunci = "f".repeat(32);
    await A.sekaliKirim(k.kxA, kunci, "kegiatan", async () => ({ x: "1" }));
    expect(await A.hasilKiriman(k.kxB, kunci)).toBeNull();
    expect((await A.hasilKiriman(k.kxA, kunci))?.hasil).toEqual({ x: "1" });
    await A.buat(k.kxA, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", atribut: JSON.stringify({ cuaca: idA.pilihan }) });
    expect(await A.pilihanDipakaiAtribut(k.kxA, idA.pilihan)).toBe(true);
    expect(await A.pilihanDipakaiAtribut(k.kxB, idA.pilihan)).toBe(false);
    await expect(A.hapus(k.kxB, "atur_usaha", S.pilihan, idA.pilihan)).rejects.toBeInstanceOf(A.TidakDitemukan);
  });

  it("sub kategori jatah tidak bisa ditandai di kategori kebun lain", async () => {
    await expect(
      A.buat(k.kxB, "atur_usaha", S.sub_kategori, { nama: "Jatah", kategori_id: idA.kategori, jenis: "piutang_pengelola", tanda_jatah: true }),
    ).rejects.toBeInstanceOf(A.GalatData);
    const jatahB = await A.subKategoriJatah(k.kxB);
    expect(jatahB?.sub.usaha_id ?? k.usahaB).toBe(k.usahaB);
  });
});

// Rancangan Tahap 3 §2 dan Kritik no. 3: peran pembuat dibaca dari keanggotaan kebun konteks saja.
describe("saringan pembuat_peran (Tahap 3) tidak menembus kebun lain", () => {
  it("Pengelola di kebun A yang menjadi Pemodal di kebun B tidak dihitung sebagai Pengelola di B", async () => {
    // Pengelola A juga Pemodal di B (langsung di basis data: yang diuji saringan, bukan jalur undangan).
    await u.db.insert(S.anggota).values({ usaha_id: k.usahaB, pengguna_id: k.pengelolaA.id, peran: "pemodal" });
    const kxPAdiB = await A.konteksUsaha(u.db, k.pengelolaA, k.usahaB);
    const diA: any = await A.buat(k.kxPA, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: "2026-12-04", no_bukti: "F0-A1", sumber_dana: "dana_operasional", lingkup_unit: "umum", jumlah: 1_111,
    });
    const diB: any = await A.buat(kxPAdiB, "catat_kas_pemodal", S.transaksi, {
      tanggal: "2026-12-04", no_bukti: "F0-B1", sumber_dana: "kas_pemodal", lingkup_unit: "umum", jumlah: 2_222,
    });

    const idsA = (await A.daftarTransaksiTerlihat(k.kxA, { pembuat_peran: "pengelola", per_halaman: 500 })).baris.map((b) => b.id);
    const hB = await A.daftarTransaksiTerlihat(k.kxB, { pembuat_peran: "pengelola", per_halaman: 500 });
    expect(idsA).toContain(diA.id);
    expect(idsA).not.toContain(diB.id);
    // Di B orang itu Pemodal: barisnya tidak masuk saringan Pengelola, dan baris kebun A tidak pernah terlihat.
    expect(hB.baris.map((b) => b.id)).not.toContain(diB.id);
    expect(hB.baris.map((b) => b.id)).not.toContain(diA.id);
    expect(hB.baris.every((b) => b.usaha_id === k.usahaB)).toBe(true);
    expect(hB.banyak).toBe(0);
  });
});

// Rancangan Tahap 4 §8.5 dan §10 no. 4: `?musim=` dan id dari kebun lain tidak pernah dipakai Laporan.
describe("Laporan (Tahap 4) tidak menembus kebun lain", () => {
  const HARI = "2026-12-03";

  it("?musim= kebun B: proyektor kebun A memilih musimnya sendiri, tidak memuat id B", async () => {
    const hasilA = await A.hitungUsaha(k.kxA, { hariIni: HARI });
    const p = penontonDari(k.kxA);
    const musimB = idB.siklus;
    expect(musimB).toBeTruthy();
    expect(hasilA.data.siklus.some((s) => s.id === musimB)).toBe(false);

    const laba = potongLaba(p, hasilA, { musim: musimB });
    expect(laba?.terpilih).not.toBe(musimB);
    expect(pilihMusimLaba(hasilA, musimB)).not.toBe(musimB);
    // Kebun A tanpa musim terbuka: id asing jatuh ke bawaan kebun A sendiri, yaitu musim yang ditutup paling akhir
    // (temuan walkthrough W-3), atau null; tidak pernah ke musim B.
    const siklusA = new Set(hasilA.data.siklus.map((s) => s.id));
    const pilih = pilihMusimTutup(hasilA, musimB);
    expect(pilih).not.toBe(musimB);
    expect(pilih == null || siklusA.has(pilih)).toBe(true);

    const mt = await muatTutupBuku(k.kxA, hasilA, HARI, { musim: musimB });
    expect(mt.musim ?? null).toBe(pilih);
    // Musim yang sudah ditutup tidak dipratinjau.
    expect(mt.pratinjau).toBeUndefined();
    const tutup = potongTutupBuku(p, hasilA, HARI, { ...(await muatLaporan(k.kxA)), ...mt, musim: musimB });
    expect(tutup?.musim?.id ?? null).not.toBe(musimB);

    const semua = JSON.stringify({ laba, mt, tutup });
    for (const x of [musimB, idB.tutup_buku, idB.pembayaran_bagi_hasil, idB.aset]) expect(semua).not.toContain(x);
  });

  it("muatLaporan kebun A hanya memuat tutup buku, pembayaran, dan anggota kebun A", async () => {
    const m = await muatLaporan(k.kxA);
    expect(m.tutup?.map((t) => t.id)).toEqual([idA.tutup_buku]);
    expect(Object.keys(m.pembayaran_catatan ?? {})).not.toContain(idB.pembayaran_bagi_hasil);
    expect(JSON.stringify(m)).not.toContain(idB.tutup_buku);
    const namaB = await A.namaAnggotaPernah(k.kxB);
    const hanyaB = [...namaB.keys()].filter((x) => !(m.nama && x in m.nama));
    expect(hanyaB.length).toBeGreaterThan(0);
  });

  it("aset kebun A tidak terbaca dari konteks kebun B", async () => {
    expect(await A.ambil(k.kxB, S.aset, idA.aset)).toBeNull();
    expect(await A.ambil(k.kxB, S.tutup_buku, idA.tutup_buku)).toBeNull();
    expect(await A.ambil(k.kxB, S.pembayaran_bagi_hasil, idA.pembayaran_bagi_hasil)).toBeNull();
  });
});

// Rancangan Tahap 5 §8.5 dan keputusan kritik bocor S-4, S-5 (slice P): id agronomi dari kebun lain tidak pernah dibaca,
// disalin, atau ditulis. Musim tujuan adalah musim terbuka baru kebun A tanpa fase, parameter, atau timeline, sehingga
// penolakan hanya bisa datang dari sumber asing, bukan dari tujuan yang sudah berisi.
describe("Agronomi (Tahap 5) tidak menembus kebun lain", () => {
  const HARI = "2026-12-03";
  const o = () => ({ hariIni: HARI, kunci: crypto.randomBytes(16).toString("hex") });
  let musimA: string;
  let lahanA: string;

  /** Jumlah baris semua tabel Modul Tanaman, riwayat, dan buku kiriman (kedua kebun). */
  async function potret() {
    const tabel = [T.tanam, T.parameter_tanam, T.fase_tanam, T.jenis_kerja, T.timeline, T.templat_timeline, T.templat_fase, T.templat_timeline_baris, T.pustaka, S.riwayat, S.kiriman_klien];
    const hasil: Record<string, number> = {};
    for (const t of tabel) {
      const [r] = await u.db.select({ n: sql<number>`count(*)` }).from(t as any);
      hasil[getTableName(t)] = Number(r.n);
    }
    return hasil;
  }

  beforeAll(async () => {
    lahanA = ((await A.buat(k.kxA, "atur_usaha", S.unit, { kode: "LA2", ukuran: 2000 })) as any).id;
    musimA = ((await A.buat(k.kxA, "atur_usaha", S.siklus, { nama: "Musim A2", tahun_usaha_id: idA.tahun_usaha, status: "terbuka", tanggal_buka: "2026-12-01" })) as any).id;
    await A.ubahPengaturanUsaha(k.kxA, { siklus_berjalan_id: musimA } as any);
    // Konteks membawa pengaturan saat dibuat: muat ulang agar musim berjalan baru terbaca (blok terakhir berkas ini).
    k.kxA = await A.konteksUsaha(u.db, k.pemodalA, k.usahaA);
  });

  it("salin dan simpan dari sumber kebun B ditolak sebagai tidak ditemukan; tidak ada yang tertulis", async () => {
    const sebelum = await potret();
    const sidik = await sidikTimeline(k.kxA, musimA);
    const tolak = async (p: Promise<unknown>, jenis: typeof A.TidakDitemukan | typeof A.GalatData) => expect(p).rejects.toBeInstanceOf(jenis);
    await tolak(salinFase(k.kxA, { dari_siklus_id: idB.siklus, ke_siklus_id: musimA }, o()), A.TidakDitemukan);
    await tolak(salinFase(k.kxA, { dari_templat_id: idB.templat_timeline, ke_siklus_id: musimA }, o()), A.TidakDitemukan);
    await tolak(salinParameterTanam(k.kxA, { dari_siklus_id: idB.siklus, ke_siklus_id: musimA }, o()), A.TidakDitemukan);
    await tolak(salinParameterTanam(k.kxA, { dari_templat_id: idB.templat_timeline, ke_siklus_id: musimA }, o()), A.TidakDitemukan);
    await tolak(terapkanTemplat(k.kxA, { siklus_id: musimA, templat_id: idB.templat_timeline, cara: "tambah", sidik_lama: sidik }, o()), A.TidakDitemukan);
    await tolak(simpanSebagaiTemplat(k.kxA, { siklus_id: idB.siklus, nama: "Templat Curian" }, o()), A.TidakDitemukan);
    // Salin timeline dari musim lain: sumber tidak dikenal → GalatData (sumberMusimLain, bocor S-5), tetap sebelum tulis.
    await tolak(salinTimeline(k.kxA, { dari_siklus_id: idB.siklus, ke_siklus_id: musimA, cara: "tambah", sidik_lama: sidik }, o()), A.GalatData);
    // Musim tujuan milik kebun B.
    await tolak(salinFase(k.kxA, { dari_siklus_id: idA.siklus, ke_siklus_id: idB.siklus }, o()), A.TidakDitemukan);
    await tolak(susunAnggaranDariTimeline(k.kxA, { siklus_id: idB.siklus, sidik: "0".repeat(16), pilihan: [] }, o()), A.TidakDitemukan);
    expect(await potret()).toEqual(sebelum);
    // Kontrol positif: tujuan yang sama menerima sumber kebun A sendiri (penolakan di atas bukan karena tujuannya).
    await salinFase(k.kxA, { dari_siklus_id: idA.siklus, ke_siklus_id: musimA }, o());
    await salinParameterTanam(k.kxA, { dari_siklus_id: idA.siklus, ke_siklus_id: musimA }, o());
    const sesudah = await potret();
    expect(sesudah.fase_tanam).toBe(sebelum.fase_tanam + 1);
    expect(sesudah.parameter_tanam).toBe(sebelum.parameter_tanam + 1);
  });

  it("baris timeline, fase, tanam, lahan ikut, pustaka, dan templat dengan id kebun B ditolak; tidak ada yang tertulis", async () => {
    const sebelum = await potret();
    const baris = { siklus_id: musimA, hst: "5", kegiatan: "Kegiatan uji", satuan_dosis: "pakai" };
    const tolak = async (p: Promise<unknown>, jenis: typeof A.TidakDitemukan | typeof A.GalatData) => expect(p).rejects.toBeInstanceOf(jenis);
    await tolak(simpanBarisTimeline(k.kxA, { ...baris, fase_id: idB.fase_tanam }, o()), A.GalatData);
    await tolak(simpanBarisTimeline(k.kxA, { ...baris, bahan_id: idB.bahan }, o()), A.GalatData);
    await tolak(simpanBarisTimeline(k.kxA, { ...baris, jenis_kerja_id: idB.jenis_kerja }, o()), A.GalatData);
    await tolak(simpanBarisTimeline(k.kxA, { ...baris, siklus_id: idB.siklus }, o()), A.TidakDitemukan);
    await tolak(simpanBarisTimeline(k.kxA, { ...baris, id: idB.timeline }, o()), A.TidakDitemukan);
    // Fase musim lain di kebun yang sama juga ditolak (bukan hanya kebun lain).
    await tolak(simpanBarisTimeline(k.kxA, { ...baris, fase_id: idA.fase_tanam }, o()), A.GalatData);
    await tolak(hapusBarisTimeline(k.kxA, { id: idB.timeline }, o()), A.TidakDitemukan);
    await tolak(hapusFase(k.kxA, { id: idB.fase_tanam }, o()), A.TidakDitemukan);
    await tolak(catatTanam(k.kxA, { siklus_id: musimA, unit_id: idB.unit, tanggal_tanam: "2026-12-02" }, o()), A.TidakDitemukan);
    await tolak(catatTanam(k.kxA, { siklus_id: idB.siklus, unit_id: lahanA, tanggal_tanam: "2026-12-02" }, o()), A.TidakDitemukan);
    await tolak(aturLahanMusim(k.kxA, { siklus_id: musimA, unit_ids: [lahanA, idB.unit] }, o()), A.GalatData);
    await tolak(ubahPustaka(k.kxA, { id: idB.pustaka, judul: "Judul curian", isi: "Isi" }, o()), A.TidakDitemukan);
    await tolak(hapusPustaka(k.kxA, { id: idB.pustaka }, o()), A.TidakDitemukan);
    await tolak(hapusTemplat(k.kxA, { id: idB.templat_timeline }, o()), A.TidakDitemukan);
    expect(await potret()).toEqual(sebelum);
    // Baris kebun B tetap utuh.
    expect((await A.ambil(k.kxB, T.timeline, idB.timeline))?.id).toBe(idB.timeline);
    expect((await A.ambil(k.kxB, T.pustaka, idB.pustaka))?.judul).toBe("Judul");
  });

  it("proyektor dan pemuat kebun A dengan ?musim=, ?lahan=, id halaman dari kebun B: tidak memuat id B", async () => {
    const hasil = await A.hitungUsaha(k.kxA, { hariIni: HARI });
    const m = masukanTanaman(hasil);
    const p = penontonDari(k.kxA);
    const b = bolehTanamanKx(k.kxA);
    expect(hasil.data.siklus.some((s) => s.id === idB.siklus)).toBe(false);
    const lahan = potongLahan(m, p, b, HARI, idB.siklus);
    expect(lahan.musim?.id ?? null).not.toBe(idB.siklus);
    expect(potongKartuLahan(m, p, b, HARI, idB.unit)).toBeNull();
    expect(potongKartuLahan(m, p, b, HARI, lahanA, idB.siklus)?.pantau.unit_id).toBe(lahanA);
    const opsi = await muatOpsiTimeline(k.kxA, m, HARI, idB.siklus);
    const timeline = potongTimeline(m, p, b, HARI, idB.siklus, { opsi, sidik: await muatSidikTimeline(k.kxA, m, HARI, idB.siklus), lahan: idB.unit });
    expect(timeline.lahan_terpilih).toBeNull();
    expect(await muatHalamanPustaka(k.kxA, idB.pustaka)).toBeNull();
    expect(await muatTemplat(k.kxA, idB.templat_timeline)).toBeNull();
    // Pratinjau Susun pos untuk musim asing: kosong "tanpa_musim"; satu-satunya jejak id B adalah gema isian itu sendiri.
    const susun = await muatPratinjauSusun(k.kxA, hasil, idB.siklus);
    if (susun) {
      expect([susun.kosong, susun.baris, susun.lahan, susun.pos_isian]).toEqual(["tanpa_musim", [], [], []]);
      expect(JSON.stringify({ ...susun, siklus_id: null })).not.toContain(idB.siklus);
    }
    const pustaka = await muatPustaka(k.kxA);
    const semua = JSON.stringify({ lahan, opsi, timeline, pustaka, jadwal: potongJadwal(m, p, b, HARI) });
    for (const x of [idB.siklus, idB.unit, idB.timeline, idB.fase_tanam, idB.templat_timeline, idB.pustaka, idB.bahan, idB.jenis_kerja]) expect(semua).not.toContain(x);
  });

  it("isian Catat kegiatan dari jadwal (S-4): baris atau lahan kebun B → null; kontrol positif kebun A terisi", async () => {
    await A.buat(k.kxA, "kelola_musim", T.tanam, { siklus_id: musimA, unit_id: lahanA, tanggal_tanam: "2026-12-01" } as any);
    const barisA = ((await A.buat(k.kxA, "atur_usaha", T.timeline, { siklus_id: musimA, hst: 5, kegiatan: "Kegiatan A", urutan: 1 } as any)) as any).id;
    const hasil = await A.hitungUsaha(k.kxA, { hariIni: HARI });
    const m = masukanTanaman(hasil);
    const b = bolehTanamanKx(k.kxA);
    const ok = isianDariJadwal(m, b, HARI, { baris: barisA, lahan: lahanA });
    expect(ok).toMatchObject({ timeline_id: barisA, unit_id: lahanA, tanggal: "2026-12-06", status: "rencana" });
    expect(isianDariJadwal(m, b, HARI, { baris: idB.timeline, lahan: lahanA })).toBeNull();
    expect(isianDariJadwal(m, b, HARI, { baris: barisA, lahan: idB.unit })).toBeNull();
    expect(isianDariJadwal(m, b, HARI, { baris: idB.timeline, lahan: idB.unit, tanggal: "2026-12-06" })).toBeNull();
    // Baris musim lain di kebun A sendiri juga tidak dipakai.
    expect(isianDariJadwal(m, b, HARI, { baris: idA.timeline, lahan: lahanA })).toBeNull();
  });
});
