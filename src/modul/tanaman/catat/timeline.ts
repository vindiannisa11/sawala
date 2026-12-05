/**
 * Perintah timeline musim (rancangan Tahap 5 §4.2, D-8, D-9; catatan-timeline §2.2-§2.3; keputusan kritik ux W-2,
 * W-3, bocor S-5, cocok S-9).
 *
 * - Tindakan `ubah_timeline` (Pemodal, dan Pengelola bila sakelarnya menyala) di BARIS PERTAMA; jenis kiriman sendiri:
 *   `timeline_baris`, `timeline_hapus`, `timeline_geser`, `timeline_urut`, `timeline_templat`, `timeline_salin`.
 * - Di dalam kerja hanya `tkx`. Musim harus milik kebun ini, produksi, dan tidak terkunci (D-7; musim baris lama = musim
 *   baru karena `siklus_id` tidak pernah berubah). `A.ubah` baris timeline tidak pernah membawa `siklus_id`.
 * - Urutan (D-9): baris baru `urutan = max + 1`; tidak ada penomoran ulang. Urutan tampil = HST (kosong paling akhir),
 *   lalu urutan, lalu id. Naik/Turun hanya di dalam kelompok HST yang sama dan ditolak di tepi (ux W-2).
 * - Pakai templat dan Salin dari musim lain (D-8): "Ganti" terikat sidik timeline saat lembar dibuka (`sidikTimeline`,
 *   dibaca di `tkx`). Fase dicocokkan menurut nama (tanpa beda huruf besar/kecil dan spasi). Fase yang belum ada dan
 *   parameter musim yang belum ada hanya dibuat bila pelaku boleh `atur_usaha`; selain itu baris tanpa fase + peringatan.
 *   Bahan dan jenis kerja dibaca dari baris sumber di server; yang sudah dihapus dikosongkan + peringatan.
 * - Peringatan simpan baris (tetap tersimpan): dosis kosong, isi kemasan kosong, patokan HOK jenis kerja kosong, lebih
 *   dari satu baris panen ber-HST.
 */
import { eq, inArray } from "drizzle-orm";
import type { z } from "zod";
import * as A from "../../../inti/akses";
import { bahan, kegiatan, satuan, siklus } from "../../../inti/skema";
import type { HasilCatat, OpsiCatat, Peringatan } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod } from "../../../inti/catat/bersama/form";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { alasanTerkunci, muatKonteksKunci, type KonteksKunci } from "../../../inti/catat/bersama/kunci-musim";
import { fase_tanam, jadwal_abaikan, jenis_kerja, parameter_tanam, templat_fase, templat_timeline, templat_timeline_baris, timeline } from "../skema";
import { sidikTimeline } from "./sidik-timeline";
import {
  HST_MAKS,
  HST_MIN,
  SkemaBarisTimeline,
  SkemaGeserHst,
  SkemaHapusBarisTimeline,
  SkemaSalinTimeline,
  SkemaTerapkanTemplat,
  SkemaUrutkanBaris,
  type IsianBarisTimeline,
} from "./skema-timeline";
import {
  PERINGATAN_DOSIS_KOSONG,
  PERINGATAN_PANEN_GANDA,
  PERINGATAN_PARAMETER_DIISI,
  PESAN_BAHAN_TIDAK_ADA,
  PESAN_BARIS_TIDAK_ADA,
  PESAN_DOSIS_TANPA_BAHAN,
  PESAN_FASE_BUKAN_MUSIM,
  PESAN_FASE_TIDAK_ADA,
  PESAN_GESER_BUKAN_MUSIM,
  PESAN_HST_WAJIB,
  PESAN_JENIS_KERJA_TIDAK_ADA,
  PESAN_MUSIM_PERSIAPAN,
  PESAN_MUSIM_TIDAK_ADA,
  PESAN_PINDAH_MUSIM,
  PESAN_SIDIK_TIMELINE,
  PESAN_SUMBER_KOSONG,
  PESAN_SUMBER_SAMA,
  PESAN_SUMBER_TIDAK_ADA,
  pesanTemplatArsip,
  PESAN_TEMPLAT_KOSONG,
  PESAN_TEMPLAT_TIDAK_ADA,
  peringatanBahanHilang,
  peringatanKaitanLepas,
  peringatanFaseDitambah,
  peringatanFaseHstBentrok,
  peringatanFaseTandaDilepas,
  peringatanFaseTanpaPadanan,
  peringatanGeserTanpaHst,
  peringatanIsiKemasan,
  peringatanJenisKerjaHilang,
  peringatanPatokanKosong,
  peringatanPanenTanpaHstDilewati,
  pesanBahanNonaktif,
  pesanGeserKeluar,
  pesanJenisKerjaNonaktif,
  pesanTanpaKemasan,
  pesanUrutTepiAtas,
  pesanUrutTepiBawah,
} from "./teks-timeline";

