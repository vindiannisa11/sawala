/**
 * Hutang dan pembayarannya (Tahap 2 S13; RANCANGAN §5.4, §5.7, §7.4; ATURAN HT-1..HT-6).
 *
 * - Semua perintah memakai Tindakan `kelola_dana_hutang` (hanya Pemodal). Hutang tidak terkunci musim (alur U-3);
 *   pembayarannya (transaksi cicilan) terkunci seperti transaksi lain.
 * - `catatHutang` juga melayani "Buat hutang sisa" (`transaksi_asal_id` = transaksi DP hidup tanpa hutang hidup lain);
 *   aturannya di `periksaHutang` (S0), dijalankan di dalam transaksi tulis yang sama dengan penyisipan.
 * - `bayarHutang` menulis transaksi berstatus cicilan_hutang dengan hutang_id, lewat `periksaTransaksi`,
 *   `tindakanTransaksi`, dan `nomorBuktiBerikut` seperti belanja. Kolom yang tidak dikirim diisi bawaan dari hutang
 *   dan transaksi asalnya (`isianBayarHutang`); musim asal yang sudah ditutup diganti Umum (Kritik 5).
 * - Pembayaran diubah atau dihapus lewat `ubahBayarHutang` / `hapusBayarHutang` (status dan hutang tetap), bukan
 *   lewat formulir belanja.
 * - Hutang yang sudah punya pembayaran tidak bisa dihapus; transaksi DP yang menjadi asal hutang juga tidak
 *   (`alasanAsalHutang` memberi pesannya untuk hapusBelanja).
 * - Bahan peringatan dikumpulkan SEBELUM sekaliKirim (hitungUsaha memakai konteks luar); di dalam kerja hanya `tkx`.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import * as A from "@/inti/akses";
import { hutang, transaksi, sub_kategori, kategori, unit, tahun_usaha } from "@/inti/skema";
import { formatRupiah } from "@/inti/angka";
import type { Tanggal } from "@/inti/hitung/jenis";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { periksaHutang, type BarisHutang } from "../bersama/hutang";
import { alasanTerkunci, KONTEKS_KUNCI_KOSONG, muatKonteksKunci } from "../bersama/kunci-musim";
import { gabungPeringatan, peringatanGanda, peringatanTalangan, peringatanTanggal } from "../bersama/peringatan";
import { syaratEntri } from "../bersama/syarat";
import { periksaTransaksi, type BarisTransaksi, type IsianTransaksi } from "../bersama/transaksi";
import { tindakanTransaksi, tindakanUbahTransaksi } from "../bersama/tindakan";
import { hapusLampiranPemilik } from "../bersama/lampiran";
import {
  KOLOM_BAWAAN_BAYAR,
  nilaiBayar,
  SkemaBayarHutang,
  SkemaHutang,
  type IsianBayarHutang,
  type IsianHutang,
} from "./skema";

const TINDAKAN: A.Tindakan = "kelola_dana_hutang";

/** Jenis buku kiriman (sama untuk catat dan ubah, §3.2). */
export const JENIS_KIRIM_HUTANG = "hutang";
export const JENIS_HAPUS_HUTANG = "hapus_hutang";
export const JENIS_BAYAR_HUTANG = "bayar_hutang";
export const JENIS_HAPUS_BAYAR_HUTANG = "hapus_bayar_hutang";

export const PESAN_HUTANG_DIBAYAR = "Hutang ini sudah punya pembayaran. Hapus pembayarannya dulu.";
export const PESAN_BUKAN_CICILAN = "Transaksi ini bukan pembayaran hutang.";

export type OpsiHapusHutang = { kunci?: string };
export type HasilHapusHutang = { id: string; ulang: boolean };
export type { BarisHutang };

