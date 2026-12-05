/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Pembayaran bagi hasil, slice K (rancangan Tahap 4 §4.3, §4.5, §8.3, D-15; kritik bocor W-1, S-7). Tutup buku dibuat
 * langsung dengan angka sintetis (`dibayarkan` pecahan untuk batas bulat(sisa)); ringkasan riwayat diuji atas baris
 * riwayat yang ditulis perintah.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { formatRupiah } from "@/inti/angka";
import { tulisAngkaTutupBuku, type AngkaTutupBuku } from "@/inti/hitung";
import {
  catatPembayaranBagiHasil,
  ubahPembayaranBagiHasil,
  hapusPembayaranBagiHasil,
  JENIS_BAYAR_BAGI_HASIL,
  JENIS_HAPUS_BAYAR_BAGI_HASIL,
  JENIS_UBAH_BAYAR_BAGI_HASIL,
} from "@/inti/catat/bagi-hasil/bayar";
import { PESAN_BAYAR_LUNAS, PESAN_BAYAR_TANPA_TUTUP } from "@/inti/tampil/laporan/nama";
import { pesanBayarMelebihi } from "@/inti/tampil/laporan/teks";
import { PESAN_BAYAR_SESUDAH_HARI_INI, PESAN_BAYAR_TIDAK_ADA, pesanBayarSebelumTutup } from "@/inti/catat/musim/teks";
import { ringkasRiwayat } from "@/app/k/[usahaId]/pengaturan/riwayat/ringkas";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

// Server Action lewat jalankanLembar: sesi dan next/* dibuat tiruan (pola uji/kirim-tahap0.test.ts).
const sesi = vi.hoisted(() => ({ pengguna: null as A.PenggunaMasuk | null, db: null as unknown }));
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/app/_server/sesi", async () => {
  const Ak = await import("@/inti/akses");
  const wajibMasuk = async () => {
    if (!sesi.pengguna) throw new Error("belum masuk");
    return sesi.pengguna;
  };
  return {
    wajibMasuk,
    db: async () => sesi.db,
    konteksKini: async (usahaId: string) => Ak.konteksUsaha(sesi.db as A.Db, await wajibMasuk(), usahaId),
    alamatAsal: async () => "http://uji.test",
  };
});
const AksiBayar = await import("@/app/k/[usahaId]/laporan/bagi-hasil/aksi");
const AksiTutup = await import("@/app/k/[usahaId]/laporan/tutup-buku/aksi");
const AksiMusim = await import("@/app/k/[usahaId]/pengaturan/musim/aksi");

const HARI = "2027-02-10";
const TUTUP_A = "2027-01-15";
const kunci = (n: number) => (0xba000 + n).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const angka = (dibayarkan: number | null, bagian_pengelola = 0): string =>
  tulisAngkaTutupBuku({ ...ANGKA_TUTUP_BUKU_NOL, bagi_hasil: { ...ANGKA_TUTUP_BUKU_NOL.bagi_hasil, bagian_pengelola, dibayarkan } } as AngkaTutupBuku);
const bayar = (siklus_id: string, tanggal: string, jumlah_dibayar: unknown, n?: number, kx: A.Konteks = P) =>
  catatPembayaranBagiHasil(kx, { siklus_id, tanggal, jumlah_dibayar }, { hariIni: HARI, kunci: n == null ? undefined : kunci(n) });
const daftarBayar = () => A.daftar(P, S.pembayaran_bagi_hasil);
const namaMusim = (sid: string) => ({ [id.sA]: "Alfa", [id.sF]: "Pecahan" })[sid];

