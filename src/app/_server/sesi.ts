/**
 * Sesi dan konteks untuk halaman dan Server Action. Semua pemeriksaan otorisasi dilakukan di sini
 * (di setiap halaman dan setiap aksi), bukan di proxy.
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
  AksesDitolak,
  UMUR_SESI_MS,
  type Konteks,
  type PenggunaMasuk,
} from "@/inti/akses";

export const NAMA_KUKI = "sawala_sesi";

export async function db() {
  await connection();
  return dbAplikasi();
}

/** Pengguna yang sedang masuk, atau null. Dihitung sekali per permintaan. */
export const penggunaKini = cache(async (): Promise<PenggunaMasuk | null> => {
  const token = (await cookies()).get(NAMA_KUKI)?.value;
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

export async function setelKukiSesi(sesi: { token: string; kedaluwarsa: string }) {
  (await cookies()).set(NAMA_KUKI, sesi.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.SAWALA_KUKI_TIDAK_AMAN !== "1",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(UMUR_SESI_MS / 1000),
  });
}

export async function hapusKukiSesi() {
  (await cookies()).delete(NAMA_KUKI);
}

export async function tokenKini() {
  return (await cookies()).get(NAMA_KUKI)?.value ?? null;
}

/** Alamat asal untuk tautan undangan. SAWALA_URL menang bila diisi. */
export async function alamatAsal(): Promise<string> {
  const tetap = process.env.SAWALA_URL;
  if (tetap) return tetap.replace(/\/+$/, "");
  const { headers } = await import("next/headers");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || /^\d+\.\d+\.\d+\.\d+/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
