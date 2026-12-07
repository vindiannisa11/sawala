"use server";
/**
 * Server Action Pengaturan › Agronomi › Parameter tanam (rancangan Tahap 5 §6.2, §6.4). Tipis: setiap ekspor hanya
 * membungkus `jalankanLembar` (konteksKini + periksaKiriman + revalidatePath). Perintah C1 memeriksa `atur_usaha` di
 * baris pertama, memakai skema `.strict()`, `sekaliKirim` dengan jenisnya sendiri, dan riwayat lewat `A.buat/ubah`.
 *
 * Skema perintah `.strict()`, sedangkan FormData membawa kolom kiriman (kunci_kirim, pengguna_draf, usaha_draf); jadi
 * kunci isian dipilih satu per satu, tidak pernah seluruh FormData. Berkas "use server" ini tidak mengekspor pembantu.
 */
import { PESAN_SUDAH_TERSIMPAN } from "@/inti/catat/musim/teks";
import { salinParameterTanam, simpanParameterTanam } from "@/modul/tanaman/catat/parameter";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../../../buku/_lembar/jalankan";
import { KOLOM_PARAMETER } from "./_bagian/jenis";
import { isianSalin } from "./_bagian/isian-salin";

export async function aksiSimpanParameter(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const h = await jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const pilih: Record<string, unknown> = { siklus_id: teksIsian(isian, "siklus_id") };
    for (const k of KOLOM_PARAMETER) if (typeof isian[k] === "string") pilih[k] = isian[k];
    const h = await simpanParameterTanam(kx, pilih, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH_TERSIMPAN };
    return { pesan: "Parameter tanam tersimpan.", peringatan: h.peringatan };
  });
  // Galat: ketikan dikembalikan agar formulir (FormAksi) mengisi ulang isiannya.
  if (h?.galat) return { ...h, nilai: Object.fromEntries(KOLOM_PARAMETER.map((k) => [k, String(fd.get(k) ?? "")])) };
  return h;
}

export async function aksiSalinParameter(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await salinParameterTanam(kx, isianSalin(teksIsian(isian, "sumber"), teksIsian(isian, "ke_siklus_id")), opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH_TERSIMPAN };
    return { pesan: "Parameter tanam disalin. Periksa angkanya, lalu ubah bila perlu.", peringatan: h.peringatan };
  });
}
