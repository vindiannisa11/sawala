/**
 * Peta sel oracle ke aturan (ATURAN-HITUNG), dikelompokkan per kode aturan. HANYA kode uji.
 *
 * Isi berkas ini hanya alamat sel dan label: tidak ada nilai kebun. Nilai acuan dibaca dari workbook saat uji
 * berjalan (acuan.ts). Label ditulis ulang dari judul tabel; nama musim, bahan, aset, dan isian lain yang berasal
 * dari data kebun diganti "baris N" atau "kolom X".
 *
 * Sisi sel sudah lengkap: setiap sel berumus berkelas "nilai" atau "teks" di empat tab laporan masuk ke satu kode
 * atau lebih. Sisi mesin (`mesin`) belum diisi (TODO per kode aturan) dan diisi saat aturannya diterapkan.
 *
 * Cara membandingkan:
 * - jenis "angka": selisih mutlak paling besar TOLERANSI_ANGKA (0,01).
 * - jenis "teks": sama persis. Bila `tampilan` benar (kelas "teks" di oracle), yang dibandingkan adalah teks
 *   tampilan Excel (misalnya "Rp1.234.000", "dd/mm/yyyy", persen), bukan angka di baliknya.
 * - jenis "tanggal": tanggal 'YYYY-MM-DD'.
 * - jenis "kosong": Excel menampilkan sel kosong (rumus menghasilkan ""); mesin tidak memberi nilai.
 *
 * Catatan pengelompokan:
 * - Satu sel boleh masuk lebih dari satu kode (misalnya Neraca D9 di HT-6 dan NR-1.3; kartu angka di KA-n dan di
 *   aturan sumber angkanya; baris "Belum diklasifikasi" di AG-6 dan AG-9).
 * - Kode keluarga tanpa nomor: "SR" untuk baris ringkasan sorotan (16.2), "BH" untuk baris parameter bagi hasil.
 * - Sel yang tidak sesuai aturan mana pun (judul, keterangan) ada di SEL_TANPA_ATURAN. Sel pembantu dan grafik
 *   batang ada di SEL_DIKECUALIKAN. Uji kelengkapan memastikan gabungan ketiganya sama dengan semua sel berumus.
 * - Nilai yang bergantung pada TODAY() hanya sah untuk hariIni = HARI_INI_WORKBOOK (lokasi.ts).
 */
import type { TabAcuan } from "./acuan";
import { uraiRentang, type NilaiSel } from "./buku";

export type JenisSel = "angka" | "teks" | "tanggal" | "kosong";

export const TOLERANSI_ANGKA = 0.01;

/** Jalur keluaran mesin hitung untuk satu kode aturan. */
export type JalurMesin = { modul: "inti" | "tanaman"; jalur: string };

export type EntriSel = {
  tab: TabAcuan;
  rentang: string;
  jenis: JenisSel;
  label: string;
  /** Benar bila dibandingkan sebagai teks tampilan Excel (kelas "teks" di oracle). */
  tampilan: boolean;
};

export type KelompokPeta = {
  kode: string;
  /** TODO: diisi saat aturan diterapkan di mesin. */
  mesin: JalurMesin | null;
  sel: readonly EntriSel[];
};

export type SelDikecualikan = { tab: TabAcuan; rentang: string; alasan: "bantu" | "bar"; bagian: string };

const D: TabAcuan = "Dashboard";
const AL: TabAcuan = "Analisis Lahan";
const NS: TabAcuan = "Neraca & Stok Saprodi";
const AVR: TabAcuan = "Anggaran vs Realisasi";
const TAMPILAN = true;

function s(tab: TabAcuan, rentang: string, jenis: JenisSel, label: string, tampilan = false): EntriSel {
  return { tab, rentang, jenis, label, tampilan };
}

function k(kode: string, sel: EntriSel[]): KelompokPeta {
  return { kode, mesin: null, sel };
}

