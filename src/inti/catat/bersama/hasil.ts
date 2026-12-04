/**
 * Bentuk hasil perintah catat (Tahap 2 §3.2). Hanya jenis: aman diimpor komponen klien (K-8).
 */
import type { Tanggal } from "../../hitung/jenis";

/** Peringatan §8.2: tidak pernah menghalangi simpan. `pesan` dalam bahasa Indonesia. */
export type Peringatan = { kode: string; pesan: string };

/** Tawaran sesudah simpan: catat upah kegiatan ini, atau tambah barang dari nota yang sama. */
export type Tawaran = { jenis: "upah"; kegiatan_id: string } | { jenis: "nota"; nota_id: string; kunci: string };

export type HasilCatat = {
  /** Id baris utama (transaksi, kegiatan, kiriman dana, hutang, penjualan). */
  id: string;
  /** Semua id yang ditulis kiriman ini (nama bebas per perintah). */
  ids: Record<string, string>;
  no_bukti?: string;
  /** true bila kiriman dengan kunci yang sama sudah tersimpan sebelumnya (tidak menulis lagi). */
  ulang: boolean;
  peringatan: Peringatan[];
  tawaran?: Tawaran;
};

export type OpsiCatat = {
  /** Tanggal WIB hari ini dari server (tanggalWib). */
  hariIni: Tanggal;
  /** kunci_kirim dari formulir; wajib di setiap Server Action, boleh kosong hanya di uji yang memanggil perintah. */
  kunci?: string;
  /** kunci_kirim baris pertama nota yang sama (Tambah barang dari nota yang sama). */
  kunci_asal?: string;
  /** Hanya uji (D2 semua-hari): lewati pengumpulan bahan peringatan. */
  tanpaPeringatan?: boolean;
};

/** Hasil Server Action formulir catat; `tunggu`: baris asal nota belum sampai, draf tetap menunggu. */
export type HasilKirim = { ok: true; hasil: HasilCatat } | { ok: false; galat: string; tunggu?: true };

/** HasilKirim dengan hasil yang lebih khusus (mis. HasilDaftar dari "Tambah baru"); src/app/_server/kirim.ts. */
export type HasilKirimUmum<H = HasilCatat> = { ok: true; hasil: H } | { ok: false; galat: string; tunggu?: true };
