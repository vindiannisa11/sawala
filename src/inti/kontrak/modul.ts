/**
 * Kontrak modul jenis usaha (RANCANGAN §4.3). Inti hanya mengenal bentuk ini; modul mendaftarkan
 * dirinya lewat `daftarkanModul`, dan inti tidak pernah mengimpor kode modul secara langsung.
 */
import type { PeranKategori, JenisAkuntansi } from "../skema/induk";
import { daftarkanTabelUsaha, type TabelUsaha } from "../akses/tabel";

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
  sub_kategori: { nama: string; kategori: string; jenis: JenisAkuntansi }[];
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
