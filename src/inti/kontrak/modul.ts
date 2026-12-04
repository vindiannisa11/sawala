/**
 * Kontrak modul jenis usaha (RANCANGAN §4.3). Inti hanya mengenal bentuk ini; modul mendaftarkan
 * dirinya lewat `daftarkanModul`, dan inti tidak pernah mengimpor kode modul secara langsung.
 */
import type { PeranKategori, JenisAkuntansi } from "../skema/induk";
import { daftarkanTabelUsaha, type TabelUsaha } from "../akses/tabel";
import type { Konteks } from "../akses/konteks";
import type { DataHitung, MasukanModul, KonteksHitung, HasilHitungInti, Tanggal } from "../hitung/jenis";

/** Label istilah yang ditampilkan antarmuka (§4.2). */
export type Istilah = {
  usaha: string;
  usaha_jamak: string;
  unit: string;
  unit_jamak: string;
  siklus: string;
  siklus_jamak: string;
  ukuran: string;
  satuan_ukuran: string;
  hasil: string;
};

/**
 * Isi awal daftar milik inti. Rujukan antarbaris memakai nama (bukan id), karena id baru dibuat
 * saat isi awal disalin ke usaha. Sesudah disalin, tidak ada kaitan lagi dengan modul.
 */
export type IsiAwalInti = {
  kategori: { nama: string; peran: PeranKategori | null }[];
  /** `tanda_jatah`: sub kategori tombol "Ambil sisa jatah" (paling banyak satu; lihat skema sub_kategori). */
  sub_kategori: { nama: string; kategori: string; jenis: JenisAkuntansi; tanda_jatah?: boolean }[];
  satuan: { nama: string; tanda_hok?: boolean }[];
  bahan: {
    nama: string;
    satuan_pakai: string;
    kemasan_beli: string | null;
    isi_per_kemasan: number | null;
    batas_menipis: number | null;
    stok_awal: number;
  }[];
  jenis_kegiatan: { nama: string; sub_kategori_upah: string | null; tanda_olah_lahan?: boolean }[];
  /** Daftar label, misalnya { cuaca: [...], bentuk_hasil: [...] }. */
  pilihan: Record<string, string[]>;
};

export type PilihanIsiAwal = {
  kode: string;
  nama: string;
  keterangan: string;
  inti: IsiAwalInti;
};

export type Modul = {
  kode: string;
  nama: string;
  istilah: Istilah;
  /** Tabel tambahan modul yang dimiliki usaha (didaftarkan ke lapisan akses). */
  tabel: TabelUsaha[];
  isiAwal: PilihanIsiAwal[];
  /** Label daftar pilihan yang dipakai modul ini (misalnya cuaca). */
  daftarPilihan: { kode: string; nama: string }[];
  /** Hitungan modul (ATURAN-HITUNG bagian bertanda [Modul]). Kosong: modul tidak menambah hitungan. */
  hitung?: HitungModul;
  /** Layar dan panel tambahan (RANCANGAN §4.3 butir 4; Tahap 2 K-15). Kosong: modul tidak menambah apa pun di layar. */
  layar?: LayarModul;
};

/** Isian tambahan catatan kegiatan yang disimpan di `kegiatan.atribut` (JSON { kunci: pilihan_id }). */
export type AtributKegiatan = {
  /** Kunci di JSON atribut, misalnya kode daftar. */
  kunci: string;
  /** Kode daftar pilihan (`pilihan.daftar`) yang menjadi isi sah atribut ini. */
  daftar: string;
  /** Label isian di formulir. */
  label: string;
};

/** Satu lahan di panel modul layar Hari ini. Teks sudah jadi; inti hanya menampilkannya. */
export type UnitPanelModul = {
  unit_id: string;
  /** Umur tanam dalam hari (misalnya HST), atau null bila belum diketahui. */
  umur: number | null;
  /** Label fase, atau null. */
  fase: string | null;
  /** Keterangan panen singkat, atau null. */
  panen: string | null;
};

/** Satu baris jadwal hari ini di panel modul. */
export type JadwalPanelModul = { unit_id: string | null; uraian: string; keterangan: string | null };

/** DTO kecil panel modul layar Hari ini; tidak memuat hasil hitung mentah. */
export type PanelModulHariIni = {
  judul: string;
  unit: UnitPanelModul[];
  jadwal: JadwalPanelModul[];
  /** Pesan bila data belum cukup (misalnya umur tanam belum diketahui), atau null. */
  catatan: string | null;
};

/**
 * Kait layar modul. `hasilModul` adalah `HasilHitungUsaha.modul` (bentuknya milik modul). Fungsi murni yang
 * mengembalikan DTO kecil, sehingga hasil hitung mentah tidak pernah sampai ke komponen klien.
 * Ditulis sebagai metode agar modul boleh memakai jenis hasilnya sendiri (parameter metode bivarian).
 */
export type LayarModul<H = unknown> = {
  /** Isian atribut kegiatan yang dinyatakan modul (misalnya cuaca). Kunci lain di atribut dibuang inti. */
  atributKegiatan: AtributKegiatan[];
  /** Istilah umur tanam untuk formulir dan daftar (misalnya singkat "HST"). */
  istilahUmur?: { singkat: string; panjang: string; belumDiketahui: string };
  /** Kode daftar pilihan bentuk hasil yang dipakai catatan penjualan (`penjualan.bentuk_id`). */
  daftarBentukHasil?: string;
  /** Tanggal tanam per unit (unit_id → tanggal) untuk musim berjalan; dipakai menghitung umur langsung di formulir. */
  tanggalTanamPerUnit(hasilModul: H, hariIni: Tanggal): Record<string, Tanggal>;
  /** Panel modul layar Hari ini, atau null bila tidak ada yang ditampilkan. */
  panelHariIni(hasilModul: H, hariIni: Tanggal): PanelModulHariIni | null;
};

/**
 * Kait hitung modul. Inti memanggilnya tanpa mengenal isinya:
 * 1. `muat`: dipanggil src/inti/akses/muat.ts sesudah izin diperiksa; memuat baris hidup tabel modul.
 * 2. `masukanInti`: menurunkan masukan generik untuk inti (keikutsertaan unit per siklus, unit belum mulai).
 *    Hasilnya mengisi DataHitung.masukan_modul sebelum mesin inti berjalan.
 * 3. `hitung`: berjalan sesudah semua tingkat inti, dengan HasilHitungInti (misalnya KL-2 memakai PL-32).
 * Fungsi 2 dan 3 murni. Bentuk data dan hasil milik modul; inti menyimpannya sebagai `unknown`.
 * Ditulis sebagai metode agar modul boleh memakai jenis datanya sendiri (parameter metode bivarian).
 */
export type HitungModul<D = unknown, H = unknown> = {
  muat(kx: Konteks): Promise<D>;
  masukanInti(dataModul: D, data: DataHitung): MasukanModul;
  hitung(dataModul: D, k: KonteksHitung, inti: HasilHitungInti): H;
};

const modulTerdaftar = new Map<string, Modul>();

export function daftarkanModul(m: Modul) {
  modulTerdaftar.set(m.kode, m);
  daftarkanTabelUsaha(...m.tabel);
}

export function ambilModul(kode: string): Modul | undefined {
  return modulTerdaftar.get(kode);
}

export function semuaModul(): Modul[] {
  return [...modulTerdaftar.values()];
}
