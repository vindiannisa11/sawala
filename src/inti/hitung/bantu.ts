/**
 * Alat bantu murni mesin hitung: penjumlahan, pembagian aman (ATURAN §0), pembulatan Excel, tanggal berupa teks,
 * minggu Senin (AK-1), dan pencocokan teks yang hanya dipakai mode setia.
 *
 * Tidak ada jam sistem di sini: semua tanggal datang dari data atau dari opsi.hariIni.
 */
import type { Tanggal } from "./jenis";

// ---------------------------------------------------------------------------
// Angka
// ---------------------------------------------------------------------------

/** Nilai kosong (belum diketahui) dihitung 0 (ATURAN §0). */
export function nol(x: number | null | undefined): number {
  return x == null || Number.isNaN(x) ? 0 : x;
}

/** Σ larik angka; nilai kosong dihitung 0. Dijumlah berurutan, seperti SUM Excel. */
export function jumlah(xs: readonly (number | null | undefined)[]): number {
  let s = 0;
  for (const x of xs) s += nol(x);
  return s;
}

/** Σ f(x) untuk tiap x; hasil kosong dihitung 0. */
export function jumlahDari<T>(xs: readonly T[], f: (x: T) => number | null | undefined): number {
  let s = 0;
  for (const x of xs) s += nol(f(x));
  return s;
}

/** a ÷ b; null bila b = 0 atau salah satunya kosong (aturan "kosong bila penyebut 0"). */
export function bagiAman(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || b === 0) return null;
  return a / b;
}

/** a ÷ b; 0 bila b = 0 atau salah satunya kosong (aturan "0 bila penyebut 0"). */
export function bagiAtauNol(a: number | null | undefined, b: number | null | undefined): number {
  return bagiAman(a, b) ?? 0;
}

/**
 * Presisi Excel: 15 angka bermakna. Menghapus galat biner di luar angka ke-15 (2.675 × 100 = 267.49999999999997 menjadi
 * 267.5; 1,1 × 3.000 = 3300.0000000000005 menjadi 3300) tanpa menggeser nilai yang memang berbeda di angka ke-15.
 */
export function rapikan(x: number): number {
  return Number.isFinite(x) && x !== 0 ? Number(x.toPrecision(15)) : x;
}

/**
 * a − b dengan pembatalan ala Excel: bila selisihnya hanya galat biner dibanding besar kedua operand
 * (|a − b| ≤ 1e-14 × maks(|a|, |b|)), hasilnya 0. Misalnya 0,3 − (0,1 + 0,2) = 0, bukan −5,6e-17.
 */
export function kurangi(a: number, b: number): number {
  const r = a - b;
  return Math.abs(r) <= 1e-14 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : r;
}

/** ROUND Excel: setengah menjauhi nol, dengan `d` angka desimal; nilai dirapikan ke 15 angka bermakna dahulu. */
export function bulat(x: number, d = 0): number {
  const f = 10 ** d;
  const v = rapikan(Math.abs(x) * f);
  return (Math.sign(x) * Math.round(v)) / f;
}

/** ROUNDUP Excel ke bilangan bulat (menjauhi nol), sesudah dirapikan ke 15 angka bermakna (12.000000000000002 = 12). */
export function bulatAtas(x: number): number {
  const v = rapikan(Math.abs(x));
  return x >= 0 ? Math.ceil(v) : -Math.ceil(v);
}

/** Selisih kurang dari toleransi (dipakai kontrol "selisih kurang dari 1"). */
export function hampirSama(a: number, b: number, toleransi = 1): boolean {
  return Math.abs(a - b) < toleransi;
}

// ---------------------------------------------------------------------------
// Tanggal 'YYYY-MM-DD' (kalender, tanpa zona waktu)
// ---------------------------------------------------------------------------

const MS_HARI = 86_400_000;

/** Nomor hari sejak 1970-01-01 untuk tanggal kalender. */
export function nomorHari(t: Tanggal): number {
  const [y, m, d] = t.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_HARI);
}

export function dariNomorHari(n: number): Tanggal {
  return new Date(n * MS_HARI).toISOString().slice(0, 10);
}

/** b − a dalam hari (positif bila b sesudah a). */
export function selisihHari(a: Tanggal, b: Tanggal): number {
  return nomorHari(b) - nomorHari(a);
}

export function tambahHari(t: Tanggal, n: number): Tanggal {
  return dariNomorHari(nomorHari(t) + n);
}

/** Senin awal minggu yang memuat t (minggu dimulai Senin, AK-1). */
export function seninDari(t: Tanggal): Tanggal {
  const n = nomorHari(t);
  // 1970-01-01 adalah Kamis: (n + 3) mod 7 = 0 untuk Senin.
  const hariKe = (((n + 3) % 7) + 7) % 7;
  return dariNomorHari(n - hariKe);
}

