/**
 * Kalimat ringkas laporan milik Modul Tanaman untuk indeks Laporan (rancangan Tahap 5 D-25, §5.4,
 * `LayarModul.ringkasLaporan(m, p, hariIni)`), menurut penonton.
 *
 * - Inti memanggil kait ini hanya bila halaman Kelayakan terbuka bagi penonton (N). Kalimatnya dari proyektor
 *   `ringkasKelayakan` (bergerbang sendiri), jadi baris indeks tidak membuka apa pun yang halamannya tutup.
 * - Tanpa musim berjalan proyektor memberi null: kait tidak mengisi `kelayakan`, inti memakai kalimat netralnya.
 * - Murni; tidak mengimpor pemuat server (`tampil/muat.ts`), `MasukanTanaman` disusun di sini.
 */
import type { LayarModul } from "../../../inti/kontrak/modul";
import type { DataTanaman, HasilTanaman } from "../hitung/jenis";
import { potongKelayakan, ringkasKelayakan } from "../tampil/kelayakan";
import type { MasukanTanaman } from "../tampil/jenis";

/** Lahan ikut ada tetapi luasnya kosong (KL-1 = 0): PR-4 akan sama dengan −PR-3, jadi tidak ditulis sebagai laba. */
export const TEKS_RINGKAS_TANPA_LUAS = "Luas lahan yang ikut musim belum diisi";

export const ringkasLaporanTanaman: NonNullable<LayarModul<HasilTanaman | null, DataTanaman | null>["ringkasLaporan"]> = (m, p, hariIni) => {
  const masukan: MasukanTanaman = { data: m.data, inti: m.inti, modul: m.hasil ?? null, data_modul: m.data_modul ?? null, setia: false };
  if (potongKelayakan(masukan, p, hariIni)?.kelayakan?.luas_ha === 0) return { kelayakan: TEKS_RINGKAS_TANPA_LUAS };
  const kalimat = ringkasKelayakan(masukan, p, hariIni);
  return kalimat == null ? {} : { kelayakan: kalimat };
};
