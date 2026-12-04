/**
 * Isi rute foto lampiran (Tahap 2 §6.1, Kritik 7), dipisah dari route.ts agar bisa diuji vitest (tanpa server-only
 * dan tanpa next/*). Aturan siapa boleh melihat ada di `A.lampiranTerlihat` (lampiran hidup, pemilik hidup, pemilik
 * terlihat; nota hanya bila semua transaksi hidupnya terlihat). Jalur berkas selalu dari baris lampiran di basis data,
 * tidak pernah dari klien; jenis isi ditentukan ulang dari magic bytes.
 */
import * as A from "@/inti/akses";

/**
 * Cache peramban: `no-cache` + ETag, BUKAN `max-age`. Cache HTTP peramban dikunci per alamat, bukan per kuki, jadi
 * dengan `max-age` foto yang pernah dibuka Pemodal di HP bersama tetap tersaji untuk akun lain sesudah ganti akun,
 * sesudah lampiran/pemiliknya dihapus, atau sesudah sakelar lihat_semua_transaksi dimatikan, tanpa pemeriksaan akses
 * (Kritik 26). Dengan `no-cache` setiap tampilan bertanya ke server; isi per berkas tidak pernah berubah, jadi
 * jawabannya cukup 304 tanpa isi, dan 304 hanya diberikan SESUDAH `lampiranTerlihat` lolos.
 */
export const CACHE_LAMPIRAN = "private, no-cache";

/** Nama berkas acak (32 heks) sebagai ETag: unik per isi dan tidak berubah selama berkasnya sama. */
function etagLampiran(berkas: string): string {
  return `"${berkas.slice(berkas.lastIndexOf("/") + 1)}"`;
}

/** If-None-Match (bisa daftar, bisa W/, bisa *) cocok dengan etag? */
function cocokEtag(ifNoneMatch: string | null | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(",").some((x) => {
    const t = x.trim();
    return t === "*" || t.replace(/^W\//, "") === etag;
  });
}

/**
 * Respons foto, atau null bila harus 404 (tidak terlihat, dihapus, kebun lain, berkas hilang/rusak).
 * `ifNoneMatch` = header If-None-Match permintaan; cocok → 304 (tetap sesudah semua pemeriksaan di atas).
 */
export async function responsLampiran(kx: A.Konteks, id: string, ifNoneMatch?: string | null): Promise<Response | null> {
  if (!id || id.length > 100) return null;
  const l = await A.lampiranTerlihat(kx, id);
  if (!l) return null;
  let isi: Uint8Array;
  try {
    isi = await A.bacaBerkasLampiran(kx, l.berkas);
  } catch (e) {
    if (e instanceof A.TidakDitemukan || e instanceof A.GalatData) return null;
    throw e;
  }
  const jenis = A.jenisGambar(isi);
  if (!jenis) return null;
  const etag = etagLampiran(l.berkas);
  const umum = {
    ETag: etag,
    "Cache-Control": CACHE_LAMPIRAN,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (cocokEtag(ifNoneMatch, etag)) return new Response(null, { status: 304, headers: umum });
  return new Response(isi as Uint8Array<ArrayBuffer>, {
    headers: {
      ...umum,
      "Content-Type": jenis.mime,
      "Content-Length": String(isi.byteLength),
      "Content-Disposition": "inline",
    },
  });
}
