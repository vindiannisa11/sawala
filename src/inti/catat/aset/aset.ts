/**
 * Perintah Buku › Aset (rancangan Tahap 4 §4.4, D-20; catatan-anggaran-aset §2.5; keputusan kritik: bocor W-1, S-6,
 * S-7; akuntansi S-1).
 *
 * - Semua perintah memakai Tindakan `atur_usaha` (hanya Pemodal), diperiksa di BARIS PERTAMA (bocor W-1): Pengelola
 *   ditolak sebelum isian atau angka apa pun dibaca, jadi pesannya tidak pernah membawa angka. Aset baru dari Catat
 *   belanja tetap memakai tindakan belanjanya (`catat/belanja/belanja.ts`), tidak lewat berkas ini.
 * - Setiap perintah punya jenis kiriman sendiri (bocor S-7): `aset`, `ubah_aset`, `tautkan_aset`, `hapus_aset`.
 * - `buatAset` membuat aset DAN menautkan transaksi pilihan dalam satu `sekaliKirim` (bocor S-6, "Jadikan aset baru"):
 *   kiriman ulang memberi satu aset dengan tautan yang sama.
 * - Menautkan / melepas (`tautkanAset`, juga dipakai `buatAset`), per baris di dalam transaksi tulis:
 *   1. `A.ambil` + `A.transaksiTerlihat`; gagal → seluruh kiriman batal (TidakDitemukan);
 *   2. baris yang sudah dalam keadaan tujuan dilewati (tanpa riwayat);
 *   3. kunci musim (`alasanTerkunci("transaksi")`, juga untuk melepas): `aset_id` TIDAK dikecualikan (D-20 *pemilik*);
 *   4. menautkan: `periksaTransaksi` sebagai satu-satunya sumber aturan peran Alat/Infrastruktur;
 *   5. yang ditulis HANYA `{ aset_id }` lewat `A.ubah` (kolom lain baris itu tidak disentuh).
 * - Peringatan akuntansi S-1 (tidak menghalangi): kunci musim tidak melindungi penyusutan musim yang sudah ditutup,
 *   karena baris Investasi alat jarang bermusim. Bila perubahan menggeser AS-4 (akumulasi penyusutan, NR-2.5 dan
 *   NR-5.5), padahal BH-2 tersimpan tetap, perintah memberi tahu besarnya. AS-4 hanya bergerak bila ada musim ditutup
 *   bertanggal tutup ≥ tanggal perolehan, jadi syarat "tanggal tertaut paling awal ≤ tanggal tutup terakhir" tercakup.
 *   Hapus aset tidak perlu peringatan: aset yang boleh dihapus tidak punya transaksi tertaut, jadi AS-4-nya 0.
 * - Di dalam kerja hanya `tkx` (akses/kirim.ts).
 */
import { eq } from "drizzle-orm";
import type { z } from "zod";
import * as A from "@/inti/akses";
import { aset, transaksi } from "@/inti/skema";
import { buatKonteksHitung, hitungAset, type DataHitung, type Tanggal } from "@/inti/hitung";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { alasanTerkunci, muatKonteksKunci, type KonteksKunci } from "../bersama/kunci-musim";
import { periksaTransaksi } from "../bersama/transaksi";
import { SkemaBuatAset, SkemaHapusAset, SkemaTautkanAset, SkemaUbahAset } from "./skema";

const TINDAKAN: A.Tindakan = "atur_usaha";
/** Setengah satuan desimal ke-4 (umur di lembar Ubah = formatAngka 4 desimal), ditambah ruang galat floating point. */
const TOLERANSI_UMUR = 0.00005 + 1e-12;

/** Jenis buku kiriman per perintah (bocor S-7). */
export const JENIS_KIRIM_ASET = "aset";
export const JENIS_UBAH_ASET = "ubah_aset";
export const JENIS_TAUTKAN_ASET = "tautkan_aset";
export const JENIS_HAPUS_ASET = "hapus_aset";

export const PESAN_ASET_TERTAUT = "Lepaskan dulu transaksi yang tertaut ke aset ini.";
export const PESAN_ASET_TIDAK_ADA = "Aset tidak ditemukan di kebun ini.";
export const PESAN_TRANSAKSI_TIDAK_DITEMUKAN = "Sebagian transaksi tidak ditemukan atau sudah dihapus. Muat ulang halaman lalu coba lagi.";

export type OpsiAset = Pick<OpsiCatat, "hariIni" | "kunci">;

