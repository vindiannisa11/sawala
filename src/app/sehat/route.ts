/**
 * `GET /sehat` (rancangan Tahap 6 §3.3, H-14): tanpa autentikasi, tanpa cache. 200 `{"ok":true}` atau 503
 * `{"ok":false,"sebab":"db"|"migrasi"}`; tidak ada kunci lain (tanpa versi, jalur, hitungan, teks galat). Dipakai health
 * check proxy/penyedia, pemantau uptime, dan `npm run pulihkan -- --ganti` (menolak bila rute ini menjawab).
 * Route Handler GET tidak di-cache secara bawaan (cacheComponents mati); `Cache-Control: no-store` untuk proxy.
 */
import { periksaSehat } from "@/inti/akses";

export async function GET(): Promise<Response> {
  const hasil = await periksaSehat();
  const isi = hasil.ok ? { ok: true } : { ok: false, sebab: hasil.sebab };
  return Response.json(isi, { status: hasil.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