beforeAll(async () => {
  u = await dbUji();
  sesi.db = u.db;
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  const th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" });
  const musim = (nama: string, urutan: number, tutup?: string) =>
    b(S.siklus, { nama, tahun_usaha_id: th, urutan, status: tutup ? "ditutup" : "terbuka", tanggal_buka: "2026-09-05", tanggal_tutup: tutup ?? null });
  id.sA = await musim("Alfa", 1, TUTUP_A);
  id.sF = await musim("Pecahan", 2, "2027-01-20");
  id.sNol = await musim("Nol", 3, "2027-01-25");
  id.sBuka = await musim("Terbuka", 4);
  await b(S.tutup_buku, { siklus_id: id.sA, tanggal_tutup: TUTUP_A, angka: angka(500_000, 750_000), transaksi_dicakup: "[]" });
  await b(S.tutup_buku, { siklus_id: id.sF, tanggal_tutup: "2027-01-20", angka: angka(1000.5), transaksi_dicakup: "[]" });
  await b(S.tutup_buku, { siklus_id: id.sNol, tanggal_tutup: "2027-01-25", angka: angka(null), transaksi_dicakup: "[]" });
  // Kebun B: musim ditutup dengan pembayaran sendiri.
  const thB = ((await A.buat(d.kxB, "atur_usaha", S.tahun_usaha, { nama: "B", mulai: "2026-01-01", akhir: "2026-12-31" })) as any).id;
  id.sB = ((await A.buat(d.kxB, "atur_usaha", S.siklus, { nama: "Musim B", tahun_usaha_id: thB, status: "ditutup", tanggal_buka: "2026-02-01", tanggal_tutup: "2026-06-30" })) as any).id;
  await A.buat(d.kxB, "atur_usaha", S.tutup_buku, { siklus_id: id.sB, tanggal_tutup: "2026-06-30", angka: angka(900_000), transaksi_dicakup: "[]" });
  id.bayarB = ((await A.buat(d.kxB, "atur_usaha", S.pembayaran_bagi_hasil, { siklus_id: id.sB, tanggal: "2026-07-01", jumlah_dibayar: 100_000 })) as any).id;
});
afterAll(() => u?.tutup());

describe("catatPembayaranBagiHasil (D-15)", () => {
  it("musim belum ditutup → ditolak; musim dengan dibayarkan kosong → 'tidak ada'", async () => {
    await expect(bayar(id.sBuka, HARI, 1000, 1)).rejects.toThrow(PESAN_BAYAR_TANPA_TUTUP);
    await expect(bayar(id.sNol, HARI, 1000, 1)).rejects.toThrow(PESAN_BAYAR_TIDAK_ADA);
    expect(await daftarBayar()).toHaveLength(0);
  });

  it("tanggal sebelum tanggal tutup atau sesudah hari ini → ditolak", async () => {
    await expect(bayar(id.sA, "2027-01-14", 1000, 2)).rejects.toThrow(pesanBayarSebelumTutup(TUTUP_A));
    await expect(bayar(id.sA, "2027-02-11", 1000, 2)).rejects.toThrow(PESAN_BAYAR_SESUDAH_HARI_INI);
    expect(await daftarBayar()).toHaveLength(0);
  });

  it("jumlah harus rupiah bulat > 0", async () => {
    for (const j of [0, -5, "12,5", ""]) await expect(bayar(id.sA, HARI, j)).rejects.toBeInstanceOf(A.GalatData);
  });

  it("mencatat; kirim ulang → ulang dengan jumlah tersimpan; melebihi sisa → ditolak dengan sisanya", async () => {
    const h = await bayar(id.sA, TUTUP_A, 200_000, 3);
    expect(h).toMatchObject({ ulang: false, jumlah_dibayar: 200_000 });
    expect(Object.keys(h).sort()).toEqual(["id", "ids", "jumlah_dibayar", "peringatan", "ulang"]);
    id.b1 = h.id;
    expect(await bayar(id.sA, TUTUP_A, 200_000, 3)).toMatchObject({ id: id.b1, ulang: true, jumlah_dibayar: 200_000 });
    expect(await daftarBayar()).toHaveLength(1);
    await expect(bayar(id.sA, HARI, 300_001, 4)).rejects.toThrow(pesanBayarMelebihi(300_000));
  });

  it("kunci yang sama untuk jenis lain → 'sudah dipakai untuk catatan lain' (bocor S-7)", async () => {
    expect(new Set([JENIS_BAYAR_BAGI_HASIL, JENIS_UBAH_BAYAR_BAGI_HASIL, JENIS_HAPUS_BAYAR_BAGI_HASIL]).size).toBe(3);
    await expect(hapusPembayaranBagiHasil(P, { id: id.b1 }, { hariIni: HARI, kunci: kunci(3) })).rejects.toThrow(/sudah dipakai untuk catatan lain/);
    expect(await daftarBayar()).toHaveLength(1);
  });

  it("dibayarkan pecahan: batas bulat(sisa); lunas bila sisa < 1", async () => {
    await expect(bayar(id.sF, HARI, 1002, 5)).rejects.toThrow(pesanBayarMelebihi(1000.5));
    expect((await bayar(id.sF, HARI, 1000, 5)).ulang).toBe(false);
    // Sisa 0,5: lunas, bukan "melebihi Rp 1".
    await expect(bayar(id.sF, HARI, 1, 6)).rejects.toThrow(PESAN_BAYAR_LUNAS);
  });
});

