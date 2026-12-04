/**
 * `jalankanKirim` bersama (src/app/_server/kirim.ts; slice D1): nasib jawaban untuk Antrean yang mengirim di latar.
 * Sesi habis dan akun yang dikeluarkan dari kebun menjadi DITOLAK dengan pesan jelas (tanpa redirect/notFound yang
 * memindahkan halaman di tengah pengiriman, dan tanpa dicoba ulang selamanya); MenungguKirimanAsal dan galat tak
 * dikenal tetap menunggu; kiriman sah memanggil revalidatePath layout kebun.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import type * as A from "@/inti/akses";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import { MenungguKirimanAsal } from "@/inti/catat/bersama/galat";
import { nasibHasil } from "@/ui/draf/rekaman";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun } from "./bantu/kebun";

const sesi = vi.hoisted(() => ({ pengguna: null as A.PenggunaMasuk | null, db: null as unknown }));
const revalidatePath = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() => vi.fn());
const notFound = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect, notFound }));
vi.mock("@/app/_server/sesi", () => ({
  penggunaKini: async () => sesi.pengguna,
  db: async () => sesi.db,
}));

const { jalankanKirim, PESAN_SESI_HABIS, PESAN_BUKAN_ANGGOTA } = await import("@/app/_server/kirim");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;

beforeAll(async () => {
  u = await dbUji();
  sesi.db = u.db;
  k = await siapkanDuaKebun(u.db);
});
afterAll(() => u?.tutup());

const hasilContoh: HasilCatat = { id: "x", ids: {}, ulang: false, peringatan: [] };

function kiriman(penggunaId: string, usahaId: string) {
  const fd = new FormData();
  fd.set("kunci_kirim", crypto.randomBytes(16).toString("hex"));
  fd.set("pengguna_draf", penggunaId);
  fd.set("usaha_draf", usahaId);
  return fd;
}

describe("jalankanKirim bersama", () => {
  it("sesi habis → ditolak dengan pesan, tanpa redirect, perintah tidak jalan", async () => {
    sesi.pengguna = null;
    const perintah = vi.fn(async () => hasilContoh);
    const h = await jalankanKirim(k.usahaA, kiriman(k.pengelolaA.id, k.usahaA), perintah);
    expect(h).toEqual({ ok: false, galat: PESAN_SESI_HABIS });
    expect(nasibHasil(h).status).toBe("ditolak");
    expect(perintah).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("bukan (lagi) anggota kebun → ditolak dengan pesan, tanpa notFound", async () => {
    sesi.pengguna = k.pemodalB;
    const perintah = vi.fn(async () => hasilContoh);
    const h = await jalankanKirim(k.usahaA, kiriman(k.pemodalB.id, k.usahaA), perintah);
    expect(h).toEqual({ ok: false, galat: PESAN_BUKAN_ANGGOTA });
    expect(nasibHasil(h).status).toBe("ditolak");
    expect(perintah).not.toHaveBeenCalled();
    expect(notFound).not.toHaveBeenCalled();
  });

  it("kiriman sah → ok dan revalidatePath layout kebun", async () => {
    sesi.pengguna = k.pengelolaA;
    revalidatePath.mockClear();
    const perintah = vi.fn(async (kx: A.Konteks) => ({ ...hasilContoh, id: kx.pengguna.id }));
    const h = await jalankanKirim(k.usahaA, kiriman(k.pengelolaA.id, k.usahaA), perintah);
    expect(h).toEqual({ ok: true, hasil: { ...hasilContoh, id: k.pengelolaA.id } });
    expect(revalidatePath).toHaveBeenCalledWith(`/k/${k.usahaA}`, "layout");
  });

  it("draf akun lain → ditolak; baris asal belum sampai dan galat tak dikenal → menunggu", async () => {
    sesi.pengguna = k.pengelolaA;
    const lain = await jalankanKirim(k.usahaA, kiriman(k.pemodalA.id, k.usahaA), async () => hasilContoh);
    expect(nasibHasil(lain).status).toBe("ditolak");
    const asal = await jalankanKirim(k.usahaA, kiriman(k.pengelolaA.id, k.usahaA), async () => {
      throw new MenungguKirimanAsal();
    });
    expect(asal).toMatchObject({ ok: false, tunggu: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rusak = await jalankanKirim(k.usahaA, kiriman(k.pengelolaA.id, k.usahaA), async () => {
      throw new Error("basis data sibuk");
    });
    expect(nasibHasil(rusak).status).toBe("menunggu");
  });
});
