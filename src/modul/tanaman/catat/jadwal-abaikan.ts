/**
 * Perintah "Tidak dikerjakan" dan Batalkan pada daftar Terlewat Jadwal (rancangan Tahap 6 D-27, §4 baris
 * `abaikanJadwal`/`batalAbaikanJadwal`; tabel modul `jadwal_abaikan`, jenis bermusim).
 *
 * - `abaikanJadwal({siklus_id, timeline_id, unit_id, alasan?})` (Tindakan `catat_kegiatan`, kiriman `jadwal_abaikan`):
 *   menandai pasangan (baris timeline, lahan) sebagai tidak dikerjakan, sehingga hilang dari Terlewat (TL-11b).
 *   Syarat, semuanya dibaca segar di dalam `tkx`: musim milik kebun ini, bukan persiapan, tidak terkunci (D-7); baris
 *   timeline hidup kebun ini DAN milik musim itu; lahan milik kebun ini dan ikut musim itu (baris tanam hidup memuatnya,
 *   atau musim belum punya baris tanam dan lahan aktif); pasangan itu belum ditandai.
 * - `batalAbaikanJadwal({id})` (Tindakan `catat_kegiatan`, kiriman `jadwal_abaikan_batal`): hapus lunak baris itu; musim
 *   baris tidak terkunci. Pasangan yang sama boleh ditandai lagi (indeks unik hanya baris hidup).
 *
 * Urutan: `A.wajibBoleh` → zod `.strict()` → `kirimanTerdahulu` → `A.sekaliKirim`. Riwayat ditulis `A.buat/hapus`.
 * Id kebun lain ditolak lapisan akses (tidak ada / TidakDitemukan), tanpa baris, riwayat, atau buku kiriman.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import * as A from "../../../inti/akses";
import { unit } from "../../../inti/skema";
import type { HasilCatat, OpsiCatat } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod, zIdWajib, zTeks } from "../../../inti/catat/bersama/form";
import { muatKonteksKunci } from "../../../inti/catat/bersama/kunci-musim";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { jadwal_abaikan, timeline } from "../skema";
import { lahanIkutTulis } from "../layar/rujukan";
import { musimUntukTulis, syaratBermusim } from "./tanam";

export const JENIS_JADWAL_ABAIKAN = "jadwal_abaikan";
export const JENIS_JADWAL_ABAIKAN_BATAL = "jadwal_abaikan_batal";

/** Panjang alasan paling banyak (catatan singkat, bukan isi tanaman). */
export const PANJANG_ALASAN_ABAIKAN = 200;

export const PESAN_ABAIKAN_PERSIAPAN = "Musim persiapan tidak punya jadwal tanam.";
export const PESAN_ABAIKAN_BARIS = "Baris jadwal ini tidak ada di musim itu.";
export const PESAN_ABAIKAN_LAHAN = "Lahan ini tidak ikut musim itu.";
export const PESAN_ABAIKAN_SUDAH = "Jadwal ini sudah ditandai tidak dikerjakan.";
export const PESAN_ABAIKAN_TIDAK_ADA = "Tanda tidak dikerjakan ini sudah tidak ada.";

export const SkemaAbaikanJadwal = z
  .object({
    siklus_id: zIdWajib("musim"),
    timeline_id: zIdWajib("baris jadwal"),
    unit_id: zIdWajib("lahan"),
    alasan: zTeks("Alasan", PANJANG_ALASAN_ABAIKAN),
  })
  .strict();

export const SkemaBatalAbaikanJadwal = z.object({ id: zIdWajib("tanda tidak dikerjakan") }).strict();

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

function hasilDari(ids: A.IdKiriman, utama: string, ulang: boolean): HasilCatat {
  return { id: ids[utama] ?? "", ids, ulang, peringatan: [] };
}

/** Menandai pasangan (baris timeline, lahan) sebagai tidak dikerjakan. */
export async function abaikanJadwal(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "catat_kegiatan");
  const n = urai(SkemaAbaikanJadwal, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_JADWAL_ABAIKAN);
  if (terdahulu) return hasilDari(terdahulu, "jadwal_abaikan", true);

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_JADWAL_ABAIKAN, async (tkx) => {
    const { s } = await musimUntukTulis(tkx, n.siklus_id, PESAN_ABAIKAN_PERSIAPAN);
    const t = await A.ambil(tkx, timeline, n.timeline_id);
    if (!t || t.siklus_id !== s.id) throw new A.GalatData(PESAN_ABAIKAN_BARIS);
    const u = await A.ambil(tkx, unit, n.unit_id);
    if (!u) throw new A.GalatData(PESAN_ABAIKAN_LAHAN);
    const ikut = await lahanIkutTulis(tkx, s.id);
    if (ikut ? !ikut.has(u.id) : !u.aktif) throw new A.GalatData(PESAN_ABAIKAN_LAHAN);
    const ada = await A.daftar(tkx, jadwal_abaikan, {
      saring: and(eq(jadwal_abaikan.timeline_id, t.id), eq(jadwal_abaikan.unit_id, u.id)),
    });
    if (ada.length > 0) throw new A.GalatData(PESAN_ABAIKAN_SUDAH);
    const baris = await A.buat(tkx, "catat_kegiatan", jadwal_abaikan, {
      siklus_id: s.id,
      timeline_id: t.id,
      unit_id: u.id,
      alasan: n.alasan,
    });
    return { jadwal_abaikan: baris.id };
  });
  return hasilDari(hasil, "jadwal_abaikan", ulang);
}

/** Membatalkan tanda tidak dikerjakan (hapus lunak). */
export async function batalAbaikanJadwal(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "catat_kegiatan");
  const n = urai(SkemaBatalAbaikanJadwal, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_JADWAL_ABAIKAN_BATAL);
  if (terdahulu) return hasilDari(terdahulu, "jadwal_abaikan", true);

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_JADWAL_ABAIKAN_BATAL, async (tkx) => {
    const lama = await A.ambil(tkx, jadwal_abaikan, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_ABAIKAN_TIDAK_ADA);
    const ctx = await muatKonteksKunci(tkx);
    await A.hapus(tkx, "catat_kegiatan", jadwal_abaikan, lama.id, { syarat: syaratBermusim(ctx) });
    return { jadwal_abaikan: lama.id };
  });
  return hasilDari(hasil, "jadwal_abaikan", ulang);
}
