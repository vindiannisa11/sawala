"use server";
/**
 * Server Action Catat penjualan (alur S10; rancangan Tahap 2 §3.5). Tipis: setiap ekspor adalah titik akhir publik.
 *
 * - `aksiPenjualan`: catat baru dan ubah (isian `id` terisi → ubah, §3.2 "Edits share the create action"). Bertipe
 *   AksiKirim sesudah diikat (`aksiPenjualan.bind(null, usahaId)`), jadi dipakai FormDraf dan Antrean (draf luring).
 * - `aksiHapusPenjualan`: hapus (lembar dengan kunci; kiriman ulang → sudah dihapus).
 * - `aksiTambahBentuk`: "Tambah baru" bentuk hasil dari formulir (`tambahDaftarLapangan`, daftar dari modul).
 */
import * as A from "@/inti/akses";
import { catatPenjualan, ubahPenjualan, hapusPenjualan, daftarBentukHasil } from "@/inti/catat/penjualan/penjualan";
import { tambahDaftarLapangan, type HasilDaftar } from "@/inti/catat/daftar/daftar";
import type { HasilCatat, OpsiCatat } from "@/inti/catat/bersama/hasil";
import { jalankanKirim, type HasilKirimUmum } from "@/app/_server/kirim";

function teks(isian: Record<string, unknown>, kunci: string): string {
  const v = isian[kunci];
  return typeof v === "string" ? v.trim() : "";
}

/** Satu pintu catat/ubah: `id` terisi → ubahPenjualan (kolom lain dikirim lengkap oleh formulir ubah). */
async function simpanPenjualan(kx: A.Konteks, isian: Record<string, unknown>, opsi: OpsiCatat): Promise<HasilCatat> {
  const id = teks(isian, "id");
  return id ? ubahPenjualan(kx, id, isian, opsi) : catatPenjualan(kx, isian, opsi);
}

export async function aksiPenjualan(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilCatat>> {
  return jalankanKirim(usahaId, fd, simpanPenjualan);
}

export async function aksiHapusPenjualan(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilCatat>> {
  return jalankanKirim(usahaId, fd, async (kx, isian, opsi) => {
    const id = teks(isian, "id");
    if (!id) throw new A.GalatData("Pilih penjualan yang dihapus.");
    const h = await hapusPenjualan(kx, id, { kunci: opsi.kunci });
    return { id: h.id, ids: { penjualan: h.id }, ulang: h.ulang, peringatan: [] };
  });
}

/** Tambah bentuk hasil baru; kode daftar selalu dari modul kebun (Kritik 18), tidak dari isian klien. */
export async function aksiTambahBentuk(usahaId: string, fd: FormData): Promise<HasilKirimUmum<HasilDaftar>> {
  return jalankanKirim(usahaId, fd, async (kx, isian, opsi) => {
    const daftar = daftarBentukHasil(kx);
    if (!daftar) throw new A.GalatData("Kebun ini tidak memakai daftar bentuk hasil.");
    return tambahDaftarLapangan(kx, { jenis: "pilihan", daftar, nama: teks(isian, "nama") }, opsi);
  });
}
