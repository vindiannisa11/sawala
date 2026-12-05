/**
 * Skema isian perintah timeline, templat, dan susun pos dari timeline (rancangan Tahap 5 §4.2; keputusan kritik cocok
 * S-9, ux W-2). Aman untuk klien (K-8): hanya zod dan potongan skema bersama.
 *
 * Semua skema `.strict()`: kunci yang tidak dikenal ditolak. `jalankanLembar` meneruskan seluruh FormData (termasuk
 * `kunci_kirim`, `pengguna_draf`, `usaha_draf`), jadi Server Action memilih kolomnya dulu dengan `pilihKolom` di bawah.
 *
 * Batas angka adalah batas kewajaran, bukan isi tanaman (cocok S-9): HST −90 sampai 3.650; HST mulai fase templat 0
 * sampai 3.650; geser paling banyak 120 hari ke depan atau ke belakang.
 */
import { z } from "zod";
import { SATUAN_BELI } from "../../../inti/skema/pembukuan";
import { zBool, zBulatBertanda, zDesimal, zId, zIdWajib, zRupiah, zTeks, zTeksWajib } from "../../../inti/catat/bersama/form";
import { PESAN_GESER_KEMBAR } from "./teks-timeline";

/** Batas HST baris timeline (cocok S-9). */
export const HST_MIN = -90;
export const HST_MAKS = 3650;
/** Batas HST mulai fase templat. */
export const HST_MULAI_MAKS = 3650;
/** Batas pergeseran HST sekali kirim. */
export const GESER_MAKS = 120;
/** Batas dosis dan tangki per 1.000 m² (kewajaran). */
const BATAS_DOSIS = 999_999;
/** Paling banyak baris per geser, per susun. */
export const BATAS_GESER = 500;
export const BATAS_PILIHAN_SUSUN = 100;
/** Batas panjang teks. */
export const PANJANG_TIMELINE = {
  kegiatan: 200,
  cara_aplikasi: 500,
  nama_templat: 80,
  komoditas: 60,
  keterangan: 2000,
  sumber: 200,
  nama_fase: 60,
  uraian: 200,
  kelompok: 60,
} as const;

const POLA_SIDIK = /^[0-9a-f]{16}$/;
const zSidik = (label: string) => z.string(`${label} tidak sah. Muat ulang halaman.`).regex(POLA_SIDIK, `${label} tidak sah. Muat ulang halaman.`);

const zSatuanDosis = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? "pakai" : v),
  z.enum(SATUAN_BELI, "Pilih satuan dosis."),
);

const zHst = () => zBulatBertanda("HST", { min: HST_MIN, maks: HST_MAKS });

/**
 * Memilih kunci skema dari isian FormData yang sudah diurai (kunci lain, misalnya `kunci_kirim`, dibuang). Dipakai
 * Server Action sebelum memanggil perintah; perintah sendiri tetap menolak kunci asing.
 */
export function pilihKolom(skema: z.ZodObject<z.ZodRawShape>, isian: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(skema.shape)) if (k in isian) out[k] = isian[k];
  return out;
}

// ---------------------------------------------------------------------------
// Baris timeline
// ---------------------------------------------------------------------------

const kolomBaris = {
  hst: zHst(),
  kegiatan: zTeksWajib("Kegiatan", PANJANG_TIMELINE.kegiatan),
  bahan_id: zId("bahan"),
  dosis_per_1000: zDesimal("Dosis per 1.000 m²", { maks: BATAS_DOSIS }),
  satuan_dosis: zSatuanDosis,
  tangki_per_1000: zDesimal("Tangki per 1.000 m²", { maks: BATAS_DOSIS }),
  jenis_kerja_id: zId("jenis kerja"),
  cara_aplikasi: zTeks("Cara aplikasi", PANJANG_TIMELINE.cara_aplikasi),
};

/** Tambah (`id` kosong) atau Ubah baris timeline. `siklus_id` wajib; pada Ubah harus sama dengan musim baris. */
export const SkemaBarisTimeline = z
  .object({
    id: zId("baris timeline"),
    siklus_id: zIdWajib("musim"),
    fase_id: zId("fase"),
    ...kolomBaris,
  })
  .strict();
export type IsianBarisTimeline = z.infer<typeof SkemaBarisTimeline>;

export const SkemaHapusBarisTimeline = z.object({ id: zIdWajib("baris timeline") }).strict();

