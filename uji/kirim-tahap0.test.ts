/**
 * Aksi buat Tahap 0 dengan kunci_kirim (experimental.useOffline mengirim ulang Server Action yang jaringannya putus):
 * Tambah baris penyunting daftar, undangan anggota, tautan atur ulang (Pemodal dan admin), undangan Pemodal baru, dan
 * Buat kebun. Kunci sama dua kali → satu baris; kunci lain → dua baris; akun atau kebun lain dengan kunci yang sama →
 * barisnya sendiri, tidak pernah hasil milik orang lain.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun } from "./bantu/kebun";

const sesi = vi.hoisted(() => ({ pengguna: null as A.PenggunaMasuk | null, db: null as unknown }));
const revalidatePath = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  redirect,
  notFound: () => {
    throw new A.AksesDitolak("notFound");
  },
}));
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

const { aksiSimpanBaris } = await import("@/app/k/[usahaId]/pengaturan/_editor/aksi");
const { aksiUndang, aksiTautanAturUlang, aksiCabutUndangan } = await import("@/app/k/[usahaId]/pengaturan/anggota/aksi");
const { aksiBuatKebun } = await import("@/app/kebun/baru/aksi");
const Admin = await import("@/app/admin/aksi");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let admin2: A.PenggunaMasuk;

beforeAll(async () => {
  u = await dbUji();
  sesi.db = u.db;
  k = await siapkanDuaKebun(u.db);
  const id = await A.buatAdminSitus(u.db, { nama: "Admin Dua", pengenal: "admin.dua@contoh.test" });
  admin2 = { id, nama: "Admin Dua", pengenal_masuk: "admin.dua@contoh.test", admin_situs: true };
});
afterAll(() => u?.tutup());

const kunciBaru = () => crypto.randomBytes(16).toString("hex");

function isian(nilai: Record<string, string>) {
  const fd = new FormData();
  for (const [kk, v] of Object.entries(nilai)) fd.set(kk, v);
  return fd;
}

/** Kolom kiriman formulir di dalam kebun (IsianKirim). */
function kiriman(kunci: string, p: A.PenggunaMasuk, usahaId: string, lain: Record<string, string> = {}) {
  return isian({ kunci_kirim: kunci, pengguna_draf: p.id, usaha_draf: usahaId, ...lain });
}

const tokenDari = (tautan: string | undefined) => String(tautan).split("/").pop()!;

async function hitung(tabel: Parameters<ReturnType<typeof u.db.select>["from"]>[0], saring: ReturnType<typeof and>) {
  const [r] = await u.db.select({ n: sql<number>`count(*)` }).from(tabel).where(saring);
  return Number(r.n);
}

const satuanBernama = (usahaId: string, nama: string) =>
  hitung(S.satuan, and(eq(S.satuan.usaha_id, usahaId), eq(S.satuan.nama, nama)));
const undanganBernama = (nama: string) => hitung(S.undangan, eq(S.undangan.nama_usulan, nama));
const aturUlangUntuk = (pengguna_id: string) =>
  hitung(S.undangan, and(eq(S.undangan.jenis, "atur_ulang_sandi"), eq(S.undangan.pengguna_id, pengguna_id)));

