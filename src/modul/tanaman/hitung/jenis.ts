/**
 * Jenis data dan hasil hitung Modul Tanaman (ATURAN §11, §13.1, §13.4, §14).
 * Modul boleh memakai jenis inti; inti tidak mengenal berkas ini.
 */
import type { Id, Tanggal, SatuanBeli } from "../../../inti/hitung/jenis";
import type { CARA_HOK } from "../skema";

export type CaraHok = (typeof CARA_HOK)[number];

// ===========================================================================
// Data masukan (dimuat muat.ts dari tabel modul; hanya baris hidup)
// ===========================================================================

/** Keikutsertaan lahan pada musim. Ada baris = lahan ikut musim itu (KL-1), walau tanggal tanam kosong. */
export type TanamHitung = {
  id: Id;
  siklus_id: Id;
  unit_id: Id;
  tanggal_tanam: Tanggal | null;
  tanggal_keluar_rambut: Tanggal | null;
  /** Diteruskan untuk layar (Tahap 5); tidak dipakai aturan hitung. Opsional agar pembaca workbook tidak berubah. */
  varietas?: string | null;
  /** Diteruskan untuk layar (Tahap 5); tidak dipakai aturan hitung. */
  catatan?: string | null;
};

export type ParameterTanamHitung = {
  id: Id;
  siklus_id: Id;
  umur_panen_awal_hst: number | null;
  umur_panen_akhir_hst: number | null;
  hari_rambut_ke_panen_awal: number | null;
  hari_rambut_ke_panen_akhir: number | null;
  potensi_hasil_min_ton_ha: number | null;
  potensi_hasil_maks_ton_ha: number | null;
  produktivitas_acuan_ton_ha: number | null;
  harga_jual_acuan_per_kg: number | null;
  harga_jual_proyeksi_per_kg: number | null;
  /** PR-11, sudah dibaca dari JSON; kolom kosong = SENSITIVITAS_PRODUKTIVITAS_BAWAAN. */
  sensitivitas_produktivitas: number[];
  /** PR-11, sudah dibaca dari JSON; kolom kosong = SENSITIVITAS_HARGA_BAWAAN. */
  sensitivitas_harga: number[];
};

/** Excel Dashboard H108:H119. */
export const SENSITIVITAS_PRODUKTIVITAS_BAWAAN: readonly number[] = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 25];
/** Excel Dashboard I107:M107. */
export const SENSITIVITAS_HARGA_BAWAAN: readonly number[] = [3000, 4000, 5000, 6000, 7000];

/**
 * PL-3, PL-5: parameter umur panen bawaan (ATURAN §13.1, keputusan pemilik), dipakai aturan Sawala bila parameter musim
 * belum diisi (baris parameter_tanam tidak ada atau kolomnya kosong). Mode setia memakai nilai data apa adanya.
 */
export const PARAMETER_PANEN_BAWAAN = {
  umur_panen_awal_hst: 68,
  umur_panen_akhir_hst: 78,
  hari_rambut_ke_panen_awal: 18,
  hari_rambut_ke_panen_akhir: 24,
} as const;

export type FaseTanamHitung = {
  id: Id;
  siklus_id: Id;
  nama: string;
  /** null: fase label timeline saja (tidak ikut PL-4). */
  hst_mulai: number | null;
  tanda_panen: boolean;
  /** Fase pemicu tombol "Catat keluar rambut" (rancangan Tahap 5 D-16); tidak dipakai aturan hitung. */
  tanda_rambut?: boolean | null;
  urutan: number;
};

export type JenisKerjaHitung = {
  id: Id;
  nama: string;
  cara_hok: CaraHok;
  tangki_per_orang_per_hok: number | null;
  tangki_per_1000: number | null;
  hok_per_1000: number | null;
  urutan: number;
  aktif: boolean;
};

