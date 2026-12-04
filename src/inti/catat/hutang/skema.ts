/**
 * Skema isian hutang (S0, Kritik 9). Dipakai formulir Tambah hutang / Buat hutang sisa (K3) dan alur DP → hutang
 * (K2). Aman untuk klien (K-8): hanya zod. Aturan yang butuh basis data ada di `periksaHutang`
 * (src/inti/catat/bersama/hutang.ts). K3 boleh menambah ekspor di berkas ini, tetapi tidak mengubah yang sudah ada.
 */
import { z } from "zod";
import { SUMBER_DANA, TERKAIT_HUTANG } from "../../skema/pembukuan";
import { zDesimal, zId, zIdWajib, zRupiah, zRupiahWajib, zTanggal, zTanggalWajib, zTeks, zTeksWajib } from "../bersama/form";

export const SkemaHutang = z.object({
  tanggal: zTanggalWajib("Tanggal"),
  pihak: zTeksWajib("Pihak", 100),
  uraian: zTeks("Uraian", 200),
  jumlah_awal: zRupiahWajib("Jumlah hutang", { lebihDari: 0 }),
  jatuh_tempo: zTanggal("Jatuh tempo"),
  terkait: z.preprocess((v) => (v === undefined || v === null || v === "" ? "lainnya" : v), z.enum(TERKAIT_HUTANG, "Pilih jenis hutang.")),
  tahun_usaha_id: zId("tahun usaha"),
  unit_id: zId("lahan"),
  /** Transaksi DP asal ("Buat hutang sisa"). */
  transaksi_asal_id: zId("transaksi asal"),
  catatan: zTeks("Catatan", 500),
});

export type IsianHutang = z.infer<typeof SkemaHutang>;

// ---------------------------------------------------------------------------
// Tambahan K3 (tidak mengubah ekspor S0 di atas)
// ---------------------------------------------------------------------------

/**
 * Isian Bayar hutang (S13): menulis transaksi berstatus cicilan_hutang. Status, nomor bukti, dan lingkup tidak
 * diterima dari isian: status selalu cicilan_hutang, nomor bukti dibuat server, lingkup = satu lahan bila lahan
 * diisi, selain itu Umum (tidak pernah "belum ditentukan"). Kunci yang TIDAK dikirim sama sekali diisi bawaan dari
 * hutangnya (`isianBayarHutang`); kunci yang dikirim kosong berarti kosong (misalnya musim Umum).
 * Nilai pembayaran (TX-1): `jumlah`, atau bila kosong kuantitas × harga satuan (baris workbook seperti 0,29 × 100.000).
 * Syarat "jumlah atau kuantitas dan harga" diperiksa perintah (`bayarHutang`), bukan di sini.
 */
export const SkemaBayarHutang = z.object({
  hutang_id: zIdWajib("hutang"),
  tanggal: zTanggalWajib("Tanggal"),
  jumlah: zRupiah("Jumlah dibayar", { lebihDari: 0 }),
  kuantitas: zDesimal("Banyaknya"),
  harga_satuan: zRupiah("Harga satuan"),
  satuan_id: zId("satuan"),
  dibayar_ke: zTeks("Dibayar ke", 100),
  sub_kategori_id: zId("sub kategori"),
  unit_id: zId("lahan"),
  /** Kosong = Umum. */
  siklus_id: zId("musim"),
  tahun_usaha_id: zId("tahun usaha"),
  sumber_dana: z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? "kas_pemodal" : v),
    z.enum(SUMBER_DANA, "Pilih sumber dana."),
  ),
  uraian: zTeks("Uraian", 200),
  catatan: zTeks("Catatan", 500),
});

export type IsianBayarHutang = z.infer<typeof SkemaBayarHutang>;

/** Nilai pembayaran (TX-1): jumlah, atau kuantitas × harga satuan bila jumlah kosong; null bila keduanya kurang. */
export function nilaiBayar(n: { jumlah: number | null; kuantitas: number | null; harga_satuan: number | null }): number | null {
  if (n.jumlah != null) return n.jumlah;
  return n.kuantitas != null && n.harga_satuan != null ? n.kuantitas * n.harga_satuan : null;
}

/** Kolom Bayar hutang yang diisi bawaan bila tidak dikirim. */
export const KOLOM_BAWAAN_BAYAR = ["dibayar_ke", "sub_kategori_id", "unit_id", "siklus_id", "tahun_usaha_id", "sumber_dana", "uraian"] as const;
