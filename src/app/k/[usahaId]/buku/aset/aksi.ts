"use server";
/**
 * Server Action Buku › Aset (rancangan Tahap 4 §4.4, D-20; keputusan kritik bocor W-2). Tipis: setiap ekspor adalah
 * titik akhir publik, jadi semuanya lewat `jalankanLembar` (konteksKini + periksaKiriman + kunci_kirim wajib +
 * revalidatePath). Tindakan `atur_usaha` diperiksa perintahnya di baris pertama (Pengelola ditolak).
 *
 * Kolom isian dipilih satu per satu di sini (skema perintah `.strict()`); `transaksi_id` boleh berulang.
 * - `aksiBuatAset`: Jadikan aset baru (nama, umur_tahun, catatan, transaksi_id…), satu kiriman.
 * - `aksiUbahAset`: id, nama, umur_tahun, catatan.
 * - `aksiTautkanAset`: aset_id (kosong = lepas), transaksi_id….
 * - `aksiHapusAset`: id; aset yang sudah terhapus dijawab "sudah dihapus".
 */
import { TidakDitemukan } from "@/inti/akses";
import { buatAset, hapusAset, tautkanAset, ubahAset } from "@/inti/catat/aset/aset";
import { formatAngka } from "@/inti/angka";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../_lembar/jalankan";

/** Nilai `transaksi_id` (satu atau berulang) → larik teks tak kosong. */
function daftarTransaksi(isian: Record<string, unknown>): string[] {
  const mentah = isian.transaksi_id;
  return (Array.isArray(mentah) ? mentah : [mentah]).filter((v): v is string => typeof v === "string" && v.trim() !== "");
}

export async function aksiBuatAset(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const ids = daftarTransaksi(isian);
    const h = await buatAset(
      kx,
      { nama: teksIsian(isian, "nama"), umur_tahun: teksIsian(isian, "umur_tahun"), catatan: teksIsian(isian, "catatan"), transaksi_ids: ids },
      opsi,
    );
    if (h.ulang) return { pesan: "Aset ini sudah tersimpan sebelumnya." };
    const tautan = ids.length ? ` dengan ${formatAngka(ids.length, 0)} transaksi tertaut` : "";
    return { pesan: `Aset dibuat${tautan}.`, peringatan: h.peringatan };
  });
}

export async function aksiUbahAset(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await ubahAset(
      kx,
      { id: teksIsian(isian, "id"), nama: teksIsian(isian, "nama"), umur_tahun: teksIsian(isian, "umur_tahun"), catatan: teksIsian(isian, "catatan") },
      opsi,
    );
    if (h.ulang) return { pesan: "Perubahan ini sudah tersimpan sebelumnya." };
    return { pesan: "Perubahan aset tersimpan.", peringatan: h.peringatan };
  });
}

export async function aksiTautkanAset(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const asetId = teksIsian(isian, "aset_id");
    const h = await tautkanAset(kx, { aset_id: asetId, transaksi_ids: daftarTransaksi(isian) }, opsi);
    if (h.ulang) return { pesan: "Sudah tersimpan sebelumnya." };
    const banyak = h.berubah + h.tetap;
    if (!asetId) return { pesan: banyak > 1 ? `${formatAngka(banyak, 0)} transaksi dilepas dari aset.` : "Transaksi dilepas dari aset.", peringatan: h.peringatan };
    return { pesan: banyak > 1 ? `${formatAngka(banyak, 0)} transaksi ditautkan ke aset.` : "Transaksi ditautkan ke aset.", peringatan: h.peringatan };
  });
}

export async function aksiHapusAset(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    try {
      const h = await hapusAset(kx, { id: teksIsian(isian, "id") }, { kunci: opsi.kunci });
      return { pesan: h.ulang ? "Aset ini sudah dihapus sebelumnya." : "Aset dihapus." };
    } catch (e) {
      if (e instanceof TidakDitemukan) return { pesan: "Aset ini sudah dihapus sebelumnya." };
      throw e;
    }
  });
}
