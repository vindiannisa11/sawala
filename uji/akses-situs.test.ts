/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Admin situs (rancangan Tahap 6 D-8, D-12, §3.1, §8.4 baris 8; catatan-akun §5; keputusan kritik W-9, §2 S-9).
 *
 * - Bukan admin memanggil setiap ekspor `situs.ts` → AksesDitolak, tanpa riwayat dan tanpa baris kiriman.
 * - Undangan Pemodal terbuka (termasuk buatan skrip), cabut, ganti tautan; undangan anggota tidak tersentuh.
 * - `ringkasanSitus` hanya hitungan: sama saat tabel data kebun kosong dan terisi.
 * - Nonaktifkan/aktifkan akun, keluarkan dari semua perangkat, jejak per akun ≤ 20.
 * - Empat pemeriksaan kiriman sekali (Tahap 4) untuk setiap tulisan admin; aksi server dengan isian `.strict()`.
 * - Markup halaman admin tidak memuat penanda data kebun.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { and, eq, isNull, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun, isiSemuaTabel } from "./bantu/kebun";

const sesi = vi.hoisted(() => ({ pengguna: null as A.PenggunaMasuk | null, db: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  redirect: vi.fn(),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/_server/sesi", () => ({
  wajibMasuk: async () => {
    if (!sesi.pengguna) throw new Error("belum masuk");
    return sesi.pengguna;
  },
  db: async () => sesi.db,
  alamatAsal: async () => "http://uji.test",
}));

const Admin = await import("@/app/admin/aksi");
const { IsiAdmin } = await import("@/app/admin/tampil");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let admin: A.PenggunaMasuk;

const kunciBaru = () => crypto.randomBytes(16).toString("hex");
const tokenDari = (tautan: string | undefined) => String(tautan).split("/").pop()!;

async function hitung(tabel: any, saring?: any): Promise<number> {
  const [r] = await u.db.select({ n: sql<number>`count(*)` }).from(tabel).where(saring);
  return Number(r.n);
}

async function akunBaru(nama: string, pengenal: string): Promise<A.PenggunaMasuk> {
  const { token } = await A.buatUndanganPemodalBaru(u.db, null, nama);
  const s = await A.terimaUndanganAkunBaru(u.db, token, { nama, pengenal, sandi: "sandi-rahasia-9" });
  return (await A.penggunaDariToken(u.db, s.token))!;
}

beforeAll(async () => {
  u = await dbUji();
  sesi.db = u.db;
  k = await siapkanDuaKebun(u.db);
  admin = k.admin;
});
afterAll(() => u?.tutup());

