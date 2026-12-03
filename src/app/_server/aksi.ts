/**
 * Bentuk hasil Server Action dan penerjemah galat menjadi pesan untuk pengguna.
 */
import "server-only";
import { unstable_rethrow } from "next/navigation";
import { AksesDitolak, GalatData, TidakDitemukan } from "@/inti/akses";

export type HasilAksi = { ok?: boolean; galat?: string; pesan?: string; nilai?: Record<string, string> } | null;

/** Menjalankan isi aksi; galat yang dikenal menjadi pesan, galat lain dicatat dan disamarkan. */
export async function jalankanAksi(fn: () => Promise<HasilAksi | void>): Promise<HasilAksi> {
  try {
    return (await fn()) ?? { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof GalatData || e instanceof AksesDitolak || e instanceof TidakDitemukan) return { galat: e.message };
    console.error(e);
    return { galat: "Terjadi kesalahan. Coba lagi." };
  }
}

/** Nilai teks dari FormData; kosong menjadi string kosong. */
export function teks(fd: FormData, kunci: string): string {
  const v = fd.get(kunci);
  return typeof v === "string" ? v : "";
}
