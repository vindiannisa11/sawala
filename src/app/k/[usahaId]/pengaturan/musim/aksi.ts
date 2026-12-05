"use server";
/**
 * Server Action Pengaturan › Tahun usaha dan musim: Buka musim dan Ubah tanggal buka (rancangan Tahap 4 D-16; kritik
 * bocor W-2, W-3; kritik ux W-1). Tipis: lewat `jalankanLembar` (konteksKini + periksaKiriman + kunci +
 * revalidatePath). Tindakan `kelola_musim` diperiksa perintahnya, jadi aksi ini aman walau dipanggil tanpa halaman.
 */
import { bukaMusim } from "@/inti/catat/musim/musim";
import { PESAN_SUDAH_TERSIMPAN, pesanBukaBerhasil, pesanUbahTanggalBuka } from "@/inti/catat/musim/teks";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../../buku/_lembar/jalankan";

/** Buka musim (rencana → terbuka) atau ubah tanggal buka musim terbuka. FormData: siklus_id, tanggal_buka, jadikan_berjalan. */
export async function aksiBukaMusim(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await bukaMusim(kx, isian, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH_TERSIMPAN };
    const tanggal = teksIsian(isian, "tanggal_buka");
    const pesan =
      h.langkah === "buka" ? pesanBukaBerhasil(tanggal) : h.langkah === "ubah_tanggal" ? pesanUbahTanggalBuka(tanggal) : "Tersimpan.";
    return { pesan, peringatan: h.peringatan };
  });
}