export type HasilTautkanAset = {
  /** Aset tujuan; null = dilepas. */
  aset_id: string | null;
  /** Baris yang benar-benar berubah (0 pada kiriman ulang). */
  berubah: number;
  /** Baris yang dilewati karena sudah dalam keadaan tujuan. */
  tetap: number;
  ulang: boolean;
  peringatan: Peringatan[];
};

export type HasilHapusAset = { id: string; ulang: boolean };

// ---------------------------------------------------------------------------
// Bantuan
// ---------------------------------------------------------------------------

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

function objek(isian: unknown): Record<string, unknown> {
  return isian && typeof isian === "object" && !Array.isArray(isian) ? (isian as Record<string, unknown>) : {};
}

/** Ada musim produksi yang ditutup (status atau tutup buku berlaku): hanya saat itu AS-4 bisa bergeser. */
function adaMusimDitutup(d: DataHitung): boolean {
  return d.tutup_buku.length > 0 || d.siklus.some((s) => s.status === "ditutup");
}

function akumulasi(d: DataHitung, hariIni: Tanggal): number {
  return hitungAset(buatKonteksHitung(d, { hariIni, setia: false })).akumulasi;
}

/**
 * Bahan peringatan akuntansi S-1: data sebelum perubahan (null bila tidak ada musim ditutup, sehingga AS-4 tidak
 * mungkin bergeser dan pemuatan kedua dilewati).
 */
async function sebelumUbah(tkx: A.Konteks): Promise<DataHitung | null> {
  const d = await A.muatDataHitung(tkx);
  return adaMusimDitutup(d) ? d : null;
}

/** Peringatan W-SUSUT bila AS-4 bergeser sedikitnya setengah rupiah. Dipanggil sesudah menulis, dengan `tkx`. */
async function peringatanSusut(tkx: A.Konteks, sebelum: DataHitung | null, hariIni: Tanggal): Promise<Peringatan[]> {
  if (!sebelum) return [];
  const beda = akumulasi(await A.muatDataHitung(tkx), hariIni) - akumulasi(sebelum, hariIni);
  if (!(Math.abs(beda) >= 0.5)) return [];
  return [
    {
      kode: "W-SUSUT",
      pesan: `Penyusutan musim yang sudah ditutup tidak berubah; akumulasi penyusutan di neraca berubah ${rupiahBertanda(beda)}.`,
    },
  ];
}

/**
 * Menautkan (`asetId` terisi) atau melepas (`null`) transaksi `ids` di dalam transaksi tulis `tkx`. Satu baris yang
 * tidak ditemukan atau tidak terlihat membatalkan seluruh kiriman.
 */
async function tautkanDalam(tkx: A.Konteks, asetId: string | null, ids: readonly string[]): Promise<{ berubah: number; tetap: number }> {
  if (asetId && !(await A.ambil(tkx, aset, asetId))) throw new A.GalatData(PESAN_ASET_TIDAK_ADA);
  let ctx: KonteksKunci | null = null;
  let berubah = 0;
  let tetap = 0;
  for (const id of ids) {
    const lama = await A.ambil(tkx, transaksi, id);
    if (!lama || !A.transaksiTerlihat(tkx, lama)) throw new A.TidakDitemukan(PESAN_TRANSAKSI_TIDAK_DITEMUKAN);
    if ((lama.aset_id ?? null) === asetId) {
      tetap++;
      continue;
    }
    ctx ??= await muatKonteksKunci(tkx);
    const alasan = alasanTerkunci("transaksi", lama, ctx);
    if (alasan) throw new A.GalatData(`${lama.no_bukti}: ${alasan}`);
    // Aturan peran Alat/Infrastruktur tetap satu sumber (periksaTransaksi); nilai rapiannya TIDAK ditulis.
    if (asetId) await periksaTransaksi(tkx, { aset_id: asetId }, lama);
    await A.ubah(tkx, TINDAKAN, transaksi, id, { aset_id: asetId });
    berubah++;
  }
  return { berubah, tetap };
}

// ---------------------------------------------------------------------------
// Perintah
// ---------------------------------------------------------------------------

/**
 * Membuat aset (nama, umur, catatan) dan, bila ada `transaksi_ids`, menautkannya dalam kiriman yang sama
 * ("Jadikan aset baru" di panel #belum-terkait).
 */
