/**
 * Isi awal jagung manis (RANCANGAN §5.3 dan §11 Tahap 0).
 *
 * Sumber: tab Daftar workbook Kebun Gantar per 2 Desember 2026, ditambah butir yang diputuskan di §5.3:
 * - sub kategori Penyiangan & Pembumbunan dan Pengairan (Tenaga Kerja), Jatah Mingguan (Kasbon Pengelola);
 * - bahan SP-36;
 * - jenis kegiatan Bumbun.
 * Hasilnya 9 kategori, 36 sub kategori, 14 bahan, 10 jenis kegiatan. Tanda `?` di Excel menjadi null.
 *
 * Ini hanya isi awal. Sesudah disalin ke kebun, setiap baris bisa diubah, ditambah, atau dinonaktifkan.
 */
import type { PilihanIsiAwal } from "../../../inti/kontrak/modul";
import { isiAwalAgronomiJagungManis } from "./jagung-manis-agronomi";

export const isiAwalJagungManis: PilihanIsiAwal = {
  kode: "jagung_manis",
  nama: "Jagung manis",
  keterangan:
    "9 kategori, 36 sub kategori, 14 bahan, 10 jenis kegiatan, satuan, dan cuaca dari pembukuan kebun jagung manis contoh, " +
    "ditambah templat timeline berbasis jurnal (fase dan umur panen), 3 jenis kerja, dan 3 halaman pustaka.",
  // Isi awal agronomi (rancangan Tahap 5 D-15, D-26): disalin kait Modul.salinIsiAwal di transaksi yang sama.
  modul: isiAwalAgronomiJagungManis,
  inti: {
    kategori: [
      { nama: "Tanah", peran: "tanah" },
      { nama: "Tenaga Kerja", peran: "tenaga_kerja" },
      { nama: "Saprodi", peran: "saprodi" },
      { nama: "Alat", peran: "alat" },
      { nama: "Infrastruktur", peran: "infrastruktur" },
      { nama: "Sewa", peran: "sewa" },
      { nama: "Operasional", peran: null },
      { nama: "Kerugian", peran: null },
      { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" },
    ],
    sub_kategori: [
      { nama: "Pembayaran Tanah", kategori: "Tanah", jenis: "investasi" },
      { nama: "Biaya Perolehan Tanah", kategori: "Tanah", jenis: "investasi" },
      { nama: "Penyiapan Lahan", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Penanaman", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Pemupukan", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Penyemprotan Hama & Pupuk Daun", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Penyemprotan Gulma", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Penyiangan & Pembumbunan", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Pengairan", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Panen", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Tenaga Kerja Lainnya", kategori: "Tenaga Kerja", jenis: "biaya_usahatani" },
      { nama: "Benih", kategori: "Saprodi", jenis: "biaya_usahatani" },
      { nama: "Pupuk & Pembenah Tanah", kategori: "Saprodi", jenis: "biaya_usahatani" },
      { nama: "Pestisida", kategori: "Saprodi", jenis: "biaya_usahatani" },
      { nama: "Herbisida", kategori: "Saprodi", jenis: "biaya_usahatani" },
      { nama: "Bahan Lain", kategori: "Saprodi", jenis: "biaya_usahatani" },
      { nama: "Alat Semprot", kategori: "Alat", jenis: "investasi" },
      { nama: "Pompa & Selang", kategori: "Alat", jenis: "investasi" },
      { nama: "Kendaraan", kategori: "Alat", jenis: "investasi" },
      { nama: "Alat Lainnya", kategori: "Alat", jenis: "investasi" },
      { nama: "Sumur", kategori: "Infrastruktur", jenis: "investasi" },
      { nama: "Infrastruktur Lainnya", kategori: "Infrastruktur", jenis: "investasi" },
      { nama: "Sewa Lahan", kategori: "Sewa", jenis: "biaya_usahatani" },
      { nama: "BBM & Transportasi", kategori: "Operasional", jenis: "biaya_umum" },
      { nama: "Konsumsi", kategori: "Operasional", jenis: "biaya_umum" },
      { nama: "Perlengkapan Kerja", kategori: "Operasional", jenis: "biaya_umum" },
      { nama: "Perlengkapan Pondok", kategori: "Operasional", jenis: "biaya_umum" },
      { nama: "Listrik & Instalasi", kategori: "Operasional", jenis: "biaya_umum" },
      { nama: "Sewa Tempat Tinggal", kategori: "Operasional", jenis: "biaya_umum" },
      { nama: "Lainnya", kategori: "Operasional", jenis: "biaya_umum" },
      { nama: "Kerugian", kategori: "Kerugian", jenis: "biaya_umum" },
      { nama: "Makan & Sembako", kategori: "Kasbon Pengelola", jenis: "piutang_pengelola" },
      { nama: "Kopi & Rokok", kategori: "Kasbon Pengelola", jenis: "piutang_pengelola" },
      { nama: "Kuota Internet", kategori: "Kasbon Pengelola", jenis: "piutang_pengelola" },
      { nama: "Pribadi Lainnya", kategori: "Kasbon Pengelola", jenis: "piutang_pengelola" },
      { nama: "Jatah Mingguan", kategori: "Kasbon Pengelola", jenis: "piutang_pengelola", tanda_jatah: true },
    ],
    // Satuan yang dipakai di tab Daftar, Transaksi, Update Harian, dan Rencana Anggaran
    // (Kg dan kg menjadi satu, §9.1). HOK bertanda satuan upah harian.
    satuan: [
      { nama: "kg" },
      { nama: "g" },
      { nama: "ml" },
      { nama: "Liter" },
      { nama: "HOK", tanda_hok: true },
      { nama: "Karung" },
      { nama: "Botol" },
      { nama: "Boks" },
      { nama: "Bungkus" },
      { nama: "Kantong" },
      { nama: "Kotak" },
      { nama: "Renceng" },
      { nama: "Paket" },
      { nama: "Pcs" },
      { nama: "Set" },
      { nama: "Unit" },
      { nama: "Bulan" },
      { nama: "Tahun" },
      { nama: "Transaksi" },
    ],
    bahan: [
      { nama: "Roundup", satuan_pakai: "ml", kemasan_beli: "Botol", isi_per_kemasan: 1000, batas_menipis: 1000, stok_awal: 0 },
      { nama: "Indamin", satuan_pakai: "ml", kemasan_beli: "Botol", isi_per_kemasan: 1000, batas_menipis: 200, stok_awal: 0 },
      { nama: "Urea", satuan_pakai: "kg", kemasan_beli: "Karung", isi_per_kemasan: 50, batas_menipis: 25, stok_awal: 0 },
      { nama: "Phonska", satuan_pakai: "kg", kemasan_beli: "Karung", isi_per_kemasan: 50, batas_menipis: 25, stok_awal: 0 },
      { nama: "NPK 16-16-16", satuan_pakai: "kg", kemasan_beli: "Karung", isi_per_kemasan: null, batas_menipis: 10, stok_awal: 0 },
      { nama: "KCl", satuan_pakai: "kg", kemasan_beli: "Karung", isi_per_kemasan: null, batas_menipis: 5, stok_awal: 0 },
      { nama: "SP-36", satuan_pakai: "kg", kemasan_beli: "Karung", isi_per_kemasan: null, batas_menipis: null, stok_awal: 0 },
      { nama: "Furadan", satuan_pakai: "kg", kemasan_beli: "Boks", isi_per_kemasan: null, batas_menipis: 1, stok_awal: 0 },
      { nama: "Dolomit", satuan_pakai: "kg", kemasan_beli: "Karung", isi_per_kemasan: null, batas_menipis: 10, stok_awal: 0 },
      { nama: "Pupuk Kandang", satuan_pakai: "kg", kemasan_beli: "Karung", isi_per_kemasan: null, batas_menipis: 50, stok_awal: 0 },
      { nama: "Sagitri", satuan_pakai: "ml", kemasan_beli: "Botol", isi_per_kemasan: null, batas_menipis: 100, stok_awal: 0 },
      { nama: "Marshal 25DS", satuan_pakai: "g", kemasan_beli: "Bungkus", isi_per_kemasan: null, batas_menipis: 50, stok_awal: 0 },
      { nama: "Abamektin", satuan_pakai: "ml", kemasan_beli: "Botol", isi_per_kemasan: null, batas_menipis: 50, stok_awal: 0 },
      { nama: "Imidakloprid", satuan_pakai: "g", kemasan_beli: "Bungkus", isi_per_kemasan: null, batas_menipis: 50, stok_awal: 0 },
    ],
    // Saran sub kategori upah adalah usulan awal agar formulir Catat belanja bisa mengisi otomatis;
    // Pemodal bisa mengubahnya di Pengaturan.
    jenis_kegiatan: [
      { nama: "Olah lahan", sub_kategori_upah: "Penyiapan Lahan", tanda_olah_lahan: true },
      { nama: "Tanam", sub_kategori_upah: "Penanaman" },
      { nama: "Kocor", sub_kategori_upah: "Pemupukan" },
      { nama: "Tabur pupuk", sub_kategori_upah: "Pemupukan" },
      { nama: "Semprot", sub_kategori_upah: "Penyemprotan Hama & Pupuk Daun" },
      { nama: "Siang (gulma)", sub_kategori_upah: "Penyiangan & Pembumbunan" },
      { nama: "Bumbun", sub_kategori_upah: "Penyiangan & Pembumbunan" },
      { nama: "Pengairan", sub_kategori_upah: "Pengairan" },
      { nama: "Panen", sub_kategori_upah: "Panen" },
      { nama: "Lainnya", sub_kategori_upah: "Tenaga Kerja Lainnya" },
    ],
    pilihan: {
      cuaca: ["Cerah", "Berawan", "Hujan ringan", "Hujan lebat"],
      bentuk_hasil: [],
    },
  },
};
