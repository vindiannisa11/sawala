/**
 * Sasaran tautan Laporan (rancangan Tahap 4 D-24, D-25; kritik ux S-4, S-8; kritik bocor S-2).
 *
 * - Tautan ke Buku › Transaksi dan Buku › Kegiatan tetap memakai `hrefBuku` Dashboard (selalu memasang `dari=`).
 * - Pembangun di sini dipakai bersama oleh proyektor Laporan, Dashboard (slice D), Lengkapi, dan halaman A/B, sehingga
 *   jangkar dan saringan tidak bisa bergeser diam-diam (ux S-8).
 * - Murni dan aman untuk klien. Href yang dikembalikan belum bergerbang: pemanggil (proyektor) memutuskan null bila
 *   tujuan tertutup bagi penonton (B-9).
 */
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import { hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import type { KodePeriksa } from "@/inti/catat/tutup/periksa";
import type { KodeLaporan } from "./jenis";

/**
 * Segmen rute `/laporan/{segmen}`; null = bukan halaman laporan (stok ke `/stok`). Kelayakan (Tahap 5 D-25) halaman
 * modul di `/laporan/kelayakan`; sama dengan `hrefKelayakan` Modul Tanaman (diuji agar tidak bergeser).
 */
export const SEGMEN_LAPORAN: Readonly<Record<KodeLaporan, string | null>> = {
  tutup_buku: "tutup-buku",
  laba: "laba",
  bagi_hasil: "bagi-hasil",
  neraca: "neraca",
  anggaran: "anggaran",
  kebutuhan_dana: "kebutuhan-dana",
  tenaga_kerja: "tenaga-kerja",
  stok: null,
  harga_jual: "harga-jual",
  kelayakan: "kelayakan",
};

export type Kueri = Readonly<Record<string, string | null | undefined>>;

function kueri(q: Kueri | undefined): string {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(q ?? {})) if (v != null && v !== "") s.set(k, v);
  const t = s.toString();
  return t ? `?${t}` : "";
}

/** `{dasar}/laporan` (indeks). */
export function hrefIndeksLaporan(dasar: string): string {
  return `${dasar}/laporan`;
}

/**
 * `{dasar}/laporan/{segmen}?…`; stok → `{dasar}/stok`. Nilai kueri null/kosong dilewati.
 * Contoh: `hrefLaporan(dasar, "bagi_hasil", { bayar: siklus_id })` (ux S-4), `hrefLaporan(dasar, "tutup_buku", { musim })`.
 */
export function hrefLaporan(dasar: string, kode: KodeLaporan, q?: Kueri): string | null {
  if (kode === "stok") return `${dasar}/stok`;
  const seg = SEGMEN_LAPORAN[kode];
  return seg == null ? null : `${dasar}/laporan/${seg}${kueri(q)}`;
}

/** Buku › Penjualan satu musim (halaman itu tidak punya batas tanggal bawaan). */
export function hrefPenjualan(dasar: string, musim: Id): string {
  return `${dasar}/buku/penjualan${kueri({ musim })}`;
}

/** Buku › Aset; dengan id → jangkar `#aset-{id}`. */
export function hrefAset(dasar: string, id?: Id | null): string {
  return id ? `${dasar}/buku/aset#aset-${encodeURIComponent(id)}` : `${dasar}/buku/aset`;
}

/** Panel transaksi alat/infrastruktur yang belum terkait aset (Lengkapi L-10). */
export function hrefAsetBelumTerkait(dasar: string): string {
  return `${dasar}/buku/aset#belum-terkait`;
}

/**
 * Pengaturan › Anggaran (kritik ux S-8). `musim`: id musim, "umum" (pos tanpa musim), atau "persiapan"; halaman A
 * mengabaikan bawaan `tahun` bila `musim` diberikan. `pos` → jangkar `#pos-{id}`.
 */
