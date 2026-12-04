/**
 * Catat penjualan (Tahap 2 S10/S14; RANCANGAN §5.4, §5.7; ATURAN LB-1, BH-9).
 * - Tindakan `catat_penjualan` (Pengelola menurut sakelar izin_catat_penjualan) untuk catat, ubah, dan hapus.
 * - Lahan dan musim wajib; musim yang sudah ditutup ditolak (kunci musim, juga untuk Pemodal). Ubah/hapus: entri
 *   sendiri kecuali boleh ubah_entri_orang_lain, dan tidak pada musim ditutup (syaratEntri).
 * - Bentuk hasil harus pilihan hidup dari daftar yang dinyatakan modul (`Modul.layar.daftarBentukHasil`, Kritik 18);
 *   inti tidak menulis kode daftarnya. Modul tanpa daftar bentuk: bentuk harus kosong.
 * - Berat/harga boleh kosong (W-BELUM-LENGKAP). Penjualan tidak memengaruhi dana operasional (uang ke Pemodal).
 * - Bahan peringatan dikumpulkan SEBELUM sekaliKirim; di dalam kerja hanya `tkx`.
 */
import { and, eq, ne } from "drizzle-orm";
import * as A from "@/inti/akses";
import { penjualan, pilihan, unit, siklus } from "@/inti/skema";
import { ambilModul } from "@/inti/kontrak/modul";
import type { Tanggal } from "@/inti/hitung/jenis";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { alasanTerkunci, muatKonteksKunci } from "../bersama/kunci-musim";
import { gabungPeringatan, peringatanTanggal } from "../bersama/peringatan";
import { syaratEntri } from "../bersama/syarat";
import { SkemaPenjualan, type IsianPenjualan } from "./skema";
import { peringatanBelumLengkap, peringatanGandaJual } from "./peringatan";

const TINDAKAN: A.Tindakan = "catat_penjualan";
/** Jenis buku kiriman (sama untuk catat dan ubah, §3.2). */
export const JENIS_KIRIM_PENJUALAN = "penjualan";
export const JENIS_HAPUS_PENJUALAN = "hapus_penjualan";

export type BarisPenjualan = typeof penjualan.$inferSelect;
export type OpsiHapusPenjualan = { kunci?: string };
export type HasilHapusPenjualan = { id: string; ulang: boolean };