describe("ubahPembayaranBagiHasil dan hapusPembayaranBagiHasil", () => {
  it("ubah: batas sisa tanpa jumlah baris itu sendiri; kolom yang tidak dikirim tetap", async () => {
    const h = await ubahPembayaranBagiHasil(P, { id: id.b1, jumlah_dibayar: 500_000 }, { hariIni: HARI, kunci: kunci(10) });
    expect(h).toMatchObject({ id: id.b1, ulang: false, jumlah_dibayar: 500_000 });
    expect(await A.ambil(P, S.pembayaran_bagi_hasil, id.b1)).toMatchObject({ siklus_id: id.sA, tanggal: TUTUP_A, jumlah_dibayar: 500_000 });
    await expect(ubahPembayaranBagiHasil(P, { id: id.b1, jumlah_dibayar: 500_001 }, { hariIni: HARI, kunci: kunci(11) })).rejects.toThrow(
      pesanBayarMelebihi(500_000),
    );
    await expect(ubahPembayaranBagiHasil(P, { id: id.b1, tanggal: "2027-01-01" }, { hariIni: HARI, kunci: kunci(11) })).rejects.toThrow(
      pesanBayarSebelumTutup(TUTUP_A),
    );
    // Sisa sekarang 0 → pembayaran baru ditolak sebagai lunas.
    await expect(bayar(id.sA, HARI, 1, 12)).rejects.toThrow(PESAN_BAYAR_LUNAS);
  });

  it("hapus: hapus lunak; kirim ulang → ulang; kunci baru atas baris terhapus → TidakDitemukan; sisa kembali", async () => {
    const h = await hapusPembayaranBagiHasil(P, { id: id.b1 }, { hariIni: HARI, kunci: kunci(13) });
    expect(h).toMatchObject({ id: id.b1, ulang: false });
    expect(await A.ambil(P, S.pembayaran_bagi_hasil, id.b1)).toBeNull();
    expect((await A.ambil(P, S.pembayaran_bagi_hasil, id.b1, { termasukTerhapus: true }))!.dihapus_pada).not.toBeNull();
    expect((await hapusPembayaranBagiHasil(P, { id: id.b1 }, { hariIni: HARI, kunci: kunci(13) })).ulang).toBe(true);
    await expect(hapusPembayaranBagiHasil(P, { id: id.b1 }, { hariIni: HARI, kunci: kunci(14) })).rejects.toBeInstanceOf(A.TidakDitemukan);
    const b2 = await bayar(id.sA, HARI, 500_000, 15);
    expect(b2.jumlah_dibayar).toBe(500_000);
    id.b2 = b2.id;
  });

  it("id kebun lain → TidakDitemukan; baris kebun B tidak berubah", async () => {
    await expect(bayar(id.sB, HARI, 1000)).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(ubahPembayaranBagiHasil(P, { id: id.bayarB, jumlah_dibayar: 1 }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
    await expect(hapusPembayaranBagiHasil(P, { id: id.bayarB }, { hariIni: HARI })).rejects.toBeInstanceOf(A.TidakDitemukan);
    expect(await A.ambil(d.kxB, S.pembayaran_bagi_hasil, id.bayarB)).toMatchObject({ jumlah_dibayar: 100_000, dihapus_pada: null });
  });
});

describe("batas peran (kritik bocor W-1)", () => {
  it("Pengelola dengan semua sakelar menyala → AksesDitolak, pesan tanpa angka (tidak ada sisa), tanpa tulisan", async () => {
    const GT: A.Konteks = {
      ...G,
      pengaturan: { ...G.pengaturan, ...A.SETELAN_CEPAT.semua_terbuka, izin_catat_kas_pemodal: true, izin_catat_penjualan: true, izin_ubah_timeline: true },
    };
    const sebelum = JSON.stringify(await A.daftar(P, S.pembayaran_bagi_hasil, { termasukTerhapus: true }));
    for (const panggil of [
      () => bayar(id.sA, HARI, 999_999_999, 20, GT),
      () => bayar(id.sF, HARI, 1, undefined, GT),
      () => ubahPembayaranBagiHasil(GT, { id: id.b1, jumlah_dibayar: 1 }, { hariIni: HARI, kunci: kunci(21) }),
      () => hapusPembayaranBagiHasil(GT, { id: id.b1 }, { hariIni: HARI, kunci: kunci(22) }),
    ]) {
      const e = await panggil().then(
        () => null,
        (x: unknown) => x,
      );
      expect(e).toBeInstanceOf(A.AksesDitolak);
      expect((e as Error).message).not.toMatch(/\d/);
    }
    expect(JSON.stringify(await A.daftar(P, S.pembayaran_bagi_hasil, { termasukTerhapus: true }))).toBe(sebelum);
    const buku = await u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, k.usaha), eq(S.kiriman_klien.pengguna_id, k.pengelola.id)));
    expect(buku).toHaveLength(0);
  });
});

