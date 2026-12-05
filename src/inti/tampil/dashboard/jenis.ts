/**
 * Kontrak DTO Dashboard Pemodal (RANCANGAN §7.3, §11 Tahap 3; rancangan Tahap 3 §3.2, D-3, D-4; keputusan kritik).
 *
 * Aman untuk klien (K-8): hanya jenis dan konstanta, dan semua impor berupa `import type` (tidak pernah memuat
 * lapisan akses atau basis data saat berjalan). Komponen klien mengimpor berkas ini langsung, bukan `index.ts`.
 *
 * Aturan:
 * - DTO hanya memuat angka, tanggal, kode, label, kalimat Indonesia, id yang diizinkan gerbang (§3.4), dan href.
 *   Tidak pernah subpohon `hasil`, baris mentah `data.*`, atau `rincian`.
 * - Elemen yang tergerbang bernilai `null` atau tidak ada di larik; statusnya ikut tersembunyi. Setiap boolean, banyak,
 *   atau nada yang diturunkan dari elemen bergerbang mewarisi gerbang elemen itu (kritik bocor W-2).
 * - Sesudah F0 hanya slice P yang boleh mengubah berkas ini (kritik ux W-6).
 * - `Penonton` hanya membawa tiga sakelar lihat (kritik bocor S-1) dan tidak pernah menjadi prop komponen klien.
 */
import type { Peran } from "@/inti/skema/akun";
import type { SakelarAkses } from "@/inti/akses/izin";
import type { Konteks } from "@/inti/akses/konteks";
import type {
  Id,
  KodeKontrol,
  KodeSorotan,
  LingkupUnit,
  StatusAnggaran,
  StatusJatah,
  StatusKontrol,
  StatusSorotan,
  SumberDana,
  Tanggal,
} from "@/inti/hitung/jenis";
import type { DanaHariIni } from "@/inti/tampil/hari-ini";

// ---------------------------------------------------------------------------
// Penonton
// ---------------------------------------------------------------------------

/** Tiga sakelar lihat (RANCANGAN §3.3): T = semua transaksi, L = laba dan bagi hasil, N = neraca dan anggaran. */
export type SakelarLihat = Pick<SakelarAkses, "lihat_semua_transaksi" | "lihat_laba_bagi_hasil" | "lihat_neraca_anggaran">;

/** Siapa yang melihat dashboard. Bukan prop komponen klien. */
export type Penonton = { peran: Peran; sakelar: SakelarLihat; usaha_id: string };

/** Penonton dari konteks; hanya tiga boolean sakelar yang disalin, bukan seluruh baris pengaturan usaha. */
export const penontonDari = (kx: Pick<Konteks, "peran" | "pengaturan" | "usaha_id">): Penonton => ({
  peran: kx.peran,
  sakelar: {
    lihat_semua_transaksi: kx.pengaturan.lihat_semua_transaksi === true,
    lihat_laba_bagi_hasil: kx.pengaturan.lihat_laba_bagi_hasil === true,
    lihat_neraca_anggaran: kx.pengaturan.lihat_neraca_anggaran === true,
  },
  usaha_id: kx.usaha_id,
});

// ---------------------------------------------------------------------------
// Kode dan nada
// ---------------------------------------------------------------------------

/** Nada tampilan (warna chip/meter); status mesin dipetakan lewat teks.ts. */
export type Nada = "kritis" | "perhatian" | "ok" | "info" | "netral";

/** KA-1 sampai KA-8 (ATURAN §16.1). */
export type KodeKartu = "KA-1" | "KA-2" | "KA-3" | "KA-4" | "KA-5" | "KA-6" | "KA-7" | "KA-8";

/**
 * Butir Lengkapi data milik inti (rancangan Tahap 3 §6). Butir milik modul (Tahap 5 §5.4, mis. L-31..L-33 Tanaman)
 * memakai `KodeButirLengkapi`; judulnya dari modul, bukan dari `JUDUL_LENGKAPI`.
 */
export type KodeLengkapi =
  | "L-1" | "L-2" | "L-3" | "L-4" | "L-5" | "L-6" | "L-7" | "L-8" | "L-9" | "L-10"
  | "L-11" | "L-12" | "L-13" | "L-14" | "L-15" | "L-16" | "L-17" | "L-18" | "L-19" | "L-20"
  | "L-21" | "L-22" | "L-23" | "L-24" | "L-25" | "L-26" | "L-27" | "L-28" | "L-29" | "L-30";

