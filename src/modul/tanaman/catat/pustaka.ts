/**
 * Perintah pustaka budidaya (rancangan Tahap 5 §4.1, D-4 pustaka = Pemodal, D-21 teks polos; catatan data §4.E).
 *
 * - Tindakan `atur_usaha` (hanya Pemodal; Pengelola membaca), diperiksa di BARIS PERTAMA. Jenis kiriman sendiri:
 *   `pustaka_tambah`, `pustaka_ubah`, `pustaka_hapus`.
 * - Judul unik per kebun tanpa beda huruf besar/kecil dan spasi (dibandingkan dengan halaman hidup di dalam `tkx`).
 * - Isi disimpan sebagai teks polos (paling banyak 20.000 huruf): bagian dalamnya persis seperti diketik, hanya spasi
 *   di awal dan akhir yang dipangkas (`zTeksWajib`); tidak pernah ditafsirkan sebagai HTML
 *   atau Markdown, layar merendernya sebagai teks (D-21).
 * - Tanpa kunci musim (pustaka milik kebun, bukan musim). Riwayat ditulis `A.buat/ubah/hapus`.
 */
import type { z } from "zod";
import * as A from "../../../inti/akses";
import type { HasilCatat, OpsiCatat } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod } from "../../../inti/catat/bersama/form";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { pustaka } from "../skema";
import { SkemaHapusPustaka, SkemaTambahPustaka, SkemaUbahPustaka, type IsianPustaka } from "./skema";
import { PESAN_PUSTAKA_KEMBAR, PESAN_PUSTAKA_TIDAK_ADA } from "./teks";

/** Jenis buku kiriman per perintah. */
export const JENIS_PUSTAKA_TAMBAH = "pustaka_tambah";
export const JENIS_PUSTAKA_UBAH = "pustaka_ubah";
export const JENIS_PUSTAKA_HAPUS = "pustaka_hapus";

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

const rapiJudul = (s: string) => s.trim().replace(/\s+/g, " ");
const bakuJudul = (s: string) => rapiJudul(s).toLocaleLowerCase("id-ID");

/** Menolak judul yang sudah dipakai halaman hidup lain di kebun ini. */
async function periksaJudul(tkx: A.Konteks, judul: string, kecuali?: string): Promise<void> {
  const semua = await A.daftar(tkx, pustaka);
  if (semua.some((p) => p.id !== kecuali && bakuJudul(p.judul) === bakuJudul(judul))) throw new A.GalatData(PESAN_PUSTAKA_KEMBAR);
}

function nilai(n: IsianPustaka) {
  return { judul: rapiJudul(n.judul), isi: n.isi, sumber: n.sumber };
}

function hasil(ids: A.IdKiriman, ulang: boolean): HasilCatat {
  return { id: ids.pustaka ?? "", ids, ulang, peringatan: [] };
}

/** Tambah halaman pustaka. Isian `{judul, isi, sumber?}`. */
export async function tambahPustaka(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai<IsianPustaka>(SkemaTambahPustaka, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_PUSTAKA_TAMBAH);
  if (terdahulu) return hasil(terdahulu, true);
  const v = nilai(n);
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_PUSTAKA_TAMBAH, async (tkx) => {
    await periksaJudul(tkx, v.judul);
    return { pustaka: (await A.buat(tkx, "atur_usaha", pustaka, v)).id };
  });
  return hasil(r.hasil, r.ulang);
}

/** Ubah halaman pustaka. Isian `{id, judul, isi, sumber?}` (formulir lengkap; sumber kosong = dikosongkan). */
export async function ubahPustaka(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai(SkemaUbahPustaka, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_PUSTAKA_UBAH);
  if (terdahulu) return hasil(terdahulu, true);
  const v = nilai(n);
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_PUSTAKA_UBAH, async (tkx) => {
    const lama = await A.ambil(tkx, pustaka, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_PUSTAKA_TIDAK_ADA);
    await periksaJudul(tkx, v.judul, lama.id);
    if (lama.judul !== v.judul || lama.isi !== v.isi || lama.sumber !== v.sumber) await A.ubah(tkx, "atur_usaha", pustaka, lama.id, v);
    return { pustaka: lama.id };
  });
  return hasil(r.hasil, r.ulang);
}

/** Hapus halaman pustaka (hapus lunak). Isian `{id}`; yang sudah terhapus → TidakDitemukan. */
export async function hapusPustaka(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai(SkemaHapusPustaka, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_PUSTAKA_HAPUS);
  if (terdahulu) return hasil(terdahulu, true);
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_PUSTAKA_HAPUS, async (tkx) => {
    const lama = await A.ambil(tkx, pustaka, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_PUSTAKA_TIDAK_ADA);
    await A.hapus(tkx, "atur_usaha", pustaka, lama.id);
    return { pustaka: lama.id };
  });
  return hasil(r.hasil, r.ulang);
}
