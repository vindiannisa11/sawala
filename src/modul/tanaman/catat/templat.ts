/**
 * Perintah templat timeline (rancangan Tahap 5 §4.2, D-3, D-8; keputusan kritik bocor S-5, cocok S-9).
 *
 * - Tindakan `atur_usaha` (hanya Pemodal) di BARIS PERTAMA; jenis kiriman sendiri per perintah: `templat_simpan`,
 *   `templat_buat`, `templat_ubah`, `templat_arsip`, `templat_hapus`, `templat_gandakan`, `templat_baris`,
 *   `templat_baris_hapus`, `templat_fase`, `templat_fase_hapus`.
 * - Templat tidak bermusim, jadi tidak ada kunci musim. Nama templat unik per kebun (tanpa beda huruf besar/kecil).
 * - Simpan sebagai templat: musim sumber boleh sudah ditutup; musim tidak dikenal → TidakDitemukan, musim tanpa baris →
 *   GalatData (bocor S-5), sebelum apa pun ditulis. Membawa parameter agronomi musim itu, fasenya, dan barisnya (fase
 *   menjadi nama, sumber "Musim {nama}").
 * - Fase templat: nama unik dalam templat; satu fase panen dan satu penanda keluar rambut; fase panen tanpa HST mulai;
 *   dua fase nonpanen tidak mulai di HST yang sama. Mengganti nama fase ikut mengganti nama fase di baris templat; fase
 *   yang dipakai baris tidak bisa dihapus.
 * - Hapus templat: baris dan fase lebih dulu, lalu templatnya, dalam satu transaksi (A.hapus menolak induk yang masih
 *   dirujuk).
 */
import { eq } from "drizzle-orm";
import * as A from "../../../inti/akses";
import type { HasilCatat, OpsiCatat, Peringatan } from "../../../inti/catat/bersama/hasil";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { parameter_tanam, templat_fase, templat_timeline, templat_timeline_baris } from "../skema";
import {
  SkemaArsipTemplat,
  SkemaBarisTemplat,
  SkemaFaseTemplat,
  SkemaGandakanTemplat,
  SkemaHapusBarisTemplat,
  SkemaHapusFaseTemplat,
  SkemaIdTemplat,
  SkemaSimpanSebagaiTemplat,
  SkemaTemplat,
  type IsianTemplat,
} from "./skema-timeline";
import { ambilParameter, bakuNama, periksaIsiBaris, rapiNama, sumberMusimLain, urai, urutTampil } from "./timeline";
import {
  PERINGATAN_FASE_PANEN_HST,
  PESAN_BARIS_TEMPLAT_TIDAK_ADA,
  PESAN_FASE_PANEN_DAN_RAMBUT,
  PESAN_FASE_PANEN_GANDA,
  PESAN_FASE_RAMBUT_GANDA,
  PESAN_FASE_TEMPLAT_TIDAK_ADA,
  PESAN_HST_WAJIB,
  PESAN_PINDAH_TEMPLAT,
  PESAN_SUMBER_TEMPLAT_KOSONG,
  PESAN_SUMBER_TEMPLAT_TIDAK_ADA,
  PESAN_TEMPLAT_TIDAK_ADA,
  namaSalinan,
  pesanFaseHstKembar,
  pesanFaseTemplatDipakai,
  pesanFaseTemplatKembar,
  pesanFaseTemplatPanenDipakai,
  pesanTemplatKembar,
  sumberMusim,
} from "./teks-timeline";

const TINDAKAN: A.Tindakan = "atur_usaha";
export const JENIS_TEMPLAT_SIMPAN = "templat_simpan";
export const JENIS_TEMPLAT_BUAT = "templat_buat";
export const JENIS_TEMPLAT_UBAH = "templat_ubah";
export const JENIS_TEMPLAT_ARSIP = "templat_arsip";
export const JENIS_TEMPLAT_HAPUS = "templat_hapus";
export const JENIS_TEMPLAT_GANDAKAN = "templat_gandakan";
export const JENIS_TEMPLAT_BARIS = "templat_baris";
export const JENIS_TEMPLAT_BARIS_HAPUS = "templat_baris_hapus";
export const JENIS_TEMPLAT_FASE = "templat_fase";
export const JENIS_TEMPLAT_FASE_HAPUS = "templat_fase_hapus";

type BarisTemplat = typeof templat_timeline.$inferSelect;

function hasilDari(ids: A.IdKiriman, utama: string, ulang: boolean, peringatan: Peringatan[]): HasilCatat {
  return { id: ids[utama] ?? "", ids, ulang, peringatan: ulang ? [] : peringatan };
}

