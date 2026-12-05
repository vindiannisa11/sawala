/**
 * Daftar tabel milik usaha. Inti mendaftarkan tabelnya sendiri; modul mendaftarkan tabelnya lewat
 * `daftarkanTabelUsaha` (inti tidak pernah mengimpor modul). Daftar ini dipakai untuk:
 * - memeriksa apakah sebuah baris induk sudah dipakai sebelum dihapus (§5.7),
 * - uji isolasi antar-kebun yang otomatis mencakup tabel baru.
 */
import { getTableName } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as skema from "../skema";
import type { Tindakan } from "./izin";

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

/**
 * Tindakan yang sah untuk satu verba pada satu tabel modul (rancangan Tahap 5 D-6; kritik bocor W-1). Untuk `ubah`,
 * selain larik tindakan, boleh peta tindakan → daftar kolom yang boleh diubah (atau "semua"); kolom di luar daftar
 * ditolak. Inti tidak mengenal tabel modul: peta ini dinyatakan modul lewat `Modul.tindakanTabel` dan didaftarkan
 * `daftarkanModul`. Tabel yang tidak terdaftar di sini (semua tabel inti) tidak diperiksa (hanya `wajibBoleh`).
 */
export type AturanUbahTabel = readonly Tindakan[] | Readonly<Partial<Record<Tindakan, readonly string[] | "semua">>>;
export type AturanTindakanTabel = {
  readonly buat: readonly Tindakan[];
  readonly ubah: AturanUbahTabel;
  readonly hapus: readonly Tindakan[];
};

const aturanTindakan = new Map<string, AturanTindakanTabel>();

/** Mendaftarkan peta tindakan per tabel. Nama tabel harus sudah terdaftar sebagai tabel usaha (salah ketik = galat). */
export function daftarkanTindakanTabel(peta: Readonly<Record<string, AturanTindakanTabel>>) {
  for (const [nama, aturan] of Object.entries(peta)) {
    if (!terdaftar.has(nama)) throw new Error(`Peta tindakan menyebut tabel yang tidak terdaftar: ${nama}`);
    aturanTindakan.set(nama, aturan);
  }
}

/** Aturan tindakan sebuah tabel, atau undefined bila tabel itu tidak dibatasi peta. */
export function aturanTindakanTabel(nama: string): AturanTindakanTabel | undefined {
  return aturanTindakan.get(nama);
}

/**
 * Apakah `tindakan` boleh menjalankan `verba` pada tabel bernama `nama`. Untuk `ubah`, `kolom` = kunci isian yang akan
 * ditulis (sesudah kolom sistem dan kolom asing dibuang). Tabel tanpa aturan: selalu true.
 */
export function tindakanTabelSah(nama: string, verba: "buat" | "ubah" | "hapus", tindakan: Tindakan, kolom: readonly string[] = []): boolean {
  const aturan = aturanTindakan.get(nama);
  if (!aturan) return true;
  if (verba !== "ubah") return aturan[verba].includes(tindakan);
  const ubah = aturan.ubah;
  if (Array.isArray(ubah)) return (ubah as readonly Tindakan[]).includes(tindakan);
  const izin = (ubah as Readonly<Partial<Record<Tindakan, readonly string[] | "semua">>>)[tindakan];
  if (izin === undefined) return false;
  if (izin === "semua") return true;
  return kolom.every((k) => izin.includes(k));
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
