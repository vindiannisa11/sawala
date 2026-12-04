-- Tahap 2 (catatan harian). Disusun drizzle-kit (dialek sqlite), diperiksa tangan; tidak ada koreksi.
-- (1) kiriman_klien: buku kiriman klien (K-1), kunci unik per (usaha, pengguna, kunci); bukan tabel data usaha.
-- (2) sub_kategori.tanda_jatah: sub kategori tombol jatah (K-3); baris lama menjadi 0 (false).
-- Hanya CREATE TABLE, CREATE UNIQUE INDEX, dan ALTER TABLE ADD: tanpa pembangunan ulang tabel.
CREATE TABLE `kiriman_klien` (
	`id` text PRIMARY KEY NOT NULL,
	`usaha_id` text NOT NULL,
	`pengguna_id` text NOT NULL,
	`kunci` text NOT NULL,
	`jenis` text NOT NULL,
	`hasil` text NOT NULL,
	`dibuat_pada` text NOT NULL,
	FOREIGN KEY (`usaha_id`) REFERENCES `usaha`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pengguna_id`) REFERENCES `pengguna`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `kiriman_klien_kunci` ON `kiriman_klien` (`usaha_id`,`pengguna_id`,`kunci`);--> statement-breakpoint
ALTER TABLE `sub_kategori` ADD `tanda_jatah` integer DEFAULT false NOT NULL;