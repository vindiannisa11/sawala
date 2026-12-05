/**
 * Bentuk kolom JSON yang dibaca mesin hitung, diperiksa dengan Zod:
 * - pengaturan_usaha.ambang_sorotan (ATURAN 16.2): kunci yang tidak ada memakai nilai bawaan Excel.
 * - tutup_buku.angka (BH-9; versi 1 dan 2, rancangan Tahap 4 D-8) dan tutup_buku.transaksi_dicakup.
 *
 * Isi yang rusak tidak pernah dibuang diam-diam: pembaca melempar galat (RANCANGAN §2.3 butir 4).
 */
import { z } from "zod";
import type { AmbangSorotan, AngkaTutupBuku, AngkaLabaMusim, AngkaBagiHasilMusim, Id, ParameterTutupBuku } from "./jenis";

export const AMBANG_BAWAAN: AmbangSorotan = {
  hutang_kritis_hari: 7,
  hutang_perhatian_hari: 30,
  dana_kritis_kali_laju: 3,
  dana_perhatian_kali_laju: 7,
  update_perhatian_hari: 1,
  update_kritis_hari: 3,
};

const angkaTakNegatif = z.number().finite().nonnegative();

export const SkemaAmbangSorotan = z
  .object({
    hutang_kritis_hari: angkaTakNegatif,
    hutang_perhatian_hari: angkaTakNegatif,
    dana_kritis_kali_laju: angkaTakNegatif,
    dana_perhatian_kali_laju: angkaTakNegatif,
    update_perhatian_hari: angkaTakNegatif,
    update_kritis_hari: angkaTakNegatif,
  })
  .partial()
  .strict();

/** Pesan bila urutan dua batas satu sorotan terbalik (rancangan Tahap 3 D-18). */
export const PESAN_URUTAN_AMBANG = "Batas KRITIS harus lebih ketat dari batas PERHATIAN.";

/** Batas atas tiap ambang (hari atau kali laju): satu tahun. Mencegah angka salah ketik yang mematikan sorotan. */
export const AMBANG_MAKS = 365;

const ambangBulat = z
  .number("Ambang harus angka bulat.")
  .int("Ambang harus angka bulat.")
  .min(0, "Ambang tidak boleh negatif.")
  .max(AMBANG_MAKS, `Ambang paling banyak ${AMBANG_MAKS}.`);

/**
 * Bentuk tulis `ambang_sorotan` (layar Pengaturan › Ambang sorotan; rancangan Tahap 3 D-18). Keenam kunci wajib dan
 * berupa bilangan bulat ≥ 0. Urutan mengikuti cara mesin memakainya (src/inti/hitung/sorotan.ts):
 * - SR-1 hutang: KRITIS bila sisa hari ≤ `hutang_kritis_hari`, PERHATIAN bila ≤ `hutang_perhatian_hari`, jadi kritis ≤ perhatian;
 * - SR-2 dana: KRITIS bila sisa < `dana_kritis_kali_laju` × laju, PERHATIAN bila < `dana_perhatian_kali_laju` × laju, jadi kritis ≤ perhatian;
 * - SR-8 update: KRITIS bila lebih dari `update_kritis_hari` hari lalu, PERHATIAN bila lebih dari `update_perhatian_hari`, jadi perhatian ≤ kritis.
 * Pembaca (`SkemaAmbangSorotan`, `bacaAmbangSorotan`) tetap longgar agar isi lama yang sebagian tetap terbaca.
 */
export const SkemaAmbangSorotanTulis = z
  .object({
    hutang_kritis_hari: ambangBulat,
    hutang_perhatian_hari: ambangBulat,
    dana_kritis_kali_laju: ambangBulat,
    dana_perhatian_kali_laju: ambangBulat,
    update_perhatian_hari: ambangBulat,
    update_kritis_hari: ambangBulat,
  })
  .strict()
  .superRefine((a, ctx) => {
    const salah = (jalur: keyof AmbangSorotan) => ctx.addIssue({ code: "custom", message: PESAN_URUTAN_AMBANG, path: [jalur] });
    if (a.hutang_kritis_hari > a.hutang_perhatian_hari) salah("hutang_kritis_hari");
    if (a.dana_kritis_kali_laju > a.dana_perhatian_kali_laju) salah("dana_kritis_kali_laju");
    if (a.update_perhatian_hari > a.update_kritis_hari) salah("update_kritis_hari");
  });

function bacaJson(teks: string, nama: string): unknown {
  try {
    return JSON.parse(teks);
  } catch {
    throw new Error(`Isi ${nama} bukan JSON yang sah.`);
  }
}

