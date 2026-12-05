"use server";
/**
 * Server Action Pengaturan › Agronomi › Fase (rancangan Tahap 5 §6.2, §6.4). Tipis: setiap ekspor hanya membungkus
 * `jalankanLembar`; perintah C1 (`tambahFase`, `ubahFase`, `hapusFase`, `urutkanFase`, `salinFase`) memeriksa
 * `atur_usaha` di baris pertama, memakai skema `.strict()` dan `sekaliKirim` dengan jenisnya sendiri.
 *
 * Kunci isian dipilih satu per satu (skema `.strict()`; FormData membawa kolom kiriman). Berkas "use server" ini tidak
 * mengekspor pembantu lain.
 */
import { TidakDitemukan } from "@/inti/akses";
import { PESAN_SUDAH_TERSIMPAN } from "@/inti/catat/musim/teks";
import { hapusFase, salinFase, tambahFase, ubahFase, urutkanFase } from "@/modul/tanaman/catat/fase";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../../../buku/_lembar/jalankan";
import { isianSalin } from "../parameter/_bagian/isian-salin";

/** Kolom fase dari isian: kotak centang tak dicentang tidak terkirim (= false); HST kosong = null. */
function kolomFase(isian: Record<string, unknown>) {
  return {
    nama: teksIsian(isian, "nama"),
    hst_mulai: teksIsian(isian, "hst_mulai"),
    tanda_panen: teksIsian(isian, "tanda_panen"),
    tanda_rambut: teksIsian(isian, "tanda_rambut"),
  };
}

/** Daftar id (isian berulang) sebagai larik teks. */
function daftarTeks(v: unknown): string[] {
  const d = Array.isArray(v) ? v : v === undefined ? [] : [v];
  return d.filter((x): x is string => typeof x === "string");
}

export async function aksiTambahFase(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await tambahFase(kx, { siklus_id: teksIsian(isian, "siklus_id"), ...kolomFase(isian) }, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH_TERSIMPAN };
    return { pesan: "Fase ditambahkan.", peringatan: h.peringatan };
  });
}

export async function aksiUbahFase(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await ubahFase(kx, { id: teksIsian(isian, "id"), ...kolomFase(isian) }, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH_TERSIMPAN };
    return { pesan: "Perubahan fase tersimpan.", peringatan: h.peringatan };
  });
}

export async function aksiHapusFase(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    try {
      const h = await hapusFase(kx, { id: teksIsian(isian, "id") }, { kunci: opsi.kunci });
      return { pesan: h.ulang ? "Fase ini sudah dihapus sebelumnya." : "Fase dihapus.", peringatan: h.peringatan };
    } catch (e) {
      if (e instanceof TidakDitemukan) return { pesan: "Fase ini sudah dihapus." };
      throw e;
    }
  });
}

export async function aksiUrutkanFase(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await urutkanFase(kx, { siklus_id: teksIsian(isian, "siklus_id"), ids: daftarTeks(isian.ids) }, { kunci: opsi.kunci });
    return { pesan: h.ulang ? PESAN_SUDAH_TERSIMPAN : "Urutan fase tersimpan." };
  });
}

export async function aksiSalinFase(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await salinFase(kx, isianSalin(teksIsian(isian, "sumber"), teksIsian(isian, "ke_siklus_id")), opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH_TERSIMPAN };
    return { pesan: "Fase disalin. Periksa urutan dan HST mulai, lalu ubah bila perlu.", peringatan: h.peringatan };
  });
}