describe("gerbang admin situs", () => {
  it("wajibAdminSitus: null (skrip) lolos; akun biasa ditolak", () => {
    expect(() => A.wajibAdminSitus(null)).not.toThrow();
    expect(() => A.wajibAdminSitus(admin)).not.toThrow();
    expect(() => A.wajibAdminSitus(k.pemodalA)).toThrow(A.AksesDitolak);
  });

  it("bukan admin memanggil setiap ekspor situs.ts → AksesDitolak, tanpa riwayat dan tanpa kiriman", async () => {
    const { undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Gerbang");
    const riwayat0 = await hitung(S.riwayat);
    const kiriman0 = await hitung(S.kiriman_klien);
    const bukan = k.pemodalA;
    const panggilan: [string, () => Promise<unknown>][] = [
      ["ringkasanSitus", () => A.ringkasanSitus(u.db, bukan)],
      ["daftarUndanganPemodalTerbuka", () => A.daftarUndanganPemodalTerbuka(u.db, bukan)],
      ["cabutUndanganPemodal", () => A.cabutUndanganPemodal(u.db, bukan, { id: undangan.id }, { kunci: kunciBaru() })],
      ["gantiTautanPemodal", () => A.gantiTautanPemodal(u.db, bukan, { id: undangan.id }, { kunci: kunciBaru() })],
      ["daftarAkunSitus", () => A.daftarAkunSitus(u.db, bukan)],
      ["ubahAktifAkun", () => A.ubahAktifAkun(u.db, bukan, { pengguna_id: k.pengelolaA.id, aktif: false }, { kunci: kunciBaru() })],
      ["keluarkanSemuaAdmin", () => A.keluarkanSemuaAdmin(u.db, bukan, { pengguna_id: k.pengelolaA.id }, { kunci: kunciBaru() })],
      ["bacaJejakSitus", () => A.bacaJejakSitus(u.db, bukan)],
    ];
    for (const [nama, f] of panggilan) await expect(f(), nama).rejects.toBeInstanceOf(A.AksesDitolak);
    expect(await hitung(S.riwayat)).toBe(riwayat0);
    expect(await hitung(S.kiriman_klien)).toBe(kiriman0);
    expect((await A.infoUndanganUntuk(u.db, "x".repeat(43), null)).sah).toBe(false);
    // Undangan tetap terbuka.
    const [b] = await u.db.select().from(S.undangan).where(eq(S.undangan.id, undangan.id));
    expect(b.dicabut_pada).toBeNull();
  });

  it("admin yang sudah dinonaktifkan atau dicabut adminnya ditolak walau objek sesinya masih admin", async () => {
    const id = await A.buatAdminSitus(u.db, { nama: "Admin Lama", pengenal: "admin.lama@contoh.test" });
    const lama: A.PenggunaMasuk = { id, nama: "Admin Lama", pengenal_masuk: "admin.lama@contoh.test", admin_situs: true };
    expect((await A.daftarAkunSitus(u.db, lama)).length).toBeGreaterThan(0);
    await u.db.update(S.pengguna).set({ aktif: false }).where(eq(S.pengguna.id, id));
    await expect(A.ringkasanSitus(u.db, lama)).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.ubahAktifAkun(u.db, lama, { pengguna_id: k.pengelolaA.id, aktif: false })).rejects.toBeInstanceOf(A.AksesDitolak);
    await u.db.update(S.pengguna).set({ aktif: true, admin_situs: false }).where(eq(S.pengguna.id, id));
    await expect(A.daftarUndanganPemodalTerbuka(u.db, lama)).rejects.toBeInstanceOf(A.AksesDitolak);
  });
});