const TINDAKAN: A.Tindakan = "ubah_timeline";
export const JENIS_TIMELINE_BARIS = "timeline_baris";
export const JENIS_TIMELINE_HAPUS = "timeline_hapus";
export const JENIS_TIMELINE_GESER = "timeline_geser";
export const JENIS_TIMELINE_URUT = "timeline_urut";
export const JENIS_TIMELINE_TEMPLAT = "timeline_templat";
export const JENIS_TIMELINE_SALIN = "timeline_salin";

type BarisTimeline = typeof timeline.$inferSelect;
type BarisFase = typeof fase_tanam.$inferSelect;
type BarisSiklus = typeof siklus.$inferSelect;

export function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/** Nama dipangkas dengan spasi berulang dirapatkan; pembanding tanpa beda huruf besar/kecil (D-8). */
export const rapiNama = (s: string) => s.trim().replace(/\s+/g, " ");
export const bakuNama = (s: string) => rapiNama(s).toLocaleLowerCase("id-ID");

function hasilDari(ids: A.IdKiriman, utama: string, ulang: boolean, peringatan: Peringatan[]): HasilCatat {
  return { id: ids[utama] ?? "", ids, ulang, peringatan: ulang ? [] : peringatan };
}

/** Musim tujuan tulis timeline: kebun ini, produksi, tidak terkunci. */
export async function musimTimeline(tkx: A.Konteks, siklus_id: string): Promise<{ s: BarisSiklus; ctx: KonteksKunci }> {
  const s = await A.ambil(tkx, siklus, siklus_id);
  if (!s) throw new A.TidakDitemukan(PESAN_MUSIM_TIDAK_ADA);
  if (s.jenis === "persiapan") throw new A.GalatData(PESAN_MUSIM_PERSIAPAN);
  const ctx = await muatKonteksKunci(tkx);
  const alasan = alasanTerkunci("bermusim", { siklus_id: s.id }, ctx);
  if (alasan) throw new A.GalatData(alasan);
  return { s, ctx };
}

/** Syarat `A.ubah/hapus` baris bermusim: musim baris lama tidak terkunci (diperiksa lagi di lapisan akses). */
function syarat(ctx: KonteksKunci) {
  return (lama: { siklus_id: string }) => {
    const alasan = alasanTerkunci("bermusim", { siklus_id: lama.siklus_id }, ctx);
    if (alasan) throw new A.GalatData(alasan);
  };
}

/** Baris hidup satu musim. */
async function barisMusim(tkx: A.Konteks, siklus_id: string): Promise<BarisTimeline[]> {
  return A.daftar(tkx, timeline, { saring: eq(timeline.siklus_id, siklus_id) });
}

/** Kunci padanan baris lama → baris baru saat susun "ganti": HST, bahan, dan kegiatan (nama baku). */
function kunciPadanan(t: Pick<BarisTimeline, "hst" | "bahan_id" | "kegiatan">): string {
  return `${t.hst ?? ""}|${t.bahan_id ?? ""}|${bakuNama(t.kegiatan ?? "")}`;
}

/** Peta id baris lama → id baris baru, hanya untuk kunci padanan yang tunggal di kedua sisi (tidak pernah menebak). Murni. */
export function petaPadananTimeline(
  lama: readonly Pick<BarisTimeline, "id" | "hst" | "bahan_id" | "kegiatan">[],
  baru: readonly Pick<BarisTimeline, "id" | "hst" | "bahan_id" | "kegiatan">[],
): Map<string, string> {
  const kelompok = (xs: typeof lama) => {
    const m = new Map<string, string[]>();
    for (const x of xs) m.set(kunciPadanan(x), [...(m.get(kunciPadanan(x)) ?? []), x.id]);
    return m;
  };
  const l = kelompok(lama);
  const b = kelompok(baru);
  const peta = new Map<string, string>();
  for (const [k, ids] of l) {
    const bs = b.get(k);
    if (ids.length === 1 && bs?.length === 1) peta.set(ids[0], bs[0]);
  }
  return peta;
}

/**
 * Susun ulang "ganti" (TL-12, perbaikan tinjauan Tahap 6): kaitan `kegiatan.rujukan_modul` dan tanda
 * `jadwal_abaikan` yang menunjuk baris lama dipindah ke baris baru yang sepadan (petaPadananTimeline), di transaksi yang
 * sama dan lewat lapisan akses (riwayat tercatat). Tanpa padanan tunggal, atau kegiatan di rentang terkunci: kaitan
 * kegiatan dibiarkan menunjuk baris lama, dan tanda abaikan dihapus lunak (dihitung `lepas` untuk peringatan).
 */
