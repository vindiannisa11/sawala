/**
 * Perintah keikutsertaan lahan dan tanggal tanam (rancangan Tahap 5 §4.1, D-4, D-5, D-7, D-20; catatan data §4.A;
 * keputusan kritik: bocor W-1, S-3 pilihan a; cocok S-9).
 *
 * - `aturLahanMusim` (Tindakan `kelola_musim`, kiriman `tanam_ikut`): himpunan akhir lahan yang ikut satu musim
 *   produksi. Lahan baru → `A.buat tanam`, lahan yang keluar → hapus lunak (indeks unik parsial migrasi 0004 membuat
 *   lahan yang sama bisa diikutkan lagi). Lahan bertanggal tanam/rambut hanya bisa dikeluarkan dengan `yakin`.
 * - `catatTanam` (Tindakan `catat_tanam`, kiriman `tanam_catat`): HANYA mengubah baris tanam yang sudah ada (D-5);
 *   kolom yang ditulis terbatas pada tanggal tanam, tanggal keluar rambut, varietas, dan catatan (peta tindakan tabel
 *   modul menolak kolom lain, bocor W-1). Musim tanpa baris tanam sama sekali: pelaku yang boleh `kelola_musim`
 *   membentuk baris untuk SEMUA lahan aktif dulu lewat `A.buat(tkx, "kelola_musim", …)` (pembagian biaya tidak berubah,
 *   W-IKUT-DIBENTUK); pelaku lain ditolak.
 * - `catatKeluarRambut` (Tindakan `catat_tanam`, kiriman `keluar_rambut`): dari Hari ini, daring saja (bocor S-3 a).
 *   Musim dan tanggal dikirim klien; ditolak bila musim itu bukan lagi musim berjalan (dibaca segar di `tkx`) atau
 *   sudah ditutup. Tidak pernah membentuk baris.
 *
 * Urutan setiap perintah: `A.wajibBoleh` di baris pertama → zod `.strict()` → `kirimanTerdahulu` → `A.sekaliKirim`
 * dengan jenis sendiri; semua pemeriksaan keadaan (musim, kunci musim, lahan, baris tanam) di dalam kerja dengan `tkx`
 * saja, sehingga kiriman ulang tidak pernah gagal karena keadaan yang sudah berubah. Kunci musim (D-7) berlaku untuk
 * semua peran. Riwayat ditulis `A.buat/ubah/hapus`.
 *
 * Peringatan (§8.2, tetap tersimpan): tanggal tanam sebelum tanggal buka, musim masih rencana, tanggal jauh ke depan,
 * tumpang dengan musim lebih awal, tanggal dikosongkan, keluar rambut sesudah hari ini, dan keluar rambut di luar
 * jendela wajar [umur panen awal − hari rambut ke panen akhir, umur panen akhir − hari rambut ke panen awal] dari
 * parameter efektif musim itu (cocok S-9; aturan Sawala parameter kosong = bawaan ATURAN §13.1, sama dengan PL-3/PL-5).
 */
import { eq } from "drizzle-orm";
import type { z } from "zod";
import * as A from "../../../inti/akses";
import { siklus, unit } from "../../../inti/skema";
import type { Tanggal } from "../../../inti/hitung/jenis";
import { selisihHari, tambahHari } from "../../../inti/hitung/bantu";
import type { HasilCatat, OpsiCatat, Peringatan } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod } from "../../../inti/catat/bersama/form";
import { PESAN_TERKUNCI, alasanTerkunci, muatKonteksKunci, musimTerkunci, type KonteksKunci } from "../../../inti/catat/bersama/kunci-musim";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { musimBerjalanKini } from "../../../inti/catat/musim/musim";
import { tanam } from "../skema";
import { PARAMETER_PANEN_BAWAAN } from "../hitung/jenis";
import { muatDataTanaman } from "../hitung/muat";
import { umurPanen } from "../hitung/pantau";
import {
  SkemaAturLahanMusim,
  SkemaCatatKeluarRambut,
  SkemaCatatTanam,
  type IsianAturLahanMusim,
  type IsianCatatKeluarRambut,
  type IsianCatatTanam,
} from "./skema";
import {
  HARI_TANAM_JAUH,
  PERINGATAN_IKUT_DIBENTUK,
  PERINGATAN_IKUT_KOSONG,
  PERINGATAN_RAMBUT_DEPAN,
  PERINGATAN_TANAM_KOSONGKAN,
  PERINGATAN_TANAM_RENCANA,
  PESAN_BUKAN_BERJALAN,
  PESAN_LAHAN_TIDAK_ADA,
  PESAN_MUSIM_PERSIAPAN,
  PESAN_PERSIAPAN_TANAM,
  PESAN_RAMBUT_SEBELUM_TANAM,
  PESAN_RAMBUT_TANPA_TANAM,
  peringatanIkutPertama,
  peringatanLuasKosong,
  peringatanRambutMeleset,
  peringatanTanamJauh,
  peringatanTanamSebelumBuka,
  peringatanTanamTumpang,
  pesanBelumIkut,
  pesanKeluarkanBertanggal,
  pesanLahanNonaktif,
} from "./teks";