describe("Tambah baris penyunting daftar (aksiSimpanBaris)", () => {
  it("kunci sama dua kali: satu baris, kiriman ulang tetap berhasil (tidak tertolak 'sudah ada')", async () => {
    sesi.pengguna = k.pemodalA;
    const kunci = kunciBaru();
    const a = await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kunci, k.pemodalA, k.usahaA, { nama: "Ember" }));
    const b = await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kunci, k.pemodalA, k.usahaA, { nama: "Ember" }));
    expect(a).toEqual({ ok: true, pesan: "Satuan ditambahkan." });
    expect(b).toEqual({ ok: true, pesan: "Satuan ditambahkan." });
    expect(await satuanBernama(k.usahaA, "Ember")).toBe(1);
  });

  it("kunci lain: baris baru (nama kembar tetap ditolak aturan unik)", async () => {
    sesi.pengguna = k.pemodalA;
    const kembar = await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kunciBaru(), k.pemodalA, k.usahaA, { nama: "Ember" }));
    expect(kembar?.galat).toBe("Satuan dengan nama itu sudah ada.");
    const lain = await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kunciBaru(), k.pemodalA, k.usahaA, { nama: "Jeriken" }));
    expect(lain?.ok).toBe(true);
    expect(await satuanBernama(k.usahaA, "Ember")).toBe(1);
    expect(await satuanBernama(k.usahaA, "Jeriken")).toBe(1);
  });

  it("kebun lain dengan kunci yang sama menulis barisnya sendiri", async () => {
    const kunci = kunciBaru();
    sesi.pengguna = k.pemodalA;
    expect((await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kunci, k.pemodalA, k.usahaA, { nama: "Gayung" })))?.ok).toBe(true);
    sesi.pengguna = k.pemodalB;
    expect((await aksiSimpanBaris("satuan", k.usahaB, null, null, kiriman(kunci, k.pemodalB, k.usahaB, { nama: "Gayung" })))?.ok).toBe(true);
    expect(await satuanBernama(k.usahaA, "Gayung")).toBe(1);
    expect(await satuanBernama(k.usahaB, "Gayung")).toBe(1);
  });

  it("tanpa kunci, atau dengan kolom kiriman akun/kebun lain: ditolak tanpa menulis; Ubah tetap tanpa kunci", async () => {
    sesi.pengguna = k.pemodalA;
    const tanpa = await aksiSimpanBaris("satuan", k.usahaA, null, null, isian({ nama: "Baskom" }));
    expect(tanpa?.galat).toMatch(/Kunci kiriman tidak sah/);
    expect(tanpa?.nilai?.nama).toBe("Baskom");
    const akunLain = await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kunciBaru(), k.pemodalB, k.usahaA, { nama: "Baskom" }));
    expect(akunLain?.galat).toMatch(/milik akun lain/);
    const kebunLain = await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kunciBaru(), k.pemodalA, k.usahaB, { nama: "Baskom" }));
    expect(kebunLain?.galat).toMatch(/milik kebun lain/);
    expect(await satuanBernama(k.usahaA, "Baskom")).toBe(0);

    const [ember] = await A.daftar(k.kxA, S.satuan, { saring: eq(S.satuan.nama, "Ember") });
    const ubah = await aksiSimpanBaris("satuan", k.usahaA, ember.id, null, isian({ nama: "Ember", urutan: "9" }));
    expect(ubah).toEqual({ ok: true, pesan: "Tersimpan." });
  });
});

