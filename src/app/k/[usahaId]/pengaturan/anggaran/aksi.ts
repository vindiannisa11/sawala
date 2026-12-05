"use server";
/**
 * Server Action Pengaturan › Anggaran (rancangan Tahap 4 §4.4, D-18; kritik bocor W-2). Tipis: setiap ekspor hanya
 * membungkus `jalankanLembar` (konteksKini + periksaKiriman: kunci_kirim wajib, akun dan kebun draf sama + revalidatePath).
 * Tindakan `atur_usaha` diperiksa perintahnya di baris pertama. Berkas "use server" ini tidak mengekspor pembantu lain.
 *
 * - `aksiSimpanPos`: Tambah pos (tanpa `id`) dan Ubah pos (isian `id`), beserta baris per lahannya.
 * - `aksiHapusPos`: hapus pos beserta baris per lahannya; pos yang sudah terhapus menjawab "sudah dihapus".
 * - `aksiLepasPos` (Tahap 5, kritik bocor S-9): pos susun dari timeline menjadi pos biasa. Skemanya `.strict()`, jadi
 *   hanya `id` yang diteruskan (bukan seluruh FormData).
 */
import { TidakDitemukan } from "@/inti/akses";
import { hapusPosAnggaran, lepasDariTimeline, simpanPosAnggaran } from "@/inti/catat/anggaran/anggaran";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../../buku/_lembar/jalankan";

export async function aksiSimpanPos(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const ubah = teksIsian(isian, "id") !== "";
    const h = await simpanPosAnggaran(kx, isian, opsi);
    if (h.ulang) return { pesan: "Pos ini sudah tersimpan sebelumnya." };
    return { pesan: ubah ? "Perubahan pos anggaran tersimpan." : "Pos anggaran tersimpan.", peringatan: h.peringatan };
  });
}

export async function aksiHapusPos(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    try {
      const h = await hapusPosAnggaran(kx, { id: teksIsian(isian, "id") }, { kunci: opsi.kunci });
      return { pesan: h.ulang ? "Pos ini sudah dihapus sebelumnya." : "Pos anggaran dihapus." };
    } catch (e) {
      if (e instanceof TidakDitemukan) return { pesan: "Pos ini sudah dihapus." };
      throw e;
    }
  });
}

export async function aksiLepasPos(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await lepasDariTimeline(kx, { id: teksIsian(isian, "id") }, { kunci: opsi.kunci });
    return { pesan: h.ulang ? "Pos ini sudah dilepas sebelumnya." : "Pos dilepas dari timeline. Sekarang pos ini bisa diubah seperti pos lain." };
  });
}
