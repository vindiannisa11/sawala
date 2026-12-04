/**
 * Kait layar Modul Tanaman: tanggal tanam per lahan untuk musim berjalan (PL-2), dipakai formulir catat kegiatan
 * untuk menghitung HST langsung saat tanggal diganti. Fungsi murni atas hasil hitung modul.
 */
import type { Tanggal } from "../../../inti/hitung/jenis";
import type { HasilTanaman } from "../hitung/jenis";

/** unit_id → tanggal tanam; lahan tanpa tanggal tanam tidak dimuat. `hariIni` tidak dipakai (hasil sudah per hari ini). */
export function tanggalTanamPerUnit(hasil: HasilTanaman | null, hariIni: Tanggal): Record<string, Tanggal> {
  void hariIni;
  const peta: Record<string, Tanggal> = {};
  for (const u of hasil?.pantau.unit ?? []) if (u.tanggal_tanam) peta[u.unit_id] = u.tanggal_tanam;
  return peta;
}