/** Pembungkus umum: wajibBoleh → urai → kiriman terdahulu → sekaliKirim. */
async function jalankan<T, H extends A.IdKiriman>(
  kx: A.Konteks,
  isian: unknown,
  opsi: Pick<OpsiCatat, "kunci">,
  skema: Parameters<typeof urai<T>>[0],
  jenis: string | ((n: T) => string),
  utama: string,
  kerja: (tkx: A.Konteks, n: T, peringatan: Peringatan[]) => Promise<H>,
): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai<T>(skema, isian);
  const j = typeof jenis === "string" ? jenis : jenis(n);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, j);
  if (terdahulu) return hasilDari(terdahulu, utama, true, []);
  const peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, j, (tkx) => kerja(tkx, n, peringatan));
  return hasilDari(r.hasil, utama, r.ulang, peringatan);
}

async function ambilTemplat(tkx: A.Konteks, id: string): Promise<BarisTemplat> {
  const t = await A.ambil(tkx, templat_timeline, id);
  if (!t) throw new A.TidakDitemukan(PESAN_TEMPLAT_TIDAK_ADA);
  return t;
}

/** Nama templat unik per kebun (tanpa beda huruf besar/kecil), kecuali templat `kecuali` itu sendiri. */
async function periksaNamaUnik(tkx: A.Konteks, nama: string, kecuali?: string): Promise<void> {
  const semua = await A.daftar(tkx, templat_timeline);
  if (semua.some((t) => t.id !== kecuali && bakuNama(t.nama) === bakuNama(nama))) throw new A.GalatData(pesanTemplatKembar(rapiNama(nama)));
}

const daftarBaris = (tkx: A.Konteks, templat_id: string) =>
  A.daftar(tkx, templat_timeline_baris, { saring: eq(templat_timeline_baris.templat_id, templat_id) });
const daftarFase = (tkx: A.Konteks, templat_id: string) => A.daftar(tkx, templat_fase, { saring: eq(templat_fase.templat_id, templat_id) });
const maksUrutan = (xs: readonly { urutan: number }[]) => xs.reduce((m, x) => Math.max(m, x.urutan), 0);

// ---------------------------------------------------------------------------
// Templat
// ---------------------------------------------------------------------------

/** Simpan timeline sebuah musim sebagai templat. Isian `{siklus_id, nama, komoditas?, keterangan?}`. */
export async function simpanSebagaiTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaSimpanSebagaiTemplat, JENIS_TEMPLAT_SIMPAN, "templat_timeline", async (tkx, n) => {
    const { s, baris, fase } = await sumberMusimLain(tkx, n.siklus_id, {
      tidakAda: PESAN_SUMBER_TEMPLAT_TIDAK_ADA,
      kosong: PESAN_SUMBER_TEMPLAT_KOSONG,
      tidakAdaGalat: "tidak_ditemukan",
    });
    await periksaNamaUnik(tkx, n.nama);
    const [param] = await A.daftar(tkx, parameter_tanam, { saring: eq(parameter_tanam.siklus_id, s.id) });
    const t = await A.buat(tkx, TINDAKAN, templat_timeline, {
      nama: rapiNama(n.nama),
      komoditas: n.komoditas ?? s.komoditas,
      keterangan: n.keterangan,
      ...(ambilParameter(param) ?? {}),
    });
    for (const f of fase) {
      await A.buat(tkx, TINDAKAN, templat_fase, { templat_id: t.id, nama: f.nama, hst_mulai: f.hst_mulai, tanda_panen: f.tanda_panen, tanda_rambut: f.tanda_rambut, urutan: f.urutan });
    }
    const namaFase = new Map(fase.map((f) => [f.id, f.nama]));
    const sumber = sumberMusim(s.nama);
    let urutan = 0;
    for (const b of baris) {
      await A.buat(tkx, TINDAKAN, templat_timeline_baris, {
        templat_id: t.id,
        urutan: ++urutan,
        hst: b.hst,
        fase_nama: b.fase_id ? (namaFase.get(b.fase_id) ?? null) : null,
        kegiatan: b.kegiatan,
        bahan_id: b.bahan_id,
        dosis_per_1000: b.dosis_per_1000,
        satuan_dosis: b.satuan_dosis,
        tangki_per_1000: b.tangki_per_1000,
        jenis_kerja_id: b.jenis_kerja_id,
        cara_aplikasi: b.cara_aplikasi,
        sumber,
      });
    }
    return { templat_timeline: t.id, siklus: s.id };
  });
}