function urai(isian: unknown): IsianPenjualan {
  const r = SkemaPenjualan.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

function objek(isian: unknown): Record<string, unknown> {
  return isian && typeof isian === "object" && !Array.isArray(isian) ? (isian as Record<string, unknown>) : {};
}

async function sudahTerkirim(kx: A.Konteks, kunci: string | undefined): Promise<boolean> {
  return kunci ? (await A.hasilKiriman(kx, kunci)) !== null : false;
}

/** Kode daftar pilihan bentuk hasil dari modul kebun ini, atau null bila modul tidak memakainya. */
export function daftarBentukHasil(kx: A.Konteks): string | null {
  return ambilModul(kx.usaha.modul)?.layar?.daftarBentukHasil ?? null;
}

/**
 * Rujukan penjualan: lahan, musim (tidak ditutup), dan bentuk hasil (daftar modul). Rujukan nonaktif hanya boleh bila
 * sama dengan nilai lama. Dijalankan di dalam transaksi tulis (`tkx`).
 */
async function periksaRujukanPenjualan(tkx: A.Konteks, n: IsianPenjualan, lama?: BarisPenjualan | null): Promise<void> {
  const u = await A.ambil(tkx, unit, n.unit_id);
  if (!u) throw new A.GalatData("Lahan tidak ditemukan di kebun ini.");
  if (!u.aktif && n.unit_id !== lama?.unit_id) throw new A.GalatData("Lahan sudah nonaktif. Pilih yang lain.");

  const s = await A.ambil(tkx, siklus, n.siklus_id);
  if (!s) throw new A.GalatData("Musim tidak ditemukan di kebun ini.");
  const ctx = await muatKonteksKunci(tkx);
  const alasan = alasanTerkunci("penjualan", { siklus_id: n.siklus_id }, ctx);
  if (alasan) throw new A.GalatData(alasan);

  if (n.bentuk_id) {
    const daftar = daftarBentukHasil(tkx);
    if (!daftar) throw new A.GalatData("Kebun ini tidak memakai daftar bentuk hasil. Kosongkan bentuknya.");
    const p = await A.ambil(tkx, pilihan, n.bentuk_id);
    if (!p || p.daftar !== daftar) throw new A.GalatData("Bentuk hasil tidak ditemukan di daftar bentuk hasil kebun ini.");
    if (!p.aktif && n.bentuk_id !== lama?.bentuk_id) throw new A.GalatData("Bentuk hasil sudah nonaktif. Pilih yang lain.");
  }
}

/** W-GANDA-JUAL: penjualan hidup lain dengan tanggal, lahan, dan berat yang sama (berat kosong: tidak dicari). */
async function adaPenjualanSerupa(kx: A.Konteks, n: IsianPenjualan, kecuali?: string): Promise<boolean> {
  if (n.berat_kg == null) return false;
  const ada = await A.daftar(kx, penjualan, {
    saring: and(
      eq(penjualan.tanggal, n.tanggal),
      eq(penjualan.unit_id, n.unit_id),
      eq(penjualan.berat_kg, n.berat_kg),
      kecuali ? ne(penjualan.id, kecuali) : undefined,
    ),
    batas: 1,
  });
  return ada.length > 0;
}

/** `tanggalLama`: pada perubahan, W-TGL hanya bila tanggalnya ikut diubah. */
function peringatanPenjualan(n: IsianPenjualan, hariIni: Tanggal, ganda: boolean, tanggalLama?: Tanggal): Peringatan[] {
  return gabungPeringatan(
    n.tanggal === tanggalLama ? [] : peringatanTanggal(n.tanggal, hariIni),
    peringatanBelumLengkap(n),
    peringatanGandaJual(ganda),
  );
}

function kolomPenjualan(p: BarisPenjualan): IsianPenjualan {
  return {
    tanggal: p.tanggal,
    unit_id: p.unit_id as string,
    siklus_id: p.siklus_id as string,
    cara_jual: p.cara_jual,
    bentuk_id: p.bentuk_id,
    berat_kg: p.berat_kg,
    harga_per_kg: p.harga_per_kg,
    potongan_per_kg: p.potongan_per_kg,
    pembeli: p.pembeli,
    catatan: p.catatan,
  };
}

/** Catat penjualan baru. */
export async function catatPenjualan(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(isian);
  const ulangan = await sudahTerkirim(kx, opsi.kunci);
  const ganda = !ulangan && !opsi.tanpaPeringatan ? await adaPenjualanSerupa(kx, n) : false;
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_PENJUALAN, async (tkx) => {
    await periksaRujukanPenjualan(tkx, n);
    const b = await A.buat(tkx, TINDAKAN, penjualan, n);
    return { penjualan: b.id };
  });
  return { id: hasil.penjualan, ids: hasil, ulang, peringatan: ulang ? [] : peringatanPenjualan(n, opsi.hariIni, ganda) };
}

/**
 * Mengubah penjualan yang terlihat (selain itu TidakDitemukan). Kolom yang tidak dikirim tetap seperti semula; kolom
 * yang dikirim kosong menjadi kosong.
 */
export async function ubahPenjualan(kx: A.Konteks, id: string, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const lama = await A.ambilPenjualanTerlihat(kx, id);
  if (!lama) throw new A.TidakDitemukan();
  const n = urai({ ...kolomPenjualan(lama), ...objek(isian) });
  const ulangan = await sudahTerkirim(kx, opsi.kunci);
  const ganda = !ulangan && !opsi.tanpaPeringatan ? await adaPenjualanSerupa(kx, n, id) : false;
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_PENJUALAN, async (tkx) => {
    const kini = await A.ambil(tkx, penjualan, id);
    if (!kini) throw new A.TidakDitemukan();
    const ctx = await muatKonteksKunci(tkx);
    const syarat = syaratEntri<BarisPenjualan>(tkx, "penjualan", ctx);
    syarat(kini, n);
    await periksaRujukanPenjualan(tkx, n, kini);
    await A.ubah(tkx, TINDAKAN, penjualan, id, n, { syarat });
    return { penjualan: id };
  });
  return { id: hasil.penjualan, ids: hasil, ulang, peringatan: ulang ? [] : peringatanPenjualan(n, opsi.hariIni, ganda, lama.tanggal) };
}

/** Menghapus penjualan yang terlihat (hapus lunak). */
export async function hapusPenjualan(kx: A.Konteks, id: string, opsi: OpsiHapusPenjualan = {}): Promise<HasilHapusPenjualan> {
  A.wajibBoleh(kx, TINDAKAN);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_HAPUS_PENJUALAN, async (tkx) => {
    const kini = await A.ambilPenjualanTerlihat(tkx, id);
    if (!kini) throw new A.TidakDitemukan();
    const ctx = await muatKonteksKunci(tkx);
    await A.hapus(tkx, TINDAKAN, penjualan, id, { syarat: syaratEntri(tkx, "penjualan", ctx) });
    return { penjualan: id };
  });
  return { id: hasil.penjualan, ulang };
}
