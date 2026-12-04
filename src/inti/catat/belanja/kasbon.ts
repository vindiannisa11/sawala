/**
 * Tandai lunas kasbon upah (RANCANGAN §7.2; rancangan Tahap 2 §3.4; alur S8).
 *
 * - Hanya untuk transaksi kategori berperan tenaga_kerja berstatus kasbon (TK-12).
 * - Mengubah status menjadi lunas (dan banyaknya HOK bila diisi); tidak membuat transaksi baru karena uangnya sudah
 *   keluar saat kasbon dicatat.
 * - Boleh bila baris terlihat oleh pengguna dan Tindakan isinya boleh. Aturan "hanya entri sendiri" TIDAK berlaku
 *   untuk perubahan tunggal ini (*konfirmasi*: orang lapangan yang tahu kapan kasbon lunas). Kunci musim berlaku.
 */
import * as A from "@/inti/akses";
import { transaksi, kategori } from "@/inti/skema";
import type { HasilCatat, OpsiCatat } from "../bersama/hasil";
import { tindakanTransaksi } from "../bersama/tindakan";
import { alasanTerkunci, muatKonteksKunci } from "../bersama/kunci-musim";
import { jumlahBulat, type BarisTransaksi, type IsianTransaksi } from "../bersama/transaksi";
import { SkemaKasbonLunas } from "./skema";
import { hasilDariIds, kirimanTerdahulu, kosongkanDiperiksa, subBaris, uraiSkema } from "./belanja";

export const JENIS_KIRIM_KASBON_LUNAS = "kasbon_lunas";

/** Kasbon upah yang masih terbuka: status kasbon dan kategori berperan tenaga_kerja. Melempar GalatData bila bukan. */
async function periksaKasbon(kx: A.Konteks, t: BarisTransaksi): Promise<A.Tindakan> {
  if (t.status !== "kasbon") throw new A.GalatData("Catatan ini bukan kasbon yang masih terbuka.");
  const sub = await subBaris(kx, t);
  const kat = sub ? await A.ambil(kx, kategori, sub.kategori_id, { termasukTerhapus: true }) : null;
  if (kat?.peran !== "tenaga_kerja") throw new A.GalatData("Hanya kasbon upah tenaga kerja yang bisa ditandai lunas.");
  const tindakan = tindakanTransaksi(t, sub);
  A.wajibBoleh(kx, tindakan);
  return tindakan;
}

/**
 * `isian`: { id, kuantitas? } (SkemaKasbonLunas). Mengembalikan HasilCatat (id transaksi, no_bukti). Melempar
 * TidakDitemukan (tidak ada atau tidak terlihat), GalatData (bukan kasbon upah terbuka, musim ditutup), AksesDitolak.
 */
export async function tandaiKasbonLunas(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const v = uraiSkema(SkemaKasbonLunas, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_KIRIM_KASBON_LUNAS);
  if (terdahulu) return hasilDariIds(terdahulu, true, []);
  const pra = await A.ambilTransaksiTerlihat(kx, v.id);
  if (!pra) throw new A.TidakDitemukan();
  await periksaKasbon(kx, pra);

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_KASBON_LUNAS, async (tkx) => {
    const t = await A.ambil(tkx, transaksi, v.id);
    if (!t || !A.transaksiTerlihat(tkx, t)) throw new A.TidakDitemukan();
    const tindakan = await periksaKasbon(tkx, t);
    const ctx = await muatKonteksKunci(tkx);
    const perubahan: IsianTransaksi = { status: "lunas", ...kosongkanDiperiksa(tkx, t) };
    if (v.kuantitas != null) {
      perubahan.kuantitas = v.kuantitas;
      // Baris tanpa jumlah (kuantitas × harga): HOK baru bisa membuat TX-1 pecahan; isi jumlah rupiah bulat.
      const bulat = jumlahBulat({ jumlah: t.jumlah, kuantitas: v.kuantitas, harga_satuan: t.harga_satuan });
      if (bulat != null) perubahan.jumlah = bulat;
    }
    await A.ubah(tkx, tindakan, transaksi, t.id, perubahan, {
      syarat: (lama) => {
        const alasan = alasanTerkunci("transaksi", lama, ctx);
        if (alasan) throw new A.GalatData(alasan);
        if (lama.status !== "kasbon") throw new A.GalatData("Catatan ini bukan kasbon yang masih terbuka.");
      },
    });
    return { transaksi: t.id, no_bukti: t.no_bukti };
  });
  return hasilDariIds(hasil, ulang, []);
}
