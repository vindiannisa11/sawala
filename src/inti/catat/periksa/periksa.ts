/**
 * Tanda diperiksa transaksi (Tahap 2 K-13; RANCANGAN §7.3 Buku › Transaksi "tandai diperiksa").
 * - Tindakan `periksa_entri` (hanya Pemodal); diperiksa sebelum buku kiriman disentuh, jadi Pengelola ditolak tanpa
 *   meninggalkan baris kiriman_klien.
 * - Banyak baris dalam SATU transaksi tulis lewat `sekaliKirim`: kunci yang sama dikirim dua kali hanya menulis sekali.
 *   Satu baris yang tidak ditemukan (terhapus, kebun lain, tidak terlihat) membatalkan seluruh kiriman.
 * - Idempoten per baris: baris yang sudah dalam keadaan tujuan dilewati (tidak ada riwayat baru). Tanda yang sudah
 *   ada dari pemeriksa lain tidak ditimpa.
 * - Riwayat per baris lewat `A.ubah`. Tanpa `syarat`: tanda diperiksa boleh diubah pada baris yang terkunci musim
 *   (§3.3) dan pada entri akun lain; hanya kolom diperiksa_oleh/diperiksa_pada yang ditulis.
 */
import { z } from "zod";
import * as A from "@/inti/akses";
import { transaksi } from "@/inti/skema";
import { pesanGalatZod } from "../bersama/form";

const TINDAKAN: A.Tindakan = "periksa_entri";
/** Jenis buku kiriman. */
export const JENIS_KIRIM_PERIKSA = "periksa";
/** Paling banyak baris per kiriman (sama dengan batas per_halaman daftarTransaksiTerlihat). */
export const BATAS_PERIKSA = 500;

export const PESAN_TIDAK_DITEMUKAN_PERIKSA = "Sebagian transaksi tidak ditemukan atau sudah dihapus. Muat ulang halaman lalu coba lagi.";

const SkemaPeriksa = z.object({
  ids: z
    .array(z.string().trim().min(1, "Transaksi tidak sah.").max(64, "Transaksi tidak sah."), "Pilih transaksi yang ditandai.")
    .min(1, "Pilih transaksi yang ditandai.")
    .max(BATAS_PERIKSA, `Paling banyak ${BATAS_PERIKSA} transaksi sekaligus.`),
  nilai: z.boolean("Nilai tanda diperiksa tidak sah."),
});

export type OpsiPeriksa = { kunci?: string };
export type HasilPeriksa = {
  /** Banyak baris yang benar-benar berubah (0 pada kiriman ulang atau bila semua sudah dalam keadaan tujuan). */
  berubah: number;
  /** Banyak baris yang dilewati karena sudah dalam keadaan tujuan. */
  tetap: number;
  ulang: boolean;
};

/**
 * Menandai (`nilai = true`) atau melepas tanda (`false`) diperiksa pada transaksi `ids`. `kunci` wajib di Server
 * Action (lembar Tandai diperiksa); boleh kosong hanya pada uji perintah.
 */
export async function tandaiDiperiksa(kx: A.Konteks, ids: string[], nilai: boolean, opsi: OpsiPeriksa = {}): Promise<HasilPeriksa> {
  A.wajibBoleh(kx, TINDAKAN);
  const r = SkemaPeriksa.safeParse({ ids, nilai });
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  const unik = [...new Set(r.data.ids)];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_PERIKSA, async (tkx) => {
    const waktu = new Date().toISOString();
    let berubah = 0;
    for (const id of unik) {
      const lama = await A.ambil(tkx, transaksi, id);
      if (!lama || !A.transaksiTerlihat(tkx, lama)) throw new A.TidakDitemukan(PESAN_TIDAK_DITEMUKAN_PERIKSA);
      if (!!lama.diperiksa_pada === r.data.nilai) continue;
      await A.ubah(
        tkx,
        TINDAKAN,
        transaksi,
        id,
        r.data.nilai ? { diperiksa_oleh: tkx.pengguna.id, diperiksa_pada: waktu } : { diperiksa_oleh: null, diperiksa_pada: null },
      );
      berubah++;
    }
    return { berubah: String(berubah), tetap: String(unik.length - berubah) };
  });
  return { berubah: ulang ? 0 : Number(hasil.berubah), tetap: Number(hasil.tetap), ulang };
}