export async function buatAset(kx: A.Konteks, isian: unknown, opsi: OpsiAset): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaBuatAset, isian);
  const ids = [...new Set(n.transaksi_ids)];
  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_ASET, async (tkx) => {
    const sebelum = ids.length ? await sebelumUbah(tkx) : null;
    const b = await A.buat(tkx, TINDAKAN, aset, { nama: n.nama, umur_tahun: n.umur_tahun, catatan: n.catatan });
    const t = ids.length ? await tautkanDalam(tkx, b.id, ids) : { berubah: 0, tetap: 0 };
    peringatan = await peringatanSusut(tkx, sebelum, opsi.hariIni);
    return { aset: b.id, ditautkan: String(t.berubah) };
  });
  return { id: hasil.aset, ids: { aset: hasil.aset }, ulang, peringatan: ulang ? [] : peringatan };
}

/**
 * Mengubah nama, umur pakai, dan catatan aset. Kolom yang tidak dikirim tetap seperti semula. Isi yang sama dengan
 * baris lama tidak ditulis (tanpa riwayat baru).
 */
export async function ubahAset(kx: A.Konteks, isian: unknown, opsi: OpsiAset): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const masuk = objek(isian);
  const id = typeof masuk.id === "string" ? masuk.id : "";
  const lama = id ? await A.ambil(kx, aset, id) : null;
  if (!lama) throw new A.TidakDitemukan(PESAN_ASET_TIDAK_ADA);
  const n = urai(SkemaUbahAset, { nama: lama.nama, umur_tahun: lama.umur_tahun, catatan: lama.catatan, ...masuk });
  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_UBAH_ASET, async (tkx) => {
    const kini = await A.ambil(tkx, aset, n.id);
    if (!kini) throw new A.TidakDitemukan(PESAN_ASET_TIDAK_ADA);
    const baru = { nama: n.nama, umur_tahun: n.umur_tahun, catatan: n.catatan };
    // Lembar Ubah menampilkan umur dengan 4 desimal (formatAngka). Nilai kiriman yang sama dengan umur tersimpan sesudah
    // pembulatan tampilan itu berarti "tidak diubah": umur mentah (mis. 2/3) dipertahankan, jadi penyusutan tidak bergeser.
    if (kini.umur_tahun != null && baru.umur_tahun != null && Math.abs(baru.umur_tahun - kini.umur_tahun) <= TOLERANSI_UMUR) {
      baru.umur_tahun = kini.umur_tahun;
    }
    if (kini.nama === baru.nama && (kini.umur_tahun ?? null) === baru.umur_tahun && (kini.catatan ?? null) === baru.catatan) {
      return { aset: n.id };
    }
    const sebelum = (kini.umur_tahun ?? null) !== baru.umur_tahun ? await sebelumUbah(tkx) : null;
    await A.ubah(tkx, TINDAKAN, aset, n.id, baru);
    peringatan = await peringatanSusut(tkx, sebelum, opsi.hariIni);
    return { aset: n.id };
  });
  return { id: hasil.aset, ids: { aset: hasil.aset }, ulang, peringatan: ulang ? [] : peringatan };
}

/** Menautkan transaksi ke aset (`aset_id` terisi) atau melepasnya (`aset_id` kosong). */
export async function tautkanAset(kx: A.Konteks, isian: unknown, opsi: OpsiAset): Promise<HasilTautkanAset> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaTautkanAset, isian);
  const ids = [...new Set(n.transaksi_ids)];
  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_TAUTKAN_ASET, async (tkx) => {
    const sebelum = await sebelumUbah(tkx);
    const t = await tautkanDalam(tkx, n.aset_id, ids);
    peringatan = t.berubah ? await peringatanSusut(tkx, sebelum, opsi.hariIni) : [];
    return { aset: n.aset_id ?? "", berubah: String(t.berubah), tetap: String(t.tetap) };
  });
  return {
    aset_id: hasil.aset || null,
    berubah: ulang ? 0 : Number(hasil.berubah),
    tetap: Number(hasil.tetap),
    ulang,
    peringatan: ulang ? [] : peringatan,
  };
}

/** Menghapus aset (hapus lunak). Ditolak selama masih ada transaksi hidup yang tertaut. */
export async function hapusAset(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiAset, "kunci"> = {}): Promise<HasilHapusAset> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaHapusAset, isian);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_HAPUS_ASET, async (tkx) => {
    const tertaut = await A.daftar(tkx, transaksi, { saring: eq(transaksi.aset_id, n.id), batas: 1 });
    if (tertaut.length) throw new A.GalatData(PESAN_ASET_TERTAUT);
    await A.hapus(tkx, TINDAKAN, aset, n.id);
    return { aset: n.id };
  });
  return { id: hasil.aset, ulang };
}
