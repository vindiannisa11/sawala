/**
 * Bacaan basis data Buku › Aset (rancangan Tahap 4 §5.4; keputusan kritik: ux W-5, bocor S-3). Sisi server saja
 * (`server-only`), milik slice B; TIDAK diekspor ulang oleh `laporan/index.ts`: halaman Aset mengimpornya langsung.
 *
 * - K-9: hanya `A.daftar(kx, aset)` dan `A.daftarTransaksiTerlihat` (tidak ada kueri mentah).
 * - Penonton yang halamannya tertutup (tanpa N) mendapat `{}`: tidak ada kueri yang berjalan untuknya (bocor S-3).
 * - Transaksi tertaut per aset lewat saringan `aset_id`, sehingga setiap baris sudah lolos `A.transaksiTerlihat`
 *   (Kas Pemodal tersembunyi bagi Pengelola tanpa T).
 * - Catatan aset dan panel "belum terkait" (saringan `aset_kosong`, sama dengan L-10) hanya untuk Pemodal.
 */
import "server-only";
import * as A from "@/inti/akses";
import { aset } from "@/inti/skema";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman, bolehLaporan } from "./gerbang";
import type { BarisTransaksiMuatAset, MasukanAset } from "./aset";

/** Paling banyak baris per kueri (batas per_halaman daftarTransaksiTerlihat). */
const BATAS = 500;

function keBaris(kx: A.Konteks, t: A.BarisTransaksi): BarisTransaksiMuatAset {
  return {
    id: t.id,
    no_bukti: t.no_bukti,
    tanggal: t.tanggal,
    uraian: t.uraian,
    sub_kategori_id: t.sub_kategori_id,
    jumlah: t.jumlah,
    kuantitas: t.kuantitas,
    harga_satuan: t.harga_satuan,
    milik_sendiri: t.dibuat_oleh === kx.pengguna.id,
  };
}

export async function muatAset(kx: A.Konteks): Promise<MasukanAset> {
  const p = penontonDari(kx);
  if (!bolehHalaman(p, "aset")) return {};
  const semua = await A.daftar(kx, aset);
  const transaksi: Record<string, BarisTransaksiMuatAset[]> = {};
  for (const a of semua) {
    const h = await A.daftarTransaksiTerlihat(kx, { aset_id: a.id, per_halaman: BATAS });
    transaksi[a.id] = h.baris.map((t) => keBaris(kx, t));
  }
  const m: MasukanAset = { transaksi };
  if (bolehLaporan(p, "aset.catatan")) m.catatan = Object.fromEntries(semua.map((a) => [a.id, a.catatan ?? null]));
  if (bolehLaporan(p, "aset.belum_terkait")) {
    const h = await A.daftarTransaksiTerlihat(kx, { aset_kosong: true, per_halaman: BATAS });
    m.belum_terkait = h.baris.map((t) => keBaris(kx, t));
  }
  return m;
}
