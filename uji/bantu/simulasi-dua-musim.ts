/**
 * Fixture simulasi dua musim Tahap 4 (rancang-tahap4 §8.1; catatan-simulasi §1; kritik akuntansi S-7, S-8).
 *
 * Kriteria selesai Tahap 4 (RANCANGAN §11): neraca seimbang sebelum dan sesudah pembayaran bagi hasil, dan simulasi dua
 * musim sampai tutup buku (musim 1 rugi, musim 2 laba) menghasilkan bagi hasil sesuai BH-1..BH-9.
 *
 * Semua angka di sini sintetis (bukan data kebun) dan dihitung tangan, lalu dicocokkan dengan mesin. Berkas ini hanya
 * berisi data skenario dalam bentuk netral dan angka harapan, supaya bisa dipakai bersama oleh:
 * - uji mesin `uji/hitung/simulasi-dua-musim.test.ts` (membangun DataHitung lewat `dataHitungSimulasi`);
 * - uji alur `uji/alur/tutup-buku.test.ts` (memetakan `jenis` baris ke perintah catat, §8.2);
 * - benih walkthrough `uji/bantu/kebun-simulasi.ts` (slice D, §8.7).
 *
 * Skenario (§1.1): porsi Pengelola 0,4; potong biaya umum dan penyusutan Ya; perlakuan rugi "dibawa"; 3 siklus per
 * tahun; masa manfaat persiapan lahan milik 5 tahun. Tahun usaha th1 2026-09-01..2027-08-31; L1 sewa 1.000 m², L2 milik
 * 1.000 m². Siklus p1 persiapan; s1 produksi buka 2026-09-01; s2 produksi buka 2027-01-05 (sengaja tumpang tindih
 * dengan s1 supaya LB-8 U2 dibagi dua). Aset a1 umur 2 tahun, a2 umur 1 tahun. Tutup s1 2027-01-15, s2 2027-05-31.
 *
 * Langkah (kolom neraca §1.5): A sebelum tutup s1; B sesudah tutup s1; C sebelum tutup s2; D sesudah tutup s2;
 * E0 sesudah P4; E1 sesudah bayar B1; E2 sesudah bayar B2. `hariIni` tiap langkah mengikuti §8.2 (kritik akuntansi
 * S-7.1).
 */
import {
  AMBANG_BAWAAN,
  MASUKAN_MODUL_KOSONG,
  type DanaOperasionalHitung,
  type DataHitung,
  type HasilNeraca,
  type Id,
  type KeteranganBagiHasil,
  type PembayaranBagiHasilHitung,
  type PengaturanHitung,
  type PenjualanHitung,
  type SiklusHitung,
  type SumberDana,
  type Tanggal,
  type TransaksiHitung,
} from "@/inti/hitung";

// ---------------------------------------------------------------------------
// Data induk
// ---------------------------------------------------------------------------

export const USAHA_SIMULASI = "u-simulasi";

/** Pengaturan bagi hasil skenario utama. Varian mengganti satu ruas untuk seluruh jalannya simulasi. */
export const PENGATURAN_SIMULASI: PengaturanHitung = {
  upah_per_hok: 100_000,
  porsi_pengelola: 0.4,
  potong_biaya_umum: true,
  potong_penyusutan: true,
  perlakuan_rugi: "dibawa",
  jatah_pribadi_per_minggu: 400_000,
  siklus_per_tahun: 3,
  masa_manfaat_persiapan_milik_tahun: 5,
  siklus_berjalan_id: "s1",
  ambang_sorotan: { ...AMBANG_BAWAAN },
};

