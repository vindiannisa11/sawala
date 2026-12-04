/**
 * Peringatan lintas formulir (RANCANGAN §8.2: peringatan tidak pernah menghalangi simpan; K-7). Fungsi murni atas
 * bahan yang dikumpulkan perintah SEBELUM menulis (potret mesin hitung, pencarian ganda).
 * Peringatan khusus satu formulir ada di folder perintahnya (misalnya W-STOK di catat/kegiatan).
 * Aman untuk klien (K-8): hanya fungsi murni dan `import type`; formulir kegiatan memakai `peringatanTanggal` untuk
 * petunjuk langsung yang sama dengan kartu W-TGL server. Jangan menambah impor lapisan akses di sini.
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import { selisihHari } from "@/inti/hitung/bantu";
import { formatRupiah } from "@/inti/angka";
import type { Peringatan } from "./hasil";

/** Batas "tanggal lama" W-TGL, dalam hari. */
export const HARI_TANGGAL_LAMA = 7;

/**
 * W-TGL: tanggal di masa depan (kecuali rencana), atau lebih dari 7 hari lalu.
 */
export function peringatanTanggal(tanggal: Tanggal, hariIni: Tanggal, opsi: { rencana?: boolean } = {}): Peringatan[] {
  if (tanggal > hariIni) {
    return opsi.rencana ? [] : [{ kode: "W-TGL", pesan: "Tanggal di masa depan. Periksa lagi tanggalnya." }];
  }
  if (selisihHari(tanggal, hariIni) > HARI_TANGGAL_LAMA) {
    return [{ kode: "W-TGL", pesan: `Tanggal lebih dari ${HARI_TANGGAL_LAMA} hari lalu. Periksa lagi tanggalnya.` }];
  }
  return [];
}

/** W-GANDA: sudah ada transaksi lain dengan tanggal, jumlah, dan penerima yang sama (dari A.adaTransaksiSerupa). */
export function peringatanGanda(adaSerupa: boolean): Peringatan[] {
  return adaSerupa ? [{ kode: "W-GANDA", pesan: "Mungkin entri ganda: sudah ada catatan dengan tanggal, jumlah, dan penerima yang sama." }] : [];
}

/**
 * W-TALANGAN (belanja dari dana operasional): jumlah melebihi sisa dana operasional sebelum entri ini
 * (`inti.dana.sisa_bersih`, K-10). Selisihnya menjadi talangan Pengelola.
 */
export function peringatanTalangan(jumlah: number | null | undefined, sisaBersih: number | null | undefined): Peringatan[] {
  if (jumlah == null || sisaBersih == null) return [];
  const tersedia = Math.max(0, sisaBersih);
  if (jumlah <= tersedia) return [];
  return [
    {
      kode: "W-TALANGAN",
      pesan: `Belanja melebihi sisa dana operasional; selisih ${formatRupiah(jumlah - tersedia)} dicatat sebagai talangan Pengelola.`,
    },
  ];
}

/**
 * W-JATAH (belanja pribadi): belanja pribadi minggu tanggal entri, termasuk entri ini, melebihi jatah per minggu.
 * `terpakaiMinggu` = belanja pribadi minggu itu sebelum entri ini (dari `inti.dana.per_minggu`). Jatah kosong: tanpa
 * peringatan.
 */
export function peringatanJatah(p: { jumlah: number | null | undefined; jatahPerMinggu: number | null | undefined; terpakaiMinggu: number }): Peringatan[] {
  if (p.jumlah == null || p.jatahPerMinggu == null) return [];
  if (p.terpakaiMinggu + p.jumlah <= p.jatahPerMinggu) return [];
  return [{ kode: "W-JATAH", pesan: `Belanja pribadi minggu ini melewati jatah ${formatRupiah(p.jatahPerMinggu)}.` }];
}

/** Menggabungkan beberapa daftar peringatan dan membuang yang kembar (kode dan pesan sama). */
export function gabungPeringatan(...daftar: Peringatan[][]): Peringatan[] {
  const lihat = new Set<string>();
  const hasil: Peringatan[] = [];
  for (const p of daftar.flat()) {
    const k = `${p.kode}|${p.pesan}`;
    if (lihat.has(k)) continue;
    lihat.add(k);
    hasil.push(p);
  }
  return hasil;
}
