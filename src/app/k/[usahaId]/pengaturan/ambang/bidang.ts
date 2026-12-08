/**
 * Isian layar Pengaturan › Ambang sorotan (rancangan Tahap 3 D-18; ATURAN §16.2). Dipakai halaman, formulir klien,
 * dan aksi, jadi berkas ini tanpa arahan "use client"/"use server" dan hanya berisi teks label (bukan data kebun).
 * Nilai bawaan tidak ditulis di sini: halaman meneruskan `AMBANG_BAWAAN` (src/inti/hitung/simpanan.ts).
 */
import type { AmbangSorotan } from "@/inti/hitung/jenis";

export type KunciAmbang = keyof AmbangSorotan;

export type BidangAmbang = { kunci: KunciAmbang; label: string; bantuan: string };

export type KelompokAmbang = { kode: string; judul: string; keterangan: string; bidang: BidangAmbang[] };

/**
 * Keterangan kartu halaman Ambang. Selaras dengan bantuan bidang dan skema (D-18): batas KRITIS dan PERHATIAN boleh
 * sama; yang ditolak hanya urutan terbalik.
 */
export const KETERANGAN_AMBANG =
  "Menentukan warna sorotan di dashboard. Angka bulat 0 atau lebih; batas KRITIS tidak boleh lebih longgar dari batas PERHATIAN (boleh sama).";

/** Urutan dalam tiap kelompok: batas yang lebih longgar lebih dulu untuk SR-8, sesuai cara mesin membacanya. */
export const KELOMPOK_AMBANG: KelompokAmbang[] = [
  {
    kode: "SR-1",
    judul: "Hutang jatuh tempo",
    keterangan: "Hitungan hari dari hari ini sampai jatuh tempo hutang terdekat. Hutang yang sudah lewat selalu KRITIS.",
    bidang: [
      { kunci: "hutang_kritis_hari", label: "KRITIS bila jatuh tempo dalam (hari)", bantuan: "Jatuh tempo pada atau sebelum sekian hari lagi." },
      { kunci: "hutang_perhatian_hari", label: "PERHATIAN bila jatuh tempo dalam (hari)", bantuan: "Harus sama atau lebih besar dari batas KRITIS." },
    ],
  },
  {
    kode: "SR-2",
    judul: "Sisa dana operasional",
    keterangan: "Dana dianggap cukup untuk sekian hari belanja, dihitung dari sisa kiriman dibagi rata-rata belanja per hari.",
    bidang: [
      { kunci: "dana_kritis_kali_laju", label: "KRITIS bila dana cukup kurang dari (hari)", bantuan: "Talangan Pengelola selalu KRITIS." },
      { kunci: "dana_perhatian_kali_laju", label: "PERHATIAN bila dana cukup kurang dari (hari)", bantuan: "Juga tanda batas aman pada bilah dana. Harus sama atau lebih besar dari batas KRITIS." },
    ],
  },
  {
    kode: "SR-8",
    judul: "Catatan harian terakhir",
    keterangan: "Hari sejak catatan kegiatan terakhir. Belum ada catatan sama sekali dihitung PERHATIAN.",
    bidang: [
      { kunci: "update_perhatian_hari", label: "PERHATIAN bila catatan terakhir lebih dari (hari lalu)", bantuan: "0 berarti PERHATIAN bila hari ini belum ada catatan." },
      { kunci: "update_kritis_hari", label: "KRITIS bila catatan terakhir lebih dari (hari lalu)", bantuan: "Harus sama atau lebih besar dari batas PERHATIAN." },
    ],
  },
];

export const KUNCI_AMBANG: KunciAmbang[] = KELOMPOK_AMBANG.flatMap((k) => k.bidang.map((b) => b.kunci));

/** Nama kelompok sebuah kunci, untuk pesan galat urutan. */
export function kelompokDari(kunci: string): KelompokAmbang | undefined {
  return KELOMPOK_AMBANG.find((k) => k.bidang.some((b) => b.kunci === kunci));
}

export type NilaiAmbang = Record<KunciAmbang, string>;
