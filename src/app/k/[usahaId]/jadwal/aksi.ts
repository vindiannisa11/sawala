"use server";
/**
 * Server Action daftar Terlewat Jadwal (rancangan Tahap 6 D-27). Tipis: setiap ekspor hanya membungkus
 * `jalankanLembar` (konteksKini + periksaKiriman: kunci_kirim wajib, akun dan kebun draf sama + revalidatePath).
 * Tindakan diperiksa perintahnya di baris pertama (`A.wajibBoleh`), jadi aksi ini aman walau dipanggil tanpa halaman.
 * Skema perintah `.strict()`: kolom dipilih satu per satu, FormData tidak pernah diteruskan utuh.
 *
 * - `aksiAbaikanJadwal` (`catat_kegiatan`): lembar "Tidak dikerjakan" (siklus_id, timeline_id, unit_id, alasan).
 * - `aksiBatalAbaikanJadwal` (`catat_kegiatan`): tombol Batalkan pada daftar yang ditandai (id).
 */
import type { HasilAksi } from "@/app/_server/aksi";
import { abaikanJadwal, batalAbaikanJadwal } from "@/modul/tanaman/catat/jadwal-abaikan";
import { jalankanLembar } from "../buku/_lembar/jalankan";

const PESAN_SUDAH = "Sudah tersimpan sebelumnya.";

/** FormData: siklus_id, timeline_id, unit_id, alasan (boleh kosong). */
export async function aksiAbaikanJadwal(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await abaikanJadwal(
      kx,
      { siklus_id: isian.siklus_id, timeline_id: isian.timeline_id, unit_id: isian.unit_id, alasan: isian.alasan },
      opsi,
    );
    return { pesan: h.ulang ? PESAN_SUDAH : "Ditandai tidak dikerjakan." };
  });
}

/** FormData: id baris tanda tidak dikerjakan. */
export async function aksiBatalAbaikanJadwal(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await batalAbaikanJadwal(kx, { id: isian.id }, opsi);
    return { pesan: h.ulang ? PESAN_SUDAH : "Tanda tidak dikerjakan dibatalkan." };
  });
}
