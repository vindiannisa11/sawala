-- Tahap 1 (mesin hitung). Disusun drizzle-kit (dialek sqlite), lalu dikoreksi tangan:
-- (1) hutang: kolom unit_id baru diisi NULL (drizzle-kit memilih kolom yang belum ada di tabel lama);
-- (2) kegiatan.pekerja_harian: NULL lama menjadi 0 (false) sebelum menjadi NOT NULL;
-- (3) penghapusan anggaran_pos.pembulatan digabung dari putaran generate kedua.
-- Pembangunan ulang tabel aman: migrator libsql mematikan foreign_keys selama migrasi.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_pengaturan_usaha` (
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
	`jatah_pribadi_per_minggu` integer DEFAULT 400000,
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
INSERT INTO `__new_pengaturan_usaha`("id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "usaha_id", "upah_per_hok", "porsi_pengelola", "potong_biaya_umum", "potong_penyusutan", "perlakuan_rugi", "jatah_pribadi_per_minggu", "siklus_per_tahun", "masa_manfaat_persiapan_milik_tahun", "siklus_berjalan_id", "ambang_sorotan", "izin_catat_kas_pemodal", "izin_catat_penjualan", "izin_ubah_timeline", "lihat_semua_transaksi", "lihat_laba_bagi_hasil", "lihat_neraca_anggaran") SELECT "id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "usaha_id", "upah_per_hok", "porsi_pengelola", "potong_biaya_umum", "potong_penyusutan", "perlakuan_rugi", "jatah_pribadi_per_minggu", "siklus_per_tahun", "masa_manfaat_persiapan_milik_tahun", "siklus_berjalan_id", "ambang_sorotan", "izin_catat_kas_pemodal", "izin_catat_penjualan", "izin_ubah_timeline", "lihat_semua_transaksi", "lihat_laba_bagi_hasil", "lihat_neraca_anggaran" FROM `pengaturan_usaha`;--> statement-breakpoint
DROP TABLE `pengaturan_usaha`;--> statement-breakpoint
ALTER TABLE `__new_pengaturan_usaha` RENAME TO `pengaturan_usaha`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `pengaturan_usaha_usaha` ON `pengaturan_usaha` (`usaha_id`);--> statement-breakpoint
CREATE TABLE `__new_kegiatan` (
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
	`pekerja_harian` integer DEFAULT false NOT NULL,
	`porsi_hok` real,
	`status` text DEFAULT 'selesai' NOT NULL,
	`kondisi` text,
	`atribut` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`jenis_kegiatan_id`) REFERENCES `jenis_kegiatan`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_kegiatan`("id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "usaha_id", "dihapus_pada", "tanggal", "unit_id", "jenis_kegiatan_id", "uraian", "jumlah_pekerja", "pekerja_harian", "porsi_hok", "status", "kondisi", "atribut") SELECT "id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "usaha_id", "dihapus_pada", "tanggal", "unit_id", "jenis_kegiatan_id", "uraian", "jumlah_pekerja", CASE WHEN "pekerja_harian" IS NULL OR "pekerja_harian" = 0 THEN 0 ELSE 1 END, "porsi_hok", "status", "kondisi", "atribut" FROM `kegiatan`;--> statement-breakpoint
DROP TABLE `kegiatan`;--> statement-breakpoint
ALTER TABLE `__new_kegiatan` RENAME TO `kegiatan`;--> statement-breakpoint
CREATE UNIQUE INDEX `kegiatan_usaha_id_id` ON `kegiatan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `kegiatan_usaha_tanggal` ON `kegiatan` (`usaha_id`,`tanggal`);--> statement-breakpoint
ALTER TABLE `anggaran_pos` ADD `cara_pembulatan` text DEFAULT 'atas_per_unit' NOT NULL;--> statement-breakpoint
CREATE TABLE `__new_hutang` (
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
	`unit_id` text,
	`catatan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`tahun_usaha_id`) REFERENCES `tahun_usaha`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`transaksi_asal_id`) REFERENCES `transaksi`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_hutang`("id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "usaha_id", "dihapus_pada", "tanggal", "pihak", "uraian", "jumlah_awal", "jatuh_tempo", "terkait", "tahun_usaha_id", "transaksi_asal_id", "unit_id", "catatan") SELECT "id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "usaha_id", "dihapus_pada", "tanggal", "pihak", "uraian", "jumlah_awal", "jatuh_tempo", "terkait", "tahun_usaha_id", "transaksi_asal_id", NULL, "catatan" FROM `hutang`;--> statement-breakpoint
DROP TABLE `hutang`;--> statement-breakpoint
ALTER TABLE `__new_hutang` RENAME TO `hutang`;--> statement-breakpoint
CREATE UNIQUE INDEX `hutang_usaha_id_id` ON `hutang` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `hutang_usaha` ON `hutang` (`usaha_id`);--> statement-breakpoint
ALTER TABLE `parameter_tanam` ADD `sensitivitas_produktivitas` text;--> statement-breakpoint
ALTER TABLE `parameter_tanam` ADD `sensitivitas_harga` text;--> statement-breakpoint
ALTER TABLE `templat_timeline_baris` ADD `satuan_dosis` text DEFAULT 'pakai' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline` ADD `satuan_dosis` text DEFAULT 'pakai' NOT NULL;--> statement-breakpoint
ALTER TABLE `anggaran_pos` DROP COLUMN `pembulatan`;
