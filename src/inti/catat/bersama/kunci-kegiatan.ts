/**
 * Kunci kegiatan per lahan (rancangan Tahap 6 D-28). Satu aturan murni dipakai kunci musim (`kunci-musim.ts`) dan
 * penilai kunci tutup buku (`catat/tutup/periksa.ts` `kunciLain`), agar keduanya tidak bisa berbeda.
 *
 * Kegiatan terkunci bila tanggalnya di [buka, tutup] sebuah jendela musim produksi yang ditutup DAN:
 * - himpunan lahan jendela itu null (tutup buku lama tanpa `unit_dicakup`, atau belum dimuat), ATAU
 * - `unit_id` kegiatan null (kegiatan tanpa lahan tetap terkunci menurut tanggal; keputusan pemilik), ATAU
 * - `unit_id` kegiatan ada di himpunan lahan jendela itu.
 *
 * Himpunan berasal dari `tutup_buku.unit_dicakup` (ditulis `tutupBukuMusim` dari `unitDicakupTutup`, dibaca
 * `muatKonteksKunci` dan `kunciLain`); musim yang sedang ditutup memakai `unitDicakupTutup` langsung (I-2, S-5).
 */
import type { Id, Tanggal } from "@/inti/hitung/jenis";

export type JendelaKegiatan = { buka: Tanggal; tutup: Tanggal; unit: ReadonlySet<Id> | null };

export type KegiatanKunci = { tanggal: Tanggal | null | undefined; unit_id?: Id | null };

/** Bagian lahan aturan di atas (tanpa tanggal): himpunan null, kegiatan tanpa lahan, atau lahannya di himpunan. */
export function lahanDalamCakupan(unit_id: Id | null | undefined, unit: ReadonlySet<Id> | null): boolean {
  return unit == null || unit_id == null || unit.has(unit_id);
}

export function kegiatanDalamJendela(g: KegiatanKunci, jendela: readonly JendelaKegiatan[]): boolean {
  const t = g.tanggal;
  if (!t) return false;
  return jendela.some((j) => t >= j.buka && t <= j.tutup && lahanDalamCakupan(g.unit_id, j.unit));
}