/** Bawaan lembar Bayar (S13) untuk satu hutang. */
export type BawaanBayarHutang = {
  hutang_id: string;
  tanggal: Tanggal;
  /** HT-2 sisa bila > 0; null bila sudah lunas (pengguna mengisi sendiri). */
  jumlah: number | null;
  /** HT-2 sisa sebelum pembayaran ini (bisa negatif: kelebihan bayar). */
  sisa: number;
  dibayar_ke: string | null;
  sub_kategori_id: string | null;
  lingkup_unit: "unit" | "umum";
  unit_id: string | null;
  siklus_id: string | null;
  tahun_usaha_id: string | null;
  sumber_dana: "kas_pemodal" | "dana_operasional";
  uraian: string | null;
};

/** Bawaan Buat hutang sisa dari transaksi DP. `jumlah_awal` diisi pengguna (sisa yang belum dibayar). */
export type BawaanHutangSisa = Omit<IsianHutang, "jumlah_awal"> & { jumlah_awal: null; no_bukti_asal: string };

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

async function sudahTerkirim(kx: A.Konteks, kunci: string | undefined): Promise<boolean> {
  return kunci ? (await A.hasilKiriman(kx, kunci)) !== null : false;
}

/** Rujukan hidup di kebun ini; yang nonaktif hanya boleh bila sama dengan nilai lama. */
async function rujukanAktif<T extends A.TabelUsaha>(kx: A.Konteks, tabel: T, id: string | null | undefined, lamaId: string | null | undefined, label: string) {
  if (!id) return null;
  const r = (await A.ambil(kx, tabel, id)) as (T["$inferSelect"] & { aktif?: boolean }) | null;
  if (!r) throw new A.GalatData(`${label} tidak ditemukan di kebun ini.`);
  if (r.aktif === false && id !== lamaId) throw new A.GalatData(`${label} sudah nonaktif. Pilih yang lain.`);
  return r;
}

function kolomHutang(h: BarisHutang): IsianHutang {
  return {
    tanggal: h.tanggal,
    pihak: h.pihak,
    uraian: h.uraian,
    jumlah_awal: h.jumlah_awal,
    jatuh_tempo: h.jatuh_tempo,
    terkait: h.terkait,
    tahun_usaha_id: h.tahun_usaha_id,
    unit_id: h.unit_id,
    transaksi_asal_id: h.transaksi_asal_id,
    catatan: h.catatan,
  };
}

/** `tanggalLama`: pada perubahan, W-TGL hanya bila tanggalnya ikut diubah. */
function peringatanHutang(n: IsianHutang, hariIni: Tanggal, dibayar: number | null, tanggalLama?: Tanggal): Peringatan[] {
  const p: Peringatan[] = n.tanggal === tanggalLama ? [] : [...peringatanTanggal(n.tanggal, hariIni)];
  if (n.jatuh_tempo && n.jatuh_tempo < n.tanggal) p.push({ kode: "W-JATUH-TEMPO", pesan: "Jatuh tempo lebih awal dari tanggal hutang." });
  if (dibayar != null && dibayar > n.jumlah_awal) {
    p.push({ kode: "W-LEBIH-BAYAR", pesan: `Pembayaran yang sudah tercatat (${formatRupiah(dibayar)}) melebihi jumlah hutang; selisihnya tampil sebagai kelebihan bayar.` });
  }
  return p;
}

/** W-LEBIH-HUTANG: pembayaran melebihi HT-2 sisa sebelum pembayaran ini. */
function peringatanLebihHutang(jumlah: number, sisa: number | null): Peringatan[] {
  if (sisa == null || jumlah <= Math.max(0, sisa)) return [];
  return [{ kode: "W-LEBIH-HUTANG", pesan: `Melebihi sisa hutang (${formatRupiah(Math.max(0, sisa))}); selisihnya tampil sebagai kelebihan bayar.` }];
}

// ---------------------------------------------------------------------------
// Hutang
// ---------------------------------------------------------------------------