async function pindahkanKaitan(tkx: A.Konteks, ctx: KonteksKunci, lama: readonly BarisTimeline[], baru: readonly BarisTimeline[]) {
  let pindah = 0;
  let lepas = 0;
  if (!lama.length) return { pindah, lepas };
  const peta = petaPadananTimeline(lama, baru);
  const idLama = lama.map((t) => t.id);
  for (const g of await A.daftar(tkx, kegiatan, { saring: inArray(kegiatan.rujukan_modul, idLama) })) {
    const ke = g.rujukan_modul ? peta.get(g.rujukan_modul) : undefined;
    if (!ke || alasanTerkunci("kegiatan", { tanggal: g.tanggal, unit_id: g.unit_id }, ctx)) {
      lepas += 1;
      continue;
    }
    await A.ubah(tkx, "catat_kegiatan", kegiatan, g.id, { rujukan_modul: ke });
    pindah += 1;
  }
  for (const a of await A.daftar(tkx, jadwal_abaikan, { saring: inArray(jadwal_abaikan.timeline_id, idLama) })) {
    // Baris abaikan lama selalu dihapus lunak (ia merujuk baris yang akan dihapus); dibuat ulang bila ada padanan.
    const ke = peta.get(a.timeline_id);
    await A.hapus(tkx, "catat_kegiatan", jadwal_abaikan, a.id);
    if (!ke) {
      lepas += 1;
      continue;
    }
    await A.buat(tkx, "catat_kegiatan", jadwal_abaikan, { siklus_id: a.siklus_id, timeline_id: ke, unit_id: a.unit_id, alasan: a.alasan });
    pindah += 1;
  }
  return { pindah, lepas };
}

