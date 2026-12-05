"use server";
/**
 * Server Action layar Hari ini (RANCANGAN §7.2; rancangan Tahap 2 §3.5, K-14; alur S6, S7, S8). Diikat ke kebun di
 * halaman: `aksiX.bind(null, usahaId)`. Setiap aksi wajib membawa kunci_kirim (Kritik 2) dan memanggil revalidatePath.
 *
 * - `aksiJatah(usahaId, fd)`: lembar Ambil sisa jatah lewat FormDraf jenis "jatah" (bisa diantrekan; bentuk
 *   `AksiKirim`, juga dipakai Antrean di layout kebun). Isian: `jumlah` saja; tanggal tidak dikirim (server memakai
 *   hari ini).
 * - `aksiTandaiSelesai(usahaId, fd)`: lembar Tandai selesai; bila kegiatan berpekerja harian, ikut mengembalikan
 *   tawaran Catat upahnya.
 * - `aksiTandaiLunas(usahaId, fd)`: lembar Tandai lunas kasbon upah.
 * - `aksiRambut(usahaId, fd)`: lembar Catat keluar rambut (Modul Tanaman, Tahap 5 D-16), daring saja.
 */
import * as A from "@/inti/akses";
import { sub_kategori, unit } from "@/inti/skema";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { ambilSisaJatah } from "@/inti/catat/jatah/jatah";
import { tandaiSelesai } from "@/inti/catat/kegiatan/kegiatan";
import { tandaiKasbonLunas } from "@/inti/catat/belanja/kasbon";
import { isianUpah } from "@/inti/catat/belanja/upah";
import { catatKeluarRambut } from "@/modul/tanaman/catat/tanam";
import type { HasilCatat, HasilKirim } from "@/inti/catat/bersama/hasil";
import { jalankanKirim } from "@/app/_server/kirim";
import { jalankanLembar } from "./kirim";
import type { HasilLembar, TawaranUpahHariIni } from "./jenis";

export async function aksiJatah(usahaId: string, fd: FormData): Promise<HasilKirim> {
  return jalankanKirim(usahaId, fd, ambilSisaJatah);
}

/** Tawaran "Catat upahnya" sesudah Tandai selesai (alur S7): teks dari isian upah K2 (HOK × upah per HOK). */
async function tawaranUpah(kx: A.Konteks, hasil: HasilCatat): Promise<TawaranUpahHariIni | undefined> {
  if (hasil.tawaran?.jenis !== "upah") return undefined;
  const kegiatan_id = hasil.tawaran.kegiatan_id;
  const href = `/k/${kx.usaha_id}/catatan/belanja?upah=${encodeURIComponent(kegiatan_id)}`;
  const u = await isianUpah(kx, kegiatan_id);
  const [sub, lahan] = await Promise.all([
    u.sub_kategori_id ? A.ambil(kx, sub_kategori, u.sub_kategori_id) : null,
    u.unit_id ? A.ambil(kx, unit, u.unit_id) : null,
  ]);
  const bagian: string[] = [];
  if (u.kuantitas != null && u.jumlah != null) bagian.push(`${formatAngka(u.kuantitas)} Orang-HOK × ${formatRupiah(u.harga_satuan)} = ${formatRupiah(u.jumlah)}`);
  if (sub) bagian.push(`sub kategori ${sub.nama}`);
  if (lahan) bagian.push(`lahan ${lahan.kode}`);
  return { kegiatan_id, href, teks: bagian.length ? `${bagian.join(", ")}.` : null };
}

export async function aksiTandaiSelesai(usahaId: string, fd: FormData): Promise<HasilLembar<TawaranUpahHariIni>> {
  return jalankanLembar(usahaId, fd, tandaiSelesai, tawaranUpah);
}

export async function aksiTandaiLunas(usahaId: string, fd: FormData): Promise<HasilLembar> {
  return jalankanLembar(usahaId, fd, tandaiKasbonLunas);
}

/**
 * Lembar "Catat keluar rambut" dari panel Tanaman (rancangan Tahap 5 D-16; kritik bocor S-3 a: daring saja, tidak lewat
 * antrean draf). Perintah memakai skema ketat, jadi hanya tiga kolomnya yang diteruskan (bukan kunci kiriman).
 */
export async function aksiRambut(usahaId: string, fd: FormData): Promise<HasilLembar> {
  return jalankanLembar(usahaId, fd, (kx, isian, opsi) =>
    catatKeluarRambut(kx, { siklus_id: isian.siklus_id, unit_id: isian.unit_id, tanggal_keluar_rambut: isian.tanggal_keluar_rambut }, opsi),
  );
}
