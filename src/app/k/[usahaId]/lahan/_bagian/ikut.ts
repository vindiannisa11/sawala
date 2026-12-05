/**
 * Bantu server lembar "Atur lahan yang ikut" (keputusan kritik ux W-6). Hanya server.
 *
 * `aturLahanMusim` memakai himpunan akhir: lahan yang tidak dikirim dikeluarkan dari musim. `DtoLahan.pantau` hanya
 * memuat lahan AKTIF, padahal lahan yang sudah dinonaktifkan sesudah diikutkan tetap ikut musim (KL-1 memakai baris
 * tanam, `unitIkutMusim`). Agar lembar tidak menghapusnya diam-diam, halaman mengirimnya kembali sebagai isian
 * tersembunyi. DtoLahan belum membawa daftar ini (permintaan ke slice P di serah-lh.md); sampai ada, daftarnya
 * diturunkan di sini dari masukan yang sama dengan proyektor (baris tanam musim itu dikurangi lahan aktif), tanpa
 * angka uang dan tanpa dikirim utuh ke klien.
 */
import "server-only";
import type { MasukanTanaman } from "@/modul/tanaman/tampil/jenis";

export type LahanTetapIkut = { unit_id: string; kode: string; luas_m2: number | null };

export function lahanIkutNonaktif(m: MasukanTanaman, siklus_id: string): LahanTetapIkut[] {
  const ikut = new Set((m.data_modul?.tanam ?? []).filter((t) => t.siklus_id === siklus_id).map((t) => t.unit_id));
  return m.data.unit.filter((u) => !u.aktif && ikut.has(u.id)).map((u) => ({ unit_id: u.id, kode: u.kode, luas_m2: u.ukuran }));
}
