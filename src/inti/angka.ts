/**
 * Pengurai dan pemformat angka bersama (klien dan server). Aman untuk komponen klien: tanpa basis data.
 *
 * Aturan urai Indonesia:
 * - Rupiah: bilangan bulat; "Rp", spasi, dan titik ribuan dibuang ("Rp 1.250.000" → 1250000). Akhiran ",00" boleh.
 * - Desimal: koma = desimal ("1,5" → 1.5). Bila ada titik DAN koma, titik = ribuan ("1.250,5" → 1250.5).
 *   Bila hanya titik: dianggap ribuan hanya bila berpola ribuan yang utuh ("1.000" → 1000, "12.500" → 12500);
 *   selain itu titik = desimal ("1.5" → 1.5, "0.250" → 0.25).
 * Layar selalu menggemakan hasil urai ("Terisi: 1,5 kg", "Rp 1.250.000") agar salah tafsir langsung terlihat.
 */

const POLA_RIBUAN = /^[1-9]\d{0,2}(\.\d{3})+$/;

/** Rupiah bulat ≥ 0 dari teks isian, atau null bila bukan angka rupiah. Kosong → null. */
export function uraiRupiah(teks: string | null | undefined): number | null {
  if (teks == null) return null;
  let s = String(teks).replace(/rp\.?/gi, "").replace(/\s+/g, "");
  if (s === "") return null;
  s = s.replace(/,0+$/, "");
  if (/^\d+$/.test(s) || POLA_RIBUAN.test(s)) {
    const n = Number(s.replace(/\./g, ""));
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

/** Bilangan desimal ≥ 0 dari teks isian (aturan di atas), atau null bila tidak terbaca. Kosong → null. */
export function uraiDesimal(teks: string | null | undefined): number | null {
  if (teks == null) return null;
  const s = String(teks).replace(/\s+/g, "");
  if (s === "") return null;
  let baku: string;
  if (s.includes(",")) {
    // Koma desimal; titik (bila ada) hanya sebagai pemisah ribuan sebelum koma.
    if ((s.match(/,/g) ?? []).length > 1) return null;
    const [bulat, pecahan] = s.split(",");
    if (!/^\d+$/.test(pecahan)) return null;
    if (bulat.includes(".")) {
      if (!POLA_RIBUAN.test(bulat)) return null;
    } else if (!/^\d+$/.test(bulat)) return null;
    baku = bulat.replace(/\./g, "") + "." + pecahan;
  } else if (POLA_RIBUAN.test(s)) {
    baku = s.replace(/\./g, "");
  } else if (/^\d+(\.\d+)?$/.test(s)) {
    baku = s;
  } else if (/^\.\d+$/.test(s)) {
    baku = "0" + s;
  } else {
    return null;
  }
  const n = Number(baku);
  return Number.isFinite(n) ? n : null;
}

const FORMAT_BULAT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** "Rp 1.250.000", negatif "−Rp 1.250.000"; null/undefined → "—". Dibulatkan ke rupiah terdekat. */
export function formatRupiah(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const r = Math.round(n) || 0;
  return `${r < 0 ? "−" : ""}Rp ${FORMAT_BULAT.format(Math.abs(r))}`;
}

const FORMAT_DESIMAL = new Map<number, Intl.NumberFormat>();

/** Angka berformat Indonesia ("1.250", "1,5"); paling banyak `maksDesimal` angka di belakang koma. null → "—". */
export function formatAngka(n: number | null | undefined, maksDesimal = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  let f = FORMAT_DESIMAL.get(maksDesimal);
  if (!f) {
    f = new Intl.NumberFormat("id-ID", { maximumFractionDigits: maksDesimal });
    FORMAT_DESIMAL.set(maksDesimal, f);
  }
  return f.format(n);
}
