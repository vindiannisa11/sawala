/**
 * Teks umum layar (rancangan Tahap 3 §3.1, D-10; kritik cocok S-6). Aman untuk komponen klien: murni, tanpa basis
 * data, tanpa `server-only`, dan tidak mengimpor lapisan akses (K-8).
 *
 * - `teksCukupHari`: satu-satunya pembulat "cukup ±N hari" (KA-6, SR-2, Hari ini, Buku › Dana). ROUND Excel lewat
 *   `bulat` (setengah menjauhi nol; ATURAN §16.1 KA-6, DO-8 dibulatkan): 4,43 → 4; 4,5 → 5.
 * - `teksPersen`: TEXT(x;"0%") Excel lewat `bulat`, sehingga 0,285 → 29% (Math.round memberi 28).
 * - `tanggalPendek`: "2 Des 2026".
 * - `hariLalu`: hari dari tanggal itu sampai hariIni.
 * - `angkaBertanda`, `rupiahBertanda`: tanda minus tipografis (−), dipakai bersama Dashboard dan Laporan
 *   (rancangan Tahap 4, kritik ux W-4).
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import { bulat, selisihHari } from "@/inti/hitung/bantu";
import { formatAngka, formatRupiah } from "@/inti/angka";

/** Angka dengan tanda minus tipografis (−3,5), bukan tanda hubung. */
export function angkaBertanda(n: number): string {
  return n < 0 ? `−${formatAngka(-n)}` : formatAngka(n);
}

/**
 * Rupiah dengan tanda minus tipografis: −Rp 300.000, bukan -Rp 300.000. Dibulatkan ke rupiah seperti `formatRupiah`
 * (kritik ux W-4); nilai yang membulat ke 0 ditulis "Rp 0", bukan "−Rp 0".
 */
export function rupiahBertanda(n: number): string {
  if (!Number.isFinite(n)) return formatRupiah(n);
  const r = Math.round(n);
  return r < 0 ? `−${formatRupiah(-r)}` : formatRupiah(r === 0 ? 0 : r);
}

/** "4" dari DO-8 = 4,43; null bila laju belanja 0 (pemanggil memakai kalimat "muncul sesudah ada belanja/kiriman"). */
export function teksCukupHari(cukup_hari: number, laju_per_hari: number): string | null {
  if (!(laju_per_hari > 0) || !Number.isFinite(cukup_hari)) return null;
  return formatAngka(bulat(cukup_hari), 0);
}

/** Pecahan → persen bulat Excel: 0,9302 → "93%", 0,285 → "29%". */
export function teksPersen(p: number): string {
  if (!Number.isFinite(p)) return "—";
  return `${formatAngka(bulat(p * 100), 0)}%`;
}

/** `teksPersen` dengan tanda minus tipografis (−25%), seperti `rupiahBertanda` (temuan walkthrough S-1). */
export function persenBertanda(p: number): string {
  if (!Number.isFinite(p)) return "—";
  const t = teksPersen(p);
  if (!t.startsWith("-")) return t;
  // Negatif kecil yang dibulatkan menjadi 0 tidak bertanda ("0%", bukan "−0%").
  return t === "-0%" ? "0%" : `−${t.slice(1)}`;
}

/**
 * Nama musim di dalam kalimat tanpa kata ganda (temuan walkthrough W-1). Nama yang sudah diawali kata "musim" (diikuti
 * bukan huruf: spasi, angka, tanda baca, atau akhir teks) dipakai apa adanya ("Musim 3", "Musim3", "Musim-3", "musim
 * ini"); nama lain, termasuk "Musiman 1", diberi kata "musim" di depannya ("Kemarau 2026" → "musim Kemarau 2026").
 * `awalKalimat`: huruf pertama kapital ("Musim Kemarau 2026", "Musim ini").
 */
export function frasaMusim(nama: string, awalKalimat = false): string {
  const n = nama.trim();
  const frasa = /^musim(?![a-z])/i.test(n) ? n : n ? `musim ${n}` : "musim";
  return awalKalimat ? frasa.charAt(0).toUpperCase() + frasa.slice(1) : frasa;
}

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** '2026-12-02' → '2 Des 2026'; teks yang bukan tanggal dikembalikan apa adanya. */
export function tanggalPendek(t: Tanggal): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return t;
  const bulan = BULAN[Number(m[2]) - 1];
  return bulan ? `${Number(m[3])} ${bulan} ${m[1]}` : t;
}

/** Banyaknya hari dari `t` sampai `hariIni` (0 = hari ini; negatif bila `t` sesudah hariIni). */
export function hariLalu(t: Tanggal, hariIni: Tanggal): number {
  return selisihHari(t, hariIni);
}
