/**
 * Perintah fase tanam per musim (rancangan Tahap 5 §4.1, D-7, D-16; catatan data §4.C; keputusan kritik bocor S-5,
 * cocok S-9).
 *
 * - Tindakan `atur_usaha` (hanya Pemodal), diperiksa di BARIS PERTAMA. Jenis kiriman sendiri per perintah:
 *   `fase_tambah`, `fase_ubah`, `fase_hapus`, `fase_urut`, `fase_salin`.
 * - Aturan himpunan fase satu musim (fungsi murni `periksaFase`, juga dipakai Salin):
 *   - nama unik dalam musim (tanpa beda huruf besar/kecil dan spasi);
 *   - paling banyak satu fase bertanda panen (PL-4 mengambil yang pertama) dan satu penanda keluar rambut (D-16);
 *   - fase panen tidak sekaligus penanda keluar rambut;
 *   - dua fase nonpanen tidak boleh mulai di HST yang sama (PL-4 menjadi ambigu).
 *   Fase bertanda panen selalu disimpan tanpa HST mulai (mengikuti umur panen, PL-3) dengan peringatan W-FASE-PANEN-HST.
 * - Hapus fase yang dipakai baris timeline ditolak dengan banyaknya baris; `A.hapus` memeriksa rujukan lagi.
 * - Salin dari musim lain atau templat hanya ke musim tanpa fase; sumber yang tidak ditemukan → TidakDitemukan, sumber
 *   tanpa fase → GalatData (bocor S-5), sebelum apa pun ditulis. Musim sumber boleh sudah ditutup.
 * - Musim persiapan dan musim terkunci (D-7) ditolak untuk semua peran.
 * - Peringatan (tetap tersimpan): fase nonpanen yang mulai tidak sebelum umur panen awal efektif (tidak pernah tampil
 *   di PL-4); musim punya fase tetapi tanpa fase bertanda panen.
 */
import { asc, eq } from "drizzle-orm";
import type { z } from "zod";
import * as A from "../../../inti/akses";
import { siklus } from "../../../inti/skema";
import type { HasilCatat, OpsiCatat, Peringatan } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod } from "../../../inti/catat/bersama/form";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { fase_tanam, templat_fase, templat_timeline, timeline } from "../skema";
import { muatDataTanaman } from "../hitung/muat";
import { umurPanen } from "../hitung/pantau";
import {
  SkemaHapusFase,
  SkemaSalinFase,
  SkemaTambahFase,
  SkemaUbahFase,
  SkemaUrutkanFase,
  type IsianSalin,
  type IsianTambahFase,
  type IsianUbahFase,
  type IsianUrutkanFase,
} from "./skema";
import { PESAN_MUSIM_TIDAK_ADA, musimUntukTulis, syaratBermusim } from "./tanam";
import {
  PERINGATAN_FASE_PANEN_HST,
  PERINGATAN_FASE_TANPA_PANEN,
  PESAN_FASE_KEMBAR,
  PESAN_FASE_PANEN_RAMBUT,
  PESAN_FASE_SUDAH_ADA,
  PESAN_FASE_TIDAK_ADA,
  PESAN_PERSIAPAN_FASE,
  PESAN_SUMBER_TANPA_FASE,
  PESAN_TEMPLAT_TANPA_FASE,
  PESAN_URUT_FASE_BERUBAH,
  peringatanFaseLewatPanen,
  pesanFaseDipakai,
  pesanFaseHstSama,
  pesanFasePanenDipakai,
  pesanFasePanenKedua,
  pesanFaseRambutKedua,
} from "./teks";

/** Jenis buku kiriman per perintah. */
export const JENIS_FASE_TAMBAH = "fase_tambah";
export const JENIS_FASE_UBAH = "fase_ubah";
export const JENIS_FASE_HAPUS = "fase_hapus";
export const JENIS_FASE_URUT = "fase_urut";
export const JENIS_FASE_SALIN = "fase_salin";

type BarisFase = typeof fase_tanam.$inferSelect;

