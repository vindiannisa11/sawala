/**
 * Jejak akun (rancangan Tahap 6 D-21; catatan-aman W7, W8). Tabel `jejak_akun`, tidak pernah `riwayat` kebun. IP dipotong
 * (IPv4 /24, IPv6 /48), UA ≤ 120 huruf, simpan 90 hari (dibersihkan sesekali dari jalur masuk).
 */
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { isIP } from "node:net";
import type { Db, DbAtauTx } from "./db";
import { jejak_akun, type JenisJejak } from "../skema/akun";

export const UMUR_JEJAK_MS = 90 * 24 * 60 * 60 * 1000;
/**
 * Jaringan yang pernah membuat sesi dalam jangka ini dianggap dikenal (AB-4). Harus lebih panjang dari umur sesi mutlak
 * (30 hari): pengguna yang sesinya habis pada hari 30 masih dikenal saat masuk ulang. Sama dengan umur simpan jejak.
 */
export const JANGKA_JARINGAN_DIKENAL_MS = 90 * 24 * 60 * 60 * 1000;
/** Jenis jejak yang menandai sesi baru dari sebuah jaringan (masuk biasa, ganti sandi, atur ulang, undangan). */
export const JENIS_JEJAK_SESI: readonly JenisJejak[] = ["masuk", "ganti_sandi", "atur_ulang", "undangan_dipakai"];
export const PANJANG_UA_JEJAK = 120;
export const BATAS_JEJAK_BACA = 50;

export type BarisJejak = { id: string; jenis: JenisJejak; ip_ringkas: string | null; ua_ringkas: string | null; waktu_ms: number };

function bentangkanIpv6(ip: string): number[] | null {
  const [kiri, kanan, ...lebih] = ip.split("::");
  if (lebih.length) return null;
  const a = kiri ? kiri.split(":") : [];
  const b = kanan !== undefined ? (kanan ? kanan.split(":") : []) : null;
  const isi = b === null ? a : [...a, ...Array(8 - a.length - b.length).fill("0"), ...b];
  if (isi.length !== 8) return null;
  const angka = isi.map((h) => parseInt(h, 16));
  return angka.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? angka : null;
}

/** "192.168.1.77" → "192.168.1.0/24"; IPv6 → /48; "::ffff:a.b.c.d" sebagai IPv4; tidak sah atau null → null. Murni. */
export function ringkasIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  let s = ip.trim().toLowerCase();
  const peta = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (peta) s = peta[1];
  const v = isIP(s);
  if (v === 4) {
    const [a, b, c] = s.split(".");
    return `${a}.${b}.${c}.0/24`;
  }
  if (v === 6) {
    const angka = bentangkanIpv6(s.replace(/%.*$/, ""));
    if (!angka) return null;
    return `${angka
      .slice(0, 3)
      .map((n) => n.toString(16))
      .join(":")}::/48`;
  }
  return null;
}

/**
 * Satuan IP untuk ember pembatas percobaan (perbaikan tinjauan Tahap 6): IPv4 = alamat penuh; "::ffff:a.b.c.d" sebagai
 * IPv4; IPv6 = /64 (satu pelanggan biasanya memegang /64 utuh, jadi alamat /128 bisa diganti pada setiap percobaan);
 * bentuk tidak sah = apa adanya (huruf kecil), tidak pernah dilebur ke `tanpa-ip`. Murni.
 */
export function ipEmber(ip: string): string {
  let s = ip.trim().toLowerCase();
  const peta = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (peta) s = peta[1];
  const v = isIP(s);
  if (v === 4) return s;
  if (v === 6) {
    const angka = bentangkanIpv6(s.replace(/%.*$/, ""));
    if (!angka) return s;
    return `${angka
      .slice(0, 4)
      .map((n) => n.toString(16))
      .join(":")}::/64`;
  }
  return s;
}

function ringkasUa(ua: string | null | undefined): string | null {
  if (!ua) return null;
  const s = ua.replace(/[\r\n\t]+/g, " ").trim();
  return s ? s.slice(0, PANJANG_UA_JEJAK) : null;
}

export async function catatJejak(
  db: DbAtauTx,
  isian: { pengguna_id: string | null; jenis: JenisJejak; ip?: string | null; ua?: string | null; waktu_ms?: number },
): Promise<void> {
  await db.insert(jejak_akun).values({
    pengguna_id: isian.pengguna_id,
    jenis: isian.jenis,
    ip_ringkas: ringkasIp(isian.ip),
    ua_ringkas: ringkasUa(isian.ua),
    waktu_ms: isian.waktu_ms ?? Date.now(),
  });
}

/** Jejak milik sendiri untuk /akun (paling baru dulu). Tidak pernah membaca jejak akun lain. */
export async function bacaJejakSaya(db: Db, pengguna_id: string, batas = 10): Promise<BarisJejak[]> {
  return db
    .select({ id: jejak_akun.id, jenis: jejak_akun.jenis, ip_ringkas: jejak_akun.ip_ringkas, ua_ringkas: jejak_akun.ua_ringkas, waktu_ms: jejak_akun.waktu_ms })
    .from(jejak_akun)
    .where(eq(jejak_akun.pengguna_id, pengguna_id))
    // rowid memecah seri bila dua peristiwa jatuh di milidetik yang sama.
    .orderBy(desc(jejak_akun.waktu_ms), sql`rowid desc`)
    .limit(Math.max(1, Math.min(batas, BATAS_JEJAK_BACA)));
}

/**
 * Apakah akun ini pernah membuat sesi (JENIS_JEJAK_SESI) dari jaringan IP yang sama (ringkasIp: /24 atau /48) dalam
 * JANGKA_JARINGAN_DIKENAL_MS terakhir (AB-4).
 */
export async function jaringanPernahMasuk(db: Db, pengguna_id: string, ip: string | null, kini_ms = Date.now()): Promise<boolean> {
  const jaringan = ringkasIp(ip);
  if (!jaringan) return false;
  const [b] = await db
    .select({ id: jejak_akun.id })
    .from(jejak_akun)
    .where(
      and(
        eq(jejak_akun.pengguna_id, pengguna_id),
        inArray(jejak_akun.jenis, [...JENIS_JEJAK_SESI]),
        eq(jejak_akun.ip_ringkas, jaringan),
        gte(jejak_akun.waktu_ms, kini_ms - JANGKA_JARINGAN_DIKENAL_MS),
      ),
    )
    .limit(1);
  return !!b;
}

export async function bersihkanJejakLama(db: Db, kini_ms?: number): Promise<number> {
  const r = await db.delete(jejak_akun).where(lt(jejak_akun.waktu_ms, (kini_ms ?? Date.now()) - UMUR_JEJAK_MS));
  return r.rowsAffected;
}