describe("Server Action lewat jalankanLembar (kritik bocor W-2)", () => {
  let urutKunci = 0;
  const fd = (isi: Record<string, string>, o: { pengguna?: string; usaha?: string; kunci?: string | null } = {}) => {
    const f = new FormData();
    for (const [kk, v] of Object.entries(isi)) f.set(kk, v);
    if (o.kunci !== null) f.set("kunci_kirim", o.kunci ?? kunci(0x500 + ++urutKunci));
    f.set("pengguna_draf", o.pengguna ?? k.pemodal.id);
    f.set("usaha_draf", o.usaha ?? k.usaha);
    return f;
  };
  const isiBayar = () => ({ siklus_id: id.sA, tanggal: TUTUP_A, jumlah_dibayar: "1" });
  const jumlahBaris = async () => (await A.daftar(P, S.pembayaran_bagi_hasil, { termasukTerhapus: true })).length;

  it("tanpa kunci_kirim, atau draf kebun lain → galat, tanpa baris", async () => {
    sesi.pengguna = k.pemodal;
    const n0 = await jumlahBaris();
    expect((await AksiBayar.aksiCatatBayarBagiHasil(k.usaha, null, fd(isiBayar(), { kunci: null })))?.galat).toBeTruthy();
    const r = await AksiBayar.aksiCatatBayarBagiHasil(k.usaha, null, fd(isiBayar(), { usaha: d.usahaB }));
    expect(r?.galat).toMatch(/kebun lain/);
    expect(await jumlahBaris()).toBe(n0);
  });

  it("sesi Pengelola: setiap aksi slice K → galat tanpa angka, tanpa tulisan dan tanpa buku kiriman", async () => {
    sesi.pengguna = k.pengelola;
    const o = { pengguna: k.pengelola.id };
    const n0 = await jumlahBaris();
    const hasil = [
      await AksiBayar.aksiCatatBayarBagiHasil(k.usaha, null, fd(isiBayar(), o)),
      await AksiBayar.aksiUbahBayarBagiHasil(k.usaha, null, fd({ id: id.b2, jumlah_dibayar: "1" }, o)),
      await AksiBayar.aksiHapusBayarBagiHasil(k.usaha, null, fd({ id: id.b2 }, o)),
      await AksiTutup.aksiTutupBuku(k.usaha, null, fd({ siklus_id: id.sBuka, tanggal_tutup: "2027-02-01", sidik: "0".repeat(16) }, o)),
      await AksiTutup.aksiBatalTutupBuku(k.usaha, null, fd({ tutup_buku_id: "x" }, o)),
      await AksiTutup.aksiGagalPanen(k.usaha, null, fd({ siklus_id: id.sBuka, gagal_panen: "ya" }, o)),
      await AksiMusim.aksiBukaMusim(k.usaha, null, fd({ siklus_id: id.sBuka, tanggal_buka: "2026-09-01" }, o)),
    ];
    for (const r of hasil) {
      expect(r?.ok).toBeFalsy();
      expect(r?.galat).toBeTruthy();
      expect(r?.galat).not.toMatch(/\d/);
    }
    expect(await jumlahBaris()).toBe(n0);
    expect(await A.ambil(P, S.siklus, id.sBuka)).toMatchObject({ gagal_panen: false, tanggal_buka: "2026-09-05" });
    const buku = await u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, k.usaha), eq(S.kiriman_klien.pengguna_id, k.pengelola.id)));
    expect(buku).toHaveLength(0);
  });

  it("hapus lewat aksi: berhasil, kirim ulang dan kunci baru → 'sudah dihapus'; revalidatePath tata letak kebun", async () => {
    sesi.pengguna = k.pemodal;
    revalidatePath.mockClear();
    const kk = kunci(0x40);
    const r1 = await AksiBayar.aksiHapusBayarBagiHasil(k.usaha, null, fd({ id: id.b2 }, { kunci: kk }));
    expect(r1).toMatchObject({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith(`/k/${k.usaha}`, "layout");
    const r2 = await AksiBayar.aksiHapusBayarBagiHasil(k.usaha, null, fd({ id: id.b2 }, { kunci: kk }));
    const r3 = await AksiBayar.aksiHapusBayarBagiHasil(k.usaha, null, fd({ id: id.b2 }));
    expect(r2).toMatchObject({ ok: true, pesan: r3?.pesan });
    expect(r1?.pesan).not.toBe(r2?.pesan);
  });
});

