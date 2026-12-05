/**
 * Pemuat data hitung Modul Tanaman. Dipanggil src/inti/akses/muat.ts lewat HitungModul.muat sesudah izin diperiksa.
 * Hanya baris hidup milik usaha (lapisan akses `daftar`). Urutan: urutan (bila ada), dibuat_pada, lalu rowid.
 */
import { asc, sql } from "drizzle-orm";
import { z } from "zod";
import type { Konteks } from "../../../inti/akses/konteks";
import { daftar } from "../../../inti/akses/data";
import { tanam, parameter_tanam, fase_tanam, jenis_kerja, timeline, jadwal_abaikan } from "../skema";
import {
  SENSITIVITAS_HARGA_BAWAAN,
  SENSITIVITAS_PRODUKTIVITAS_BAWAAN,
  type DataTanaman,
  type ParameterTanamHitung,
} from "./jenis";

/** Bentuk sah daftar sensitivitas; diekspor agar perintah parameter memeriksa isian dengan aturan yang sama. */
export const SkemaDaftarAngka = z.array(z.number().finite().positive()).min(1);

/** Kolom sensitivitas (JSON number[]). Kosong: daftar bawaan. Rusak: galat (tidak dibuang diam-diam). */
export function bacaDaftarSensitivitas(teks: string | null, bawaan: readonly number[], nama: string): number[] {
  if (teks == null || teks.trim() === "") return [...bawaan];
  let isi: unknown;
  try {
    isi = JSON.parse(teks);
  } catch {
    throw new Error(`Isi ${nama} bukan JSON yang sah.`);
  }
  const hasil = SkemaDaftarAngka.safeParse(isi);
  if (!hasil.success) throw new Error(`Isi ${nama} harus daftar angka positif.`);
  return hasil.data;
}

const rowid = sql`rowid`;

export async function muatDataTanaman(kx: Konteks): Promise<DataTanaman> {
  const [baris_tanam, baris_parameter, baris_fase, baris_jenis_kerja, baris_timeline, baris_abaikan] = await Promise.all([
    daftar(kx, tanam, { urut: [asc(tanam.dibuat_pada), rowid] }),
    daftar(kx, parameter_tanam, { urut: [asc(parameter_tanam.dibuat_pada), rowid] }),
    daftar(kx, fase_tanam, { urut: [asc(fase_tanam.urutan), asc(fase_tanam.dibuat_pada), rowid] }),
    daftar(kx, jenis_kerja, { urut: [asc(jenis_kerja.urutan), asc(jenis_kerja.dibuat_pada), rowid] }),
    daftar(kx, timeline, { urut: [asc(timeline.urutan), asc(timeline.dibuat_pada), rowid] }),
    daftar(kx, jadwal_abaikan, { urut: [asc(jadwal_abaikan.dibuat_pada), rowid] }),
  ]);
  return {
    tanam: baris_tanam.map((t) => ({
      id: t.id,
      siklus_id: t.siklus_id,
      unit_id: t.unit_id,
      tanggal_tanam: t.tanggal_tanam,
      tanggal_keluar_rambut: t.tanggal_keluar_rambut,
      varietas: t.varietas,
      catatan: t.catatan,
    })),
    parameter_tanam: baris_parameter.map(
      (p): ParameterTanamHitung => ({
        id: p.id,
        siklus_id: p.siklus_id,
        umur_panen_awal_hst: p.umur_panen_awal_hst,
        umur_panen_akhir_hst: p.umur_panen_akhir_hst,
        hari_rambut_ke_panen_awal: p.hari_rambut_ke_panen_awal,
        hari_rambut_ke_panen_akhir: p.hari_rambut_ke_panen_akhir,
        potensi_hasil_min_ton_ha: p.potensi_hasil_min_ton_ha,
        potensi_hasil_maks_ton_ha: p.potensi_hasil_maks_ton_ha,
        produktivitas_acuan_ton_ha: p.produktivitas_acuan_ton_ha,
        harga_jual_acuan_per_kg: p.harga_jual_acuan_per_kg,
        harga_jual_proyeksi_per_kg: p.harga_jual_proyeksi_per_kg,
        sensitivitas_produktivitas: bacaDaftarSensitivitas(
          p.sensitivitas_produktivitas,
          SENSITIVITAS_PRODUKTIVITAS_BAWAAN,
          "sensitivitas_produktivitas",
        ),
        sensitivitas_harga: bacaDaftarSensitivitas(p.sensitivitas_harga, SENSITIVITAS_HARGA_BAWAAN, "sensitivitas_harga"),
      }),
    ),
    fase_tanam: baris_fase.map((f) => ({
      id: f.id,
      siklus_id: f.siklus_id,
      nama: f.nama,
      hst_mulai: f.hst_mulai,
      tanda_panen: f.tanda_panen,
      tanda_rambut: f.tanda_rambut,
      urutan: f.urutan,
    })),
    jenis_kerja: baris_jenis_kerja.map((j) => ({
      id: j.id,
      nama: j.nama,
      cara_hok: j.cara_hok,
      tangki_per_orang_per_hok: j.tangki_per_orang_per_hok,
      tangki_per_1000: j.tangki_per_1000,
      hok_per_1000: j.hok_per_1000,
      urutan: j.urutan,
      aktif: j.aktif,
    })),
    timeline: baris_timeline.map((t) => ({
      id: t.id,
      siklus_id: t.siklus_id,
      urutan: t.urutan,
      hst: t.hst,
      fase_id: t.fase_id,
      kegiatan: t.kegiatan,
      bahan_id: t.bahan_id,
      dosis_per_1000: t.dosis_per_1000,
      satuan_dosis: t.satuan_dosis,
      tangki_per_1000: t.tangki_per_1000,
      jenis_kerja_id: t.jenis_kerja_id,
      cara_aplikasi: t.cara_aplikasi,
    })),
    abaikan: baris_abaikan.map((a) => ({ id: a.id, siklus_id: a.siklus_id, timeline_id: a.timeline_id, unit_id: a.unit_id })),
  };
}