describe("Undangan anggota (aksiUndang)", () => {
  it("kunci sama dua kali: satu undangan; tautan kiriman ulang berlaku, token pertama tidak", async () => {
    sesi.pengguna = k.pemodalA;
    const kunci = kunciBaru();
    const a = await aksiUndang(k.usahaA, null, kiriman(kunci, k.pemodalA, k.usahaA, { peran: "pengelola", nama: "Calon Ulang" }));
    const b = await aksiUndang(k.usahaA, null, kiriman(kunci, k.pemodalA, k.usahaA, { peran: "pengelola", nama: "Calon Ulang" }));
    expect(a?.ok && b?.ok).toBe(true);
    expect(await undanganBernama("Calon Ulang")).toBe(1);
    expect(b?.nilai?.untuk).toBe("Calon Ulang (Pengelola)");
    expect(tokenDari(a?.nilai?.tautan)).not.toBe(tokenDari(b?.nilai?.tautan));
    expect((await A.infoUndangan(u.db, tokenDari(a?.nilai?.tautan))).sah).toBe(false);
    expect((await A.infoUndangan(u.db, tokenDari(b?.nilai?.tautan))).sah).toBe(true);
    const [buku] = await u.db.select().from(S.kiriman_klien).where(eq(S.kiriman_klien.kunci, kunci));
    expect(buku.hasil).not.toContain(tokenDari(b?.nilai?.tautan));
  });

  it("kunci lain: undangan kedua; kebun lain dengan kunci yang sama: undangannya sendiri", async () => {
    const kunci = kunciBaru();
    sesi.pengguna = k.pemodalA;
    await aksiUndang(k.usahaA, null, kiriman(kunci, k.pemodalA, k.usahaA, { peran: "pengelola", nama: "Calon Dua" }));
    await aksiUndang(k.usahaA, null, kiriman(kunciBaru(), k.pemodalA, k.usahaA, { peran: "pengelola", nama: "Calon Dua" }));
    expect(await undanganBernama("Calon Dua")).toBe(2);
    sesi.pengguna = k.pemodalB;
    const b = await aksiUndang(k.usahaB, null, kiriman(kunci, k.pemodalB, k.usahaB, { peran: "pemodal", nama: "Calon B" }));
    expect(b?.ok).toBe(true);
    expect(await undanganBernama("Calon B")).toBe(1);
    expect(await undanganBernama("Calon Dua")).toBe(2);
  });

  it("kiriman ulang sesudah undangannya dicabut: ditolak, tanpa undangan baru", async () => {
    sesi.pengguna = k.pemodalA;
    const kunci = kunciBaru();
    await aksiUndang(k.usahaA, null, kiriman(kunci, k.pemodalA, k.usahaA, { peran: "pengelola", nama: "Calon Cabut" }));
    const [und] = await u.db.select().from(S.undangan).where(eq(S.undangan.nama_usulan, "Calon Cabut"));
    expect((await aksiCabutUndangan(k.usahaA, null, isian({ id: und.id })))?.ok).toBe(true);
    const ulang = await aksiUndang(k.usahaA, null, kiriman(kunci, k.pemodalA, k.usahaA, { peran: "pengelola", nama: "Calon Cabut" }));
    expect(ulang?.galat).toBe(A.PESAN_TAUTAN_ULANG_TIDAK_BERLAKU);
    expect(await undanganBernama("Calon Cabut")).toBe(1);
  });

  it("kunci yang sudah dipakai untuk tautan jenis lain ditolak", async () => {
    sesi.pengguna = k.pemodalA;
    const kunci = kunciBaru();
    await aksiUndang(k.usahaA, null, kiriman(kunci, k.pemodalA, k.usahaA, { peran: "pengelola", nama: "Calon Jenis" }));
    const lain = await aksiTautanAturUlang(k.usahaA, null, kiriman(kunci, k.pemodalA, k.usahaA, { pengguna_id: k.pengelolaA.id }));
    expect(lain?.galat).toMatch(/sudah dipakai untuk catatan lain/);
  });
});

describe("Tautan atur ulang buatan Pemodal (aksiTautanAturUlang)", () => {
  it("kunci sama dua kali: satu tautan; kunci lain: tautan kedua", async () => {
    sesi.pengguna = k.pemodalA;
    const awal = await aturUlangUntuk(k.pengelolaA.id);
    const kunci = kunciBaru();
    const isi = () => kiriman(kunci, k.pemodalA, k.usahaA, { pengguna_id: k.pengelolaA.id });
    const a = await aksiTautanAturUlang(k.usahaA, null, isi());
    const b = await aksiTautanAturUlang(k.usahaA, null, isi());
    expect(a?.ok && b?.ok).toBe(true);
    expect(await aturUlangUntuk(k.pengelolaA.id)).toBe(awal + 1);
    expect((await A.infoUndangan(u.db, tokenDari(a?.nilai?.tautan))).sah).toBe(false);
    expect((await A.infoUndangan(u.db, tokenDari(b?.nilai?.tautan))).sah).toBe(true);
    await aksiTautanAturUlang(k.usahaA, null, kiriman(kunciBaru(), k.pemodalA, k.usahaA, { pengguna_id: k.pengelolaA.id }));
    expect(await aturUlangUntuk(k.pengelolaA.id)).toBe(awal + 2);
  });
});