/** Urutan tampil D-9: HST (kosong paling akhir), urutan, id. Fungsi murni. */
export function urutTampil<T extends { hst: number | null; urutan: number; id: string }>(xs: readonly T[]): T[] {
  return [...xs].sort((a, b) => {
    if (a.hst !== b.hst) {
      if (a.hst == null) return 1;
      if (b.hst == null) return -1;
      return a.hst - b.hst;
    }
    if (a.urutan !== b.urutan) return a.urutan - b.urutan;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

const maksUrutan = (xs: readonly { urutan: number }[]) => xs.reduce((m, x) => Math.max(m, x.urutan), 0);

// ---------------------------------------------------------------------------
// Pemeriksaan isi baris (dipakai juga baris templat)
// ---------------------------------------------------------------------------

export type IsiBaris = Pick<
  IsianBarisTimeline,
  "hst" | "kegiatan" | "bahan_id" | "dosis_per_1000" | "satuan_dosis" | "tangki_per_1000" | "jenis_kerja_id" | "cara_aplikasi"
>;

/**
 * Bahan dan jenis kerja: hidup di kebun ini; yang baru harus aktif (nonaktif hanya bila sama dengan nilai lama); dosis
 * tanpa bahan ditolak; dosis per kemasan hanya bila bahan punya kemasan beli. Mengembalikan isi yang dinormalkan
 * (tanpa bahan → satuan dosis pakai) dan peringatan simpan.
 */
export async function periksaIsiBaris(
  tkx: A.Konteks,
  n: IsiBaris,
  lama: { bahan_id: string | null; jenis_kerja_id: string | null } | null,
): Promise<{ isi: IsiBaris; peringatan: Peringatan[] }> {
  const peringatan: Peringatan[] = [];
  if (n.dosis_per_1000 != null && !n.bahan_id) throw new A.GalatData(PESAN_DOSIS_TANPA_BAHAN);
  let satuan_dosis = n.satuan_dosis;
  if (n.bahan_id) {
    const bh = await A.ambil(tkx, bahan, n.bahan_id);
    if (!bh) throw new A.GalatData(PESAN_BAHAN_TIDAK_ADA);
    if (!bh.aktif && bh.id !== lama?.bahan_id) throw new A.GalatData(pesanBahanNonaktif(bh.nama));
    if (satuan_dosis === "kemasan") {
      if (!bh.kemasan_beli_id) throw new A.GalatData(pesanTanpaKemasan(bh.nama));
      if (bh.isi_per_kemasan == null) {
        const kemasan = await A.ambil(tkx, satuan, bh.kemasan_beli_id);
        peringatan.push({ kode: "W-TL-ISI-KEMASAN", pesan: peringatanIsiKemasan(kemasan?.nama ?? "kemasan", bh.nama) });
      }
    }
    if (n.dosis_per_1000 == null) peringatan.push({ kode: "W-TL-DOSIS-KOSONG", pesan: PERINGATAN_DOSIS_KOSONG });
  } else satuan_dosis = "pakai";
  if (n.jenis_kerja_id) {
    const jk = await A.ambil(tkx, jenis_kerja, n.jenis_kerja_id);
    if (!jk) throw new A.GalatData(PESAN_JENIS_KERJA_TIDAK_ADA);
    if (!jk.aktif && jk.id !== lama?.jenis_kerja_id) throw new A.GalatData(pesanJenisKerjaNonaktif(jk.nama));
    const tangki = n.tangki_per_1000 ?? jk.tangki_per_1000;
    const patokanKosong =
      (jk.cara_hok === "per_tangki" && (jk.tangki_per_orang_per_hok == null || tangki == null)) || (jk.cara_hok === "per_luas" && jk.hok_per_1000 == null);
    if (patokanKosong) peringatan.push({ kode: "W-TL-PATOKAN", pesan: peringatanPatokanKosong(jk.nama) });
  }
  return { isi: { ...n, satuan_dosis }, peringatan };
}

/** Lebih dari satu baris panen ber-HST di musim ini (D-9: umur panen memakai yang pertama). */
async function peringatanPanenGanda(tkx: A.Konteks, siklus_id: string): Promise<Peringatan[]> {
  const fase = await A.daftar(tkx, fase_tanam, { saring: eq(fase_tanam.siklus_id, siklus_id) });
  const panen = new Set(fase.filter((f) => f.tanda_panen).map((f) => f.id));
  const n = (await barisMusim(tkx, siklus_id)).filter((t) => t.fase_id != null && panen.has(t.fase_id) && t.hst != null).length;
  return n > 1 ? [{ kode: "W-TL-PANEN-GANDA", pesan: PERINGATAN_PANEN_GANDA }] : [];
}

// ---------------------------------------------------------------------------
// Baris
// ---------------------------------------------------------------------------

/**
 * Tambah (`id` kosong) atau Ubah satu baris timeline. Isian lengkap (formulir selalu mengirim semua isian):
 * `{id?, siklus_id, hst?, fase_id?, kegiatan, bahan_id?, dosis_per_1000?, satuan_dosis, tangki_per_1000?,
 * jenis_kerja_id?, cara_aplikasi?}`.
 */
export async function simpanBarisTimeline(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaBarisTimeline, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TIMELINE_BARIS);
  if (terdahulu) return hasilDari(terdahulu, "timeline", true, []);

  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_TIMELINE_BARIS, async (tkx) => {
    const lama = n.id ? await A.ambil(tkx, timeline, n.id) : null;
    if (n.id && !lama) throw new A.TidakDitemukan(PESAN_BARIS_TIDAK_ADA);
    if (lama && lama.siklus_id !== n.siklus_id) throw new A.GalatData(PESAN_PINDAH_MUSIM);
    const { s, ctx } = await musimTimeline(tkx, n.siklus_id);

    let fase: BarisFase | null = null;
    if (n.fase_id) {
      fase = await A.ambil(tkx, fase_tanam, n.fase_id);
      if (!fase) throw new A.GalatData(PESAN_FASE_TIDAK_ADA);
      if (fase.siklus_id !== s.id) throw new A.GalatData(PESAN_FASE_BUKAN_MUSIM);
    }
    if (n.hst == null && !fase?.tanda_panen) throw new A.GalatData(PESAN_HST_WAJIB);
    const { isi, peringatan: w } = await periksaIsiBaris(tkx, n, lama);
    const nilai = {
      hst: isi.hst,
      fase_id: n.fase_id,
      kegiatan: isi.kegiatan,
      bahan_id: isi.bahan_id,
      dosis_per_1000: isi.dosis_per_1000,
      satuan_dosis: isi.satuan_dosis,
      tangki_per_1000: isi.tangki_per_1000,
      jenis_kerja_id: isi.jenis_kerja_id,
      cara_aplikasi: isi.cara_aplikasi,
    };

    let barisId: string;
    if (lama) {
      barisId = lama.id;
      const berubah = Object.fromEntries(Object.entries(nilai).filter(([k, v]) => lama[k as keyof typeof nilai] !== v));
      if (Object.keys(berubah).length) await A.ubah(tkx, TINDAKAN, timeline, lama.id, berubah, { syarat: syarat(ctx) });
    } else {
      const urutan = maksUrutan(await barisMusim(tkx, s.id)) + 1;
      barisId = (await A.buat(tkx, TINDAKAN, timeline, { ...nilai, siklus_id: s.id, urutan })).id;
    }
    peringatan = [...w, ...(await peringatanPanenGanda(tkx, s.id))];
    return { timeline: barisId, siklus: s.id };
  });
  return hasilDari(r.hasil, "timeline", r.ulang, peringatan);
}

/** Hapus satu baris timeline (hapus lunak). Isian `{id}`. */
export async function hapusBarisTimeline(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaHapusBarisTimeline, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TIMELINE_HAPUS);
  if (terdahulu) return hasilDari(terdahulu, "timeline", true, []);
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_TIMELINE_HAPUS, async (tkx) => {
    const lama = await A.ambil(tkx, timeline, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_BARIS_TIDAK_ADA);
    const ctx = await muatKonteksKunci(tkx);
    await A.hapus(tkx, TINDAKAN, timeline, lama.id, { syarat: syarat(ctx) });
    return { timeline: lama.id, siklus: lama.siklus_id };
  });
  return hasilDari(r.hasil, "timeline", r.ulang, []);
}