/** Jenis buku kiriman per perintah (bocor S-7 Tahap 4). */
export const JENIS_TANAM_IKUT = "tanam_ikut";
export const JENIS_TANAM_CATAT = "tanam_catat";
export const JENIS_KELUAR_RAMBUT = "keluar_rambut";

export const PESAN_MUSIM_TIDAK_ADA = "Musim tidak ditemukan di kebun ini.";

type BarisSiklus = typeof siklus.$inferSelect;
type BarisTanam = typeof tanam.$inferSelect;
type BarisUnit = typeof unit.$inferSelect;

/** Kolom tanam yang boleh ditulis Catat tanam (sama dengan peta tindakan tabel modul untuk `catat_tanam`). */
type KolomCatatTanam = "tanggal_tanam" | "tanggal_keluar_rambut" | "varietas" | "catatan";
const KOLOM_CATAT_TANAM: readonly KolomCatatTanam[] = ["tanggal_tanam", "tanggal_keluar_rambut", "varietas", "catatan"];

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

// ---------------------------------------------------------------------------------------------------------------
// Bantuan bersama perintah bermusim modul (dipakai juga parameter.ts dan fase.ts)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Musim tujuan sebuah tulisan bermusim, dibaca di dalam `tkx`: harus milik kebun ini (selain itu TidakDitemukan,
 * termasuk id kebun lain), bukan persiapan, dan tidak terkunci (D-7, PESAN_TERKUNCI untuk semua peran). Konteks kunci
 * dimuat segar, sehingga musim yang tutup bukunya dibatalkan bisa ditulis lagi.
 */
export async function musimUntukTulis(tkx: A.Konteks, siklus_id: string, pesanPersiapan: string): Promise<{ s: BarisSiklus; ctx: KonteksKunci }> {
  const s = await A.ambil(tkx, siklus, siklus_id);
  if (!s) throw new A.TidakDitemukan(PESAN_MUSIM_TIDAK_ADA);
  if (s.jenis === "persiapan") throw new A.GalatData(pesanPersiapan);
  const ctx = await muatKonteksKunci(tkx);
  if (musimTerkunci(ctx, s.id)) throw new A.GalatData(PESAN_TERKUNCI);
  return { s, ctx };
}

/** Syarat `A.ubah/hapus` baris bermusim: musim baris lama (dan nilai baru, bila memuat musim) tidak terkunci. */
export function syaratBermusim(ctx: KonteksKunci) {
  return (lama: { siklus_id: string }, baru?: Record<string, unknown>) => {
    const alasan = alasanTerkunci("bermusim", { siklus_id: lama.siklus_id }, ctx);
    if (alasan) throw new A.GalatData(alasan);
    if (baru && typeof baru.siklus_id === "string") {
      const alasanBaru = alasanTerkunci("bermusim", { siklus_id: baru.siklus_id }, ctx);
      if (alasanBaru) throw new A.GalatData(alasanBaru);
    }
  };
}

/** Hasil perintah dari buku kiriman (kiriman ulang: tanpa peringatan). */
function hasilDari(ids: A.IdKiriman, utama: string, ulang: boolean, peringatan: Peringatan[]): HasilCatat {
  return { id: ids[utama] ?? "", ids, ulang, peringatan: ulang ? [] : peringatan };
}

// ---------------------------------------------------------------------------------------------------------------
// aturLahanMusim
// ---------------------------------------------------------------------------------------------------------------

/**
 * Menetapkan himpunan lahan yang ikut musim produksi `siklus_id` (D-20). Isian `{siklus_id, unit_ids, yakin?}`.
 * Himpunan kosong menghapus semua baris (biaya bersama kembali dibagi ke semua lahan aktif, W-IKUT-KOSONG).
 */