/** Tambah hutang (Buku › Hutang) atau Buat hutang sisa dari transaksi DP (`transaksi_asal_id`). */
export async function catatHutang(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(SkemaHutang, isian);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_HUTANG, async (tkx) => {
    await periksaHutang(tkx, n);
    await rujukanAktif(tkx, unit, n.unit_id, null, "Lahan");
    await rujukanAktif(tkx, tahun_usaha, n.tahun_usaha_id, null, "Tahun usaha");
    const b = await A.buat(tkx, TINDAKAN, hutang, n);
    return { hutang: b.id };
  });
  return { id: hasil.hutang, ids: hasil, ulang, peringatan: ulang ? [] : peringatanHutang(n, opsi.hariIni, null) };
}

/** Nama dari rancangan tugas; sama dengan catatHutang. */
export const tambahHutang = catatHutang;

/**
 * Mengubah hutang. Kolom yang tidak dikirim tetap seperti semula (termasuk transaksi asal); kolom yang dikirim kosong
 * menjadi kosong. Peringatan W-LEBIH-BAYAR bila jumlah baru lebih kecil dari yang sudah dibayar (HT-1).
 */
export async function ubahHutang(kx: A.Konteks, id: string, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const lama = await A.ambil(kx, hutang, id);
  if (!lama) throw new A.TidakDitemukan();
  const n = urai(SkemaHutang, { ...kolomHutang(lama), ...objek(isian) });
  const ulangan = await sudahTerkirim(kx, opsi.kunci);
  let dibayar: number | null = null;
  if (!ulangan && !opsi.tanpaPeringatan) {
    const h = await A.hitungUsaha(kx, { hariIni: opsi.hariIni });
    dibayar = h.inti.hutang.hutang.find((r) => r.hutang_id === id)?.dibayar ?? null;
  }
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_HUTANG, async (tkx) => {
    const kini = await A.ambil(tkx, hutang, id);
    if (!kini) throw new A.TidakDitemukan();
    await periksaHutang(tkx, n, kini);
    await rujukanAktif(tkx, unit, n.unit_id, kini.unit_id, "Lahan");
    await rujukanAktif(tkx, tahun_usaha, n.tahun_usaha_id, kini.tahun_usaha_id, "Tahun usaha");
    await A.ubah(tkx, TINDAKAN, hutang, id, n, { syarat: syaratEntri(tkx, "hutang", KONTEKS_KUNCI_KOSONG) });
    return { hutang: id };
  });
  return { id: hasil.hutang, ids: hasil, ulang, peringatan: ulang ? [] : peringatanHutang(n, opsi.hariIni, dibayar, lama.tanggal) };
}

/** Menghapus hutang (hapus lunak). Ditolak bila masih ada pembayaran hidup. */
export async function hapusHutang(kx: A.Konteks, id: string, opsi: OpsiHapusHutang = {}): Promise<HasilHapusHutang> {
  A.wajibBoleh(kx, TINDAKAN);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_HAPUS_HUTANG, async (tkx) => {
    const ada = await A.daftar(tkx, transaksi, { saring: eq(transaksi.hutang_id, id), batas: 1 });
    if (ada.length) throw new A.GalatData(PESAN_HUTANG_DIBAYAR);
    await A.hapus(tkx, TINDAKAN, hutang, id, { syarat: syaratEntri(tkx, "hutang", KONTEKS_KUNCI_KOSONG) });
    return { hutang: id };
  });
  return { id: hasil.hutang, ulang };
}

/**
 * Pesan penolakan bila transaksi ini menjadi asal hutang hidup (DP → hutang sisa), atau null. Dipakai hapusBelanja
 * (K2) sebelum A.hapus, karena pesan umum sudahDipakai tidak menyebut hutangnya.
 */
export async function alasanAsalHutang(kx: A.Konteks, transaksi_id: string): Promise<string | null> {
  const [h] = await A.daftar(kx, hutang, { saring: eq(hutang.transaksi_asal_id, transaksi_id), batas: 1 });
  return h ? `Transaksi ini menjadi asal hutang ${h.pihak}. Hapus atau ubah hutangnya dulu.` : null;
}

