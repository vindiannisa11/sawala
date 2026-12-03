/**
 * Kata sandi, token, dan pengenal masuk. Memakai node:crypto saja (tanpa pustaka native).
 */
import { scrypt as scryptCb, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (sandi: string, garam: Buffer, panjang: number, opsi: object) => Promise<Buffer>;

const N = 16384;
const R = 8;
const P = 1;
const PANJANG = 64;

export const SANDI_MIN = 8;

export async function hashSandi(sandi: string): Promise<string> {
  const garam = randomBytes(16);
  const hasil = await scrypt(sandi.normalize("NFKC"), garam, PANJANG, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${garam.toString("base64")}$${hasil.toString("base64")}`;
}

export async function cocokSandi(sandi: string, tersimpan: string): Promise<boolean> {
  const bagian = tersimpan.split("$");
  if (bagian.length !== 6 || bagian[0] !== "scrypt") return false;
  const [, n, r, p, garam64, hash64] = bagian;
  const harapan = Buffer.from(hash64, "base64");
  const hasil = await scrypt(sandi.normalize("NFKC"), Buffer.from(garam64, "base64"), harapan.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  });
  return hasil.length === harapan.length && timingSafeEqual(hasil, harapan);
}

/** Hash pengganti untuk akun yang belum punya sandi: tidak akan pernah cocok. */
export const SANDI_TERKUNCI = "terkunci";

/** Token acak untuk kuki sesi dan tautan undangan. */
export function tokenBaru(): string {
  return randomBytes(32).toString("base64url");
}

/** Yang disimpan di basis data hanyalah hash token. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Bentuk baku pengenal masuk:
 * - email: huruf kecil, tanpa spasi tepi;
 * - nomor HP Indonesia: hanya angka diawali 62 (08xx, +628xx, 628xx, dan 8xx menjadi 628xx).
 * Mengembalikan null bila bukan keduanya.
 */
export function bakukanPengenal(masukan: string): string | null {
  const s = masukan.trim();
  if (!s) return null;
  if (s.includes("@")) {
    const e = s.toLowerCase();
    return POLA_EMAIL.test(e) && e.length <= 254 ? e : null;
  }
  if (!/^[+\d\s().-]+$/.test(s)) return null;
  let d = s.replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  if (!d.startsWith("62")) return null;
  if (d.length < 10 || d.length > 15) return null;
  return d;
}

/** Untuk tampilan: 6281234567890 → 0812-3456-7890; email apa adanya. */
export function tampilkanPengenal(p: string): string {
  if (p.includes("@") || !p.startsWith("62")) return p;
  const lokal = "0" + p.slice(2);
  return lokal.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}