/** Geser HST baris terpilih sebanyak `hari` (≠ 0). Baris tanpa HST dilewati dengan peringatan. */
export async function geserHst(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaGeserHst, isian);
  const hari = n.hari as number;
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TIMELINE_GESER);
  if (terdahulu) return hasilDari(terdahulu, "siklus", true, []);
  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_TIMELINE_GESER, async (tkx) => {
    const { s, ctx } = await musimTimeline(tkx, n.siklus_id);
    const menurutId = new Map((await barisMusim(tkx, s.id)).map((t) => [t.id, t]));
    const dipilih = n.ids.map((x) => {
      const t = menurutId.get(x);
      if (!t) throw new A.GalatData(PESAN_GESER_BUKAN_MUSIM);
      return t;
    });
    const tanpaHst = dipilih.filter((t) => t.hst == null).length;
    const digeser = dipilih.filter((t) => t.hst != null);
    for (const t of digeser) {
      const baru = t.hst! + hari;
      if (baru < HST_MIN || baru > HST_MAKS) throw new A.GalatData(pesanGeserKeluar(t.kegiatan ?? "", baru, HST_MIN, HST_MAKS));
    }
    for (const t of digeser) await A.ubah(tkx, TINDAKAN, timeline, t.id, { hst: t.hst! + hari }, { syarat: syarat(ctx) });
    peringatan = tanpaHst ? [{ kode: "W-TL-GESER-TANPA-HST", pesan: peringatanGeserTanpaHst(tanpaHst) }] : [];
    return { siklus: s.id, baris: String(digeser.length) };
  });
  return hasilDari(r.hasil, "siklus", r.ulang, peringatan);
}

/**
 * Naik/Turun satu baris di dalam kelompok HST-nya (ux W-2): tetangga = baris sebelum/sesudahnya dalam urutan tampil
 * dengan HST yang sama (HST kosong satu kelompok). Di tepi kelompok ditolak. Urutan berbeda → ditukar; sama → tetangga
 * digeser satu (±1) sehingga urutan tampil berbalik tanpa menomori ulang baris lain.
 */
export async function urutkanBarisTimeline(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaUrutkanBaris, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TIMELINE_URUT);
  if (terdahulu) return hasilDari(terdahulu, "timeline", true, []);
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_TIMELINE_URUT, async (tkx) => {
    const lama = await A.ambil(tkx, timeline, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_BARIS_TIDAK_ADA);
    const { ctx } = await musimTimeline(tkx, lama.siklus_id);
    const kelompok = urutTampil((await barisMusim(tkx, lama.siklus_id)).filter((t) => t.hst === lama.hst));
    const i = kelompok.findIndex((t) => t.id === lama.id);
    const j = n.arah === "naik" ? i - 1 : i + 1;
    if (j < 0) throw new A.GalatData(pesanUrutTepiAtas(lama.hst));
    if (j >= kelompok.length) throw new A.GalatData(pesanUrutTepiBawah(lama.hst));
    const tetangga = kelompok[j];
    if (tetangga.urutan !== lama.urutan) {
      await A.ubah(tkx, TINDAKAN, timeline, lama.id, { urutan: tetangga.urutan }, { syarat: syarat(ctx) });
      await A.ubah(tkx, TINDAKAN, timeline, tetangga.id, { urutan: lama.urutan }, { syarat: syarat(ctx) });
    } else {
      await A.ubah(tkx, TINDAKAN, timeline, tetangga.id, { urutan: tetangga.urutan + (n.arah === "naik" ? 1 : -1) }, { syarat: syarat(ctx) });
    }
    return { timeline: lama.id, siklus: lama.siklus_id };
  });
  return hasilDari(r.hasil, "timeline", r.ulang, []);
}

// ---------------------------------------------------------------------------
// Pakai templat dan Salin dari musim lain
// ---------------------------------------------------------------------------

/** Baris sumber (templat atau musim lain): fase sebagai nama. */
type BarisSumber = {
  hst: number | null;
  fase_nama: string | null;
  kegiatan: string | null;
  bahan_id: string | null;
  dosis_per_1000: number | null;
  satuan_dosis: "pakai" | "kemasan";
  tangki_per_1000: number | null;
  jenis_kerja_id: string | null;
  cara_aplikasi: string | null;
};
type FaseSumber = { nama: string; hst_mulai: number | null; tanda_panen: boolean; tanda_rambut: boolean };
const KOLOM_PARAMETER = [
  "umur_panen_awal_hst",
  "umur_panen_akhir_hst",
  "hari_rambut_ke_panen_awal",
  "hari_rambut_ke_panen_akhir",
  "potensi_hasil_min_ton_ha",
  "potensi_hasil_maks_ton_ha",
] as const;
type ParameterSumber = Record<(typeof KOLOM_PARAMETER)[number], number | null>;
export type SumberTimeline = { baris: BarisSumber[]; fase: FaseSumber[]; parameter: ParameterSumber | null };