function nilaiTemplat(n: IsianTemplat) {
  return {
    nama: rapiNama(n.nama),
    komoditas: n.komoditas,
    keterangan: n.keterangan,
    umur_panen_awal_hst: n.umur_panen_awal_hst,
    umur_panen_akhir_hst: n.umur_panen_akhir_hst,
    hari_rambut_ke_panen_awal: n.hari_rambut_ke_panen_awal,
    hari_rambut_ke_panen_akhir: n.hari_rambut_ke_panen_akhir,
    potensi_hasil_min_ton_ha: n.potensi_hasil_min_ton_ha,
    potensi_hasil_maks_ton_ha: n.potensi_hasil_maks_ton_ha,
  };
}

/**
 * Tambah (`id` kosong, jenis `templat_buat`) atau Ubah (`id` terisi, jenis `templat_ubah`) templat beserta parameter
 * agronominya. Isian lengkap: `{id?, nama, komoditas?, keterangan?, umur_panen_awal_hst?, …, potensi_hasil_maks_ton_ha?}`.
 */
export async function simpanTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaTemplat, (n) => (n.id ? JENIS_TEMPLAT_UBAH : JENIS_TEMPLAT_BUAT), "templat_timeline", async (tkx, n) => {
    const nilai = nilaiTemplat(n);
    if (n.id) {
      const lama = await ambilTemplat(tkx, n.id);
      await periksaNamaUnik(tkx, nilai.nama, lama.id);
      const berubah = Object.fromEntries(Object.entries(nilai).filter(([k, v]) => lama[k as keyof typeof nilai] !== v));
      if (Object.keys(berubah).length) await A.ubah(tkx, TINDAKAN, templat_timeline, lama.id, berubah);
      return { templat_timeline: lama.id };
    }
    await periksaNamaUnik(tkx, nilai.nama);
    return { templat_timeline: (await A.buat(tkx, TINDAKAN, templat_timeline, nilai)).id };
  });
}

/** Tambah templat (rancangan §4.2 `buatTemplat`): `simpanTemplat` tanpa `id`. */
export async function buatTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const o = (isian ?? {}) as Record<string, unknown>;
  if (o.id) throw new A.GalatData("Templat baru tidak boleh membawa id.");
  return simpanTemplat(kx, isian, opsi);
}

/** Ubah templat (rancangan §4.2 `ubahTemplat`): `simpanTemplat` dengan `id`. */
export async function ubahTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const o = (isian ?? {}) as Record<string, unknown>;
  if (!o.id) throw new A.GalatData("Pilih templat yang diubah.");
  return simpanTemplat(kx, isian, opsi);
}

/** Arsipkan (`diarsipkan` dicentang) atau pulihkan templat. Isian `{id, diarsipkan}`. */
export async function arsipkanTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaArsipTemplat, JENIS_TEMPLAT_ARSIP, "templat_timeline", async (tkx, n) => {
    const lama = await ambilTemplat(tkx, n.id);
    if (lama.diarsipkan !== n.diarsipkan) await A.ubah(tkx, TINDAKAN, templat_timeline, lama.id, { diarsipkan: n.diarsipkan });
    return { templat_timeline: lama.id };
  });
}

/** Hapus templat beserta baris dan fasenya (hapus lunak, satu transaksi). Isian `{id}`. */
export async function hapusTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaIdTemplat, JENIS_TEMPLAT_HAPUS, "templat_timeline", async (tkx, n) => {
    const lama = await ambilTemplat(tkx, n.id);
    for (const b of await daftarBaris(tkx, lama.id)) await A.hapus(tkx, TINDAKAN, templat_timeline_baris, b.id);
    for (const f of await daftarFase(tkx, lama.id)) await A.hapus(tkx, TINDAKAN, templat_fase, f.id);
    await A.hapus(tkx, TINDAKAN, templat_timeline, lama.id);
    return { templat_timeline: lama.id };
  });
}

