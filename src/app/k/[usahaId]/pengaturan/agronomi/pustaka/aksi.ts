"use server";
/**
 * Server Action Pengaturan › Agronomi › Pustaka (rancangan Tahap 5 §6.2, §6.4; D-21 teks polos). Tipis: setiap ekspor
 * hanya membungkus `jalankanLembar`; perintah C1 (`tambahPustaka`, `ubahPustaka`, `hapusPustaka`) memeriksa
 * `atur_usaha` di baris pertama, memakai skema `.strict()` dan `sekaliKirim` dengan jenisnya sendiri.
 *
 * Kunci isian dipilih satu per satu (skema `.strict()`). Berkas "use server" ini tidak mengekspor pembantu lain.
 */
import { TidakDitemukan } from "@/inti/akses";
import { PESAN_SUDAH_TERSIMPAN } from "@/inti/catat/musim/teks";
import { hapusPustaka, tambahPustaka, ubahPustaka } from "@/modul/tanaman/catat/pustaka";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../../../buku/_lembar/jalankan";

function kolomPustaka(isian: Record<string, unknown>) {
  return { judul: teksIsian(isian, "judul"), isi: teksIsian(isian, "isi"), sumber: teksIsian(isian, "sumber") };
}

export async function aksiTambahPustaka(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await tambahPustaka(kx, kolomPustaka(isian), { kunci: opsi.kunci });
    return { pesan: h.ulang ? PESAN_SUDAH_TERSIMPAN : "Halaman pustaka ditambahkan." };
  });
}

export async function aksiUbahPustaka(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await ubahPustaka(kx, { id: teksIsian(isian, "id"), ...kolomPustaka(isian) }, { kunci: opsi.kunci });
    return { pesan: h.ulang ? PESAN_SUDAH_TERSIMPAN : "Perubahan halaman pustaka tersimpan." };
  });
}

export async function aksiHapusPustaka(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    try {
      const h = await hapusPustaka(kx, { id: teksIsian(isian, "id") }, { kunci: opsi.kunci });
      return { pesan: h.ulang ? "Halaman ini sudah dihapus sebelumnya." : "Halaman pustaka dihapus." };
    } catch (e) {
      if (e instanceof TidakDitemukan) return { pesan: "Halaman ini sudah dihapus." };
      throw e;
    }
  });
}
