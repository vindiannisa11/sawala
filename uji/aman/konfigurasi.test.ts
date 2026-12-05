/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Konfigurasi produksi gagal-tertutup dan kuki (rancangan Tahap 6 §8.4 baris 5, D-18, D-19, D-20, D-24, H-8, H-9, H-12;
 * kritik aman A-7, A-8, A-10, AB-1).
 */
import { describe, it, expect, vi } from "vitest";
import path from "node:path";
import { alamatDari, hostLokal, periksaKonfigurasi } from "@/app/_server/konfigurasi";
import { tautanMasukanDari } from "@/app/_server/masukan";

vi.mock("server-only", () => ({}));

const CWD = path.resolve("/srv/sawala/app");
/** Konfigurasi produksi jalur A yang sah. */
const SAH = {
  NODE_ENV: "production",
  SAWALA_URL: "https://kebun.contoh.id",
  SAWALA_URL_BUILD: "https://kebun.contoh.id",
  SAWALA_PROXY_TEPERCAYA: "1",
  SAWALA_DB_URL: "file:/srv/sawala/data/sawala.db",
  SAWALA_BERKAS_DIR: "/srv/sawala/data/berkas",
  SAWALA_CADANGAN_DIR: "/srv/cadangan",
};
const cek = (env: Record<string, string | undefined>) => periksaKonfigurasi(env, { cwd: CWD });
const galat = (env: Record<string, string | undefined>) => cek(env).galat.join("\n");

describe("periksaKonfigurasi", () => {
  it("konfigurasi sah: tanpa galat dan tanpa peringatan", () => {
    expect(cek(SAH)).toEqual({ galat: [], peringatan: [] });
  });

  it("di luar produksi tidak ada galat", () => {
    expect(cek({ NODE_ENV: "development" }).galat).toEqual([]);
    expect(cek({}).galat).toEqual([]);
  });

  it("produksi tanpa SAWALA_URL → galat", () => {
    expect(galat({ ...SAH, SAWALA_URL: undefined, SAWALA_URL_BUILD: undefined })).toMatch(/SAWALA_URL wajib diisi/);
  });

  it("http tanpa SAWALA_KUKI_TIDAK_AMAN → galat; https + TIDAK_AMAN → galat", () => {
    expect(galat({ ...SAH, SAWALA_URL: "http://kebun.contoh.id", SAWALA_URL_BUILD: "http://kebun.contoh.id" })).toMatch(/harus https/);
    expect(galat({ ...SAH, SAWALA_KUKI_TIDAK_AMAN: "1" })).toMatch(/tidak boleh dipakai dengan alamat https/);
  });

  it("A-10: TIDAK_AMAN hanya untuk host jaringan lokal", () => {
    const http = (url: string) => ({ ...SAH, SAWALA_URL: url, SAWALA_URL_BUILD: url, SAWALA_KUKI_TIDAK_AMAN: "1" });
    expect(galat(http("http://203.0.113.5"))).toMatch(/hanya untuk jaringan lokal/);
    expect(galat(http("http://kebun.contoh.id"))).toMatch(/hanya untuk jaringan lokal/);
    for (const url of ["http://192.168.1.10:3000", "http://localhost:3106", "http://127.0.0.1:3000", "http://10.1.2.3", "http://172.20.0.5", "http://sawala.local", "http://[::1]:3000"]) {
      expect(cek(http(url)).galat, url).toEqual([]);
    }
    expect(hostLokal("172.32.0.1")).toBe(false);
    expect(hostLokal("192.169.0.1")).toBe(false);
    expect(hostLokal("999.168.0.1")).toBe(false);
  });

  it("D-18: SAWALA_URL saat build berbeda atau kosong → galat; tidak disetel (bukan bundel Next) → dilewati", () => {
    expect(galat({ ...SAH, SAWALA_URL_BUILD: "https://lain.contoh.id" })).toMatch(/berbeda dengan saat build/);
    expect(galat({ ...SAH, SAWALA_URL_BUILD: "" })).toMatch(/dibuild tanpa SAWALA_URL/);
    expect(cek({ ...SAH, SAWALA_URL_BUILD: "https://kebun.contoh.id/" }).galat).toEqual([]);
    expect(cek({ ...SAH, SAWALA_URL_BUILD: undefined }).galat).toEqual([]);
  });

  it("libsql:// tanpa SAWALA_DB_TOKEN → galat; A-8: libsql + berkas lokal tanpa SAWALA_BERKAS_PERSISTEN → galat", () => {
    const b = { ...SAH, SAWALA_DB_URL: "libsql://sawala-contoh.turso.io" };
    expect(galat(b)).toMatch(/membutuhkan SAWALA_DB_TOKEN/);
    expect(galat({ ...b, SAWALA_DB_TOKEN: "rahasia" })).toMatch(/SAWALA_BERKAS_PERSISTEN=1/);
    expect(cek({ ...b, SAWALA_DB_TOKEN: "rahasia", SAWALA_BERKAS_PERSISTEN: "1" }).galat).toEqual([]);
    // Pesan tidak pernah memuat nilai URL atau token.
    const semua = galat({ ...b, SAWALA_DB_URL: "libsql://x.test?authToken=TOKENRAHASIA" });
    expect(semua).not.toContain("TOKENRAHASIA");
    expect(semua).not.toContain("x.test");
  });

  it("SAWALA_BERKAS_JENIS=objek → galat 'Penyimpanan objek belum dipasang'; nilai lain → galat", () => {
    expect(galat({ ...SAH, SAWALA_BERKAS_JENIS: "objek" })).toMatch(/Penyimpanan objek belum dipasang/);
    expect(galat({ ...SAH, SAWALA_BERKAS_JENIS: "s3" })).toMatch(/hanya boleh lokal/);
    expect(cek({ ...SAH, SAWALA_BERKAS_JENIS: "lokal" }).galat).toEqual([]);
  });

  it("A-7: SAWALA_PROXY_TEPERCAYA wajib 0 atau 1 di produksi", () => {
    expect(galat({ ...SAH, SAWALA_PROXY_TEPERCAYA: undefined })).toMatch(/SAWALA_PROXY_TEPERCAYA wajib/);
    expect(galat({ ...SAH, SAWALA_PROXY_TEPERCAYA: "ya" })).toMatch(/SAWALA_PROXY_TEPERCAYA wajib/);
    expect(cek({ ...SAH, SAWALA_PROXY_TEPERCAYA: "0" }).galat).toEqual([]);
    expect(galat({ ...SAH, SAWALA_PROXY_HOP: "0" })).toMatch(/SAWALA_PROXY_HOP/);
    expect(galat({ ...SAH, SAWALA_CSP: "mati" })).toMatch(/SAWALA_CSP/);
  });

  it("jalur basis data relatif → peringatan saja", () => {
    const h = cek({ ...SAH, SAWALA_DB_URL: "file:data/sawala.db" });
    expect(h.galat).toEqual([]);
    expect(h.peringatan.join("\n")).toMatch(/jalur relatif/);
  });

  it("H-12: data, foto, atau cadangan di bawah public/ → galat di produksi, peringatan di dev", () => {
    for (const env of [
      { SAWALA_DB_URL: "file:public/sawala.db" },
      { SAWALA_BERKAS_DIR: "public/berkas" },
      { SAWALA_CADANGAN_DIR: path.join(CWD, "public", "cadangan") },
    ]) {
      expect(galat({ ...SAH, ...env })).toMatch(/folder public/);
      expect(cek({ NODE_ENV: "development", ...env }).peringatan.join("\n")).toMatch(/folder public/);
    }
  });
});