export async function aturLahanMusim(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "kelola_musim");
  const n = urai<IsianAturLahanMusim>(SkemaAturLahanMusim, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TANAM_IKUT);
  if (terdahulu) return hasilDari(terdahulu, "siklus", true, []);

  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_TANAM_IKUT, async (tkx) => {
    const { s, ctx } = await musimUntukTulis(tkx, n.siklus_id, PESAN_MUSIM_PERSIAPAN);
    const semuaLahan = await A.daftar(tkx, unit);
    const lahan = new Map(semuaLahan.map((u) => [u.id, u]));
    for (const id of n.unit_ids) if (!lahan.has(id)) throw new A.GalatData(PESAN_LAHAN_TIDAK_ADA);

    const lama = await A.daftar(tkx, tanam, { saring: eq(tanam.siklus_id, s.id) });
    const lamaMenurutLahan = new Map(lama.map((t) => [t.unit_id, t]));
    const diminta = new Set(n.unit_ids);
    const baru = n.unit_ids.filter((id) => !lamaMenurutLahan.has(id));
    const keluar = lama.filter((t) => !diminta.has(t.unit_id));

    for (const id of baru) {
      const u = lahan.get(id)!;
      if (!u.aktif) throw new A.GalatData(pesanLahanNonaktif(u.kode));
    }
    for (const t of keluar) {
      if ((t.tanggal_tanam || t.tanggal_keluar_rambut) && !n.yakin) {
        throw new A.GalatData(pesanKeluarkanBertanggal(lahan.get(t.unit_id)?.kode ?? ""));
      }
    }

    for (const t of keluar) await A.hapus(tkx, "kelola_musim", tanam, t.id, { syarat: syaratBermusim(ctx) });
    for (const id of baru) await A.buat(tkx, "kelola_musim", tanam, { siklus_id: s.id, unit_id: id });

    peringatan = peringatanIkut(lama.length, n.unit_ids, semuaLahan);
    return { siklus: s.id };
  });
  return hasilDari(hasil, "siklus", ulang, peringatan);
}

