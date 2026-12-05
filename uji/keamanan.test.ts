/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji regresi temuan tinjauan keamanan Tahap 0: tautan dan undangan diperiksa ulang saat dipakai,
 * pencabutan saat anggota dikeluarkan, pembatas masuk serentak, tujuan "lanjut", dan pemilik lampiran.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { jalurLokal } from "@/app/_server/jalur";
import { penontonDari } from "@/inti/tampil/dashboard";
import { muatLaporan, muatTutupBuku, pilihMusimLaba, pilihMusimTutup, potongLaba, potongTutupBuku } from "@/inti/tampil/laporan";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun, isiSemuaTabel } from "./bantu/kebun";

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