/** Gandakan templat (fase dan baris ikut; tanpa kode isi awal, tidak diarsipkan). Isian `{id, nama?}`. */
export async function gandakanTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaGandakanTemplat, JENIS_TEMPLAT_GANDAKAN, "templat_timeline", async (tkx, n) => {
    const lama = await ambilTemplat(tkx, n.id);
    const nama = rapiNama(n.nama ?? namaSalinan(lama.nama));
    await periksaNamaUnik(tkx, nama);
    const t = await A.buat(tkx, TINDAKAN, templat_timeline, {
      nama,
      komoditas: lama.komoditas,
      keterangan: lama.keterangan,
      ...(ambilParameter(lama) ?? {}),
    });
    for (const f of await daftarFase(tkx, lama.id)) {
      await A.buat(tkx, TINDAKAN, templat_fase, { templat_id: t.id, nama: f.nama, hst_mulai: f.hst_mulai, tanda_panen: f.tanda_panen, tanda_rambut: f.tanda_rambut, urutan: f.urutan });
    }
    for (const b of urutTampil(await daftarBaris(tkx, lama.id))) {
      await A.buat(tkx, TINDAKAN, templat_timeline_baris, {
        templat_id: t.id,
        urutan: b.urutan,
        hst: b.hst,
        fase_nama: b.fase_nama,
        kegiatan: b.kegiatan,
        bahan_id: b.bahan_id,
        dosis_per_1000: b.dosis_per_1000,
        satuan_dosis: b.satuan_dosis,
        tangki_per_1000: b.tangki_per_1000,
        jenis_kerja_id: b.jenis_kerja_id,
        cara_aplikasi: b.cara_aplikasi,
        sumber: b.sumber,
      });
    }
    return { templat_timeline: t.id, dari: lama.id };
  });
}

// ---------------------------------------------------------------------------
// Baris templat
// ---------------------------------------------------------------------------

/**
 * Tambah (`id` kosong) atau Ubah baris templat. Isian `{id?, templat_id, hst?, fase_nama?, kegiatan, bahan_id?,
 * dosis_per_1000?, satuan_dosis, tangki_per_1000?, jenis_kerja_id?, cara_aplikasi?, sumber?}`. HST boleh kosong hanya
 * bila fasenya fase panen templat itu.
 */
export async function simpanBarisTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaBarisTemplat, JENIS_TEMPLAT_BARIS, "templat_timeline_baris", async (tkx, n, peringatan) => {
    const lama = n.id ? await A.ambil(tkx, templat_timeline_baris, n.id) : null;
    if (n.id && !lama) throw new A.TidakDitemukan(PESAN_BARIS_TEMPLAT_TIDAK_ADA);
    if (lama && lama.templat_id !== n.templat_id) throw new A.GalatData(PESAN_PINDAH_TEMPLAT);
    const t = await ambilTemplat(tkx, n.templat_id);
    const fase_nama = n.fase_nama ? rapiNama(n.fase_nama) : null;
    if (n.hst == null) {
      const fase = fase_nama ? (await daftarFase(tkx, t.id)).find((f) => bakuNama(f.nama) === bakuNama(fase_nama)) : undefined;
      if (!fase?.tanda_panen) throw new A.GalatData(PESAN_HST_WAJIB);
    }
    const { isi, peringatan: w } = await periksaIsiBaris(tkx, n, lama);
    peringatan.push(...w);
    const nilai = { ...isi, fase_nama, sumber: n.sumber };
    if (lama) {
      const berubah = Object.fromEntries(Object.entries(nilai).filter(([k, v]) => lama[k as keyof typeof nilai] !== v));
      if (Object.keys(berubah).length) await A.ubah(tkx, TINDAKAN, templat_timeline_baris, lama.id, berubah);
      return { templat_timeline_baris: lama.id, templat_timeline: t.id };
    }
    const urutan = maksUrutan(await daftarBaris(tkx, t.id)) + 1;
    const baru = await A.buat(tkx, TINDAKAN, templat_timeline_baris, { ...nilai, templat_id: t.id, urutan });
    return { templat_timeline_baris: baru.id, templat_timeline: t.id };
  });
}

/** Hapus baris templat. Isian `{id}`. */
export async function hapusBarisTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaHapusBarisTemplat, JENIS_TEMPLAT_BARIS_HAPUS, "templat_timeline_baris", async (tkx, n) => {
    const lama = await A.ambil(tkx, templat_timeline_baris, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_BARIS_TEMPLAT_TIDAK_ADA);
    await A.hapus(tkx, TINDAKAN, templat_timeline_baris, lama.id);
    return { templat_timeline_baris: lama.id, templat_timeline: lama.templat_id };
  });
}

// ---------------------------------------------------------------------------
// Fase templat
// ---------------------------------------------------------------------------

type NilaiFaseTemplat = { nama: string; hst_mulai: number | null; tanda_panen: boolean; tanda_rambut: boolean };

