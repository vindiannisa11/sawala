"use server";
/**
 * Server Action Catat belanja (rancangan Tahap 2 §3.5). Tipis: setiap ekspor adalah titik akhir publik, jadi semuanya
 * lewat `jalankanKirim` (src/app/_server/kirim.ts: sesi + konteks + periksaKiriman + revalidatePath). Diikat di halaman dengan
 * `aksiX.bind(null, usahaId)`.
 *
 * - `aksiBelanja`: catat baru dan ubah (isian `id` terisi → ubah, §3.2). Sesudah diikat bertipe AksiKirim, jadi dipakai
 *   FormDraf dan Antrean (draf luring, `jenis: "belanja"`).
 * - `aksiHapusBelanja`: hapus lunak (baris terakhir nota ikut menghapus nota dan fotonya).
 * - `aksiTambahDaftarBelanja`: "Tambah baru" bahan atau satuan dari formulir belanja.
 */
import { simpanBelanja, hapusBelanja } from "@/inti/catat/belanja/belanja";
import { tambahDaftarLapangan, type HasilDaftar } from "@/inti/catat/daftar/daftar";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import { jalankanKirim, type HasilKirimUmum } from "@/app/_server/kirim";

export async function aksiBelanja(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilCatat>> {
  return jalankanKirim(usahaId, fd, simpanBelanja);
}

export async function aksiHapusBelanja(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilCatat>> {
  return jalankanKirim(usahaId, fd, hapusBelanja);
}

export async function aksiTambahDaftarBelanja(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilDaftar>> {
  return jalankanKirim(usahaId, fd, tambahDaftarLapangan);
}
