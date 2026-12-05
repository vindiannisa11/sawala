/**
 * Tautan "Kirim masukan" (rancangan Tahap 6 D-24). Nomor WhatsApp admin dari env `SAWALA_KONTAK_ADMIN` (data, bukan
 * kode); kosong atau tidak sah → tidak ada tautan. Tanpa tabel baru.
 */

type Env = Record<string, string | undefined>;

const TEKS_AWAL = "Masukan Sawala: ";

/** Murni: `https://wa.me/<nomor>?text=…`, atau null. Nomor 08… menjadi 628…. */
export function tautanMasukanDari(env: Env): string | null {
  const mentah = env.SAWALA_KONTAK_ADMIN?.trim();
  if (!mentah || !/^\+?[\d\s-]{8,20}$/.test(mentah)) return null;
  let d = mentah.replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  if (d.length < 8 || d.length > 15) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(TEKS_AWAL)}`;
}

export function tautanMasukan(): string | null {
  return tautanMasukanDari(process.env);
}
