/**
 * Menyalin isi awal milik Modul Tanaman (jenis kerja, templat timeline dengan fase dan parameter, pustaka) saat kebun
 * dibuat (rancangan Tahap 5 D-26, `Modul.salinIsiAwal(kx, isi, peta)`). Dipanggil `buatUsaha` di transaksi yang sama,
 * sesudah isi awal inti, dengan konteks Pemodal kebun baru; galat membatalkan pembuatan kebun.
 *
 * Penyalinnya sama dengan perintah `pasangIsiAwalAgronomi` (`../catat/isi-awal.ts`), sehingga kebun baru dan kebun lama
 * mendapat isi yang sama. Bahan dicocokkan dengan bahan kebun yang baru disalin (dibaca di transaksi yang sama, jadi
 * isinya sama dengan `peta.bahan`). Pilihan isi awal tanpa isi modul (atau kebun kosong): tidak ada yang disalin.
 */
import type { Modul } from "../../../inti/kontrak/modul";
import { apakahIsiAwalTanaman, salinAgronomi } from "../catat/isi-awal";

export const salinIsiAwalTanaman: NonNullable<Modul["salinIsiAwal"]> = async (kx, isi) => {
  if (!apakahIsiAwalTanaman(isi)) return [];
  return (await salinAgronomi(kx, isi)).peringatan;
};