export function hrefAnggaran(dasar: string, o: { musim?: Id | "umum" | "persiapan" | null; pos?: Id | null } = {}): string {
  const jangkar = o.pos ? `#pos-${encodeURIComponent(o.pos)}` : "";
  return `${dasar}/pengaturan/anggaran${kueri({ musim: o.musim ?? null })}${jangkar}`;
}

/** Pengaturan › Tahun usaha dan musim; dengan id → jangkar `#musim-{id}` (baris status musim, kritik ux W-1/S-4). */
export function hrefMusimPengaturan(dasar: string, id?: Id | null): string {
  return id ? `${dasar}/pengaturan/musim#musim-${encodeURIComponent(id)}` : `${dasar}/pengaturan/musim`;
}

export type MasukanTujuanPeriksa = {
  siklus_id: Id;
  tanggal_buka?: Tanggal | null;
  /** Tanggal tutup T. */
  tanggal?: Tanggal | null;
  /** `ids` butir (ButirPeriksa.ids). */
  ids?: readonly Id[];
};

/**
 * Tautan tiap butir pemeriksaan tutup buku (catatan-tutup §3). Halaman tutup buku hanya untuk Pemodal, jadi semua tab
 * Buku terbuka. null untuk butir tanpa tujuan (P-5 isian tanggal, info).
 */
export function tujuanPeriksa(dasar: string, kode: KodePeriksa, m: MasukanTujuanPeriksa): string | null {
  const ids = m.ids ?? [];
  switch (kode) {
    case "P-1":
      return hrefMusimPengaturan(dasar, m.siklus_id);
    case "P-2":
      return ids.length ? hrefLaporan(dasar, "tutup_buku", { musim: ids[0] }) : null;
    case "P-3":
      return hrefPenjualan(dasar, m.siklus_id);
    case "P-4":
      return ids.length === 1 ? `${dasar}/catatan/penjualan/${encodeURIComponent(ids[0])}` : hrefPenjualan(dasar, m.siklus_id);
    case "P-5":
      return null;
    case "P-6":
      return hrefBuku(dasar, "transaksi", { musim: m.siklus_id, status: "kasbon" });
    case "P-7":
      return hrefBuku(dasar, "transaksi", { musim: m.siklus_id, cepat: "tanpa_sub" });
    case "S-1":
      return `${dasar}/lengkapi`;
    case "S-2":
      // catatan-tutup §3: daftar musim yang ditutup saja (bukan semua musim).
      return hrefBuku(dasar, "transaksi", { musim: m.siklus_id, diperiksa: "belum" });
    case "S-3":
      // Tahap 6 D-29: penjualan musim ini (lahan tiap penjualan terlihat di daftarnya).
      return hrefPenjualan(dasar, m.siklus_id);
    case "S-4":
      return `${dasar}/lengkapi`;
    case "S-5":
      // `cakupan` = musim ini: Buku › Kegiatan menyaring lahan dengan aturan yang sama dengan S-5 (lahan ikut musim ini
      // dan kegiatan tanpa lahan, D-28), sehingga jumlah daftar sama dengan hitungan S-5 (perbaikan tinjauan Tahap 6).
      return hrefBuku(dasar, "kegiatan", { status: "rencana", cakupan: m.siklus_id, dari: m.tanggal_buka ?? "", sampai: m.tanggal ?? null });
    case "S-6":
      return hrefBuku(dasar, "kegiatan", { harian: "ya" });
    case "S-7":
      // Halaman ini hanya untuk Pemodal, yang tidak punya menu Lainnya: Buku › Transaksi bersaring kasbon pribadi.
      return hrefBuku(dasar, "transaksi", { jenis: "piutang_pengelola" });
    case "S-8":
    case "S-10":
      return hrefMusimPengaturan(dasar);
    case "S-9":
      return `${dasar}/pengaturan/parameter`;
    case "I-1":
    case "I-2":
      return null;
  }
}
