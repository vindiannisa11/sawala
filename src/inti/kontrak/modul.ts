/**
 * Kontrak modul jenis usaha (RANCANGAN §4.3). Inti hanya mengenal bentuk ini; modul mendaftarkan
 * dirinya lewat `daftarkanModul`, dan inti tidak pernah mengimpor kode modul secara langsung.
 */
import type { PeranKategori, JenisAkuntansi } from "../skema/induk";
import { daftarkanTabelUsaha, daftarkanTindakanTabel, type AturanTindakanTabel, type TabelUsaha } from "../akses/tabel";
import type { Konteks } from "../akses/konteks";
import type { Peringatan } from "../catat/bersama/hasil";
import type { Penonton } from "../tampil/dashboard/jenis";
import type { KodeLaporan } from "../tampil/laporan/jenis";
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
  /**
   * Isi awal milik modul (rancangan Tahap 5 D-26), bentuknya milik modul; inti hanya meneruskannya ke
   * `Modul.salinIsiAwal`. Kosong: modul tidak menambah isi awal.
   */
  modul?: unknown;
};

/**
 * Peta nama → id baris yang baru dibuat `salinIsiAwal` inti (rancangan Tahap 5 D-26). Modul memakainya untuk
 * menerjemahkan rujukan nama di isi awalnya sendiri (misalnya bahan pada baris templat) menjadi id kebun ini.
 */
export type PetaIsiAwal = {
  bahan: ReadonlyMap<string, string>;
  satuan: ReadonlyMap<string, string>;
  sub_kategori: ReadonlyMap<string, string>;
  jenis_kegiatan: ReadonlyMap<string, string>;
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
  /**
   * Peta tindakan per tabel modul (rancangan Tahap 5 D-6; kritik bocor W-1): `A.buat/ubah/hapus` menolak tindakan di
   * luar peta untuk tabel yang tercantum, dan kolom `ubah` di luar allowlist tindakan itu. Didaftarkan `daftarkanModul`.
   */
  tindakanTabel?: Readonly<Record<string, AturanTindakanTabel>>;
  /**
   * Menyalin isi awal milik modul (`PilihanIsiAwal.modul`) saat kebun dibuat (rancangan Tahap 5 D-26). Dipanggil
   * `buatUsaha` di transaksi yang sama, sesudah isi awal inti, dengan konteks Pemodal kebun baru (`atur_usaha`).
   * Galat membatalkan pembuatan kebun. Peringatan (misalnya bahan yang tidak ditemukan) dikembalikan, tidak dilempar.
   */
  salinIsiAwal?(kx: Konteks, isi: unknown, peta: PetaIsiAwal): Promise<Peringatan[]>;
  /**
   * Langkah persiapan kebun milik modul (rancangan Tahap 6 D-10; kritik ux W-2: tanpa "Tanggal tanam"), disisipkan
   * sesudah langkah inti "Tahun usaha dan musim". Hanya untuk kartu persiapan Pemodal. Kosong: tidak ada langkah modul.
   */
  langkahPersiapan?(kx: Konteks): Promise<LangkahModul[]>;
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
  /**
   * Tombol "Catat keluar rambut" lahan ini (rancangan Tahap 5 D-16), atau null/kosong bila tidak ditampilkan. Inti
   * menampilkannya hanya bila ada; pemeriksaan izin tetap di perintahnya.
   * `href` RELATIF terhadap dasar kebun (mis. `/lahan/{unit}?musim={musim}`), karena kait tidak mengenal id kebun: inti
   * memasang awalan `/k/{usaha}`, memeriksa izin `catat_tanam`, dan menyembunyikan tombol bila musim berjalan terkunci.
   */
  rambut?: { href: string } | null;
};

