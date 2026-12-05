/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji akses (RANCANGAN §12): isolasi antar-kebun, batas peran, undangan, dan riwayat.
 * Kriteria selesai Tahap 0: dua akun dibuat lewat undangan (Pemodal dan Pengelola satu kebun),
 * dan uji isolasi antar-kebun lulus.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getTableName, eq, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun, isiSemuaTabel } from "./bantu/kebun";
import { bukaMusim, tandaiGagalPanen } from "@/inti/catat/musim/musim";
import { batalkanTutupBuku, tutupBukuMusim } from "@/inti/catat/tutup/tutup";
import { catatPembayaranBagiHasil, hapusPembayaranBagiHasil, ubahPembayaranBagiHasil } from "@/inti/catat/bagi-hasil/bayar";
import { hapusPosAnggaran, simpanPosAnggaran } from "@/inti/catat/anggaran/anggaran";
import { buatAset, hapusAset, tautkanAset, ubahAset } from "@/inti/catat/aset/aset";
import { aturLahanMusim, catatKeluarRambut, catatTanam } from "@/modul/tanaman/catat/tanam";
import { salinTimeline, terapkanTemplat } from "@/modul/tanaman/catat/timeline";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { buatTemplat, hapusTemplat, simpanBarisTemplat, simpanSebagaiTemplat } from "@/modul/tanaman/catat/templat";
import { salinParameterTanam, simpanParameterTanam } from "@/modul/tanaman/catat/parameter";
import { hapusFase, tambahFase } from "@/modul/tanaman/catat/fase";
import { hapusPustaka, tambahPustaka } from "@/modul/tanaman/catat/pustaka";
import { pasangIsiAwalAgronomi } from "@/modul/tanaman/catat/isi-awal";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let idA: Record<string, string>;
let idB: Record<string, string>;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  idA = await isiSemuaTabel(k.kxA);
  idB = await isiSemuaTabel(k.kxB);
  // Tahap 6 (D-27): tabel modul jadwal_abaikan diisi di sini (perlengkapan bersama `uji/bantu/kebun.ts` milik slice lain).
  for (const [kx, id] of [[k.kxA, idA], [k.kxB, idB]] as const) {
    const r: any = await A.buat(kx, "catat_kegiatan", T.jadwal_abaikan, { siklus_id: id.siklus, timeline_id: id.timeline, unit_id: id.unit, alasan: null });
    id.jadwal_abaikan = r.id;
  }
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

  const TABEL_ISOLASI = [
    "unit", "tahun_usaha", "siklus", "kategori", "sub_kategori", "satuan", "bahan", "jenis_kegiatan", "pilihan",
    "nota", "hutang", "aset", "transaksi", "lampiran", "dana_operasional", "penjualan", "anggaran_pos",
    "anggaran_pos_unit", "tutup_buku", "pembayaran_bagi_hasil", "kegiatan", "pemakaian_bahan", "tanam",
    "parameter_tanam", "fase_tanam", "jenis_kerja", "timeline", "templat_timeline", "templat_fase",
    "templat_timeline_baris", "pustaka", "jadwal_abaikan",
  ];

  it("daftar tabel uji isolasi sama dengan semua tabel milik usaha (tabel baru wajib masuk daftar)", () => {
    expect([...TABEL_ISOLASI].sort()).toEqual(A.semuaTabelUsaha().map((t) => getTableName(t)).sort());
  });

  for (const nama of TABEL_ISOLASI) {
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

  it("tindakan perintah Tahap 4 tetap hanya Pemodal walau semua sakelar dan izin Pengelola menyala", () => {
    const peng = {
      ...k.kxPA.pengaturan, ...A.SETELAN_CEPAT.semua_terbuka,
      izin_catat_kas_pemodal: true, izin_catat_penjualan: true, izin_ubah_timeline: true,
    };
    for (const t of ["atur_usaha", "kelola_musim", "catat_bagi_hasil"] as const) {
      expect(A.boleh("pengelola", peng, t), t).toBe(false);
      expect(A.boleh("pemodal", peng, t), t).toBe(true);
    }
  });

  // Rancangan Tahap 4 §8.5 dan kritik bocor W-1: Pengelola dengan semua sakelar dan izin menyala memanggil setiap
  // perintah baru dengan isian yang akan gagal D-14/D-15/P-4/sidik basi; harapannya `AksesDitolak`, pesan tanpa
  // angka, dan banyak baris tidak berubah (termasuk riwayat dan buku kiriman). Dinyalakan irisan D.
  describe("batas peran perintah Tahap 4 (Pengelola, semua sakelar dan izin menyala)", () => {
    /** Konteks Pengelola A salinan dengan semua sakelar dan izin menyala (pengaturan basis data tidak diubah). */
    const penuh = (): A.Konteks => ({
      ...k.kxPA,
      pengaturan: {
        ...k.kxPA.pengaturan,
        ...A.SETELAN_CEPAT.semua_terbuka,
        izin_catat_kas_pemodal: true,
        izin_catat_penjualan: true,
        izin_ubah_timeline: true,
      },
    });
    let nomor = 0;
    const opsi = () => ({ hariIni: "2026-12-05", kunci: (0x7a0000 + ++nomor).toString(16).padStart(32, "0") });

    /** Potret kebun A: baris tabel sasaran (termasuk yang dihapus), riwayat, dan buku kiriman. */
    async function potret(): Promise<string> {
      const tabel = [S.siklus, S.tutup_buku, S.pembayaran_bagi_hasil, S.anggaran_pos, S.anggaran_pos_unit, S.aset, S.transaksi, S.pengaturan_usaha];
      const isi: unknown[] = [];
      for (const t of tabel) {
        const baris = await k.kxA.db.select().from(t as any).where(eq((t as any).usaha_id, k.usahaA));
        isi.push(baris.sort((a: any, b: any) => String(a.id ?? "").localeCompare(String(b.id ?? ""))));
      }
      const [r] = await k.kxA.db.select({ n: sql<number>`count(*)` }).from(S.riwayat).where(eq(S.riwayat.usaha_id, k.usahaA));
      const [kk] = await k.kxA.db.select({ n: sql<number>`count(*)` }).from(S.kiriman_klien);
      return JSON.stringify({ isi, riwayat: r.n, kiriman: kk.n });
    }

    async function ditolak(nama: string, f: () => Promise<unknown>) {
      const sebelum = await potret();
      const e = await f().then(
        () => null,
        (x: unknown) => x,
      );
      expect(e, nama).toBeInstanceOf(A.AksesDitolak);
      expect((e as Error).message, nama).not.toMatch(/\d/);
      expect(await potret(), nama).toBe(sebelum);
    }

    it("Pengelola: bukaMusim dan tandaiGagalPanen → AksesDitolak, pesan tanpa angka, baris tetap", async () => {
      const G = penuh();
      await ditolak("buka", () => bukaMusim(G, { siklus_id: idA.siklus, tanggal_buka: "2026-12-01", jadikan_berjalan: "ya" }, opsi()));
      await ditolak("buka (tanggal tak sah)", () => bukaMusim(G, { siklus_id: idA.siklus, tanggal_buka: "2099-99-99" }, opsi()));
      await ditolak("gagal panen", () => tandaiGagalPanen(G, { siklus_id: idA.siklus, gagal_panen: "ya" }, opsi()));
    });

    it("Pengelola: tutupBuku (sidik basi, P-4 gagal) dan batalTutupBuku → AksesDitolak sebelum periksa apa pun", async () => {
      const G = penuh();
      await ditolak("tutup sidik basi", () => tutupBukuMusim(G, { siklus_id: idA.siklus, tanggal_tutup: "2026-12-05", sidik: "0000000000000000" }, opsi()));
      await ditolak("tutup tanggal sebelum buka", () => tutupBukuMusim(G, { siklus_id: idA.siklus, tanggal_tutup: "2000-01-01", sidik: "x" }, opsi()));
      await ditolak("batal", () => batalkanTutupBuku(G, { tutup_buku_id: idA.tutup_buku }, opsi()));
      await ditolak("batal (id kebun lain)", () => batalkanTutupBuku(G, { tutup_buku_id: idB.tutup_buku }, opsi()));
    });

    it("Pengelola: catat/ubah/hapus pembayaran bagi hasil (D-14/D-15 akan gagal) → AksesDitolak, pesan tanpa angka", async () => {
      const G = penuh();
      const isian = { siklus_id: idA.siklus, tanggal: "2026-12-05", jumlah_dibayar: "999999999999", catatan: "melebihi sisa" };
      await ditolak("catat", () => catatPembayaranBagiHasil(G, isian, opsi()));
      await ditolak("ubah", () => ubahPembayaranBagiHasil(G, { id: idA.pembayaran_bagi_hasil, ...isian }, opsi()));
      await ditolak("hapus", () => hapusPembayaranBagiHasil(G, { id: idA.pembayaran_bagi_hasil }, opsi()));
    });

    it("Pengelola: simpan/hapus pos anggaran → AksesDitolak, baris tetap", async () => {
      const G = penuh();
      const isian = { siklus_id: idA.siklus, uraian: "Pos baru", cara_kuantitas: "lumpsum", jumlah: "1000" };
      await ditolak("simpan baru", () => simpanPosAnggaran(G, isian, opsi()));
      await ditolak("simpan ubah", () => simpanPosAnggaran(G, { id: idA.anggaran_pos, ...isian }, opsi()));
      await ditolak("hapus", () => hapusPosAnggaran(G, { id: idA.anggaran_pos }, { kunci: opsi().kunci }));
    });

    it("Pengelola: perintah aset (buat, ubah umur dan nama, tautkan/lepas, hapus) → AksesDitolak, baris tetap", async () => {
      const G = penuh();
      await ditolak("buat", () => buatAset(G, { nama: "X", umur_tahun: "2", transaksi_ids: [idA.transaksi] }, opsi()));
      await ditolak("ubah umur", () => ubahAset(G, { id: idA.aset, umur_tahun: "0" }, opsi()));
      await ditolak("ubah nama", () => ubahAset(G, { id: idA.aset, nama: "Y" }, opsi()));
      await ditolak("tautkan", () => tautkanAset(G, { aset_id: idA.aset, transaksi_ids: [idA.transaksi] }, opsi()));
      await ditolak("lepas", () => tautkanAset(G, { aset_id: null, transaksi_ids: [idA.transaksi] }, opsi()));
      await ditolak("hapus", () => hapusAset(G, { id: idA.aset }, { kunci: opsi().kunci }));
    });
  });

  it("catat_tanam: Pengelola boleh (tanpa sakelar), kelola_musim tetap hanya Pemodal (rancangan Tahap 5 D-4)", () => {
    expect(A.bolehKx(k.kxPA, "catat_tanam")).toBe(true);
    expect(A.bolehKx(k.kxA, "catat_tanam")).toBe(true);
    expect(A.bolehKx(k.kxPA, "kelola_musim")).toBe(false);
    const tertutup = { ...k.kxPA.pengaturan, izin_ubah_timeline: false };
    expect(A.boleh("pengelola", tertutup, "catat_tanam")).toBe(true);
  });

  // Kritik bocor W-1 (Tahap 5): peta tindakan per tabel modul. Pengelola dengan semua sakelar menyala memakai tindakan
  // yang ia punya untuk menulis langsung ke tabel modul di luar perintahnya; lapisan akses menolak sebelum membaca.
  describe("peta tindakan tabel modul (Pengelola, semua sakelar dan izin menyala)", () => {
    const penuh = (): A.Konteks => ({
      ...k.kxPA,
      pengaturan: {
        ...k.kxPA.pengaturan,
        ...A.SETELAN_CEPAT.semua_terbuka,
        izin_catat_kas_pemodal: true,
        izin_catat_penjualan: true,
        izin_ubah_timeline: true,
      },
    });

    async function potretModul(): Promise<string> {
      const isi: unknown[] = [];
      for (const t of [T.tanam, T.timeline, T.parameter_tanam, T.fase_tanam, T.templat_fase, T.templat_timeline]) {
        const baris = await k.kxA.db.select().from(t as any).where(eq((t as any).usaha_id, k.usahaA));
        isi.push(baris.sort((a: any, b: any) => String(a.id).localeCompare(String(b.id))));
      }
      const [r] = await k.kxA.db.select({ n: sql<number>`count(*)` }).from(S.riwayat).where(eq(S.riwayat.usaha_id, k.usahaA));
      return JSON.stringify({ isi, riwayat: r.n });
    }

    async function ditolak(nama: string, f: () => Promise<unknown>) {
      const sebelum = await potretModul();
      const e = await f().then(
        () => null,
        (x: unknown) => x,
      );
      expect(e, nama).toBeInstanceOf(A.AksesDitolak);
      expect((e as Error).message, nama).not.toMatch(/\d/);
      expect(await potretModul(), nama).toBe(sebelum);
    }

    it("tanam: catat_tanam tidak bisa membuat, menghapus, atau memindah musim/lahan", async () => {
      const G = penuh();
      await ditolak("buat", () => A.buat(G, "catat_tanam", T.tanam, { siklus_id: idA.siklus, unit_id: idA.unit }));
      await ditolak("hapus", () => A.hapus(G, "catat_tanam", T.tanam, idA.tanam));
      await ditolak("ubah siklus", () => A.ubah(G, "catat_tanam", T.tanam, idA.tanam, { siklus_id: idA.siklus }));
      await ditolak("ubah lahan", () => A.ubah(G, "catat_tanam", T.tanam, idA.tanam, { unit_id: idA.unit, tanggal_tanam: "2026-12-01" }));
      await ditolak("ubah_timeline ke tanam", () => A.ubah(G, "ubah_timeline", T.tanam, idA.tanam, { tanggal_tanam: "2026-12-01" }));
      await ditolak("catat_kegiatan ke tanam", () => A.buat(G, "catat_kegiatan", T.tanam, { siklus_id: idA.siklus, unit_id: idA.unit }));
    });

    it("timeline: ubah_timeline tidak bisa memindah baris ke musim lain", async () => {
      const G = penuh();
      await ditolak("ubah siklus", () => A.ubah(G, "ubah_timeline", T.timeline, idA.timeline, { siklus_id: idA.siklus }));
      await ditolak("catat_tanam ke timeline", () => A.ubah(G, "catat_tanam", T.timeline, idA.timeline, { kegiatan: "x" }));
      await ditolak("catat_kegiatan buat timeline", () => A.buat(G, "catat_kegiatan", T.timeline, { siklus_id: idA.siklus }));
    });

    it("tabel agronomi lain hanya atur_usaha", async () => {
      const G = penuh();
      await ditolak("parameter", () => A.ubah(G, "ubah_timeline", T.parameter_tanam, idA.parameter_tanam, { umur_panen_awal_hst: 1 }));
      await ditolak("fase", () => A.buat(G, "ubah_timeline", T.fase_tanam, { siklus_id: idA.siklus, nama: "X" }));
      await ditolak("templat fase", () => A.hapus(G, "ubah_timeline", T.templat_fase, idA.templat_fase));
    });

    it("jadwal_abaikan (Tahap 6 D-27): hanya catat_kegiatan/atur_usaha; ubah_timeline ditolak, tidak ada kolom yang bisa diubah", async () => {
      const G = penuh();
      await ditolak("ubah_timeline buat jadwal_abaikan", () =>
        A.buat(G, "ubah_timeline", T.jadwal_abaikan, { siklus_id: idA.siklus, timeline_id: idA.timeline, unit_id: idA.unit, alasan: null }),
      );
      await ditolak("ubah_timeline hapus jadwal_abaikan", () => A.hapus(G, "ubah_timeline", T.jadwal_abaikan, idA.jadwal_abaikan));
      await ditolak("catat_tanam hapus jadwal_abaikan", () => A.hapus(G, "catat_tanam", T.jadwal_abaikan, idA.jadwal_abaikan));
    });

    it("kolom yang diizinkan tetap bisa ditulis (catat_tanam: tanggal; ubah_timeline: isi baris)", async () => {
      const G = penuh();
      const t: any = await A.ubah(G, "catat_tanam", T.tanam, idA.tanam, { tanggal_tanam: "2026-12-01", varietas: "V" });
      expect(t.tanggal_tanam).toBe("2026-12-01");
      const r: any = await A.ubah(G, "ubah_timeline", T.timeline, idA.timeline, { hst: 3, kegiatan: "Uji" });
      expect(r.hst).toBe(3);
      // Pulihkan agar uji lain melihat baris semula.
      await A.ubah(k.kxA, "atur_usaha", T.tanam, idA.tanam, { tanggal_tanam: null, varietas: null });
      await A.ubah(k.kxA, "atur_usaha", T.timeline, idA.timeline, { hst: null, kegiatan: null });
    });
  });

  // Rancangan Tahap 5 §8 (batas peran perintah): setiap perintah tulis Modul Tanaman dipanggil Pengelola dengan semua
  // sakelar menyala → AksesDitolak, pesan tanpa angka, baris/riwayat/buku kiriman tetap. Uji rinci per perintah ada di
  // uji/catat/{tanam,timeline,susun-anggaran,parameter,pustaka}.test.ts; di sini ringkasan batas perannya.
  describe("batas peran perintah Tahap 5 (Pengelola, semua sakelar menyala)", () => {
    const penuh = (izinTimeline = true): A.Konteks => ({
      ...k.kxPA,
      pengaturan: {
        ...k.kxPA.pengaturan,
        ...A.SETELAN_CEPAT.semua_terbuka,
        izin_catat_kas_pemodal: true,
        izin_catat_penjualan: true,
        izin_ubah_timeline: izinTimeline,
      },
    });
    let nomor = 0;
    const opsi = () => ({ hariIni: "2026-12-05", kunci: (0x7b0000 + ++nomor).toString(16).padStart(32, "0") });
    const SIDIK = "0".repeat(16);

    async function potret(): Promise<string> {
      const tabel = [
        T.tanam, T.timeline, T.parameter_tanam, T.fase_tanam, T.jenis_kerja, T.templat_timeline, T.templat_fase,
        T.templat_timeline_baris, T.pustaka, S.anggaran_pos, S.anggaran_pos_unit,
      ];
      const isi: unknown[] = [];
      for (const t of tabel) {
        const baris = await k.kxA.db.select().from(t as any).where(eq((t as any).usaha_id, k.usahaA));
        isi.push(baris.sort((a: any, b: any) => String(a.id ?? "").localeCompare(String(b.id ?? ""))));
      }
      const [r] = await k.kxA.db.select({ n: sql<number>`count(*)` }).from(S.riwayat).where(eq(S.riwayat.usaha_id, k.usahaA));
      const [kk] = await k.kxA.db.select({ n: sql<number>`count(*)` }).from(S.kiriman_klien);
      return JSON.stringify({ isi, riwayat: r.n, kiriman: kk.n });
    }

    /** Perintah gagal dengan galat `kelas` dan tidak meninggalkan jejak apa pun. */
    async function gagalTanpaJejak(nama: string, f: () => Promise<unknown>, kelas: new (...a: any[]) => Error = A.AksesDitolak) {
      const sebelum = await potret();
      const e = await f().then(
        () => null,
        (x: unknown) => x,
      );
      expect(e, nama).toBeInstanceOf(kelas);
      if (kelas === A.AksesDitolak) expect((e as Error).message, nama).not.toMatch(/\d/);
      expect(await potret(), nama).toBe(sebelum);
      return e as Error;
    }

    it("ikutkan/keluarkan lahan dari musim (kelola_musim) → AksesDitolak", async () => {
      const G = penuh();
      await gagalTanpaJejak("ikutkan", () => aturLahanMusim(G, { siklus_id: idA.siklus, unit_ids: [idA.unit] }, opsi()));
      await gagalTanpaJejak("keluarkan semua", () => aturLahanMusim(G, { siklus_id: idA.siklus, unit_ids: [] }, opsi()));
    });

    it("catat tanam: boleh bagi Pengelola, tetapi tidak bisa memindah lahan/musim; musim bertutup buku ditolak", async () => {
      const G = penuh(false);
      // Kunci di luar skema (mis. memindah baris) ditolak zod `.strict()` sebelum apa pun ditulis.
      await gagalTanpaJejak("pindah musim", () => catatTanam(G, { siklus_id: idA.siklus, unit_id: idA.unit, siklus_id_baru: idB.siklus }, opsi()), A.GalatData);
      await gagalTanpaJejak("pindah lahan", () => catatTanam(G, { siklus_id: idA.siklus, unit_id: idA.unit, id: idA.tanam }, opsi()), A.GalatData);
      // Musim uji punya tutup buku (D-7): tanggal tanam tidak bisa dicatat lagi, walau tindakannya boleh.
      const e = await gagalTanpaJejak("musim bertutup buku", () => catatTanam(G, { siklus_id: idA.siklus, unit_id: idA.unit, tanggal_tanam: "2026-12-01" }, opsi()), A.GalatData);
      expect(e).not.toBeInstanceOf(A.AksesDitolak);
      await gagalTanpaJejak("keluar rambut bertutup buku", () => catatKeluarRambut(G, { siklus_id: idA.siklus, unit_id: idA.unit, tanggal_keluar_rambut: "2026-12-01" }, opsi()), A.GalatData);
    });

    it("terapkan templat / salin musim: ditolak tanpa izin ubah timeline; susun anggaran ditolak untuk semua Pengelola", async () => {
      const tanpaIzin = penuh(false);
      await gagalTanpaJejak("terapkan tanpa izin", () => terapkanTemplat(tanpaIzin, { siklus_id: idA.siklus, templat_id: idA.templat_timeline, cara: "tambah", sidik_lama: SIDIK }, opsi()));
      await gagalTanpaJejak("salin tanpa izin", () => salinTimeline(tanpaIzin, { dari_siklus_id: idA.siklus, ke_siklus_id: idB.siklus, cara: "tambah", sidik_lama: SIDIK }, opsi()));
      // Dengan izin, lapisan peran meloloskan; perintah berhenti di aturan data (musim uji bertutup buku), tanpa jejak.
      const G = penuh(true);
      const e = await gagalTanpaJejak("terapkan dengan izin", () => terapkanTemplat(G, { siklus_id: idA.siklus, templat_id: idA.templat_timeline, cara: "tambah", sidik_lama: SIDIK }, opsi()), Error);
      expect(e).not.toBeInstanceOf(A.AksesDitolak);
      const e2 = await gagalTanpaJejak("salin dengan izin", () => salinTimeline(G, { dari_siklus_id: idA.siklus, ke_siklus_id: idA.siklus, cara: "tambah", sidik_lama: SIDIK }, opsi()), Error);
      expect(e2).not.toBeInstanceOf(A.AksesDitolak);
      await gagalTanpaJejak("susun", () => susunAnggaranDariTimeline(G, { siklus_id: idA.siklus, sidik: SIDIK, pilihan: [] }, opsi()));
      await gagalTanpaJejak("templat dari timeline", () => simpanSebagaiTemplat(G, { siklus_id: idA.siklus, nama: "X" }, opsi()));
    });

    it("parameter, fase, templat, pustaka (atur_usaha) → AksesDitolak", async () => {
      const G = penuh(true);
      await gagalTanpaJejak("parameter", () => simpanParameterTanam(G, { siklus_id: idA.siklus }, opsi()));
      await gagalTanpaJejak("salin parameter", () => salinParameterTanam(G, { dari_templat_id: idA.templat_timeline, ke_siklus_id: idA.siklus }, opsi()));
      await gagalTanpaJejak("tambah fase", () => tambahFase(G, { siklus_id: idA.siklus, nama: "X" }, opsi()));
      await gagalTanpaJejak("hapus fase", () => hapusFase(G, { id: idA.fase_tanam }, opsi()));
      await gagalTanpaJejak("buat templat", () => buatTemplat(G, { nama: "X" }, opsi()));
      await gagalTanpaJejak("hapus templat", () => hapusTemplat(G, { id: idA.templat_timeline }, opsi()));
      await gagalTanpaJejak("baris templat", () => simpanBarisTemplat(G, { templat_id: idA.templat_timeline }, opsi()));
      await gagalTanpaJejak("tambah pustaka", () => tambahPustaka(G, { judul: "X", isi: "Y" }, opsi()));
      await gagalTanpaJejak("hapus pustaka", () => hapusPustaka(G, { id: idA.pustaka }, opsi()));
      await gagalTanpaJejak("isi awal agronomi", () => pasangIsiAwalAgronomi(G, { kode: "x" }, opsi()));
    });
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