/** Peringatan Atur lahan yang ikut (catatan data §4.A1; ATURAN §13.6). Fungsi murni. */
export function peringatanIkut(
  banyakLama: number,
  unit_ids: readonly string[],
  semuaLahan: readonly Pick<BarisUnit, "id" | "kode" | "aktif" | "ukuran">[],
): Peringatan[] {
  const out: Peringatan[] = [];
  const lahan = new Map(semuaLahan.map((u) => [u.id, u]));
  if (unit_ids.length === 0) {
    out.push({ kode: "W-IKUT-KOSONG", pesan: PERINGATAN_IKUT_KOSONG });
    return out;
  }
  const aktif = semuaLahan.filter((u) => u.aktif).map((u) => u.id);
  const himpunan = new Set(unit_ids);
  const samaDenganAktif = aktif.length === himpunan.size && aktif.every((id) => himpunan.has(id));
  if (banyakLama === 0 && !samaDenganAktif) {
    out.push({ kode: "W-IKUT-PERTAMA", pesan: peringatanIkutPertama(unit_ids.map((id) => lahan.get(id)?.kode ?? "")) });
  }
  for (const id of unit_ids) {
    const u = lahan.get(id);
    if (u && u.ukuran == null) out.push({ kode: "W-LUAS-KOSONG", pesan: peringatanLuasKosong(u.kode) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// catatTanam, catatKeluarRambut
// ---------------------------------------------------------------------------------------------------------------

type PerubahanTanam = Partial<Pick<BarisTanam, KolomCatatTanam>>;

/**
 * Inti bersama Catat tanam dan Catat keluar rambut, di dalam `tkx`: cari baris tanam (siklus, unit), bentuk semua baris
 * bila boleh (D-5), periksa tanggal pada nilai gabungan lama+baru, tulis hanya kolom yang berubah.
 */
async function tulisTanam(
  tkx: A.Konteks,
  s: BarisSiklus,
  ctx: KonteksKunci,
  unit_id: string,
  ubah: PerubahanTanam,
  hariIni: Tanggal,
  bolehBentuk: boolean,
): Promise<{ id: string; peringatan: Peringatan[] }> {
  const u = await A.ambil(tkx, unit, unit_id);
  if (!u) throw new A.TidakDitemukan(PESAN_LAHAN_TIDAK_ADA);
  const peringatan: Peringatan[] = [];

  let barisMusim = await A.daftar(tkx, tanam, { saring: eq(tanam.siklus_id, s.id) });
  let baris = barisMusim.find((t) => t.unit_id === u.id);
  const bolehIkutkan = A.bolehKx(tkx, "kelola_musim");
  if (!baris && barisMusim.length === 0 && bolehBentuk && bolehIkutkan) {
    // D-5: musim tanpa catatan keikutsertaan = semua lahan aktif ikut (indeks.ts unit_ikut). Membentuk baris untuk semua
    // lahan aktif tidak mengubah pembagian biaya; hanya pelaku `kelola_musim` (bocor W-1: tindakan tulisnya juga itu).
    for (const l of await A.daftar(tkx, unit)) {
      if (l.aktif) await A.buat(tkx, "kelola_musim", tanam, { siklus_id: s.id, unit_id: l.id });
    }
    peringatan.push({ kode: "W-IKUT-DIBENTUK", pesan: PERINGATAN_IKUT_DIBENTUK });
    barisMusim = await A.daftar(tkx, tanam, { saring: eq(tanam.siklus_id, s.id) });
    baris = barisMusim.find((t) => t.unit_id === u.id);
  }
  if (!baris) throw new A.GalatData(u.aktif ? pesanBelumIkut(u.kode, bolehIkutkan) : pesanLahanNonaktif(u.kode, A.bolehKx(tkx, "atur_usaha")));

  // Nilai gabungan: kunci yang tidak dikirim tetap; null = dikosongkan.
  const akhir = { ...baris, ...ubah };
  if (akhir.tanggal_keluar_rambut && !akhir.tanggal_tanam) throw new A.GalatData(PESAN_RAMBUT_TANPA_TANAM);
  if (akhir.tanggal_keluar_rambut && akhir.tanggal_tanam && akhir.tanggal_keluar_rambut <= akhir.tanggal_tanam) {
    throw new A.GalatData(PESAN_RAMBUT_SEBELUM_TANAM);
  }

  const tulis: PerubahanTanam = {};
  for (const k of KOLOM_CATAT_TANAM) {
    if (k in ubah && ubah[k] !== undefined && ubah[k] !== baris[k]) (tulis as Record<string, unknown>)[k] = ubah[k];
  }
  if (Object.keys(tulis).length === 0) return { id: baris.id, peringatan };

  peringatan.push(...(await peringatanTanam(tkx, s, u, baris, akhir, tulis, hariIni)));
  await A.ubah(tkx, "catat_tanam", tanam, baris.id, tulis, { syarat: syaratBermusim(ctx) });
  return { id: baris.id, peringatan };
}

/** Parameter efektif (aturan Sawala) untuk jendela keluar rambut; null bila tidak bisa dihitung. */
async function jendelaRambut(tkx: A.Konteks, siklus_id: string): Promise<{ awal: number; akhir: number } | null> {
  const d = await muatDataTanaman(tkx);
  const umur = umurPanen(d, siklus_id, false);
  const p = d.parameter_tanam.find((x) => x.siklus_id === siklus_id);
  const rAwal = p?.hari_rambut_ke_panen_awal ?? PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_awal;
  const rAkhir = p?.hari_rambut_ke_panen_akhir ?? PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_akhir;
  if (umur.awal == null || umur.akhir == null) return null;
  return { awal: umur.awal - rAkhir, akhir: umur.akhir - rAwal };
}

/** Apakah musim `a` lebih awal dari musim `b` (tanggal buka bila keduanya ada; selain itu urutan dalam tahun yang sama). */
function musimLebihAwal(a: BarisSiklus, b: BarisSiklus): boolean {
  if (a.tanggal_buka && b.tanggal_buka) return a.tanggal_buka < b.tanggal_buka;
  return a.tahun_usaha_id === b.tahun_usaha_id && a.urutan < b.urutan;
}

async function peringatanTanam(
  tkx: A.Konteks,
  s: BarisSiklus,
  u: BarisUnit,
  lama: BarisTanam,
  akhir: BarisTanam,
  tulis: PerubahanTanam,
  hariIni: Tanggal,
): Promise<Peringatan[]> {
  const out: Peringatan[] = [];
  const tanamBerubah = "tanggal_tanam" in tulis;
  const rambutBerubah = "tanggal_keluar_rambut" in tulis;
  const T = akhir.tanggal_tanam;
  if ((tanamBerubah || rambutBerubah) && s.status === "rencana") out.push({ kode: "W-TANAM-RENCANA", pesan: PERINGATAN_TANAM_RENCANA });
  if (tanamBerubah && T) {
    if (s.tanggal_buka && T < s.tanggal_buka) out.push({ kode: "W-TANAM-SEBELUM-BUKA", pesan: peringatanTanamSebelumBuka(T, s.tanggal_buka, A.bolehKx(tkx, "kelola_musim")) });
    if (T > tambahHari(hariIni, HARI_TANAM_JAUH)) out.push({ kode: "W-TANAM-JAUH", pesan: peringatanTanamJauh() });
    // Lahan yang sama di musim produksi lain yang lebih awal, dengan tanggal tanam yang tidak sebelum tanggal ini.
    const lain = await A.daftar(tkx, tanam, { saring: eq(tanam.unit_id, u.id) });
    const musim = new Map((await A.daftar(tkx, siklus)).map((x) => [x.id, x]));
    for (const t of lain) {
      const m = musim.get(t.siklus_id);
      if (!m || m.id === s.id || m.jenis !== "produksi" || !t.tanggal_tanam) continue;
      if (musimLebihAwal(m, s) && t.tanggal_tanam >= T) {
        out.push({ kode: "W-TANAM-TUMPANG", pesan: peringatanTanamTumpang(u.kode, m.nama, t.tanggal_tanam) });
      }
    }
  }
  if (tanamBerubah && !T && lama.tanggal_tanam) out.push({ kode: "W-TANAM-KOSONGKAN", pesan: PERINGATAN_TANAM_KOSONGKAN });
  const R = akhir.tanggal_keluar_rambut;
  if (rambutBerubah && R && R > hariIni) out.push({ kode: "W-RAMBUT-DEPAN", pesan: PERINGATAN_RAMBUT_DEPAN });
  if ((tanamBerubah || rambutBerubah) && R && T) {
    const jendela = await jendelaRambut(tkx, s.id);
    const hst = selisihHari(T, R);
    if (jendela && (hst < jendela.awal || hst > jendela.akhir)) {
      out.push({ kode: "W-RAMBUT-MELESET", pesan: peringatanRambutMeleset(hst, jendela.awal, jendela.akhir) });
    }
  }
  return out;
}

/**
 * Catat tanggal tanam, tanggal keluar rambut, varietas, dan catatan satu lahan pada satu musim (D-4, D-5). Isian
 * `{siklus_id, unit_id, tanggal_tanam?, tanggal_keluar_rambut?, varietas?, catatan?}`: kunci yang tidak dikirim tetap,
 * teks kosong = dikosongkan.
 */
export async function catatTanam(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "catat_tanam");
  const n = urai<IsianCatatTanam>(SkemaCatatTanam, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TANAM_CATAT);
  if (terdahulu) return hasilDari(terdahulu, "tanam", true, []);

  const ubah: PerubahanTanam = {};
  for (const k of KOLOM_CATAT_TANAM) if (n[k] !== undefined) (ubah as Record<string, unknown>)[k] = n[k];

  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_TANAM_CATAT, async (tkx) => {
    const { s, ctx } = await musimUntukTulis(tkx, n.siklus_id, PESAN_PERSIAPAN_TANAM);
    const r = await tulisTanam(tkx, s, ctx, n.unit_id, ubah, opsi.hariIni, true);
    peringatan = r.peringatan;
    return { tanam: r.id, siklus: s.id };
  });
  return hasilDari(hasil, "tanam", ulang, peringatan);
}

/**
 * Catat keluar rambut dari Hari ini (bocor S-3 a, D-16). Isian `{siklus_id, unit_id, tanggal_keluar_rambut}`; musim
 * harus tetap musim berjalan saat kiriman diproses dan belum ditutup. Hanya mengubah baris yang sudah ada.
 */
export async function catatKeluarRambut(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "catat_tanam");
  const n = urai<IsianCatatKeluarRambut>(SkemaCatatKeluarRambut, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_KELUAR_RAMBUT);
  if (terdahulu) return hasilDari(terdahulu, "tanam", true, []);

  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KELUAR_RAMBUT, async (tkx) => {
    if ((await musimBerjalanKini(tkx)) !== n.siklus_id) throw new A.GalatData(PESAN_BUKAN_BERJALAN);
    const { s, ctx } = await musimUntukTulis(tkx, n.siklus_id, PESAN_PERSIAPAN_TANAM);
    const r = await tulisTanam(tkx, s, ctx, n.unit_id, { tanggal_keluar_rambut: n.tanggal_keluar_rambut }, opsi.hariIni, false);
    peringatan = r.peringatan;
    return { tanam: r.id, siklus: s.id };
  });
  return hasilDari(hasil, "tanam", ulang, peringatan);
}