/**
 * Bawaan Buat hutang sisa dari transaksi DP yang terlihat: tanggal, pihak (dibayar ke), uraian, lahan, tahun usaha,
 * dan jenis hutang dari peran kategori (sewa/tanah, selain itu lainnya). Melempar bila bukan DP atau sudah punya
 * hutang sisa.
 */
export async function isianHutangSisa(kx: A.Konteks, transaksi_id: string): Promise<BawaanHutangSisa> {
  A.wajibBoleh(kx, TINDAKAN);
  const t = await A.ambilTransaksiTerlihat(kx, transaksi_id);
  if (!t) throw new A.TidakDitemukan();
  if (t.status !== "dp") throw new A.GalatData(`Transaksi ${t.no_bukti} bukan pembayaran DP, jadi tidak bisa menjadi asal hutang sisa.`);
  const lain = await A.daftar(kx, hutang, { saring: eq(hutang.transaksi_asal_id, t.id), batas: 1 });
  if (lain.length) throw new A.GalatData(`Transaksi ${t.no_bukti} sudah punya hutang sisa (${lain[0].pihak}).`);
  const sub = t.sub_kategori_id ? await A.ambil(kx, sub_kategori, t.sub_kategori_id) : null;
  const kat = sub ? await A.ambil(kx, kategori, sub.kategori_id) : null;
  const terkait = kat?.peran === "sewa" ? "sewa" : kat?.peran === "tanah" ? "tanah" : "lainnya";
  return {
    tanggal: t.tanggal,
    pihak: t.dibayar_ke ?? "",
    uraian: t.uraian,
    jumlah_awal: null,
    jatuh_tempo: null,
    terkait,
    tahun_usaha_id: t.tahun_usaha_id,
    unit_id: t.unit_id,
    transaksi_asal_id: t.id,
    catatan: null,
    no_bukti_asal: t.no_bukti,
  };
}

// ---------------------------------------------------------------------------
// Pembayaran hutang (transaksi cicilan_hutang)
// ---------------------------------------------------------------------------

type BawaanKolom = Pick<BawaanBayarHutang, (typeof KOLOM_BAWAAN_BAYAR)[number]>;

/**
 * Bawaan kolom pembayaran dari hutang: sub kategori dari transaksi asal, selain itu dari pembayaran terakhir
 * (bila sub itu masih aktif); musim dari baris yang sama, diganti Umum bila musim itu sudah ditutup; lahan dan tahun
 * usaha dari hutang (selain itu dari baris yang sama); dibayar ke = pihak; uraian "Cicilan …"; sumber Kas Pemodal.
 */
async function bawaanKolomBayar(kx: A.Konteks, h: BarisHutang): Promise<BawaanKolom> {
  const asal = h.transaksi_asal_id ? await A.ambil(kx, transaksi, h.transaksi_asal_id) : null;
  const [terakhir] = asal
    ? [null]
    : await A.daftar(kx, transaksi, {
        saring: and(eq(transaksi.hutang_id, h.id), eq(transaksi.status, "cicilan_hutang")),
        urut: [desc(transaksi.tanggal), desc(transaksi.dibuat_pada), desc(sql`rowid`)],
        batas: 1,
      });
  const sumber = asal ?? terakhir ?? null;
  const sub = sumber?.sub_kategori_id ? await A.ambil(kx, sub_kategori, sumber.sub_kategori_id) : null;
  let siklus_id = sumber?.siklus_id ?? null;
  if (siklus_id) {
    const ctx = await muatKonteksKunci(kx);
    if (alasanTerkunci("transaksi", { siklus_id }, ctx)) siklus_id = null;
  }
  const unit_id = h.unit_id ?? (sumber?.lingkup_unit === "unit" ? sumber.unit_id : null) ?? null;
  return {
    dibayar_ke: h.pihak,
    sub_kategori_id: sub && sub.aktif ? sub.id : null,
    unit_id,
    siklus_id,
    tahun_usaha_id: h.tahun_usaha_id ?? sumber?.tahun_usaha_id ?? null,
    sumber_dana: "kas_pemodal",
    uraian: `Cicilan ${h.uraian || h.pihak}`,
  };
}

