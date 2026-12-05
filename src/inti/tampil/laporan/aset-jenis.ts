/**
 * Kontrak DTO Buku › Aset (rancangan Tahap 4 §5.2, §6.3; keputusan kritik: bocor S-2, S-3; akuntansi S-1, W-1 no. 6;
 * ux W-5). Rintisan F0, dilengkapi slice B; hanya slice B yang menyunting berkas ini.
 *
 * Aman untuk klien (K-8): hanya tipe dan daftar kunci, semua impor `import type`.
 *
 * Gerbang (`laporan/gerbang.ts`): seluruh DTO = N (halaman `aset`; null tanpa N). Baris transaksi tertaut hanya yang
 * lolos `A.transaksiTerlihat` (dimuat `aset-muat.ts`); `transaksi_lain` = T; `catatan`, `belum_terkait`, `boleh_ubah`,
 * dan `penyusutan_dipotong_bagi_hasil` = Pemodal.
 */
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import type { Status } from "./jenis";

export type { Status };

export type TransaksiAset = {
  id: Id;
  no_bukti: string | null;
  tanggal: Tanggal;
  /** Uraian, atau nama sub kategori bila uraian kosong. */
  uraian: string;
  /** TX-1 (0 bila belum diketahui). */
  jumlah: number;
  /**
   * Kritik bocor S-2: T → `hrefBuku(dasar, "transaksi", { cari: no_bukti })`; baris milik sendiri tanpa T →
   * `/catatan/belanja/{id}`; selain itu null (B-9).
   */
  href: string | null;
};

export type KepingAset = "tanpa_transaksi" | "umur_kosong" | "habis";

export type BarisAset = {
  id: Id;
  nama: string;
  /** Tanggal transaksi tertaut paling awal; null = belum ada transaksi (L-26). */
  tanggal_perolehan: Tanggal | null;
  /** AS-1 */
  perolehan: number;
  umur_tahun: number | null;
  /** Umur tahun × siklus per tahun (pembagi AS-2). */
  umur_musim: number | null;
  /** AS-2; null bila umur kosong (L-27). */
  per_musim: number | null;
  /** Musim ditutup yang dihitung AS-4 aset ini. */
  musim_disusutkan: number;
  /** AS-4 per aset */
  akumulasi: number;
  /** AS-1 − AS-4 */
  nilai_buku: number;
  habis: boolean;
  keping: KepingAset[];
  /** Pemodal saja. */
  catatan: string | null;
  /** Baris yang lolos `A.transaksiTerlihat`, urut tanggal. */
  transaksi: TransaksiAset[];
  /** Banyaknya baris tertaut yang tidak terlihat; null tanpa T (kritik bocor S-2: banyak mewarisi gerbang T). */
  transaksi_lain: number | null;
};

/** Baris panel "Alat dan infrastruktur belum terkait aset" (#belum-terkait, Pemodal). */
export type TransaksiBelumTerkait = { id: Id; no_bukti: string | null; tanggal: Tanggal; uraian: string; jumlah: number; href: string };

export type DtoAset = {
  ringkas: {
    /** Σ AS-1 */
    perolehan: number;
    /** AS-3 */
    per_musim: number;
    /** AS-4 */
    akumulasi: number;
    /** Σ AS-1 − AS-4 */
    nilai_buku: number;
    /** Banyaknya musim produksi yang ditutup. */
    musim_selesai: number;
    /** NR-2.2 + NR-2.3 (transaksi Investasi Alat dan Infrastruktur, tertaut atau tidak). */
    neraca_alat_infra: number;
    /**
     * neraca_alat_infra − Σ AS-1. Bukan jumlah daftar `belum_terkait`: AS-1 menjumlah baris tertaut apa pun jenisnya,
     * neraca hanya Investasi. Bisa negatif.
     */
    belum_terkait: number;
    /** Σ BH-2 musim ditutup (kritik akuntansi S-1); Pemodal saja, null untuk yang lain. */
    penyusutan_dipotong_bagi_hasil: number | null;
  };
  /** Urut tanggal perolehan (yang belum punya transaksi di akhir), lalu nama. */
  baris: BarisAset[];
  /** Pemodal saja. Kueri yang sama dengan L-10 (paling banyak 500 baris, terbaru dulu). */
  belum_terkait: TransaksiBelumTerkait[] | null;
  boleh_ubah: boolean;
};
export const KUNCI_DTO_ASET = ["ringkas", "baris", "belum_terkait", "boleh_ubah"] as const satisfies readonly (keyof DtoAset)[];

/** Kunci `ringkas` (uji allowlist). */
export const KUNCI_RINGKAS_ASET = [
  "perolehan",
  "per_musim",
  "akumulasi",
  "nilai_buku",
  "musim_selesai",
  "neraca_alat_infra",
  "belum_terkait",
  "penyusutan_dipotong_bagi_hasil",
] as const satisfies readonly (keyof DtoAset["ringkas"])[];

/** Kunci satu baris aset (uji allowlist). */
export const KUNCI_BARIS_ASET = [
  "id",
  "nama",
  "tanggal_perolehan",
  "perolehan",
  "umur_tahun",
  "umur_musim",
  "per_musim",
  "musim_disusutkan",
  "akumulasi",
  "nilai_buku",
  "habis",
  "keping",
  "catatan",
  "transaksi",
  "transaksi_lain",
] as const satisfies readonly (keyof BarisAset)[];
