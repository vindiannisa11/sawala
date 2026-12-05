/**
 * Pemeriksaan kesehatan untuk `GET /sehat` (rancangan Tahap 6 §3.3, D-5, H-14/N11): `select 1` dan keadaan migrasi
 * dibanding jurnal kode. Jawaban tidak memuat versi, jalur, hitungan, atau teks galat; galat apa pun ditelan menjadi
 * `sebab`. Dipakai juga oleh `pulihkan --ganti` (lewat HTTP) untuk mengenali server yang masih hidup.
 */
import { sql } from "drizzle-orm";
import { dbAplikasi, statusMigrasi, type Db, type PembacaSql } from "./db";

export type HasilSehat = { ok: true } | { ok: false; sebab: "db" | "migrasi" };

/** Pembaca SQL di atas drizzle (baris sebagai objek kolom). */
function pembacaDari(db: Db): PembacaSql {
  return { execute: async (s: string) => ({ rows: (await db.all(sql.raw(s))) as Record<string, unknown>[] }) };
}

/** `db` kosong = basis data aplikasi (`dbAplikasi`, yang memigrasi bila `SAWALA_MIGRASI_OTOMATIS` bukan 0). */
export async function periksaSehat(db?: Db): Promise<HasilSehat> {
  let d: Db;
  try {
    d = db ?? (await dbAplikasi());
    await d.all(sql`select 1`);
  } catch {
    // Migrasi otomatis yang gagal juga berakhir di sini; tanpa koneksi yang sehat, sebabnya "db".
    return { ok: false, sebab: "db" };
  }
  try {
    const st = await statusMigrasi(pembacaDari(d));
    if (st.tertinggal || st.lebih_baru || st.jumlah === 0) return { ok: false, sebab: "migrasi" };
  } catch {
    return { ok: false, sebab: "migrasi" };
  }
  return { ok: true };
}