/** Parameter agronomi (6 kolom) dari baris parameter musim atau templat; null bila semuanya kosong. */
export function ambilParameter(x: Partial<Record<(typeof KOLOM_PARAMETER)[number], number | null>> | null | undefined): ParameterSumber | null {
  if (!x) return null;
  const p = Object.fromEntries(KOLOM_PARAMETER.map((k) => [k, x[k] ?? null])) as ParameterSumber;
  return KOLOM_PARAMETER.some((k) => p[k] != null) ? p : null;
}

/**
 * Menulis baris sumber ke musim `s` (di dalam `tkx`). `ganti`: baris hidup musim itu dihapus lunak lebih dulu. Fase dan
 * parameter menurut D-8. Mengembalikan banyak baris dibuat dan peringatan.
 */
async function tulisSalinan(
  tkx: A.Konteks,
  s: BarisSiklus,
  ctx: KonteksKunci,
  sumber: SumberTimeline,
  cara: "ganti" | "tambah",
): Promise<{ n: number; peringatan: Peringatan[] }> {
  const peringatan: Peringatan[] = [];
  const bolehAtur = A.bolehKx(tkx, "atur_usaha");

  // Fase (D-8).
  const faseAda = await A.daftar(tkx, fase_tanam, { saring: eq(fase_tanam.siklus_id, s.id) });
  const faseMenurutNama = new Map(faseAda.map((f) => [bakuNama(f.nama), f.id]));
  // Fase panen musim tujuan (yang ada, atau yang dibuat di bawah): baris tanpa HST hanya sah di fase ini.
  let fasePanenId: string | null = faseAda.find((f) => f.tanda_panen)?.id ?? null;
  const dipakaiBaris = new Set(sumber.baris.map((b) => b.fase_nama).filter((x): x is string => !!x && !!rapiNama(x)));
  if (bolehAtur) {
    const defs = new Map<string, FaseSumber>();
    for (const f of sumber.fase) if (!defs.has(bakuNama(f.nama))) defs.set(bakuNama(f.nama), f);
    for (const nama of dipakaiBaris) if (!defs.has(bakuNama(nama))) defs.set(bakuNama(nama), { nama: rapiNama(nama), hst_mulai: null, tanda_panen: false, tanda_rambut: false });
    const ditambah: string[] = [];
    let adaPanen = faseAda.some((f) => f.tanda_panen);
    let adaRambut = faseAda.some((f) => f.tanda_rambut);
    const hstDipakai = new Set(faseAda.filter((f) => !f.tanda_panen && f.hst_mulai != null).map((f) => f.hst_mulai as number));
    let urutan = maksUrutan(faseAda);
    for (const [baku, f] of defs) {
      if (faseMenurutNama.has(baku)) continue;
      const nama = rapiNama(f.nama);
      let tanda_panen = f.tanda_panen;
      let tanda_rambut = f.tanda_rambut && !tanda_panen;
      if (tanda_panen && adaPanen) {
        tanda_panen = false;
        peringatan.push({ kode: "W-TL-FASE-TANDA", pesan: peringatanFaseTandaDilepas(nama, "panen") });
      }
      if (tanda_rambut && adaRambut) {
        tanda_rambut = false;
        peringatan.push({ kode: "W-TL-FASE-TANDA", pesan: peringatanFaseTandaDilepas(nama, "rambut") });
      }
      let hst_mulai = tanda_panen ? null : f.hst_mulai;
      if (hst_mulai != null && hstDipakai.has(hst_mulai)) {
        hst_mulai = null;
        peringatan.push({ kode: "W-TL-FASE-HST", pesan: peringatanFaseHstBentrok(nama) });
      }
      const baru = await A.buat(tkx, "atur_usaha", fase_tanam, { siklus_id: s.id, nama, hst_mulai, tanda_panen, tanda_rambut, urutan: ++urutan });
      faseMenurutNama.set(baku, baru.id);
      if (tanda_panen) {
        adaPanen = true;
        fasePanenId ??= baru.id;
      }
      if (tanda_rambut) adaRambut = true;
      if (hst_mulai != null) hstDipakai.add(hst_mulai);
      ditambah.push(nama);
    }
    if (ditambah.length) peringatan.push({ kode: "W-TL-FASE-DITAMBAH", pesan: peringatanFaseDitambah(ditambah) });

    // Parameter (D-8): hanya bila musim ini belum punya baris parameter.
    if (sumber.parameter) {
      const ada = await A.daftar(tkx, parameter_tanam, { saring: eq(parameter_tanam.siklus_id, s.id) });
      if (ada.length === 0) {
        await A.buat(tkx, "atur_usaha", parameter_tanam, { siklus_id: s.id, ...sumber.parameter });
        peringatan.push({ kode: "W-TL-PARAMETER", pesan: PERINGATAN_PARAMETER_DIISI });
      }
    }
  } else {
    const tanpa = [...new Map([...dipakaiBaris].filter((x) => !faseMenurutNama.has(bakuNama(x))).map((x) => [bakuNama(x), rapiNama(x)])).values()];
    if (tanpa.length) peringatan.push({ kode: "W-TL-FASE-TANPA-PADANAN", pesan: peringatanFaseTanpaPadanan(tanpa) });
  }

  // Bahan dan jenis kerja yang masih hidup.
  const bahanHidup = new Set<string>();
  const jkHidup = new Set<string>();
  for (const id of new Set(sumber.baris.map((b) => b.bahan_id).filter((x): x is string => !!x))) if (await A.ambil(tkx, bahan, id)) bahanHidup.add(id);
  for (const id of new Set(sumber.baris.map((b) => b.jenis_kerja_id).filter((x): x is string => !!x))) if (await A.ambil(tkx, jenis_kerja, id)) jkHidup.add(id);

  // Ganti: baris hidup lama dihapus lunak SESUDAH baris baru ditulis dan kaitannya dipindah (jadwal_abaikan merujuk
  // baris timeline dengan kunci tamu, jadi baris lama yang masih dirujuk tidak bisa dihapus lebih dulu).
  const lamaGanti = cara === "ganti" ? await barisMusim(tkx, s.id) : [];
  const baruGanti: BarisTimeline[] = [];

  let urutan = maksUrutan(await barisMusim(tkx, s.id));
  let bahanHilang = 0;
  let jkHilang = 0;
  let ditulis = 0;
  let tanpaHstDilewati = 0;
  for (const b of sumber.baris) {
    // Aturan simpan baris (HST boleh kosong hanya di fase panen) berlaku juga di sini: baris tanpa HST masuk ke fase
    // panen musim tujuan apa pun namanya; tanpa fase panen baris itu dilewati (bukan ditulis tanpa tanggal).
    let fase_id = b.fase_nama ? (faseMenurutNama.get(bakuNama(b.fase_nama)) ?? null) : null;
    if (b.hst == null) {
      if (!fasePanenId) {
        tanpaHstDilewati += 1;
        continue;
      }
      fase_id = fasePanenId;
    }
    const bahan_id = b.bahan_id && bahanHidup.has(b.bahan_id) ? b.bahan_id : null;
    const jenis_kerja_id = b.jenis_kerja_id && jkHidup.has(b.jenis_kerja_id) ? b.jenis_kerja_id : null;
    if (b.bahan_id && !bahan_id) bahanHilang += 1;
    if (b.jenis_kerja_id && !jenis_kerja_id) jkHilang += 1;
    const baru = await A.buat(tkx, TINDAKAN, timeline, {
      siklus_id: s.id,
      urutan: ++urutan,
      hst: b.hst,
      fase_id,
      kegiatan: b.kegiatan,
      bahan_id,
      dosis_per_1000: bahan_id ? b.dosis_per_1000 : null,
      satuan_dosis: bahan_id ? b.satuan_dosis : "pakai",
      tangki_per_1000: b.tangki_per_1000,
      jenis_kerja_id,
      cara_aplikasi: b.cara_aplikasi,
    });
    if (cara === "ganti") baruGanti.push(baru);
    ditulis += 1;
  }
  if (cara === "ganti") {
    const dipindah = await pindahkanKaitan(tkx, ctx, lamaGanti, baruGanti);
    if (dipindah.lepas) peringatan.push({ kode: "W-TL-KAITAN-LEPAS", pesan: peringatanKaitanLepas(dipindah.lepas) });
    for (const t of lamaGanti) await A.hapus(tkx, TINDAKAN, timeline, t.id, { syarat: syarat(ctx) });
  }
  if (bahanHilang) peringatan.push({ kode: "W-TL-BAHAN-HILANG", pesan: peringatanBahanHilang(bahanHilang) });
  if (jkHilang) peringatan.push({ kode: "W-TL-JK-HILANG", pesan: peringatanJenisKerjaHilang(jkHilang) });
  if (tanpaHstDilewati) peringatan.push({ kode: "W-TL-PANEN-TANPA-FASE", pesan: peringatanPanenTanpaHstDilewati(tanpaHstDilewati) });
  peringatan.push(...(await peringatanPanenGanda(tkx, s.id)));
  return { n: ditulis, peringatan };
}

