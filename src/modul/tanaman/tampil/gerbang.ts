/**
 * Gerbang visibilitas layar Modul Tanaman (rancangan Tahap 5 §5.3, D-19; keputusan kritik bocor W-2, W-3).
 *
 * - `GERBANG_TANAMAN` hanya memuat elemen LIHAT dengan `Syarat` inti (selalu, pemodal, T/L/N); penonton = `Penonton`
 *   (peran + tiga sakelar lihat). Elemen yang tidak lolos bernilai null di DTO, beserta status, banyak, dan href-nya.
 * - Kontrol tulis tidak dinyatakan di sini (bocor W-3): `AKSI_TANAMAN` memetakan tiap kontrol ke tindakan
 *   (`BolehTanaman`, dibuat dari `A.bolehKx`) dan menandai kontrol yang ikut terkunci bila musimnya ditutup (D-7).
 *
 * Murni dan aman untuk klien (fungsi gerbang inti tidak membawa data).
 */
import { bolehSyarat, type Syarat } from "../../../inti/tampil/dashboard/gerbang";
import type { Penonton } from "../../../inti/tampil/dashboard/jenis";
import type { BolehTanaman } from "./jenis";

/** Elemen lihat layar Tanaman. */
export type ElemenTanaman =
  | "halaman.lahan"
  | "halaman.kartu_lahan"
  | "halaman.timeline"
  | "halaman.jadwal"
  | "halaman.pustaka"
  | "lahan.pantau"
  | "lahan.tanam"
  | "lahan.pemakaian_bahan"
  | "lini_masa"
  /** C, D */
  | "lahan.biaya"
  /** KD-3 dan kontrol BU di tabel C/D (bocor W-2). */
  | "lahan.biaya.kontrol"
  /** E */
  | "lahan.rencana"
  /** PL-33 */
  | "lahan.musim"
  /** G */
  | "lahan.kartu"
  /** PL-31 */
  | "lahan.kartu.kontrol"
  /** Setiap tautan ke Buku › Transaksi dari Lahan/Kartu lahan. */
  | "lahan.kartu.href_buku"
  /** PL-32 */
  | "lahan.perkiraan"
  /** F */
  | "lahan.kelayakan"
  | "lahan.meter"
  | "lahan.impas"
  /** Umur panen, hari rambut ke panen, potensi hasil. */
  | "parameter.agronomi"
  /** Produktivitas acuan, harga acuan/proyeksi, daftar sensitivitas. */
  | "parameter.proyeksi"
  /** KL-1 sampai KL-5 */
  | "kelayakan"
  /** PR-1 sampai PR-8 */
  | "proyeksi"
  /** PR-11 */
  | "sensitivitas"
  /** KL-6 */
  | "kelayakan.rc_realisasi"
  /** PR-9 */
  | "proyeksi.bagian"
  /** PR-10 */
  | "proyeksi.balik_modal"
  | "proyeksi.saldo_rugi_ditutup"
  | "dashboard.proyeksi"
  /** Baris timeline, TL-1..5, fase, jenis kerja. */
  | "timeline"
  /** TL-9 */
  | "kebutuhan_musim"
  | "jadwal"
  /** TL-7/8 */
  | "belanja_bahan"
  /** Perkiraan rupiah belanja kurang dari harga pos anggaran (rancangan Tahap 6 D-31; BB-3 *(pemilik)*). */
  | "belanja_bahan.rupiah"
  /** Tautan "atur harga di Anggaran" di bawah total perkiraan belanja. */
  | "belanja_bahan.href_anggaran"
  | "belanja.href_belanja"
  | "templat"
  | "pustaka"
  | "pustaka.href_ubah"
  /** Pratinjau Susun pos anggaran dari timeline. */
  | "anggaran_timeline";

const N: Syarat = { semua: ["N"] };
const N_L: Syarat = { semua: ["N", "L"] };
const T_N: Syarat = { semua: ["T", "N"] };

