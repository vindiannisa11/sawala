CREATE TABLE `jejak_akun` (
	`id` text PRIMARY KEY NOT NULL,
	`pengguna_id` text,
	`jenis` text NOT NULL,
	`ip_ringkas` text,
	`ua_ringkas` text,
	`waktu_ms` integer NOT NULL,
	FOREIGN KEY (`pengguna_id`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `jejak_akun_pengguna_waktu` ON `jejak_akun` (`pengguna_id`,`waktu_ms`);--> statement-breakpoint
CREATE INDEX `jejak_akun_waktu` ON `jejak_akun` (`waktu_ms`);--> statement-breakpoint
CREATE TABLE `percobaan_masuk` (
	`kunci` text PRIMARY KEY NOT NULL,
	`gagal` integer NOT NULL,
	`mulai_ms` integer NOT NULL,
	`kunci_sampai_ms` integer
);
--> statement-breakpoint
CREATE TABLE `jadwal_abaikan` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`siklus_id` text NOT NULL,
	`timeline_id` text NOT NULL,
	`unit_id` text NOT NULL,
	`alasan` text,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`siklus_id`) REFERENCES `siklus`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`timeline_id`) REFERENCES `timeline`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`unit_id`) REFERENCES `unit`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jadwal_abaikan_usaha_id_id` ON `jadwal_abaikan` (`usaha_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `jadwal_abaikan_pasangan` ON `jadwal_abaikan` (`usaha_id`,`timeline_id`,`unit_id`) WHERE "jadwal_abaikan"."dihapus_pada" IS NULL;--> statement-breakpoint
ALTER TABLE `pengaturan_usaha` ADD `parameter_diperiksa_pada` text;--> statement-breakpoint
ALTER TABLE `tutup_buku` ADD `unit_dicakup` text;--> statement-breakpoint
ALTER TABLE `kegiatan` ADD `rujukan_modul` text;--> statement-breakpoint
CREATE INDEX `kegiatan_rujukan_modul` ON `kegiatan` (`usaha_id`,`rujukan_modul`);--> statement-breakpoint
UPDATE `pengaturan_usaha` SET `parameter_diperiksa_pada` = `diubah_pada` WHERE `parameter_diperiksa_pada` IS NULL;