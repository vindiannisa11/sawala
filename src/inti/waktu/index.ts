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

const FORMAT_SAAT_WIB = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function bagianWib(saat: Date): { y: number; m: number; d: number; jam: string; menit: string } {
  const p: Record<string, string> = {};
  for (const b of FORMAT_SAAT_WIB.formatToParts(saat)) p[b.type] = b.value;
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), jam: p.hour.padStart(2, "0"), menit: p.minute.padStart(2, "0") };
}

/** Saat cetak WIB: '5 Desember 2026 14.05 WIB' (rancangan Tahap 6 D-26). */
export function saatCetakWib(saat: Date = new Date()): string {
  const b = bagianWib(saat);
  return `${b.d} ${BULAN[b.m - 1]} ${b.y} ${b.jam}.${b.menit} WIB`;
}

/** Stempel nama folder/berkas WIB: '20261206-0030' (cadangan, ekspor; rancangan Tahap 6 D-3). */
export function stempelWib(saat: Date = new Date()): string {
  const b = bagianWib(saat);
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${b.y}${dua(b.m)}${dua(b.d)}-${b.jam}${b.menit}`;
}
