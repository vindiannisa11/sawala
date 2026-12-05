import { NAMA_PERAN } from "@/inti/tampil/teks-umum";

/**
 * Bentuk token tautan undangan dan atur ulang: 32 bita acak dalam base64url (43 karakter).
 * Diperiksa sebelum token dipakai, terutama sebelum disusun menjadi alamat pengalihan.
 */
const POLA_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function tokenSah(token: unknown): token is string {
  return typeof token === "string" && POLA_TOKEN.test(token);
}

/** Token dari FormData, atau null bila tidak sah. */
export function tokenDari(fd: FormData): string | null {
  const v = fd.get("token");
  return tokenSah(v) ? v : null;
}

export function labelPeran(peran: string | null): string {
  return NAMA_PERAN[peran === "pemodal" ? "pemodal" : "pengelola"];
}
