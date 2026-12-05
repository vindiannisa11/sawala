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
// Tahap 6 (H-2, H-3): mata-mata hashSandi/cocokSandi; perilaku asli tetap jalan.
vi.mock("@/inti/akses/sandi", async (asli) => {
  const m = await asli<typeof import("@/inti/akses/sandi")>();
  return { ...m, hashSandi: vi.fn(m.hashSandi), cocokSandi: vi.fn(m.cocokSandi) };
});
import * as Sandi from "@/inti/akses/sandi";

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

// ---------------------------------------------------------------------------
// Tahap 6 (slice AM): rancangan §8.4 baris 1-4, D-11, D-13, H-1..H-4; kritik aman A-7, AB-4, AB-18, AB-19; kritik ux W-9.
// Setiap kasus memakai pengenal dan IP sendiri (basis data dipakai bersama seluruh berkas).
// ---------------------------------------------------------------------------
describe("Tahap 6: pembatas masuk di basis data (D-13)", () => {
  const MENIT = 60 * 1000;
  const tidurAsli = A.jedaPercobaan.tidur;
  const jeda: number[] = [];

  beforeAll(() => {
    A.jedaPercobaan.tidur = async (ms: number) => {
      jeda.push(ms);
    };
  });
  afterAll(() => {
    A.jedaPercobaan.tidur = tidurAsli;
  });

  it("kunci p|ip sesudah 5 tidak mengunci pengenal yang sama dari IP lain; jendela berlalu → boleh lagi", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    const ip1 = "203.0.113.10";
    for (let i = 0; i < 5; i++) expect(await A.masuk(u.db, p.pengenal_masuk, "salah-" + i, { ip: ip1 })).toBeNull();
    await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: ip1 })).rejects.toThrow(/Terlalu banyak percobaan/);
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "203.0.113.11" })).not.toBeNull();
    // Waktu epoch, bukan teks WIB: 16 menit kemudian kunci p|ip terbuka.
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 16 * MENIT);
      expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: ip1 })).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ember IP mengunci sesudah 30 kegagalan lintas pengenal, juga untuk akun sah", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    const ip = "198.51.100.7";
    for (let i = 0; i < 30; i++) expect(await A.masuk(u.db, `acak${i}.ip@contoh.test`, "salah-salah", { ip })).toBeNull();
    await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip })).rejects.toThrow(/Terlalu banyak percobaan/);
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "198.51.100.8" })).not.toBeNull();
  });

  it("ember pengenal global mengunci sesudah 20/jam lintas IP; jaringan yang pernah berhasil tetap boleh (AB-4)", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "192.0.2.50" })).not.toBeNull();
    for (let i = 0; i < 20; i++) expect(await A.masuk(u.db, p.pengenal_masuk, "salah", { ip: `10.${i}.0.1` })).toBeNull();
    await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "10.200.0.1" })).rejects.toThrow(/Terlalu banyak percobaan/);
    // Pemilik akun dari jaringan /24 yang pernah berhasil masuk tidak ikut terkunci oleh orang lain.
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "192.0.2.99" })).not.toBeNull();
  });

  it("berhasil menghapus hanya p|ip; ember ip dan p dikurangi satu", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    const ip = "203.0.113.77";
    const [kPip, kIp, kP] = A.kunciMasuk(p.pengenal_masuk, ip);
    for (let i = 0; i < 2; i++) await A.masuk(u.db, p.pengenal_masuk, "salah", { ip });
    expect((await A.bacaPercobaan(u.db, kPip))?.gagal).toBe(2);
    await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip });
    expect(await A.bacaPercobaan(u.db, kPip)).toBeNull();
    expect((await A.bacaPercobaan(u.db, kIp))?.gagal).toBe(2);
    expect((await A.bacaPercobaan(u.db, kP))?.gagal).toBe(2);
  });

  it("A-7: tanpa IP, 150 kegagalan hanya menambah jeda (paling lama 5 detik); masuk sah dengan pengenal lain tetap berhasil", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    for (let i = 0; i < 150; i++) {
      const r = await A.catatPercobaan(u.db, { kunci: ["tanpa-ip"] });
      expect(r.boleh).toBe(true);
    }
    jeda.length = 0;
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9")).not.toBeNull();
    expect(jeda).toEqual([A.JEDA_MAKS_MS]);
    expect((await A.bacaPercobaan(u.db, "tanpa-ip"))?.kunci_sampai_ms ?? null).toBeNull();
    // Bersihkan agar kasus lain tanpa IP tidak ikut terjeda.
    await u.db.delete(S.percobaan_masuk).where(eq(S.percobaan_masuk.kunci, "tanpa-ip"));
  });

  it("tanpa IP, satu pengenal tetap terkunci sesudah 5 kegagalan (ember pip:…|-)", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    for (let i = 0; i < 5; i++) expect(await A.masuk(u.db, p.pengenal_masuk, "salah-" + i)).toBeNull();
    await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9")).rejects.toBeInstanceOf(A.GalatData);
  });

  // Perbaikan tinjauan Tahap 6 (temuan 1-3).
  it("IPv6 yang berganti di dalam satu /64 tetap satu ember pip:/ip: (bukan /128)", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    for (let i = 0; i < 5; i++) expect(await A.masuk(u.db, p.pengenal_masuk, "salah-" + i, { ip: `2001:db8:61:2::${(i + 1).toString(16)}` })).toBeNull();
    await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "2001:db8:61:2::c7" })).rejects.toThrow(/Terlalu banyak percobaan/);
    // /64 lain (di /48 yang sama) tidak ikut terkunci oleh ember pip:.
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "2001:db8:61:3::1" })).not.toBeNull();
    expect(A.kunciIp("2001:DB8:61:2:aaaa:bbbb:cccc:1")).toBe(A.kunciIp("2001:db8:61:2::9"));
    expect(A.kunciIp("::ffff:203.0.113.9")).toBe("ip:203.0.113.9");
    expect(A.kunciIp("203.0.113.9")).toBe("ip:203.0.113.9");
  });

  it("jaringan dikenal tidak membebaskan ember pengenal: penyerang di /48 yang sama tertahan ember pj: (20/jam)", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "2001:db8:62:1::1" })).not.toBeNull();
    // Setiap percobaan dari /64 lain di /48 yang sama: pip: dan ip: selalu baru, jadi hanya pj: yang menahan.
    for (let i = 0; i < 20; i++) {
      expect(await A.masuk(u.db, p.pengenal_masuk, "salah", { ip: `2001:db8:62:${(i + 16).toString(16)}::1` })).toBeNull();
    }
    await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "2001:db8:62:99::1" })).rejects.toThrow(/Terlalu banyak percobaan/);
  });

  it("jaringan dikenal berlaku lebih lama dari umur sesi: masuk lagi pada hari 30 + 1 menit dari jaringan yang sama", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "198.18.5.10" })).not.toBeNull();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 30 * 24 * 60 * MENIT + MENIT);
      for (let i = 0; i < 20; i++) expect(await A.masuk(u.db, p.pengenal_masuk, "salah", { ip: `10.${i}.7.1` })).toBeNull();
      await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "10.250.7.1" })).rejects.toThrow(/Terlalu banyak percobaan/);
      expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "198.18.5.20" })).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("jejak yang membuat sesi (ganti sandi, atur ulang, undangan) ikut menandai jaringan dikenal", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    expect(await A.jaringanPernahMasuk(u.db, p.id, "198.18.6.1")).toBe(false);
    await A.catatJejak(u.db, { pengguna_id: p.id, jenis: "gagal", ip: "198.18.6.2" });
    expect(await A.jaringanPernahMasuk(u.db, p.id, "198.18.6.1")).toBe(false);
    for (const [jenis, ip] of [
      ["ganti_sandi", "198.18.7.2"],
      ["atur_ulang", "198.18.8.2"],
      ["undangan_dipakai", "198.18.9.2"],
    ] as const) {
      await A.catatJejak(u.db, { pengguna_id: p.id, jenis, ip });
      expect(await A.jaringanPernahMasuk(u.db, p.id, ip.replace(/\.2$/, ".77"))).toBe(true);
    }
  });

  it("penolakan 'server sibuk' tidak dihitung sebagai kegagalan: 5 kali sibuk lalu sandi benar tetap masuk", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    const ip = "203.0.113.150";
    let lepas!: () => void;
    const tahan = new Promise<void>((r) => (lepas = r));
    const jalan = Array.from({ length: A.SANDI_SERENTAK + A.SANDI_ANTRE }, () => A.denganGiliranSandi(() => tahan));
    await Promise.resolve();
    try {
      for (let i = 0; i < 5; i++) await expect(A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip })).rejects.toThrow(A.PESAN_SIBUK);
    } finally {
      lepas();
      await Promise.all(jalan);
    }
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip })).not.toBeNull();
    const [kPip] = A.kunciMasuk(p.pengenal_masuk, ip);
    expect(await A.bacaPercobaan(u.db, kPip)).toBeNull();
  });
});

