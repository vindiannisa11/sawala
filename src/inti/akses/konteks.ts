/**
 * Konteks usaha: siapa pengguna, di usaha mana, dengan peran apa. Semua akses data milik usaha
 * memerlukan konteks ini, dan konteks hanya bisa dibuat bila pengguna anggota aktif usaha itu.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "./db";
import { anggota, usaha, pengguna, type Peran } from "../skema/akun";
import { pengaturan_usaha } from "../skema/induk";
import { AksesDitolak } from "./galat";
import { boleh, bolehLihat, type Tindakan, type Tampilan, type SakelarAkses } from "./izin";

export type PenggunaMasuk = { id: string; nama: string; pengenal_masuk: string; admin_situs: boolean };

export type PengaturanUsaha = typeof pengaturan_usaha.$inferSelect;

export type Konteks = {
  readonly db: Db;
  readonly pengguna: PenggunaMasuk;
  readonly usaha: { id: string; nama: string; modul: string; lokasi: string | null };
  readonly usaha_id: string;
  readonly peran: Peran;
  readonly pengaturan: PengaturanUsaha;
};

/**
 * Membuat konteks bila pengguna anggota aktif usaha yang tidak diarsipkan.
 * Admin situs tidak otomatis mendapat akses (RANCANGAN §3.1).
 */
export async function konteksUsaha(db: Db, penggunaMasuk: PenggunaMasuk, usaha_id: string): Promise<Konteks> {
  const baris = await db
    .select({ peran: anggota.peran, usaha, pengaturan: pengaturan_usaha })
    .from(anggota)
    .innerJoin(usaha, eq(usaha.id, anggota.usaha_id))
    .innerJoin(pengguna, eq(pengguna.id, anggota.pengguna_id))
    .innerJoin(pengaturan_usaha, eq(pengaturan_usaha.usaha_id, anggota.usaha_id))
    .where(
      and(
        eq(anggota.usaha_id, usaha_id),
        eq(anggota.pengguna_id, penggunaMasuk.id),
        eq(anggota.aktif, true),
        eq(pengguna.aktif, true),
        eq(usaha.diarsipkan, false),
      ),
    )
    .limit(1);
  const b = baris[0];
  if (!b) throw new AksesDitolak("Anda bukan anggota kebun ini.");
  return Object.freeze({
    db,
    pengguna: penggunaMasuk,
    usaha: { id: b.usaha.id, nama: b.usaha.nama, modul: b.usaha.modul, lokasi: b.usaha.lokasi },
    usaha_id: b.usaha.id,
    peran: b.peran,
    pengaturan: b.pengaturan,
  });
}

export function sakelar(kx: Konteks): SakelarAkses {
  return kx.pengaturan;
}

export function bolehKx(kx: Konteks, tindakan: Tindakan): boolean {
  return boleh(kx.peran, kx.pengaturan, tindakan);
}

export function wajibBoleh(kx: Konteks, tindakan: Tindakan): void {
  if (!bolehKx(kx, tindakan)) throw new AksesDitolak();
}

export function bolehLihatKx(kx: Konteks, tampilan: Tampilan): boolean {
  return bolehLihat(kx.peran, kx.pengaturan, tampilan);
}