/** Matriks §5.3 (Pemodal melihat semuanya). */
export const GERBANG_TANAMAN: Readonly<Record<ElemenTanaman, Syarat>> = {
  "halaman.lahan": "selalu",
  "halaman.kartu_lahan": "selalu",
  "halaman.timeline": "selalu",
  "halaman.jadwal": "selalu",
  "halaman.pustaka": "selalu",
  "lahan.pantau": "selalu",
  "lahan.tanam": "selalu",
  "lahan.pemakaian_bahan": "selalu",
  lini_masa: "selalu",
  "lahan.biaya": N,
  "lahan.biaya.kontrol": "pemodal",
  "lahan.rencana": N,
  "lahan.musim": N,
  "lahan.kartu": N,
  "lahan.kartu.kontrol": "pemodal",
  "lahan.kartu.href_buku": T_N,
  "lahan.perkiraan": N,
  "lahan.kelayakan": N,
  "lahan.meter": N,
  "lahan.impas": N,
  "parameter.agronomi": "selalu",
  "parameter.proyeksi": N,
  kelayakan: N,
  proyeksi: N,
  sensitivitas: N,
  "kelayakan.rc_realisasi": N_L,
  "proyeksi.bagian": N_L,
  "proyeksi.balik_modal": N_L,
  "proyeksi.saldo_rugi_ditutup": N_L,
  "dashboard.proyeksi": "pemodal",
  timeline: "selalu",
  kebutuhan_musim: "selalu",
  jadwal: "selalu",
  belanja_bahan: "selalu",
  "belanja_bahan.rupiah": N,
  "belanja_bahan.href_anggaran": "pemodal",
  "belanja.href_belanja": "pemodal",
  templat: "selalu",
  pustaka: "selalu",
  "pustaka.href_ubah": "pemodal",
  anggaran_timeline: "pemodal",
};

/** Apakah elemen lihat ini (beserta status dan href-nya) boleh sampai ke DTO penonton ini. */
export function bolehTanaman(p: Pick<Penonton, "peran" | "sakelar">, kode: ElemenTanaman): boolean {
  return bolehSyarat(p, GERBANG_TANAMAN[kode]);
}

/** Kontrol tulis di layar Tanaman. */
export type AksiTanaman =
  | "lahan.ikutkan"
  | "lahan.isi_tanam"
  | "lahan.tombol_rambut"
  | "lahan.tanam_form"
  | "timeline.ubah"
  | "timeline.opsi"
  | "timeline.templat_simpan"
  | "timeline.fase"
  | "timeline.susun"
  | "timeline.href_atur"
  | "jadwal.href_catat"
  /**
   * Kontrol yang menaut ke baris jadwal (Tahap 6 D-27): Catat pada Terlewat dan Hari ini, "Tidak dikerjakan", Batalkan.
   * Ikut terkunci karena pemeriksa rujukan dan `jadwal_abaikan` (bermusim) menolak musim yang ditutup.
   */
  | "jadwal.tautan";

/**
 * Tindakan tiap kontrol dan apakah kontrol itu mati bila musimnya terkunci (D-7). "Simpan sebagai templat" boleh dari
 * musim yang ditutup; Susun pos menolak musim terkunci (kunci anggaran_pos).
 */
export const AKSI_TANAMAN: Readonly<Record<AksiTanaman, { tindakan: keyof BolehTanaman; kunci: boolean }>> = {
  "lahan.ikutkan": { tindakan: "kelola_musim", kunci: true },
  "lahan.isi_tanam": { tindakan: "catat_tanam", kunci: true },
  "lahan.tombol_rambut": { tindakan: "catat_tanam", kunci: true },
  "lahan.tanam_form": { tindakan: "catat_tanam", kunci: true },
  "timeline.ubah": { tindakan: "ubah_timeline", kunci: true },
  "timeline.opsi": { tindakan: "ubah_timeline", kunci: false },
  "timeline.templat_simpan": { tindakan: "atur_usaha", kunci: false },
  "timeline.fase": { tindakan: "atur_usaha", kunci: true },
  "timeline.susun": { tindakan: "atur_usaha", kunci: true },
  "timeline.href_atur": { tindakan: "atur_usaha", kunci: false },
  "jadwal.href_catat": { tindakan: "catat_kegiatan", kunci: false },
  "jadwal.tautan": { tindakan: "catat_kegiatan", kunci: true },
};

/** Apakah kontrol tulis ini tampil: tindakannya boleh, dan (bila kontrol ikut terkunci) musimnya tidak terkunci. */
export function bolehAksi(b: BolehTanaman, aksi: AksiTanaman, terkunci = false): boolean {
  const a = AKSI_TANAMAN[aksi];
  return b[a.tindakan] === true && !(a.kunci && terkunci);
}