describe("Tahap 6: batas panjang, pencarian tautan sebelum scrypt, semafor (H-2, H-3)", () => {
  it("isian masuk 1 MB ditolak tanpa cocokSandi maupun hashSandi", async () => {
    const besar = "a".repeat(1024 * 1024);
    vi.mocked(Sandi.cocokSandi).mockClear();
    vi.mocked(Sandi.hashSandi).mockClear();
    expect(await A.masuk(u.db, besar, "sandi-rahasia-9", { ip: "203.0.113.200" })).toBeNull();
    expect(await A.masuk(u.db, "besar@contoh.test", besar, { ip: "203.0.113.201" })).toBeNull();
    expect(Sandi.cocokSandi).not.toHaveBeenCalled();
    expect(Sandi.hashSandi).not.toHaveBeenCalled();
    // Kunci ember tidak memuat isian mentah.
    expect(await A.bacaPercobaan(u.db, `p:${besar}`)).toBeNull();
    expect((await A.bacaPercobaan(u.db, "p:tidak-sah"))?.gagal).toBeGreaterThanOrEqual(1);
  });

  it("token atur ulang berpola sah tetapi tidak dikenal → ditolak tanpa hashSandi", async () => {
    vi.mocked(Sandi.hashSandi).mockClear();
    await expect(A.aturUlangSandi(u.db, Sandi.tokenBaru(), "sandi-baru-123", { ip: "203.0.113.202" })).rejects.toBeInstanceOf(A.GalatData);
    await expect(
      A.terimaUndanganAkunBaru(u.db, Sandi.tokenBaru(), { nama: "Siapa", pengenal: "siapa.saja@contoh.test", sandi: "sandi-rahasia-9" }, { ip: "203.0.113.202" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    expect(Sandi.hashSandi).not.toHaveBeenCalled();
  });

  it("semafor scrypt: 4 berjalan, 50 antre, panggilan ke-55 ditolak dengan pesan sibuk", async () => {
    let lepas!: () => void;
    const tahan = new Promise<void>((r) => (lepas = r));
    const jalan = Array.from({ length: 54 }, () => A.denganGiliranSandi(() => tahan));
    await Promise.resolve();
    expect(A.keadaanGiliranSandi()).toEqual({ jalan: 4, antre: 50 });
    await expect(A.denganGiliranSandi(async () => 1)).rejects.toThrow(A.PESAN_SIBUK);
    lepas();
    await Promise.all(jalan);
    expect(A.keadaanGiliranSandi()).toEqual({ jalan: 0, antre: 0 });
    expect(await A.denganGiliranSandi(async () => 7)).toBe(7);
  });
});

describe("Tahap 6: akun nonaktif, ganti sandi, keluar semua (§8.4 baris 3-4)", () => {
  it("akun nonaktif: sesi tidak berlaku dan masuk ditolak dengan pesan umum (null)", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    const sesi = (await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "203.0.113.30" }))!;
    expect(await A.penggunaDariToken(u.db, sesi.token)).not.toBeNull();
    await u.db.update(S.pengguna).set({ aktif: false }).where(eq(S.pengguna.id, p.id));
    expect(await A.penggunaDariToken(u.db, sesi.token)).toBeNull();
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "203.0.113.31" })).toBeNull();
  });

  it("gantiSandi terkunci sesudah 5 kali salah", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    for (let i = 0; i < 5; i++) await expect(A.gantiSandi(u.db, p, "salah-" + i, "sandi-baru-123")).rejects.toThrow("Kata sandi lama salah.");
    await expect(A.gantiSandi(u.db, p, "sandi-rahasia-9", "sandi-baru-123")).rejects.toThrow(/Terlalu banyak percobaan/);
    // Sandi tidak berubah.
    expect(await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "203.0.113.32" })).not.toBeNull();
  });

  it("keluarSemua menghapus semua sesi pengguna itu dan tidak menyentuh pengguna lain; sisakanToken menyisakan satu", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    const lain = await anggotaBaru(k.kxA, "pengelola");
    const sesiP = [];
    for (let i = 0; i < 3; i++) sesiP.push((await A.masuk(u.db, p.pengenal_masuk, "sandi-rahasia-9", { ip: "203.0.113.40" }))!);
    const sesiLain = (await A.masuk(u.db, lain.pengenal_masuk, "sandi-rahasia-9", { ip: "203.0.113.41" }))!;
    expect(await A.keluarSemua(u.db, p, { sisakanToken: sesiP[0].token })).toBeGreaterThanOrEqual(2);
    expect(await A.penggunaDariToken(u.db, sesiP[0].token)).not.toBeNull();
    expect(await A.penggunaDariToken(u.db, sesiP[1].token)).toBeNull();
    await A.keluarSemua(u.db, p);
    for (const s of sesiP) expect(await A.penggunaDariToken(u.db, s.token)).toBeNull();
    expect((await A.penggunaDariToken(u.db, sesiLain.token))?.id).toBe(lain.id);
  });

  it("AB-18: buat-admin pada admin yang pernah dinonaktifkan mengaktifkannya lagi", async () => {
    const id = await A.buatAdminSitus(u.db, { nama: "Admin Lama", pengenal: "admin.lama@contoh.test" });
    await u.db.update(S.pengguna).set({ aktif: false }).where(eq(S.pengguna.id, id));
    expect(await A.buatAdminSitus(u.db, { nama: "Admin Lama", pengenal: "admin.lama@contoh.test" })).toBe(id);
    const [b] = await u.db.select({ aktif: S.pengguna.aktif, admin: S.pengguna.admin_situs }).from(S.pengguna).where(eq(S.pengguna.id, id));
    expect(b).toEqual({ aktif: true, admin: true });
  });
});

