/**
 * Skema isian pos anggaran (rancangan Tahap 4 §4.4, D-18; catatan anggaran-aset §1.3). Aman untuk klien (K-8): hanya
 * zod. Aturan yang butuh basis data (rujukan sub kategori/satuan/musim/lahan, kunci musim, isi lama) ada di
 * `anggaran.ts`.
 *
 * Bentuk FormData dari lembar Tambah/Ubah pos (`R/pengaturan/anggaran/form-pos.tsx`):
 * - `id` (kosong = Tambah), `kelompok`, `uraian`, `sub_kategori_id`, `siklus_id` (kosong = Umum), `cara_kuantitas`,
 *   `satuan_id`, `harga_satuan`, `kebutuhan_per_1000`, `cara_pembulatan`, `kuantitas_total`, `jumlah`;
 * - `lahan.{i}.unit_id` (selalu dikirim), `lahan.{i}.berlaku` (kotak centang; tidak dikirim bila tidak dicentang),
 *   `lahan.{i}.kuantitas` (boleh kosong = belum diketahui, L-20).
 * Baris lahan tanpa `berlaku` dibuang di sini, sehingga perintah hanya melihat lahan yang berlaku.
 * Uji yang memanggil perintah langsung boleh mengirim `berlaku: true`.
 */
import { z } from "zod";
import { CARA_KUANTITAS, CARA_PEMBULATAN } from "../../skema/pembukuan";
import { zDesimal, zId, zIdWajib, zRupiah, zTeks, zTeksWajib } from "../bersama/form";

/** Batas atas angka pos (sama dengan BATAS_ANGKA penyunting umum): di bawah 1e12. */
const BATAS = 999_999_999_999;

const SkemaBarisLahan = z.object({
  unit_id: zIdWajib("lahan"),
  kuantitas: zDesimal("Kuantitas lahan", { maks: BATAS }),
});

/** Aturan centang sama dengan `zBool`: "on", "1", "true", "ya", atau true. */
function berlaku(v: unknown): boolean {
  const b = (v as { berlaku?: unknown } | null)?.berlaku;
  return b === true || (typeof b === "string" && ["on", "1", "true", "ya"].includes(b.trim().toLowerCase()));
}

export const SkemaPosAnggaran = z.object({
  id: zId("pos"),
  kelompok: zTeks("Kelompok", 60),
  uraian: zTeksWajib("Uraian", 200),
  // KD-10 "dicegah saat mengisi": kolomnya nullable hanya untuk pembaca workbook.
  sub_kategori_id: zIdWajib("sub kategori"),
  /** Kosong = Umum (semua tahun). */
  siklus_id: zId("musim"),
  cara_kuantitas: z.enum(CARA_KUANTITAS, "Pilih cara menghitung kuantitas."),
  satuan_id: zId("satuan"),
  harga_satuan: zRupiah("Harga satuan", { maks: BATAS }),
  kebutuhan_per_1000: zDesimal("Kebutuhan per 1.000 m²", { maks: BATAS }),
  cara_pembulatan: z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? "atas_per_unit" : v),
    z.enum(CARA_PEMBULATAN, "Pilih cara pembulatan."),
  ),
  kuantitas_total: zDesimal("Kuantitas total", { maks: BATAS }),
  jumlah: zRupiah("Jumlah", { maks: BATAS }),
  // Baris yang tidak dicentang dibuang SEBELUM diperiksa: isian kuantitas pada lahan yang sengaja tidak dipilih tidak
  // boleh menggagalkan simpan.
  lahan: z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? [] : Array.isArray(v) ? v.filter(berlaku) : v),
    z.array(SkemaBarisLahan, "Isian lahan tidak sah.").max(500, "Terlalu banyak lahan."),
  ),
});

export type IsianPosAnggaran = z.infer<typeof SkemaPosAnggaran>;

export const SkemaHapusPosAnggaran = z.object({ id: zIdWajib("pos") });

/**
 * Lepas dari timeline (rancangan Tahap 5 §2; kritik bocor S-9). `.strict()`: Server Action memilih `id` sendiri.
 * Catatan: `SkemaPosAnggaran` sengaja TIDAK strict; kunci asing (misalnya `asal`, `bahan_id`) dibuang, sehingga
 * formulir tidak pernah bisa menulis kedua kolom itu.
 */
export const SkemaLepasTimeline = z.object({ id: zIdWajib("pos") }).strict();
