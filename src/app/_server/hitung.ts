/**
 * Satu kali hitung mesin per permintaan (rancangan Tahap 2 §4): layout, halaman, dan formulir di permintaan yang sama
 * memakai hasil yang sama. Hasil hitung (`data`, `inti`, `modul`) tidak boleh dikirim ke komponen klien; layar
 * memotongnya dulu lewat projector di src/inti/tampil.
 */
import "server-only";
import { cache } from "react";
import { hitungUsaha, type HasilHitungUsaha, type Konteks } from "@/inti/akses";
import { tanggalWib } from "@/inti/waktu";
import { konteksKini } from "./sesi";

export type HitungKini = { kx: Konteks; hariIni: string; hasil: HasilHitungUsaha };

export const hitungKini = cache(async (usahaId: string): Promise<HitungKini> => {
  const kx = await konteksKini(usahaId);
  const hariIni = tanggalWib();
  return { kx, hariIni, hasil: await hitungUsaha(kx, { hariIni }) };
});
