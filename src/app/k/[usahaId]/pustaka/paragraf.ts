/** Isi halaman Pustaka sebagai paragraf: dipisah baris kosong; baris tunggal tetap baris (whitespace-pre-line). */
export function paragrafPustaka(isi: string): string[] {
  return isi
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