/**
 * Bawaan lembar Bayar untuk satu hutang (S13): kolom bawaan + tanggal hari ini + jumlah = HT-2 sisa.
 * `hasil` = potret hitungKini halaman (bila ada), agar mesin hitung tidak berjalan dua kali.
 */
export async function isianBayarHutang(
  kx: A.Konteks,
  hutang_id: string,
  o: { hariIni: Tanggal; hasil?: Pick<A.HasilHitungUsaha, "inti"> },
): Promise<BawaanBayarHutang> {
  A.wajibBoleh(kx, TINDAKAN);
  const h = await A.ambil(kx, hutang, hutang_id);
  if (!h) throw new A.TidakDitemukan();
  const kolom = await bawaanKolomBayar(kx, h);
  const hasil = o.hasil ?? (await A.hitungUsaha(kx, { hariIni: o.hariIni }));
  const sisa = hasil.inti.hutang.hutang.find((r) => r.hutang_id === h.id)?.sisa ?? h.jumlah_awal;
  return {
    hutang_id: h.id,
    tanggal: o.hariIni,
    jumlah: sisa > 0 ? sisa : null,
    sisa,
    ...kolom,
    lingkup_unit: kolom.unit_id ? "unit" : "umum",
  };
}

function nilaiTransaksiBayar(n: IsianBayarHutang): IsianTransaksi {
  return {
    tanggal: n.tanggal,
    jumlah: n.jumlah,
    kuantitas: n.kuantitas,
    harga_satuan: n.harga_satuan,
    satuan_id: n.satuan_id,
    dibayar_ke: n.dibayar_ke,
    sub_kategori_id: n.sub_kategori_id,
    lingkup_unit: n.unit_id ? "unit" : "umum",
    unit_id: n.unit_id,
    siklus_id: n.siklus_id,
    tahun_usaha_id: n.tahun_usaha_id,
    sumber_dana: n.sumber_dana,
    uraian: n.uraian,
    catatan: n.catatan,
    status: "cicilan_hutang",
    hutang_id: n.hutang_id,
  };
}

/**
 * Syarat isian pembayaran sesudah bawaan: sub kategori, dan nilai (jumlah, atau kuantitas dan harga satuan; TX-1).
 * Mengembalikan nilai pembayaran.
 */
function periksaIsianBayar(n: IsianBayarHutang): number {
  if (!n.sub_kategori_id) throw new A.GalatData("Pilih sub kategori pembayaran.");
  const nilai = nilaiBayar(n);
  if (nilai == null) throw new A.GalatData("Isi jumlah dibayar.");
  return nilai;
}

/** Nilai pembayaran baris cicilan yang tersimpan (TX-1), 0 bila kosong. */
function nilaiCicilan(t: BarisTransaksi): number {
  return nilaiBayar({ jumlah: t.jumlah, kuantitas: t.kuantitas, harga_satuan: t.harga_satuan }) ?? 0;
}

type BahanPeringatanBayar = { sisa: number | null; sisaBersih: number | null; ganda: boolean };

async function kumpulBahanBayar(
  kx: A.Konteks,
  n: IsianBayarHutang,
  opsi: OpsiCatat,
  kecuali?: { id: string; jumlahLama: number | null },
): Promise<BahanPeringatanBayar> {
  const h = await A.hitungUsaha(kx, { hariIni: opsi.hariIni });
  const r = h.inti.hutang.hutang.find((x) => x.hutang_id === n.hutang_id);
  const sisa = r ? r.sisa + (kecuali?.jumlahLama ?? 0) : null;
  const ganda = await A.adaTransaksiSerupa(kx, { tanggal: n.tanggal, jumlah: n.jumlah, dibayar_ke: n.dibayar_ke, kecuali_id: kecuali?.id });
  return { sisa, sisaBersih: h.inti.dana.sisa_bersih, ganda };
}