/** Kode butir Lengkapi di DTO: kode inti, atau kode modul berbentuk "L-{nomor}" (Tahap 5 §5.4). */
export type KodeButirLengkapi = KodeLengkapi | `L-${number}`;

/** DN-1 sampai DN-6 (ATURAN §12). */
export type KodeKebutuhan = "DN-1" | "DN-2" | "DN-3" | "DN-4" | "DN-5" | "DN-6";

// ---------------------------------------------------------------------------
// Bagian DTO
// ---------------------------------------------------------------------------

export type KartuDash = {
  kode: KodeKartu;
  judul: string;
  nilai: number;
  keterangan: string;
  meter: { rasio: number; nada: Nada } | null;
  href: string | null;
};

export type UbinTambahan = {
  /** DO-10 minggu hariIni (selalu terlihat). */
  jatah: { pribadi: number; per_minggu: number | null; rasio: number | null; status: StatusJatah | null; status_label: string | null };
  /** Pemodal saja. */
  belum_diperiksa: { banyak: number; total: number; href: string } | null;
};

export type SorotanDash = {
  kode: KodeSorotan;
  judul: string;
  status: StatusSorotan;
  status_label: string;
  keterangan: string;
  href: string | null;
  /** `nilai`/`pendukung` mesin, tergerbang bersama sorotannya; untuk paritas (a), tidak ditampilkan. */
  nilai: number | null;
  pendukung: number | string | null;
};

export type KontrolDash = {
  kode: KodeKontrol;
  judul: string;
  status: StatusKontrol;
  status_label: string;
  selisih: number | null;
  /** Kalimat CEK (teksKontrol); null bila OK. */
  keterangan: string | null;
  href: string | null;
};

export type MusimDash = {
  terbuka: { id: Id; nama: string; tanggal_buka: Tanggal | null; hari_ke: number | null }[];
  /** Gerbang L; null bila tergerbang atau 0 (D-13: tampil hanya bila > 0). */
  saldo_rugi_dibawa: number | null;
};

export type MingguArus = {
  minggu: Tanggal;
  keluar: number;
  /** Gerbang L. */
  masuk: number | null;
  kumulatif: number;
  /** Gerbang N. */
  persen_rencana: number | null;
  berjalan: boolean;
};

export type GrafikArus = {
  minggu: MingguArus[];
  /** Gerbang N. */
  total_rencana: number | null;
  /** Gerbang L: false bila tergerbang (kritik bocor W-2). */
  ada_masuk: boolean;
  /** Gerbang N: null bila tergerbang (kritik bocor W-2). */
  rencana_belum_lengkap: boolean | null;
};

export type MingguDana = {
  minggu: Tanggal;
  kebun: number;
  pribadi: number;
  persen_pribadi: number | null;
  status: StatusJatah | null;
  status_label: string | null;
  berjalan: boolean;
};

export type GrafikDanaMinggu = {
  minggu: MingguDana[];
  jatah: number | null;
  /** Baris total DO-10 (dihitung proyektor; persen null bila kebun + pribadi = 0). */
  total: { kebun: number; pribadi: number; persen_pribadi: number | null };
};

export type BarisAnggaran = {
  kategori_id: Id;
  nama: string;
  /** Ada pos rencana belum diketahui di kategori ini (nama bertanda " *"). */
  bertanda: boolean;
  rencana: number;
  realisasi: number;
  /** AG-6: rencana − realisasi (negatif bila melebihi). */
  selisih: number;
  rasio: number | null;
  status: StatusAnggaran;
  status_label: string;
  nada: Nada;
};

/** `paling_melebihi` (AG-8) sengaja tidak ada (keputusan kritik: cocok S-4, ux S-6). */
export type GrafikAnggaran = {
  /** Termasuk baris berstatus `nihil` (hanya grafik yang membuangnya; tabel tetap). */
  baris: BarisAnggaran[];
  total: { rencana: number; realisasi: number; selisih: number; rasio: number | null };
  total_melebihi: boolean;
  /** AG-9 (Dashboard D37:G37), agar Σ baris + belum diklasifikasi = total. */
  belum_diklasifikasi: { rencana: number; realisasi: number };
  pos_belum_diketahui: number;
};

