/**
 * Teks umum layar (rancangan Tahap 3 §3.1, D-10; kritik cocok S-6). Aman untuk komponen klien: murni, tanpa basis
 * data, tanpa `server-only`, dan tidak mengimpor lapisan akses (K-8).
 *
 * - `teksCukupHari`: satu-satunya pembulat "cukup ±N hari" (KA-6, SR-2, Hari ini, Buku › Dana). ROUND Excel lewat
 *   `bulat` (setengah menjauhi nol; ATURAN §16.1 KA-6, DO-8 dibulatkan): 4,43 → 4; 4,5 → 5.
 * - `teksPersen`: TEXT(x;"0%") Excel lewat `bulat`, sehingga 0,285 → 29% (Math.round memberi 28).
 * - `tanggalPendek`: "2 Des 2026".
 * - `hariLalu`: hari dari tanggal itu sampai hariIni.
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import { bulat, selisihHari } from "@/inti/hitung/bantu";
import { formatAngka } from "@/inti/angka";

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