export type TimelineHitung = {
  id: Id;
  siklus_id: Id;
  urutan: number;
  hst: number | null;
  fase_id: Id | null;
  kegiatan: string | null;
  bahan_id: Id | null;
  dosis_per_1000: number | null;
  /** 'kemasan': dosis × isi per kemasan bahan (TL-7). */
  satuan_dosis: SatuanBeli;
  tangki_per_1000: number | null;
  jenis_kerja_id: Id | null;
  /** Teks cara aplikasi untuk layar (Tahap 5); tidak dipakai aturan hitung. */
  cara_aplikasi?: string | null;
};

/** Pasangan (baris timeline, lahan) yang ditandai "Tidak dikerjakan" (tabel jadwal_abaikan, rancangan Tahap 6 D-27). */
export type JadwalAbaikanHitung = { id: Id; siklus_id: Id; timeline_id: Id; unit_id: Id };

export type DataTanaman = {
  tanam: TanamHitung[];
  parameter_tanam: ParameterTanamHitung[];
  fase_tanam: FaseTanamHitung[];
  jenis_kerja: JenisKerjaHitung[];
  timeline: TimelineHitung[];
  /**
   * Baris hidup jadwal_abaikan (TL-12). Opsional agar pembaca workbook dan data uji lama tidak berubah; kosong = tidak
   * ada yang diabaikan. Pemuat aplikasi selalu mengisinya.
   */
  abaikan?: JadwalAbaikanHitung[];
};

export const DATA_TANAMAN_KOSONG: DataTanaman = { tanam: [], parameter_tanam: [], fase_tanam: [], jenis_kerja: [], timeline: [], abaikan: [] };

// ===========================================================================
// Hasil
// ===========================================================================

/** PL-4. 'fase': lihat fase_id (nama dari data). Label di label.ts. */
export type KodeFase = "belum_ada_tanggal_tanam" | "belum_tanam" | "lewat_masa_panen" | "panen" | "fase";

/** PL-5. */
export type StatusPanen = "belum_diketahui" | "menuju_panen" | "sedang_panen" | "lewat";

/** PL-1 sampai PL-8 untuk satu lahan pada musim berjalan. */
export type PantauUnit = {
  unit_id: Id;
  /** PL-1 */ porsi_luas: number;
  /** PL-2: tanggal tanam lahan pada musim berjalan; null bila belum diisi atau lahan tidak ikut musim. */ tanggal_tanam: Tanggal | null;
  /** PL-2 (hariIni − tanggal tanam); null tanpa tanggal tanam. */ hst: number | null;
  /** PL-3 */ umur_panen: { awal: number | null; akhir: number | null };
  /** PL-4 */ fase: { kode: KodeFase; fase_id: Id | null };
  /** PL-5 */
  panen: { mulai: Tanggal | null; selesai: Tanggal | null; hari_menuju: number | null; status: StatusPanen; dari_rambut: boolean };
  /** PL-6 */ kegiatan_terakhir: { kegiatan_id: Id; tanggal: Tanggal } | null;
  /** PL-7 */ orang_hok: number; orang_hok_per_1000: number | null;
  /** PL-8 */ rencana_belum_selesai: number;
};

export type HasilPantau = {
  siklus_id: Id | null;
  unit: PantauUnit[];
  /** PL-2 per kegiatan (UH B): tanggal kegiatan − tanggal tanam lahannya; urutan ix.kegiatan; null bila tidak diketahui. */
  hst_kegiatan: { kegiatan_id: Id; hst: number | null }[];
};

/** PL-20 sampai PL-27 untuk satu lahan. */
export type KelayakanUnit = {
  unit_id: Id;
  /** PL-20 */ rencana_musim: number;
  /** PL-21 */ bagian_rencana_persiapan: number;
  /** PL-22 */ bagian_sewa: number;
  /** PL-23 */ rencana_biaya: number; pos_dilewati: number;
  /** PL-24 */ realisasi_biaya: number; realisasi_per_rencana: number | null;
  /** PL-25 */ estimasi_hasil_kg: number | null;
  /** PL-26 */ titik_impas: { volume_kg: number | null; produktivitas_ton_ha: number | null; rasio_aman: number | null };
  /** PL-27 */
  estimasi: { penerimaan: number | null; laba: number | null; biaya_pokok_per_kg: number | null; rc: number | null };
};