export const PETA_SEL: readonly KelompokPeta[] = [
  k("TX-3", [
    s(D, "E42:E45", "angka", "Ke Mana Uang Mengalir (per Jenis) › Investasi … Piutang Pengelola › Jumlah"),
  ]),
  k("TX-5", [
    s(D, "B6", "angka", "Kartu angka › DANA TERTANAM (nilai)"),
    s(D, "E47", "angka", "Ke Mana Uang Mengalir (per Jenis) › Total dana tertanam › Jumlah"),
  ]),
  k("TX-6", [
    s(D, "F42:F46", "angka", "Ke Mana Uang Mengalir (per Jenis) › Investasi … Sisa dana operasional › Porsi"),
  ]),
  k("DO-1", [
    s(D, "K53", "angka", "Dana Operasional Pengelola › Diterima dari Pemodal"),
  ]),
  k("DO-2", [
    s(D, "K54", "angka", "Dana Operasional Pengelola › Sudah dibelanjakan"),
  ]),
  k("DO-3", [
    s(D, "K57", "angka", "Dana Operasional Pengelola › Sisa di Pengelola"),
    s(D, "K60", "angka", "Dana Operasional Pengelola › Talangan Pengelola"),
  ]),
  k("DO-5", [
    s(D, "E10", "angka", "Kartu angka › SISA DANA OPERASIONAL (nilai)"),
    s(D, "G16", "angka", "Sorotan & Peringatan › Sisa dana operasional di Pengelola › Nilai"),
    s(D, "E46", "angka", "Ke Mana Uang Mengalir (per Jenis) › Sisa dana operasional › Jumlah"),
  ]),
  k("DO-6", [
    s(D, "K55:K56", "angka", "Dana Operasional Pengelola › untuk keperluan kebun; untuk pribadi Pengelola (piutang)"),
  ]),
  k("DO-7", [
    s(D, "K58", "angka", "Dana Operasional Pengelola › Rata-rata belanja per hari"),
  ]),
  k("DO-8", [
    s(D, "K59", "angka", "Dana Operasional Pengelola › Perkiraan cukup untuk"),
  ]),
  k("DO-9", [
    s(D, "I16", "angka", "Sorotan & Peringatan › Sisa dana operasional di Pengelola › Pendukung"),
  ]),
  k("DO-10", [
    s(D, "B195:B202", "tanggal", "Dana Operasional per Minggu › Minggu mulai"),
    s(D, "C195:D195", "angka", "Dana Operasional per Minggu › baris 195 › Kebun; Pribadi"),
    s(D, "E195:F195", "kosong", "Dana Operasional per Minggu › baris 195 › % pribadi; Status"),
    s(D, "C196:E198", "angka", "Dana Operasional per Minggu › baris 196 … baris 198 › Kebun … % pribadi"),
    s(D, "F196:F198", "teks", "Dana Operasional per Minggu › baris 196 … baris 198 › Status"),
    s(D, "C199:D202", "angka", "Dana Operasional per Minggu › baris 199 … baris 202 › Kebun; Pribadi"),
    s(D, "E199:F202", "kosong", "Dana Operasional per Minggu › baris 199 … baris 202 › % pribadi; Status"),
    s(D, "C203:E203", "angka", "Dana Operasional per Minggu › Total › Kebun … % pribadi"),
  ]),
  k("HT-4", [
    s(D, "B10", "angka", "Kartu angka › HUTANG TERSISA (nilai)"),
  ]),
  k("HT-5", [
    s(D, "B11", "teks", "Kartu angka › HUTANG TERSISA (keterangan)", TAMPILAN),
    s(D, "B15", "teks", "Sorotan & Peringatan › Hutang jatuh tempo terdekat › Status", TAMPILAN),
  ]),
  k("HT-6", [
    s(NS, "D9", "angka", "A. Neraca › 1.3 Sewa lahan dibayar di muka › Jumlah"),
    s(NS, "D13", "angka", "A. Neraca › 2.1 Tanah › Jumlah"),
    s(NS, "D19", "angka", "A. Neraca › 3 Aset lain dari hutang lainnya › Jumlah"),
    s(NS, "D22:D24", "angka", "A. Neraca › 4.1 Hutang pembelian tanah … 4.3 Hutang lainnya › Jumlah"),
  ]),
  k("ST-1", [
    s(NS, "B59:C64", "teks", "C.2 Kartu stok saprodi › Bahan … baris 64 › Satuan baku"),
    s(NS, "D59:D64", "angka", "C.2 Kartu stok saprodi › baris 59 … baris 64 › Total dibeli"),
  ]),
  k("ST-2", [
    s(NS, "E59:E64", "angka", "C.2 Kartu stok saprodi › baris 59 … baris 64 › Total dipakai"),
  ]),
  k("ST-3", [
    s(D, "F167:F179", "angka", "Daftar Belanja Bahan (14 Hari) › baris 167 … baris 179 › Sisa stok"),
    s(D, "F180", "kosong", "Daftar Belanja Bahan (14 Hari) › Sisa stok"),
    s(NS, "F59:F64", "angka", "C.2 Kartu stok saprodi › baris 59 … baris 64 › Sisa"),
  ]),
  k("ST-4", [
    s(NS, "G59:G64", "teks", "C.2 Kartu stok saprodi › baris 59 … baris 64 › Status"),
  ]),
  k("ST-5", [
    s(AL, "C36:E36", "teks", "B. Pemakaian Bahan per Lahan › Bahan"),
    s(AL, "F36:H49", "kosong", "B. Pemakaian Bahan per Lahan › Bahan … baris 49 › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "B37:B49", "teks", "B. Pemakaian Bahan per Lahan › Bahan"),
    s(AL, "C37:E49", "angka", "B. Pemakaian Bahan per Lahan › baris 37 … baris 49 › kolom C … kolom E"),
    s(AL, "I37:I49", "teks", "B. Pemakaian Bahan per Lahan › baris 37 … baris 49 › Satuan"),
    s(AL, "B50:I51", "kosong", "B. Pemakaian Bahan per Lahan › Bahan … baris 51"),
  ]),
  k("TK-2", [
    s(NS, "D49", "tanggal", "C.1 Tenaga kerja › Periode catatan lapangan dimulai › Jumlah"),
  ]),
  k("TK-3", [
    s(NS, "D50", "angka", "C.1 Tenaga kerja › Orang-HOK tercatat di lapangan (semua) › Jumlah"),
  ]),
  k("TK-4", [
    s(NS, "D51", "angka", "C.1 Tenaga kerja › Orang-HOK tercatat (pekerja harian) › Jumlah"),
  ]),
  k("TK-5", [
    s(NS, "D52", "angka", "C.1 Tenaga kerja › HOK dibayar dalam periode catatan › Jumlah"),
  ]),
  k("TK-6", [
    s(NS, "D53", "angka", "C.1 Tenaga kerja › HOK dibayar sebelum periode catatan › Jumlah"),
  ]),
  k("TK-7", [
    s(NS, "D54", "angka", "C.1 Tenaga kerja › Selisih: kerja tercatat belum dibayar › Jumlah"),
  ]),
  k("TK-8", [
    s(NS, "D55", "angka", "C.1 Tenaga kerja › Perkiraan upah yang belum dicatat › Jumlah"),
  ]),
  k("TK-9", [
    s(D, "H128:H136", "teks", "Tenaga Kerja per Kegiatan › Kegiatan"),
    s(D, "K128:L136", "angka", "Tenaga Kerja per Kegiatan › baris 128 … baris 136 › Orang-HOK; Porsi"),
    s(D, "K137", "angka", "Tenaga Kerja per Kegiatan › Total orang-HOK"),
  ]),
  k("TK-10", [
    s(D, "K138", "angka", "Tenaga Kerja per Kegiatan › Upah per orang-HOK (pekerja harian)"),
  ]),
  k("TK-11", [
    s(D, "K139", "angka", "Tenaga Kerja per Kegiatan › Olah lahan per 1.000 m²"),
  ]),
  k("TK-12", [
    s(D, "G18", "angka", "Sorotan & Peringatan › Kasbon upah pekerja belum lunas › Nilai"),
    s(D, "I18", "angka", "Sorotan & Peringatan › Kasbon upah pekerja belum lunas › Pendukung"),
    s(D, "J18", "teks", "Sorotan & Peringatan › Kasbon upah pekerja belum lunas › Keterangan", TAMPILAN),
  ]),
  k("TK-13", [
    s(D, "J22", "teks", "Sorotan & Peringatan › Update harian terakhir › Keterangan", TAMPILAN),
  ]),
  k("LB-1", [
    s(D, "B65:B67", "teks", "Laba per Musim › Musim & Komoditas"),
    s(D, "G65:G67", "angka", "Laba per Musim › baris 65 … baris 67 › Penerimaan Bersih"),
    s(D, "G69", "angka", "Laba per Musim › Total laba usahatani › Penerimaan Bersih"),
  ]),
  k("LB-2", [
    s(D, "H65:H67", "angka", "Laba per Musim › baris 65 … baris 67 › Biaya Usahatani"),
    s(D, "H69", "angka", "Laba per Musim › Total laba usahatani › Biaya Usahatani"),
  ]),
  k("LB-3", [
    s(D, "I65:I67", "angka", "Laba per Musim › baris 65 … baris 67 › Beban Persiapan"),
    s(D, "I69", "angka", "Laba per Musim › Total laba usahatani › Beban Persiapan"),
  ]),
  k("LB-4", [
    s(D, "J65:J67", "angka", "Laba per Musim › baris 65 … baris 67 › Bagian Sewa"),
    s(D, "J69", "angka", "Laba per Musim › Total laba usahatani › Bagian Sewa"),
  ]),
  k("LB-5", [
    s(D, "K65:K67", "angka", "Laba per Musim › baris 65 … baris 67 › Laba Usahatani"),
    s(D, "E76:E78", "kosong", "Bagi Hasil › baris 76 … baris 78 › Laba Usahatani"),
    s(D, "E80", "angka", "Bagi Hasil › Total semua musim selesai › Laba Usahatani"),
  ]),
  k("LB-6", [
    s(D, "L65:L67", "angka", "Laba per Musim › baris 65 … baris 67 › Panen (kg)"),
    s(D, "M65:M67", "kosong", "Laba per Musim › baris 65 … baris 67 › Biaya pokok per kg"),
    s(D, "L69", "angka", "Laba per Musim › Total laba usahatani › Panen (kg)"),
    s(D, "M69", "kosong", "Laba per Musim › Total laba usahatani › Biaya pokok per kg"),
  ]),
  k("LB-7", [
    s(D, "K69:K71", "angka", "Laba per Musim › Total laba usahatani … Laba bersih kebun (setelah biaya umum) › Laba Usahatani"),
  ]),
  k("BH", [
    s(D, "B74", "teks", "Bagi Hasil › baris parameter (porsi, biaya umum, penyusutan, rugi)", TAMPILAN),
  ]),
  k("BH-1", [
    s(D, "F76:F78", "kosong", "Bagi Hasil › baris 76 … baris 78 › Bagian Biaya Umum"),
    s(D, "F80", "angka", "Bagi Hasil › Total semua musim selesai › Bagian Biaya Umum"),
  ]),
  k("BH-2", [
    s(D, "G76:G78", "kosong", "Bagi Hasil › baris 76 … baris 78 › Penyusutan Alat", TAMPILAN),
    s(D, "G80", "angka", "Bagi Hasil › Total semua musim selesai › Penyusutan Alat"),
  ]),
  k("BH-3", [
    s(D, "B76:B78", "teks", "Bagi Hasil › Musim & Komoditas"),
    s(D, "H76:H78", "kosong", "Bagi Hasil › baris 76 … baris 78 › Laba Dibagi"),
    s(D, "H80", "angka", "Bagi Hasil › Total semua musim selesai › Laba Dibagi"),
  ]),
  k("BH-4", [
    s(D, "I76:I78", "kosong", "Bagi Hasil › baris 76 … baris 78 › Bagian Pengelola"),
  ]),
  k("BH-5", [
    s(D, "J76:J78", "kosong", "Bagi Hasil › baris 76 … baris 78 › Bagian Pemodal"),
  ]),
  k("BH-6", [
    s(D, "K76:K78", "teks", "Bagi Hasil › baris 76 … baris 78 › Keterangan"),
  ]),
  k("BH-7", [
    s(D, "I80:J80", "angka", "Bagi Hasil › Total semua musim selesai › Bagian Pengelola; Bagian Pemodal"),
    s(D, "I81", "kosong", "Bagi Hasil › Dikurangi piutang Pengelola (belanja pribadi dari dana operasional) › Bagian Pengelola", TAMPILAN),
    s(D, "I82:J82", "kosong", "Bagi Hasil › Dibayarkan ke Pengelola › Bagian Pengelola; Bagian Pemodal"),
  ]),
  k("AS-1", [
    s(NS, "D39:D43", "angka", "B. Aset Tetap yang Disusutkan › baris 39 … Total › Nilai perolehan"),
  ]),
  k("AS-2", [
    s(NS, "F39:G42", "angka", "B. Aset Tetap yang Disusutkan › baris 39 … baris 42 › Umur (musim); Penyusutan per musim"),
  ]),
  k("AS-3", [
    s(NS, "G43", "angka", "B. Aset Tetap yang Disusutkan › Total › Penyusutan per musim"),
  ]),
  k("AS-4", [
    s(NS, "D37", "angka", "B. Aset Tetap yang Disusutkan › Jumlah musim yang sudah selesai (otomatis dari Dashboard, tabel Laba per Musim)"),
    s(NS, "G44", "angka", "B. Aset Tetap yang Disusutkan › Akumulasi penyusutan s.d. saat ini › Penyusutan per musim"),
  ]),
  k("NR-1", [
    s(NS, "E11:F11", "angka", "A. Neraca › Subtotal aset lancar › Subtotal; Porsi"),
  ]),
  k("NR-1.1", [
    s(NS, "D7", "angka", "A. Neraca › 1.1 Kas dana operasional di Pengelola › Jumlah"),
  ]),
  k("NR-1.2", [
    s(NS, "D8", "angka", "A. Neraca › 1.2 Piutang Pengelola › Jumlah"),
  ]),
  k("NR-1.3", [
    s(NS, "D9", "angka", "A. Neraca › 1.3 Sewa lahan dibayar di muka › Jumlah"),
  ]),
  k("NR-1.4", [
    s(NS, "D10", "angka", "A. Neraca › 1.4 Biaya tanaman dalam proses › Jumlah"),
  ]),
  k("NR-2", [
    s(NS, "E18:F18", "angka", "A. Neraca › Subtotal aset tetap › Subtotal; Porsi"),
  ]),
  k("NR-2.1", [
    s(NS, "D13", "angka", "A. Neraca › 2.1 Tanah › Jumlah"),
  ]),
  k("NR-2.2", [
    s(NS, "D14", "angka", "A. Neraca › 2.2 Alat pertanian & kendaraan › Jumlah"),
  ]),
  k("NR-2.3", [
    s(NS, "D15", "angka", "A. Neraca › 2.3 Infrastruktur (sumur bor) › Jumlah"),
  ]),
  k("NR-2.4", [
    s(NS, "D16", "angka", "A. Neraca › 2.4 Investasi lainnya › Jumlah"),
  ]),
  k("NR-2.5", [
    s(NS, "D17", "angka", "A. Neraca › 2.5 Akumulasi penyusutan › Jumlah"),
  ]),
  k("NR-3", [
    s(NS, "D19:F19", "angka", "A. Neraca › 3 Aset lain dari hutang lainnya › Jumlah … Porsi"),
  ]),
  k("NR-4", [
    s(NS, "E25", "angka", "A. Neraca › Subtotal kewajiban › Subtotal"),
  ]),
  k("NR-4.1", [
    s(NS, "D22", "angka", "A. Neraca › 4.1 Hutang pembelian tanah › Jumlah"),
  ]),
  k("NR-4.2", [
    s(NS, "D23", "angka", "A. Neraca › 4.2 Hutang sewa lahan › Jumlah"),
  ]),
  k("NR-4.3", [
    s(NS, "D24", "angka", "A. Neraca › 4.3 Hutang lainnya › Jumlah"),
  ]),
  k("NR-5", [
    s(NS, "E32", "angka", "A. Neraca › Subtotal ekuitas › Subtotal"),
  ]),
  k("NR-5.1", [
    s(NS, "D27", "angka", "A. Neraca › 5.1 Modal disetor Pemodal › Jumlah"),
  ]),
  k("NR-5.2", [
    s(NS, "D28", "angka", "A. Neraca › 5.2 Penerimaan bersih hasil panen › Jumlah"),
  ]),
  k("NR-5.3", [
    s(NS, "D29", "angka", "A. Neraca › 5.3 Hasil panen diserahkan ke Pemodal › Jumlah"),
  ]),
  k("NR-5.4", [
    s(NS, "D30", "angka", "A. Neraca › 5.4 Biaya pokok musim selesai › Jumlah"),
  ]),
  k("NR-5.5", [
    s(NS, "D31", "angka", "A. Neraca › 5.5 Beban umum dan penyusutan › Jumlah"),
  ]),
  k("NR-6", [
    s(NS, "E20:F20", "angka", "A. Neraca › TOTAL ASET › Subtotal; Porsi"),
    s(NS, "E33", "angka", "A. Neraca › TOTAL KEWAJIBAN & EKUITAS › Subtotal"),
    s(NS, "E34", "teks", "A. Neraca › Kontrol: aset = kewajiban + ekuitas › Subtotal", TAMPILAN),
  ]),
  k("AG-5", [
    s(AVR, "A2:A6", "teks", "Per Musim › Musim & Komoditas"),
    s(AVR, "B2:B6", "teks", "Per Musim › baris 2 … baris 6 › Pos", TAMPILAN),
    s(AVR, "C2:F3", "angka", "Per Musim › baris 2; baris 3 › Rencana … Persen Terpakai"),
    s(AVR, "H2:H7", "angka", "Per Musim › baris 2 … Total › Pos Rencana ?"),
    s(AVR, "C4:E5", "angka", "Per Musim › baris 4; baris 5 › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F4:F5", "kosong", "Per Musim › baris 4; baris 5 › Persen Terpakai"),
    s(AVR, "C6:F7", "angka", "Per Musim › baris 6; Total › Rencana … Persen Terpakai"),
  ]),
  k("AG-6", [
    s(D, "B28:B36", "teks", "Rencana vs Realisasi per Kategori › Kategori", TAMPILAN),
    s(D, "D28:G34", "angka", "Rencana vs Realisasi per Kategori › baris 28 … baris 34 › Rencana … Terpakai"),
    s(D, "D35:F37", "angka", "Rencana vs Realisasi per Kategori › baris 35 … Belum diklasifikasi › Rencana … Selisih"),
    s(D, "G35:G37", "kosong", "Rencana vs Realisasi per Kategori › baris 35 … Belum diklasifikasi › Terpakai"),
    s(D, "D38:G38", "angka", "Rencana vs Realisasi per Kategori › Total › Rencana … Terpakai"),
    s(AVR, "C12:F13", "angka", "Per Kategori dan Sub Kategori › Tanah Total Tanah; Tanah Pembayaran Tanah › Rencana … Persen Terpakai"),
    s(AVR, "H12:H53", "angka", "Per Kategori dan Sub Kategori › Tanah Total Tanah … Kasbon Pengelola Pribadi Lainnya › Pos Rencana ?"),
    s(AVR, "C14:E14", "angka", "Per Kategori dan Sub Kategori › Tanah Biaya Perolehan Tanah › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F14", "kosong", "Per Kategori dan Sub Kategori › Tanah Biaya Perolehan Tanah › Persen Terpakai"),
    s(AVR, "C15:F15", "angka", "Per Kategori dan Sub Kategori › Tenaga Kerja Total Tenaga Kerja › Rencana … Persen Terpakai"),
    s(AVR, "C16:E16", "angka", "Per Kategori dan Sub Kategori › Tenaga Kerja Penyiapan Lahan › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F16", "kosong", "Per Kategori dan Sub Kategori › Tenaga Kerja Penyiapan Lahan › Persen Terpakai"),
    s(AVR, "C17:F20", "angka", "Per Kategori dan Sub Kategori › Tenaga Kerja Penanaman … Tenaga Kerja Penyemprotan Gulma › Rencana … Persen Terpakai"),
    s(AVR, "C21:E22", "angka", "Per Kategori dan Sub Kategori › Tenaga Kerja Panen; Tenaga Kerja Tenaga Kerja Lainnya › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F21:F22", "kosong", "Per Kategori dan Sub Kategori › Tenaga Kerja Panen; Tenaga Kerja Tenaga Kerja Lainnya › Persen Terpakai"),
    s(AVR, "C23:F27", "angka", "Per Kategori dan Sub Kategori › Saprodi Total Saprodi … Saprodi Herbisida › Rencana … Persen Terpakai"),
    s(AVR, "C28:E28", "angka", "Per Kategori dan Sub Kategori › Saprodi Bahan Lain › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F28", "kosong", "Per Kategori dan Sub Kategori › Saprodi Bahan Lain › Persen Terpakai"),
    s(AVR, "C29:F31", "angka", "Per Kategori dan Sub Kategori › Alat Total Alat … Alat Pompa & Selang › Rencana … Persen Terpakai"),
    s(AVR, "C32:E33", "angka", "Per Kategori dan Sub Kategori › Alat Kendaraan; Alat Alat Lainnya › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F32:F33", "kosong", "Per Kategori dan Sub Kategori › Alat Kendaraan; Alat Alat Lainnya › Persen Terpakai"),
    s(AVR, "C34:F35", "angka", "Per Kategori dan Sub Kategori › Infrastruktur Total Infrastruktur; Infrastruktur Sumur › Rencana … Persen Terpakai"),
    s(AVR, "C36:E36", "angka", "Per Kategori dan Sub Kategori › Infrastruktur Infrastruktur Lainnya › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F36", "kosong", "Per Kategori dan Sub Kategori › Infrastruktur Infrastruktur Lainnya › Persen Terpakai"),
    s(AVR, "C37:F40", "angka", "Per Kategori dan Sub Kategori › Sewa Total Sewa … Operasional BBM & Transportasi › Rencana … Persen Terpakai"),
    s(AVR, "C41:E41", "angka", "Per Kategori dan Sub Kategori › Operasional Konsumsi › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F41", "kosong", "Per Kategori dan Sub Kategori › Operasional Konsumsi › Persen Terpakai"),
    s(AVR, "C42:F43", "angka", "Per Kategori dan Sub Kategori › Operasional Perlengkapan Kerja; Operasional Perlengkapan Pondok › Rencana … Persen Terpakai"),
    s(AVR, "C44:E44", "angka", "Per Kategori dan Sub Kategori › Operasional Listrik & Instalasi › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F44", "kosong", "Per Kategori dan Sub Kategori › Operasional Listrik & Instalasi › Persen Terpakai"),
    s(AVR, "C45:F46", "angka", "Per Kategori dan Sub Kategori › Operasional Sewa Tempat Tinggal; Operasional Lainnya › Rencana … Persen Terpakai"),
    s(AVR, "C47:E54", "angka", "Per Kategori dan Sub Kategori › Kerugian Total Kerugian … Lainnya Belum diklasifikasi › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F47:F54", "kosong", "Per Kategori dan Sub Kategori › Kerugian Total Kerugian … Lainnya Belum diklasifikasi › Persen Terpakai"),
    s(AVR, "C55:F55", "angka", "Per Kategori dan Sub Kategori › Total Seluruh pengeluaran › Rencana … Persen Terpakai"),
    s(AVR, "H55", "angka", "Per Kategori dan Sub Kategori › Total Seluruh pengeluaran › Pos Rencana ?"),
  ]),
  k("AG-7", [
    s(AVR, "G2:G7", "teks", "Per Musim › baris 2 … Total › Status"),
    s(AVR, "G12:G55", "teks", "Per Kategori dan Sub Kategori › Tanah Total Tanah … Total Seluruh pengeluaran › Status"),
  ]),
  k("AG-8", [
    s(D, "H28:H32", "teks", "Sub Kategori Paling Melebihi Rencana › peringkat 1 … peringkat 5 › Sub Kategori", TAMPILAN),
    s(D, "K28:M32", "angka", "Sub Kategori Paling Melebihi Rencana › peringkat 1 … peringkat 5 › Rencana … Lebih"),
  ]),
  k("AG-9", [
    s(D, "D37:F37", "angka", "Rencana vs Realisasi per Kategori › Belum diklasifikasi › Rencana … Selisih"),
    s(D, "G37", "kosong", "Rencana vs Realisasi per Kategori › Belum diklasifikasi › Terpakai"),
    s(AVR, "C54:E54", "angka", "Per Kategori dan Sub Kategori › Lainnya Belum diklasifikasi › Rencana … Selisih (Rencana - Realisasi)"),
    s(AVR, "F54", "kosong", "Per Kategori dan Sub Kategori › Lainnya Belum diklasifikasi › Persen Terpakai"),
    s(AVR, "G54", "teks", "Per Kategori dan Sub Kategori › Lainnya Belum diklasifikasi › Status"),
  ]),
  k("AG-10", [
    s(D, "H7", "teks", "Kartu angka › BIAYA USAHATANI (keterangan)", TAMPILAN),
  ]),
  k("AG-11", [
    s(D, "B184:B191", "tanggal", "Biaya Kumulatif › Minggu mulai"),
    s(D, "D184:D191", "angka", "Biaya Kumulatif › baris 184 … baris 191 › Realisasi kumulatif"),
    s(D, "F184:G191", "angka", "Biaya Kumulatif › baris 184 … baris 191 › Total rencana; Terpakai"),
  ]),
  k("KL-1", [
    s(D, "F86", "angka", "Kelayakan Musim Berjalan › Total luas lahan aktif › Nilai"),
  ]),
  k("KL-2", [
    s(D, "F87", "angka", "Kelayakan Musim Berjalan › Estimasi biaya musim › Nilai"),
  ]),
  k("KL-3", [
    s(D, "F88", "angka", "Kelayakan Musim Berjalan › Estimasi biaya per hektar › Nilai"),
  ]),
  k("KL-4", [
    s(D, "F90", "angka", "Kelayakan Musim Berjalan › Titik impas volume panen › Nilai"),
  ]),
  k("KL-5", [
    s(D, "F91", "angka", "Kelayakan Musim Berjalan › Titik impas produktivitas › Nilai"),
  ]),
  k("KL-6", [
    s(D, "F92", "angka", "Kelayakan Musim Berjalan › R/C ratio realisasi › Nilai"),
  ]),
  k("PR-1", [
    s(D, "F109", "angka", "Proyeksi Laba Musim Berjalan › Luas lahan aktif › Nilai"),
    s(D, "F111", "angka", "Proyeksi Laba Musim Berjalan › Perkiraan volume panen › Nilai"),
  ]),
  k("PR-2", [
    s(D, "F113", "angka", "Proyeksi Laba Musim Berjalan › Penerimaan bersih › Nilai"),
  ]),
  k("PR-3", [
    s(D, "F114:F116", "angka", "Proyeksi Laba Musim Berjalan › Biaya musim (rencana) … Penyusutan alat per musim › Nilai"),
  ]),
  k("PR-4", [
    s(D, "F117", "angka", "Proyeksi Laba Musim Berjalan › Proyeksi laba › Nilai"),
  ]),
  k("PR-5", [
    s(D, "F118", "angka", "Proyeksi Laba Musim Berjalan › Margin laba › Nilai"),
  ]),
  k("PR-6", [
    s(D, "F119", "angka", "Proyeksi Laba Musim Berjalan › R/C ratio › Nilai"),
  ]),
  k("PR-7", [
    s(D, "F120", "angka", "Proyeksi Laba Musim Berjalan › Biaya pokok per kg › Nilai"),
  ]),
  k("PR-8", [
    s(D, "F121", "angka", "Proyeksi Laba Musim Berjalan › Titik impas produktivitas › Nilai"),
  ]),
  k("PR-9", [
    s(D, "F122:F123", "angka", "Proyeksi Laba Musim Berjalan › Bagian Pengelola; Bagian Pemodal › Nilai"),
  ]),
  k("PR-10", [
    s(D, "F124", "angka", "Proyeksi Laba Musim Berjalan › Balik modal investasi › Nilai"),
  ]),
  k("PR-11", [
    s(D, "I108:M119", "angka", "Sensitivitas Laba (ton/ha x Rp/kg) › baris 108 … baris 119 › kolom I … kolom M"),
    s(D, "H120", "teks", "Sensitivitas Laba (ton/ha x Rp/kg) › catatan di bawah tabel", TAMPILAN),
  ]),
  k("DN-1", [
    s(D, "F128", "angka", "Kebutuhan Dana dari Pemodal › Hutang jatuh tempo 30 hari ke depan › Jumlah"),
  ]),
  k("DN-2", [
    s(D, "F129", "angka", "Kebutuhan Dana dari Pemodal › Sisa rencana Tenaga Kerja › Jumlah"),
  ]),
  k("DN-3", [
    s(D, "F130", "angka", "Kebutuhan Dana dari Pemodal › Sisa rencana Saprodi › Jumlah"),
  ]),
  k("DN-4", [
    s(D, "F131", "angka", "Kebutuhan Dana dari Pemodal › Operasional 30 hari (laju saat ini) › Jumlah"),
  ]),
  k("DN-5", [
    s(D, "F132", "angka", "Kebutuhan Dana dari Pemodal › Dikurangi sisa dana operasional › Jumlah"),
  ]),
  k("DN-6", [
    s(D, "F133", "angka", "Kebutuhan Dana dari Pemodal › Perlu disiapkan Pemodal › Jumlah"),
  ]),
  k("PL-1", [
    s(AL, "C19:E20", "teks", "A. Pantau per Lahan › Indikator; Status lahan › kolom C … kolom E"),
    s(AL, "F19:H22", "kosong", "A. Pantau per Lahan › Indikator … Porsi luas › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "C21:E22", "angka", "A. Pantau per Lahan › Luas (m²); Porsi luas › kolom C … kolom E"),
    s(AL, "I21", "angka", "A. Pantau per Lahan › Luas (m²) › Dasar"),
  ]),
  k("PL-2", [
    s(AL, "C23", "teks", "A. Pantau per Lahan › Tanggal tanam › kolom C"),
    s(AL, "D23", "tanggal", "A. Pantau per Lahan › Tanggal tanam › kolom D"),
    s(AL, "E23", "teks", "A. Pantau per Lahan › Tanggal tanam › kolom E"),
    s(AL, "F23:H23", "kosong", "A. Pantau per Lahan › Tanggal tanam › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "C24", "kosong", "A. Pantau per Lahan › Umur tanaman hari ini (HST) › kolom C"),
    s(AL, "D24", "angka", "A. Pantau per Lahan › Umur tanaman hari ini (HST) › kolom D"),
    s(AL, "E24:H24", "kosong", "A. Pantau per Lahan › Umur tanaman hari ini (HST) › kolom E … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-4", [
    s(AL, "C25:E25", "teks", "A. Pantau per Lahan › Fase › kolom C … kolom E"),
    s(AL, "F25:H25", "kosong", "A. Pantau per Lahan › Fase › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-5", [
    s(AL, "C26:C28", "kosong", "A. Pantau per Lahan › Perkiraan panen mulai … Hari menuju panen › kolom C"),
    s(AL, "D26:D27", "tanggal", "A. Pantau per Lahan › Perkiraan panen mulai; Perkiraan panen selesai › kolom D"),
    s(AL, "E26:H28", "kosong", "A. Pantau per Lahan › Perkiraan panen mulai … Hari menuju panen › kolom E … kolom H (lahan ke-6, kosong)"),
    s(AL, "D28", "angka", "A. Pantau per Lahan › Hari menuju panen › kolom D"),
  ]),
  k("PL-6", [
    s(AL, "C29:E29", "tanggal", "A. Pantau per Lahan › Kegiatan terakhir: tanggal › kolom C … kolom E"),
    s(AL, "F29:H29", "kosong", "A. Pantau per Lahan › Kegiatan terakhir: tanggal › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "C30:E30", "teks", "A. Pantau per Lahan › Kegiatan terakhir: uraian dan kondisi › kolom C … kolom E", TAMPILAN),
    s(AL, "F30:H30", "kosong", "A. Pantau per Lahan › Kegiatan terakhir: uraian dan kondisi › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)", TAMPILAN),
  ]),
  k("PL-7", [
    s(AL, "C31:E32", "angka", "A. Pantau per Lahan › Orang-HOK tercatat; Orang-HOK per 1.000 m² › kolom C … kolom E"),
    s(AL, "F31:H32", "kosong", "A. Pantau per Lahan › Orang-HOK tercatat; Orang-HOK per 1.000 m² › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-8", [
    s(AL, "C33:E33", "angka", "A. Pantau per Lahan › Rencana kerja belum selesai (baris) › kolom C … kolom E"),
    s(AL, "F33:H33", "kosong", "A. Pantau per Lahan › Rencana kerja belum selesai (baris) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-9", [
    s(AL, "C57:E57", "teks", "C. Realisasi Biaya per Lahan menurut Kategori › Kategori"),
    s(AL, "F57:H67", "kosong", "C. Realisasi Biaya per Lahan menurut Kategori › Kategori … Jumlah per lahan › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "B58:B66", "teks", "C. Realisasi Biaya per Lahan menurut Kategori › Kategori"),
    s(AL, "C58:E67", "angka", "C. Realisasi Biaya per Lahan menurut Kategori › baris 58 … Jumlah per lahan › kolom C … kolom E"),
    s(AL, "I58:J67", "angka", "C. Realisasi Biaya per Lahan menurut Kategori › baris 58 … Jumlah per lahan › Umum (belum dibagi); Lahan belum ditentukan (?)"),
    s(AL, "K58:K66", "teks", "C. Realisasi Biaya per Lahan menurut Kategori › baris 58 … baris 66 › Jenis biaya"),
  ]),
  k("PL-10", [
    s(AL, "C68:E68", "angka", "C. Realisasi Biaya per Lahan menurut Kategori › Per 1.000 m² luas lahan › kolom C … kolom E"),
    s(AL, "F68:H68", "kosong", "C. Realisasi Biaya per Lahan menurut Kategori › Per 1.000 m² luas lahan › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-11", [
    s(AL, "C73:E73", "teks", "D. Biaya Usahatani per Lahan › Komponen"),
    s(AL, "F73:H79", "kosong", "D. Biaya Usahatani per Lahan › Komponen … Jumlah biaya usahatani langsung › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "B74:B78", "teks", "D. Biaya Usahatani per Lahan › Komponen", TAMPILAN),
    s(AL, "C74:E79", "angka", "D. Biaya Usahatani per Lahan › baris 74 … Jumlah biaya usahatani langsung › kolom C … kolom E"),
    s(AL, "I74:I79", "angka", "D. Biaya Usahatani per Lahan › baris 74 … Jumlah biaya usahatani langsung › Umum (belum dibagi)"),
  ]),
  k("PL-12", [
    s(AL, "C80:E80", "angka", "D. Biaya Usahatani per Lahan › Bagian biaya usahatani bersama (Umum × porsi luas) › kolom C … kolom E"),
    s(AL, "F80:H80", "kosong", "D. Biaya Usahatani per Lahan › Bagian biaya usahatani bersama (Umum × porsi luas) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-13", [
    s(AL, "C81:E83", "angka", "D. Biaya Usahatani per Lahan › Total biaya usahatani per lahan … Porsi dari biaya usahatani kebun › kolom C … kolom E"),
    s(AL, "F81:H83", "kosong", "D. Biaya Usahatani per Lahan › Total biaya usahatani per lahan … Porsi dari biaya usahatani kebun › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "K81", "teks", "D. Biaya Usahatani per Lahan › Total biaya usahatani per lahan › Keterangan", TAMPILAN),
  ]),
  k("PL-14", [
    s(AL, "C84:E85", "angka", "D. Biaya Usahatani per Lahan › Biaya umum langsung (operasional, kerugian); Bagian biaya umum bersama (Umum × porsi luas) › kolom C … kolom E"),
    s(AL, "F84:H85", "kosong", "D. Biaya Usahatani per Lahan › Biaya umum langsung (operasional, kerugian); Bagian biaya umum bersama (Umum × porsi luas) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "I84", "angka", "D. Biaya Usahatani per Lahan › Biaya umum langsung (operasional, kerugian) › Umum (belum dibagi)"),
  ]),
  k("PL-15", [
    s(AL, "C86:E86", "angka", "D. Biaya Usahatani per Lahan › Investasi langsung (tanah, sumur, alat) › kolom C … kolom E"),
    s(AL, "F86:H86", "kosong", "D. Biaya Usahatani per Lahan › Investasi langsung (tanah, sumur, alat) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "I86", "angka", "D. Biaya Usahatani per Lahan › Investasi langsung (tanah, sumur, alat) › Umum (belum dibagi)"),
  ]),
  k("PL-16", [
    s(AL, "C91:E91", "teks", "E. Rencana vs Realisasi per Lahan › Indikator"),
    s(AL, "F91:H92", "kosong", "E. Rencana vs Realisasi per Lahan › Indikator; Rencana (tenaga kerja, saprodi, sewa) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "C92:E92", "angka", "E. Rencana vs Realisasi per Lahan › Rencana (tenaga kerja, saprodi, sewa) › kolom C … kolom E"),
    s(AL, "I92", "angka", "E. Rencana vs Realisasi per Lahan › Rencana (tenaga kerja, saprodi, sewa) › Pos tanpa rincian lahan"),
  ]),
  k("PL-17", [
    s(AL, "C93:E93", "angka", "E. Rencana vs Realisasi per Lahan › Pos rencana lahan ini yang masih ? › kolom C … kolom E"),
    s(AL, "F93:H93", "kosong", "E. Rencana vs Realisasi per Lahan › Pos rencana lahan ini yang masih ? › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-18", [
    s(AL, "C94:E96", "angka", "E. Rencana vs Realisasi per Lahan › Realisasi (dari bagian D) … Persen terpakai (biaya usahatani saja) › kolom C … kolom E"),
    s(AL, "F94:H96", "kosong", "E. Rencana vs Realisasi per Lahan › Realisasi (dari bagian D) … Persen terpakai (biaya usahatani saja) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "C98:E98", "angka", "E. Rencana vs Realisasi per Lahan › Rencana per 1.000 m² › kolom C … kolom E"),
    s(AL, "F98:H98", "kosong", "E. Rencana vs Realisasi per Lahan › Rencana per 1.000 m² › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-19", [
    s(AL, "C97:E97", "teks", "E. Rencana vs Realisasi per Lahan › Status › kolom C … kolom E"),
    s(AL, "F97:H97", "kosong", "E. Rencana vs Realisasi per Lahan › Status › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-20", [
    s(AL, "C104:E104", "teks", "F. Kelayakan per Lahan › Indikator"),
    s(AL, "F104:H105", "kosong", "F. Kelayakan per Lahan › Indikator; Rencana biaya musim berjalan › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
    s(AL, "C105:E105", "angka", "F. Kelayakan per Lahan › Rencana biaya musim berjalan › kolom C … kolom E"),
  ]),
  k("PL-21", [
    s(AL, "C106:E106", "angka", "F. Kelayakan per Lahan › Bagian rencana persiapan › kolom C … kolom E"),
    s(AL, "F106:H106", "kosong", "F. Kelayakan per Lahan › Bagian rencana persiapan › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-22", [
    s(AL, "C15", "angka", "Parameter › Jumlah musim penanggung biaya bersama › Nilai"),
    s(AL, "C107:E107", "angka", "F. Kelayakan per Lahan › Bagian sewa lahan › kolom C … kolom E"),
    s(AL, "F107:H107", "kosong", "F. Kelayakan per Lahan › Bagian sewa lahan › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-23", [
    s(AL, "C108:E109", "angka", "F. Kelayakan per Lahan › Estimasi biaya musim; Pos musim ini yang belum dihitung (?) › kolom C … kolom E"),
    s(AL, "F108:H109", "kosong", "F. Kelayakan per Lahan › Estimasi biaya musim; Pos musim ini yang belum dihitung (?) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-24", [
    s(AL, "C110:E111", "angka", "F. Kelayakan per Lahan › Realisasi biaya musim s.d. hari ini; Realisasi terhadap estimasi › kolom C … kolom E"),
    s(AL, "F110:H111", "kosong", "F. Kelayakan per Lahan › Realisasi biaya musim s.d. hari ini; Realisasi terhadap estimasi › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-25", [
    s(AL, "C9", "angka", "Parameter › Produktivitas acuan (ton/ha) › Nilai"),
    s(AL, "C112:E112", "angka", "F. Kelayakan per Lahan › Estimasi hasil panen (kg) › kolom C … kolom E"),
    s(AL, "F112:H112", "kosong", "F. Kelayakan per Lahan › Estimasi hasil panen (kg) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-26", [
    s(AL, "C8", "angka", "Parameter › Harga jual acuan (Rp/kg) › Nilai"),
    s(AL, "C113:E115", "angka", "F. Kelayakan per Lahan › Titik impas pada harga acuan (kg) … Rasio aman (hasil ÷ titik impas) › kolom C … kolom E"),
    s(AL, "F113:H115", "kosong", "F. Kelayakan per Lahan › Titik impas pada harga acuan (kg) … Rasio aman (hasil ÷ titik impas) › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-27", [
    s(AL, "C16", "angka", "Parameter › Harga jual proyeksi (Rp/kg) › Nilai"),
    s(AL, "C116:E119", "angka", "F. Kelayakan per Lahan › Estimasi penerimaan pada harga proyeksi … R/C estimasi › kolom C … kolom E"),
    s(AL, "F116:H119", "kosong", "F. Kelayakan per Lahan › Estimasi penerimaan pada harga proyeksi … R/C estimasi › kolom F (lahan ke-4, kosong) … kolom H (lahan ke-6, kosong)"),
  ]),
  k("PL-28", [
    s(AL, "B126:C126", "teks", "G. Kartu Lahan › Sub kategori biaya usahatani; baris 126 › Rencana"),
    s(AL, "B127:B138", "teks", "G. Kartu Lahan › Sub kategori biaya usahatani"),
    s(AL, "C127:C139", "angka", "G. Kartu Lahan › baris 127 … Jumlah lahan terpilih › Rencana"),
  ]),
  k("PL-29", [
    s(AL, "D126:F139", "angka", "G. Kartu Lahan › baris 126 … Jumlah lahan terpilih › Realisasi langsung … Realisasi total"),
  ]),
  k("PL-30", [
    s(AL, "G126:H126", "kosong", "G. Kartu Lahan › baris 126 › Selisih; Terpakai"),
    s(AL, "I126:I138", "teks", "G. Kartu Lahan › baris 126 … baris 138 › Status"),
    s(AL, "G127:H130", "angka", "G. Kartu Lahan › baris 127 … baris 130 › Selisih; Terpakai"),
    s(AL, "G131:G132", "angka", "G. Kartu Lahan › baris 131; baris 132 › Selisih"),
    s(AL, "H131:H132", "kosong", "G. Kartu Lahan › baris 131; baris 132 › Terpakai"),
    s(AL, "G133:H136", "angka", "G. Kartu Lahan › baris 133 … baris 136 › Selisih; Terpakai"),
    s(AL, "G137", "angka", "G. Kartu Lahan › baris 137 › Selisih"),
    s(AL, "H137", "kosong", "G. Kartu Lahan › baris 137 › Terpakai"),
    s(AL, "G138:H139", "angka", "G. Kartu Lahan › baris 138; Jumlah lahan terpilih › Selisih; Terpakai"),
    s(AL, "I139", "teks", "G. Kartu Lahan › Jumlah lahan terpilih › Status", TAMPILAN),
  ]),
  k("PL-31", [
    s(AL, "J139", "teks", "G. Kartu Lahan › Jumlah lahan terpilih › Kontrol"),
  ]),
  k("TL-6", [
    s(D, "B152", "teks", "Jadwal Kegiatan 14 Hari › baris 1 › Tanggal"),
    s(D, "C152:D152", "kosong", "Jadwal Kegiatan 14 Hari › baris 1 › Lahan; HST"),
    s(D, "E152", "teks", "Jadwal Kegiatan 14 Hari › baris 1 › Kegiatan"),
    s(D, "H152:H163", "kosong", "Jadwal Kegiatan 14 Hari › baris 1 … baris 12 › Bahan"),
    s(D, "J152:M163", "kosong", "Jadwal Kegiatan 14 Hari › baris 1 … baris 12 › Jumlah … Jenis kerja"),
    s(D, "B153:E163", "kosong", "Jadwal Kegiatan 14 Hari › baris 2 … baris 12 › Tanggal … Kegiatan"),
  ]),
  k("TL-7", [
    s(D, "B167:B179", "teks", "Daftar Belanja Bahan (14 Hari) › Bahan"),
    s(D, "D167:D179", "teks", "Daftar Belanja Bahan (14 Hari) › baris 167 … baris 179 › Satuan"),
    s(D, "E167:E179", "angka", "Daftar Belanja Bahan (14 Hari) › baris 167 … baris 179 › Butuh"),
    s(D, "B180", "kosong", "Daftar Belanja Bahan (14 Hari) › Bahan"),
    s(D, "D180:E180", "kosong", "Daftar Belanja Bahan (14 Hari) › Satuan; Butuh"),
  ]),
  k("TL-8", [
    s(D, "G167:G179", "angka", "Daftar Belanja Bahan (14 Hari) › baris 167 … baris 179 › Kurang"),
    s(D, "G180", "kosong", "Daftar Belanja Bahan (14 Hari) › Kurang"),
  ]),
  k("AK-1", [
    s(D, "B53:B60", "tanggal", "Arus Kas Mingguan › Minggu mulai"),
  ]),
  k("AK-2", [
    s(D, "D53:F60", "angka", "Arus Kas Mingguan › baris 53 … baris 60 › Keluar … Kumulatif"),
  ]),
  k("AK-3", [
    s(D, "H195:H197", "teks", "Riwayat Harga Jual › Musim"),
    s(D, "I195:I197", "angka", "Riwayat Harga Jual › baris 195 … baris 197 › Berat (kg)"),
    s(D, "J195:M197", "teks", "Riwayat Harga Jual › baris 195 … baris 197 › Rata-rata … Bersih/kg", TAMPILAN),
    s(D, "H198", "teks", "Riwayat Harga Jual › catatan di bawah tabel", TAMPILAN),
  ]),
  k("KA-1", [
    s(D, "B6", "angka", "Kartu angka › DANA TERTANAM (nilai)"),
    s(D, "B7", "teks", "Kartu angka › DANA TERTANAM (keterangan)"),
  ]),
  k("KA-2", [
    s(D, "E6", "angka", "Kartu angka › NILAI ASET (NERACA) (nilai)"),
    s(D, "E7", "teks", "Kartu angka › NILAI ASET (NERACA) (keterangan)", TAMPILAN),
  ]),
  k("KA-3", [
    s(D, "H6", "angka", "Kartu angka › BIAYA USAHATANI (nilai)"),
    s(D, "H7", "teks", "Kartu angka › BIAYA USAHATANI (keterangan)", TAMPILAN),
  ]),
  k("KA-4", [
    s(D, "K6", "angka", "Kartu angka › BIAYA UMUM (nilai)"),
    s(D, "K7", "teks", "Kartu angka › BIAYA UMUM (keterangan)"),
  ]),
  k("KA-5", [
    s(D, "B10", "angka", "Kartu angka › HUTANG TERSISA (nilai)"),
    s(D, "B11", "teks", "Kartu angka › HUTANG TERSISA (keterangan)", TAMPILAN),
  ]),
  k("KA-6", [
    s(D, "E10", "angka", "Kartu angka › SISA DANA OPERASIONAL (nilai)"),
    s(D, "E11", "teks", "Kartu angka › SISA DANA OPERASIONAL (keterangan)", TAMPILAN),
  ]),
  k("KA-7", [
    s(D, "H10", "angka", "Kartu angka › PIUTANG PENGELOLA (nilai)"),
    s(D, "H11", "teks", "Kartu angka › PIUTANG PENGELOLA (keterangan)"),
  ]),
  k("KA-8", [
    s(D, "K10", "angka", "Kartu angka › PERKIRAAN UPAH BELUM DICATAT (nilai)"),
    s(D, "K11", "teks", "Kartu angka › PERKIRAAN UPAH BELUM DICATAT (keterangan)", TAMPILAN),
  ]),
  k("SR", [
    s(D, "B4", "teks", "Judul › ringkasan sorotan (banyaknya KRITIS dan PERHATIAN)", TAMPILAN),
  ]),
  k("SR-1", [
    s(D, "B15", "teks", "Sorotan & Peringatan › Hutang jatuh tempo terdekat › Status", TAMPILAN),
    s(D, "G15", "angka", "Sorotan & Peringatan › Hutang jatuh tempo terdekat › Nilai"),
    s(D, "I15:J15", "teks", "Sorotan & Peringatan › Hutang jatuh tempo terdekat › Pendukung; Keterangan", TAMPILAN),
  ]),
  k("SR-2", [
    s(D, "B16", "teks", "Sorotan & Peringatan › Sisa dana operasional di Pengelola › Status", TAMPILAN),
    s(D, "G16", "angka", "Sorotan & Peringatan › Sisa dana operasional di Pengelola › Nilai"),
    s(D, "I16", "angka", "Sorotan & Peringatan › Sisa dana operasional di Pengelola › Pendukung"),
    s(D, "J16", "teks", "Sorotan & Peringatan › Sisa dana operasional di Pengelola › Keterangan", TAMPILAN),
  ]),
  k("SR-3", [
    s(D, "B17", "teks", "Sorotan & Peringatan › Kerja lapangan yang belum ada catatan upahnya › Status", TAMPILAN),
    s(D, "G17", "angka", "Sorotan & Peringatan › Kerja lapangan yang belum ada catatan upahnya › Nilai"),
    s(D, "I17", "angka", "Sorotan & Peringatan › Kerja lapangan yang belum ada catatan upahnya › Pendukung"),
    s(D, "J17", "teks", "Sorotan & Peringatan › Kerja lapangan yang belum ada catatan upahnya › Keterangan", TAMPILAN),
  ]),
  k("SR-4", [
    s(D, "B18", "teks", "Sorotan & Peringatan › Kasbon upah pekerja belum lunas › Status"),
    s(D, "G18", "angka", "Sorotan & Peringatan › Kasbon upah pekerja belum lunas › Nilai"),
    s(D, "I18", "angka", "Sorotan & Peringatan › Kasbon upah pekerja belum lunas › Pendukung"),
    s(D, "J18", "teks", "Sorotan & Peringatan › Kasbon upah pekerja belum lunas › Keterangan", TAMPILAN),
  ]),
  k("SR-5", [
    s(D, "B19", "teks", "Sorotan & Peringatan › Realisasi dibanding rencana anggaran › Status"),
    s(D, "G19", "angka", "Sorotan & Peringatan › Realisasi dibanding rencana anggaran › Nilai"),
    s(D, "I19", "angka", "Sorotan & Peringatan › Realisasi dibanding rencana anggaran › Pendukung"),
    s(D, "J19", "teks", "Sorotan & Peringatan › Realisasi dibanding rencana anggaran › Keterangan", TAMPILAN),
  ]),
  k("SR-6", [
    s(D, "B20", "teks", "Sorotan & Peringatan › Stok saprodi menipis atau minus › Status", TAMPILAN),
    s(D, "G20", "angka", "Sorotan & Peringatan › Stok saprodi menipis atau minus › Nilai"),
    s(D, "I20", "angka", "Sorotan & Peringatan › Stok saprodi menipis atau minus › Pendukung"),
    s(D, "J20", "teks", "Sorotan & Peringatan › Stok saprodi menipis atau minus › Keterangan", TAMPILAN),
  ]),
  k("SR-7", [
    s(D, "B21", "teks", "Sorotan & Peringatan › Lahan aktif tanpa tanggal tanam › Status"),
    s(D, "G21", "angka", "Sorotan & Peringatan › Lahan aktif tanpa tanggal tanam › Nilai"),
    s(D, "I21", "angka", "Sorotan & Peringatan › Lahan aktif tanpa tanggal tanam › Pendukung"),
    s(D, "J21", "teks", "Sorotan & Peringatan › Lahan aktif tanpa tanggal tanam › Keterangan", TAMPILAN),
  ]),
  k("SR-8", [
    s(D, "B22", "teks", "Sorotan & Peringatan › Update harian terakhir › Status"),
    s(D, "G22", "angka", "Sorotan & Peringatan › Update harian terakhir › Nilai"),
    s(D, "I22", "tanggal", "Sorotan & Peringatan › Update harian terakhir › Pendukung"),
    s(D, "J22", "teks", "Sorotan & Peringatan › Update harian terakhir › Keterangan", TAMPILAN),
  ]),
  k("SR-9", [
    s(D, "B23", "teks", "Sorotan & Peringatan › Dana yang perlu disiapkan Pemodal › Status"),
    s(D, "G23", "angka", "Sorotan & Peringatan › Dana yang perlu disiapkan Pemodal › Nilai"),
    s(D, "I23", "angka", "Sorotan & Peringatan › Dana yang perlu disiapkan Pemodal › Pendukung"),
    s(D, "J23", "teks", "Sorotan & Peringatan › Dana yang perlu disiapkan Pemodal › Keterangan", TAMPILAN),
  ]),
  k("SR-10", [
    s(D, "B24", "teks", "Sorotan & Peringatan › Kualitas data › Status", TAMPILAN),
    s(D, "G24", "angka", "Sorotan & Peringatan › Kualitas data › Nilai"),
    s(D, "I24", "angka", "Sorotan & Peringatan › Kualitas data › Pendukung"),
    s(D, "J24", "teks", "Sorotan & Peringatan › Kualitas data › Keterangan", TAMPILAN),
  ]),
  k("KD-1", [
    s(D, "G95", "teks", "Kontrol Data › Total Transaksi = total per Jenis"),
  ]),
  k("KD-2", [
    s(D, "G96", "teks", "Kontrol Data › Total Transaksi = total per Kategori"),
  ]),
  k("KD-3", [
    s(D, "G97", "teks", "Kontrol Data › Total Transaksi = total per Lahan"),
    s(AL, "C69", "teks", "C. Realisasi Biaya per Lahan menurut Kategori › Kontrol: jumlah baris ini sama dengan seluruh Transaksi", TAMPILAN),
  ]),
  k("KD-4", [
    s(D, "G98", "teks", "Kontrol Data › Biaya Usahatani terbebankan ke musim", TAMPILAN),
  ]),
  k("KD-5", [
    s(D, "G99", "teks", "Kontrol Data › Neraca seimbang", TAMPILAN),
  ]),
  k("KD-6", [
    s(D, "G100", "teks", "Kontrol Data › Semua transaksi punya Sub Kategori"),
  ]),
  k("KD-7", [
    s(D, "G101", "teks", "Kontrol Data › Sub Kategori sesuai Kategori"),
  ]),
  k("KD-8", [
    s(D, "G102", "teks", "Kontrol Data › Musim selesai sudah ada hasil panen"),
  ]),
  k("KD-9", [
    s(D, "G103", "teks", "Kontrol Data › Tidak ada No. Bukti ganda"),
  ]),
  k("KD-10", [
    s(D, "G104", "teks", "Kontrol Data › Total rencana = jumlah per Kategori"),
  ]),
];

/** Sel berkelas "nilai"/"teks" yang tidak sesuai aturan mana pun: judul tab dan keterangan tetap. */
export const SEL_TANPA_ATURAN: readonly EntriSel[] = [
  s(D, "B3", "teks", "Judul › baris judul (data s.d. dan tanggal dibuka)", TAMPILAN),
  s(D, "B108", "teks", "Proyeksi Laba Musim Berjalan › judul (nama musim berjalan)", TAMPILAN),
  s(AL, "B3", "teks", "Judul › baris judul (musim berjalan dan tanggal dibuka)", TAMPILAN),
  s(AL, "D10", "teks", "Parameter › Umur panen awal (HST) › Keterangan", TAMPILAN),
  s(NS, "A2", "teks", "Judul › baris judul (posisi per tanggal)", TAMPILAN),
];

/** Sel pembantu (kolom tersembunyi, urutan, pilihan) dan grafik batang teks: tidak dibandingkan. */
export const SEL_DIKECUALIKAN: readonly SelDikecualikan[] = [
  { tab: D, rentang: "G42:G46", alasan: "bar", bagian: "Ke Mana Uang Mengalir (per Jenis)" },
  { tab: D, rentang: "G53:G60", alasan: "bar", bagian: "Arus Kas Mingguan" },
  { tab: D, rentang: "L55:L56", alasan: "bar", bagian: "Dana Operasional Pengelola" },
  { tab: D, rentang: "M128:M136", alasan: "bar", bagian: "Tenaga Kerja per Kegiatan" },
  { tab: D, rentang: "P152:P163", alasan: "bantu", bagian: "Jadwal Kegiatan 14 Hari" },
  { tab: AL, rentang: "M10:M11", alasan: "bantu", bagian: "Parameter (umur panen, PL-3)" },
  { tab: AL, rentang: "M123", alasan: "bantu", bagian: "G. Kartu Lahan (lahan terpilih)" },
  { tab: AVR, rentang: "I13:I14", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I16:I22", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I24:I28", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I30:I33", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I35:I36", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I38", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I40:I46", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I48", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
  { tab: AVR, rentang: "I50:I54", alasan: "bantu", bagian: "Per Kategori dan Sub Kategori (urutan AG-8)" },
];

// ---------------------------------------------------------------------------
// Penjabaran dan pembandingan
// ---------------------------------------------------------------------------

/** Satu sel oracle yang sudah dijabarkan dari rentangnya. */
export type SelPeta = {
  kode: string;
  tab: TabAcuan;
  sel: string;
  jenis: JenisSel;
  label: string;
  tampilan: boolean;
  /** Toleransi mutlak untuk jenis "angka"; null untuk jenis lain (sama persis). */
  toleransi: number | null;
};

/** Semua sel peta, satu baris per (kode, sel). */
export function uraiPeta(peta: readonly KelompokPeta[] = PETA_SEL): SelPeta[] {
  const hasil: SelPeta[] = [];
  for (const kel of peta) {
    for (const e of kel.sel) {
      for (const sel of uraiRentang(e.rentang)) {
        hasil.push({
          kode: kel.kode,
          tab: e.tab,
          sel,
          jenis: e.jenis,
          label: e.label,
          tampilan: e.tampilan,
          toleransi: e.jenis === "angka" ? TOLERANSI_ANGKA : null,
        });
      }
    }
  }
  return hasil;
}

/** Jenis peta dari nilai sel workbook; "lain" untuk logika dan galat (tidak dipakai di oracle). */
export function jenisNilai(n: NilaiSel): JenisSel | "lain" {
  switch (n.t) {
    case "angka":
    case "teks":
    case "tanggal":
    case "kosong":
      return n.t;
    default:
      return "lain";
  }
}

/** Membandingkan nilai acuan dengan nilai mesin menurut jenis dan toleransi sel. */
export function samaDenganAcuan(acuan: NilaiSel, mesin: NilaiSel, sel: Pick<SelPeta, "toleransi">): boolean {
  if (acuan.t !== mesin.t) return false;
  if (acuan.t === "kosong") return true;
  if (acuan.t === "angka" && mesin.t === "angka") return Math.abs(acuan.v - mesin.v) <= (sel.toleransi ?? 0);
  return "v" in mesin && acuan.v === mesin.v;
}