/** Larik id (satu teks juga diterima, pola FormData); kembar ditolak. */
function zDaftarIdWajib(label: string, maks: number) {
  return z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? [] : Array.isArray(v) ? v : [v]),
    z
      .array(z.string(`Pilihan ${label} tidak sah.`).min(1).max(100, `Pilihan ${label} tidak sah.`), `Pilihan ${label} tidak sah.`)
      .min(1, `Pilih paling sedikit satu ${label}.`)
      .max(maks, `Paling banyak ${maks} ${label} sekaligus.`)
      .refine((xs) => new Set(xs).size === xs.length, PESAN_GESER_KEMBAR),
  );
}

export const SkemaGeserHst = z
  .object({
    siklus_id: zIdWajib("musim"),
    ids: zDaftarIdWajib("baris", BATAS_GESER),
    hari: zBulatBertanda("Pergeseran", { min: -GESER_MAKS, maks: GESER_MAKS }).refine((n) => n !== null && n !== 0, "Isi pergeseran hari selain 0."),
  })
  .strict();
export type IsianGeserHst = z.infer<typeof SkemaGeserHst>;

export const SkemaUrutkanBaris = z
  .object({
    id: zIdWajib("baris timeline"),
    arah: z.enum(["naik", "turun"], "Pilih arah naik atau turun."),
  })
  .strict();

const zCaraTerap = z.enum(["ganti", "tambah"], "Pilih Ganti atau Tambah.");

export const SkemaTerapkanTemplat = z
  .object({
    siklus_id: zIdWajib("musim"),
    templat_id: zIdWajib("templat"),
    cara: zCaraTerap,
    sidik_lama: zSidik("Tanda timeline"),
  })
  .strict();
export type IsianTerapkanTemplat = z.infer<typeof SkemaTerapkanTemplat>;

export const SkemaSalinTimeline = z
  .object({
    dari_siklus_id: zIdWajib("musim sumber"),
    ke_siklus_id: zIdWajib("musim tujuan"),
    cara: zCaraTerap,
    sidik_lama: zSidik("Tanda timeline"),
  })
  .strict();
export type IsianSalinTimeline = z.infer<typeof SkemaSalinTimeline>;

// ---------------------------------------------------------------------------
// Templat
// ---------------------------------------------------------------------------

const kolomTemplat = {
  nama: zTeksWajib("Nama templat", PANJANG_TIMELINE.nama_templat).refine((s) => s.length >= 2, "Nama templat paling sedikit 2 huruf."),
  komoditas: zTeks("Komoditas", PANJANG_TIMELINE.komoditas),
  keterangan: zTeks("Keterangan", PANJANG_TIMELINE.keterangan),
};

export const SkemaSimpanSebagaiTemplat = z
  .object({
    siklus_id: zIdWajib("musim"),
    ...kolomTemplat,
  })
  .strict();
export type IsianSimpanSebagaiTemplat = z.infer<typeof SkemaSimpanSebagaiTemplat>;

/** Parameter agronomi templat (batas sama dengan parameter tanam; urutan pasangan diperiksa di bawah). */
const kolomParameterTemplat = {
  umur_panen_awal_hst: zBulatBertanda("Umur panen awal", { min: 1, maks: HST_MAKS }),
  umur_panen_akhir_hst: zBulatBertanda("Umur panen akhir", { min: 1, maks: HST_MAKS }),
  hari_rambut_ke_panen_awal: zBulatBertanda("Hari keluar rambut ke panen awal", { min: 0, maks: HST_MAKS }),
  hari_rambut_ke_panen_akhir: zBulatBertanda("Hari keluar rambut ke panen akhir", { min: 0, maks: HST_MAKS }),
  potensi_hasil_min_ton_ha: zDesimal("Potensi hasil minimum", { maks: 1000 }),
  potensi_hasil_maks_ton_ha: zDesimal("Potensi hasil maksimum", { maks: 1000 }),
};

type ParameterTemplat = { [K in keyof typeof kolomParameterTemplat]: number | null };
function pasanganUrut(v: ParameterTemplat, ctx: z.RefinementCtx) {
  const cek = (a: number | null, b: number | null, pesan: string) => {
    if (a != null && b != null && b < a) ctx.addIssue({ code: "custom", message: pesan });
  };
  cek(v.umur_panen_awal_hst, v.umur_panen_akhir_hst, "Umur panen akhir tidak boleh lebih kecil dari umur panen awal.");
  cek(v.hari_rambut_ke_panen_awal, v.hari_rambut_ke_panen_akhir, "Hari keluar rambut ke panen akhir tidak boleh lebih kecil dari yang awal.");
  cek(v.potensi_hasil_min_ton_ha, v.potensi_hasil_maks_ton_ha, "Potensi hasil maksimum tidak boleh lebih kecil dari minimum.");
}

