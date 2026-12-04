/**
 * Pengecilan foto di HP sebelum disimpan sebagai draf dan dikirim (Tahap 2 §6.1). Hanya klien (canvas).
 *
 * Foto didekode (ikut rotasi EXIF), digambar ulang di canvas, lalu disimpan sebagai JPEG. Akibatnya EXIF (termasuk
 * lokasi GPS) ikut terbuang. Bila dekode gagal (misalnya HEIC di Android), pengguna diberi pesan dan berkas mentah
 * TIDAK pernah dikirim.
 */

/** Sisi terpanjang foto nota (teks harus terbaca). */
export const SISI_NOTA = 1600;
/** Sisi terpanjang foto kegiatan. */
export const SISI_KEGIATAN = 1280;
export const MUTU_FOTO = 0.8;
const MUTU_ULANG = 0.6;
/** Di atas ini diulang dengan mutu lebih rendah (batas server 2 MB per foto, src/inti/akses/berkas.ts). */
const BATAS_ULANG_BYTE = 1.5 * 1024 * 1024;
const BATAS_KERAS_BYTE = 1.9 * 1024 * 1024;

export const PESAN_FOTO_TAK_TERBACA =
  "Foto tidak bisa dibaca. Coba ambil ulang, atau pilih foto JPG/PNG. Foto HEIC dari iPhone: ubah Pengaturan › Kamera › Format ke \"Paling Kompatibel\".";
export const PESAN_FOTO_GAGAL = "Foto gagal diproses. Coba lagi.";

export class GalatFoto extends Error {
  constructor(pesan: string) {
    super(pesan);
    this.name = "GalatFoto";
  }
}

/** Ukuran hasil: sisi terpanjang paling banyak `sisi`, tidak pernah diperbesar. Murni (diuji). */
export function ukuranSasaran(lebar: number, tinggi: number, sisi: number): { lebar: number; tinggi: number } {
  if (!(lebar > 0) || !(tinggi > 0)) return { lebar: 0, tinggi: 0 };
  const s = Math.min(1, sisi / Math.max(lebar, tinggi));
  return { lebar: Math.max(1, Math.round(lebar * s)), tinggi: Math.max(1, Math.round(tinggi * s)) };
}

type Gambar = { sumber: CanvasImageSource; lebar: number; tinggi: number; tutup: () => void };

async function dekode(f: Blob): Promise<Gambar> {
  // 1) createImageBitmap dengan rotasi EXIF (Chrome, Firefox, Safari baru).
  if (typeof createImageBitmap === "function") {
    try {
      const b = await createImageBitmap(f, { imageOrientation: "from-image" });
      return { sumber: b, lebar: b.width, tinggi: b.height, tutup: () => b.close() };
    } catch {
      // lanjut ke <img>: Safari lama menolak opsi, dan Safari bisa mendekode HEIC lewat <img>.
    }
  }
  // 2) <img> (rotasi EXIF diikuti bawaan peramban modern).
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("kosong");
    return { sumber: img, lebar: img.naturalWidth, tinggi: img.naturalHeight, tutup: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new GalatFoto(PESAN_FOTO_TAK_TERBACA);
  }
}

function keJpeg(c: HTMLCanvasElement, mutu: number): Promise<Blob> {
  return new Promise((ok, gagal) => c.toBlob((b) => (b ? ok(b) : gagal(new GalatFoto(PESAN_FOTO_GAGAL))), "image/jpeg", mutu));
}

function gambar(g: Gambar, sisi: number): HTMLCanvasElement {
  const { lebar, tinggi } = ukuranSasaran(g.lebar, g.tinggi, sisi);
  const c = document.createElement("canvas");
  c.width = lebar;
  c.height = tinggi;
  const ctx = c.getContext("2d");
  if (!ctx) throw new GalatFoto(PESAN_FOTO_GAGAL);
  ctx.fillStyle = "#ffffff"; // PNG transparan → latar putih, bukan hitam.
  ctx.fillRect(0, 0, lebar, tinggi);
  ctx.drawImage(g.sumber, 0, 0, lebar, tinggi);
  return c;
}

/**
 * Mengecilkan satu foto menjadi JPEG: sisi terpanjang `sisi` px, mutu 0,8; bila > 1,5 MB diulang dengan mutu 0,6,
 * dan bila masih terlalu besar sisinya dikecilkan lagi. Melempar GalatFoto dengan pesan untuk pengguna.
 */
export async function kecilkanFoto(f: Blob, sisi: number = SISI_NOTA): Promise<Blob> {
  const g = await dekode(f);
  try {
    let c = gambar(g, sisi);
    let hasil = await keJpeg(c, MUTU_FOTO);
    if (hasil.size > BATAS_ULANG_BYTE) hasil = await keJpeg(c, MUTU_ULANG);
    if (hasil.size > BATAS_KERAS_BYTE) {
      c = gambar(g, Math.round(sisi * 0.7));
      hasil = await keJpeg(c, MUTU_ULANG);
    }
    if (hasil.size > BATAS_KERAS_BYTE) throw new GalatFoto("Foto terlalu besar walau sudah dikecilkan. Ambil ulang dari jarak lebih dekat.");
    return hasil;
  } finally {
    g.tutup();
  }
}
