"use server";
/**
 * Server Action Laporan › Tutup buku musim (rancangan Tahap 4 §4.1, D-9, D-13, D-14; kritik bocor W-2; kritik ux S-4).
 * Tipis: setiap ekspor adalah titik akhir publik, jadi semuanya lewat `jalankanLembar` (konteksKini + periksaKiriman:
 * kunci_kirim wajib, draf milik akun dan kebun ini + revalidatePath). Tindakan `kelola_musim` diperiksa perintahnya.
 *
 * Kontrak untuk island (slice L1):
 * - `aksiTutupBuku`: FormData `siklus_id`, `tanggal_tutup` (dari DTO `formulir.tanggal`, bukan isian yang sedang
 *   diketik; ux S-3), `sidik`, `berjalan_baru` (opsional; kosong = tidak diubah). Sesudah `ok`, island sendiri pindah ke
 *   `?musim={siklus_id}&selesai=1` (ux S-4); halaman menampilkan `pesanTutupBerhasil`.
 * - `aksiBatalTutupBuku`: `tutup_buku_id`.
 * - `aksiGagalPanen`: `siklus_id`, `gagal_panen` ("ya"/"tidak").
 */
import { batalkanTutupBuku, tutupBukuMusim } from "@/inti/catat/tutup/tutup";
import { tandaiGagalPanen } from "@/inti/catat/musim/musim";
import { SkemaGagalPanen } from "@/inti/catat/musim/skema";
import { PESAN_SUDAH_TERSIMPAN, pesanBatalBerhasil } from "@/inti/catat/musim/teks";
import { pesanTutupBerhasil } from "@/inti/tampil/laporan/teks";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar } from "../../buku/_lembar/jalankan";

/** Tutup buku satu musim (lembar konfirmasi "Ya, tutup buku {musim}"). */
export async function aksiTutupBuku(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await tutupBukuMusim(kx, isian, opsi);
    if (h.ulang) return { pesan: "Tutup buku ini sudah tersimpan sebelumnya." };
    return { pesan: pesanTutupBerhasil(h.musim, h.tanggal_tutup, h.dibayarkan) };
  });
}

/** Batalkan tutup buku musim yang ditutup paling akhir (D-14). */
export async function aksiBatalTutupBuku(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await batalkanTutupBuku(kx, isian, opsi);
    if (h.ulang) return { pesan: "Pembatalan ini sudah tersimpan sebelumnya." };
    return { pesan: pesanBatalBerhasil(h.musim) };
  });
}

/** Tandai atau batalkan tanda gagal panen (D-13; tombol terpisah dari formulir tutup). */
export async function aksiGagalPanen(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await tandaiGagalPanen(kx, isian, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH_TERSIMPAN };
    const ya = SkemaGagalPanen.safeParse(isian).data?.gagal_panen === true;
    return { pesan: ya ? "Musim ditandai gagal panen." : "Tanda gagal panen dibatalkan.", peringatan: h.peringatan };
  });
}
