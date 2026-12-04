"use client";
/**
 * Hook React untuk membaca draf di HP (Tahap 2 §6.2). Nilai null = belum dimuat (render server dan sebelum hidrasi
 * selesai), sehingga tidak ada beda isi antara server dan klien.
 */
import { useEffect, useState } from "react";
import { gudangTersedia, pantauDraf, semuaDraf } from "./gudang";
import { hitungDraf, type Draf, type JumlahDraf } from "./rekaman";

/** Semua draf di HP ini (semua kebun dan akun), diperbarui otomatis saat berubah. null = belum dimuat. */
export function useSemuaDraf(): Draf[] | null {
  const [daftar, setDaftar] = useState<Draf[] | null>(null);
  useEffect(() => {
    if (!gudangTersedia()) return;
    let hidup = true;
    const muat = () => {
      semuaDraf()
        .then((d) => {
          if (hidup) setDaftar(d);
        })
        .catch(() => {
          if (hidup) setDaftar([]);
        });
    };
    muat();
    const berhenti = pantauDraf(muat);
    return () => {
      hidup = false;
      berhenti();
    };
  }, []);
  return daftar;
}

/** Draf kebun dan akun ini saja. null = belum dimuat. */
export function useDrafKebun(usahaId: string, penggunaId: string): Draf[] | null {
  const semua = useSemuaDraf();
  return semua ? semua.filter((d) => d.usaha_id === usahaId && d.pengguna_id === penggunaId) : null;
}

/**
 * Hitungan draf untuk spanduk, Hari ini ("N draf belum terkirim") dan Catatan: `menunggu` (termasuk yang sedang
 * dikirim), `ditolak`, dan `akunLain` (draf akun lain di HP ini, hanya dihitung). null = belum dimuat.
 */
export function useJumlahDraf(usahaId: string, penggunaId: string): JumlahDraf | null {
  const semua = useSemuaDraf();
  return semua ? hitungDraf(semua, usahaId, penggunaId) : null;
}