/** Sumber dari templat (dibaca di `tkx`). Templat tidak ada → TidakDitemukan; diarsipkan atau tanpa baris → GalatData. */
export async function sumberTemplat(tkx: A.Konteks, templat_id: string): Promise<{ nama: string; sumber: SumberTimeline }> {
  const t = await A.ambil(tkx, templat_timeline, templat_id);
  if (!t) throw new A.TidakDitemukan(PESAN_TEMPLAT_TIDAK_ADA);
  if (t.diarsipkan) throw new A.GalatData(pesanTemplatArsip(A.bolehKx(tkx, "atur_usaha")));
  const baris = urutTampil(await A.daftar(tkx, templat_timeline_baris, { saring: eq(templat_timeline_baris.templat_id, t.id) }));
  if (baris.length === 0) throw new A.GalatData(PESAN_TEMPLAT_KOSONG);
  const fase = [...(await A.daftar(tkx, templat_fase, { saring: eq(templat_fase.templat_id, t.id) }))].sort((a, b) => a.urutan - b.urutan);
  return {
    nama: t.nama,
    sumber: {
      baris: baris.map((b) => ({ ...b, fase_nama: b.fase_nama })),
      fase: fase.map((f) => ({ nama: f.nama, hst_mulai: f.hst_mulai, tanda_panen: f.tanda_panen, tanda_rambut: f.tanda_rambut })),
      parameter: ambilParameter(t),
    },
  };
}

