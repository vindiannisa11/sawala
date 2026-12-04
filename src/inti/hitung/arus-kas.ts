/**
 * AK: arus kas dan harga jual (ATURAN §15). Tingkat 1: hanya memakai indeks.
 *
 * - AK-1 Minggu (ATURAN §15 AK-1; Dash B53:B60): minggu dimulai Senin; minggu pertama memuat transaksi paling awal
 *   (bantu.daftarMinggu). Sawala: sampai minggu yang memuat tanggal terakhir, yaitu yang terbesar antara hariIni dan
 *   tanggal transaksi atau penjualan terakhir. Mode setia (ATURAN 19 no. 11): tepat 8 minggu.
 * - AK-2 Arus kas mingguan (ATURAN §15 AK-2; Dash D53:F60): keluar = Σ nilai (TX-1) semua transaksi pada minggu itu,
 *   apa pun status dan jenisnya; masuk = Σ penerimaan bersih penjualan pada minggu itu; kumulatif = Σ keluar sampai
 *   minggu itu (minggu pertama memuat transaksi paling awal, jadi tidak ada keluar sebelumnya).
 * - AK-3 Riwayat harga jual per musim (ATURAN §15 AK-3; Dash H195:M198): per musim produksi, berat = Σ berat;
 *   rata-rata = Σ penerimaan kotor ÷ berat; tertinggi dan terendah = harga per kg terbesar dan terkecil;
 *   bersih per kg = Σ penerimaan bersih ÷ berat. Berat 0: semua null (Excel "-").
 *   Mode setia (ATURAN 19 no. 11): hanya 3 musim produksi pertama; bila berat > 0 tetapi tidak ada harga,
 *   tertinggi dan terendah 0 (MAXIFS/MINIFS Excel tanpa angka), Sawala null.
 */
import type { KonteksHitung, HasilArusKas, Tanggal } from "./jenis";
import { bagiAman, daftarMinggu, jumlahDari, kelompokMinggu, tanggalTerbesar, tanggalTerkecil } from "./bantu";

/** Batas Excel: tabel Riwayat Harga Jual memuat 3 musim (Dash baris 195-197), ATURAN 19 no. 11. */
const MUSIM_HARGA_EXCEL = 3;

export function hitungArusKas(k: KonteksHitung): HasilArusKas {
  const { ix, opsi } = k;

  // AK-1
  const awal = tanggalTerkecil(ix.transaksi.map((t) => t.tanggal));
  const akhir: Tanggal | null = tanggalTerbesar([...ix.transaksi.map((t) => t.tanggal), ...ix.penjualan.map((p) => p.tanggal)]);
  const senin = daftarMinggu(awal, akhir, opsi.hariIni, opsi.setia);

  // AK-2
  // Baris dikelompokkan ke minggunya sekali (bantu.kelompokMinggu), bukan disaring ulang tiap minggu.
  const txMinggu = kelompokMinggu(senin, ix.transaksi, (t) => t.tanggal);
  const jualMinggu = kelompokMinggu(senin, ix.penjualan, (p) => p.tanggal);
  let kumulatif = 0;
  const minggu = senin.map((s, i) => {
    const keluar = jumlahDari(txMinggu[i], (t) => t.nilai);
    const masuk = jumlahDari(jualMinggu[i], (p) => p.penerimaan_bersih);
    kumulatif += keluar;
    return { minggu: s, keluar, masuk, kumulatif };
  });

  // AK-3
  const musim = opsi.setia ? ix.musim_produksi.slice(0, MUSIM_HARGA_EXCEL) : ix.musim_produksi;
  const harga_jual = musim.map((s) => {
    const jual = ix.penjualan.filter((p) => p.siklus_id === s.id);
    const berat_kg = jumlahDari(jual, (p) => p.berat_kg);
    const harga = jual.map((p) => p.harga_per_kg).filter((h): h is number => h != null);
    const adaBerat = berat_kg !== 0;
    const tanpaHarga = opsi.setia ? 0 : null;
    return {
      siklus_id: s.id,
      berat_kg,
      rata_rata: bagiAman(jumlahDari(jual, (p) => p.penerimaan_kotor), berat_kg),
      tertinggi: !adaBerat ? null : harga.length ? Math.max(...harga) : tanpaHarga,
      terendah: !adaBerat ? null : harga.length ? Math.min(...harga) : tanpaHarga,
      bersih_per_kg: bagiAman(jumlahDari(jual, (p) => p.penerimaan_bersih), berat_kg),
    };
  });

  return { minggu, harga_jual };
}
