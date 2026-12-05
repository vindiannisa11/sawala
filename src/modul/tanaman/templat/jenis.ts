/**
 * Bentuk isi awal milik Modul Tanaman (`PilihanIsiAwal.modul`; rancangan Tahap 5 D-15, D-26). Hanya jenis.
 *
 * Isi awal adalah DATA: nama bahan, fase, jenis kerja, dosis, dan HST hanya ada di berkas data folder ini
 * (`src/modul/tanaman/templat/`), tidak pernah di logika atau teks antarmuka. Rujukan antarbaris memakai nama, karena id
 * baru dibuat saat isi awal disalin ke kebun:
 * - `baris.bahan` dicocokkan dengan nama bahan kebun (tanpa membedakan huruf besar, spasi tepi dibuang); bila tidak ada,
 *   baris tetap dibuat tanpa bahan dan penyalin mengembalikan peringatan;
 * - `baris.jenis_kerja` dan `baris.fase` wajib ada di `jenis_kerja` dan `templat[].fase` isi awal yang sama (isi awal
 *   rusak bila tidak, dan penyalin melempar galat).
 */
import type { CARA_HOK } from "../skema";

export type JenisKerjaIsiAwal = {
  nama: string;
  cara_hok: (typeof CARA_HOK)[number];
  /** Patokan tenaga; null = belum diketahui (TL-4 menampilkan "belum diketahui" sampai diisi). */
  tangki_per_orang_per_hok: number | null;
  tangki_per_1000: number | null;
  hok_per_1000: number | null;
};

export type FaseIsiAwal = {
  nama: string;
  /** Kosong untuk fase yang hanya label timeline. */
  hst_mulai: number | null;
  tanda_panen?: boolean;
  tanda_rambut?: boolean;
};

export type BarisIsiAwal = {
  /** Kosong untuk baris yang mengikuti umur panen (fase bertanda panen). */
  hst: number | null;
  /** Nama fase dari `templat.fase`, atau null. */
  fase: string | null;
  kegiatan: string;
  /** Nama bahan kebun, atau null. */
  bahan: string | null;
  dosis_per_1000: number | null;
  satuan_dosis?: "pakai" | "kemasan";
  /** Nama jenis kerja dari `IsiAwalTanaman.jenis_kerja`, atau null. */
  jenis_kerja: string | null;
  cara_aplikasi: string | null;
  sumber?: string | null;
};

export type TemplatIsiAwal = {
  /**
   * Kode asal templat di kebun (`templat_timeline.kode_asal`), unik di dalam satu isi awal (isi awal rusak bila
   * kembar). Templat utama memakai kode pilihan isi awalnya (`PilihanIsiAwal.kode`); templat tambahan (misalnya arsip)
   * memakai kodenya sendiri. "Tambahkan isi awal" ditawarkan selama ada `kode_asal` isi awal yang belum ada di kebun
   * (rancangan Tahap 6 D-32; kritik ux S-4: hanya menurut `kode_asal` templat, tidak menurut judul pustaka).
   */
  kode_asal: string;
  /**
   * Templat disalin dalam keadaan diarsipkan (`templat_timeline.diarsipkan`): tersimpan dan bisa dibaca atau dipulihkan
   * di Pengaturan › Agronomi › Templat timeline, tetapi tidak tampil di pilihan Pakai templat (rancangan Tahap 6 D-32;
   * keputusan pemilik 17: Tabel B sebagai arsip). Kosong = tidak diarsipkan.
   */
  diarsipkan?: boolean;
  nama: string;
  komoditas: string | null;
  keterangan: string | null;
  parameter: {
    umur_panen_awal_hst: number | null;
    umur_panen_akhir_hst: number | null;
    hari_rambut_ke_panen_awal: number | null;
    hari_rambut_ke_panen_akhir: number | null;
    potensi_hasil_min_ton_ha: number | null;
    potensi_hasil_maks_ton_ha: number | null;
  };
  fase: FaseIsiAwal[];
  baris: BarisIsiAwal[];
};

export type PustakaIsiAwal = { judul: string; isi: string; sumber: string | null };

export type IsiAwalTanaman = {
  jenis_kerja: JenisKerjaIsiAwal[];
  templat: TemplatIsiAwal[];
  pustaka: PustakaIsiAwal[];
};
