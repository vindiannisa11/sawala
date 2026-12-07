/**
 * Bentuk hasil Server Action dan penerjemah galat menjadi pesan untuk pengguna.
 */
import "server-only";
import { unstable_rethrow } from "next/navigation";
import { AksesDitolak, GalatData, TidakDitemukan } from "@/inti/akses";

/** `isian`: nama isian yang menjadi pokok `galat` (§5.5); formulir menampilkannya di bawah isian itu. */
export type HasilAksi = { ok?: boolean; galat?: string; isian?: string; pesan?: string; nilai?: Record<string, string> } | null;

/**
 * Galat pertama hasil `safeParse` zod sebagai galat isian (§5.5): `isian` diambil dari jalur galat (nama isian di
 * formulir), `cadangan` bila zod tidak memberi pesan.
 */
export function galatSkema(error: { issues: { message: string; path: PropertyKey[] }[] }, cadangan = "Isian tidak sah."): { galat: string; isian?: string } {
  const isu = error.issues[0];
  const jalur = isu?.path.map(String).join(".");
  return jalur ? { galat: isu?.message ?? cadangan, isian: jalur } : { galat: isu?.message ?? cadangan };
}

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
