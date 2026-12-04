/**
 * Jenis bersama aksi dan lembar Hari ini. Hanya jenis: aman diimpor komponen klien.
 */
import type { HasilCatat } from "@/inti/catat/bersama/hasil";

/** Hasil lembar sederhana; `lanjut` = data tambahan kecil untuk layar (misalnya tawaran upah). */
export type HasilLembar<L = undefined> = { ok: true; hasil: HasilCatat; lanjut?: L } | { ok: false; galat: string };

/** Lembar sederhana yang sudah diikat ke kebun. */
export type AksiLembar<L = undefined> = (fd: FormData) => Promise<HasilLembar<L>>;

/** Tawaran "Catat upahnya" sesudah Tandai selesai; `teks` null bila rinciannya tidak bisa disusun. */
export type TawaranUpahHariIni = { kegiatan_id: string; href: string; teks: string | null };
