/**
 * Modul Tanaman: istilah, tabel tambahan, isi awal, peta tindakan per tabel, dan kait layar.
 */
import { getTableColumns } from "drizzle-orm";
import type { Modul, HitungModul, LayarModul } from "../../inti/kontrak/modul";
import type { AturanTindakanTabel, TabelUsaha } from "../../inti/akses/tabel";
import * as skema from "./skema";
import { isiAwalJagungManis } from "./templat/jagung-manis";
import { hitungModulTanaman, type HasilTanaman } from "./hitung";
import type { DataTanaman } from "./hitung/jenis";
import { tanggalTanamPerUnit } from "./layar/tanam";
import { panelHariIni } from "./layar/hari-ini";
import { salinIsiAwalTanaman } from "./layar/isi-awal";
import { lengkapiTanaman } from "./layar/lengkapi";
import { ringkasLaporanTanaman } from "./layar/laporan";
import { langkahPersiapanTanaman } from "./layar/persiapan";
import { rujukanKegiatanTanaman } from "./layar/rujukan";

/** Kait layar (Tahap 2, K-15; Tahap 5 §5.4): atribut cuaca pada kegiatan, HST, panel Hari ini, Lengkapi, Laporan. */
const layarTanaman: LayarModul<HasilTanaman | null, DataTanaman | null> = {
  atributKegiatan: [{ kunci: "cuaca", daftar: "cuaca", label: "Cuaca" }],
  istilahUmur: { singkat: "HST", panjang: "hari setelah tanam", belumDiketahui: "HST belum diketahui" },
  daftarBentukHasil: "bentuk_hasil",
  tanggalTanamPerUnit,
  panelHariIni,
  lengkapi: lengkapiTanaman,
  ringkasLaporan: ringkasLaporanTanaman,
  rujukanKegiatan: rujukanKegiatanTanaman,
};

/** Kolom sistem yang tidak pernah diisi lewat `A.ubah` (dibuang lapisan akses). */
const KOLOM_SISTEM = new Set(["id", "usaha_id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "dihapus_pada"]);

/** Kolom isian sebuah tabel tanpa kolom sistem dan tanpa kolom yang dikecualikan. */
function kolomKecuali(tabel: Parameters<typeof getTableColumns>[0], ...kecuali: string[]): string[] {
  return Object.keys(getTableColumns(tabel)).filter((k) => !KOLOM_SISTEM.has(k) && !kecuali.includes(k));
}

const HANYA_ATUR_USAHA: AturanTindakanTabel = { buat: ["atur_usaha"], ubah: ["atur_usaha"], hapus: ["atur_usaha"] };

/**
 * Peta tindakan per tabel (rancangan Tahap 5 D-6; kritik bocor W-1). Ditegakkan `A.buat/ubah/hapus`, sehingga sakelar
 * Pengelola tidak bisa dipakai untuk menulis di luar perintahnya:
 * - tanam: buat/hapus hanya Kelola musim (ikut sertakan lahan) atau Pemodal; Catat tanam hanya mengubah tanggal tanam,
 *   tanggal keluar rambut, varietas, dan catatan (tidak bisa memindah lahan atau musim).
 * - timeline: Ubah timeline boleh semua kolom kecuali musim (`siklus_id`), sehingga baris tidak bisa dipindah ke musim
 *   lain (termasuk musim yang ditutup).
 * - tabel agronomi lain (parameter, fase, jenis kerja, templat, pustaka): hanya Pemodal.
 */
const tindakanTanaman: Readonly<Record<string, AturanTindakanTabel>> = {
  tanam: {
    buat: ["kelola_musim", "atur_usaha"],
    ubah: {
      catat_tanam: ["tanggal_tanam", "tanggal_keluar_rambut", "varietas", "catatan"],
      kelola_musim: "semua",
      atur_usaha: "semua",
    },
    hapus: ["kelola_musim", "atur_usaha"],
  },
  timeline: {
    buat: ["ubah_timeline", "atur_usaha"],
    ubah: { ubah_timeline: kolomKecuali(skema.timeline, "siklus_id"), atur_usaha: "semua" },
    hapus: ["ubah_timeline", "atur_usaha"],
  },
  parameter_tanam: HANYA_ATUR_USAHA,
  fase_tanam: HANYA_ATUR_USAHA,
  jenis_kerja: HANYA_ATUR_USAHA,
  templat_timeline: HANYA_ATUR_USAHA,
  templat_fase: HANYA_ATUR_USAHA,
  templat_timeline_baris: HANYA_ATUR_USAHA,
  pustaka: HANYA_ATUR_USAHA,
  // "Tidak dikerjakan" (rancangan Tahap 6 D-27): buat/hapus (Batalkan) oleh Catat kegiatan atau Pemodal. Tidak ada kolom
  // yang boleh diubah (peta kosong untuk atur_usaha): isian kosong tetap lolos peta sehingga baris kebun lain tetap
  // "tidak ditemukan", bukan "akses ditolak".
  jadwal_abaikan: { buat: ["catat_kegiatan", "atur_usaha"], ubah: { atur_usaha: [] }, hapus: ["catat_kegiatan", "atur_usaha"] },
};

export const modulTanaman: Modul = {
  kode: "tanaman",
  nama: "Tanaman",
  istilah: {
    usaha: "Kebun",
    usaha_jamak: "Kebun",
    unit: "Lahan",
    unit_jamak: "Lahan",
    siklus: "Musim",
    siklus_jamak: "Musim",
    ukuran: "Luas",
    satuan_ukuran: "m²",
    hasil: "Hasil panen",
  },
  tabel: [
    skema.tanam,
    skema.parameter_tanam,
    skema.fase_tanam,
    skema.jenis_kerja,
    skema.timeline,
    skema.templat_timeline,
    skema.templat_fase,
    skema.templat_timeline_baris,
    skema.pustaka,
    skema.jadwal_abaikan,
  ] as unknown as TabelUsaha[],
  isiAwal: [isiAwalJagungManis],
  daftarPilihan: [
    { kode: "cuaca", nama: "Cuaca" },
    { kode: "bentuk_hasil", nama: "Bentuk hasil" },
  ],
  hitung: hitungModulTanaman as HitungModul,
  layar: layarTanaman as LayarModul,
  tindakanTabel: tindakanTanaman,
  salinIsiAwal: salinIsiAwalTanaman,
  langkahPersiapan: langkahPersiapanTanaman,
};