/**
 * Satu baris jadwal hari ini di panel modul.
 * `href_catat` (rancangan Tahap 6, kritik ux W-4): tautan "Catat" dari jadwal, RELATIF terhadap dasar kebun (seperti
 * `rambut.href`), atau null bila sudah tertaut catatan. Inti memasang awalan dan hanya menampilkannya bila penonton
 * boleh `catat_kegiatan` dan musim berjalan tidak terkunci. `status_catat`: catatan yang sudah tertaut (TL-12), untuk
 * chip "Sudah dicatat"/"Direncanakan". Keduanya opsional; tidak ada = perilaku lama.
 */
export type JadwalPanelModul = {
  unit_id: string | null;
  uraian: string;
  keterangan: string | null;
  href_catat?: string | null;
  status_catat?: "selesai" | "rencana" | null;
};

/**
 * Satu baris "Perlu perhatian" dari modul (rancangan Tahap 6 D-26). Teks sudah jadi, hanya memakai nama dari data; elemen
 * "selalu" (stok dan jadwal terlihat semua peran). `bahan_id` dipakai inti untuk membuang baris yang sama dengan
 * peringatan stok (ST-MINUS, ST-BELUM-DIBELI) atau `kurang_stok` rencana hari yang sama.
 */
export type PerhatianPanelModul = { kode: string; berat: "perhatian" | "kritis"; teks: string; bahan_id?: string | null };

/** DTO kecil panel modul layar Hari ini; tidak memuat hasil hitung mentah. */
export type PanelModulHariIni = {
  judul: string;
  unit: UnitPanelModul[];
  jadwal: JadwalPanelModul[];
  /** Pesan bila data belum cukup (misalnya umur tanam belum diketahui), atau null. */
  catatan: string | null;
  /**
   * Unit yang ikut musim berjalan tetapi belum bertanggal tanam (temuan walkthrough S-3), atau null/tidak ada.
   * `href` RELATIF terhadap dasar kebun (seperti `rambut.href`); inti memasang awalan dan hanya meneruskannya bila
   * penonton boleh `catat_tanam` dan musim berjalan tidak terkunci (selain itu teks tanpa tautan).
   */
  tanpa_tanggal?: { unit_id: string[]; href: string } | null;
  /** Baris tambahan "Perlu perhatian" (TL-11, D-26), atau tidak ada/kosong. */
  perhatian?: PerhatianPanelModul[];
};

/**
 * Satu langkah persiapan milik modul (rancangan Tahap 6 D-10; kritik ux W-2). `href` RELATIF terhadap dasar kebun.
 * `opsional`: tampil berlabel "Opsional" dan tidak ikut syarat "semua langkah selesai" (misalnya Templat timeline).
 */
export type LangkahModul = { kode: string; judul: string; ket: string; selesai: boolean; href: string; opsional?: boolean };

/**
 * Pemeriksa rujukan kegiatan ke baris modul (rancangan Tahap 6 D-27). Dipanggil perintah kegiatan di dalam transaksi
 * tulis (`kx` = konteks transaksi) hanya bila `rujukan_modul` yang dikirim berbeda dari yang tersimpan (kritik BB-9).
 * Mengembalikan nilai yang disimpan (id baris), atau melempar GalatData bila baris tidak ada, milik kebun lain, atau
 * musimnya terkunci. Tidak pernah "lolos" diam-diam.
 */
export type RujukanKegiatanModul = {
  periksa(kx: Konteks, rujukan: string, isian: { unit_id: string | null; tanggal: Tanggal }): Promise<string | null>;
};

/**
 * Masukan kait panel Hari ini (rancangan Tahap 5 §5.4; kritik bocor S-2). Kait ini tidak menerima penonton, jadi hanya
 * boleh mengeluarkan elemen yang terlihat semua peran ("selalu"). Karena itu masukannya dipersempit: dari data inti hanya
 * bahan dan satuan (inti menyusun objek baru, bukan meneruskan `DataHitung`); `hasil` dan `data_modul` milik modul, dan
 * modul sendiri yang memilih bagiannya (misalnya pantau, jadwal, fase, timeline, jenis kerja) sebelum fungsi panel
 * berjalan. Transaksi, tutup buku, dan parameter uang tidak pernah termasuk.
 */
