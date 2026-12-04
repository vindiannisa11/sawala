/**
 * Isian awal "Catat upahnya" dari sebuah kegiatan (RANCANGAN §7.2; rancangan Tahap 2 §3.4; alur S2 → S3).
 *
 * Semua dari data, tanpa nama (C8):
 * - sub kategori = `jenis_kegiatan.sub_kategori_upah_id` (bila masih aktif);
 * - satuan = satuan aktif pertama bertanda HOK (urutan);
 * - banyaknya = Orang-HOK kegiatan (TK-1, `orangHok`); harga = `pengaturan.upah_per_hok`;
 * - lahan dan tanggal = milik kegiatan; musim = musim berjalan bila terbuka dan tidak ditutup, selain itu Umum
 *   (Kritik 5).
 * Tidak ada kolom kaitan ke kegiatan: hasilnya hanya isian awal formulir belanja (L3, `?upah=`).
 */
import { and, asc, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { kegiatan, jenis_kegiatan, sub_kategori, kategori, satuan, siklus } from "@/inti/skema";
import { orangHok } from "@/inti/hitung/indeks";
import type { Tanggal } from "@/inti/hitung/jenis";
import { alasanTerkunci, muatKonteksKunci } from "../bersama/kunci-musim";

export type IsianUpah = {
  kegiatan_id: string;
  tanggal: Tanggal;
  sub_kategori_id: string | null;
  satuan_id: string | null;
  /** Orang-HOK kegiatan; null bila jumlah pekerja kosong atau 0. */
  kuantitas: number | null;
  harga_satuan: number;
  /** round(kuantitas × harga); null bila kuantitas kosong. */
  jumlah: number | null;
  lingkup_unit: "unit" | "umum";
  unit_id: string | null;
  siklus_id: string | null;
  uraian: string | null;
  status: "lunas";
  sumber_dana: "dana_operasional";
};

/** Isian awal formulir belanja untuk upah kegiatan `kegiatan_id`. Melempar TidakDitemukan bila kegiatan tidak ada. */
export async function isianUpah(kx: A.Konteks, kegiatan_id: string): Promise<IsianUpah> {
  const k = await A.ambil(kx, kegiatan, kegiatan_id);
  if (!k) throw new A.TidakDitemukan();
  const jk = k.jenis_kegiatan_id ? await A.ambil(kx, jenis_kegiatan, k.jenis_kegiatan_id) : null;

  let subId: string | null = null;
  if (jk?.sub_kategori_upah_id) {
    const sub = await A.ambil(kx, sub_kategori, jk.sub_kategori_upah_id);
    const kat = sub ? await A.ambil(kx, kategori, sub.kategori_id) : null;
    if (sub?.aktif && kat?.aktif) subId = sub.id;
  }

  const [hok] = await A.daftar(kx, satuan, {
    saring: and(eq(satuan.tanda_hok, true), eq(satuan.aktif, true)),
    urut: [asc(satuan.urutan), asc(satuan.nama)],
    batas: 1,
  });

  let musim: string | null = null;
  const berjalan = kx.pengaturan.siklus_berjalan_id;
  if (berjalan) {
    const s = await A.ambil(kx, siklus, berjalan);
    if (s && s.status === "terbuka" && !alasanTerkunci("transaksi", { siklus_id: s.id }, await muatKonteksKunci(kx))) musim = s.id;
  }

  const kuantitas = orangHok(k);
  const harga = kx.pengaturan.upah_per_hok;
  return {
    kegiatan_id: k.id,
    tanggal: k.tanggal,
    sub_kategori_id: subId,
    satuan_id: hok?.id ?? null,
    kuantitas,
    harga_satuan: harga,
    jumlah: kuantitas == null ? null : Math.round(kuantitas * harga),
    lingkup_unit: k.unit_id ? "unit" : "umum",
    unit_id: k.unit_id,
    siklus_id: musim,
    uraian: jk ? `Upah ${jk.nama}` : (k.uraian ?? null),
    status: "lunas",
    sumber_dana: "dana_operasional",
  };
}
