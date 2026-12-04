/**
 * Siapa boleh membuka tab Buku mana (rancangan Tahap 2 §5, §6.0; RANCANGAN §3.2, §3.3, §7.3).
 * Sengaja tanpa server-only agar bisa diuji langsung (preseden src/app/_server/jalur.ts).
 *
 * - Pemodal: semua tab, penuh.
 * - Pengelola:
 *   - Transaksi: hanya dengan sakelar "lihat semua transaksi", baca saja.
 *   - Dana operasional dan Hutang: baca saja (§3.2 "melihat saja").
 *   - Penjualan: hanya dengan sakelar "laba dan bagi hasil" (penerimaan bagian dari laba, Kritik 8); tanpa sakelar,
 *     penjualan sendiri tetap ada di Catatan.
 *   - Kegiatan: baca saja (semua catatan kegiatan selalu terlihat, §3.3); mengubah entri sendiri lewat Catatan.
 * Tab yang tidak boleh dibuka tidak dirender; bila alamatnya dibuka langsung, halaman menampilkan kartu penjelasan.
 */
import { bolehKx, bolehLihatKx, type Konteks } from "@/inti/akses";

export const TAB_BUKU = ["transaksi", "dana", "hutang", "penjualan", "kegiatan"] as const;
export type TabBuku = (typeof TAB_BUKU)[number];
/** "penuh": boleh menambah dan mengubah; "baca": hanya melihat; null: tidak boleh dibuka. */
export type ModeTab = "penuh" | "baca" | null;
export type AksesBuku = Record<TabBuku, ModeTab>;

export const LABEL_TAB_BUKU: Record<TabBuku, string> = {
  transaksi: "Transaksi",
  dana: "Dana operasional",
  hutang: "Hutang",
  penjualan: "Penjualan",
  kegiatan: "Kegiatan",
};

/** Penjelasan untuk Pengelola yang membuka tab tertutup. */
export const PESAN_TAB_TERTUTUP: Record<TabBuku, string> = {
  transaksi: "Daftar seluruh transaksi hanya terbuka bila Pemodal mengizinkan \"melihat seluruh transaksi\". Entri Anda sendiri tetap ada di Catatan.",
  dana: "Dana operasional belum bisa dibuka.",
  hutang: "Daftar hutang belum bisa dibuka.",
  penjualan: "Buku penjualan memuat penerimaan yang menjadi bagian laba, jadi hanya terbuka bila Pemodal mengizinkan \"melihat laba dan bagi hasil\". Penjualan yang Anda catat sendiri tetap ada di Catatan.",
  kegiatan: "Daftar kegiatan belum bisa dibuka.",
};

export function aksesBuku(kx: Konteks): AksesBuku {
  if (kx.peran === "pemodal") return { transaksi: "penuh", dana: "penuh", hutang: "penuh", penjualan: "penuh", kegiatan: "penuh" };
  return {
    transaksi: bolehLihatKx(kx, "semua_transaksi") ? "baca" : null,
    dana: bolehKx(kx, "kelola_dana_hutang") ? "penuh" : "baca",
    hutang: bolehKx(kx, "kelola_dana_hutang") ? "penuh" : "baca",
    penjualan: bolehLihatKx(kx, "laba_bagi_hasil") ? "baca" : null,
    kegiatan: "baca",
  };
}

/** Tab yang boleh dibuka, menurut urutan menu. */
export function tabTerbuka(a: AksesBuku): TabBuku[] {
  return TAB_BUKU.filter((t) => a[t] !== null);
}

/** Tab pertama yang boleh dibuka (tujuan /buku). Dana operasional selalu terbuka bagi semua anggota. */
export function tabPertama(a: AksesBuku): TabBuku {
  return tabTerbuka(a)[0] ?? "dana";
}
