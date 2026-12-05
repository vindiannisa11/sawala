"use server";
/**
 * Server Action Laporan › Bagi hasil: catat, ubah, dan hapus pembayaran bagi hasil (rancangan Tahap 4 §4.3, D-15;
 * kritik bocor W-2; kritik ux S-4). Tipis: setiap ekspor lewat `jalankanLembar` (konteksKini + periksaKiriman + kunci +
 * revalidatePath). Tindakan `catat_bagi_hasil` diperiksa perintahnya (Pengelola ditolak sebelum sisa dibaca).
 *
 * Kontrak untuk island (slice L1, `lembar-bayar.tsx`): FormData `siklus_id`, `tanggal`, `jumlah_dibayar`, `catatan`;
 * ubah menambah `id`; hapus hanya `id`. Lembar terbuka otomatis dengan musim `?bayar={siklus_id}` bila musim itu ada di
 * `bayar.pilihan` (ux S-4).
 */
import { TidakDitemukan } from "@/inti/akses";
import { formatRupiah } from "@/inti/angka";
import { catatPembayaranBagiHasil, hapusPembayaranBagiHasil, ubahPembayaranBagiHasil } from "@/inti/catat/bagi-hasil/bayar";
import { PESAN_BAYAR_SUDAH_DIHAPUS } from "@/inti/catat/musim/teks";
import { pesanBayarBerhasil } from "@/inti/tampil/laporan/teks";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar } from "../../buku/_lembar/jalankan";

/** Catat pembayaran bagi hasil (lembar "Catat pembayaran"). */
export async function aksiCatatBayarBagiHasil(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await catatPembayaranBagiHasil(kx, isian, opsi);
    if (h.ulang) return { pesan: "Pembayaran ini sudah tersimpan sebelumnya." };
    return { pesan: pesanBayarBerhasil(h.jumlah_dibayar) };
  });
}

/** Ubah pembayaran bagi hasil. */
export async function aksiUbahBayarBagiHasil(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await ubahPembayaranBagiHasil(kx, isian, opsi);
    if (h.ulang) return { pesan: "Perubahan ini sudah tersimpan sebelumnya." };
    return { pesan: `Pembayaran diubah menjadi ${formatRupiah(h.jumlah_dibayar)}. Neraca tetap seimbang.` };
  });
}

/** Hapus pembayaran bagi hasil (hapus lunak). Baris yang sudah dihapus dengan kunci lain → "sudah dihapus". */
export async function aksiHapusBayarBagiHasil(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    try {
      const h = await hapusPembayaranBagiHasil(kx, isian, opsi);
      if (h.ulang) return { pesan: PESAN_BAYAR_SUDAH_DIHAPUS };
      return { pesan: "Pembayaran dihapus. Hutang bagi hasil musim itu kembali bertambah." };
    } catch (e) {
      if (e instanceof TidakDitemukan) return { pesan: PESAN_BAYAR_SUDAH_DIHAPUS };
      throw e;
    }
  });
}