/** Tambah (`id` kosong) atau Ubah templat beserta parameternya. */
export const SkemaTemplat = z
  .object({
    id: zId("templat"),
    ...kolomTemplat,
    ...kolomParameterTemplat,
  })
  .strict()
  .superRefine((v, ctx) => pasanganUrut(v as ParameterTemplat, ctx));
export type IsianTemplat = z.infer<typeof SkemaTemplat>;

export const SkemaIdTemplat = z.object({ id: zIdWajib("templat") }).strict();
export const SkemaArsipTemplat = z.object({ id: zIdWajib("templat"), diarsipkan: zBool() }).strict();
export const SkemaGandakanTemplat = z
  .object({ id: zIdWajib("templat"), nama: zTeks("Nama templat", PANJANG_TIMELINE.nama_templat) })
  .strict();

/** Baris templat: sama dengan baris timeline, dengan fase sebagai nama dan sumber. */
export const SkemaBarisTemplat = z
  .object({
    id: zId("baris templat"),
    templat_id: zIdWajib("templat"),
    fase_nama: zTeks("Fase", PANJANG_TIMELINE.nama_fase),
    sumber: zTeks("Sumber", PANJANG_TIMELINE.sumber),
    ...kolomBaris,
  })
  .strict();
export type IsianBarisTemplat = z.infer<typeof SkemaBarisTemplat>;

export const SkemaHapusBarisTemplat = z.object({ id: zIdWajib("baris templat") }).strict();

export const SkemaFaseTemplat = z
  .object({
    id: zId("fase templat"),
    templat_id: zIdWajib("templat"),
    nama: zTeksWajib("Nama fase", PANJANG_TIMELINE.nama_fase),
    hst_mulai: zBulatBertanda("HST mulai", { min: 0, maks: HST_MULAI_MAKS }),
    tanda_panen: zBool(),
    tanda_rambut: zBool(),
    urutan: zBulatBertanda("Urutan", { min: 0, maks: 10_000 }).optional(),
  })
  .strict();
export type IsianFaseTemplat = z.infer<typeof SkemaFaseTemplat>;

export const SkemaHapusFaseTemplat = z.object({ id: zIdWajib("fase templat") }).strict();

// ---------------------------------------------------------------------------
// Susun pos anggaran dari timeline
// ---------------------------------------------------------------------------

/**
 * Satu pilihan bahan pada lembar Susun pos. Baris tanpa centang `pilih` dan tanpa centang `simpan_lama` dibuang
 * sebelum diperiksa (pola `berlaku` di skema pos anggaran):
 * - Baru / Diperbarui: `pilih` = tulis bahan ini. `sub_kategori_id` wajib untuk Baru (diabaikan untuk Diperbarui).
 * - Tidak lagi di timeline: `simpan_lama` = posnya tidak dihapus.
 * Uji yang memanggil perintah langsung mengirim `pilih: true`.
 */
const SkemaPilihanSusun = z
  .object({
    bahan_id: zIdWajib("bahan"),
    pilih: zBool().optional(),
    simpan_lama: zBool().optional(),
    sub_kategori_id: zId("sub kategori"),
    harga_satuan: zRupiah("Harga satuan", { maks: 999_999_999_999 }),
    uraian: zTeks("Uraian", PANJANG_TIMELINE.uraian),
    kelompok: zTeks("Kelompok", PANJANG_TIMELINE.kelompok),
    tautkan_pos_id: zId("pos yang ditautkan"),
  })
  .strict();
export type PilihanSusun = z.infer<typeof SkemaPilihanSusun>;

function dicentang(v: unknown): boolean {
  return v === true || (typeof v === "string" && ["on", "1", "true", "ya"].includes(v.trim().toLowerCase()));
}

export const SkemaSusunAnggaran = z
  .object({
    siklus_id: zIdWajib("musim"),
    sidik: zSidik("Tanda pratinjau"),
    pilihan: z.preprocess(
      (v) =>
        v === undefined || v === null || v === ""
          ? []
          : Array.isArray(v)
            ? v.filter((x) => {
                const o = x as { pilih?: unknown; simpan_lama?: unknown } | null;
                return !!o && (dicentang(o.pilih) || dicentang(o.simpan_lama));
              })
            : v,
      z.array(SkemaPilihanSusun, "Isian pilihan tidak sah.").max(BATAS_PILIHAN_SUSUN, "Terlalu banyak bahan sekaligus."),
    ),
  })
  .strict();
export type IsianSusunAnggaran = z.infer<typeof SkemaSusunAnggaran>;
