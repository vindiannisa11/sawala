/**
 * Pembayaran bagi hasil ke Pengelola (rancangan Tahap 4 §4.3, D-15; kritik bocor W-1, S-7; ATURAN §7 BH-7 catatan).
 * - Tindakan `catat_bagi_hasil` (hanya Pemodal), diperiksa di baris PERTAMA (bocor W-1): Pengelola tidak pernah menerima
 *   kalimat yang memuat sisa bagi hasil.
 * - Hanya untuk musim yang punya tutup buku berlaku. `tanggal_tutup ≤ tanggal ≤ hariIni`. `jumlah_dibayar` bulat > 0 dan
 *   ≤ bulat(sisa), dengan sisa = dibayarkan (BH-7 tersimpan) − Σ pembayaran hidup musim itu, dihitung di dalam `tkx`.
 *   Lunas bila sisa < 1 (BH-4 bisa pecahan). Kelebihan bayar ditolak (uang muka = kasbon pribadi).
 * - Ubah: aturan yang sama tanpa jumlah baris itu sendiri. Hapus: hapus lunak; baris yang sudah dihapus → TidakDitemukan.
 * - Pembayaran tidak terkunci musim (musimnya memang sudah ditutup). Jenis kiriman sendiri per perintah (bocor S-7).
 */
import { and, eq, isNull, ne } from "drizzle-orm";
import * as A from "@/inti/akses";
import { pembayaran_bagi_hasil, siklus, tutup_buku } from "@/inti/skema";
import { bulat } from "@/inti/hitung/bantu";
import { bacaAngkaTutupBuku } from "@/inti/hitung/simpanan";
import { PESAN_BAYAR_LUNAS, PESAN_BAYAR_TANPA_TUTUP } from "@/inti/tampil/laporan/nama";
import { pesanBayarMelebihi } from "@/inti/tampil/laporan/teks";
import type { HasilCatat, OpsiCatat } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { PESAN_BAYAR_SESUDAH_HARI_INI, PESAN_BAYAR_TIDAK_ADA, pesanBayarSebelumTutup } from "../musim/teks";
import { SkemaBayarBagiHasil, SkemaIdBayar, type IsianBayarBagiHasil } from "./skema";

const TINDAKAN: A.Tindakan = "catat_bagi_hasil";
export const JENIS_BAYAR_BAGI_HASIL = "bayar_bagi_hasil";
export const JENIS_UBAH_BAYAR_BAGI_HASIL = "ubah_bayar_bagi_hasil";
export const JENIS_HAPUS_BAYAR_BAGI_HASIL = "hapus_bayar_bagi_hasil";

/** Hasil catat/ubah: id baris dan jumlah yang tersimpan (juga pada kiriman ulang). */
export type HasilBayarBagiHasil = HasilCatat & { jumlah_dibayar: number };

