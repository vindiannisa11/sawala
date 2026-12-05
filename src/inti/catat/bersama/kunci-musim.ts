/**
 * Kunci musim (RANCANGAN §5.7, §3.2 "selama musimnya belum ditutup"; rancangan Tahap 2 §3.3). Berlaku untuk semua
 * peran, termasuk Pemodal. Musim baru bisa ditutup di Tahap 4, jadi aturannya diuji dengan baris tutup_buku buatan.
 *
 * - transaksi: musimnya ditutup, ATAU id-nya dicakup tutup buku yang berlaku (biaya Umum yang ikut dibebankan).
 * - penjualan: musimnya ditutup.
 * - kegiatan (beserta pemakaian bahan dan lampirannya): tanggalnya di dalam rentang musim produksi yang ditutup
 *   (aturan per lahan `kunci-kegiatan.ts`, rancangan Tahap 6 D-28; tanpa himpunan lahan = tanggal saja).
 * - nota: salah satu transaksi hidup di dalamnya terkunci.
 * - anggaran_pos: musimnya ditutup (rancangan Tahap 4 D-18, catatan anggaran-aset A4), agar AG-5 musim yang sudah
 *   ditutup tetap. Pos Umum (tanpa musim) tidak pernah terkunci. Baris per lahan (anggaran_pos_unit) tidak punya musim;
 *   penjaganya pemeriksaan pos induknya di perintah anggaran.
 * - dana_operasional, hutang: tidak pernah terkunci musim.
 */
import { isNull } from "drizzle-orm";
import * as A from "@/inti/akses";
import { siklus, tutup_buku } from "@/inti/skema";
import { bacaTransaksiDicakup, bacaUnitDicakup } from "@/inti/hitung/simpanan";
import type { Tanggal } from "@/inti/hitung/jenis";
import { kegiatanDalamJendela, type JendelaKegiatan } from "./kunci-kegiatan";

export const PESAN_TERKUNCI = "Musim ini sudah ditutup bukunya.";

export type SiklusKunci = { id: string; jenis: "persiapan" | "produksi"; status: string; tanggal_buka: Tanggal | null; tanggal_tutup: Tanggal | null };

export type KonteksKunci = {
  /** Musim menurut id. */
  siklus: Map<string, SiklusKunci>;
  /** Musim yang punya tutup buku berlaku → tanggal tutupnya. */
  tutup: Map<string, Tanggal>;
  /** Id transaksi yang dicakup tutup buku berlaku. */
  dicakup: Set<string>;
  /**
   * Lahan yang dicakup tutup buku berlaku per musim (rancangan Tahap 6 D-28, `tutup_buku.unit_dicakup`). Tidak ada
   * atau null = kunci kegiatan menurut tanggal saja (baris lama, atau musim tanpa catatan keikutsertaan saat tutup).
   */
  unit?: Map<string, ReadonlySet<string> | null>;
};

/**
 * "bermusim" (rancangan Tahap 5 D-7): baris generik yang punya `siklus_id`, misalnya tabel modul (tanam, parameter, fase,
 * timeline). Terkunci bila musimnya ditutup, sama dengan anggaran_pos. Inti tidak mengenal tabelnya; perintah modul
 * memeriksa musim lama DAN musim baru di dalam transaksi tulis.
 */
export type TabelKunci = "transaksi" | "penjualan" | "kegiatan" | "nota" | "anggaran_pos" | "bermusim" | "dana_operasional" | "hutang";

type BarisTransaksiKunci = { id?: string | null; siklus_id?: string | null };

export type BarisKunci =
  | BarisTransaksiKunci
  | { tanggal?: Tanggal | null; unit_id?: string | null }
  | { transaksi: BarisTransaksiKunci[] }
  | Record<string, unknown>;

/** Konteks kunci kosong (tidak ada musim ditutup). */
export const KONTEKS_KUNCI_KOSONG: KonteksKunci = { siklus: new Map(), tutup: new Map(), dicakup: new Set(), unit: new Map() };

/** Jendela kunci kegiatan: musim produksi yang ditutup dengan tanggal buka dan tutup (D-28). */
export function jendelaKegiatanKunci(ctx: KonteksKunci): JendelaKegiatan[] {
  const hasil: JendelaKegiatan[] = [];
  for (const s of ctx.siklus.values()) {
    if (s.jenis !== "produksi" || !musimDitutup(ctx, s.id)) continue;
    const buka = s.tanggal_buka;
    const tutup = s.tanggal_tutup ?? ctx.tutup.get(s.id) ?? null;
    if (buka && tutup) hasil.push({ buka, tutup, unit: ctx.unit?.get(s.id) ?? null });
  }
  return hasil;
}

