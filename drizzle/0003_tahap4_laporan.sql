DROP INDEX `anggaran_pos_unit_pos_unit`;--> statement-breakpoint
CREATE UNIQUE INDEX `anggaran_pos_unit_pos_unit` ON `anggaran_pos_unit` (`pos_id`,`unit_id`) WHERE "anggaran_pos_unit"."dihapus_pada" IS NULL;--> statement-breakpoint
CREATE INDEX `pembayaran_bagi_hasil_siklus` ON `pembayaran_bagi_hasil` (`usaha_id`,`siklus_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tutup_buku_berlaku` ON `tutup_buku` (`usaha_id`,`siklus_id`) WHERE "tutup_buku"."dibatalkan_pada" IS NULL AND "tutup_buku"."dihapus_pada" IS NULL;