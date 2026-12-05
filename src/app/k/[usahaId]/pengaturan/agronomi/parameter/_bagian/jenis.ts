/**
 * Jenis DTO halaman Pengaturan › Agronomi (rancangan Tahap 5 §6.2 baris "Pengaturan › Agronomi", §9 Phase 3 AG).
 *
 * Halaman ini hanya untuk Pemodal (`atur_usaha`), jadi tidak ada gerbang lihat per bagian; tetap berlaku aturan K-8:
 * komponen klien hanya menerima bagian DTO ini (angka, teks, id kebun sendiri), tidak pernah `hasil`, `data_modul`,
 * `MasukanTanaman`, atau `Penonton`. Proyektor Tahap 5 (`M/tampil`, milik slice P) tidak punya DTO untuk halaman
 * pengaturan, sehingga pembentuknya ada di folder ini (`dto.ts`, murni). Aman untuk klien: hanya jenis.
 */
import type { PilihanMusim } from "@/inti/tampil/laporan/jenis";

type Id = string;

/** Musim produksi yang sedang diatur. */
export type MusimAgronomi = {
  id: Id;
  nama: string;
  /** Ditutup bukunya (D-7): semua tulisan ditolak, layar hanya baca. */
  terkunci: boolean;
  /** Musim berjalan kebun (kelayakan dan proyeksi memakai musim ini). */
  berjalan: boolean;
};

/** Satu sumber "Salin dari": `nilai` = "musim:{id}" atau "templat:{id}" (diurai aksi, tidak dipercaya). */
export type SumberSalin = { nilai: string; label: string; keterangan: string | null };

/** Pilihan salin; null bila musim tujuan sudah berisi, terkunci, atau tidak ada sumber. */
export type SalinDto = {
  sumber: SumberSalin[];
  /** Sumber terpilih awal (musim produksi terdekat sebelum musim ini yang berisi), atau null. */
  bawaan: string | null;
} | null;

/** Kolom formulir parameter tanam (sama dengan kolom `parameter_tanam` selain musim). */
export const KOLOM_PARAMETER = [
  "umur_panen_awal_hst",
  "umur_panen_akhir_hst",
  "hari_rambut_ke_panen_awal",
  "hari_rambut_ke_panen_akhir",
  "potensi_hasil_min_ton_ha",
  "potensi_hasil_maks_ton_ha",
  "produktivitas_acuan_ton_ha",
  "harga_jual_acuan_per_kg",
  "harga_jual_proyeksi_per_kg",
  "sensitivitas_produktivitas",
  "sensitivitas_harga",
] as const;
export type KolomParameter = (typeof KOLOM_PARAMETER)[number];

export type DtoParameter = {
  pilihan: PilihanMusim[];
  musim: MusimAgronomi | null;
  /** Musim sudah punya baris parameter_tanam. */
  ada_baris: boolean;
  /** Nilai isian sebagai teks apa adanya dari baris tersimpan ("" = kosong); daftar dipisah "; ". */
  nilai: Record<KolomParameter, string>;
  /** Petunjuk "Kosong: dipakai …" untuk kolom yang punya nilai bawaan mesin (D-10); null bila tidak ada bawaan. */
  petunjuk: Record<KolomParameter, string | null>;
  /** Istilah umur singkat modul (mis. satuan HST). */
  satuan_umur: string;
  salin: SalinDto;
};

/** Satu fase musim. */
export type FaseDto = {
  id: Id;
  nama: string;
  hst_mulai: number | null;
  tanda_panen: boolean;
  tanda_rambut: boolean;
  /** Banyak baris timeline yang memakai fase ini (hapus ditolak bila > 0). */
  dipakai: number;
};

export type DtoFase = {
  pilihan: PilihanMusim[];
  musim: MusimAgronomi | null;
  fase: FaseDto[];
  /** Umur panen efektif musim ini (PL-3), untuk keterangan fase panen. */
  umur: { awal: number | null; akhir: number | null; bawaan: boolean };
  satuan_umur: string;
  salin: SalinDto;
};

/** Satu halaman pustaka (Pemodal menyunting isinya; isi teks polos, D-21). */
export type HalamanPustakaDto = { id: Id; judul: string; isi: string; sumber: string | null; cuplikan: string };

export type DtoPustakaAtur = {
  halaman: HalamanPustakaDto[];
  /** `?id=`: halaman yang lembar Ubah-nya dibuka saat dimuat (tautan "Ubah di Pengaturan" dari Pustaka). */
  buka_id: Id | null;
};
