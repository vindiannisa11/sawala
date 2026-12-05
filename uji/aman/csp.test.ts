/**
 * CSP bernonce, HSTS, dan header statis (rancangan Tahap 6 §8.4 baris 6, D-15, D-16, D-17; kritik aman A-1, AB-7).
 */
import { describe, it, expect } from "vitest";
import { headerKeamanan, modusCsp, nonceBaru, situsHttps, susunCsp, HEADER_CSP, HEADER_CSP_LAPORAN } from "@/app/_server/csp";
import { ipDariHeader, uaDariHeader } from "@/app/_server/ip";
import nextConfig from "../../next.config";

const N = "bm9uY2UtdWppLTEyMw==";
const peta = (pasangan: [string, string][]) => Object.fromEntries(pasangan);
const kepala = (isi: Record<string, string>) => ({ get: (k: string) => isi[k.toLowerCase()] ?? null });

describe("susunCsp", () => {
  it("http produksi: nonce + strict-dynamic, style tanpa nonce, frame-ancestors none, tanpa upgrade", () => {
    const csp = susunCsp(N, { https: false, dev: false });
    expect(csp).toContain(`script-src 'self' 'nonce-${N}' 'strict-dynamic'`);
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).not.toMatch(/style-src[^;]*nonce/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("img-src 'self' blob: data:");
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("https menambah upgrade-insecure-requests; dev menambah unsafe-eval", () => {
    expect(susunCsp(N, { https: true, dev: false })).toContain("upgrade-insecure-requests");
    expect(susunCsp(N, { https: false, dev: true })).toContain("'unsafe-eval'");
  });

  it("nonce acak dan berbeda tiap panggilan", () => {
    const a = nonceBaru();
    const b = nonceBaru();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(a.length).toBeGreaterThanOrEqual(22);
  });
});

describe("headerKeamanan", () => {
  it("A-1: header PERMINTAAN Content-Security-Policy memuat nonce yang sama dengan tanggapan, plus x-nonce", () => {
    const h = headerKeamanan(N, { NODE_ENV: "production", SAWALA_URL: "http://localhost:3106", SAWALA_KUKI_TIDAK_AMAN: "1" });
    const minta = peta(h.permintaan);
    const jawab = peta(h.tanggapan);
    expect(minta[HEADER_CSP]).toContain(`'nonce-${N}'`);
    expect(minta["x-nonce"]).toBe(N);
    expect(jawab[HEADER_CSP]).toBe(minta[HEADER_CSP]);
    expect(jawab["Strict-Transport-Security"]).toBeUndefined();
    expect(jawab[HEADER_CSP]).not.toContain("upgrade-insecure-requests");
  });

  it("mode laporan: tanggapan Report-Only, permintaan tetap Content-Security-Policy", () => {
    const env = { NODE_ENV: "production", SAWALA_URL: "https://kebun.contoh.id", SAWALA_CSP: "laporan" };
    expect(modusCsp(env)).toBe("laporan");
    const h = headerKeamanan(N, env);
    expect(peta(h.permintaan)[HEADER_CSP]).toContain(`'nonce-${N}'`);
    expect(peta(h.tanggapan)[HEADER_CSP_LAPORAN]).toContain(`'nonce-${N}'`);
    expect(peta(h.tanggapan)[HEADER_CSP]).toBeUndefined();
    expect(modusCsp({})).toBe("tegak");
  });

  it("https: HSTS tanpa includeSubDomains kecuali SAWALA_HSTS_SUBDOMAIN=1 (AB-7)", () => {
    const env = { NODE_ENV: "production", SAWALA_URL: "https://kebun.contoh.id" };
    expect(situsHttps(env)).toBe(true);
    const jawab = peta(headerKeamanan(N, env).tanggapan);
    expect(jawab["Strict-Transport-Security"]).toBe("max-age=31536000");
    expect(jawab[HEADER_CSP]).toContain("upgrade-insecure-requests");
    const sub = peta(headerKeamanan(N, { ...env, SAWALA_HSTS_SUBDOMAIN: "1" }).tanggapan);
    expect(sub["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains");
  });

  it("https dengan kuki tidak aman tidak dianggap https (tidak ada HSTS)", () => {
    expect(situsHttps({ SAWALA_URL: "https://x.test", SAWALA_KUKI_TIDAK_AMAN: "1" })).toBe(false);
    expect(situsHttps({})).toBe(false);
  });
});

describe("next.config headers() (D-17)", () => {
  it("memuat header statis D-17, tanpa HSTS, dan poweredByHeader mati", async () => {
    const semua = await nextConfig.headers!();
    const umum = semua.find((h) => h.source === "/:path*")!;
    const kunci = Object.fromEntries(umum.headers.map((h) => [h.key, h.value]));
    expect(kunci["Permissions-Policy"]).toBe("camera=(), microphone=(), geolocation=(), payment=(), usb=()");
    expect(kunci["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(kunci["Cross-Origin-Resource-Policy"]).toBe("same-origin");
    expect(kunci["X-Robots-Tag"]).toBe("noindex, nofollow");
    expect(JSON.stringify(semua)).not.toContain("Strict-Transport-Security");
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

describe("ipDariHeader (D-14, AB-5)", () => {
  it("tanpa SAWALA_PROXY_TEPERCAYA=1 → null, walau ada x-forwarded-for", () => {
    expect(ipDariHeader(kepala({ "x-forwarded-for": "1.2.3.4" }), {})).toBeNull();
    expect(ipDariHeader(kepala({ "x-forwarded-for": "1.2.3.4" }), { SAWALA_PROXY_TEPERCAYA: "0" })).toBeNull();
  });

  it("hop paling kanan bawaan; SAWALA_PROXY_HOP=2 mengambil yang kedua dari kanan", () => {
    const h = kepala({ "x-forwarded-for": "6.6.6.6, 203.0.113.9, 10.0.0.2" });
    expect(ipDariHeader(h, { SAWALA_PROXY_TEPERCAYA: "1" })).toBe("10.0.0.2");
    expect(ipDariHeader(h, { SAWALA_PROXY_TEPERCAYA: "1", SAWALA_PROXY_HOP: "2" })).toBe("203.0.113.9");
  });

  it("hop yang bukan IP → null; port dan kurung IPv6 dibuang", () => {
    expect(ipDariHeader(kepala({ "x-forwarded-for": "bukan-ip" }), { SAWALA_PROXY_TEPERCAYA: "1" })).toBeNull();
    expect(ipDariHeader(kepala({ "x-forwarded-for": "1.2.3.4:5555" }), { SAWALA_PROXY_TEPERCAYA: "1" })).toBe("1.2.3.4");
    expect(ipDariHeader(kepala({ "x-forwarded-for": "[2001:DB8::1]:443" }), { SAWALA_PROXY_TEPERCAYA: "1" })).toBe("2001:db8::1");
    expect(ipDariHeader(kepala({}), { SAWALA_PROXY_TEPERCAYA: "1" })).toBeNull();
  });

  it("agen pengguna dipotong 120 huruf tanpa baris baru", () => {
    const ua = uaDariHeader(kepala({ "user-agent": "A\r\nB" + "x".repeat(300) }))!;
    expect(ua.length).toBe(120);
    expect(ua).not.toMatch(/[\r\n]/);
    expect(uaDariHeader(kepala({}))).toBeNull();
  });
});
