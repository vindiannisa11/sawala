/**
 * Hitungan Modul Tanaman: kait HitungModul untuk inti (src/inti/kontrak/modul.ts).
 *
 * Urutan: pantau (PL-1..8), kelayakan per lahan (PL-20..27), kelayakan (KL), proyeksi (PR, memakai KL), jadwal (TL).
 * Semua berjalan sesudah mesin inti, sehingga KL-2 dan PL-26/27 bisa memakai PL-32 dari inti.
 */
import type { HitungModul } from "../../../inti/kontrak/modul";
import type { DataHitung, MasukanModul, KonteksHitung, HasilHitungInti, Id } from "../../../inti/hitung/jenis";
import type { DataTanaman, HasilTanaman } from "./jenis";
import { muatDataTanaman } from "./muat";
import { hitungPantau } from "./pantau";
import { hitungKelayakanUnit } from "./kelayakan-unit";
import { hitungKelayakan } from "./kelayakan";
import { hitungProyeksi } from "./proyeksi";
import { hitungJadwal } from "./jadwal";

/**
 * Masukan generik untuk inti dari baris tanam:
 * - keikutsertaan: setiap baris tanam (lahan ikut musim walau tanggal tanam kosong, KL-1);
 * - unit_belum_mulai (SR-7, ATURAN §16.2 "Ada lahan aktif tanpa tanggal tanam"): lahan aktif yang tidak punya baris
 *   tanam bertanggal pada musim berjalan, baik karena barisnya belum ada maupun tanggalnya kosong. Sama dengan PL-4
 *   "Belum ada tanggal tanam" untuk lahan itu.
 */
export function masukanIntiTanaman(d: DataTanaman, data: DataHitung): MasukanModul {
  const keikutsertaan = d.tanam.map((t) => ({ siklus_id: t.siklus_id, unit_id: t.unit_id }));
  const berjalan = data.pengaturan.siklus_berjalan_id;
  let unit_belum_mulai: Id[] | null = null;
  if (berjalan) {
    const aktif = data.unit.filter((u) => u.aktif);
    const bertanggal = new Set(d.tanam.filter((t) => t.siklus_id === berjalan && t.tanggal_tanam).map((t) => t.unit_id));
    unit_belum_mulai = aktif.filter((u) => !bertanggal.has(u.id)).map((u) => u.id);
  }
  return { keikutsertaan, unit_belum_mulai };
}

export function hitungTanaman(d: DataTanaman, k: KonteksHitung, inti: HasilHitungInti): HasilTanaman {
  const pantau = hitungPantau(k, d);
  const kelayakan_unit = hitungKelayakanUnit(k, d, inti);
  const kelayakan = hitungKelayakan(k, d, inti);
  const proyeksi = hitungProyeksi(k, d, { kelayakan }, inti);
  const jadwal = hitungJadwal(k, d, inti);
  return { pantau, kelayakan_unit, kelayakan, proyeksi, jadwal };
}

export const hitungModulTanaman: HitungModul<DataTanaman, HasilTanaman> = {
  muat: muatDataTanaman,
  masukanInti: masukanIntiTanaman,
  hitung: hitungTanaman,
};

export * from "./jenis";
export * from "./label";
export { bacaDaftarSensitivitas } from "./muat";