/** Sumber dari musim lain (boleh sudah ditutup). Tidak ada → GalatData (bocor S-5); tanpa baris → GalatData. */
export async function sumberMusimLain(tkx: A.Konteks, siklus_id: string, pesan: { tidakAda: string; kosong: string; tidakAdaGalat?: "data" | "tidak_ditemukan" }) {
  const s = await A.ambil(tkx, siklus, siklus_id);
  if (!s) throw pesan.tidakAdaGalat === "tidak_ditemukan" ? new A.TidakDitemukan(pesan.tidakAda) : new A.GalatData(pesan.tidakAda);
  const baris = urutTampil(await barisMusim(tkx, s.id));
  if (baris.length === 0) throw new A.GalatData(pesan.kosong);
  const fase = [...(await A.daftar(tkx, fase_tanam, { saring: eq(fase_tanam.siklus_id, s.id) }))].sort((a, b) => a.urutan - b.urutan);
  const namaFase = new Map(fase.map((f) => [f.id, f.nama]));
  const [param] = await A.daftar(tkx, parameter_tanam, { saring: eq(parameter_tanam.siklus_id, s.id) });
  return {
    s,
    baris,
    fase,
    sumber: {
      baris: baris.map((b) => ({ ...b, fase_nama: b.fase_id ? (namaFase.get(b.fase_id) ?? null) : null })),
      fase: fase.map((f) => ({ nama: f.nama, hst_mulai: f.hst_mulai, tanda_panen: f.tanda_panen, tanda_rambut: f.tanda_rambut })),
      parameter: ambilParameter(param),
    } satisfies SumberTimeline,
  };
}

/** Pakai templat. Isian `{siklus_id, templat_id, cara: ganti|tambah, sidik_lama}`. */
export async function terapkanTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaTerapkanTemplat, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TIMELINE_TEMPLAT);
  if (terdahulu) return hasilDari(terdahulu, "siklus", true, []);
  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_TIMELINE_TEMPLAT, async (tkx) => {
    const { s, ctx } = await musimTimeline(tkx, n.siklus_id);
    if (n.cara === "ganti" && (await sidikTimeline(tkx, s.id)) !== n.sidik_lama) throw new A.GalatData(PESAN_SIDIK_TIMELINE);
    const { sumber } = await sumberTemplat(tkx, n.templat_id);
    const h = await tulisSalinan(tkx, s, ctx, sumber, n.cara);
    peringatan = h.peringatan;
    return { siklus: s.id, templat_timeline: n.templat_id, baris: String(h.n) };
  });
  return hasilDari(r.hasil, "siklus", r.ulang, peringatan);
}

/** Salin dari musim lain. Isian `{dari_siklus_id, ke_siklus_id, cara, sidik_lama}`. */
export async function salinTimeline(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaSalinTimeline, isian);
  if (n.dari_siklus_id === n.ke_siklus_id) throw new A.GalatData(PESAN_SUMBER_SAMA);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_TIMELINE_SALIN);
  if (terdahulu) return hasilDari(terdahulu, "siklus", true, []);
  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_TIMELINE_SALIN, async (tkx) => {
    // Sumber lebih dulu (bocor S-5): asing atau kosong ditolak sebelum apa pun ditulis.
    const { sumber } = await sumberMusimLain(tkx, n.dari_siklus_id, { tidakAda: PESAN_SUMBER_TIDAK_ADA, kosong: PESAN_SUMBER_KOSONG });
    const { s, ctx } = await musimTimeline(tkx, n.ke_siklus_id);
    if (n.cara === "ganti" && (await sidikTimeline(tkx, s.id)) !== n.sidik_lama) throw new A.GalatData(PESAN_SIDIK_TIMELINE);
    const h = await tulisSalinan(tkx, s, ctx, sumber, n.cara);
    peringatan = h.peringatan;
    return { siklus: s.id, dari: n.dari_siklus_id, baris: String(h.n) };
  });
  return hasilDari(r.hasil, "siklus", r.ulang, peringatan);
}
