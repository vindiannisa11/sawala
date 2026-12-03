CREATE TABLE `anggota` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`pengguna_id` text NOT NULL,
	`peran` text NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pengguna_id`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `anggota_usaha_pengguna` ON `anggota` (`usaha_id`,`pengguna_id`);--> statement-breakpoint
CREATE INDEX `anggota_pengguna` ON `anggota` (`pengguna_id`);--> statement-breakpoint
CREATE TABLE `pengguna` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`nama` text NOT NULL,
	`pengenal_masuk` text NOT NULL,
	`sandi_hash` text NOT NULL,
	`admin_situs` integer DEFAULT false NOT NULL,
	`aktif` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pengguna_pengenal_masuk` ON `pengguna` (`pengenal_masuk`);--> statement-breakpoint
CREATE TABLE `riwayat` (
	`id` text PRIMARY KEY NOT NULL,
	`usaha_id` text,
	`pengguna_id` text,
	`waktu` text NOT NULL,
	`tabel` text NOT NULL,
	`baris_id` text NOT NULL,
	`aksi` text NOT NULL,
	`sebelum` text,
	`sesudah` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pengguna_id`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `riwayat_usaha_waktu` ON `riwayat` (`usaha_id`,`waktu`);--> statement-breakpoint
CREATE INDEX `riwayat_baris` ON `riwayat` (`tabel`,`baris_id`);--> statement-breakpoint
CREATE TABLE `sesi` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`pengguna_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`kedaluwarsa` text NOT NULL,
	FOREIGN KEY (`pengguna_id`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sesi_token_hash` ON `sesi` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sesi_pengguna` ON `sesi` (`pengguna_id`);--> statement-breakpoint
CREATE TABLE `undangan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`jenis` text NOT NULL,
	`usaha_id` text,
	`peran` text,
	`pengguna_id` text,
	`nama_usulan` text,
	`token_hash` text NOT NULL,
	`kedaluwarsa` text NOT NULL,
	`dipakai_pada` text,
	`dipakai_oleh` text,
	`dicabut_pada` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pengguna_id`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`dipakai_oleh`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `undangan_token_hash` ON `undangan` (`token_hash`);--> statement-breakpoint
CREATE INDEX `undangan_usaha` ON `undangan` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `usaha` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`nama` text NOT NULL,
	`modul` text NOT NULL,
	`lokasi` text,
	`mulai_pencatatan` text,
	`diarsipkan` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bahan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`satuan_pakai_id` text NOT NULL,
	`kemasan_beli_id` text,
	`isi_per_kemasan` real,
	`batas_menipis` real,
	`stok_awal` real DEFAULT 0 NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`satuan_pakai_id`) REFERENCES `satuan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`kemasan_beli_id`) REFERENCES `satuan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bahan_usaha_id_id` ON `bahan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `bahan_usaha` ON `bahan` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `jenis_kegiatan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`sub_kategori_upah_id` text,
	`tanda_olah_lahan` integer DEFAULT false NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`sub_kategori_upah_id`) REFERENCES `sub_kategori`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jenis_kegiatan_usaha_id_id` ON `jenis_kegiatan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `jenis_kegiatan_usaha` ON `jenis_kegiatan` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `kategori` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`peran` text,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `kategori_usaha_id_id` ON `kategori` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `kategori_usaha` ON `kategori` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `pengaturan_usaha` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`upah_per_hok` integer DEFAULT 100000 NOT NULL,
	`porsi_pengelola` real DEFAULT 0.5 NOT NULL,
	`potong_biaya_umum` integer DEFAULT true NOT NULL,
	`potong_penyusutan` integer DEFAULT true NOT NULL,
	`perlakuan_rugi` text DEFAULT 'dibawa' NOT NULL,
	`jatah_pribadi_per_minggu` integer DEFAULT 400000 NOT NULL,
	`siklus_per_tahun` integer DEFAULT 3 NOT NULL,
	`masa_manfaat_persiapan_milik_tahun` integer DEFAULT 5 NOT NULL,
	`siklus_berjalan_id` text,
	`ambang_sorotan` text,
	`izin_catat_kas_pemodal` integer DEFAULT false NOT NULL,
	`izin_catat_penjualan` integer DEFAULT true NOT NULL,
	`izin_ubah_timeline` integer DEFAULT true NOT NULL,
	`lihat_semua_transaksi` integer DEFAULT false NOT NULL,
	`lihat_laba_bagi_hasil` integer DEFAULT false NOT NULL,
	`lihat_neraca_anggaran` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_berjalan_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pengaturan_usaha_usaha` ON `pengaturan_usaha` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `pilihan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`daftar` text NOT NULL,
	`nama` text NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pilihan_usaha_id_id` ON `pilihan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `pilihan_usaha_daftar` ON `pilihan` (`usaha_id`,`daftar`);--> statement-breakpoint
CREATE TABLE `satuan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`tanda_hok` integer DEFAULT false NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `satuan_usaha_id_id` ON `satuan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `satuan_usaha` ON `satuan` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `siklus` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`komoditas` text,
	`jenis` text DEFAULT 'produksi' NOT NULL,
	`tahun_usaha_id` text NOT NULL,
	`tanggung_biaya_bersama` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'rencana' NOT NULL,
	`tanggal_buka` text,
	`tanggal_tutup` text,
	`gagal_panen` integer DEFAULT false NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`tahun_usaha_id`) REFERENCES `tahun_usaha`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `siklus_usaha_id_id` ON `siklus` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `siklus_usaha` ON `siklus` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `sub_kategori` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`kategori_id` text NOT NULL,
	`nama` text NOT NULL,
	`jenis` text NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`kategori_id`) REFERENCES `kategori`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sub_kategori_usaha_id_id` ON `sub_kategori` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `sub_kategori_usaha` ON `sub_kategori` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `tahun_usaha` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`mulai` text NOT NULL,
	`akhir` text NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tahun_usaha_usaha_id_id` ON `tahun_usaha` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `tahun_usaha_usaha` ON `tahun_usaha` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `unit` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`kode` text NOT NULL,
	`nama` text,
	`kepemilikan` text,
	`ukuran` real,
	`sumber_air` text,
	`keterangan` text,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unit_usaha_id_id` ON `unit` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `unit_usaha` ON `unit` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `anggaran_pos` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`kelompok` text,
	`uraian` text NOT NULL,
	`satuan_id` text,
	`harga_satuan` integer,
	`cara_kuantitas` text NOT NULL,
	`kebutuhan_per_1000` real,
	`pembulatan` real,
	`kuantitas_total` real,
	`jumlah` integer,
	`sub_kategori_id` text,
	`siklus_id` text,
	`urutan` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`satuan_id`) REFERENCES `satuan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`sub_kategori_id`) REFERENCES `sub_kategori`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `anggaran_pos_usaha_id_id` ON `anggaran_pos` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `anggaran_pos_usaha` ON `anggaran_pos` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `anggaran_pos_unit` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`pos_id` text NOT NULL,
	`unit_id` text NOT NULL,
	`kuantitas` real,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`pos_id`) REFERENCES `anggaran_pos`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `anggaran_pos_unit_usaha_id_id` ON `anggaran_pos_unit` (`usaha_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `anggaran_pos_unit_pos_unit` ON `anggaran_pos_unit` (`pos_id`,`unit_id`);--> statement-breakpoint