/** Kosong berarti semua nilai bawaan. */
export function bacaAmbangSorotan(teks: string | null | undefined): AmbangSorotan {
  if (teks == null || teks.trim() === "") return { ...AMBANG_BAWAAN };
  const hasil = SkemaAmbangSorotan.safeParse(bacaJson(teks, "ambang_sorotan"));
  if (!hasil.success) throw new Error(`Isi ambang_sorotan tidak sah: ${hasil.error.issues[0]?.message ?? ""}`);
  return { ...AMBANG_BAWAAN, ...hasil.data };
}

const angka = z.number().finite();
const id = z.string().min(1);

const SkemaAngkaLaba: z.ZodType<AngkaLabaMusim> = z
  .object({
    penerimaan_bersih: angka,
    bu_langsung: angka,
    beban_persiapan: angka,
    bagian_sewa: angka,
    laba_usahatani: angka,
    panen_kg: angka,
    biaya_pokok_per_kg: angka.nullable(),
    biaya_umum_musim: angka,
    beban_persiapan_rinci: z.array(z.object({ unit_id: id.nullable(), siklus_persiapan_id: id, jumlah: angka }).strict()),
    bagian_sewa_rinci: z.array(z.object({ unit_id: id.nullable(), tahun_usaha_id: id, jumlah: angka }).strict()),
    biaya_umum_rinci: z.array(z.object({ transaksi_id: id, sub_kategori_id: id.nullable(), jumlah: angka }).strict()),
  })
  .strict();

const SkemaAngkaBagiHasil: z.ZodType<AngkaBagiHasilMusim> = z
  .object({
    bagian_biaya_umum: angka,
    penyusutan: angka,
    laba_musim: angka,
    saldo_rugi_awal: angka,
    dasar_bagi: angka,
    saldo_rugi_akhir: angka,
    bagian_pengelola: angka,
    bagian_pemodal: angka,
    keterangan: z.enum(["belum_ditutup", "rugi_dibawa", "rugi_ditanggung_pemodal", "rugi_dibagi_porsi", "laba_menutup_rugi", "siap_dibagi"]),
    saldo_piutang: angka.nullable(),
    piutang_dipotong: angka.nullable(),
    dibayarkan: angka.nullable(),
    saldo_piutang_sesudah: angka.nullable(),
  })
  .strict();

const SkemaParameterTutupBuku: z.ZodType<ParameterTutupBuku> = z
  .object({
    porsi_pengelola: angka,
    potong_biaya_umum: z.boolean(),
    potong_penyusutan: z.boolean(),
    perlakuan_rugi: z.enum(["dibawa", "ditanggung_pemodal", "dibagi_porsi"]),
    siklus_per_tahun: angka,
  })
  .strict();

/**
 * Versi 1 (tanpa parameter) dibaca apa adanya, tanpa peningkatan; versi 2 wajib membawa `parameter` (rancangan Tahap 4
 * D-8; kritik akuntansi S-9). Keduanya `.strict()`: kunci asing ditolak.
 */
export const SkemaAngkaTutupBuku: z.ZodType<AngkaTutupBuku> = z.discriminatedUnion("versi", [
  z.object({ versi: z.literal(1), laba: SkemaAngkaLaba, bagi_hasil: SkemaAngkaBagiHasil }).strict(),
  z.object({ versi: z.literal(2), laba: SkemaAngkaLaba, bagi_hasil: SkemaAngkaBagiHasil, parameter: SkemaParameterTutupBuku }).strict(),
]);

export function bacaAngkaTutupBuku(teks: string): AngkaTutupBuku {
  const hasil = SkemaAngkaTutupBuku.safeParse(bacaJson(teks, "tutup_buku.angka"));
  if (!hasil.success) {
    const m = hasil.error.issues[0];
    throw new Error(`Isi tutup_buku.angka tidak sah${m ? ` (${m.path.join(".")}: ${m.message})` : ""}.`);
  }
  return hasil.data;
}

export function tulisAngkaTutupBuku(angka: AngkaTutupBuku): string {
  return JSON.stringify(SkemaAngkaTutupBuku.parse(angka));
}

const SkemaDicakup = z.array(id);

export function bacaTransaksiDicakup(teks: string): Id[] {
  const hasil = SkemaDicakup.safeParse(bacaJson(teks, "tutup_buku.transaksi_dicakup"));
  if (!hasil.success) throw new Error("Isi tutup_buku.transaksi_dicakup tidak sah.");
  return hasil.data;
}

/**
 * Kolom tutup_buku.unit_dicakup (rancangan Tahap 6 D-28): kosong (baris lama) → null = kunci kegiatan menurut tanggal
 * saja; selain itu daftar id lahan. Rusak: galat (tidak dibuang diam-diam).
 */
export function bacaUnitDicakup(teks: string | null): Id[] | null {
  if (teks == null || teks.trim() === "") return null;
  const hasil = SkemaDicakup.safeParse(bacaJson(teks, "tutup_buku.unit_dicakup"));
  if (!hasil.success) throw new Error("Isi tutup_buku.unit_dicakup tidak sah.");
  return hasil.data;
}
