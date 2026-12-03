/**
 * Waktu dan tanggal. "Hari ini" selalu dalam WIB (Asia/Jakarta), juga bila server berjalan di zona lain (RANCANGAN §10).
 */
const FORMAT_WIB = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Tanggal kalender WIB 'YYYY-MM-DD' untuk sebuah saat. */
export function tanggalWib(saat: Date = new Date()): string {
  return FORMAT_WIB.format(saat);
}

/** Pola tanggal kalender yang disimpan. */
export const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

export function tanggalSah(nilai: string): boolean {
  if (!POLA_TANGGAL.test(nilai)) return false;
  const [y, m, d] = nilai.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** '2026-12-03' → '3 Desember 2026'. */
export function tanggalPanjang(nilai: string | null | undefined): string {
  if (!nilai || !tanggalSah(nilai)) return "—";
  const [y, m, d] = nilai.split("-").map(Number);
  return `${d} ${BULAN[m - 1]} ${y}`;
}

/** Saat ISO UTC sekian milidetik dari sekarang. */
export function nantiIso(ms: number, dari: Date = new Date()): string {
  return new Date(dari.getTime() + ms).toISOString();
}

export const SATU_HARI = 24 * 60 * 60 * 1000;