export type MasukanPanelModul<H = unknown, D = unknown> = {
  hasil: H;
  data_modul: D;
  data: Pick<DataHitung, "bahan" | "satuan">;
};

/** Masukan kait layar milik Pemodal atau yang menerima penonton (lengkapi, ringkasan laporan). */
export type MasukanLayarModul<H = unknown, D = unknown> = {
  hasil: H;
  data_modul: D;
  data: DataHitung;
  inti: HasilHitungInti;
};

/**
 * Satu butir Lengkapi data dari modul (rancangan Tahap 5 §5.4). Bentuknya sama dengan butir Lengkapi inti, tetapi
 * kodenya teks bebas milik modul (misalnya "L-31"); inti menambahkannya sesudah butir sendiri.
 */
export type ButirLengkapiModul = {
  kode: string;
  tingkat: "lengkapi" | "info";
  judul: string;
  banyak: number;
  contoh: { id: string; label: string; alasan: string; href: string | null }[];
  href_semua: string | null;
  catatan: string | null;
};

/**
 * Kait layar modul. `hasilModul` adalah `HasilHitungUsaha.modul` (bentuknya milik modul). Fungsi murni yang
 * mengembalikan DTO kecil, sehingga hasil hitung mentah tidak pernah sampai ke komponen klien.
 * Ditulis sebagai metode agar modul boleh memakai jenis hasilnya sendiri (parameter metode bivarian).
 */
export type LayarModul<H = unknown, D = unknown> = {
  /** Isian atribut kegiatan yang dinyatakan modul (misalnya cuaca). Kunci lain di atribut dibuang inti. */
  atributKegiatan: AtributKegiatan[];
  /** Istilah umur tanam untuk formulir dan daftar (misalnya singkat "HST"). */
  istilahUmur?: { singkat: string; panjang: string; belumDiketahui: string };
  /** Kode daftar pilihan bentuk hasil yang dipakai catatan penjualan (`penjualan.bentuk_id`). */
  daftarBentukHasil?: string;
  /** Tanggal tanam per unit (unit_id → tanggal) untuk musim berjalan; dipakai menghitung umur langsung di formulir. */
  tanggalTanamPerUnit(hasilModul: H, hariIni: Tanggal): Record<string, Tanggal>;
  /** Panel modul layar Hari ini, atau null bila tidak ada yang ditampilkan. Masukan dipersempit (MasukanPanelModul). */
  panelHariIni(m: MasukanPanelModul<H, D>, hariIni: Tanggal): PanelModulHariIni | null;
  /**
   * Butir Lengkapi data milik modul (rancangan Tahap 5 §5.4, L-31 sampai L-33). Lengkapi hanya untuk Pemodal; `dasar` =
   * `/k/{usaha_id}` untuk membangun tautan. Kosong: modul tidak menambah butir.
   */
  lengkapi?(m: MasukanLayarModul<H, D>, dasar: string): ButirLengkapiModul[];
  /**
   * Kalimat ringkas per laporan milik modul untuk indeks Laporan (rancangan Tahap 5 D-25), menurut penonton. Inti
   * memanggilnya hanya untuk laporan yang halamannya terbuka bagi penonton itu. `hariIni` = tanggal yang sama dengan
   * hitungan mesin permintaan ini.
   */
  ringkasLaporan?(m: MasukanLayarModul<H, D>, p: Penonton, hariIni: Tanggal): Partial<Record<KodeLaporan, string>>;
  /** Pemeriksa `kegiatan.rujukan_modul` (D-27). Kosong: modul tidak menerima rujukan (perintah menolak isian itu). */
  rujukanKegiatan?: RujukanKegiatanModul;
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
  if (m.tindakanTabel) daftarkanTindakanTabel(m.tindakanTabel);
}

export function ambilModul(kode: string): Modul | undefined {
  return modulTerdaftar.get(kode);
}

export function semuaModul(): Modul[] {
  return [...modulTerdaftar.values()];
}
