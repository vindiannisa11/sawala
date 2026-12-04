/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji akses (RANCANGAN §12): isolasi antar-kebun, batas peran, undangan, dan riwayat.
 * Kriteria selesai Tahap 0: dua akun dibuat lewat undangan (Pemodal dan Pengelola satu kebun),
 * dan uji isolasi antar-kebun lulus.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { getTableName, eq, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun, isiSemuaTabel } from "./bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let idA: Record<string, string>;
let idB: Record<string, string>;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  idA = await isiSemuaTabel(k.kxA);
  idB = await isiSemuaTabel(k.kxB);
});
afterAll(() => u?.tutup());

describe("kriteria selesai Tahap 0", () => {
  it("Pemodal dan Pengelola masuk lewat undangan ke satu kebun", async () => {
    const anggota = await A.daftarAnggota(k.kxA);
    const peran = anggota.map((a) => [a.nama, a.peran]).sort();
    expect(peran).toEqual([
      ["Pemodal A", "pemodal"],
      ["Pengelola A", "pengelola"],
    ]);
    expect(k.kxPA.peran).toBe("pengelola");
    // Keduanya bisa masuk dengan sandinya
    expect(await A.masuk(u.db, "pemodal.a@contoh.test", "sandi-rahasia-1")).not.toBeNull();
    expect(await A.masuk(u.db, "+62 813-3333-4444", "sandi-rahasia-2")).not.toBeNull();
    expect(await A.masuk(u.db, "081333334444", "salah-sandi")).toBeNull();
  });
});

