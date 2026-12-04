/**
 * Foto catatan (Tahap 2 §6.1, K-5): ditulis di transaksi yang sama dengan pemiliknya. Berkas ditulis dulu, lalu baris
 * lampiran dibuat di bawah Tindakan pemiliknya. Bila langkah mana pun gagal, berkas yang sudah ditulis dihapus lagi
 * (di sini, dan oleh dalamTransaksi bila transaksi gagal sesudahnya).
 */
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { lampiran, PEMILIK_LAMPIRAN } from "@/inti/skema";

export type PemilikLampiran = { jenis: (typeof PEMILIK_LAMPIRAN)[number]; id: string };

/**
 * Menyimpan foto untuk pemilik yang sudah ada (hidup) di transaksi `tkx`. Paling banyak FOTO_PER_ENTRI per pemilik,
 * termasuk foto yang sudah ada. Mengembalikan id lampiran baru.
 */
export async function lampirkanFoto(tkx: A.Konteks, tindakan: A.Tindakan, pemilik: PemilikLampiran, foto: Blob[]): Promise<string[]> {
  if (!foto.length) return [];
  A.wajibBoleh(tkx, tindakan);
  const ada = await A.daftar(tkx, lampiran, { saring: and(eq(lampiran.pemilik_jenis, pemilik.jenis), eq(lampiran.pemilik_id, pemilik.id)) });
  if (ada.length + foto.length > A.FOTO_PER_ENTRI) throw new A.GalatData(`Paling banyak ${A.FOTO_PER_ENTRI} foto per catatan.`);
  const tertulis: A.BerkasTersimpan[] = [];
  try {
    for (const f of foto) tertulis.push(await A.simpanBerkasLampiran(tkx, f));
    const ids: string[] = [];
    for (const b of tertulis) {
      const baris = await A.buat(tkx, tindakan, lampiran, {
        pemilik_jenis: pemilik.jenis,
        pemilik_id: pemilik.id,
        berkas: b.berkas,
        jenis_mime: b.jenis_mime,
        ukuran: b.ukuran,
      });
      ids.push(baris.id);
    }
    return ids;
  } catch (e) {
    await Promise.all(tertulis.map((b) => A.hapusBerkasLampiran(tkx, b.berkas).catch(() => undefined)));
    throw e;
  }
}

/**
 * Menghapus lunak semua lampiran hidup milik pemilik (misalnya saat kegiatan dihapus). Berkasnya tetap di disk agar
 * bisa dipulihkan dari riwayat. Mengembalikan banyaknya lampiran yang dihapus.
 */
export async function hapusLampiranPemilik(tkx: A.Konteks, tindakan: A.Tindakan, pemilik: PemilikLampiran): Promise<number> {
  const ada = await A.daftar(tkx, lampiran, { saring: and(eq(lampiran.pemilik_jenis, pemilik.jenis), eq(lampiran.pemilik_id, pemilik.id)) });
  for (const l of ada) await A.hapus(tkx, tindakan, lampiran, l.id);
  return ada.length;
}