describe("Tahap 6: infoUndangan.kode (D-11; kritik aman AB-17; kritik ux W-9)", () => {
  it("tidak dikenal → hanya sah, alasan, kode", async () => {
    const info = await A.infoUndangan(u.db, Sandi.tokenBaru());
    expect(info).toEqual({ sah: false, alasan: "Tautan tidak dikenal.", kode: "tidak_dikenal" });
  });

  it("dicabut, dipakai, kedaluwarsa; tanpa nama kebun; dipakai_oleh_anda hanya untuk pemakainya", async () => {
    const dicabut = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    await A.cabutUndangan(k.kxA, dicabut.undangan.id);
    const iDicabut = await A.infoUndangan(u.db, dicabut.token);
    expect(iDicabut).toMatchObject({ sah: false, kode: "dicabut" });

    const kadaluarsa = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    await u.db.update(S.undangan).set({ kedaluwarsa: "2020-01-01T00:00:00.000Z" }).where(eq(S.undangan.id, kadaluarsa.undangan.id));
    expect(await A.infoUndangan(u.db, kadaluarsa.token)).toMatchObject({ sah: false, kode: "kedaluwarsa" });

    nomor += 1;
    const und = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    const sesi = await A.terimaUndanganAkunBaru(u.db, und.token, { nama: `Orang ${nomor}`, pengenal: `orang${nomor}@contoh.test`, sandi: "sandi-rahasia-9" });
    const pemakai = (await A.penggunaDariToken(u.db, sesi.token))!;
    const untukPemakai = await A.infoUndanganUntuk(u.db, und.token, pemakai);
    expect(untukPemakai).toMatchObject({ sah: false, kode: "dipakai", dipakai_oleh_anda: true, jenis: "anggota_usaha", usaha_id: k.usahaA });
    const untukLain = await A.infoUndanganUntuk(u.db, und.token, k.pemodalB);
    expect(untukLain).toEqual({ sah: false, alasan: "Tautan ini sudah dipakai.", kode: "dipakai" });
    expect(await A.infoUndangan(u.db, und.token)).toEqual({ sah: false, alasan: "Tautan ini sudah dipakai.", kode: "dipakai" });

    const semua = JSON.stringify([iDicabut, untukLain]);
    expect(semua).not.toContain("Kebun A");
  });

  it("kebun diarsipkan → kebun_nonaktif; pembuat bukan lagi Pemodal → pembuat_tidak_berlaku", async () => {
    const [arsip] = await u.db.insert(S.usaha).values({ nama: "Kebun Arsip Rahasia", modul: "tanaman", diarsipkan: true }).returning();
    const token = Sandi.tokenBaru();
    await u.db.insert(S.undangan).values({ jenis: "anggota_usaha", usaha_id: arsip.id, peran: "pengelola", token_hash: Sandi.hashToken(token), kedaluwarsa: "2099-01-01T00:00:00.000Z" });
    const iArsip = await A.infoUndangan(u.db, token);
    expect(iArsip).toMatchObject({ sah: false, kode: "kebun_nonaktif" });
    expect(JSON.stringify(iArsip)).not.toContain("Kebun Arsip Rahasia");

    const p2 = await anggotaBaru(k.kxA, "pemodal");
    const kx2 = await A.konteksUsaha(u.db, p2, k.usahaA);
    const und = await A.buatUndanganAnggota(kx2, { peran: "pengelola" });
    expect((await A.infoUndangan(u.db, und.token)).sah).toBe(true);
    await u.db.update(S.anggota).set({ aktif: false }).where(and(eq(S.anggota.usaha_id, k.usahaA), eq(S.anggota.pengguna_id, p2.id)));
    expect(await A.infoUndangan(u.db, und.token)).toMatchObject({ sah: false, kode: "pembuat_tidak_berlaku" });
  });
});