describe("ringkasan riwayat Tahap 4 (rancangan §4.5)", () => {
  const nama = () => "Pemodal Uji";

  it("pembayaran: dibayar, diubah a → b, dihapus; nama musim lewat namaMusim, 'musim ini' bila tidak dikenal", async () => {
    const rw = (await A.riwayatUsaha(P, { tabel: "pembayaran_bagi_hasil" })).filter((r) => r.baris_id === id.b1);
    const teks = rw.map((r) => ringkasRiwayat(r, nama, namaMusim).join(" · "));
    expect(teks).toEqual(
      expect.arrayContaining([
        `Bagi hasil Alfa dibayar ${formatRupiah(200_000)}`,
        `Pembayaran bagi hasil Alfa diubah: ${formatRupiah(200_000)} → ${formatRupiah(500_000)}`,
        `Pembayaran bagi hasil Alfa ${formatRupiah(500_000)} dihapus`,
      ]),
    );
    const buat = rw.find((r) => r.aksi === "buat")!;
    expect(ringkasRiwayat(buat, nama)).toEqual([`Bagi hasil musim ini dibayar ${formatRupiah(200_000)}`]);
  });

  it("tutup buku dan musim: kalimat khusus, isi JSON angka tidak pernah ditampilkan mentah", () => {
    const tb = JSON.stringify({ siklus_id: id.sA, tanggal_tutup: TUTUP_A, angka: angka(500_000, 750_000), transaksi_dicakup: "[\"x\"]", ditutup_oleh: "p1" });
    const [buat] = ringkasRiwayat({ tabel: "tutup_buku", aksi: "buat", sebelum: null, sesudah: tb }, nama, namaMusim);
    expect(buat).toMatch(/^Musim Alfa ditutup per .+ · bagian Pengelola /);
    expect(buat).not.toMatch(/versi|dicakup|bagi_hasil/);
    const batal = JSON.stringify({ ...JSON.parse(tb), dibatalkan_pada: "2027-02-01T00:00:00Z", dibatalkan_oleh: "p1" });
    expect(ringkasRiwayat({ tabel: "tutup_buku", aksi: "ubah", sebelum: tb, sesudah: batal }, nama, namaMusim)).toEqual(["Tutup buku Alfa dibatalkan"]);
    const s = (o: object) => JSON.stringify({ nama: "Alfa", status: "rencana", tanggal_buka: null, tanggal_tutup: null, ...o });
    expect(ringkasRiwayat({ tabel: "siklus", aksi: "ubah", sebelum: s({}), sesudah: s({ status: "terbuka", tanggal_buka: "2026-09-05" }) }, nama)[0]).toMatch(
      /^Musim Alfa dibuka /,
    );
    expect(
      ringkasRiwayat({ tabel: "siklus", aksi: "ubah", sebelum: s({ status: "ditutup", tanggal_tutup: TUTUP_A }), sesudah: s({ status: "terbuka" }) }, nama),
    ).toEqual(["Musim Alfa dibuka lagi (tutup buku dibatalkan)"]);
    // Ringkasan umum tidak pernah menampilkan id akun mentah untuk kolom *_oleh.
    const umum = ringkasRiwayat({ tabel: "lain", aksi: "ubah", sebelum: JSON.stringify({ diperiksa_oleh: null }), sesudah: JSON.stringify({ diperiksa_oleh: "akun-x" }) }, () => undefined);
    expect(umum).toEqual(["diperiksa oleh: kosong → akun lain"]);
  });
});