export type BarisKebutuhan = {
  kode: KodeKebutuhan;
  label: string;
  /** Hanya untuk tampilan; grafik mencetak |nilai|. */
  tanda: "+" | "-" | "=";
  /** Angka mesin bertanda apa adanya (DN-5 negatif; kritik cocok S-5). */
  nilai: number;
};

export type GrafikKebutuhan = {
  baris: BarisKebutuhan[];
  perlu: number;
  /** Masukan ux W-7 yang sama dengan kalimat SR-9 (`kebutuhanBelumBisaDihitung`); bergerbang N bersama `kebutuhan`. */
  ada_rencana: boolean;
  ada_hutang: boolean;
};

export type EntriDash = {
  id: Id;
  no_bukti: string | null;
  tanggal: Tanggal;
  judul: string;
  rinci: string;
  nilai: number | null;
  oleh: string;
  keping: ("kas_pemodal" | "belum_lengkap")[];
  diperiksa: boolean;
  href: string;
};

export type PanelEntri = { baris: EntriDash[]; banyak: number; total: number; href_semua: string };

export type ContohLengkapi = { id: Id; label: string; alasan: string; href: string | null };

export type ButirLengkapi = {
  kode: KodeButirLengkapi;
  tingkat: "lengkapi" | "info";
  judul: string;
  banyak: number;
  contoh: ContohLengkapi[];
  href_semua: string | null;
  catatan: string | null;
};

export type DtoLengkapi = { butir: ButirLengkapi[]; banyak_lengkapi: number; banyak_info: number };

// ---------------------------------------------------------------------------
// DTO utama
// ---------------------------------------------------------------------------

export type DtoDashboard = {
  hari_ini: Tanggal;
  /** Dihitung ulang atas sorotan yang lolos gerbang (D-4, D-7). */
  ringkasan: { kritis: number; perhatian: number; teks: string };
  musim: MusimDash;
  /** potongDanaHariIni, dipakai ulang oleh HeroDana. */
  dana: DanaHariIni;
  kebutuhan: GrafikKebutuhan | null;
  kartu: KartuDash[];
  ubin: UbinTambahan;
  sorotan: SorotanDash[];
  kontrol: KontrolDash[] | null;
  /** Contoh ≤ 3 per butir di dashboard. */
  lengkapi: DtoLengkapi | null;
  entri: PanelEntri | null;
  dana_minggu: GrafikDanaMinggu;
  arus: GrafikArus | null;
  anggaran: GrafikAnggaran | null;
};

export type KunciDtoDashboard = keyof DtoDashboard;

export const KUNCI_DTO_DASHBOARD = [
  "hari_ini",
  "ringkasan",
  "musim",
  "dana",
  "kebutuhan",
  "kartu",
  "ubin",
  "sorotan",
  "kontrol",
  "lengkapi",
  "entri",
  "dana_minggu",
  "arus",
  "anggaran",
] as const satisfies readonly KunciDtoDashboard[];

/** Pemeriksaan saat kompilasi arah sebaliknya: setiap kunci DtoDashboard ada di KUNCI_DTO_DASHBOARD. */
export const KUNCI_DTO_DASHBOARD_LENGKAP: Exclude<KunciDtoDashboard, (typeof KUNCI_DTO_DASHBOARD)[number]> extends never
  ? true
  : never = true;

// ---------------------------------------------------------------------------
// Masukan dari muatDashboard (lapisan akses)
// ---------------------------------------------------------------------------

/** Kolom transaksi yang boleh dibawa panel Entri (allowlist) + nama pembuat. */
export type BarisEntriMuat = {
  id: Id;
  no_bukti: string | null;
  tanggal: Tanggal;
  uraian: string | null;
  dibayar_ke: string | null;
  jumlah: number | null;
  kuantitas: number | null;
  harga_satuan: number | null;
  sub_kategori_id: Id | null;
  lingkup_unit: LingkupUnit;
  satuan_id: Id | null;
  sumber_dana: SumberDana;
  diperiksa_pada: string | null;
  nama_pembuat: string;
};

/** Diisi muatDashboard; objek kosong boleh di uji murni. */
export type MasukanDashboard = {
  entri?: { baris: BarisEntriMuat[]; banyak: number; total: number };
  dp_tanpa_hutang?: { banyak: number; contoh: { id: Id; no_bukti: string | null; tanggal: Tanggal }[] };
  aset_kosong?: { banyak: number; contoh: { id: Id; no_bukti: string | null; tanggal: Tanggal }[] };
};
