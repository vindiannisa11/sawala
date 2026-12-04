/**
 * Pembangun DataHitung kecil untuk uji keluarga aturan (tanpa basis data).
 * Isi bawaan: satu tahun usaha, satu musim produksi berjalan, pengaturan bawaan Excel.
 */
import { AMBANG_BAWAAN, MASUKAN_MODUL_KOSONG, type DataHitung, type OpsiHitung } from "@/inti/hitung";

export const HARI_INI_ACUAN = "2026-12-02";

export function opsiUji(o: Partial<OpsiHitung> = {}): OpsiHitung {
  return { hariIni: HARI_INI_ACUAN, setia: false, ...o };
}

export function dataHitungUji(o: Partial<DataHitung> = {}): DataHitung {
  return {
    usaha_id: "u1",
    pengaturan: {
      upah_per_hok: 100000,
      porsi_pengelola: 0.5,
      potong_biaya_umum: true,
      potong_penyusutan: true,
      perlakuan_rugi: "dibawa",
      jatah_pribadi_per_minggu: 400000,
      siklus_per_tahun: 3,
      masa_manfaat_persiapan_milik_tahun: 5,
      siklus_berjalan_id: "s1",
      ambang_sorotan: { ...AMBANG_BAWAAN },
    },
    unit: [],
    tahun_usaha: [{ id: "th1", nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" }],
    siklus: [
      {
        id: "s1",
        nama: "Musim 1",
        komoditas: null,
        jenis: "produksi",
        tahun_usaha_id: "th1",
        tanggung_biaya_bersama: true,
        status: "terbuka",
        tanggal_buka: "2026-09-01",
        tanggal_tutup: null,
        gagal_panen: false,
        urutan: 1,
      },
    ],
    kategori: [],
    sub_kategori: [],
    satuan: [],
    bahan: [],
    jenis_kegiatan: [],
    transaksi: [],
    dana_operasional: [],
    hutang: [],
    aset: [],
    penjualan: [],
    kegiatan: [],
    pemakaian_bahan: [],
    anggaran_pos: [],
    anggaran_pos_unit: [],
    tutup_buku: [],
    pembayaran_bagi_hasil: [],
    masukan_modul: MASUKAN_MODUL_KOSONG,
    ...o,
  };
}
