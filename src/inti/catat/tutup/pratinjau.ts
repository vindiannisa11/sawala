/**
 * Pratinjau tutup buku (rancangan Tahap 4 D-9, D-10; kritik akuntansi W-2, S-6; kritik ux W-3).
 *
 * Satu fungsi murni yang dipakai halaman Laporan › Tutup buku (lewat pemuat slice P) dan perintah `tutupBukuMusim`
 * (slice K, di dalam `tkx` atas `A.muatDataHitung(tkx)`). Pada data yang sama keduanya memberi sidik yang sama.
 *
 * Langkah: konteks Sawala dari `data` (HasilHitungUsaha tidak diperluas, D-10) → `hitungIntiDariKonteks` → P-5 lebih
 * dulu, sehingga `susunTutupBuku` tidak pernah melempar galat → susun → pemeriksaan lengkap (dengan cakupan hasil
 * susun) → sidik.
 *
 * Angka yang boleh ditampilkan sebagai "angka yang akan disimpan" dan konfirmasinya HANYA `hasil.angka` (yang di-sidik),
 * bukan angka hidup musim terbuka (kritik akuntansi W-2): BH-2, LB-8, dan BH-7 bergantung pada T.
 *
 * Hanya server (lewat `sidik.ts`, `node:crypto`).
 */
import type { DataHitung, HasilSusunTutupBuku, Id, Tanggal } from "@/inti/hitung/jenis";
import { buatKonteksHitung } from "@/inti/hitung/indeks";
import { hitungIntiDariKonteks } from "@/inti/hitung/mesin";
import { susunTutupBuku } from "@/inti/hitung/bagi-hasil";
import { batasTanggalTutup, kunciLain, periksaTutup, tanggalTutupSah, unitDicakupTutup, wajibLulus, type ButirPeriksa } from "./periksa";
import { sidikTutup } from "./sidik";

export type MasukanPratinjau = {
  data: DataHitung;
  hariIni: Tanggal;
  siklus_id: Id;
  /** Tanggal tutup T. */
  tanggal: Tanggal;
  /** Id transaksi yang belum diperiksa (S-2); lihat MasukanPeriksa. */
  belum_diperiksa?: readonly Id[];
};

/**
 * Banyaknya baris yang BARU terkunci bila musim ditutup (kritik ux W-3; temuan walkthrough W-2: baris yang sudah terkunci
 * tutup buku berlaku lain, `kunciLain`, tidak dihitung lagi walau tercantum di transaksi_dicakup). Hanya bila `hasil.boleh`.
 */
export type KunciTutup = {
  /**
   * Transaksi bermusim ini ∪ transaksi_dicakup, TANPA baris biaya umum dan kasbon pribadi yang dicakup (keduanya dihitung
   * di ruasnya sendiri). Ketiganya saling lepas: transaksi + biaya_umum + kasbon_pribadi = banyaknya baris yang terkunci.
   */
  transaksi: number;
  /** Bagian transaksi_dicakup yang berjenis Biaya Umum (LB-8). */
  biaya_umum: number;
  /** Bagian transaksi_dicakup yang berjenis Piutang Pengelola (kasbon pribadi, BH-7). */
  kasbon_pribadi: number;
  /** Kegiatan bertanggal di [tanggal buka, T] yang ikut terkunci (= I-2; per lahan bila `unit_dicakup` ada, D-28). */
  kegiatan: number;
  /** Penjualan musim ini. */
  penjualan: number;
};

export type HasilPratinjau = {
  periksa: ButirPeriksa[];
  /** Semua butir wajib lulus dan susun boleh. */
  boleh: boolean;
  /** null bila P-5 gagal (tanggal tidak sah) atau musim tidak dikenal. */
  hasil: HasilSusunTutupBuku | null;
  /** null bila tidak boleh. */
  sidik: string | null;
  /** Batas isian tanggal (D-12). */
  batas: { min: Tanggal | null; max: Tanggal };
  kunci: KunciTutup | null;
  /**
   * Himpunan lahan yang akan dikunci (`unitDicakupTutup`; rancangan Tahap 6 D-28, kritik benar BB-6): null = kunci
   * kegiatan menurut tanggal saja. Ikut sidik bila tidak null; perintah menyimpannya ke `tutup_buku.unit_dicakup`.
   */
  unit_dicakup: Id[] | null;
};

export function pratinjauTutup(m: MasukanPratinjau): HasilPratinjau {
  const k = buatKonteksHitung(m.data, { hariIni: m.hariIni, setia: false });
  const inti = hitungIntiDariKonteks(k);
  const T = m.tanggal;
  const s = k.ix.siklus.get(m.siklus_id);

  // P-5 lebih dulu (kritik akuntansi S-6): susunTutupBuku melempar galat untuk T sebelum tutup terakhir.
  const hasil = s && tanggalTutupSah(k, m.siklus_id, T) ? susunTutupBuku(k, inti, m.siklus_id, T) : null;
  const periksa = periksaTutup(k, inti, m.siklus_id, T, { susun: hasil, belum_diperiksa: m.belum_diperiksa });
  const boleh = wajibLulus(periksa) && hasil?.boleh === true;

  let kunci: KunciTutup | null = null;
  if (hasil?.boleh) {
    // Temuan walkthrough W-2: transaksi_dicakup kumulatif; hanya baris yang BARU terkunci oleh tutup ini yang dihitung.
    const lain = kunciLain(m.data, m.siklus_id);
    const dicakup = new Set(hasil.transaksi_dicakup);
    const tx = k.ix.transaksi.filter((t) => !lain.transaksi(t));
    const i2 = periksa.find((b) => b.kode === "I-2");
    const umum = (t: (typeof tx)[number]) => dicakup.has(t.id) && t.jenis === "biaya_umum";
    const kasbon = (t: (typeof tx)[number]) => dicakup.has(t.id) && t.jenis === "piutang_pengelola";
    kunci = {
      // Saling lepas (tidak dihitung dua kali di lembar konfirmasi).
      transaksi: tx.filter((t) => (t.siklus_id === m.siklus_id || dicakup.has(t.id)) && !umum(t) && !kasbon(t)).length,
      biaya_umum: tx.filter(umum).length,
      kasbon_pribadi: tx.filter(kasbon).length,
      kegiatan: i2?.banyak ?? 0,
      penjualan: k.ix.penjualan.filter((p) => p.siklus_id === m.siklus_id).length,
    };
  }

  const unit_dicakup = unitDicakupTutup(m.data, m.siklus_id);
  return {
    periksa,
    boleh,
    hasil,
    sidik: boleh && hasil?.boleh ? sidikTutup(hasil.angka, hasil.transaksi_dicakup, T, unit_dicakup) : null,
    batas: batasTanggalTutup(k, m.siklus_id),
    kunci,
    unit_dicakup,
  };
}