CREATE TABLE `aset` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`umur_tahun` real,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `aset_usaha_id_id` ON `aset` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `aset_usaha` ON `aset` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `dana_operasional` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`tanggal` text NOT NULL,
	`jumlah` integer NOT NULL,
	`uraian` text,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dana_operasional_usaha_id_id` ON `dana_operasional` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `dana_operasional_usaha` ON `dana_operasional` (`usaha_id`,`tanggal`);--> statement-breakpoint
CREATE TABLE `hutang` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`tanggal` text NOT NULL,
	`pihak` text NOT NULL,
	`uraian` text,
	`jumlah_awal` integer NOT NULL,
	`jatuh_tempo` text,
	`terkait` text DEFAULT 'lainnya' NOT NULL,
	`tahun_usaha_id` text,
	`transaksi_asal_id` text,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`tahun_usaha_id`) REFERENCES `tahun_usaha`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`transaksi_asal_id`) REFERENCES `transaksi`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hutang_usaha_id_id` ON `hutang` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `hutang_usaha` ON `hutang` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `lampiran` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`pemilik_jenis` text NOT NULL,
	`pemilik_id` text NOT NULL,
	`berkas` text NOT NULL,
	`jenis_mime` text,
	`ukuran` integer,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lampiran_usaha_id_id` ON `lampiran` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `lampiran_pemilik` ON `lampiran` (`usaha_id`,`pemilik_jenis`,`pemilik_id`);--> statement-breakpoint
CREATE TABLE `nota` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`tanggal` text NOT NULL,
	`dibayar_ke` text,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `nota_usaha_id_id` ON `nota` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `nota_usaha` ON `nota` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `pembayaran_bagi_hasil` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`tanggal` text NOT NULL,
	`siklus_id` text NOT NULL,
	`jumlah_dibayar` integer NOT NULL,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pembayaran_bagi_hasil_usaha_id_id` ON `pembayaran_bagi_hasil` (`usaha_id`,`id`);--> statement-breakpoint
