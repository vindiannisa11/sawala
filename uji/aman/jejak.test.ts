/**
 * Jejak akun (rancangan Tahap 6 §8.4 baris 7, D-21; kritik aman AB-19). Basis data uji sendiri.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { dbUji } from "../bantu/db";
import { siapkanDuaKebun } from "../bantu/kebun";

vi.mock("server-only", () => ({}));

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let nomor = 0;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  A.jedaPercobaan.tidur = async () => {};
});
afterAll(() => u?.tutup());

async function akunBaru() {
  nomor += 1;
  const pengenal = `jejak${nomor}@contoh.test`;
  const { token } = await A.buatUndanganAnggota(k.kxA, { peran: "pengelola" });
  const sesi = await A.terimaUndanganAkunBaru(u.db, token, { nama: `Jejak ${nomor}`, pengenal, sandi: "sandi-rahasia-9" });
  return { p: (await A.penggunaDariToken(u.db, sesi.token))!, pengenal };
}

async function jenisJejak(pengguna_id: string) {
  const b = await u.db.select({ jenis: S.jejak_akun.jenis }).from(S.jejak_akun).where(eq(S.jejak_akun.pengguna_id, pengguna_id)).orderBy(S.jejak_akun.waktu_ms, sql`rowid`);
  return b.map((x) => x.jenis);
}

describe("ringkasIp", () => {
  it("IPv4 /24, IPv6 /48, IPv4-dalam-IPv6, tidak sah → null", () => {
    expect(A.ringkasIp("192.168.1.77")).toBe("192.168.1.0/24");
    expect(A.ringkasIp("::ffff:10.2.3.4")).toBe("10.2.3.0/24");
    expect(A.ringkasIp("2001:db8:abcd:12::1")).toBe("2001:db8:abcd::/48");
    expect(A.ringkasIp("::1")).toBe("0:0:0::/48");
    expect(A.ringkasIp("bukan-ip")).toBeNull();
    expect(A.ringkasIp(null)).toBeNull();
  });
});

describe("setiap peristiwa akun menulis satu baris", () => {
  it("masuk berhasil, gagal, dan terkunci; IP dipotong; terkunci ditulis sekali", async () => {
    const { p, pengenal } = await akunBaru();
    const ip = "192.168.1.77";
    expect(await A.masuk(u.db, pengenal, "sandi-rahasia-9", { ip, ua: "HP Uji" })).not.toBeNull();
    for (let i = 0; i < 5; i++) expect(await A.masuk(u.db, pengenal, "salah-" + i, { ip })).toBeNull();
    await expect(A.masuk(u.db, pengenal, "salah-6", { ip })).rejects.toBeInstanceOf(A.GalatData);
    await expect(A.masuk(u.db, pengenal, "salah-7", { ip })).rejects.toBeInstanceOf(A.GalatData);
    // undangan_dipakai saat mendaftar, masuk, 5 gagal, 1 terkunci (percobaan ke-7 tidak menulis lagi).
    expect(await jenisJejak(p.id)).toEqual(["undangan_dipakai", "masuk", "gagal", "gagal", "gagal", "gagal", "gagal", "terkunci"]);
    const [masuk] = await u.db.select().from(S.jejak_akun).where(and(eq(S.jejak_akun.pengguna_id, p.id), eq(S.jejak_akun.jenis, "masuk")));
    expect(masuk.ip_ringkas).toBe("192.168.1.0/24");
    expect(masuk.ua_ringkas).toBe("HP Uji");
  });

  it("pengenal tidak dikenal: baris gagal tanpa pengguna_id", async () => {
    const [sebelum] = await u.db.select({ n: sql<number>`count(*)` }).from(S.jejak_akun).where(sql`${S.jejak_akun.pengguna_id} is null`);
    expect(await A.masuk(u.db, "tidak.ada.siapa@contoh.test", "salah-salah", { ip: "198.51.100.40" })).toBeNull();
    const [sesudah] = await u.db.select({ n: sql<number>`count(*)` }).from(S.jejak_akun).where(sql`${S.jejak_akun.pengguna_id} is null`);
    expect(Number(sesudah.n)).toBe(Number(sebelum.n) + 1);
  });

  it("keluar semua, ganti sandi, dan atur ulang masing-masing satu baris", async () => {
    const { p } = await akunBaru();
    await A.keluarSemua(u.db, p, { ip: "10.0.0.1" });
    await A.gantiSandi(u.db, p, "sandi-rahasia-9", "sandi-baru-123", { ip: "10.0.0.1" });
    const reset = await A.buatTautanAturUlang(k.kxA, p.id);
    await A.aturUlangSandi(u.db, reset.token, "sandi-baru-456", { ip: "10.0.0.1" });
    expect(await jenisJejak(p.id)).toEqual(["undangan_dipakai", "keluar_semua", "ganti_sandi", "atur_ulang"]);
  });

  it("bacaJejakSaya hanya mengembalikan baris milik sendiri, paling baru dulu, paling banyak batas", async () => {
    const a = await akunBaru();
    const b = await akunBaru();
    await A.masuk(u.db, a.pengenal, "sandi-rahasia-9", { ip: "10.9.9.9" });
    await A.masuk(u.db, b.pengenal, "sandi-rahasia-9", { ip: "10.8.8.8" });
    const milikA = await A.bacaJejakSaya(u.db, a.p.id, 10);
    expect(milikA.map((x) => x.jenis)).toEqual(["masuk", "undangan_dipakai"]);
    expect(milikA.every((x) => x.ip_ringkas !== "10.8.8.0/24")).toBe(true);
    expect(await A.bacaJejakSaya(u.db, a.p.id, 1)).toHaveLength(1);
  });

  it("baris lebih dari 90 hari dihapus pembersihan; yang lebih baru tetap", async () => {
    const { p } = await akunBaru();
    const kini = Date.now();
    await A.catatJejak(u.db, { pengguna_id: p.id, jenis: "masuk", waktu_ms: kini - A.UMUR_JEJAK_MS - 1000 });
    await A.catatJejak(u.db, { pengguna_id: p.id, jenis: "masuk", waktu_ms: kini - A.UMUR_JEJAK_MS + 60_000 });
    const hasil = await A.bersihkanAkunLama(u.db, kini);
    expect(hasil.jejak).toBeGreaterThanOrEqual(1);
    const sisa = await u.db.select({ w: S.jejak_akun.waktu_ms }).from(S.jejak_akun).where(eq(S.jejak_akun.pengguna_id, p.id));
    expect(sisa.every((x) => x.w >= kini - A.UMUR_JEJAK_MS)).toBe(true);
    expect(sisa.length).toBe(2); // undangan_dipakai + baris 89 hari
  });

  it("jejak tidak pernah ditulis ke riwayat kebun", async () => {
    const { pengenal } = await akunBaru();
    const [sebelum] = await u.db.select({ n: sql<number>`count(*)` }).from(S.riwayat);
    await A.masuk(u.db, pengenal, "sandi-rahasia-9", { ip: "10.7.7.7" });
    await A.masuk(u.db, pengenal, "salah-salah", { ip: "10.7.7.7" });
    const [sesudah] = await u.db.select({ n: sql<number>`count(*)` }).from(S.riwayat);
    expect(Number(sesudah.n)).toBe(Number(sebelum.n));
  });
});
