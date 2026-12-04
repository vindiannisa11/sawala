/**
 * Kiriman dana operasional (Tahap 2 S12; RANCANGAN §5.4, ATURAN DO-1..DO-5).
 * - Tindakan `kelola_dana_hutang` (hanya Pemodal).
 * - Tidak pernah terkunci musim (kiriman tidak punya musim; alur U-3). Aturan entri sendiri tetap lewat syaratEntri.
 * - Peringatan (tidak menghalangi): W-TGL, W-GANDA-DANA (kiriman lain dengan tanggal dan jumlah yang sama).
 * - Setiap tulis lewat `sekaliKirim`: kunci yang sama dikirim dua kali hanya menulis sekali.
 * - Bahan peringatan dikumpulkan SEBELUM sekaliKirim dengan konteks luar; di dalam kerja hanya `tkx`.
 */
import { and, eq, ne } from "drizzle-orm";
import * as A from "@/inti/akses";
import { dana_operasional } from "@/inti/skema";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { KONTEKS_KUNCI_KOSONG } from "../bersama/kunci-musim";
import { gabungPeringatan, peringatanTanggal } from "../bersama/peringatan";
import { syaratEntri } from "../bersama/syarat";
import { SkemaDana, type IsianDana } from "./skema";

const TINDAKAN: A.Tindakan = "kelola_dana_hutang";
/** Jenis buku kiriman (sama untuk catat dan ubah, §3.2). */
export const JENIS_KIRIM_DANA = "dana";
export const JENIS_HAPUS_DANA = "hapus_dana";

export type BarisDana = typeof dana_operasional.$inferSelect;
/** Opsi hapus: `kunci` dari lembar konfirmasi (wajib di Server Action). */
export type OpsiHapusDana = { kunci?: string };
export type HasilHapusDana = { id: string; ulang: boolean };

const PESAN_GANDA_DANA = "Mungkin kiriman ganda: sudah ada kiriman dana dengan tanggal dan jumlah yang sama.";

function urai(isian: unknown): IsianDana {
  const r = SkemaDana.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

async function sudahTerkirim(kx: A.Konteks, kunci: string | undefined): Promise<boolean> {
  return kunci ? (await A.hasilKiriman(kx, kunci)) !== null : false;
}

/** W-GANDA-DANA: kiriman hidup lain dengan tanggal dan jumlah yang sama. */
async function adaKirimanSerupa(kx: A.Konteks, n: IsianDana, kecuali?: string): Promise<boolean> {
  const ada = await A.daftar(kx, dana_operasional, {
    saring: and(eq(dana_operasional.tanggal, n.tanggal), eq(dana_operasional.jumlah, n.jumlah), kecuali ? ne(dana_operasional.id, kecuali) : undefined),
    batas: 1,
  });
  return ada.length > 0;
}

/** `tanggalLama`: pada perubahan, W-TGL hanya bila tanggalnya ikut diubah. */
function peringatanDana(n: IsianDana, hariIni: string, ganda: boolean, tanggalLama?: string): Peringatan[] {
  return gabungPeringatan(
    n.tanggal === tanggalLama ? [] : peringatanTanggal(n.tanggal, hariIni),
    ganda ? [{ kode: "W-GANDA-DANA", pesan: PESAN_GANDA_DANA }] : [],
  );
}

/** Kirim dana operasional baru (Buku › Dana operasional › Kirim dana). */
export async function kirimDana(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(isian);
  const ulangan = await sudahTerkirim(kx, opsi.kunci);
  const ganda = !ulangan && !opsi.tanpaPeringatan ? await adaKirimanSerupa(kx, n) : false;
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_DANA, async (tkx) => {
    const b = await A.buat(tkx, TINDAKAN, dana_operasional, n);
    return { dana_operasional: b.id };
  });
  return { id: hasil.dana_operasional, ids: hasil, ulang, peringatan: ulang ? [] : peringatanDana(n, opsi.hariIni, ganda) };
}

/**
 * Mengubah kiriman. Kolom yang tidak dikirim tetap seperti semula; kolom yang dikirim kosong menjadi kosong.
 */
export async function ubahDana(kx: A.Konteks, id: string, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const lama = await A.ambil(kx, dana_operasional, id);
  if (!lama) throw new A.TidakDitemukan();
  const n = urai({ tanggal: lama.tanggal, jumlah: lama.jumlah, uraian: lama.uraian, catatan: lama.catatan, ...(isian as object) });
  const ulangan = await sudahTerkirim(kx, opsi.kunci);
  const ganda = !ulangan && !opsi.tanpaPeringatan ? await adaKirimanSerupa(kx, n, id) : false;
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_DANA, async (tkx) => {
    await A.ubah(tkx, TINDAKAN, dana_operasional, id, n, { syarat: syaratEntri(tkx, "dana_operasional", KONTEKS_KUNCI_KOSONG) });
    return { dana_operasional: id };
  });
  return { id: hasil.dana_operasional, ids: hasil, ulang, peringatan: ulang ? [] : peringatanDana(n, opsi.hariIni, ganda, lama.tanggal) };
}

/** Menghapus kiriman (hapus lunak; "Batalkan kiriman terakhir" juga memakai ini). */
export async function hapusDana(kx: A.Konteks, id: string, opsi: OpsiHapusDana = {}): Promise<HasilHapusDana> {
  A.wajibBoleh(kx, TINDAKAN);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_HAPUS_DANA, async (tkx) => {
    await A.hapus(tkx, TINDAKAN, dana_operasional, id, { syarat: syaratEntri(tkx, "dana_operasional", KONTEKS_KUNCI_KOSONG) });
    return { dana_operasional: id };
  });
  return { id: hasil.dana_operasional, ulang };
}