describe("alamatDari (W4)", () => {
  const jahat = { get: (k: string) => ({ host: "penyerang.test", "x-forwarded-host": "penyerang.test", "x-forwarded-proto": "https" })[k] ?? null };

  it("produksi tanpa SAWALA_URL melempar; header Host jahat tidak pernah dipakai", () => {
    expect(() => alamatDari({ NODE_ENV: "production" }, jahat)).toThrow(/SAWALA_URL/);
    expect(alamatDari({ NODE_ENV: "production", SAWALA_URL: "https://kebun.contoh.id/" }, jahat)).toBe("https://kebun.contoh.id");
  });

  it("dev tanpa SAWALA_URL memakai header (perilaku lama)", () => {
    const lokal = { get: (k: string) => ({ host: "192.168.1.5:3000" })[k as "host"] ?? null };
    expect(alamatDari({ NODE_ENV: "development" }, lokal)).toBe("http://192.168.1.5:3000");
  });
});

describe("nama kuki sesi (D-20, H-9)", () => {
  it("__Host- bila Secure (produksi), sawala_sesi di dev dan mode LAN; hapus memakai atribut yang sama (AB-1)", async () => {
    const { namaKukiUntuk, opsiKukiUntuk } = await import("@/app/_server/sesi");
    expect(namaKukiUntuk({ NODE_ENV: "production" })).toBe("__Host-sawala_sesi");
    expect(namaKukiUntuk({ NODE_ENV: "production", SAWALA_KUKI_TIDAK_AMAN: "1" })).toBe("sawala_sesi");
    expect(namaKukiUntuk({ NODE_ENV: "development" })).toBe("sawala_sesi");
    const hapus = opsiKukiUntuk({ NODE_ENV: "production" }, 0);
    expect(hapus).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
    expect(opsiKukiUntuk({ NODE_ENV: "development" }, 10).secure).toBe(false);
  });

  it("alamatAsal di produksi memakai SAWALA_URL, bukan header", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SAWALA_URL", "https://kebun.contoh.id");
    try {
      const { alamatAsal } = await import("@/app/_server/sesi");
      expect(await alamatAsal()).toBe("https://kebun.contoh.id");
      vi.stubEnv("SAWALA_URL", "");
      await expect(alamatAsal()).rejects.toThrow(/SAWALA_URL/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("tautan masukan (D-24)", () => {
  it("kosong atau tidak sah → null; nomor 08… menjadi 628…", () => {
    expect(tautanMasukanDari({})).toBeNull();
    expect(tautanMasukanDari({ SAWALA_KONTAK_ADMIN: "" })).toBeNull();
    expect(tautanMasukanDari({ SAWALA_KONTAK_ADMIN: "javascript:alert(1)" })).toBeNull();
    expect(tautanMasukanDari({ SAWALA_KONTAK_ADMIN: "0812-3456-7890" })).toBe("https://wa.me/6281234567890?text=Masukan%20Sawala%3A%20");
    expect(tautanMasukanDari({ SAWALA_KONTAK_ADMIN: "+62 812 3456 7890" } as any)).toMatch(/^https:\/\/wa\.me\/6281234567890\?/);
  });
});
