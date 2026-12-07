/**
 * Batas parameter hitung di `pengaturan_usaha` (RANCANGAN §5.2), satu sumber untuk dua lapisan:
 * - aksi halaman Pengaturan › Parameter (`src/app/k/[usahaId]/pengaturan/parameter/aksi.ts`) mengurai teks isian lalu
 *   memeriksa angkanya dengan skema di sini;
 * - lapisan akses (`ubahPengaturanUsaha`, `src/inti/akses/usaha.ts`) memeriksa ulang setiap kunci yang dikirim, sehingga
 *   pemanggil lain (skrip, uji, jalur buka musim dan tutup buku) tidak bisa menyimpan nilai di luar batas. Contohnya
 *   `porsi_pengelola: 50` (persen, bukan pecahan) yang membuat bagi hasil menjadi 5.000 : -4.900.
 *
 * Skema angka `z.number()` (zod 4) menolak NaN dan Infinity.
 */
import { z } from "zod";
import { PERLAKUAN_RUGI } from "./skema/induk";

/** Batas atas rupiah (upah per HOK, jatah pribadi per minggu). */
export const RUPIAH_MAKS = 1_000_000_000_000;

export const BATAS_PARAMETER = {
  /** Porsi bagi hasil Pengelola sebagai pecahan 0..1 (halaman Parameter menampilkannya sebagai 0 sampai 100 persen). */
  porsi_pengelola: { min: 0, maks: 1 },
  upah_per_hok: { min: 0, maks: RUPIAH_MAKS },
  jatah_pribadi_per_minggu: { min: 0, maks: RUPIAH_MAKS },
  siklus_per_tahun: { min: 1, maks: 12 },
  masa_manfaat_persiapan_milik_tahun: { min: 1, maks: 50 },
} as const;

export const LABEL_PARAMETER = {
  porsi_pengelola: "Porsi Pengelola",
  upah_per_hok: "Upah per HOK",
  jatah_pribadi_per_minggu: "Jatah pribadi per minggu",
  siklus_per_tahun: "Musim per tahun",
  masa_manfaat_persiapan_milik_tahun: "Masa manfaat persiapan lahan milik",
  perlakuan_rugi: "Perlakuan rugi",
} as const;

/** Rupiah bulat dari 0 sampai `RUPIAH_MAKS`. */
export function skemaRupiah(label: string) {
  const pesan = `${label} harus angka rupiah bulat, tanpa koma.`;
  return z
    .number(pesan)
    .int(pesan)
    .min(0, `${label} tidak boleh negatif.`)
    .max(RUPIAH_MAKS, `${label} terlalu besar.`);
}

/** Bilangan bulat dari `min` sampai `maks`. */
export function skemaBulat(label: string, min: number, maks: number) {
  const pesan = `${label} harus ${min} sampai ${maks}.`;
  return z.number(`${label} harus angka bulat.`).int(`${label} harus angka bulat.`).min(min, pesan).max(maks, pesan);
}

/** Porsi Pengelola sebagai pecahan 0..1. */
export const SkemaPorsiPengelola = z
  .number(`${LABEL_PARAMETER.porsi_pengelola} harus angka pecahan 0 sampai 1.`)
  .min(BATAS_PARAMETER.porsi_pengelola.min, `${LABEL_PARAMETER.porsi_pengelola} harus 0 sampai 1 (0 sampai 100 persen).`)
  .max(BATAS_PARAMETER.porsi_pengelola.maks, `${LABEL_PARAMETER.porsi_pengelola} harus 0 sampai 1 (0 sampai 100 persen).`);

export const SkemaPerlakuanRugi = z.enum(PERLAKUAN_RUGI, "Pilih perlakuan rugi.");

/** Skema angka per kolom parameter, sesudah teks isian diurai. Dipakai aksi dan lapisan akses. */
export const SKEMA_PARAMETER_TULIS = {
  porsi_pengelola: SkemaPorsiPengelola,
  upah_per_hok: skemaRupiah(LABEL_PARAMETER.upah_per_hok),
  // null berarti jatah belum diisi (DO-10).
  jatah_pribadi_per_minggu: skemaRupiah(LABEL_PARAMETER.jatah_pribadi_per_minggu).nullable(),
  siklus_per_tahun: skemaBulat(
    LABEL_PARAMETER.siklus_per_tahun,
    BATAS_PARAMETER.siklus_per_tahun.min,
    BATAS_PARAMETER.siklus_per_tahun.maks,
  ),
  masa_manfaat_persiapan_milik_tahun: skemaBulat(
    LABEL_PARAMETER.masa_manfaat_persiapan_milik_tahun,
    BATAS_PARAMETER.masa_manfaat_persiapan_milik_tahun.min,
    BATAS_PARAMETER.masa_manfaat_persiapan_milik_tahun.maks,
  ),
  perlakuan_rugi: SkemaPerlakuanRugi,
} as const;

function skemaSakelar(label: string) {
  return z.boolean(`${label} harus ya atau tidak.`);
}

/**
 * Jenis kolom `pengaturan_usaha` lain yang bukan parameter hitung, hanya untuk lapisan akses: pemanggil yang memakai
 * `as any` tidak bisa menyimpan id musim berupa angka (lolos dari pemeriksaan "Musim tidak ditemukan") atau sakelar
 * berupa teks yang dipaksa menjadi 1. `ambang_sorotan` diperiksa terpisah oleh `ambangUntukDitulis`.
 */
export const SKEMA_PENGATURAN_LAIN_TULIS = {
  siklus_berjalan_id: z.string("Musim berjalan tidak sah.").min(1, "Musim berjalan tidak sah.").max(64, "Musim berjalan tidak sah.").nullable(),
  potong_biaya_umum: skemaSakelar("Potong biaya umum"),
  potong_penyusutan: skemaSakelar("Potong penyusutan"),
  izin_catat_kas_pemodal: skemaSakelar("Izin catat kas Pemodal"),
  izin_catat_penjualan: skemaSakelar("Izin catat penjualan"),
  izin_ubah_timeline: skemaSakelar("Izin ubah timeline"),
  lihat_semua_transaksi: skemaSakelar("Lihat semua transaksi"),
  lihat_laba_bagi_hasil: skemaSakelar("Lihat laba dan bagi hasil"),
  lihat_neraca_anggaran: skemaSakelar("Lihat neraca dan anggaran"),
} as const;

/**
 * Memeriksa kunci parameter (`SKEMA_PARAMETER_TULIS`) dan kunci lain (`SKEMA_PENGATURAN_LAIN_TULIS`) yang HADIR di
 * `isi` (pembaruan parsial: kunci yang tidak ada atau bernilai undefined dilewati). Mengembalikan pesan galat pertama
 * dalam Bahasa Indonesia, atau null bila semua sah.
 */
export function periksaParameterTulis(isi: Record<string, unknown>): string | null {
  for (const [kunci, skema] of [...Object.entries(SKEMA_PARAMETER_TULIS), ...Object.entries(SKEMA_PENGATURAN_LAIN_TULIS)]) {
    if (!(kunci in isi) || isi[kunci] === undefined) continue;
    const cek = (skema as z.ZodType).safeParse(isi[kunci]);
    if (!cek.success) return cek.error.issues[0]?.message ?? `Isian ${kunci} tidak sah.`;
  }
  return null;
}