/** Nilai fase yang diperiksa dan disimpan (tanpa musim dan urutan). */
export type NilaiFase = { nama: string; hst_mulai: number | null; tanda_panen: boolean; tanda_rambut: boolean };

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/** Nama disimpan dipangkas dengan spasi berulang dirapatkan; pembanding kembar tanpa beda huruf besar/kecil. */
const rapiNama = (s: string) => s.trim().replace(/\s+/g, " ");
const bakuNama = (s: string) => rapiNama(s).toLocaleLowerCase("id-ID");

/** Fase panen disimpan tanpa HST mulai; `dikosongkan` bila isian membawa HST untuk fase panen. */
export function normalkanFase(n: NilaiFase): { nilai: NilaiFase; dikosongkan: boolean } {
  const dikosongkan = n.tanda_panen && n.hst_mulai != null;
  return {
    nilai: { nama: rapiNama(n.nama), hst_mulai: n.tanda_panen ? null : n.hst_mulai, tanda_panen: n.tanda_panen, tanda_rambut: n.tanda_rambut },
    dikosongkan,
  };
}

/**
 * Aturan himpunan fase satu musim: `baru` terhadap fase `lain` di musim yang sama (tanpa dirinya sendiri). Mengembalikan
 * pesan galat atau null. Fungsi murni; `baru` sudah dinormalkan.
 */
export function periksaFase(baru: NilaiFase, lain: readonly NilaiFase[]): string | null {
  if (baru.tanda_panen && baru.tanda_rambut) return PESAN_FASE_PANEN_RAMBUT;
  if (lain.some((f) => bakuNama(f.nama) === bakuNama(baru.nama))) return PESAN_FASE_KEMBAR;
  if (baru.tanda_panen) {
    const ada = lain.find((f) => f.tanda_panen);
    if (ada) return pesanFasePanenKedua(ada.nama);
  }
  if (baru.tanda_rambut) {
    const ada = lain.find((f) => f.tanda_rambut);
    if (ada) return pesanFaseRambutKedua(ada.nama);
  }
  if (!baru.tanda_panen && baru.hst_mulai != null) {
    const ada = lain.find((f) => !f.tanda_panen && f.hst_mulai === baru.hst_mulai);
    if (ada) return pesanFaseHstSama(ada.nama, baru.hst_mulai);
  }
  return null;
}

/** Fase hidup satu musim menurut urutan tampil (urutan, lalu waktu dibuat). */
async function faseMusim(tkx: A.Konteks, siklus_id: string): Promise<BarisFase[]> {
  return A.daftar(tkx, fase_tanam, { saring: eq(fase_tanam.siklus_id, siklus_id), urut: [asc(fase_tanam.urutan), asc(fase_tanam.dibuat_pada)] });
}

/** Peringatan sesudah menulis (dibaca di `tkx`): fase lewat umur panen awal efektif, musim tanpa fase panen. */
async function peringatanFase(tkx: A.Konteks, siklus_id: string, ditulis: readonly NilaiFase[]): Promise<Peringatan[]> {
  const out: Peringatan[] = [];
  const d = await muatDataTanaman(tkx);
  const awal = umurPanen(d, siklus_id, false).awal;
  if (awal != null) {
    for (const f of ditulis) {
      if (!f.tanda_panen && f.hst_mulai != null && f.hst_mulai >= awal) {
        out.push({ kode: "W-FASE-LEWAT-PANEN", pesan: peringatanFaseLewatPanen(f.nama, f.hst_mulai, awal) });
      }
    }
  }
  const fase = d.fase_tanam.filter((f) => f.siklus_id === siklus_id);
  if (fase.length > 0 && !fase.some((f) => f.tanda_panen)) out.push({ kode: "W-FASE-TANPA-PANEN", pesan: PERINGATAN_FASE_TANPA_PANEN });
  return out;
}

function hasil(ids: A.IdKiriman, ulang: boolean, peringatan: Peringatan[]): HasilCatat {
  return { id: ids.fase_tanam ?? ids.siklus ?? "", ids, ulang, peringatan: ulang ? [] : peringatan };
}

