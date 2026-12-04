/**
 * Data sintetis kecil untuk uji regresi temuan tinjauan kode Tahap 1 (pecahan biner, kinerja minggu, nilai belum
 * diketahui). Nama kategori, sub kategori, dan satuan sengaja bukan isi awal: aturan memakai peran dan tanda.
 */
import type { DataHitung } from "@/inti/hitung";

export type TxTinjau = DataHitung["transaksi"][number];

export const KATEGORI_TINJAU: DataHitung["kategori"] = [
  { id: "k-tk", nama: "K1", peran: "tenaga_kerja", urutan: 1, aktif: true },
  { id: "k-sp", nama: "K2", peran: "saprodi", urutan: 2, aktif: true },
];

export const SUB_KATEGORI_TINJAU: DataHitung["sub_kategori"] = [
  { id: "sk-tk", kategori_id: "k-tk", nama: "S1", jenis: "biaya_usahatani", urutan: 1, aktif: true },
  { id: "sk-sp", kategori_id: "k-sp", nama: "S2", jenis: "biaya_usahatani", urutan: 1, aktif: true },
];

/** sat-h bertanda HOK; sat-l satuan biasa. */
export const SATUAN_TINJAU: DataHitung["satuan"] = [
  { id: "sat-h", nama: "S-H", tanda_hok: true, urutan: 1, aktif: true },
  { id: "sat-l", nama: "S-L", tanda_hok: false, urutan: 2, aktif: true },
];

/** Kategori, sub kategori, dan satuan di atas, siap disebar ke dataHitungUji. */
export const REFERENSI_TINJAU = { kategori: KATEGORI_TINJAU, sub_kategori: SUB_KATEGORI_TINJAU, satuan: SATUAN_TINJAU };

/** Transaksi Saprodi 1.000 di musim s1, lunas, kas Pemodal. */
export function txTinjau(o: Partial<TxTinjau> & { id: string }): TxTinjau {
  return {
    tanggal: "2026-11-20",
    no_bukti: "TR-" + o.id,
    sub_kategori_id: "sk-sp",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: "s1",
    tahun_usaha_id: "th1",
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: 1000,
    status: "lunas",
    dibayar_ke: null,
    sumber_dana: "kas_pemodal",
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}

/** Kegiatan terhitung (Selesai) tanpa lahan, satu pekerja. */
export function kegiatanTinjau(id: string, o: Partial<DataHitung["kegiatan"][number]> = {}): DataHitung["kegiatan"][number] {
  return {
    id,
    tanggal: "2026-11-21",
    unit_id: null,
    jenis_kegiatan_id: null,
    uraian: null,
    jumlah_pekerja: 1,
    pekerja_harian: false,
    porsi_hok: null,
    status: "selesai",
    kondisi: null,
    ...o,
  };
}