function peringatanBayar(
  n: IsianBayarHutang,
  nilai: number,
  hariIni: Tanggal,
  b: BahanPeringatanBayar | null,
  dariPeriksa: Peringatan[],
  nilaiLamaDo: number,
  tanggalLama?: Tanggal,
): Peringatan[] {
  return gabungPeringatan(
    n.tanggal === tanggalLama ? [] : peringatanTanggal(n.tanggal, hariIni),
    dariPeriksa,
    b ? peringatanLebihHutang(nilai, b.sisa) : [],
    b ? peringatanGanda(b.ganda) : [],
    b && n.sumber_dana === "dana_operasional" ? peringatanTalangan(nilai, b.sisaBersih == null ? null : b.sisaBersih + nilaiLamaDo) : [],
  );
}

/**
 * Bayar hutang (S13): transaksi cicilan_hutang untuk satu hutang. Kunci yang tidak dikirim diisi bawaan
 * (`bawaanKolomBayar`). Sub kategori wajib ada sesudah bawaan.
 */
export async function bayarHutang(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const mentah = objek(isian);
  const awal = urai(SkemaBayarHutang, mentah);
  const h = await A.ambil(kx, hutang, awal.hutang_id);
  if (!h) throw new A.GalatData("Hutang tidak ditemukan di kebun ini.");
  const kurang = KOLOM_BAWAAN_BAYAR.filter((k) => mentah[k] === undefined);
  let n = awal;
  if (kurang.length) {
    const bawaan = await bawaanKolomBayar(kx, h);
    n = urai(SkemaBayarHutang, { ...mentah, ...Object.fromEntries(kurang.map((k) => [k, bawaan[k]])) });
  }
  const nilai = periksaIsianBayar(n);
  const ulangan = await sudahTerkirim(kx, opsi.kunci);
  const bahan = !ulangan && !opsi.tanpaPeringatan ? await kumpulBahanBayar(kx, n, opsi) : null;
  let dariPeriksa: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_BAYAR_HUTANG, async (tkx) => {
    if (!(await A.ambil(tkx, hutang, n.hutang_id))) throw new A.GalatData("Hutang tidak ditemukan di kebun ini.");
    const r = await periksaTransaksi(tkx, nilaiTransaksiBayar(n));
    A.wajibBoleh(tkx, r.tindakan);
    dariPeriksa = r.peringatan;
    const no_bukti = await A.nomorBuktiBerikut(tkx);
    const b = await A.buat(tkx, r.tindakan, transaksi, { ...r.nilai, no_bukti });
    return { transaksi: b.id, no_bukti };
  });
  return {
    id: hasil.transaksi,
    ids: { transaksi: hasil.transaksi },
    no_bukti: hasil.no_bukti,
    ulang,
    peringatan: ulang ? [] : peringatanBayar(n, nilai, opsi.hariIni, bahan, dariPeriksa, 0),
  };
}

async function ambilCicilan(kx: A.Konteks, id: string): Promise<BarisTransaksi> {
  const t = await A.ambil(kx, transaksi, id);
  if (!t) throw new A.TidakDitemukan();
  if (t.status !== "cicilan_hutang" || !t.hutang_id) throw new A.GalatData(PESAN_BUKAN_CICILAN);
  return t;
}