export type HasilKelayakanUnit = { siklus_id: Id | null; unit: KelayakanUnit[] };

/** KL-1 sampai KL-6 musim berjalan. */
export type HasilKelayakan = {
  siklus_id: Id | null;
  /** KL-1 */ luas_ha: number; luas_ditanam_ha: number;
  /** KL-2 */ perkiraan_biaya: number;
  /** KL-3 */ biaya_per_ha: number | null;
  /** KL-4 */ impas_volume_kg: number | null;
  /** KL-5 */ impas_produktivitas_ton_ha: number | null;
  /** KL-6 */ rc_realisasi: number | null;
};

/** PR-1 sampai PR-11 musim berjalan. */
export type HasilProyeksi = {
  siklus_id: Id | null;
  produktivitas_ton_ha: number | null;
  harga_jual_per_kg: number | null;
  /** PR-1 */ volume_kg: number;
  /** PR-2 */ penerimaan: number;
  /** PR-3 */ biaya_total: number; biaya_umum_musim: number; penyusutan: number;
  /** PR-4 */ laba: number;
  /** PR-5 */ margin: number | null;
  /** PR-6 */ rc: number | null;
  /** PR-7 */ biaya_pokok_per_kg: number | null;
  /** PR-8 */ impas_produktivitas_ton_ha: number | null;
  /** PR-9 */ bagian_pengelola: number; bagian_pemodal: number;
  /** PR-10 */ balik_modal_musim: number | null;
  /** PR-11: laba[i][j] untuk produktivitas[i] × harga[j]. */
  sensitivitas: { produktivitas: number[]; harga: number[]; laba: number[][] };
};

/**
 * TL-1 satu lahan. `hst_efektif` hanya ada pada baris panen tanpa HST yang diberi tanggal dari PL-5 (aturan Sawala,
 * ATURAN §14 TL-1): selisih hari tanggal tanam ke tanggal itu, null bila tanggal tanam kosong (tanggal dari rambut).
 * `dari_rambut` (baris yang sama): tanggal itu dihitung dari tanggal keluar rambut (PL-5 `dari_rambut`), bukan dari umur
 * panen awal; layar memakainya untuk menyebut sumber HST efektif (temuan tinjauan W-2).
 */
export type TanggalBarisLahan = { unit_id: Id; tanggal: Tanggal | null; hst_efektif?: number | null; dari_rambut?: boolean };

/** TL-1 sampai TL-5 per baris timeline. */
export type BarisTimeline = {
  timeline_id: Id;
  /** TL-1 per lahan ikut; null bila tanggal tanam atau HST kosong. */ tanggal: TanggalBarisLahan[];
  /** TL-2 */ kebutuhan_total: number | null;
  /** TL-3 */ tangki_total: number | null;
  /** TL-4 */ hok_per_1000: number | null;
  /** TL-4: benar bila cara hitung HOK menghitung tetapi patokannya kosong (Excel "?"); salah bila memang kosong. */
  hok_belum_diketahui: boolean;
  /** TL-5 */ hok_total: number | null;
};

/** Status catatan kegiatan yang tertaut ke pasangan (baris, lahan) (TL-12). */
export type StatusCatatJadwal = "selesai" | "rencana";

/**
 * TL-6 satu entri. `kegiatan_id`/`status_catat` (TL-12): kegiatan hidup yang `rujukan_modul`-nya baris ini dan lahannya
 * lahan ini (atau tanpa lahan); selesai didahulukan atas rencana, lalu tanggal paling awal, lalu id. null bila tidak ada.
 */