export const TAHUN_SIMULASI = { id: "th1", nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" } as const;

export const LAHAN_SIMULASI = [
  { id: "L1", kode: "L1", kepemilikan: "sewa", ukuran: 1000 },
  { id: "L2", kode: "L2", kepemilikan: "milik", ukuran: 1000 },
] as const;

export type IdMusimSimulasi = "p1" | "s1" | "s2" | "s3";

/**
 * Siklus. `tanggal_buka` diisi lewat "Buka musim" (§8.2 langkah 1); p1 persiapan tidak dibuka (tanggal_buka kosong).
 * s3 hanya dipakai varian keputusan 26 musim ke-3, dan baru dibuat sesudah s2 ditutup (kritik akuntansi S-8.3):
 * membuatnya lebih awal mengubah pembagi LB-3/LB-4 s1 dan s2.
 */
export const MUSIM_SIMULASI: { id: IdMusimSimulasi; nama: string; jenis: "persiapan" | "produksi"; urutan: number; tanggal_buka: Tanggal | null }[] = [
  { id: "p1", nama: "Persiapan 2026", jenis: "persiapan", urutan: 0, tanggal_buka: null },
  { id: "s1", nama: "Musim 1", jenis: "produksi", urutan: 1, tanggal_buka: "2026-09-01" },
  { id: "s2", nama: "Musim 2", jenis: "produksi", urutan: 2, tanggal_buka: "2027-01-05" },
];
export const MUSIM_KETIGA_SIMULASI = { id: "s3" as const, nama: "Musim 3", jenis: "produksi" as const, urutan: 3, tanggal_buka: "2027-06-01" };

/** Aset (AS-1 dari transaksi alat yang tertaut). */
export const ASET_SIMULASI = [
  { id: "a1", nama: "Pompa", umur_tahun: 2 },
  { id: "a2", nama: "Sprayer", umur_tahun: 1 },
] as const;

/**
 * Jenis baris transaksi, netral terhadap cara mencatat. Uji mesin memetakannya ke sub kategori di bawah; uji alur
 * memetakannya ke perintah (`catatBelanja` BU / sewa dengan tahun usaha / Biaya Umum / alat dengan aset baru / pribadi
 * oleh Pengelola).
 */
export type JenisBarisSimulasi = "bu_saprodi" | "bu_sewa" | "biaya_umum" | "alat" | "piutang";

/** Kategori dan sub kategori skenario, satu per jenis baris. */
export const KATEGORI_SIMULASI: Record<
  JenisBarisSimulasi,
  {
    kategori: { id: Id; nama: string; peran: "saprodi" | "sewa" | "alat" | "kasbon_pengelola" | null };
    sub: { id: Id; nama: string; jenis: "biaya_usahatani" | "biaya_umum" | "investasi" | "piutang_pengelola" };
  }
> = {
  bu_saprodi: { kategori: { id: "k-saprodi", nama: "Saprodi", peran: "saprodi" }, sub: { id: "sub-bu", nama: "Pupuk", jenis: "biaya_usahatani" } },
  bu_sewa: { kategori: { id: "k-sewa", nama: "Sewa", peran: "sewa" }, sub: { id: "sub-sewa", nama: "Sewa lahan", jenis: "biaya_usahatani" } },
  biaya_umum: { kategori: { id: "k-umum", nama: "Umum", peran: null }, sub: { id: "sub-umum", nama: "Administrasi", jenis: "biaya_umum" } },
  alat: { kategori: { id: "k-alat", nama: "Alat", peran: "alat" }, sub: { id: "sub-alat", nama: "Peralatan", jenis: "investasi" } },
  piutang: {
    kategori: { id: "k-kasbon", nama: "Kasbon Pengelola", peran: "kasbon_pengelola" },
    sub: { id: "sub-piutang", nama: "Kasbon pribadi", jenis: "piutang_pengelola" },
  },
};

// ---------------------------------------------------------------------------
// Entri
// ---------------------------------------------------------------------------

/** Langkah paling awal yang sudah memuat sebuah entri. */
export type LangkahCatat = "A" | "C" | "E0";

export type BarisSimulasi = {
  kode: string;
  tanggal: Tanggal;
  jenis: JenisBarisSimulasi;
  /** Musim (BU langsung dan BU persiapan); null = Umum. */
  siklus_id: IdMusimSimulasi | null;
  /** Lahan (lingkup unit); null = lingkup Umum. */
  unit_id: "L1" | "L2" | null;
  /** Tahun usaha (sewa). */
  tahun_usaha_id: "th1" | null;
  sumber_dana: SumberDana;
  jumlah: number;
  /** Aset yang dibuat bersama transaksi alat. */
  aset_id: "a1" | "a2" | null;
  /** Pencatat di uji alur: Pengelola untuk kasbon pribadi (P1..P5), Pemodal untuk lainnya. */
  oleh: "pemodal" | "pengelola";
  langkah: LangkahCatat;
};

const baris = (
  kode: string,
  tanggal: Tanggal,
  jenis: JenisBarisSimulasi,
  jumlah: number,
  langkah: LangkahCatat,
  o: Partial<Pick<BarisSimulasi, "siklus_id" | "unit_id" | "tahun_usaha_id" | "sumber_dana" | "aset_id">> = {},
): BarisSimulasi => ({
  kode,
  tanggal,
  jenis,
  siklus_id: null,
  unit_id: null,
  tahun_usaha_id: null,
  sumber_dana: "kas_pemodal",
  aset_id: null,
  oleh: jenis === "piutang" ? "pengelola" : "pemodal",
  jumlah,
  langkah,
  ...o,
});

/**
 * Transaksi skenario utama (§1.1), dalam urutan pencatatan uji alur (§8.2 langkah 1 dan 4). U4 bertanggal mundur ke masa
 * s1 tetapi dicatat sesudah s1 ditutup: masuk LB-8 s2. P1..P3 kasbon pribadi Pengelola (P2 langsung 300.000).
 */
export const TRANSAKSI_SIMULASI: readonly BarisSimulasi[] = [
  baris("T1", "2026-08-25", "bu_saprodi", 600_000, "A", { siklus_id: "p1" }),
  baris("T2", "2026-08-28", "bu_sewa", 1_200_000, "A", { unit_id: "L1", tahun_usaha_id: "th1" }),
  baris("U0", "2026-08-20", "biaya_umum", 300_000, "A"),
  baris("A1", "2026-09-15", "alat", 1_200_000, "A", { aset_id: "a1" }),
  baris("T3", "2026-10-01", "bu_saprodi", 3_000_000, "A", { siklus_id: "s1" }),
  baris("U1", "2026-10-10", "biaya_umum", 500_000, "A", { sumber_dana: "dana_operasional" }),
  baris("P1", "2026-10-20", "piutang", 400_000, "A", { sumber_dana: "dana_operasional" }),
  baris("P2", "2026-12-05", "piutang", 300_000, "A", { sumber_dana: "dana_operasional" }),
  baris("U2", "2027-01-10", "biaya_umum", 400_000, "A"),
  // sesudah tutup s1
  baris("U3", "2027-01-20", "biaya_umum", 250_000, "C", { sumber_dana: "dana_operasional" }),
  baris("U4", "2026-12-20", "biaya_umum", 150_000, "C"),
  baris("T4", "2027-02-10", "bu_saprodi", 2_500_000, "C", { siklus_id: "s2", sumber_dana: "dana_operasional" }),
  baris("A2", "2027-02-20", "alat", 450_000, "C", { aset_id: "a2" }),
  baris("P3", "2027-03-10", "piutang", 500_000, "C", { sumber_dana: "dana_operasional" }),
  // sesudah tutup s2
  baris("P4", "2027-06-05", "piutang", 100_000, "E0", { sumber_dana: "dana_operasional" }),
];

/**
 * Varian keputusan 26 (§1.6): pengembalian piutang −1.500.000 sebelum s2 ditutup, bersumber **Kas Pemodal** (kritik
 * akuntansi S-7.2; bila bersumber Dana Operasional angkanya lain). Formulir tidak bisa membuat jumlah negatif; uji alur
 * memakai `A.buat` langsung (§8.2 langkah 8).
 */
export const PENGEMBALIAN_SIMULASI = baris("R1", "2027-04-01", "piutang", -1_500_000, "C", { sumber_dana: "kas_pemodal" });

/** Varian musim ke-3 (kritik akuntansi S-8.3): kasbon P5 sesudah s3 dibuka. */
export const PIUTANG_KETIGA_SIMULASI = baris("P5", "2027-07-01", "piutang", 500_000, "E0", { sumber_dana: "dana_operasional" });

export const KIRIMAN_SIMULASI: readonly { kode: string; tanggal: Tanggal; jumlah: number; langkah: LangkahCatat }[] = [
  { kode: "K1", tanggal: "2026-09-01", jumlah: 3_000_000, langkah: "A" },
  { kode: "K2", tanggal: "2027-02-01", jumlah: 2_000_000, langkah: "C" },
];

export type PenjualanSimulasi = {
  kode: string;
  tanggal: Tanggal;
  siklus_id: IdMusimSimulasi;
  berat_kg: number;
  harga_per_kg: number;
  potongan_per_kg: number;
  langkah: LangkahCatat;
};
export const PENJUALAN_SIMULASI: readonly PenjualanSimulasi[] = [
  { kode: "J1", tanggal: "2027-01-08", siklus_id: "s1", berat_kg: 1000, harga_per_kg: 2000, potongan_per_kg: 0, langkah: "A" },
  { kode: "J2", tanggal: "2027-05-10", siklus_id: "s2", berat_kg: 4000, harga_per_kg: 3000, potongan_per_kg: 100, langkah: "C" },
];
export const PENJUALAN_KETIGA_SIMULASI: PenjualanSimulasi = {
  kode: "J3",
  tanggal: "2027-07-20",
  siklus_id: "s3",
  berat_kg: 1000,
  harga_per_kg: 3000,
  potongan_per_kg: 0,
  langkah: "E0",
};

/** Pembayaran bagi hasil tunai untuk s2 (langkah E1 dan E2). */
export const PEMBAYARAN_SIMULASI = [
  { kode: "B1", tanggal: "2027-06-10", siklus_id: "s2", jumlah_dibayar: 300_000, langkah: "E1" },
  { kode: "B2", tanggal: "2027-06-20", siklus_id: "s2", jumlah_dibayar: 264_000, langkah: "E2" },
] as const;

/** Tanggal tutup buku. */
export const TUTUP_SIMULASI = { s1: "2027-01-15", s2: "2027-05-31", s3: "2027-07-31" } as const;

export type LangkahSimulasi = "A" | "B" | "C" | "D" | "E0" | "E1" | "E2";

/** hariIni tiap langkah (§8.2; kritik akuntansi S-7.1). B dan D = tanggal tutup. */
export const HARI_INI_LANGKAH: Record<LangkahSimulasi, Tanggal> = {
  A: "2027-01-10",
  B: TUTUP_SIMULASI.s1,
  C: TUTUP_SIMULASI.s2,
  D: TUTUP_SIMULASI.s2,
  E0: "2027-06-05",
  E1: "2027-06-10",
  E2: "2027-06-20",
};

// ---------------------------------------------------------------------------
// Pembangun DataHitung (uji mesin)
// ---------------------------------------------------------------------------

/** Satu baris skenario sebagai TransaksiHitung (id = kode). */
export function transaksiSimulasi(b: BarisSimulasi): TransaksiHitung {
  return {
    id: b.kode,
    tanggal: b.tanggal,
    no_bukti: b.kode,
    sub_kategori_id: KATEGORI_SIMULASI[b.jenis].sub.id,
    lingkup_unit: b.unit_id ? "unit" : "umum",
    unit_id: b.unit_id,
    siklus_id: b.siklus_id,
    tahun_usaha_id: b.tahun_usaha_id,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: b.jumlah,
    status: "lunas",
    dibayar_ke: null,
    sumber_dana: b.sumber_dana,
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: b.aset_id,
  };
}

export function kirimanSimulasi(x: (typeof KIRIMAN_SIMULASI)[number]): DanaOperasionalHitung {
  return { id: x.kode, tanggal: x.tanggal, jumlah: x.jumlah, uraian: null };
}

export function penjualanSimulasi(x: PenjualanSimulasi): PenjualanHitung {
  return {
    id: x.kode,
    tanggal: x.tanggal,
    unit_id: null,
    siklus_id: x.siklus_id,
    berat_kg: x.berat_kg,
    harga_per_kg: x.harga_per_kg,
    potongan_per_kg: x.potongan_per_kg,
  };
}

export function pembayaranSimulasi(x: (typeof PEMBAYARAN_SIMULASI)[number]): PembayaranBagiHasilHitung {
  return { id: x.kode, tanggal: x.tanggal, siklus_id: x.siklus_id, jumlah_dibayar: x.jumlah_dibayar };
}

/**
 * Siklus skenario sebagai SiklusHitung, belum ditutup: terbuka bila tanggal_buka terisi, selain itu rencana (p1). Mesin
 * hanya membedakan status 'ditutup' (indeks.ts siklusDitutup), jadi rencana/terbuka tidak mengubah angka.
 */
export function musimSimulasi(m: { id: IdMusimSimulasi; nama: string; jenis: "persiapan" | "produksi"; urutan: number; tanggal_buka: Tanggal | null }): SiklusHitung {
  return {
    id: m.id,
    nama: m.nama,
    komoditas: null,
    jenis: m.jenis,
    tahun_usaha_id: TAHUN_SIMULASI.id,
    tanggung_biaya_bersama: m.jenis === "produksi",
    status: m.tanggal_buka ? "terbuka" : "rencana",
    tanggal_buka: m.tanggal_buka,
    tanggal_tutup: null,
    gagal_panen: false,
    urutan: m.urutan,
  };
}

/** Langkah pencatatan sebagai urutan (untuk menyaring entri sampai sebuah langkah). */
export const URUTAN_LANGKAH: Record<LangkahCatat, number> = { A: 0, C: 1, E0: 2 };

/**
 * DataHitung berisi entri sampai langkah `sampai` (A: entri sebelum tutup s1; C: sampai sebelum tutup s2; E0: termasuk
 * P4), tanpa tutup buku dan tanpa pembayaran: semua musim terbuka. Tutup buku, batal, dan pembayaran diterapkan uji.
 * `pengaturan` menimpa ruas PENGATURAN_SIMULASI untuk seluruh jalannya simulasi (varian perlakuan rugi dan porsi).
 */
export function dataHitungSimulasi(sampai: LangkahCatat, pengaturan: Partial<PengaturanHitung> = {}): DataHitung {
  const ikut = (l: LangkahCatat) => URUTAN_LANGKAH[l] <= URUTAN_LANGKAH[sampai];
  const kategori = Object.values(KATEGORI_SIMULASI);
  return {
    usaha_id: USAHA_SIMULASI,
    pengaturan: { ...PENGATURAN_SIMULASI, ambang_sorotan: { ...AMBANG_BAWAAN }, ...pengaturan },
    unit: LAHAN_SIMULASI.map((l, i) => ({ id: l.id, kode: l.kode, nama: null, kepemilikan: l.kepemilikan, ukuran: l.ukuran, aktif: true, urutan: i + 1 })),
    tahun_usaha: [{ ...TAHUN_SIMULASI }],
    siklus: MUSIM_SIMULASI.map(musimSimulasi),
    kategori: kategori.map((x, i) => ({ ...x.kategori, urutan: i + 1, aktif: true })),
    sub_kategori: kategori.map((x, i) => ({ ...x.sub, kategori_id: x.kategori.id, urutan: i + 1, aktif: true })),
    satuan: [],
    bahan: [],
    jenis_kegiatan: [],
    transaksi: TRANSAKSI_SIMULASI.filter((b) => ikut(b.langkah)).map(transaksiSimulasi),
    dana_operasional: KIRIMAN_SIMULASI.filter((x) => ikut(x.langkah)).map(kirimanSimulasi),
    hutang: [],
    aset: ASET_SIMULASI.map((a) => ({ ...a })),
    penjualan: PENJUALAN_SIMULASI.filter((x) => ikut(x.langkah)).map(penjualanSimulasi),
    kegiatan: [],
    pemakaian_bahan: [],
    anggaran_pos: [],
    anggaran_pos_unit: [],
    tutup_buku: [],
    pembayaran_bagi_hasil: [],
    masukan_modul: MASUKAN_MODUL_KOSONG,
  };
}

// ---------------------------------------------------------------------------
// Angka harapan (skenario utama)
// ---------------------------------------------------------------------------

/** LB yang disimpan tutup buku (§1.2). */
export type HarapanLaba = {
  penerimaan_bersih: number;
  bu_langsung: number;
  beban_persiapan: number;
  bagian_sewa: number;
  laba_usahatani: number;
  panen_kg: number;
  biaya_umum_musim: number;
};

export const HARAPAN_LABA: Record<"s1" | "s2", HarapanLaba> = {
  s1: {
    penerimaan_bersih: 2_000_000,
    bu_langsung: 3_000_000,
    beban_persiapan: 170_000,
    bagian_sewa: 600_000,
    laba_usahatani: -1_770_000,
    panen_kg: 1000,
    biaya_umum_musim: 1_000_000,
  },
  s2: {
    penerimaan_bersih: 11_600_000,
    bu_langsung: 2_500_000,
    beban_persiapan: 170_000,
    bagian_sewa: 600_000,
    laba_usahatani: 8_330_000,
    panen_kg: 4000,
    biaya_umum_musim: 600_000,
  },
};

/** BH-1..BH-8 dan BH-7 yang disimpan tutup buku (§1.4). */
export type HarapanBagiHasil = {
  bagian_biaya_umum: number;
  penyusutan: number;
  laba_musim: number;
  saldo_rugi_awal: number;
  dasar_bagi: number;
  saldo_rugi_akhir: number;
  bagian_pengelola: number;
  bagian_pemodal: number;
  keterangan: KeteranganBagiHasil;
  saldo_piutang: number;
  piutang_dipotong: number;
  dibayarkan: number;
  saldo_piutang_sesudah: number;
};

export const HARAPAN_BAGI_HASIL: Record<"s1" | "s2", HarapanBagiHasil> = {
  s1: {
    bagian_biaya_umum: 1_000_000,
    penyusutan: 200_000,
    laba_musim: -2_970_000,
    saldo_rugi_awal: 0,
    dasar_bagi: -2_970_000,
    saldo_rugi_akhir: 2_970_000,
    bagian_pengelola: 0,
    bagian_pemodal: 0,
    keterangan: "rugi_dibawa",
    saldo_piutang: 700_000,
    piutang_dipotong: 0,
    dibayarkan: 0,
    saldo_piutang_sesudah: 700_000,
  },
  s2: {
    bagian_biaya_umum: 600_000,
    penyusutan: 350_000,
    laba_musim: 7_380_000,
    saldo_rugi_awal: 2_970_000,
    dasar_bagi: 4_410_000,
    saldo_rugi_akhir: 0,
    bagian_pengelola: 1_764_000,
    bagian_pemodal: 2_646_000,
    keterangan: "laba_menutup_rugi",
    saldo_piutang: 1_200_000,
    piutang_dipotong: 1_200_000,
    dibayarkan: 564_000,
    saldo_piutang_sesudah: 0,
  },
};

/** BH-9 transaksi_dicakup (kode, terurut). */
export const HARAPAN_DICAKUP: Record<"s1" | "s2", string[]> = {
  s1: ["P1", "P2", "T1", "T2", "T3", "U0", "U1", "U2"],
  s2: ["P1", "P2", "P3", "T1", "T2", "T4", "U2", "U3", "U4"],
};

/**
 * Angka sementara di langkah A (s1 dan s2 sama-sama terbuka; kritik akuntansi S-7.1): rantai rugi berjalan melewati
 * musim terbuka, sedangkan saldo_rugi_kini tetap 0.
 */
export const HARAPAN_SEMENTARA_A = {
  s2: { laba_usahatani: -770_000, bagian_biaya_umum: 200_000, penyusutan: 200_000, laba_musim: -1_170_000, saldo_rugi_awal: 2_970_000, dasar_bagi: -4_140_000 },
  saldo_rugi_kini: 0,
} as const;

/** AS (§1.3). */
export const HARAPAN_ASET = {
  penyusutan_per_musim: { a1: 200_000, a2: 150_000 },
  /** AS-3 sebelum dan sesudah A2 dicatat. */
  as3: { A: 200_000, C: 350_000 },
  /** AS-4 sesudah tutup s1 dan s2 (= Σ BH-2 musim ditutup). */
  as4: { B: 200_000, D: 550_000 },
  /** Pembanding mode setia atas data D: AS-3 × 2 musim selesai. */
  as4_setia_d: 700_000,
} as const;

/** Hutang bagi hasil dan D-7 musim s2 per langkah sesudah tutup s2. */
export const HARAPAN_BAYAR: Record<"D" | "E0" | "E1" | "E2", { hutang_bagi_hasil: number; dibayar_tunai: number; sisa_dibayar: number }> = {
  D: { hutang_bagi_hasil: 564_000, dibayar_tunai: 0, sisa_dibayar: 564_000 },
  E0: { hutang_bagi_hasil: 564_000, dibayar_tunai: 0, sisa_dibayar: 564_000 },
  E1: { hutang_bagi_hasil: 264_000, dibayar_tunai: 300_000, sisa_dibayar: 264_000 },
  E2: { hutang_bagi_hasil: 0, dibayar_tunai: 564_000, sisa_dibayar: 0 },
};

/** Seluruh pos neraca (tanpa persen_ekuitas, yang diturunkan). */
export type HarapanNeraca = Omit<HasilNeraca, "persen_ekuitas">;

/** Pos neraca yang nol di seluruh skenario ini (tanah, infrastruktur, investasi lain, aset dari hutang, hutang). */
const NERACA_NOL = {
  tanah: 0,
  infrastruktur: 0,
  investasi_lainnya: 0,
  aset_lain_dari_hutang: 0,
  hutang_tanah: 0,
  hutang_sewa: 0,
  hutang_lainnya: 0,
  selisih: 0,
  status: "seimbang",
} as const;

/** Menyusun baris neraca lengkap dari pos yang tidak nol; subtotal dijumlah dari pos (bukan dari mesin). */
export function susunNeraca(p: {
  kas_dana_operasional: number;
  piutang_pengelola: number;
  sewa_dibayar_di_muka: number;
  biaya_tanaman_dalam_proses: number;
  alat: number;
  akumulasi_penyusutan: number;
  hutang_bagi_hasil: number;
  modal_disetor: number;
  penerimaan_panen: number;
  biaya_pokok_musim_selesai: number;
  beban_umum_dan_penyusutan: number;
  bagian_laba_pengelola: number;
}): HarapanNeraca {
  const aset_lancar = p.kas_dana_operasional + p.piutang_pengelola + p.sewa_dibayar_di_muka + p.biaya_tanaman_dalam_proses;
  const aset_tetap = p.alat + p.akumulasi_penyusutan;
  const ekuitas =
    p.modal_disetor + p.penerimaan_panen - p.penerimaan_panen + p.biaya_pokok_musim_selesai + p.beban_umum_dan_penyusutan + p.bagian_laba_pengelola;
  return {
    ...NERACA_NOL,
    ...p,
    aset_lancar,
    aset_tetap,
    total_aset: aset_lancar + aset_tetap,
    panen_diserahkan: -p.penerimaan_panen,
    kewajiban: p.hutang_bagi_hasil,
    ekuitas,
  };
}

/** Neraca tiap langkah (§1.5 / rancang §8.1 kriteria B). Semua `selisih` 0, status seimbang. */
export const HARAPAN_NERACA: Record<LangkahSimulasi, HarapanNeraca> = {
  A: susunNeraca({
    kas_dana_operasional: 1_800_000,
    piutang_pengelola: 700_000,
    sewa_dibayar_di_muka: 1_200_000,
    biaya_tanaman_dalam_proses: 3_600_000,
    alat: 1_200_000,
    akumulasi_penyusutan: 0,
    hutang_bagi_hasil: 0,
    modal_disetor: 9_700_000,
    penerimaan_panen: 2_000_000,
    biaya_pokok_musim_selesai: 0,
    beban_umum_dan_penyusutan: -1_200_000,
    bagian_laba_pengelola: 0,
  }),
  B: susunNeraca({
    kas_dana_operasional: 1_800_000,
    piutang_pengelola: 700_000,
    sewa_dibayar_di_muka: 600_000,
    biaya_tanaman_dalam_proses: 430_000,
    alat: 1_200_000,
    akumulasi_penyusutan: -200_000,
    hutang_bagi_hasil: 0,
    modal_disetor: 9_700_000,
    penerimaan_panen: 2_000_000,
    biaya_pokok_musim_selesai: -3_770_000,
    beban_umum_dan_penyusutan: -1_400_000,
    bagian_laba_pengelola: 0,
  }),
  C: susunNeraca({
    kas_dana_operasional: 550_000,
    piutang_pengelola: 1_200_000,
    sewa_dibayar_di_muka: 600_000,
    biaya_tanaman_dalam_proses: 2_930_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -200_000,
    hutang_bagi_hasil: 0,
    modal_disetor: 12_300_000,
    penerimaan_panen: 13_600_000,
    biaya_pokok_musim_selesai: -3_770_000,
    beban_umum_dan_penyusutan: -1_800_000,
    bagian_laba_pengelola: 0,
  }),
  D: susunNeraca({
    kas_dana_operasional: 550_000,
    piutang_pengelola: 0,
    sewa_dibayar_di_muka: 0,
    biaya_tanaman_dalam_proses: 260_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -550_000,
    hutang_bagi_hasil: 564_000,
    modal_disetor: 12_300_000,
    penerimaan_panen: 13_600_000,
    biaya_pokok_musim_selesai: -7_040_000,
    beban_umum_dan_penyusutan: -2_150_000,
    bagian_laba_pengelola: -1_764_000,
  }),
  E0: susunNeraca({
    kas_dana_operasional: 450_000,
    piutang_pengelola: 100_000,
    sewa_dibayar_di_muka: 0,
    biaya_tanaman_dalam_proses: 260_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -550_000,
    hutang_bagi_hasil: 564_000,
    modal_disetor: 12_300_000,
    penerimaan_panen: 13_600_000,
    biaya_pokok_musim_selesai: -7_040_000,
    beban_umum_dan_penyusutan: -2_150_000,
    bagian_laba_pengelola: -1_764_000,
  }),
  E1: susunNeraca({
    kas_dana_operasional: 450_000,
    piutang_pengelola: 100_000,
    sewa_dibayar_di_muka: 0,
    biaya_tanaman_dalam_proses: 260_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -550_000,
    hutang_bagi_hasil: 264_000,
    modal_disetor: 12_600_000,
    penerimaan_panen: 13_600_000,
    biaya_pokok_musim_selesai: -7_040_000,
    beban_umum_dan_penyusutan: -2_150_000,
    bagian_laba_pengelola: -1_764_000,
  }),
  E2: susunNeraca({
    kas_dana_operasional: 450_000,
    piutang_pengelola: 100_000,
    sewa_dibayar_di_muka: 0,
    biaya_tanaman_dalam_proses: 260_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -550_000,
    hutang_bagi_hasil: 0,
    modal_disetor: 12_864_000,
    penerimaan_panen: 13_600_000,
    biaya_pokok_musim_selesai: -7_040_000,
    beban_umum_dan_penyusutan: -2_150_000,
    bagian_laba_pengelola: -1_764_000,
  }),
};

/** Ringkasan HasilBagiHasil sesudah tutup s2 (§1.4). */
export const HARAPAN_RINGKAS_D = {
  saldo_rugi_kini: 0,
  total_ditutup_bagian_pengelola: 1_764_000,
  piutang_dipotong_total: 1_200_000,
  /** Sesudah P4 (E0). */
  saldo_piutang_kini_e0: 100_000,
} as const;

// ---------------------------------------------------------------------------
// Varian
// ---------------------------------------------------------------------------

/**
 * Keputusan 26 (§1.6; ATURAN 19 no. 27): R1 −1.500.000 (Kas Pemodal) sebelum s2 ditutup, saldo piutang pada tutup s2
 * −300.000. Saldo negatif tidak dipotong dan dibawa (L-12).
 */
export const HARAPAN_KEPUTUSAN_26 = {
  s2: { saldo_piutang: -300_000, piutang_dipotong: 0, dibayarkan: 1_764_000, saldo_piutang_sesudah: -300_000 },
  saldo_piutang_kini: -300_000,
  neraca: susunNeraca({
    kas_dana_operasional: 550_000,
    piutang_pengelola: -300_000,
    sewa_dibayar_di_muka: 0,
    biaya_tanaman_dalam_proses: 260_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -550_000,
    hutang_bagi_hasil: 1_764_000,
    modal_disetor: 10_800_000,
    penerimaan_panen: 13_600_000,
    biaya_pokok_musim_selesai: -7_040_000,
    beban_umum_dan_penyusutan: -2_150_000,
    bagian_laba_pengelola: -1_764_000,
  }),
  /** Mesin sebelum keputusan 26 (pembanding; untuk catatan saja). */
  lama: { piutang_dipotong: -300_000, dibayarkan: 2_064_000 },
} as const;

/**
 * Musim ke-3 sesudah varian keputusan 26 (kritik akuntansi S-8.3): s3 dibuat sesudah s2 ditutup, buka 2027-06-01; P5
 * kasbon 500.000 (DO) 2027-07-01; J3 1.000 kg × 3.000 2027-07-20; tutup 2027-07-31. Neraca sama di aturan lama dan
 * baru, jadi yang membuktikan keputusan 26 adalah dipotong/dibayarkan per musim.
 */
export const HARAPAN_MUSIM_KETIGA = {
  laba: {
    penerimaan_bersih: 3_000_000,
    bu_langsung: 0,
    beban_persiapan: 20_000,
    bagian_sewa: 0,
    laba_usahatani: 2_980_000,
    panen_kg: 1000,
    biaya_umum_musim: 0,
  } satisfies HarapanLaba,
  bagi_hasil: {
    bagian_biaya_umum: 0,
    penyusutan: 350_000,
    laba_musim: 2_630_000,
    saldo_rugi_awal: 0,
    dasar_bagi: 2_630_000,
    saldo_rugi_akhir: 0,
    bagian_pengelola: 1_052_000,
    bagian_pemodal: 1_578_000,
    keterangan: "siap_dibagi",
    saldo_piutang: 200_000,
    piutang_dipotong: 200_000,
    dibayarkan: 852_000,
    saldo_piutang_sesudah: 0,
  } satisfies HarapanBagiHasil,
  /** Mesin sebelum keputusan 26: s2 dibayarkan 2.064.000, s3 552.000. */
  lama: { s2_dibayarkan: 2_064_000, s3_dibayarkan: 552_000 },
  as4: 900_000,
  neraca: susunNeraca({
    kas_dana_operasional: 50_000,
    piutang_pengelola: 0,
    sewa_dibayar_di_muka: 0,
    biaya_tanaman_dalam_proses: 240_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -900_000,
    hutang_bagi_hasil: 2_616_000,
    modal_disetor: 10_800_000,
    penerimaan_panen: 16_600_000,
    biaya_pokok_musim_selesai: -7_060_000,
    beban_umum_dan_penyusutan: -2_500_000,
    bagian_laba_pengelola: -2_816_000,
  }),
} as const;

/** Perlakuan rugi lain (§1.7), data sama, perlakuan diganti untuk seluruh jalannya simulasi. */
export const HARAPAN_PERLAKUAN = {
  ditanggung_pemodal: {
    s1: { bagian_pengelola: 0, bagian_pemodal: -2_970_000, saldo_rugi_akhir: 0, piutang_dipotong: 0, saldo_piutang_sesudah: 700_000, keterangan: "rugi_ditanggung_pemodal" },
    s2: {
      dasar_bagi: 7_380_000,
      bagian_pengelola: 2_952_000,
      bagian_pemodal: 4_428_000,
      saldo_piutang: 1_200_000,
      piutang_dipotong: 1_200_000,
      dibayarkan: 1_752_000,
      keterangan: "siap_dibagi",
    },
    hutang_bagi_hasil_d: 1_752_000,
  },
  dibagi_porsi: {
    s1: {
      bagian_pengelola: -1_188_000,
      bagian_pemodal: -1_782_000,
      saldo_rugi_akhir: 0,
      piutang_dipotong: -1_188_000,
      saldo_piutang_sesudah: 1_888_000,
      keterangan: "rugi_dibagi_porsi",
    },
    s2: {
      dasar_bagi: 7_380_000,
      bagian_pengelola: 2_952_000,
      bagian_pemodal: 4_428_000,
      saldo_piutang: 2_388_000,
      piutang_dipotong: 2_388_000,
      dibayarkan: 564_000,
      keterangan: "siap_dibagi",
    },
    hutang_bagi_hasil_d: 564_000,
  },
} as const;

/** Porsi Pengelola 0,1 (kritik akuntansi S-8.1): cabang BH-7 "BH-4 < saldo". Pembayaran apa pun untuk s2 ditolak. */
export const HARAPAN_PORSI_01 = {
  s2: { bagian_pengelola: 441_000, bagian_pemodal: 3_969_000, saldo_piutang: 1_200_000, piutang_dipotong: 441_000, dibayarkan: 0, saldo_piutang_sesudah: 759_000 },
  neraca_d: susunNeraca({
    kas_dana_operasional: 550_000,
    piutang_pengelola: 759_000,
    sewa_dibayar_di_muka: 0,
    biaya_tanaman_dalam_proses: 260_000,
    alat: 1_650_000,
    akumulasi_penyusutan: -550_000,
    hutang_bagi_hasil: 0,
    modal_disetor: 12_300_000,
    penerimaan_panen: 13_600_000,
    biaya_pokok_musim_selesai: -7_040_000,
    beban_umum_dan_penyusutan: -2_150_000,
    bagian_laba_pengelola: -441_000,
  }),
} as const;

/** Gagal panen (kritik akuntansi S-8.2): s1 tanpa J1, ditandai gagal panen. */
export const HARAPAN_GAGAL_PANEN = {
  s1: { penerimaan_bersih: 0, laba_usahatani: -3_770_000, laba_musim: -4_970_000, saldo_rugi_akhir: 4_970_000, keterangan: "rugi_dibawa" },
} as const;

/**
 * Batal s2 sesudah B1 + B2 (§1.8; mesin mengizinkan, perintah menolak, D-14): pembayaran menunjuk musim terbuka.
 * NR-4.4 negatif sedangkan NR-6 tetap seimbang.
 */
export const HARAPAN_BATAL_SESUDAH_BAYAR = {
  hutang_bagi_hasil: -564_000,
  dibayar_tanpa_tutup: 564_000,
  piutang_pengelola: 1_300_000,
  ekuitas: 7_294_000,
} as const;