describe("isolasi antar-kebun", () => {
  it("perlengkapan uji mencakup setiap tabel milik usaha", () => {
    const semua = A.semuaTabelUsaha().map((t) => getTableName(t)).sort();
    expect(Object.keys(idA).sort()).toEqual(semua);
    expect(semua.length).toBeGreaterThanOrEqual(30);
  });

  it("bukan anggota tidak bisa membuat konteks kebun lain", async () => {
    await expect(A.konteksUsaha(u.db, k.pemodalA, k.usahaB)).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.konteksUsaha(u.db, k.pengelolaA, k.usahaB)).rejects.toBeInstanceOf(A.AksesDitolak);
    // Admin situs tidak otomatis bisa melihat isi kebun
    await expect(A.konteksUsaha(u.db, k.admin, k.usahaA)).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  for (const nama of [
    "unit", "tahun_usaha", "siklus", "kategori", "sub_kategori", "satuan", "bahan", "jenis_kegiatan", "pilihan",
    "nota", "hutang", "aset", "transaksi", "lampiran", "dana_operasional", "penjualan", "anggaran_pos",
    "anggaran_pos_unit", "tutup_buku", "pembayaran_bagi_hasil", "kegiatan", "pemakaian_bahan", "tanam",
    "parameter_tanam", "fase_tanam", "jenis_kerja", "timeline", "templat_timeline", "templat_timeline_baris", "pustaka",
  ]) {
    it(`tabel ${nama}: kebun A tidak bisa membaca, mengubah, atau menghapus baris kebun B`, async () => {
      const tabel = A.tabelUsahaBernama(nama)!;
      expect(tabel, `tabel ${nama} terdaftar`).toBeDefined();
      const milikB = idB[nama];
      const daftarA = await A.daftar(k.kxA, tabel, { termasukTerhapus: true });
      expect(daftarA.some((r: any) => r.id === milikB)).toBe(false);
      expect(daftarA.every((r: any) => r.usaha_id === k.usahaA)).toBe(true);
      expect(await A.ambil(k.kxA, tabel, milikB, { termasukTerhapus: true })).toBeNull();
      await expect(A.ubah(k.kxA, "atur_usaha", tabel, milikB, {} as any)).rejects.toBeInstanceOf(A.TidakDitemukan);
      await expect(A.hapus(k.kxA, "atur_usaha", tabel, milikB)).rejects.toBeInstanceOf(A.TidakDitemukan);
      // Baris B tetap utuh
      expect(await A.ambil(k.kxB, tabel, milikB)).not.toBeNull();
    });
  }

  it("rujukan ke baris kebun lain ditolak lapisan akses", async () => {
    await expect(
      A.buat(k.kxA, "atur_usaha", S.sub_kategori, { nama: "Curang", kategori_id: idB.kategori, jenis: "biaya_umum" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    await expect(
      A.ubah(k.kxA, "atur_usaha", S.bahan, idA.bahan, { satuan_pakai_id: idB.satuan }),
    ).rejects.toBeInstanceOf(A.GalatData);
  });

  it("rujukan ke baris kebun lain ditolak basis data (kunci tamu majemuk)", async () => {
    // Menulis langsung, melewati lapisan akses: basis data sendiri harus menolak.
    await expect(
      k.kxA.db.insert(S.sub_kategori).values({
        usaha_id: k.usahaA,
        kategori_id: idB.kategori,
        nama: "Curang",
        jenis: "biaya_umum",
      }),
    ).rejects.toThrow();
  });

  it("usaha_id dari isian diabaikan: baris selalu milik kebun konteks", async () => {
    const r: any = await A.buat(k.kxA, "atur_usaha", S.pilihan, { daftar: "cuaca", nama: "Coba", usaha_id: k.usahaB } as any);
    expect(r.usaha_id).toBe(k.usahaA);
    const r2: any = await A.ubah(k.kxA, "atur_usaha", S.pilihan, r.id, { usaha_id: k.usahaB, nama: "Coba 2" } as any);
    expect(r2.usaha_id).toBe(k.usahaA);
  });

  it("riwayat kebun A tidak memuat baris kebun B", async () => {
    const rA = await A.riwayatUsaha(k.kxA, { batas: 1000 });
    expect(rA.length).toBeGreaterThan(0);
    expect(rA.every((r) => r.usaha_id === k.usahaA)).toBe(true);
    expect(rA.some((r) => Object.values(idB).includes(r.baris_id))).toBe(false);
  });

  it("anggota dan undangan kebun lain tidak bisa diutak-atik", async () => {
    const anggotaB = await A.daftarAnggota(k.kxB);
    await expect(A.keluarkanAnggota(k.kxA, anggotaB[0].id)).rejects.toBeInstanceOf(A.GalatData);
    const undB = await A.buatUndanganAnggota(k.kxB, { peran: "pengelola" });
    await expect(A.cabutUndangan(k.kxA, undB.undangan.id)).rejects.toBeInstanceOf(A.GalatData);
    expect((await A.daftarUndanganTerbuka(k.kxA)).some((x) => x.id === undB.undangan.id)).toBe(false);
    await expect(A.buatTautanAturUlang(k.kxA, k.pemodalB.id)).rejects.toBeInstanceOf(A.GalatData);
  });
});

describe("batas peran", () => {
  it("Pengelola tidak bisa mengatur kebun, mengundang, atau melihat riwayat", async () => {
    await expect(A.buat(k.kxPA, "atur_usaha", S.kategori, { nama: "X" })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.ubah(k.kxPA, "atur_usaha", S.kategori, idA.kategori, { nama: "X" })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.buatUndanganAnggota(k.kxPA, { peran: "pemodal" })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.riwayatUsaha(k.kxPA)).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.ubahPengaturanUsaha(k.kxPA, { porsi_pengelola: 0.9 })).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  it("Pengelola boleh menambah bahan dan satuan (tambah_daftar_lapangan)", async () => {
    const s: any = await A.buat(k.kxPA, "tambah_daftar_lapangan", S.satuan, { nama: "Ikat" });
    expect(s.usaha_id).toBe(k.usahaA);
    expect(s.dibuat_oleh).toBe(k.pengelolaA.id);
  });

  it("periksa_entri (tandai diperiksa) hanya Pemodal, apa pun sakelarnya", () => {
    const peng = { ...k.kxPA.pengaturan, ...A.SETELAN_CEPAT.semua_terbuka, izin_catat_kas_pemodal: true };
    expect(A.boleh("pengelola", peng, "periksa_entri")).toBe(false);
    expect(A.bolehKx(k.kxPA, "periksa_entri")).toBe(false);
    expect(A.bolehKx(k.kxA, "periksa_entri")).toBe(true);
  });

  it("buku kiriman bukan tabel data usaha (tidak ikut riwayat, isolasi diuji di keamanan dan kirim)", () => {
    expect(A.tabelUsahaBernama("kiriman_klien")).toBeUndefined();
  });

  it("sakelar izin Pemodal dihormati", () => {
    const peng = { ...k.kxPA.pengaturan };
    expect(A.boleh("pengelola", peng, "catat_kas_pemodal")).toBe(false);
    expect(A.boleh("pengelola", { ...peng, izin_catat_kas_pemodal: true }, "catat_kas_pemodal")).toBe(true);
    expect(A.bolehLihat("pengelola", peng, "laba_bagi_hasil")).toBe(false);
    expect(A.bolehLihat("pengelola", { ...peng, ...A.SETELAN_CEPAT.termasuk_bagi_hasil }, "laba_bagi_hasil")).toBe(true);
  });
});

describe("undangan dan sandi", () => {
  it("undangan hanya bisa dipakai sekali, juga bila dipakai bersamaan", async () => {
    const { token } = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    const hasil = await Promise.allSettled([
      A.terimaUndanganAkunBaru(u.db, token, { nama: "Satu", pengenal: "satu@contoh.test", sandi: "sandi-rahasia-3" }),
      A.terimaUndanganAkunBaru(u.db, token, { nama: "Dua", pengenal: "dua@contoh.test", sandi: "sandi-rahasia-4" }),
    ]);
    expect(hasil.filter((h) => h.status === "fulfilled").length).toBe(1);
    expect((await A.infoUndangan(u.db, token)).sah).toBe(false);
  });

  it("undangan kedaluwarsa atau dicabut ditolak", async () => {
    const { token, undangan } = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    await A.cabutUndangan(k.kxA, undangan.id);
    await expect(
      A.terimaUndanganAkunBaru(u.db, token, { nama: "Tiga", pengenal: "tiga@contoh.test", sandi: "sandi-rahasia-5" }),
    ).rejects.toBeInstanceOf(A.GalatData);
    const lain = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
    await k.kxA.db.update(S.undangan).set({ kedaluwarsa: "2000-01-01T00:00:00.000Z" }).where(eq(S.undangan.id, lain.undangan.id));
    expect(await A.infoUndangan(u.db, lain.token)).toMatchObject({ sah: false });
  });

  it("akun yang sudah ada menerima undangan kebun lain", async () => {
    const { token } = await A.buatUndanganAnggota(k.kxB, { peran: "pengelola" });
    await A.terimaUndanganAkunAda(u.db, token, k.pengelolaA);
    const kebun = await A.usahaSaya(u.db, k.pengelolaA);
    expect(kebun.map((x) => x.id).sort()).toEqual([k.usahaA, k.usahaB].sort());
  });

  it("Pemodal tidak bisa mengatur ulang sandi anggota yang juga anggota kebun lain", async () => {
    // pengelolaA kini anggota kebun A dan B; Pemodal A bukan Pemodal B
    await expect(A.buatTautanAturUlang(k.kxA, k.pengelolaA.id)).rejects.toBeInstanceOf(A.AksesDitolak);
    // Admin situs bisa
    const { token } = await A.buatTautanAturUlangAdmin(u.db, k.admin, k.pengelolaA.id);
    const sesiBaru = await A.aturUlangSandi(u.db, token, "sandi-baru-123");
    expect(await A.penggunaDariToken(u.db, sesiBaru.token)).toMatchObject({ id: k.pengelolaA.id });
    expect(await A.masuk(u.db, "081333334444", "sandi-baru-123")).not.toBeNull();
    // Tautan tidak bisa dipakai dua kali
    await expect(A.aturUlangSandi(u.db, token, "sandi-lain-123")).rejects.toBeInstanceOf(A.GalatData);
  });

  it("Pengelola tidak boleh membuat kebun; Pemodal boleh", async () => {
    const p = (await A.cariPenggunaLewatPengenal(u.db, "satu@contoh.test")) ?? (await A.cariPenggunaLewatPengenal(u.db, "dua@contoh.test"));
    expect(await A.bolehBuatUsaha(u.db, p!)).toBe(false);
    await expect(A.buatUsaha(u.db, p!, { nama: "Liar", modul: "tanaman", isi_awal: null })).rejects.toBeInstanceOf(A.AksesDitolak);
    expect(await A.bolehBuatUsaha(u.db, k.pemodalA)).toBe(true);
  });

  it("pengenal masuk dibakukan", () => {
    expect(A.bakukanPengenal("0812-3456-7890")).toBe("6281234567890");
    expect(A.bakukanPengenal("+62 812 3456 7890")).toBe("6281234567890");
    expect(A.bakukanPengenal("  Nama@Contoh.TEST ")).toBe("nama@contoh.test");
    expect(A.bakukanPengenal("12345")).toBeNull();
    expect(A.bakukanPengenal("bukan email")).toBeNull();
  });

  it("pemodal terakhir tidak bisa dikeluarkan", async () => {
    const anggota = await A.daftarAnggota(k.kxB);
    const pemodal = anggota.find((a) => a.peran === "pemodal")!;
    await expect(A.keluarkanAnggota(k.kxB, pemodal.id)).rejects.toBeInstanceOf(A.GalatData);
  });
});

describe("integritas dan riwayat", () => {
  it("baris induk yang sudah dipakai tidak bisa dihapus", async () => {
    await expect(A.hapus(k.kxA, "atur_usaha", S.kategori, idA.kategori)).rejects.toThrow(/Nonaktifkan/);
    const lepas: any = await A.buat(k.kxA, "atur_usaha", S.kategori, { nama: "Sementara" });
    await A.hapus(k.kxA, "atur_usaha", S.kategori, lepas.id);
    expect(await A.ambil(k.kxA, S.kategori, lepas.id)).toBeNull();
    expect(await A.ambil(k.kxA, S.kategori, lepas.id, { termasukTerhapus: true })).not.toBeNull();
  });

  it("rujukan ke baris yang sudah dihapus ditolak", async () => {
    const lepas: any = await A.buat(k.kxA, "atur_usaha", S.kategori, { nama: "Dihapus" });
    await A.hapus(k.kxA, "atur_usaha", S.kategori, lepas.id);
    await expect(
      A.buat(k.kxA, "atur_usaha", S.sub_kategori, { nama: "X", kategori_id: lepas.id, jenis: "biaya_umum" }),
    ).rejects.toBeInstanceOf(A.GalatData);
  });

  it("setiap perubahan tercatat di riwayat beserta sebelum dan sesudahnya", async () => {
    const r: any = await A.buat(k.kxA, "atur_usaha", S.pilihan, { daftar: "cuaca", nama: "Gerimis" });
    await A.ubah(k.kxA, "atur_usaha", S.pilihan, r.id, { nama: "Gerimis tipis" });
    await A.hapus(k.kxA, "atur_usaha", S.pilihan, r.id);
    const jejak = await A.riwayatUsaha(k.kxA, { tabel: "pilihan", baris_id: r.id });
    expect(jejak.map((j) => j.aksi).sort()).toEqual(["buat", "hapus", "ubah"]);
    const ubahan = jejak.find((j) => j.aksi === "ubah")!;
    expect(JSON.parse(ubahan.sebelum!).nama).toBe("Gerimis");
    expect(JSON.parse(ubahan.sesudah!).nama).toBe("Gerimis tipis");
    expect(ubahan.pengguna_id).toBe(k.pemodalA.id);
  });

  it("perubahan yang gagal tidak meninggalkan riwayat", async () => {
    const sebelum = await k.kxA.db.select({ n: sql<number>`count(*)` }).from(S.riwayat);
    await expect(
      A.buat(k.kxA, "atur_usaha", S.sub_kategori, { nama: "Gagal", kategori_id: idB.kategori, jenis: "biaya_umum" }),
    ).rejects.toThrow();
    const sesudah = await k.kxA.db.select({ n: sql<number>`count(*)` }).from(S.riwayat);
    expect(sesudah[0].n).toBe(sebelum[0].n);
  });
});

describe("pembatas percobaan masuk", () => {
  it("mengunci pengenal setelah 5 kali gagal", async () => {
    for (let i = 0; i < 5; i++) expect(await A.masuk(u.db, "pemodal.a@contoh.test", "salah-" + i)).toBeNull();
    await expect(A.masuk(u.db, "pemodal.a@contoh.test", "sandi-rahasia-1")).rejects.toBeInstanceOf(A.GalatData);
    // Pengenal lain tidak ikut terkunci
    expect(await A.masuk(u.db, "0812-1111-2222", "sandi-rahasia-1")).not.toBeNull();
  });
});

describe("musim berjalan", () => {
  it("musim yang dipilih sebagai musim berjalan tidak bisa dihapus", async () => {
    await A.ubahPengaturanUsaha(k.kxB, { siklus_berjalan_id: idB.siklus });
    // siklus B dirujuk juga oleh baris lain; pakai musim baru agar hanya pengaturan yang merujuk
    const th: any = await A.buat(k.kxB, "atur_usaha", S.tahun_usaha, { nama: "2027/28", mulai: "2027-12-01", akhir: "2028-11-30" });
    const m: any = await A.buat(k.kxB, "atur_usaha", S.siklus, { nama: "Musim Baru", tahun_usaha_id: th.id });
    await A.ubahPengaturanUsaha(k.kxB, { siklus_berjalan_id: m.id });
    await expect(A.hapus(k.kxB, "atur_usaha", S.siklus, m.id)).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.ubahPengaturanUsaha(k.kxB, { siklus_berjalan_id: idA.siklus })).rejects.toBeInstanceOf(A.GalatData);
  });
});
