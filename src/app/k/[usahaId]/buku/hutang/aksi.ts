"use server";
/**
 * Server Action Buku › Hutang (alur S13; rancangan Tahap 2 §3.5). Tipis: semuanya lewat `jalankanLembar`
 * (konteksKini + periksaKiriman + kunci + revalidatePath). Tindakan `kelola_dana_hutang` diperiksa perintahnya.
 *
 * - `aksiSimpanHutang`: Tambah hutang, Buat hutang sisa (isian `transaksi_asal_id`), dan Ubah hutang (isian `id`).
 * - `aksiHapusHutang`: ditolak selama hutang punya pembayaran.
 * - `aksiBayarHutang`: transaksi berstatus cicilan hutang, nomor bukti dari server.
 * - `aksiHapusBayar`: hapus satu pembayaran hutang.
 */
import { GalatData } from "@/inti/akses";
import { catatHutang, ubahHutang, hapusHutang, bayarHutang, hapusBayarHutang } from "@/inti/catat/hutang/hutang";
import type { HasilAksi } from "@/app/_server/aksi";
import { jalankanLembar, teksIsian } from "../_lembar/jalankan";

export async function aksiSimpanHutang(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const id = teksIsian(isian, "id");
    const h = id ? await ubahHutang(kx, id, isian, opsi) : await catatHutang(kx, isian, opsi);
    if (h.ulang) return { pesan: "Hutang ini sudah tersimpan sebelumnya." };
    return { pesan: id ? "Perubahan hutang tersimpan." : "Hutang tersimpan.", peringatan: h.peringatan };
  });
}

export async function aksiHapusHutang(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const id = teksIsian(isian, "id");
    if (!id) throw new GalatData("Pilih hutang yang dihapus.");
    const h = await hapusHutang(kx, id, { kunci: opsi.kunci });
    return { pesan: h.ulang ? "Hutang ini sudah dihapus sebelumnya." : "Hutang dihapus." };
  });
}

export async function aksiBayarHutang(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await bayarHutang(kx, isian, opsi);
    const nomor = h.no_bukti ? ` (${h.no_bukti})` : "";
    if (h.ulang) return { pesan: `Pembayaran ini sudah tersimpan sebelumnya${nomor}.` };
    return { pesan: `Pembayaran tersimpan${nomor}.`, peringatan: h.peringatan };
  });
}

export async function aksiHapusBayar(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const id = teksIsian(isian, "id");
    if (!id) throw new GalatData("Pilih pembayaran yang dihapus.");
    const h = await hapusBayarHutang(kx, id, { kunci: opsi.kunci });
    return { pesan: h.ulang ? "Pembayaran ini sudah dihapus sebelumnya." : "Pembayaran dihapus." };
  });
}