/** Pembanding tanggal untuk sort (teks ISO bisa dibandingkan langsung). */
export function bandingTanggal(a: Tanggal, b: Tanggal): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function tanggalTerkecil(xs: readonly (Tanggal | null | undefined)[]): Tanggal | null {
  let m: Tanggal | null = null;
  for (const x of xs) if (x && (m === null || x < m)) m = x;
  return m;
}

export function tanggalTerbesar(xs: readonly (Tanggal | null | undefined)[]): Tanggal | null {
  let m: Tanggal | null = null;
  for (const x of xs) if (x && (m === null || x > m)) m = x;
  return m;
}

/** Banyaknya minggu arus kas Excel (Dashboard B53:B60, B184:B191, B195:B202). */
export const MINGGU_EXCEL = 8;

/**
 * AK-1: daftar Senin awal minggu. Minggu pertama memuat tanggal paling awal (transaksi paling awal).
 * - Mode setia: tepat 8 minggu, seperti Excel.
 * - Sawala: sampai minggu yang memuat tanggal terakhir, yaitu yang terbesar antara hariIni dan tanggal data terakhir.
 * Kosong bila belum ada tanggal awal.
 */
export function daftarMinggu(awal: Tanggal | null, akhir: Tanggal | null, hariIni: Tanggal, setia: boolean): Tanggal[] {
  if (!awal) return [];
  const mulai = seninDari(awal);
  const hasil: Tanggal[] = [];
  if (setia) {
    for (let i = 0; i < MINGGU_EXCEL; i++) hasil.push(tambahHari(mulai, 7 * i));
    return hasil;
  }
  const batas = seninDari(akhir && akhir > hariIni ? akhir : hariIni);
  for (let s = mulai; s <= batas; s = tambahHari(s, 7)) hasil.push(s);
  return hasil;
}

/**
 * Mengelompokkan baris ke minggu AK-1 sekali jalan (O(baris + minggu)), bukan menyaring ulang per minggu.
 * Hasil[i] = baris yang tanggalnya di minggu senin[i], urutan larik asal dipertahankan (urutan penjumlahan tetap).
 */
export function kelompokMinggu<T>(senin: readonly Tanggal[], xs: readonly T[], tanggal: (x: T) => Tanggal): T[][] {
  const hasil: T[][] = senin.map(() => []);
  if (senin.length === 0) return hasil;
  const awal = nomorHari(senin[0]);
  for (const x of xs) {
    const i = Math.floor((nomorHari(tanggal(x)) - awal) / 7);
    if (i >= 0 && i < hasil.length && dalamMinggu(tanggal(x), senin[i])) hasil[i].push(x);
  }
  return hasil;
}

/** Apakah t berada di minggu yang dimulai Senin `senin`. */
export function dalamMinggu(t: Tanggal, senin: Tanggal): boolean {
  const d = selisihHari(senin, t);
  return d >= 0 && d < 7;
}

// ---------------------------------------------------------------------------
// Teks: HANYA untuk mode setia (ATURAN §0: Excel tidak membedakan huruf besar dan kecil)
// ---------------------------------------------------------------------------

function baku(s: string | null | undefined): string {
  return (s ?? "").trim().toLocaleLowerCase("id-ID");
}

/**
 * Persamaan teks ala SUMIFS/MATCH Excel: tanpa membedakan huruf besar-kecil, spasi tepi diabaikan.
 * Hanya dipakai mode setia (HT-1 Pihak = Dibayar ke). Di Sawala rujukan lewat id.
 */
export function samaTeksSetia(a: string | null | undefined, b: string | null | undefined): boolean {
  return baku(a) === baku(b);
}

/** Pola `*kata*` Excel: teks memuat kata, tanpa membedakan huruf besar-kecil. Hanya mode setia (HT-6). */
export function memuatTeksSetia(teks: string | null | undefined, kata: string): boolean {
  return baku(teks).includes(baku(kata));
}

// ---------------------------------------------------------------------------
// Larik
// ---------------------------------------------------------------------------

/** Sort stabil yang tidak mengubah larik asal. */
export function urutkan<T>(xs: readonly T[], banding: (a: T, b: T) => number): T[] {
  return xs
    .map((x, i) => [x, i] as const)
    .sort((a, b) => banding(a[0], b[0]) || a[1] - b[1])
    .map(([x]) => x);
}

/** Mengelompokkan menurut kunci; urutan kemunculan dipertahankan. */
export function kelompokkan<T, K>(xs: readonly T[], kunci: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const x of xs) {
    const k = kunci(x);
    const l = m.get(k);
    if (l) l.push(x);
    else m.set(k, [x]);
  }
  return m;
}

/** Galat untuk keluarga aturan yang belum diterapkan. */
export function belumDiterapkan(kode: string): never {
  throw new Error(`Aturan ${kode} belum diterapkan.`);
}
