CREATE TABLE `templat_fase` (
	`id` text PRIMARY KEY NOT NULL,
	`dibuat_pada` text NOT NULL,
	`diubah_pada` text NOT NULL,
	`dibuat_oleh` text,
	`usaha_id` text NOT NULL,
	`dihapus_pada` text,
	`templat_id` text NOT NULL,
	`nama` text NOT NULL,
	`hst_mulai` integer,
	`tanda_panen` integer DEFAULT false NOT NULL,
	`tanda_rambut` integer DEFAULT false NOT NULL,
	`urutan` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usaha_id`,`templat_id`) REFERENCES `templat_timeline`(`usaha_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `templat_fase_usaha_id_id` ON `templat_fase` (`usaha_id`,`id`);--> statement-breakpoint
CREATE INDEX `templat_fase_templat` ON `templat_fase` (`usaha_id`,`templat_id`);--> statement-breakpoint
DROP INDEX `tanam_siklus_unit`;--> statement-breakpoint
CREATE UNIQUE INDEX `tanam_siklus_unit` ON `tanam` (`usaha_id`,`siklus_id`,`unit_id`) WHERE "tanam"."dihapus_pada" IS NULL;--> statement-breakpoint
ALTER TABLE `anggaran_pos` ADD `asal` text DEFAULT 'isian' NOT NULL;--> statement-breakpoint
ALTER TABLE `anggaran_pos` ADD `bahan_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `anggaran_pos_susun` ON `anggaran_pos` (`usaha_id`,`siklus_id`,`bahan_id`) WHERE "anggaran_pos"."asal" = 'susun' AND "anggaran_pos"."dihapus_pada" IS NULL;--> statement-breakpoint
ALTER TABLE `fase_tanam` ADD `tanda_rambut` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `kode_asal` text;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `diarsipkan` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `umur_panen_awal_hst` integer;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `umur_panen_akhir_hst` integer;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `hari_rambut_ke_panen_awal` integer;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `hari_rambut_ke_panen_akhir` integer;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `potensi_hasil_min_ton_ha` real;--> statement-breakpoint
ALTER TABLE `templat_timeline` ADD `potensi_hasil_maks_ton_ha` real;