CREATE TABLE `penjualan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`tanggal` text NOT NULL,
	`unit_id` text,
	`siklus_id` text,
	`cara_jual` text DEFAULT 'timbang' NOT NULL,
	`bentuk_id` text,
	`berat_kg` real,
	`harga_per_kg` integer,
	`potongan_per_kg` integer DEFAULT 0 NOT NULL,
	`pembeli` text,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`bentuk_id`) REFERENCES `pilihan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `penjualan_usaha_id_id` ON `penjualan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `penjualan_usaha` ON `penjualan` (`usaha_id`,`tanggal`);--> statement-breakpoint
CREATE TABLE `transaksi` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`tanggal` text NOT NULL,
	`no_bukti` text NOT NULL,
	`nota_id` text,
	`sub_kategori_id` text,
	`lingkup_unit` text DEFAULT 'belum' NOT NULL,
	`unit_id` text,
	`siklus_id` text,
	`tahun_usaha_id` text,
	`uraian` text,
	`satuan_id` text,
	`kuantitas` real,
	`harga_satuan` integer,
	`jumlah` integer,
	`status` text DEFAULT 'lunas' NOT NULL,
	`dibayar_ke` text,
	`sumber_dana` text NOT NULL,
	`bahan_id` text,
	`satuan_beli` text,
	`hutang_id` text,
	`aset_id` text,
	`catatan` text,
	`diperiksa_oleh` text,
	`diperiksa_pada` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`diperiksa_oleh`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`nota_id`) REFERENCES `nota`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`sub_kategori_id`) REFERENCES `sub_kategori`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`tahun_usaha_id`) REFERENCES `tahun_usaha`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`satuan_id`) REFERENCES `satuan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`bahan_id`) REFERENCES `bahan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`hutang_id`) REFERENCES `hutang`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`aset_id`) REFERENCES `aset`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transaksi_usaha_id_id` ON `transaksi` (`usaha_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `transaksi_no_bukti` ON `transaksi` (`usaha_id`,`no_bukti`);--> statement-breakpoint
CREATE INDEX `transaksi_usaha_tanggal` ON `transaksi` (`usaha_id`,`tanggal`);--> statement-breakpoint
CREATE TABLE `tutup_buku` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`siklus_id` text NOT NULL,
	`tanggal_tutup` text NOT NULL,
	`angka` text NOT NULL,
	`transaksi_dicakup` text NOT NULL,
	`ditutup_oleh` text,
	`dibatalkan_pada` text,
	`dibatalkan_oleh` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`ditutup_oleh`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`dibatalkan_oleh`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tutup_buku_usaha_id_id` ON `tutup_buku` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `tutup_buku_siklus` ON `tutup_buku` (`usaha_id`,`siklus_id`);--> statement-breakpoint
CREATE TABLE `kegiatan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`tanggal` text NOT NULL,
	`unit_id` text,
	`jenis_kegiatan_id` text,
	`uraian` text,
	`jumlah_pekerja` integer,
	`pekerja_harian` integer,
	`porsi_hok` real,
	`status` text DEFAULT 'selesai' NOT NULL,
	`kondisi` text,
	`atribut` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`jenis_kegiatan_id`) REFERENCES `jenis_kegiatan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `kegiatan_usaha_id_id` ON `kegiatan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `kegiatan_usaha_tanggal` ON `kegiatan` (`usaha_id`,`tanggal`);--> statement-breakpoint
CREATE TABLE `pemakaian_bahan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`kegiatan_id` text NOT NULL,
	`bahan_id` text NOT NULL,
	`jumlah` real,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`kegiatan_id`) REFERENCES `kegiatan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`bahan_id`) REFERENCES `bahan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pemakaian_bahan_usaha_id_id` ON `pemakaian_bahan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `pemakaian_bahan_kegiatan` ON `pemakaian_bahan` (`usaha_id`,`kegiatan_id`);--> statement-breakpoint