describe("Admin situs (tanpa kebun): undangan Pemodal baru dan tautan atur ulang", () => {
  it("kunci sama dua kali: satu undangan; tautan kiriman ulang berlaku, token pertama tidak", async () => {
    sesi.pengguna = k.admin;
    const kunci = kunciBaru();
    const a = await Admin.aksiUndangPemodal(null, isian({ kunci_kirim: kunci, nama: "Pemodal Ulang" }));
    const b = await Admin.aksiUndangPemodal(null, isian({ kunci_kirim: kunci, nama: "Pemodal Ulang" }));
    expect(a?.ok && b?.ok).toBe(true);
    expect(await undanganBernama("Pemodal Ulang")).toBe(1);
    expect((await A.infoUndangan(u.db, tokenDari(a?.nilai?.tautan))).sah).toBe(false);
    expect((await A.infoUndangan(u.db, tokenDari(b?.nilai?.tautan))).sah).toBe(true);
  });

  it("dua undangan tanpa nama dengan kunci berbeda tetap dua; admin lain dengan kunci yang sama: undangannya sendiri", async () => {
    const kunci = kunciBaru();
    sesi.pengguna = k.admin;
    const awal = await hitung(S.undangan, eq(S.undangan.jenis, "pemodal_baru"));
    await Admin.aksiUndangPemodal(null, isian({ kunci_kirim: kunci, nama: "" }));
    await Admin.aksiUndangPemodal(null, isian({ kunci_kirim: kunciBaru(), nama: "" }));
    expect(await hitung(S.undangan, eq(S.undangan.jenis, "pemodal_baru"))).toBe(awal + 2);
    sesi.pengguna = admin2;
    const lain = await Admin.aksiUndangPemodal(null, isian({ kunci_kirim: kunci, nama: "" }));
    expect(lain?.ok).toBe(true);
    expect(await hitung(S.undangan, eq(S.undangan.jenis, "pemodal_baru"))).toBe(awal + 3);
    expect(await hitung(S.undangan, and(eq(S.undangan.jenis, "pemodal_baru"), eq(S.undangan.dibuat_oleh, admin2.id)))).toBe(1);
  });

  it("tautan atur ulang admin: kunci sama → satu, kunci lain → dua; tanpa kunci ditolak", async () => {
    sesi.pengguna = k.admin;
    const awal = await aturUlangUntuk(k.pemodalB.id);
    const kunci = kunciBaru();
    const isi = (kk: string) => isian({ kunci_kirim: kk, pengenal: "0812-1111-2222" });
    const a = await Admin.aksiTautanAturUlang(null, isi(kunci));
    const b = await Admin.aksiTautanAturUlang(null, isi(kunci));
    expect(a?.ok && b?.ok).toBe(true);
    expect(await aturUlangUntuk(k.pemodalB.id)).toBe(awal + 1);
    expect((await A.infoUndangan(u.db, tokenDari(b?.nilai?.tautan))).sah).toBe(true);
    await Admin.aksiTautanAturUlang(null, isi(kunciBaru()));
    expect(await aturUlangUntuk(k.pemodalB.id)).toBe(awal + 2);
    const tanpa = await Admin.aksiTautanAturUlang(null, isian({ pengenal: "0812-1111-2222" }));
    expect(tanpa?.galat).toMatch(/Kunci kiriman tidak sah/);
    expect(await aturUlangUntuk(k.pemodalB.id)).toBe(awal + 2);
  });
});