/** Tambah fase ke musim produksi. Isian `{siklus_id, nama, hst_mulai?, tanda_panen, tanda_rambut, urutan?}`. */
export async function tambahFase(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai<IsianTambahFase>(SkemaTambahFase, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_FASE_TAMBAH);
  if (terdahulu) return hasil(terdahulu, true, []);
  const { nilai, dikosongkan } = normalkanFase(n);

  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_FASE_TAMBAH, async (tkx) => {
    const { s } = await musimUntukTulis(tkx, n.siklus_id, PESAN_PERSIAPAN_FASE);
    const lain = await faseMusim(tkx, s.id);
    const galat = periksaFase(nilai, lain);
    if (galat) throw new A.GalatData(galat);
    const urutan = n.urutan ?? lain.reduce((m, f) => Math.max(m, f.urutan), 0) + 1;
    const baru = await A.buat(tkx, "atur_usaha", fase_tanam, { ...nilai, siklus_id: s.id, urutan });
    peringatan = [...(dikosongkan ? [{ kode: "W-FASE-PANEN-HST", pesan: PERINGATAN_FASE_PANEN_HST }] : []), ...(await peringatanFase(tkx, s.id, [nilai]))];
    return { fase_tanam: baru.id, siklus: s.id };
  });
  return hasil(r.hasil, r.ulang, peringatan);
}

/** Ubah fase (musimnya tetap). Isian `{id, nama, hst_mulai?, tanda_panen, tanda_rambut, urutan?}`. */
export async function ubahFase(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai<IsianUbahFase>(SkemaUbahFase, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_FASE_UBAH);
  if (terdahulu) return hasil(terdahulu, true, []);
  const { nilai, dikosongkan } = normalkanFase(n);

  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_FASE_UBAH, async (tkx) => {
    const lama = await A.ambil(tkx, fase_tanam, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_FASE_TIDAK_ADA);
    const { s, ctx } = await musimUntukTulis(tkx, lama.siklus_id, PESAN_PERSIAPAN_FASE);
    const lain = (await faseMusim(tkx, s.id)).filter((f) => f.id !== lama.id);
    const galat = periksaFase(nilai, lain);
    if (galat) throw new A.GalatData(galat);
    // Baris timeline tanpa HST hanya sah di fase panen (simpanBarisTimeline): tanda panen tidak dilepas selama dipakai.
    if (lama.tanda_panen && !nilai.tanda_panen) {
      const tanpaHst = (await A.daftar(tkx, timeline, { saring: eq(timeline.fase_id, lama.id) })).filter((t) => t.hst == null).length;
      if (tanpaHst) throw new A.GalatData(pesanFasePanenDipakai(tanpaHst));
    }
    const tulis = { ...nilai, urutan: n.urutan ?? lama.urutan };
    const berubah = (Object.keys(tulis) as (keyof typeof tulis)[]).some((k) => tulis[k] !== lama[k]);
    if (berubah) await A.ubah(tkx, "atur_usaha", fase_tanam, lama.id, tulis, { syarat: syaratBermusim(ctx) });
    peringatan = [...(dikosongkan ? [{ kode: "W-FASE-PANEN-HST", pesan: PERINGATAN_FASE_PANEN_HST }] : []), ...(await peringatanFase(tkx, s.id, [nilai]))];
    return { fase_tanam: lama.id, siklus: s.id };
  });
  return hasil(r.hasil, r.ulang, peringatan);
}

/** Hapus fase (hapus lunak). Fase yang dipakai baris timeline ditolak. Isian `{id}`. */
export async function hapusFase(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai(SkemaHapusFase, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_FASE_HAPUS);
  if (terdahulu) return hasil(terdahulu, true, []);

  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_FASE_HAPUS, async (tkx) => {
    const lama = await A.ambil(tkx, fase_tanam, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_FASE_TIDAK_ADA);
    const { ctx } = await musimUntukTulis(tkx, lama.siklus_id, PESAN_PERSIAPAN_FASE);
    const dipakai = await A.daftar(tkx, timeline, { saring: eq(timeline.fase_id, lama.id) });
    if (dipakai.length) throw new A.GalatData(pesanFaseDipakai(dipakai.length));
    await A.hapus(tkx, "atur_usaha", fase_tanam, lama.id, { syarat: syaratBermusim(ctx) });
    return { fase_tanam: lama.id, siklus: lama.siklus_id };
  });
  return hasil(r.hasil, r.ulang, []);
}

