/**
 * Kebun kecil untuk uji kelayakan (KL), proyeksi (PR), dan kelayakan per lahan (PL-20 sampai PL-27) [Modul Tanaman].
 * Uji menjalankan mesin yang sebenarnya: hitungIntiDariKonteks lalu fungsi modul, bukan Hasil* buatan tangan.
 *
 * Nama kategori, sub kategori, dan siklus sengaja bukan isi awal: aturan memakai peran kategori, jenis sub kategori,
 * dan jenis siklus.
 *
 * Kebun bawaan (hariIni 2026-12-02):
 * - Lahan A 4.000 m² sewa, B 6.000 m² milik (porsi 0,4 dan 0,6), C 2.000 m² tidak aktif. Luas total 10.000 m² (1 ha).
 * - Siklus: p1 persiapan, s1 produksi berjalan (dibuka 2026-09-01), s2 produksi; s1 dan s2 penanggung (n = 2);
 *   satu tahun usaha th1. Masa manfaat milik 5 tahun × 3 musim = 15 slot.
 * - Tanam s1: A (tanggal tanam 2026-11-20) dan B (belum ada tanggal).
 * - Parameter s1: produktivitas 10 ton/ha, harga acuan 5.000, harga proyeksi 4.000, daftar sensitivitas kosong.
 * - Rencana: pTk s1 per unit 1.000 (A 100, B 200); pSap s1 lumpsum 50.000; pOps s1 Biaya Umum lumpsum 40.000;
 *   pPrep p1 per unit 1.000 (A 30, B 60); pTanah p1 per unit Tanah 1.000 (A 10); pTanya p1 per unit 1.000 (A belum
 *   diketahui, B 5).
 * - Transaksi: tTk s1 A 120.000; tSap s1 Umum 10.000; tPrepB p1 B 60.000; tPrepU p1 Umum 20.000; tSewa Sewa A s1
 *   300.000 (th1); tOps Biaya Umum tanpa musim 30.000 (2026-11-25); tOps2 Biaya Umum s1 70.000; tInv Investasi
 *   1.000.000 tertaut aset a1 (umur 2 tahun: AS-3 = 1.000.000 ÷ 6).
 */
import {
  buatKonteksHitung,
  hitungIntiDariKonteks,
  type AnggaranPosHitung,
  type AnggaranPosUnitHitung,
  type DataHitung,
  type HasilHitungInti,
  type KategoriHitung,
  type KonteksHitung,
  type SiklusHitung,
  type SubKategoriHitung,
  type TransaksiHitung,
  type UnitHitung,
} from "@/inti/hitung";
import {
  hitungTanaman,
  masukanIntiTanaman,
  type DataTanaman,
  type HasilTanaman,
  type ParameterTanamHitung,
  type TanamHitung,
} from "@/modul/tanaman/hitung";
import { dataHitungUji, opsiUji } from "./data-hitung";

export const unitUji = (id: string, ukuran: number | null, urutan: number, o: Partial<UnitHitung> = {}): UnitHitung => ({
  id,
  kode: id,
  nama: null,
  kepemilikan: "sewa",
  ukuran,
  aktif: true,
  urutan,
  ...o,
});

export const KATEGORI_UJI: KategoriHitung[] = [
  { id: "kTanah", nama: "K-Tn", peran: "tanah", urutan: 1, aktif: true },
  { id: "kTk", nama: "K-1", peran: "tenaga_kerja", urutan: 2, aktif: true },
  { id: "kSap", nama: "K-2", peran: "saprodi", urutan: 3, aktif: true },
  { id: "kSewa", nama: "K-3", peran: "sewa", urutan: 4, aktif: true },
  { id: "kOps", nama: "K-4", peran: null, urutan: 5, aktif: true },
  { id: "kAlat", nama: "K-5", peran: "alat", urutan: 6, aktif: true },
];

export const SUB_UJI: SubKategoriHitung[] = [
  { id: "sTanah", kategori_id: "kTanah", nama: "S-Tn", jenis: "investasi", urutan: 1, aktif: true },
  { id: "sTk", kategori_id: "kTk", nama: "S-1", jenis: "biaya_usahatani", urutan: 2, aktif: true },
  { id: "sSap", kategori_id: "kSap", nama: "S-2", jenis: "biaya_usahatani", urutan: 3, aktif: true },
  { id: "sSewa", kategori_id: "kSewa", nama: "S-3", jenis: "biaya_usahatani", urutan: 4, aktif: true },
  { id: "sOps", kategori_id: "kOps", nama: "S-4", jenis: "biaya_umum", urutan: 5, aktif: true },
  { id: "sOps2", kategori_id: "kOps", nama: "S-5", jenis: "biaya_umum", urutan: 6, aktif: true },
  { id: "sInv", kategori_id: "kAlat", nama: "S-6", jenis: "investasi", urutan: 7, aktif: true },
];

export const siklusUji = (id: string, jenis: SiklusHitung["jenis"], urutan: number, o: Partial<SiklusHitung> = {}): SiklusHitung => ({
  id,
  nama: id,
  komoditas: null,
  jenis,
  tahun_usaha_id: "th1",
  tanggung_biaya_bersama: jenis === "produksi",
  status: "terbuka",
  tanggal_buka: null,
  tanggal_tutup: null,
  gagal_panen: false,
  urutan,
  ...o,
});

export function posUji(id: string, o: Partial<AnggaranPosHitung>): AnggaranPosHitung {
  return {
    id,
    kelompok: null,
    uraian: id,
    satuan_id: null,
    harga_satuan: 1000,
    cara_kuantitas: "per_unit",
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: null,
    jumlah: null,
    sub_kategori_id: "sTk",
    siklus_id: "s1",
    urutan: 0,
    ...o,
  };
}

