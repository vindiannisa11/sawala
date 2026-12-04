"use server";
/**
 * Server Action Catat kegiatan (rancangan Tahap 2 §3.5). Tipis: setiap ekspor adalah titik akhir publik, jadi semuanya
 * lewat `jalankanKirim` (src/app/_server/kirim.ts: sesi + konteks + periksaKiriman + revalidatePath). Diikat di halaman dengan
 * `aksiX.bind(null, usahaId)`.
 *
 * - `aksiKegiatan`: catat baru dan ubah (isian `id` terisi → ubah, §3.2 "Edits share the create action"). Bertipe
 *   AksiKirim sesudah diikat, jadi dipakai FormDraf dan Antrean (draf luring).
 * - `aksiHapusKegiatan`: hapus beserta pemakaian bahan dan foto (C4).
 * - `aksiTambahDaftar`: "Tambah baru" jenis kegiatan, bahan, atau pilihan atribut (cuaca) dari formulir.
 */
import { simpanKegiatan, hapusKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { tambahDaftarLapangan, type HasilDaftar } from "@/inti/catat/daftar/daftar";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import { jalankanKirim, type HasilKirimUmum } from "@/app/_server/kirim";

export async function aksiKegiatan(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilCatat>> {
  return jalankanKirim(usahaId, fd, simpanKegiatan);
}

export async function aksiHapusKegiatan(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilCatat>> {
  return jalankanKirim(usahaId, fd, hapusKegiatan);
}

export async function aksiTambahDaftar(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilDaftar>> {
  return jalankanKirim(usahaId, fd, tambahDaftarLapangan);
}