describe("undangan Pemodal baru (admin)", () => {
  it("daftar memuat undangan terbuka buatan skrip (dibuat_oleh kosong) dan admin; token tidak pernah ikut", async () => {
    const skrip = await A.buatUndanganPemodalBaru(u.db, null, "Calon Skrip");
    const web = await A.buatUndanganPemodalBaru(u.db, admin, "Calon Web", { kunci: kunciBaru() });
    const d = await A.daftarUndanganPemodalTerbuka(u.db, admin);
    const s = d.find((x) => x.id === skrip.undangan.id)!;
    const w = d.find((x) => x.id === web.undangan.id)!;
    expect(s.pembuat).toBe("skrip");
    expect(w.pembuat).toBe("Admin");
    expect(JSON.stringify(d)).not.toContain(skrip.token);
    expect(Object.keys(s).sort()).toEqual(["dibuat_pada", "id", "kedaluwarsa", "nama_usulan", "pembuat"]);
    // Undangan yang sudah dipakai tidak ikut.
    expect(d.some((x) => x.nama_usulan === "Pemodal A")).toBe(false);
  });

  it("cabut: tautan ditolak (kode dicabut), riwayat usaha_id null; undangan anggota kebun tidak bisa dicabut lewat admin", async () => {
    const { token, undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Cabut");
    const kunci = kunciBaru();
    expect(await A.cabutUndanganPemodal(u.db, admin, { id: undangan.id }, { kunci })).toEqual({ ulang: false });
    const info = await A.infoUndangan(u.db, token);
    expect(info.sah).toBe(false);
    expect(!info.sah && info.kode).toBe("dicabut");
    const [r] = await u.db
      .select()
      .from(S.riwayat)
      .where(and(eq(S.riwayat.tabel, "undangan"), eq(S.riwayat.baris_id, undangan.id), eq(S.riwayat.aksi, "hapus")));
    expect(r.usaha_id).toBeNull();
    expect(r.pengguna_id).toBe(admin.id);

    const anggota = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola", nama_usulan: "Calon Anggota" });
    await expect(A.cabutUndanganPemodal(u.db, admin, { id: anggota.undangan.id }, { kunci: kunciBaru() })).rejects.toThrow(/sudah dipakai, dicabut, atau tidak ada/);
    expect((await A.infoUndangan(u.db, anggota.token)).sah).toBe(true);
  });

  it("ganti tautan: token lama ditolak, token baru berlaku 7 hari, tetap satu baris; juga untuk undangan buatan skrip", async () => {
    const { token, undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Ganti");
    const jumlah0 = await hitung(S.undangan, eq(S.undangan.jenis, "pemodal_baru"));
    const r = await A.gantiTautanPemodal(u.db, admin, { id: undangan.id }, { kunci: kunciBaru() });
    expect(r.ulang).toBe(false);
    expect((await A.infoUndangan(u.db, token)).sah).toBe(false);
    expect((await A.infoUndangan(u.db, r.token)).sah).toBe(true);
    const selisih = new Date(r.kedaluwarsa).getTime() - Date.now();
    expect(Math.abs(selisih - A.UMUR_UNDANGAN_MS)).toBeLessThan(60_000);
    expect(await hitung(S.undangan, eq(S.undangan.jenis, "pemodal_baru"))).toBe(jumlah0);
    // Tautan baru diterbitkan admin ini (syarat pembuat saat dipakai).
    const [b] = await u.db.select().from(S.undangan).where(eq(S.undangan.id, undangan.id));
    expect(b.dibuat_oleh).toBe(admin.id);
  });

  it("tautan yang sudah dipakai tidak bisa diganti atau dicabut", async () => {
    const { token, undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Pakai");
    await A.terimaUndanganAkunBaru(u.db, token, { nama: "Calon Pakai", pengenal: "calon.pakai@contoh.test", sandi: "sandi-rahasia-9" });
    await expect(A.gantiTautanPemodal(u.db, admin, { id: undangan.id }, { kunci: kunciBaru() })).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.cabutUndanganPemodal(u.db, admin, { id: undangan.id }, { kunci: kunciBaru() })).rejects.toBeInstanceOf(A.GalatData);
  });
});

describe("kiriman sekali tulisan admin (empat pemeriksaan Tahap 4)", () => {
  it("gantiTautanPemodal dua kali dengan kunci sama → satu baris, ulang:true, token kedua berlaku dan pertama tidak", async () => {
    const { undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Ulang");
    const kunci = kunciBaru();
    const a = await A.gantiTautanPemodal(u.db, admin, { id: undangan.id }, { kunci });
    const b = await A.gantiTautanPemodal(u.db, admin, { id: undangan.id }, { kunci });
    expect([a.ulang, b.ulang]).toEqual([false, true]);
    expect(b.kedaluwarsa).toBe(a.kedaluwarsa);
    expect((await A.infoUndangan(u.db, a.token)).sah).toBe(false);
    expect((await A.infoUndangan(u.db, b.token)).sah).toBe(true);
    const penanda = await hitung(S.riwayat, and(isNull(S.riwayat.usaha_id), sql`json_extract(${S.riwayat.sesudah}, '$.kunci_kirim') = ${kunci}`));
    expect(penanda).toBe(1);
    // Kunci lain → tulisan baru.
    const c = await A.gantiTautanPemodal(u.db, admin, { id: undangan.id }, { kunci: kunciBaru() });
    expect(c.ulang).toBe(false);
  });

  it("cabut, ubahAktif, keluarkanSemua: kunci sama → ulang tanpa galat dan tanpa tulisan kedua", async () => {
    const { undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Cabut Ulang");
    const kc = kunciBaru();
    await A.cabutUndanganPemodal(u.db, admin, { id: undangan.id }, { kunci: kc });
    expect(await A.cabutUndanganPemodal(u.db, admin, { id: undangan.id }, { kunci: kc })).toEqual({ ulang: true });

    const x = await akunBaru("Akun Ulang", "akun.ulang@contoh.test");
    const ka = kunciBaru();
    const r1 = await A.ubahAktifAkun(u.db, admin, { pengguna_id: x.id, aktif: false }, { kunci: ka });
    const jejak1 = await hitung(S.jejak_akun, and(eq(S.jejak_akun.pengguna_id, x.id), eq(S.jejak_akun.jenis, "dinonaktifkan")));
    const r2 = await A.ubahAktifAkun(u.db, admin, { pengguna_id: x.id, aktif: false }, { kunci: ka });
    expect([r1.ulang, r2.ulang]).toEqual([false, true]);
    expect(await hitung(S.jejak_akun, and(eq(S.jejak_akun.pengguna_id, x.id), eq(S.jejak_akun.jenis, "dinonaktifkan")))).toBe(jejak1);
    await A.ubahAktifAkun(u.db, admin, { pengguna_id: x.id, aktif: true }, { kunci: kunciBaru() });

    await A.masuk(u.db, "akun.ulang@contoh.test", "sandi-rahasia-9");
    const kk = kunciBaru();
    const k1 = await A.keluarkanSemuaAdmin(u.db, admin, { pengguna_id: x.id }, { kunci: kk });
    const k2 = await A.keluarkanSemuaAdmin(u.db, admin, { pengguna_id: x.id }, { kunci: kk });
    expect(k1).toEqual({ ulang: false, sesi_dihapus: 1 });
    expect(k2).toEqual({ ulang: true, sesi_dihapus: 1 });
  });

  it("kunci tidak sah ditolak tanpa tulisan; kerja yang gagal tidak meninggalkan penanda", async () => {
    const { undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Kunci");
    const riwayat0 = await hitung(S.riwayat);
    await expect(A.cabutUndanganPemodal(u.db, admin, { id: undangan.id }, { kunci: "bukan-kunci" })).rejects.toThrow(/Kunci kiriman tidak sah/);
    expect(await hitung(S.riwayat)).toBe(riwayat0);
    const kunci = kunciBaru();
    await expect(A.cabutUndanganPemodal(u.db, admin, { id: "tidak-ada" }, { kunci })).rejects.toBeInstanceOf(A.GalatData);
    expect(await hitung(S.riwayat)).toBe(riwayat0);
    // Kunci yang sama untuk kerja yang benar → tulisan baru, bukan "ulang".
    expect(await A.cabutUndanganPemodal(u.db, admin, { id: undangan.id }, { kunci })).toEqual({ ulang: false });
  });

  it("isian tidak sah (zod strict) ditolak sebelum menulis", async () => {
    await expect(A.ubahAktifAkun(u.db, admin, { pengguna_id: k.pengelolaA.id, aktif: false, admin_situs: true } as any)).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.cabutUndanganPemodal(u.db, admin, { id: "" })).rejects.toBeInstanceOf(A.GalatData);
  });
});

describe("ringkasan dan daftar akun", () => {
  it("ringkasanSitus hanya hitungan: sama saat tabel data kebun kosong dan terisi", async () => {
    const sebelum = await A.ringkasanSitus(u.db, admin);
    await isiSemuaTabel(k.kxB);
    await A.buat(k.kxA, "atur_usaha", S.dana_operasional, { tanggal: "2026-12-02", jumlah: 876543, uraian: "Pos-Timeline-QZ20" });
    const sesudah = await A.ringkasanSitus(u.db, admin);
    expect(sesudah).toEqual(sebelum);
    const a = sesudah.kebun.find((x) => x.usaha_id === k.usahaA)!;
    expect(a).toMatchObject({ nama: "Kebun A", pemodal: ["Pemodal A"], jumlah_pemodal: 1, jumlah_pengelola: 1, diarsipkan: false });
    expect(Object.keys(a).sort()).toEqual(["diarsipkan", "dibuat_pada", "jumlah_pemodal", "jumlah_pengelola", "nama", "pemodal", "usaha_id"]);
    expect(sesudah.kebun_aktif).toBeGreaterThanOrEqual(2);
  });

  it("daftarAkunSitus: pengenal tampil, hitungan keanggotaan, tanpa sandi_hash", async () => {
    const d = await A.daftarAkunSitus(u.db, admin);
    const pa = d.find((x) => x.id === k.pemodalA.id)!;
    expect(pa).toMatchObject({ nama: "Pemodal A", pengenal: "pemodal.a@contoh.test", admin_situs: false, aktif: true, n_pemodal: 1, n_pengelola: 0 });
    const g = d.find((x) => x.id === k.pengelolaA.id)!;
    expect(g.pengenal).toBe("0813-3333-4444");
    expect(g.n_pengelola).toBe(1);
    expect(JSON.stringify(d)).not.toMatch(/sandi_hash|scrypt/);
  });

  it("markup halaman admin (admin uji) tidak memuat penanda data kebun", async () => {
    sesi.pengguna = admin;
    const [ringkasan, undangan] = await Promise.all([A.ringkasanSitus(u.db, admin), A.daftarUndanganPemodalTerbuka(u.db, admin)]);
    const html = renderToStaticMarkup(createElement(IsiAdmin, { ringkasan, undangan, cadangan: { jenis: "belum" } }));
    expect(html).toContain("Kebun A");
    for (const penanda of ["876.543", "876543", "Pos-Timeline-QZ20", "QZ20"]) expect(html).not.toContain(penanda);
  });
});

describe("nonaktifkan akun dan keluarkan dari semua perangkat (D-12)", () => {
  it("nonaktifkan: sesi hilang, tidak bisa masuk, tautan buatannya dicabut, jejak tercatat; aktifkan lagi bisa masuk", async () => {
    const p = await akunBaru("Pemodal Nonaktif", "pemodal.nonaktif@contoh.test");
    const usaha = await A.buatUsaha(u.db, p, { nama: "Kebun Nonaktif", modul: "tanaman", isi_awal: null });
    const kx = await A.konteksUsaha(u.db, p, usaha);
    const und = await A.buatUndanganAnggota(kx, { peran: "pengelola", nama_usulan: "Calon" });
    const s = await A.masuk(u.db, "pemodal.nonaktif@contoh.test", "sandi-rahasia-9");
    expect(s).not.toBeNull();

    const r = await A.ubahAktifAkun(u.db, admin, { pengguna_id: p.id, aktif: false }, { kunci: kunciBaru() });
    expect(r.peringatan.map((w) => w.kode)).toEqual(["W-PEMODAL-TERAKHIR"]);
    expect(r.peringatan[0].pesan).toContain("Kebun Nonaktif");
    expect(await A.penggunaDariToken(u.db, s!.token)).toBeNull();
    expect(await hitung(S.sesi, eq(S.sesi.pengguna_id, p.id))).toBe(0);
    expect(await A.masuk(u.db, "pemodal.nonaktif@contoh.test", "sandi-rahasia-9")).toBeNull();
    expect((await A.infoUndangan(u.db, und.token)).sah).toBe(false);
    expect(await hitung(S.jejak_akun, and(eq(S.jejak_akun.pengguna_id, p.id), eq(S.jejak_akun.jenis, "dinonaktifkan")))).toBe(1);
    const [rw] = await u.db
      .select()
      .from(S.riwayat)
      .where(and(eq(S.riwayat.tabel, "pengguna"), eq(S.riwayat.baris_id, p.id)));
    expect(rw.usaha_id).toBeNull();
    // Kebun tetap ada.
    expect(await hitung(S.usaha, eq(S.usaha.id, usaha))).toBe(1);

    await A.ubahAktifAkun(u.db, admin, { pengguna_id: p.id, aktif: true }, { kunci: kunciBaru() });
    expect(await A.masuk(u.db, "pemodal.nonaktif@contoh.test", "sandi-rahasia-9")).not.toBeNull();
  });

  it("akun sendiri dan admin aktif terakhir tidak bisa dinonaktifkan", async () => {
    await expect(A.ubahAktifAkun(u.db, admin, { pengguna_id: admin.id, aktif: false }, { kunci: kunciBaru() })).rejects.toThrow(/akun sendiri/);
    // Admin lain (aktif) menonaktifkan admin utama: boleh selama masih ada admin aktif lain; admin terakhir tidak.
    const kedua = await A.buatAdminSitus(u.db, { nama: "Admin Kedua", pengenal: "admin.kedua@contoh.test" });
    const a2: A.PenggunaMasuk = { id: kedua, nama: "Admin Kedua", pengenal_masuk: "admin.kedua@contoh.test", admin_situs: true };
    // Matikan admin lain yang mungkin dibuat uji sebelumnya, sisakan admin dan a2.
    await u.db.update(S.pengguna).set({ admin_situs: false }).where(and(eq(S.pengguna.admin_situs, true), sql`${S.pengguna.id} not in (${admin.id}, ${kedua})`));
    await A.ubahAktifAkun(u.db, a2, { pengguna_id: admin.id, aktif: false });
    await expect(A.ubahAktifAkun(u.db, null, { pengguna_id: kedua, aktif: false })).rejects.toThrow(/Admin situs aktif terakhir/);
    await A.ubahAktifAkun(u.db, a2, { pengguna_id: admin.id, aktif: true });
  });

  it("keluarkanSemuaAdmin: semua sesi akun itu dihapus, sesi akun lain tetap; akun sendiri ditolak", async () => {
    const s1 = await A.masuk(u.db, "+62 813-3333-4444", "sandi-rahasia-2");
    const s2 = await A.masuk(u.db, "+62 813-3333-4444", "sandi-rahasia-2");
    const lain = await A.masuk(u.db, "pemodal.a@contoh.test", "sandi-rahasia-1");
    const r = await A.keluarkanSemuaAdmin(u.db, admin, { pengguna_id: k.pengelolaA.id }, { kunci: kunciBaru() });
    expect(r.sesi_dihapus).toBeGreaterThanOrEqual(2);
    expect(await A.penggunaDariToken(u.db, s1!.token)).toBeNull();
    expect(await A.penggunaDariToken(u.db, s2!.token)).toBeNull();
    expect(await A.penggunaDariToken(u.db, lain!.token)).not.toBeNull();
    await expect(A.keluarkanSemuaAdmin(u.db, admin, { pengguna_id: admin.id }, { kunci: kunciBaru() })).rejects.toBeInstanceOf(A.GalatData);
  });

  it("bacaJejakSitus: per akun, terbaru dulu, paling banyak 20", async () => {
    for (let i = 0; i < 25; i++) await u.db.insert(S.jejak_akun).values({ pengguna_id: k.pemodalB.id, jenis: "gagal", waktu_ms: 1_000 + i });
    const j = await A.bacaJejakSitus(u.db, admin, { pengguna_id: k.pemodalB.id, batas: 50 });
    expect(j).toHaveLength(20);
    expect(j.every((x) => x.pengguna_id === k.pemodalB.id && x.nama === "Pemodal B")).toBe(true);
    expect(j[0].waktu_ms).toBeGreaterThanOrEqual(j[19].waktu_ms);
  });
});

describe("aksi server admin", () => {
  const isian = (nilai: Record<string, string>) => {
    const fd = new FormData();
    for (const [kk, v] of Object.entries(nilai)) fd.set(kk, v);
    return fd;
  };

  it("bukan admin ditolak; admin: ganti tautan mengembalikan tautan dan masa berlaku WIB", async () => {
    const { undangan } = await A.buatUndanganPemodalBaru(u.db, null, "Calon Aksi");
    sesi.pengguna = k.pemodalA;
    const tolak = await Admin.aksiGantiTautanPemodal(null, isian({ id: undangan.id, kunci_kirim: kunciBaru() }));
    expect(tolak?.ok).toBeFalsy();
    sesi.pengguna = admin;
    const h = await Admin.aksiGantiTautanPemodal(null, isian({ id: undangan.id, kunci_kirim: kunciBaru() }));
    expect(h?.ok).toBe(true);
    expect(h?.nilai?.berlaku).toMatch(/WIB$/);
    expect((await A.infoUndangan(u.db, tokenDari(h?.nilai?.tautan))).sah).toBe(true);
  });

  it("tanpa kunci atau dengan pilihan aktif yang tidak sah → galat, tanpa tulisan", async () => {
    sesi.pengguna = admin;
    const riwayat0 = await hitung(S.riwayat);
    expect((await Admin.aksiUbahAktifAkun(null, isian({ pengguna_id: k.pengelolaA.id, aktif: "0" })))?.galat).toMatch(/Kunci kiriman tidak sah/);
    expect((await Admin.aksiUbahAktifAkun(null, isian({ pengguna_id: k.pengelolaA.id, aktif: "ya", kunci_kirim: kunciBaru() })))?.galat).toBeTruthy();
    expect(await hitung(S.riwayat)).toBe(riwayat0);
  });

  it("tautan atur ulang per akun: kunci sama → satu tautan", async () => {
    sesi.pengguna = admin;
    const awal = await hitung(S.undangan, and(eq(S.undangan.jenis, "atur_ulang_sandi"), eq(S.undangan.pengguna_id, k.pemodalB.id)));
    const kunci = kunciBaru();
    const a = await Admin.aksiTautanAturUlangAkun(null, isian({ pengguna_id: k.pemodalB.id, kunci_kirim: kunci }));
    const b = await Admin.aksiTautanAturUlangAkun(null, isian({ pengguna_id: k.pemodalB.id, kunci_kirim: kunci }));
    expect(a?.ok && b?.ok).toBe(true);
    expect(await hitung(S.undangan, and(eq(S.undangan.jenis, "atur_ulang_sandi"), eq(S.undangan.pengguna_id, k.pemodalB.id)))).toBe(awal + 1);
  });
});
