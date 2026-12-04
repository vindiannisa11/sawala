"use server";
/**
 * Server Action tanda diperiksa di Buku › Transaksi (Tahap 2 K-13, slice L5b). Tipis: setiap ekspor adalah titik
 * akhir publik, jadi lewat `jalankanLembar` (konteksKini + periksaKiriman + kunci_kirim + revalidatePath). Tindakan
 * `periksa_entri` diperiksa perintahnya (Pengelola ditolak).
 *
 * Isian: `id` (boleh berulang untuk "Tandai semua"), `nilai` = "1" (tandai) atau "0" (lepas tanda).
 */
import { GalatData } from "@/inti/akses";
import { tandaiDiperiksa } from "@/inti/catat/periksa/periksa";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../_lembar/jalankan";

export async function aksiTandaiDiperiksa(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const mentah = isian.id;
    const ids = (Array.isArray(mentah) ? mentah : [mentah]).filter((v): v is string => typeof v === "string" && v.trim() !== "");
    const n = teksIsian(isian, "nilai");
    if (n !== "1" && n !== "0") throw new GalatData("Nilai tanda diperiksa tidak sah.");
    const nilai = n === "1";
    const h = await tandaiDiperiksa(kx, ids, nilai, { kunci: opsi.kunci });
    if (h.ulang) return { pesan: "Sudah tersimpan sebelumnya." };
    const banyak = h.berubah + h.tetap;
    if (nilai) return { pesan: banyak > 1 ? `${banyak} transaksi ditandai diperiksa.` : "Ditandai diperiksa." };
    return { pesan: "Tanda diperiksa dilepas." };
  });
}