describe("Buat kebun (aksiBuatKebun)", () => {
  const kebunBernama = (nama: string, oleh?: string) =>
    hitung(S.usaha, oleh ? and(eq(S.usaha.nama, nama), eq(S.usaha.dibuat_oleh, oleh)) : eq(S.usaha.nama, nama));

  it("kunci sama dua kali: satu kebun, keduanya diarahkan ke kebun yang sama", async () => {
    sesi.pengguna = k.pemodalA;
    redirect.mockClear();
    const kunci = kunciBaru();
    await aksiBuatKebun(null, isian({ kunci_kirim: kunci, nama: "Kebun Ulang", lokasi: "", isi_awal: "jagung_manis" }));
    await aksiBuatKebun(null, isian({ kunci_kirim: kunci, nama: "Kebun Ulang", lokasi: "", isi_awal: "jagung_manis" }));
    expect(await kebunBernama("Kebun Ulang")).toBe(1);
    const [kebun] = await u.db.select().from(S.usaha).where(eq(S.usaha.nama, "Kebun Ulang"));
    expect(redirect.mock.calls).toEqual([[`/k/${kebun.id}`], [`/k/${kebun.id}`]]);
    expect(await hitung(S.anggota, eq(S.anggota.usaha_id, kebun.id))).toBe(1);
  });

  it("kunci lain: kebun kedua; akun lain dengan kunci yang sama: kebunnya sendiri", async () => {
    const kunci = kunciBaru();
    sesi.pengguna = k.pemodalA;
    await aksiBuatKebun(null, isian({ kunci_kirim: kunci, nama: "Kebun Kembar", lokasi: "", isi_awal: "kosong" }));
    await aksiBuatKebun(null, isian({ kunci_kirim: kunciBaru(), nama: "Kebun Kembar", lokasi: "", isi_awal: "kosong" }));
    expect(await kebunBernama("Kebun Kembar", k.pemodalA.id)).toBe(2);
    sesi.pengguna = k.pemodalB;
    redirect.mockClear();
    await aksiBuatKebun(null, isian({ kunci_kirim: kunci, nama: "Kebun Kembar", lokasi: "", isi_awal: "kosong" }));
    expect(await kebunBernama("Kebun Kembar", k.pemodalB.id)).toBe(1);
    const [milikB] = await u.db.select().from(S.usaha).where(and(eq(S.usaha.nama, "Kebun Kembar"), eq(S.usaha.dibuat_oleh, k.pemodalB.id)));
    expect(redirect.mock.calls).toEqual([[`/k/${milikB.id}`]]);
  });

  it("kunci sah tidak melewati izin: Pengelola tidak bisa Tambah, Undang, atau Buat kebun; tanpa buku kiriman", async () => {
    sesi.pengguna = k.pengelolaA;
    const ditolak = /tidak punya akses|belum boleh membuat kebun/;
    const kt = kunciBaru();
    const tambah = await aksiSimpanBaris("satuan", k.usahaA, null, null, kiriman(kt, k.pengelolaA, k.usahaA, { nama: "Oleh Pengelola" }));
    expect(tambah?.galat).toMatch(ditolak);
    const ku = kunciBaru();
    const undang = await aksiUndang(k.usahaA, null, kiriman(ku, k.pengelolaA, k.usahaA, { peran: "pemodal", nama: "Lewat Pengelola" }));
    expect(undang?.galat).toMatch(ditolak);
    const kk = kunciBaru();
    const kebun = await aksiBuatKebun(null, isian({ kunci_kirim: kk, nama: "Kebun Pengelola", lokasi: "", isi_awal: "kosong" }));
    expect(kebun?.galat).toMatch(ditolak);
    expect(await satuanBernama(k.usahaA, "Oleh Pengelola")).toBe(0);
    expect(await undanganBernama("Lewat Pengelola")).toBe(0);
    expect(await kebunBernama("Kebun Pengelola")).toBe(0);
    for (const kunci of [kt, ku, kk]) expect(await hitung(S.kiriman_klien, eq(S.kiriman_klien.kunci, kunci))).toBe(0);
  });

  it("tanpa kunci ditolak dengan isian tetap; isian salah tidak meninggalkan buku kiriman", async () => {
    sesi.pengguna = k.pemodalA;
    const tanpa = await aksiBuatKebun(null, isian({ nama: "Kebun Tanpa Kunci", lokasi: "", isi_awal: "kosong" }));
    expect(tanpa?.galat).toMatch(/Kunci kiriman tidak sah/);
    expect(tanpa?.nilai?.nama).toBe("Kebun Tanpa Kunci");
    const kunci = kunciBaru();
    const salah = await aksiBuatKebun(null, isian({ kunci_kirim: kunci, nama: "Kebun Isi Salah", lokasi: "", isi_awal: "tidak-ada" }));
    expect(salah?.galat).toBe("Isi awal tidak dikenal.");
    expect(await hitung(S.kiriman_klien, eq(S.kiriman_klien.kunci, kunci))).toBe(0);
    expect(await kebunBernama("Kebun Tanpa Kunci")).toBe(0);
    expect(await kebunBernama("Kebun Isi Salah")).toBe(0);
  });
});
