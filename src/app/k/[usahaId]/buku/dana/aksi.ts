"use server";
/**
 * Server Action Buku › Dana operasional (alur S12; rancangan Tahap 2 §3.5). Tipis: setiap ekspor adalah titik akhir
 * publik, jadi semuanya lewat `jalankanLembar` (konteksKini + periksaKiriman + kunci + revalidatePath). Tindakan
 * `kelola_dana_hutang` diperiksa perintahnya (Pengelola ditolak).
 */
import { GalatData } from "@/inti/akses";
import { kirimDana, hapusDana } from "@/inti/catat/dana/dana";
import { formatRupiah } from "@/inti/angka";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../_lembar/jalankan";

/** Kirim dana operasional (lembar Kirim dana). */
export async function aksiKirimDana(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await kirimDana(kx, isian, opsi);
    if (h.ulang) return { pesan: "Kiriman ini sudah tersimpan sebelumnya." };
    return { pesan: "Kiriman dana tersimpan. Pengelola melihat sisa baru di layar Hari ini.", peringatan: h.peringatan };
  });
}

/** Batalkan kiriman terakhir (hapus lunak; dapat dipulihkan dari riwayat). */
export async function aksiHapusDana(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const id = teksIsian(isian, "id");
    if (!id) throw new GalatData("Pilih kiriman yang dibatalkan.");
    const jumlah = teksIsian(isian, "jumlah_tampil");
    const h = await hapusDana(kx, id, { kunci: opsi.kunci });
    if (h.ulang) return { pesan: "Kiriman ini sudah dibatalkan sebelumnya." };
    return { pesan: `Kiriman ${jumlah ? formatRupiah(Number(jumlah)) + " " : ""}dibatalkan.` };
  });
}