export const isianUji = (pos_id: string, unit_id: string, kuantitas: number | null): AnggaranPosUnitHitung => ({
  id: `${pos_id}:${unit_id}`,
  pos_id,
  unit_id,
  kuantitas,
});

export function trUji(id: string, o: Partial<TransaksiHitung>): TransaksiHitung {
  return {
    id,
    tanggal: "2026-11-10",
    no_bukti: id,
    sub_kategori_id: "sTk",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: null,
    tahun_usaha_id: null,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: 0,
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

export const diLahan = (unit_id: string) => ({ lingkup_unit: "unit" as const, unit_id });

export function parameterUji(o: Partial<ParameterTanamHitung> = {}): ParameterTanamHitung {
  return {
    id: "pt1",
    siklus_id: "s1",
    umur_panen_awal_hst: 68,
    umur_panen_akhir_hst: 78,
    hari_rambut_ke_panen_awal: 18,
    hari_rambut_ke_panen_akhir: 24,
    potensi_hasil_min_ton_ha: null,
    potensi_hasil_maks_ton_ha: null,
    produktivitas_acuan_ton_ha: 10,
    harga_jual_acuan_per_kg: 5000,
    harga_jual_proyeksi_per_kg: 4000,
    sensitivitas_produktivitas: [],
    sensitivitas_harga: [],
    ...o,
  };
}

export const tanamUji = (siklus_id: string, unit_id: string, tanggal_tanam: string | null = null): TanamHitung => ({
  id: `tanam:${siklus_id}:${unit_id}`,
  siklus_id,
  unit_id,
  tanggal_tanam,
  tanggal_keluar_rambut: null,
});

export type KebunUji = { inti: DataHitung; tanaman: DataTanaman };

/** Kebun bawaan (lihat kepala berkas). `ubah` boleh mengubah salinan sebelum masukan_modul diturunkan. */
export function kebunKelayakan(ubah?: (x: KebunUji) => void): KebunUji {
  const inti = dataHitungUji({
    unit: [unitUji("A", 4000, 1), unitUji("B", 6000, 2, { kepemilikan: "milik" }), unitUji("C", 2000, 3, { aktif: false })],
    siklus: [
      siklusUji("p1", "persiapan", 0),
      siklusUji("s1", "produksi", 1, { tanggal_buka: "2026-09-01" }),
      siklusUji("s2", "produksi", 2),
    ],
    kategori: structuredClone(KATEGORI_UJI),
    sub_kategori: structuredClone(SUB_UJI),
    aset: [{ id: "a1", nama: "alat", umur_tahun: 2 }],
    anggaran_pos: [
      posUji("pTk", { sub_kategori_id: "sTk" }),
      posUji("pSap", { sub_kategori_id: "sSap", cara_kuantitas: "lumpsum", jumlah: 50_000 }),
      posUji("pOps", { sub_kategori_id: "sOps", cara_kuantitas: "lumpsum", jumlah: 40_000 }),
      posUji("pPrep", { sub_kategori_id: "sTk", siklus_id: "p1" }),
      posUji("pTanah", { sub_kategori_id: "sTanah", siklus_id: "p1" }),
      posUji("pTanya", { sub_kategori_id: "sTk", siklus_id: "p1" }),
    ],
    anggaran_pos_unit: [
      isianUji("pTk", "A", 100),
      isianUji("pTk", "B", 200),
      isianUji("pPrep", "A", 30),
      isianUji("pPrep", "B", 60),
      isianUji("pTanah", "A", 10),
      isianUji("pTanya", "A", null),
      isianUji("pTanya", "B", 5),
    ],
    transaksi: [
      trUji("tTk", { sub_kategori_id: "sTk", ...diLahan("A"), siklus_id: "s1", jumlah: 120_000 }),
      trUji("tSap", { sub_kategori_id: "sSap", siklus_id: "s1", jumlah: 10_000 }),
      trUji("tPrepB", { sub_kategori_id: "sTk", ...diLahan("B"), siklus_id: "p1", jumlah: 60_000 }),
      trUji("tPrepU", { sub_kategori_id: "sTk", siklus_id: "p1", jumlah: 20_000 }),
      trUji("tSewa", { sub_kategori_id: "sSewa", ...diLahan("A"), siklus_id: "s1", tahun_usaha_id: "th1", jumlah: 300_000 }),
      trUji("tOps", { sub_kategori_id: "sOps", tanggal: "2026-11-25", jumlah: 30_000 }),
      trUji("tOps2", { sub_kategori_id: "sOps2", siklus_id: "s1", jumlah: 70_000 }),
      trUji("tInv", { sub_kategori_id: "sInv", jumlah: 1_000_000, aset_id: "a1" }),
    ],
  });
  const tanaman: DataTanaman = {
    tanam: [tanamUji("s1", "A", "2026-11-20"), tanamUji("s1", "B")],
    parameter_tanam: [parameterUji()],
    fase_tanam: [],
    jenis_kerja: [],
    timeline: [],
  };
  const x: KebunUji = { inti, tanaman };
  ubah?.(x);
  x.inti.masukan_modul = masukanIntiTanaman(x.tanaman, x.inti);
  return x;
}

export type JalanUji = { k: KonteksHitung; inti: HasilHitungInti; h: HasilTanaman };

/** Mesin inti lalu modul tanaman, seperti hitungUsaha. */
export function jalankanKebun(x: KebunUji, setia = false): JalanUji {
  const k = buatKonteksHitung(x.inti, opsiUji({ setia }));
  const inti = hitungIntiDariKonteks(k);
  return { k, inti, h: hitungTanaman(x.tanaman, k, inti) };
}