describe("Tahap 6: akun yang ada menerima undangan Pemodal baru (D-11, W-9)", () => {
  async function hitung() {
    const tabel = [S.anggota, S.riwayat, S.kiriman_klien, S.jejak_akun, S.undangan];
    const hasil: Record<string, number> = {};
    for (const t of tabel) {
      const [r] = await u.db.select({ n: sql<number>`count(*)` }).from(t as any);
      hasil[getTableName(t)] = Number(r.n);
    }
    return hasil;
  }

  it("menandai undangan terpakai, bolehBuatUsaha benar, tanpa keanggotaan; kiriman ulang → ulang:true tanpa tulisan", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    expect(await A.bolehBuatUsaha(u.db, p)).toBe(false);
    const { token } = await A.buatUndanganPemodalBaru(u.db, k.admin, "Calon Pemodal");
    const sebelum = await hitung();
    const kunci = crypto.randomBytes(16).toString("hex");
    expect(await A.terimaUndanganPemodalAkunAda(u.db, token, p, { kunci, ip: "203.0.113.60" })).toEqual({ ulang: false });
    const sesudah = await hitung();
    expect(sesudah).toEqual({ ...sebelum, jejak_akun: sebelum.jejak_akun + 1 });
    expect(await A.bolehBuatUsaha(u.db, p)).toBe(true);
    expect(await A.infoUndanganUntuk(u.db, token, p)).toMatchObject({ kode: "dipakai", dipakai_oleh_anda: true, jenis: "pemodal_baru" });
    // Kiriman ulang (kunci sama) tidak menulis apa pun.
    expect(await A.terimaUndanganPemodalAkunAda(u.db, token, p, { kunci })).toEqual({ ulang: true });
    expect(await hitung()).toEqual(sesudah);
    // Orang lain tidak bisa memakai tautan yang sama.
    const lain = await anggotaBaru(k.kxA, "pengelola");
    await expect(A.terimaUndanganPemodalAkunAda(u.db, token, lain)).rejects.toBeInstanceOf(A.GalatData);
    expect(await A.bolehBuatUsaha(u.db, lain)).toBe(false);
  });

  it("akun nonaktif ditolak dan undangan tetap terbuka; tautan anggota kebun ditolak; kunci rusak ditolak", async () => {
    const p = await anggotaBaru(k.kxA, "pengelola");
    const { token } = await A.buatUndanganPemodalBaru(u.db, k.admin, null);
    await u.db.update(S.pengguna).set({ aktif: false }).where(eq(S.pengguna.id, p.id));
    await expect(A.terimaUndanganPemodalAkunAda(u.db, token, p)).rejects.toBeInstanceOf(A.AksesDitolak);
    expect((await A.infoUndangan(u.db, token)).sah).toBe(true);

    const q = await anggotaBaru(k.kxA, "pengelola");
    const anggotaKebun = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    await expect(A.terimaUndanganPemodalAkunAda(u.db, anggotaKebun.token, q)).rejects.toThrow(/bukan undangan Pemodal baru/);
    await expect(A.terimaUndanganPemodalAkunAda(u.db, token, q, { kunci: "bukan-kunci" })).rejects.toBeInstanceOf(A.GalatData);
    expect((await A.infoUndangan(u.db, anggotaKebun.token)).sah).toBe(true);
  });
});