/** Aturan himpunan fase satu templat (fungsi murni; `baru` sudah dinormalkan). */
export function periksaFaseTemplat(baru: NilaiFaseTemplat, lain: readonly NilaiFaseTemplat[]): string | null {
  if (baru.tanda_panen && baru.tanda_rambut) return PESAN_FASE_PANEN_DAN_RAMBUT;
  if (lain.some((f) => bakuNama(f.nama) === bakuNama(baru.nama))) return pesanFaseTemplatKembar(baru.nama);
  if (baru.tanda_panen && lain.some((f) => f.tanda_panen)) return PESAN_FASE_PANEN_GANDA;
  if (baru.tanda_rambut && lain.some((f) => f.tanda_rambut)) return PESAN_FASE_RAMBUT_GANDA;
  if (!baru.tanda_panen && baru.hst_mulai != null) {
    const ada = lain.find((f) => !f.tanda_panen && f.hst_mulai === baru.hst_mulai);
    if (ada) return pesanFaseHstKembar(ada.nama);
  }
  return null;
}

/** Tambah (`id` kosong) atau Ubah fase templat. Isian `{id?, templat_id, nama, hst_mulai?, tanda_panen, tanda_rambut, urutan?}`. */
export async function simpanFaseTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaFaseTemplat, JENIS_TEMPLAT_FASE, "templat_fase", async (tkx, n, peringatan) => {
    const lama = n.id ? await A.ambil(tkx, templat_fase, n.id) : null;
    if (n.id && !lama) throw new A.TidakDitemukan(PESAN_FASE_TEMPLAT_TIDAK_ADA);
    if (lama && lama.templat_id !== n.templat_id) throw new A.GalatData(PESAN_PINDAH_TEMPLAT);
    const t = await ambilTemplat(tkx, n.templat_id);
    const nilai: NilaiFaseTemplat = {
      nama: rapiNama(n.nama),
      hst_mulai: n.tanda_panen ? null : n.hst_mulai,
      tanda_panen: n.tanda_panen,
      tanda_rambut: n.tanda_rambut,
    };
    if (n.tanda_panen && n.hst_mulai != null) peringatan.push({ kode: "W-FASE-PANEN-HST", pesan: PERINGATAN_FASE_PANEN_HST });
    const semua = await daftarFase(tkx, t.id);
    const galat = periksaFaseTemplat(
      nilai,
      semua.filter((f) => f.id !== lama?.id),
    );
    if (galat) throw new A.GalatData(galat);
    // Baris templat tanpa HST hanya sah di fase panen (simpanBarisTemplat): tanda panen tidak dilepas selama dipakai.
    if (lama?.tanda_panen && !nilai.tanda_panen) {
      const tanpaHst = (await daftarBaris(tkx, t.id)).filter((b) => b.hst == null && b.fase_nama && bakuNama(b.fase_nama) === bakuNama(lama.nama)).length;
      if (tanpaHst) throw new A.GalatData(pesanFaseTemplatPanenDipakai(tanpaHst));
    }
    if (lama) {
      const tulis = { ...nilai, urutan: n.urutan ?? lama.urutan };
      const berubah = Object.fromEntries(Object.entries(tulis).filter(([k, v]) => lama[k as keyof typeof tulis] !== v));
      if (Object.keys(berubah).length) await A.ubah(tkx, TINDAKAN, templat_fase, lama.id, berubah);
      // Ganti nama: baris templat yang memakai nama lama ikut diganti.
      if (lama.nama !== nilai.nama) {
        for (const b of await daftarBaris(tkx, t.id)) {
          if (b.fase_nama && bakuNama(b.fase_nama) === bakuNama(lama.nama)) await A.ubah(tkx, TINDAKAN, templat_timeline_baris, b.id, { fase_nama: nilai.nama });
        }
      }
      return { templat_fase: lama.id, templat_timeline: t.id };
    }
    const urutan = n.urutan ?? maksUrutan(semua) + 1;
    const baru = await A.buat(tkx, TINDAKAN, templat_fase, { ...nilai, templat_id: t.id, urutan });
    return { templat_fase: baru.id, templat_timeline: t.id };
  });
}

/** Hapus fase templat; ditolak bila dipakai baris templat. Isian `{id}`. */
export async function hapusFaseTemplat(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  return jalankan(kx, isian, opsi, SkemaHapusFaseTemplat, JENIS_TEMPLAT_FASE_HAPUS, "templat_fase", async (tkx, n) => {
    const lama = await A.ambil(tkx, templat_fase, n.id);
    if (!lama) throw new A.TidakDitemukan(PESAN_FASE_TEMPLAT_TIDAK_ADA);
    const dipakai = (await daftarBaris(tkx, lama.templat_id)).filter((b) => b.fase_nama && bakuNama(b.fase_nama) === bakuNama(lama.nama)).length;
    if (dipakai) throw new A.GalatData(pesanFaseTemplatDipakai(dipakai));
    await A.hapus(tkx, TINDAKAN, templat_fase, lama.id);
    return { templat_fase: lama.id, templat_timeline: lama.templat_id };
  });
}
