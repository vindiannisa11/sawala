/**
 * Pemeriksa `kegiatan.rujukan_modul` Modul Tanaman (rancangan Tahap 6 D-27, §3.4; kritik ux W-8, kritik benar BB-9).
 *
 * Dipanggil perintah kegiatan di dalam transaksi tulis (`kx` = konteks transaksi), hanya bila rujukan yang dikirim
 * berbeda dari yang tersimpan. Syarat (selain itu GalatRujukanModul, tidak pernah lolos diam-diam; Catat kegiatan baru
 * lalu menyimpan tanpa kaitan dengan peringatan W-RUJUKAN-LEPAS, Ubah menolak):
 * - baris timeline hidup milik kebun ini (lapisan akses: id kebun lain atau baris terhapus = tidak ada);
 * - musim baris itu tidak terkunci (D-7; PESAN_TERKUNCI untuk semua peran);
 * - lahan kegiatan (bila ada) ikut musim itu: baris tanam hidup musim itu memuatnya, atau musim itu belum punya baris
 *   tanam sama sekali (semua lahan aktif ikut, sama dengan indeks mesin). Kegiatan tanpa lahan berlaku untuk semua lahan
 *   ikut (*(pemilik)* D-27), jadi lolos.
 * Mengembalikan id baris yang disimpan.
 */
import { eq } from "drizzle-orm";
import type { Konteks } from "../../../inti/akses/konteks";
import type { RujukanKegiatanModul } from "../../../inti/kontrak/modul";
import type { Tanggal } from "../../../inti/hitung/jenis";
import * as A from "../../../inti/akses";
import { unit } from "../../../inti/skema";
import { PESAN_TERKUNCI, muatKonteksKunci, musimTerkunci } from "../../../inti/catat/bersama/kunci-musim";
import { tanam, timeline } from "../skema";

export const PESAN_RUJUKAN_TIDAK_ADA = "Baris jadwal ini sudah tidak ada. Catat tanpa kaitan jadwal.";
export const PESAN_RUJUKAN_LAHAN = "Lahan catatan ini tidak ikut musim baris jadwal itu. Pilih lahan yang ikut, atau catat tanpa kaitan jadwal.";

/**
 * Lahan ikut musim `siklus_id` untuk tulisan modul (dibaca di dalam `kx`): himpunan lahan baris tanam hidup musim itu,
 * atau null bila musim belum punya baris tanam (semua lahan aktif ikut).
 */
export async function lahanIkutTulis(kx: Konteks, siklus_id: string): Promise<Set<string> | null> {
  const baris = await A.daftar(kx, tanam, { saring: eq(tanam.siklus_id, siklus_id) });
  return baris.length ? new Set(baris.map((t) => t.unit_id)) : null;
}

export const rujukanKegiatanTanaman: RujukanKegiatanModul = {
  async periksa(kx: Konteks, rujukan: string, isian: { unit_id: string | null; tanggal: Tanggal }): Promise<string | null> {
    const t = await A.ambil(kx, timeline, rujukan);
    if (!t) throw new A.GalatRujukanModul(PESAN_RUJUKAN_TIDAK_ADA);
    if (musimTerkunci(await muatKonteksKunci(kx), t.siklus_id)) throw new A.GalatRujukanModul(PESAN_TERKUNCI);
    if (isian.unit_id) {
      const ikut = await lahanIkutTulis(kx, t.siklus_id);
      if (ikut ? !ikut.has(isian.unit_id) : !(await A.ambil(kx, unit, isian.unit_id))?.aktif) throw new A.GalatRujukanModul(PESAN_RUJUKAN_LAHAN);
    }
    return t.id;
  },
};