CREATE TABLE `fase_tanam` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`siklus_id` text NOT NULL,
	`nama` text NOT NULL,
	`hst_mulai` integer,
	`tanda_panen` integer DEFAULT false NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fase_tanam_usaha_id_id` ON `fase_tanam` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `fase_tanam_siklus` ON `fase_tanam` (`usaha_id`,`siklus_id`);--> statement-breakpoint
CREATE TABLE `jenis_kerja` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`cara_hok` text DEFAULT 'tidak_dihitung' NOT NULL,
	`tangki_per_orang_per_hok` real,
	`tangki_per_1000` real,
	`hok_per_1000` real,
	`urutan` integer DEFAULT 0 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jenis_kerja_usaha_id_id` ON `jenis_kerja` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `jenis_kerja_usaha` ON `jenis_kerja` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `parameter_tanam` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`siklus_id` text NOT NULL,
	`umur_panen_awal_hst` integer,
	`umur_panen_akhir_hst` integer,
	`hari_rambut_ke_panen_awal` integer,
	`hari_rambut_ke_panen_akhir` integer,
	`potensi_hasil_min_ton_ha` real,
	`potensi_hasil_maks_ton_ha` real,
	`produktivitas_acuan_ton_ha` real,
	`harga_jual_acuan_per_kg` integer,
	`harga_jual_proyeksi_per_kg` integer,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `parameter_tanam_usaha_id_id` ON `parameter_tanam` (`usaha_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `parameter_tanam_siklus` ON `parameter_tanam` (`usaha_id`,`siklus_id`);--> statement-breakpoint
CREATE TABLE `pustaka` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`judul` text NOT NULL,
	`isi` text NOT NULL,
	`sumber` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pustaka_usaha_id_id` ON `pustaka` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `pustaka_usaha` ON `pustaka` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `tanam` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`siklus_id` text NOT NULL,
	`unit_id` text NOT NULL,
	`tanggal_tanam` text,
	`tanggal_keluar_rambut` text,
	`varietas` text,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tanam_usaha_id_id` ON `tanam` (`usaha_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tanam_siklus_unit` ON `tanam` (`usaha_id`,`siklus_id`,`unit_id`);--> statement-breakpoint
CREATE TABLE `templat_timeline` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`nama` text NOT NULL,
	`komoditas` text,
	`keterangan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `templat_timeline_usaha_id_id` ON `templat_timeline` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `templat_timeline_usaha` ON `templat_timeline` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `templat_timeline_baris` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`templat_id` text NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	`hst` integer,
	`fase_nama` text,
	`kegiatan` text,
	`bahan_id` text,
	`dosis_per_1000` real,
	`tangki_per_1000` real,
	`jenis_kerja_id` text,
	`cara_aplikasi` text,
	`sumber` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`templat_id`) REFERENCES `templat_timeline`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`bahan_id`) REFERENCES `bahan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`jenis_kerja_id`) REFERENCES `jenis_kerja`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `templat_timeline_baris_usaha_id_id` ON `templat_timeline_baris` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `templat_timeline_baris_templat` ON `templat_timeline_baris` (`usaha_id`,`templat_id`);--> statement-breakpoint
CREATE TABLE `timeline` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`siklus_id` text NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	`hst` integer,
	`fase_id` text,
	`kegiatan` text,
	`bahan_id` text,
	`dosis_per_1000` real,
	`tangki_per_1000` real,
	`jenis_kerja_id` text,
	`cara_aplikasi` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`fase_id`) REFERENCES `fase_tanam`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`bahan_id`) REFERENCES `bahan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`jenis_kerja_id`) REFERENCES `jenis_kerja`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `timeline_usaha_id_id` ON `timeline` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `timeline_siklus` ON `timeline` (`usaha_id`,`siklus_id`);