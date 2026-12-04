/**
 * Pemuat pilihan formulir Catat penjualan (alur S10; rancangan Tahap 2 §4 "Form option loaders", §6.0).
 *
 * DTO kecil dengan kolom tetap untuk komponen klien: lahan dan musim yang bisa dipilih (musim yang ditutup tidak),
 * bentuk hasil dari daftar modul kebun (null bila modul tidak memakainya), saran pembeli dari penjualan yang terlihat,
 * dan bawaan (lahan, musim, bentuk penjualan terakhir akun ini bila masih bisa dipakai; bila tidak, musim berjalan).
 * Tidak ada hasil hitung, transaksi, atau laba di sini.
 *
 * Tanpa `server-only` (K-8); hanya halaman server yang memanggilnya.
 */
import { asc, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { penjualan, pilihan, siklus, unit } from "@/inti/skema";
import { daftarBentukHasil, type BarisPenjualan } from "@/inti/catat/penjualan/penjualan";
import { alasanTerkunci, type KonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { bolehUbahEntri, PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import { formatAngka } from "@/inti/angka";

export type ButirOpsi = { id: string; nama: string; nonaktif: boolean };

export const KOLOM_OPSI_PENJUALAN = ["hariIni", "lahan", "musim", "bentuk", "bolehTambahBentuk", "saranPembeli", "bawaan"] as const;

export type OpsiPenjualan = {
  hariIni: string;
  lahan: ButirOpsi[];
  musim: ButirOpsi[];
  /** null: modul kebun tidak memakai daftar bentuk hasil (isian disembunyikan). */
  bentuk: ButirOpsi[] | null;
  bolehTambahBentuk: boolean;
  saranPembeli: string[];
  bawaan: { unit_id: string; siklus_id: string; bentuk_id: string };
};

/** Isian awal formulir ubah: teks siap isian (bentuk uraiFormData) ditambah `versi` untuk memasang ulang. */
export type AwalPenjualan = {
  id: string;
  versi: string;
  tanggal: string;
  unit_id: string;
  siklus_id: string;
  bentuk_id: string;
  berat_kg: string;
  harga_per_kg: string;
  potongan_per_kg: string;
  pembeli: string;
  catatan: string;
};

/** Teks angka untuk isian desimal: koma desimal, tanpa pemisah ribuan. */
function teksDesimal(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  return formatAngka(n, 3).replace(/\./g, "");
}

export function awalPenjualan(p: BarisPenjualan): AwalPenjualan {
  return {
    id: p.id,
    versi: p.diubah_pada,
    tanggal: p.tanggal,
    unit_id: p.unit_id ?? "",
    siklus_id: p.siklus_id ?? "",
    bentuk_id: p.bentuk_id ?? "",
    berat_kg: teksDesimal(p.berat_kg),
    harga_per_kg: p.harga_per_kg == null ? "" : String(p.harga_per_kg),
    potongan_per_kg: p.potongan_per_kg ? String(p.potongan_per_kg) : "",
    pembeli: p.pembeli ?? "",
    catatan: p.catatan ?? "",
  };
}

/**
 * `dipegang`: penjualan yang sedang diubah; lahan, musim, dan bentuknya tetap muncul walau nonaktif (berlabel nonaktif).
 */
export async function muatOpsiPenjualan(kx: A.Konteks, hariIni: string, dipegang?: BarisPenjualan | null): Promise<OpsiPenjualan> {
  const daftar = daftarBentukHasil(kx);
  const [lahan, musim, bentuk, saranPembeli, terakhir] = await Promise.all([
    A.daftar(kx, unit, { urut: [asc(unit.urutan), asc(unit.kode)] }),
    A.daftar(kx, siklus, { urut: [asc(siklus.urutan), asc(siklus.dibuat_pada)] }),
    daftar ? A.daftar(kx, pilihan, { saring: eq(pilihan.daftar, daftar), urut: [asc(pilihan.urutan), asc(pilihan.nama)] }) : Promise.resolve([]),
    A.saranTeks(kx, "penjualan.pembeli"),
    dipegang ? Promise.resolve(null) : A.terakhirDipakai(kx, penjualan),
  ]);

  const lahanBisa = lahan.filter((u) => u.aktif || u.id === dipegang?.unit_id);
  const musimBisa = musim.filter((s) => s.status !== "ditutup" || s.id === dipegang?.siklus_id);
  const bentukBisa = bentuk.filter((b) => b.aktif || b.id === dipegang?.bentuk_id);

  // Bawaan catatan baru: pilihan terakhir akun ini bila masih hidup; musim cadangan = musim terbuka terakhir.
  const lahanHidup = new Set(lahan.filter((u) => u.aktif).map((u) => u.id));
  const musimBuka = musim.filter((s) => s.status !== "ditutup");
  const bentukHidup = new Set(bentuk.filter((b) => b.aktif).map((b) => b.id));
  const musimCadangan = [...musimBuka].reverse().find((s) => s.status === "terbuka") ?? (musimBuka.length === 1 ? musimBuka[0] : undefined);
  const bawaan = {
    unit_id: terakhir?.unit_id && lahanHidup.has(terakhir.unit_id) ? terakhir.unit_id : lahanHidup.size === 1 ? [...lahanHidup][0] : "",
    siklus_id: terakhir?.siklus_id && musimBuka.some((s) => s.id === terakhir.siklus_id) ? terakhir.siklus_id : (musimCadangan?.id ?? ""),
    bentuk_id: terakhir?.bentuk_id && bentukHidup.has(terakhir.bentuk_id) ? terakhir.bentuk_id : "",
  };

  return {
    hariIni,
    lahan: lahanBisa.map((u) => ({ id: u.id, nama: u.kode, nonaktif: !u.aktif })),
    musim: musimBisa.map((s) => ({ id: s.id, nama: s.nama, nonaktif: s.status === "ditutup" })),
    bentuk: daftar ? bentukBisa.map((b) => ({ id: b.id, nama: b.nama, nonaktif: !b.aktif })) : null,
    bolehTambahBentuk: !!daftar && A.bolehKx(kx, "tambah_daftar_lapangan"),
    saranPembeli,
    bawaan,
  };
}

/** Alasan penjualan hanya bisa dilihat: bukan entri sendiri, musimnya ditutup, atau akun tanpa izin catat penjualan. */
export function alasanBacaSajaPenjualan(kx: A.Konteks, p: BarisPenjualan, ctx: KonteksKunci): string | null {
  if (!A.bolehKx(kx, "catat_penjualan")) return "Akun ini tidak bisa mencatat atau mengubah penjualan.";
  if (!bolehUbahEntri(kx, p.dibuat_oleh)) return PESAN_BUKAN_MILIK;
  return alasanTerkunci("penjualan", p, ctx);
}
