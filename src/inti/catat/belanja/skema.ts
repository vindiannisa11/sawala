/**
 * Skema isian Catat belanja, Tandai lunas, dan hapus belanja (rancangan Tahap 2 §3.3, §3.4; alur S3, S8).
 * Aman untuk klien (K-8): hanya zod dan potongan bersama, tanpa lapisan akses.
 *
 * Kolom yang boleh ditulis dibatasi di sini (kunci lain dibuang zod): perintah tidak pernah menerima no_bukti,
 * diperiksa_*, hutang_id, dibuat_oleh, atau status cicilan_hutang dari isian. Status cicilan hutang hanya lewat
 * Bayar hutang (Buku › Hutang).
 *
 * Isian ubah adalah PENGGANTI LENGKAP kolom-kolom di bawah (kolom kosong menjadi kosong), kecuali `aset` yang
 * tidak dikirim (kaitan aset lama tetap) dan `foto` (foto lama tetap, foto baru ditambahkan).
 */
import { z } from "zod";
import { SATUAN_BELI, SUMBER_DANA } from "../../skema/pembukuan";
import { zDesimal, zId, zIdWajib, zRupiah, zTanggal, zTanggalWajib, zTeks } from "../bersama/form";

/** Status yang boleh dipilih di Catat belanja (cicilan_hutang hanya lewat Bayar hutang). */
export const STATUS_BELANJA = ["lunas", "dp", "kasbon", "belum_bayar"] as const;
export type StatusBelanja = (typeof STATUS_BELANJA)[number];

/** Lingkup yang ditulis formulir; 'belum' tidak pernah ditulis formulir. */
export const LINGKUP_BELANJA = ["unit", "umum"] as const;

/** Jawaban pertanyaan aset untuk kategori Alat/Infrastruktur (§7.4). */
export const PILIHAN_ASET = ["baru", "ada", "bukan"] as const;
export type PilihanAset = (typeof PILIHAN_ASET)[number];

const kosong = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
const atauNull = (v: unknown) => (kosong(v) ? null : v);

/** Lanjutan DP → hutang sisa (hanya Pemodal; Pengelola: diabaikan dengan pesan). */
export const SkemaDpBelanja = z.object({
  /** Harga total barang/jasa; hutang = harga total − jumlah DP. */
  harga_total: zRupiah("Harga total"),
  jatuh_tempo: zTanggal("Jatuh tempo"),
});

/** Pertanyaan aset (kategori berperan Alat atau Infrastruktur). */
export const SkemaAsetBelanja = z.object({
  pilihan: z.preprocess(atauNull, z.enum(PILIHAN_ASET, "Pilih jawaban aset.").nullable()),
  /** Untuk "ada": aset yang ditambah. */
  aset_id: zId("aset"),
  /** Untuk "baru": nama aset (bawaan: uraian, atau nama sub kategori). */
  nama: zTeks("Nama aset", 100),
  /** Untuk "baru": umur pakai dalam tahun; kosong berarti penyusutan belum lengkap (AS-2). */
  umur_tahun: zDesimal("Umur pakai", { lebihDari: 0 }),
});

const zFoto = z.preprocess(
  (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]),
  z.array(z.instanceof(Blob, { message: "Foto tidak sah." }), "Foto tidak sah."),
);

export const SkemaBelanja = z.object({
  /** Terisi saat mengubah catatan yang sudah ada (formulir yang sama untuk buat dan ubah, §3.2). */
  id: zId("catatan"),
  tanggal: zTanggalWajib("Tanggal"),
  sub_kategori_id: zIdWajib("sub kategori"),
  jumlah: zRupiah("Jumlah dibayar"),
  kuantitas: zDesimal("Banyaknya"),
  satuan_id: zId("satuan"),
  harga_satuan: zRupiah("Harga satuan"),
  bahan_id: zId("bahan"),
  satuan_beli: z.preprocess(atauNull, z.enum(SATUAN_BELI, "Pilih satuan beli.").nullable()),
  /** Lahan; kosong berarti Umum. */
  unit_id: zId("lahan"),
  lingkup_unit: z.preprocess(atauNull, z.enum(LINGKUP_BELANJA, "Pilih lahan atau Umum.").nullable()),
  /** Musim; kosong berarti Umum. */
  siklus_id: zId("musim"),
  tahun_usaha_id: zId("tahun usaha"),
  uraian: zTeks("Uraian", 200),
  dibayar_ke: zTeks("Dibayar ke", 120),
  status: z.preprocess((v) => (kosong(v) ? "lunas" : v), z.enum(STATUS_BELANJA, "Pilih status pembayaran.")),
  sumber_dana: z.preprocess((v) => (kosong(v) ? "dana_operasional" : v), z.enum(SUMBER_DANA, "Pilih sumber dana.")),
  catatan: zTeks("Catatan", 500),
  /** Tambah barang ke nota yang sudah ada (?nota=). Untuk baris kedua yang dikirim dari antrean, pakai kunci_asal. */
  nota_id: zId("nota"),
  dp: SkemaDpBelanja.optional(),
  aset: SkemaAsetBelanja.optional(),
  /** Foto nota (selalu milik nota). */
  foto: zFoto,
});

export type IsianBelanja = z.infer<typeof SkemaBelanja>;

/** Tandai lunas kasbon upah (alur S8): hanya status, dan banyaknya HOK bila diisi. */
export const SkemaKasbonLunas = z.object({
  id: zIdWajib("catatan"),
  /** Banyaknya HOK akhir (opsional); kosong berarti tidak berubah. */
  kuantitas: zDesimal("Banyaknya HOK"),
});

export type IsianKasbonLunas = z.infer<typeof SkemaKasbonLunas>;

export const SkemaHapusBelanja = z.object({ id: zIdWajib("catatan") });