/**
 * Urutan baru semua fase satu musim. Isian `{siklus_id, ids}`: tepat semua fase hidup musim itu, masing-masing sekali
 * (selain itu daftar sudah berubah sejak halaman dibuka). Hanya fase yang urutannya berubah yang ditulis.
 */
export async function urutkanFase(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai<IsianUrutkanFase>(SkemaUrutkanFase, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_FASE_URUT);
  if (terdahulu) return hasil(terdahulu, true, []);

  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_FASE_URUT, async (tkx) => {
    const { s, ctx } = await musimUntukTulis(tkx, n.siklus_id, PESAN_PERSIAPAN_FASE);
    const fase = await faseMusim(tkx, s.id);
    const menurutId = new Map(fase.map((f) => [f.id, f]));
    const sah = new Set(n.ids).size === n.ids.length && n.ids.length === fase.length && n.ids.every((id) => menurutId.has(id));
    if (!sah) throw new A.GalatData(PESAN_URUT_FASE_BERUBAH);
    for (const [i, id] of n.ids.entries()) {
      const f = menurutId.get(id)!;
      if (f.urutan !== i + 1) await A.ubah(tkx, "atur_usaha", fase_tanam, id, { urutan: i + 1 }, { syarat: syaratBermusim(ctx) });
    }
    return { siklus: s.id };
  });
  return hasil(r.hasil, r.ulang, []);
}

/**
 * Salin fase dari musim lain atau templat ke musim yang belum punya fase. Isian
 * `{dari_siklus_id | dari_templat_id, ke_siklus_id}`. Urutan dan tanda ikut tersalin.
 */
export async function salinFase(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai<IsianSalin>(SkemaSalinFase, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_FASE_SALIN);
  if (terdahulu) return hasil(terdahulu, true, []);

  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_FASE_SALIN, async (tkx) => {
    const { s } = await musimUntukTulis(tkx, n.ke_siklus_id, PESAN_PERSIAPAN_FASE);
    if ((await faseMusim(tkx, s.id)).length > 0) throw new A.GalatData(PESAN_FASE_SUDAH_ADA);

    let sumber: (NilaiFase & { urutan: number })[];
    if (n.dari_siklus_id) {
      const m = await A.ambil(tkx, siklus, n.dari_siklus_id);
      if (!m) throw new A.TidakDitemukan(PESAN_MUSIM_TIDAK_ADA);
      sumber = await faseMusim(tkx, m.id);
      if (!sumber.length) throw new A.GalatData(PESAN_SUMBER_TANPA_FASE);
    } else {
      const t = await A.ambil(tkx, templat_timeline, n.dari_templat_id!);
      if (!t) throw new A.TidakDitemukan("Templat tidak ditemukan di kebun ini.");
      sumber = await A.daftar(tkx, templat_fase, {
        saring: eq(templat_fase.templat_id, t.id),
        urut: [asc(templat_fase.urutan), asc(templat_fase.dibuat_pada)],
      });
      if (!sumber.length) throw new A.GalatData(PESAN_TEMPLAT_TANPA_FASE);
    }

    const ditulis: NilaiFase[] = [];
    for (const f of sumber) {
      const { nilai } = normalkanFase(f);
      const galat = periksaFase(nilai, ditulis);
      if (galat) throw new A.GalatData(galat);
      ditulis.push(nilai);
    }
    for (const [i, nilai] of ditulis.entries()) {
      await A.buat(tkx, "atur_usaha", fase_tanam, { ...nilai, siklus_id: s.id, urutan: sumber[i].urutan });
    }
    peringatan = await peringatanFase(tkx, s.id, ditulis);
    return { siklus: s.id };
  });
  return hasil(r.hasil, r.ulang, peringatan);
}
