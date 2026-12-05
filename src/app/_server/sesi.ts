/**
 * Sesi dan konteks untuk halaman dan Server Action. Semua pemeriksaan otorisasi dilakukan di sini
 * (di setiap halaman dan setiap aksi), bukan di proxy.
 *
 * Kuki (rancangan Tahap 6 D-20, H-9; catatan-aman W6; kritik aman AB-1):
 * - Nama `__Host-sawala_sesi` bila Secure aktif (produksi tanpa SAWALA_KUKI_TIDAK_AMAN), `sawala_sesi` selain itu. Nama
 *   dibaca per panggilan, bukan konstanta saat impor.
 * - Menghapus kuki = set kosong dengan `maxAge: 0` dan atribut yang SAMA (Secure, path=/). `cookies().delete()` menulis
 *   tanpa Secure, dan peramban menolak Set-Cookie `__Host-` tanpa Secure.
 * - Saat sesi baru dipasang (masuk, daftar, atur ulang, ganti sandi), baris sesi milik kuki lama di perangkat ini
 *   dihapus, termasuk kuki warisan `sawala_sesi` sesudah pindah ke `__Host-`.
 */
import "server-only";
import "@/modul";
export { jalurLokal } from "./jalur";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import {
  dbAplikasi,
  penggunaDariToken,
  konteksUsaha,
  keluar,
  AksesDitolak,
  UMUR_SESI_MS,
  type Konteks,
  type PenggunaMasuk,
} from "@/inti/akses";
import { alamatDari } from "./konfigurasi";

type Env = Record<string, string | undefined>;

/** Nama kuki lama (dan nama di mode tanpa Secure). */
export const NAMA_KUKI_WARISAN = "sawala_sesi";
export const NAMA_KUKI_AMAN = "__Host-sawala_sesi";

/** Murni: kuki ber-Secure di produksi kecuali mode LAN tanpa HTTPS. */
export function kukiAmanUntuk(env: Env): boolean {
  return env.NODE_ENV === "production" && env.SAWALA_KUKI_TIDAK_AMAN !== "1";
}

/** Murni: nama kuki sesi untuk env ini. */
export function namaKukiUntuk(env: Env): string {
  return kukiAmanUntuk(env) ? NAMA_KUKI_AMAN : NAMA_KUKI_WARISAN;
}

/** Murni: atribut kuki sesi; `maxAge: 0` untuk menghapus. */
export function opsiKukiUntuk(env: Env, maxAge: number) {
  return { httpOnly: true, secure: kukiAmanUntuk(env), sameSite: "lax" as const, path: "/", maxAge };
}

function namaKuki() {
  return namaKukiUntuk(process.env);
}

export async function db() {
  await connection();
  return dbAplikasi();
}

/** Pengguna yang sedang masuk, atau null. Dihitung sekali per permintaan. */
export const penggunaKini = cache(async (): Promise<PenggunaMasuk | null> => {
  const token = (await cookies()).get(namaKuki())?.value;
  if (!token) return null;
  return penggunaDariToken(await db(), token);
});

/** Wajib masuk; bila belum, diarahkan ke halaman Masuk. */
export async function wajibMasuk(lanjut?: string): Promise<PenggunaMasuk> {
  const p = await penggunaKini();
  if (!p) redirect(lanjut ? `/masuk?lanjut=${encodeURIComponent(lanjut)}` : "/masuk");
  return p;
}

/**
 * Konteks kebun untuk pengguna yang sedang masuk. Bukan anggota → 404 (tidak membedakan
 * "kebun tidak ada" dan "bukan anggota", agar keberadaan kebun lain tidak terbaca).
 */
export const konteksKini = cache(async (usahaId: string): Promise<Konteks> => {
  const p = await wajibMasuk(`/k/${usahaId}`);
  try {
    return await konteksUsaha(await db(), p, usahaId);
  } catch (e) {
    if (e instanceof AksesDitolak) notFound();
    throw e;
  }
});

/** Token di kuki perangkat ini (nama sekarang dan nama warisan), tanpa duplikat. */
async function tokenPerangkat(): Promise<string[]> {
  const c = await cookies();
  const hasil = new Set<string>();
  for (const nama of [namaKuki(), NAMA_KUKI_WARISAN]) {
    const v = c.get(nama)?.value;
    if (v) hasil.add(v);
  }
  return [...hasil];
}

/** Memasang sesi baru. Baris sesi kuki lama di perangkat ini dihapus lebih dulu (D-20, AB-1). */
export async function setelKukiSesi(sesi: { token: string; kedaluwarsa: string }) {
  const lama = (await tokenPerangkat()).filter((t) => t !== sesi.token);
  if (lama.length) {
    const d = await db();
    for (const t of lama) await keluar(d, t);
  }
  const c = await cookies();
  const nama = namaKuki();
  if (nama !== NAMA_KUKI_WARISAN && c.get(NAMA_KUKI_WARISAN)) c.set(NAMA_KUKI_WARISAN, "", opsiKukiUntuk({}, 0));
  c.set(nama, sesi.token, opsiKukiUntuk(process.env, Math.floor(UMUR_SESI_MS / 1000)));
}

/** Menghapus kuki sesi (nama sekarang dan warisan) dengan atribut yang sama seperti saat dipasang. */
export async function hapusKukiSesi() {
  const c = await cookies();
  const nama = namaKuki();
  c.set(nama, "", opsiKukiUntuk(process.env, 0));
  if (nama !== NAMA_KUKI_WARISAN && c.get(NAMA_KUKI_WARISAN)) c.set(NAMA_KUKI_WARISAN, "", opsiKukiUntuk({}, 0));
}

/** Token sesi kuki sekarang (nama sesuai mode). */
export async function tokenKini() {
  return (await cookies()).get(namaKuki())?.value ?? null;
}

/** Keluar di perangkat ini: baris sesi kuki sekarang dan kuki warisan dihapus, lalu kukinya. */
export async function keluarPerangkatIni() {
  const d = await db();
  for (const t of await tokenPerangkat()) await keluar(d, t);
  await hapusKukiSesi();
}

/**
 * Alamat asal untuk tautan undangan. SAWALA_URL menang. Di produksi tanpa SAWALA_URL: galat (header Host bisa
 * dipalsukan; W4). Fallback header hanya di dev.
 */
export async function alamatAsal(): Promise<string> {
  if (process.env.SAWALA_URL || process.env.NODE_ENV === "production") return alamatDari(process.env, null);
  const { headers } = await import("next/headers");
  return alamatDari(process.env, await headers());
}
