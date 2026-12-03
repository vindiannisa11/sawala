/**
 * Hanya izinkan tujuan "lanjut" yang berupa jalur lokal, agar tidak bisa dipakai mengalihkan ke situs lain.
 * Sengaja tanpa server-only agar bisa diuji langsung.
 */
export function jalurLokal(lanjut: unknown, cadangan = "/"): string {
  if (typeof lanjut !== "string" || lanjut.length > 2000) return cadangan;
  // Tolak karakter kendali dan garis miring terbalik: peramban membuangnya atau menganggapnya "/",
  // sehingga "/<tab>/situs-lain" bisa berubah menjadi "//situs-lain".
  if (/[\u0000-\u001f\u007f\\]/.test(lanjut)) return cadangan;
  if (!lanjut.startsWith("/") || lanjut.startsWith("//")) return cadangan;
  try {
    const u = new URL(lanjut, "http://sawala.invalid");
    if (u.origin !== "http://sawala.invalid") return cadangan;
    const hasil = u.pathname + u.search + u.hash;
    // "/.//situs-lain" dinormalkan menjadi "//situs-lain", yang dibaca peramban sebagai situs lain.
    return hasil.startsWith("//") ? cadangan : hasil;
  } catch {
    return cadangan;
  }
}
