/**
 * Pemeriksaan kiriman formulir di Server Action (rancangan Tahap 2 §3.5 langkah 2; Kritik 2 dan 6), sebelum perintah
 * dijalankan:
 * - `kunci_kirim` wajib dan berbentuk 32 heks (dibuat saat formulir atau lembar dibuka);
 * - `pengguna_draf` sama dengan pengguna yang masuk (draf akun lain di HP yang sama tidak dikirim atas nama kita);
 * - `usaha_draf` sama dengan kebun aksi ini (draf kebun A tidak pernah tertulis ke kebun B lewat aksi B);
 * - `kunci_asal` (opsional) juga 32 heks.
 */
import { z } from "zod";
import * as A from "@/inti/akses";
import { pesanGalatZod } from "./form";

export const POLA_KUNCI = /^[0-9a-f]{32}$/;

const PESAN_KUNCI = "Kunci kiriman tidak sah. Muat ulang formulir lalu coba lagi.";

export const SkemaKirim = z.object({
  kunci_kirim: z.string(PESAN_KUNCI).regex(POLA_KUNCI, PESAN_KUNCI),
  pengguna_draf: z.string("Draf ini tidak punya pemilik. Muat ulang formulir.").min(1, "Draf ini tidak punya pemilik. Muat ulang formulir."),
  usaha_draf: z.string("Draf ini tidak punya kebun. Muat ulang formulir.").min(1, "Draf ini tidak punya kebun. Muat ulang formulir."),
  kunci_asal: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().regex(POLA_KUNCI, "Kunci nota asal tidak sah.").optional()),
});

export type Kiriman = { kunci: string; kunci_asal?: string };

/**
 * Memeriksa isian kiriman (objek dari uraiFormData atau FormData). Fungsi murni; melempar GalatData atau AksesDitolak.
 * `usahaId` = kebun yang terikat pada Server Action.
 */
export function periksaKiriman(kx: A.Konteks, usahaId: string, isian: Record<string, unknown> | FormData): Kiriman {
  const ambil = (k: string) => (isian instanceof FormData ? (isian.get(k) ?? undefined) : isian[k]);
  const cek = SkemaKirim.safeParse({
    kunci_kirim: ambil("kunci_kirim"),
    pengguna_draf: ambil("pengguna_draf"),
    usaha_draf: ambil("usaha_draf"),
    kunci_asal: ambil("kunci_asal"),
  });
  if (!cek.success) throw new A.GalatData(pesanGalatZod(cek.error));
  const d = cek.data;
  if (usahaId !== kx.usaha_id || d.usaha_draf !== kx.usaha_id) {
    throw new A.AksesDitolak("Draf ini milik kebun lain. Buka kebunnya lalu kirim dari sana.");
  }
  if (d.pengguna_draf !== kx.pengguna.id) {
    throw new A.AksesDitolak("Draf ini milik akun lain. Masuk dengan akun itu untuk mengirimnya.");
  }
  return d.kunci_asal ? { kunci: d.kunci_kirim, kunci_asal: d.kunci_asal } : { kunci: d.kunci_kirim };
}
