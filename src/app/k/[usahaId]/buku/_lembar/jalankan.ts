/**
 * Pembungkus Server Action lembar sederhana Buku (Kirim dana, Batalkan kiriman, Tambah/Ubah hutang, Buat hutang sisa,
 * Bayar, Hapus): rancangan Tahap 2 §3.5 dan Kritik 2. Setiap lembar membawa `kunci_kirim` yang dibuat saat lembar
 * dibuka, sehingga ketukan ganda atau ulang-otomatis useOffline tidak menulis dua kali (buku kiriman_klien).
 *
 * Sengaja `server-only`, BUKAN "use server" (berkas "use server" menjadikan setiap ekspor titik akhir publik).
 */
import "server-only";
import { revalidatePath } from "next/cache";
import { konteksKini } from "@/app/_server/sesi";
import { jalankanAksi, type HasilAksi } from "@/app/_server/aksi";
import { tanggalWib } from "@/inti/waktu";
import type * as A from "@/inti/akses";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import { uraiFormData } from "@/inti/catat/bersama/form";
import type { Peringatan } from "@/inti/catat/bersama/hasil";

export type OpsiLembar = { hariIni: string; kunci: string };
export type HasilKerjaLembar = { pesan: string; peringatan?: Peringatan[] };

/**
 * konteksKini → periksaKiriman (kunci, akun, kebun) → kerja → revalidatePath, di dalam `jalankanAksi` (galat dikenal
 * menjadi pesan). Peringatan (§8.2, tidak menghalangi) digabung ke pesan "Periksa lagi: …".
 */
export async function jalankanLembar(
  usahaId: string,
  fd: FormData,
  kerja: (kx: A.Konteks, isian: Record<string, unknown>, opsi: OpsiLembar) => Promise<HasilKerjaLembar>,
): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const k = periksaKiriman(kx, String(usahaId), fd);
    const isian = uraiFormData(fd);
    const r = await kerja(kx, isian, { hariIni: tanggalWib(), kunci: k.kunci });
    revalidatePath(`/k/${kx.usaha_id}`, "layout");
    const periksa = (r.peringatan ?? []).map((p) => p.pesan);
    return { ok: true, pesan: periksa.length ? `${r.pesan} Periksa lagi: ${periksa.join(" ")}` : r.pesan };
  });
}

/** Teks isian, atau "" bila tidak ada / bukan teks. */
export function teksIsian(isian: Record<string, unknown>, kunci: string): string {
  const v = isian[kunci];
  return typeof v === "string" ? v.trim() : "";
}
