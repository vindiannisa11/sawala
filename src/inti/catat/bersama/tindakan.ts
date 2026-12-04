/**
 * Tindakan sebuah transaksi diturunkan dari isinya (rancangan Tahap 2 §3.3), bukan dari formulir yang dipakai:
 * - status cicilan_hutang → kelola_dana_hutang;
 * - selain itu sumber Kas Pemodal → catat_kas_pemodal;
 * - selain itu sub kategori berjenis piutang_pengelola → catat_belanja_pribadi;
 * - selain itu → catat_belanja_dana_operasional.
 * Pada perubahan, Tindakan baris lama DAN nilai barunya harus sama-sama boleh (`tindakanUbahTransaksi`), sehingga
 * Pengelola tidak bisa memindahkan baris ke Kas Pemodal.
 */
import * as A from "@/inti/akses";
import type { JenisAkuntansi } from "@/inti/skema";

export type IsiTindakan = { status?: string | null; sumber_dana?: string | null };

export function tindakanTransaksi(t: IsiTindakan, sub: { jenis: JenisAkuntansi } | null | undefined): A.Tindakan {
  if (t.status === "cicilan_hutang") return "kelola_dana_hutang";
  if (t.sumber_dana === "kas_pemodal") return "catat_kas_pemodal";
  if (sub?.jenis === "piutang_pengelola") return "catat_belanja_pribadi";
  return "catat_belanja_dana_operasional";
}

/**
 * Memeriksa Tindakan baris lama dan nilai baru; melempar AksesDitolak bila salah satunya tidak boleh.
 * Mengembalikan Tindakan nilai baru (dipakai untuk A.ubah).
 */
export function tindakanUbahTransaksi(
  kx: A.Konteks,
  lama: { isi: IsiTindakan; sub: { jenis: JenisAkuntansi } | null | undefined },
  baru: { isi: IsiTindakan; sub: { jenis: JenisAkuntansi } | null | undefined },
): A.Tindakan {
  const tLama = tindakanTransaksi(lama.isi, lama.sub);
  const tBaru = tindakanTransaksi(baru.isi, baru.sub);
  A.wajibBoleh(kx, tLama);
  A.wajibBoleh(kx, tBaru);
  return tBaru;
}