function musimDitutup(ctx: KonteksKunci, id: string | null | undefined): boolean {
  if (!id) return false;
  return ctx.siklus.get(id)?.status === "ditutup" || ctx.tutup.has(id);
}

/**
 * Apakah musim ini terkunci (berstatus ditutup, atau punya tutup buku berlaku). Musim kosong (Umum) tidak pernah
 * terkunci. Dibaca dari konteks kunci yang dimuat segar per kiriman, sehingga pembatalan tutup buku membuka lagi.
 */
export function musimTerkunci(ctx: KonteksKunci, siklus_id: string | null | undefined): boolean {
  return musimDitutup(ctx, siklus_id);
}

function transaksiTerkunci(ctx: KonteksKunci, t: BarisTransaksiKunci): boolean {
  return musimDitutup(ctx, t.siklus_id) || (!!t.id && ctx.dicakup.has(t.id));
}

/** Alasan baris terkunci musim (pesan siap tampil), atau null. Fungsi murni. */
export function alasanTerkunci(tabel: TabelKunci, baris: BarisKunci, ctx: KonteksKunci): string | null {
  switch (tabel) {
    case "transaksi":
      return transaksiTerkunci(ctx, baris as BarisTransaksiKunci) ? PESAN_TERKUNCI : null;
    case "penjualan":
    case "anggaran_pos":
    case "bermusim":
      return musimDitutup(ctx, (baris as BarisTransaksiKunci).siklus_id) ? PESAN_TERKUNCI : null;
    case "kegiatan": {
      const g = baris as { tanggal?: Tanggal | null; unit_id?: string | null };
      return kegiatanDalamJendela({ tanggal: g.tanggal, unit_id: g.unit_id ?? null }, jendelaKegiatanKunci(ctx)) ? PESAN_TERKUNCI : null;
    }
    case "nota": {
      const isi = (baris as { transaksi?: BarisTransaksiKunci[] }).transaksi ?? [];
      return isi.some((t) => transaksiTerkunci(ctx, t)) ? PESAN_TERKUNCI : null;
    }
    case "dana_operasional":
    case "hutang":
      return null;
  }
}

/**
 * Tanggal tutup paling akhir di antara tutup buku berlaku dan musim berstatus 'ditutup'; null bila belum ada musim
 * ditutup. Dipakai peringatan W-SUSUT Catat belanja (walkthrough W-5).
 */
export function tanggalTutupTerakhirKunci(ctx: KonteksKunci): Tanggal | null {
  let akhir: Tanggal | null = null;
  for (const t of ctx.tutup.values()) if (akhir == null || t > akhir) akhir = t;
  for (const s of ctx.siklus.values()) {
    if (s.status === "ditutup" && s.tanggal_tutup && (akhir == null || s.tanggal_tutup > akhir)) akhir = s.tanggal_tutup;
  }
  return akhir;
}

/** Memuat musim dan tutup buku yang berlaku (tidak dibatalkan) lewat lapisan akses. */
export async function muatKonteksKunci(kx: A.Konteks): Promise<KonteksKunci> {
  const [musim, tutup] = await Promise.all([
    A.daftar(kx, siklus),
    A.daftar(kx, tutup_buku, { saring: isNull(tutup_buku.dibatalkan_pada) }),
  ]);
  // unit: himpunan tersimpan `tutup_buku.unit_dicakup` (D-28); NULL (baris lama) atau musim 'ditutup' tanpa tutup buku
  // = kunci tanggal saja.
  const unit = new Map<string, ReadonlySet<string> | null>();
  const ctx: KonteksKunci = { siklus: new Map(), tutup: new Map(), dicakup: new Set(), unit };
  for (const s of musim) {
    ctx.siklus.set(s.id, { id: s.id, jenis: s.jenis, status: s.status, tanggal_buka: s.tanggal_buka, tanggal_tutup: s.tanggal_tutup });
  }
  for (const t of tutup) {
    ctx.tutup.set(t.siklus_id, t.tanggal_tutup);
    const lahan = bacaUnitDicakup(t.unit_dicakup);
    unit.set(t.siklus_id, lahan ? new Set(lahan) : null);
    for (const id of bacaTransaksiDicakup(t.transaksi_dicakup)) ctx.dicakup.add(id);
  }
  return ctx;
}