function urai(isian: unknown): IsianBayarBagiHasil {
  const r = SkemaBayarBagiHasil.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

function uraiId(isian: unknown): string {
  const r = SkemaIdBayar.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data.id;
}

/**
 * Sisa bagi hasil musim pada saat ini (D-15), di dalam `tkx`. `kecuali`: id pembayaran yang sedang diubah (jumlahnya
 * tidak dihitung). Melempar TidakDitemukan bila musim bukan milik kebun ini.
 */
async function sisaMusim(tkx: A.Konteks, siklus_id: string, kecuali?: string) {
  const s = await A.ambil(tkx, siklus, siklus_id);
  if (!s) throw new A.TidakDitemukan();
  const [tb] = await A.daftar(tkx, tutup_buku, {
    saring: and(eq(tutup_buku.siklus_id, s.id), isNull(tutup_buku.dibatalkan_pada)),
    batas: 1,
  });
  if (!tb) throw new A.GalatData(PESAN_BAYAR_TANPA_TUTUP);
  const dibayarkan = bacaAngkaTutupBuku(tb.angka).bagi_hasil.dibayarkan ?? 0;
  const lain = await A.daftar(tkx, pembayaran_bagi_hasil, {
    saring: and(eq(pembayaran_bagi_hasil.siklus_id, s.id), kecuali ? ne(pembayaran_bagi_hasil.id, kecuali) : undefined),
  });
  const dibayar = lain.reduce((a, b) => a + b.jumlah_dibayar, 0);
  return { tanggal_tutup: tb.tanggal_tutup, dibayarkan, sisa: dibayarkan - dibayar };
}

async function periksaBayar(tkx: A.Konteks, n: IsianBayarBagiHasil, hariIni: string, kecuali?: string): Promise<void> {
  const m = await sisaMusim(tkx, n.siklus_id, kecuali);
  if (n.tanggal < m.tanggal_tutup) throw new A.GalatData(pesanBayarSebelumTutup(m.tanggal_tutup));
  if (n.tanggal > hariIni) throw new A.GalatData(PESAN_BAYAR_SESUDAH_HARI_INI);
  if (m.sisa < 1) throw new A.GalatData(m.dibayarkan < 1 ? PESAN_BAYAR_TIDAK_ADA : PESAN_BAYAR_LUNAS);
  if (n.jumlah_dibayar > bulat(m.sisa)) throw new A.GalatData(pesanBayarMelebihi(m.sisa));
}

function isi(n: IsianBayarBagiHasil) {
  return { siklus_id: n.siklus_id, tanggal: n.tanggal, jumlah_dibayar: n.jumlah_dibayar, catatan: n.catatan };
}

async function jumlahTersimpan(kx: A.Konteks, id: string, cadangan: number): Promise<number> {
  const b = await A.ambil(kx, pembayaran_bagi_hasil, id, { termasukTerhapus: true });
  return b?.jumlah_dibayar ?? cadangan;
}

/** Catat pembayaran bagi hasil satu musim. Isian: `{siklus_id, tanggal, jumlah_dibayar, catatan?}`. */
export async function catatPembayaranBagiHasil(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilBayarBagiHasil> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(isian);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_BAYAR_BAGI_HASIL, async (tkx) => {
    await periksaBayar(tkx, n, opsi.hariIni);
    const b = await A.buat(tkx, TINDAKAN, pembayaran_bagi_hasil, isi(n));
    return { pembayaran_bagi_hasil: b.id };
  });
  const id = hasil.pembayaran_bagi_hasil;
  return { id, ids: hasil, ulang, peringatan: [], jumlah_dibayar: ulang ? await jumlahTersimpan(kx, id, n.jumlah_dibayar) : n.jumlah_dibayar };
}

/**
 * Ubah pembayaran. Isian: `{id, …}`; kolom yang tidak dikirim tetap seperti semula. Batas sisa dihitung tanpa baris itu
 * sendiri; musim boleh dipindah ke musim ditutup lain dengan aturan yang sama.
 */
export async function ubahPembayaranBagiHasil(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilBayarBagiHasil> {
  A.wajibBoleh(kx, TINDAKAN);
  const id = uraiId(isian);
  const lama = await A.ambil(kx, pembayaran_bagi_hasil, id);
  if (!lama) throw new A.TidakDitemukan();
  const n = urai({
    siklus_id: lama.siklus_id,
    tanggal: lama.tanggal,
    jumlah_dibayar: lama.jumlah_dibayar,
    catatan: lama.catatan,
    ...(isian as object),
  });
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_UBAH_BAYAR_BAGI_HASIL, async (tkx) => {
    await periksaBayar(tkx, n, opsi.hariIni, id);
    await A.ubah(tkx, TINDAKAN, pembayaran_bagi_hasil, id, isi(n));
    return { pembayaran_bagi_hasil: id };
  });
  return { id: hasil.pembayaran_bagi_hasil, ids: hasil, ulang, peringatan: [], jumlah_dibayar: await jumlahTersimpan(kx, id, n.jumlah_dibayar) };
}

/** Hapus pembayaran (hapus lunak). Isian: `{id}`. Baris yang sudah dihapus (kunci lain) → TidakDitemukan. */
export async function hapusPembayaranBagiHasil(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const id = uraiId(isian);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_HAPUS_BAYAR_BAGI_HASIL, async (tkx) => {
    await A.hapus(tkx, TINDAKAN, pembayaran_bagi_hasil, id);
    return { pembayaran_bagi_hasil: id };
  });
  return { id: hasil.pembayaran_bagi_hasil, ids: hasil, ulang, peringatan: [] };
}
