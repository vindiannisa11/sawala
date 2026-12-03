/**
 * Daftar tabel milik usaha. Inti mendaftarkan tabelnya sendiri; modul mendaftarkan tabelnya lewat
 * `daftarkanTabelUsaha` (inti tidak pernah mengimpor modul). Daftar ini dipakai untuk:
 * - memeriksa apakah sebuah baris induk sudah dipakai sebelum dihapus (§5.7),
 * - uji isolasi antar-kebun yang otomatis mencakup tabel baru.
 */
import { getTableName } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as skema from "../skema";

export type TabelUsaha = SQLiteTable & {
  id: SQLiteColumn;
  usaha_id: SQLiteColumn;
  dihapus_pada: SQLiteColumn;
  dibuat_oleh: SQLiteColumn;
};

const terdaftar = new Map<string, TabelUsaha>();

export function daftarkanTabelUsaha(...tabel: TabelUsaha[]) {
  for (const t of tabel) terdaftar.set(getTableName(t), t);
}

export function semuaTabelUsaha(): TabelUsaha[] {
  return [...terdaftar.values()];
}

export function tabelUsahaBernama(nama: string): TabelUsaha | undefined {
  return terdaftar.get(nama);
}

daftarkanTabelUsaha(
  skema.unit,
  skema.tahun_usaha,
  skema.siklus,
  skema.kategori,
  skema.sub_kategori,
  skema.satuan,
  skema.bahan,
  skema.jenis_kegiatan,
  skema.pilihan,
  skema.nota,
  skema.hutang,
  skema.aset,
  skema.transaksi,
  skema.lampiran,
  skema.dana_operasional,
  skema.penjualan,
  skema.anggaran_pos,
  skema.anggaran_pos_unit,
  skema.tutup_buku,
  skema.pembayaran_bagi_hasil,
  skema.kegiatan,
  skema.pemakaian_bahan,
);
