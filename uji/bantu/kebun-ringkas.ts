/**
 * Kebun uji kecil untuk keluarga tingkat 4 (KD, KA, SR): DataHitung lengkap dengan nama netral. Pembeda hanya peran
 * kategori, tanda HOK pada satuan, dan urutan (ATURAN §0), sehingga uji tidak bergantung pada nama isi awal.
 *
 * Isi bawaan (hariIni 2026-12-02): satu musim produksi s1 (terbuka sejak 2026-09-01) dan satu siklus persiapan p1,
 * dua lahan aktif (A sewa 1.000 m², B milik 1.000 m²), satu kiriman dana operasional, satu pos anggaran per sub
 * kategori BU, dua bahan. Tidak ada transaksi, hutang, kegiatan; uji menambahkannya sendiri.
 */
import {
  hitungInti,
  type BahanHitung,
  type DataHitung,
  type HasilHitungInti,
  type HutangHitung,
  type KegiatanHitung,
  type SiklusHitung,
  type TransaksiHitung,
  type AnggaranPosHitung,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "./data-hitung";

let nomor = 0;

export function tx(o: Partial<TransaksiHitung> = {}): TransaksiHitung {
  nomor++;
  return {
    id: `t${nomor}`,
    tanggal: "2026-10-01",
    no_bukti: `B-${nomor}`,
    sub_kategori_id: "sub-sapro",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: "s1",
    tahun_usaha_id: null,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: 100_000,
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

export function hutang(o: Partial<HutangHitung> & { id: string }): HutangHitung {
  return {
    tanggal: "2026-10-01",
    pihak: `Pihak ${o.id}`,
    uraian: null,
    jumlah_awal: 1_000_000,
    jatuh_tempo: null,
    terkait: "lainnya",
    tahun_usaha_id: "th1",
    unit_id: null,
    transaksi_asal_id: null,
    ...o,
  };
}

export function kegiatan(o: Partial<KegiatanHitung> = {}): KegiatanHitung {
  nomor++;
  return {
    id: `g${nomor}`,
    tanggal: "2026-12-02",
    unit_id: "A",
    jenis_kegiatan_id: "jk1",
    uraian: null,
    jumlah_pekerja: 2,
    pekerja_harian: true,
    porsi_hok: 1,
    status: "selesai",
    kondisi: null,
    ...o,
  };
}

export function bahan(o: Partial<BahanHitung> & { id: string; urutan: number }): BahanHitung {
  return {
    nama: `Bahan ${o.id}`,
    satuan_pakai_id: "sat-kg",
    kemasan_beli_id: null,
    isi_per_kemasan: null,
    batas_menipis: 5,
    stok_awal: 0,
    aktif: true,
    ...o,
  };
}

export function pos(o: Partial<AnggaranPosHitung> & { id: string }): AnggaranPosHitung {
  return {
    kelompok: null,
    uraian: `Pos ${o.id}`,
    satuan_id: null,
    harga_satuan: null,
    cara_kuantitas: "lumpsum",
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: null,
    jumlah: 1_000_000,
    sub_kategori_id: "sub-sapro",
    siklus_id: "s1",
    urutan: 1,
    ...o,
  };
}

function siklus(o: Partial<SiklusHitung> & { id: string; urutan: number }): SiklusHitung {
  return {
    nama: `Siklus ${o.id}`,
    komoditas: null,
    jenis: "produksi",
    tahun_usaha_id: "th1",
    tanggung_biaya_bersama: true,
    status: "terbuka",
    tanggal_buka: "2026-09-01",
    tanggal_tutup: null,
    gagal_panen: false,
    ...o,
  };
}

export function kebunRingkas(o: Partial<DataHitung> = {}): DataHitung {
  return dataHitungUji({
    unit: [
      { id: "A", kode: "Lahan A", nama: null, kepemilikan: "sewa", ukuran: 1000, aktif: true, urutan: 1 },
      { id: "B", kode: "Lahan B", nama: null, kepemilikan: "milik", ukuran: 1000, aktif: true, urutan: 2 },
    ],
    siklus: [siklus({ id: "p1", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false }), siklus({ id: "s1", urutan: 1 })],
    kategori: [
      { id: "k-tk", nama: "Kategori 1", peran: "tenaga_kerja", urutan: 1, aktif: true },
      { id: "k-sapro", nama: "Kategori 2", peran: "saprodi", urutan: 2, aktif: true },
      { id: "k-sewa", nama: "Kategori 3", peran: "sewa", urutan: 3, aktif: true },
      { id: "k-lain", nama: "Kategori 4", peran: null, urutan: 4, aktif: true },
      { id: "k-kasbon", nama: "Kategori 5", peran: "kasbon_pengelola", urutan: 5, aktif: true },
      { id: "k-alat", nama: "Kategori 6", peran: "alat", urutan: 6, aktif: true },
    ],
    sub_kategori: [
      { id: "sub-tk", kategori_id: "k-tk", nama: "Sub 1", jenis: "biaya_usahatani", urutan: 1, aktif: true },
      { id: "sub-sapro", kategori_id: "k-sapro", nama: "Sub 2", jenis: "biaya_usahatani", urutan: 2, aktif: true },
      { id: "sub-sewa", kategori_id: "k-sewa", nama: "Sub 3", jenis: "biaya_usahatani", urutan: 3, aktif: true },
      { id: "sub-umum", kategori_id: "k-lain", nama: "Sub 4", jenis: "biaya_umum", urutan: 4, aktif: true },
      { id: "sub-piutang", kategori_id: "k-kasbon", nama: "Sub 5", jenis: "piutang_pengelola", urutan: 5, aktif: true },
      { id: "sub-alat", kategori_id: "k-alat", nama: "Sub 6", jenis: "investasi", urutan: 6, aktif: true },
    ],
    satuan: [
      { id: "sat-kg", nama: "Satuan 1", tanda_hok: false, urutan: 1, aktif: true },
      { id: "sat-hok", nama: "Satuan 2", tanda_hok: true, urutan: 2, aktif: true },
      { id: "sat-kemasan", nama: "Satuan 3", tanda_hok: false, urutan: 3, aktif: true },
    ],
    jenis_kegiatan: [{ id: "jk1", nama: "Jenis 1", tanda_olah_lahan: false, urutan: 1, aktif: true }],
    dana_operasional: [{ id: "do1", tanggal: "2026-11-23", jumlah: 1_000_000, uraian: null }],
    anggaran_pos: [
      pos({ id: "pos-tk", sub_kategori_id: "sub-tk", jumlah: 2_000_000, urutan: 1 }),
      pos({ id: "pos-sapro", sub_kategori_id: "sub-sapro", jumlah: 1_000_000, urutan: 2 }),
    ],
    ...o,
  });
}

/** hitungInti atas kebun uji; hariIni bawaan 2026-12-02. */
export function hitungKebun(d: DataHitung, setia = false, hariIni?: string): HasilHitungInti {
  return hitungInti(d, opsiUji(hariIni ? { setia, hariIni } : { setia }));
}
