export type BlokPustaka = { jenis: "paragraf"; teks: string } | { jenis: "daftar"; urut: boolean; butir: string[] };

/** Isi halaman Pustaka sebagai paragraf: dipisah baris kosong; baris tunggal tetap baris (whitespace-pre-line). */
export function paragrafPustaka(isi: string): string[] {
  return isi
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Pisahkan isi Pustaka menjadi blok paragraf dan daftar berbutir/bernomor (`- `, `• `, `1. `). */
export function blokPustaka(isi: string): BlokPustaka[] {
  const blok: BlokPustaka[] = [];
  for (const segmen of paragrafPustaka(isi)) {
    const baris = segmen.split("\n").map((b) => b.trimEnd());
    let teks: string[] = [];
    let daftar: { urut: boolean; butir: string[] } | null = null;
    const tutupTeks = () => {
      if (!teks.length) return;
      blok.push({ jenis: "paragraf", teks: teks.join("\n") });
      teks = [];
    };
    const tutupDaftar = () => {
      if (!daftar) return;
      blok.push({ jenis: "daftar", urut: daftar.urut, butir: daftar.butir });
      daftar = null;
    };
    for (const b of baris) {
      const mTakUrut = b.match(/^\s*[-•]\s+(.+)$/);
      const mUrut = mTakUrut ? null : b.match(/^\s*\d+[.)]\s+(.+)$/);
      if (mTakUrut || mUrut) {
        const urut = Boolean(mUrut);
        const isiButir = (mTakUrut ? mTakUrut[1] : mUrut![1]).trim();
        tutupTeks();
        if (daftar && daftar.urut !== urut) tutupDaftar();
        if (!daftar) daftar = { urut, butir: [] };
        daftar.butir.push(isiButir);
      } else {
        tutupDaftar();
        if (b.trim()) teks.push(b);
      }
    }
    tutupTeks();
    tutupDaftar();
  }
  return blok;
}