export type EntriJadwal = {
  timeline_id: Id;
  unit_id: Id;
  tanggal: Tanggal;
  kebutuhan_bahan: number | null;
  hok: number | null;
  kegiatan_id: Id | null;
  status_catat: StatusCatatJadwal | null;
};

/**
 * TL-11 satu bahan: kebutuhan hari ini yang belum tertutup catatan selesai. `butuh` = Σ kebutuhan entri TL-6 bertanggal
 * hariIni yang tidak tertaut ke kegiatan selesai (entri tertaut rencana tetap dihitung), dalam satuan pakai.
 * `belum_diketahui` = banyaknya entri itu yang kebutuhannya belum diketahui (dihitung 0). Hanya bahan dengan kurang > 0.
 */
export type KurangHariIni = { bahan_id: Id; butuh: number; sisa_stok: number; kurang: number; belum_diketahui: number };

/** TL-12 satu pasangan (baris, lahan) yang terlewat tanpa catatan. */
export type EntriTerlewat = { timeline_id: Id; unit_id: Id; tanggal: Tanggal };

export type HasilJadwal = {
  siklus_id: Id | null;
  baris: BarisTimeline[];
  /** TL-6: hariIni sampai hariIni + 14. */ jadwal: EntriJadwal[];
  /**
   * TL-7, TL-8 per bahan (semua bahan, urutan data.bahan). belum_diketahui: banyaknya entri TL-6 bahan itu yang
   * kebutuhannya belum diketahui (dosis atau luas kosong, atau dosis per kemasan tanpa isi); dihitung 0 dalam butuh.
   */
  butuh_bahan: ButuhBahan[];
  /**
   * TL-9 sisa kebutuhan bahan musim berjalan per bahan (semua bahan, urutan data.bahan): pasangan (baris ber-bahan,
   * lahan ikut) yang TL-1-nya ≥ hariIni atau belum diketahui. belum_diketahui: banyaknya pasangan yang kebutuhannya
   * belum diketahui (dosis atau luas kosong, atau dosis per kemasan tanpa isi); dihitung 0 dalam butuh.
   */
  butuh_musim: ButuhBahan[];
  /** Kegiatan timeline berikutnya sesudah jendela TL-6 (TL-1 > hariIni + 14 pertama, urutan TL-6); null bila tidak ada. */
  berikutnya: { timeline_id: Id; unit_id: Id; tanggal: Tanggal } | null;
  /** TL-11: kekurangan bahan untuk entri jadwal hari ini (urutan data.bahan). */
  kurang_hari_ini: KurangHariIni[];
  /**
   * TL-12: pasangan (baris, lahan ikut) musim berjalan dengan TL-1 di [maks(tanggal buka musim, hariIni − 14),
   * hariIni − 1] yang tidak tertaut kegiatan apa pun, bukan fase panen, dan tidak diabaikan. Urutan seperti TL-6.
   */
  terlewat: EntriTerlewat[];
};

/** Kebutuhan satu bahan (TL-7/8, TL-9). */
export type ButuhBahan = { bahan_id: Id; butuh: number; belum_diketahui: number; sisa_stok: number; kurang: number };

/**
 * TL-10 kebutuhan per 1.000 m² satu bahan pada satu musim. `satuan` 'kemasan' hanya bila semua baris bahan itu
 * berdosis per kemasan dan isi kemasannya kosong; per_1000 null bila baris campuran dan isi kemasan kosong.
 * belum_diketahui: ada baris bahan itu yang dosisnya kosong (dihitung 0).
 */
export type KebutuhanPer1000 = { per_1000: number | null; satuan: "pakai" | "kemasan"; belum_diketahui: boolean };

export type HasilTanaman = {
  pantau: HasilPantau;
  kelayakan_unit: HasilKelayakanUnit;
  kelayakan: HasilKelayakan;
  proyeksi: HasilProyeksi;
  jadwal: HasilJadwal;
};