function kolomCicilan(t: BarisTransaksi): Record<string, unknown> {
  return {
    hutang_id: t.hutang_id,
    tanggal: t.tanggal,
    jumlah: t.jumlah,
    kuantitas: t.kuantitas,
    harga_satuan: t.harga_satuan,
    satuan_id: t.satuan_id,
    dibayar_ke: t.dibayar_ke,
    sub_kategori_id: t.sub_kategori_id,
    unit_id: t.lingkup_unit === "unit" ? t.unit_id : null,
    siklus_id: t.siklus_id,
    tahun_usaha_id: t.tahun_usaha_id,
    sumber_dana: t.sumber_dana,
    uraian: t.uraian,
    catatan: t.catatan,
  };
}

/**
 * Mengubah pembayaran hutang. Status, hutang, dan nomor bukti tetap. Kolom yang tidak dikirim tetap seperti semula.
 * Tanda diperiksa dilepas bila yang mengubah bukan pemeriksanya (§3.3).
 */
export async function ubahBayarHutang(kx: A.Konteks, id: string, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const lama = await ambilCicilan(kx, id);
  const n = urai(SkemaBayarHutang, { ...kolomCicilan(lama), ...objek(isian), hutang_id: lama.hutang_id });
  const nilai = periksaIsianBayar(n);
  const ulangan = await sudahTerkirim(kx, opsi.kunci);
  const bahan = !ulangan && !opsi.tanpaPeringatan ? await kumpulBahanBayar(kx, n, opsi, { id, jumlahLama: nilaiCicilan(lama) }) : null;
  const nilaiLamaDo = lama.sumber_dana === "dana_operasional" ? nilaiCicilan(lama) : 0;
  let dariPeriksa: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_BAYAR_HUTANG, async (tkx) => {
    const kini = await ambilCicilan(tkx, id);
    const r = await periksaTransaksi(tkx, nilaiTransaksiBayar(n), kini);
    const subLama = kini.sub_kategori_id ? await A.ambil(tkx, sub_kategori, kini.sub_kategori_id) : null;
    const tindakan = tindakanUbahTransaksi(tkx, { isi: kini, sub: subLama }, { isi: { ...kini, ...r.nilai }, sub: r.sub });
    dariPeriksa = r.peringatan;
    const nilai: IsianTransaksi = { ...r.nilai };
    if (kini.diperiksa_oleh && kini.diperiksa_oleh !== tkx.pengguna.id) {
      nilai.diperiksa_oleh = null;
      nilai.diperiksa_pada = null;
    }
    const ctx = await muatKonteksKunci(tkx);
    await A.ubah(tkx, tindakan, transaksi, id, nilai, { syarat: syaratEntri(tkx, "transaksi", ctx) });
    return { transaksi: id, no_bukti: kini.no_bukti };
  });
  return {
    id: hasil.transaksi,
    ids: { transaksi: hasil.transaksi },
    no_bukti: hasil.no_bukti,
    ulang,
    peringatan: ulang ? [] : peringatanBayar(n, nilai, opsi.hariIni, bahan, dariPeriksa, nilaiLamaDo, lama.tanggal),
  };
}

/** Menghapus pembayaran hutang (hapus lunak, beserta lampirannya). Terkunci bila musimnya sudah ditutup. */
export async function hapusBayarHutang(kx: A.Konteks, id: string, opsi: OpsiHapusHutang = {}): Promise<HasilHapusHutang> {
  A.wajibBoleh(kx, TINDAKAN);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_HAPUS_BAYAR_HUTANG, async (tkx) => {
    const kini = await ambilCicilan(tkx, id);
    const sub = kini.sub_kategori_id ? await A.ambil(tkx, sub_kategori, kini.sub_kategori_id) : null;
    const tindakan = tindakanTransaksi(kini, sub);
    const ctx = await muatKonteksKunci(tkx);
    const syarat = syaratEntri<BarisTransaksi>(tkx, "transaksi", ctx);
    syarat(kini);
    await hapusLampiranPemilik(tkx, tindakan, { jenis: "transaksi", id });
    await A.hapus(tkx, tindakan, transaksi, id, { syarat });
    return { transaksi: id };
  });
  return { id: hasil.transaksi, ulang };
}
