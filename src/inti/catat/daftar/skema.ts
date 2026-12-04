/**
 * Bentuk isian "Tambah baru" dari formulir catat (RANCANGAN §7.3 akhir, §3.2; alur C10; rancangan Tahap 2 §3.4).
 * Aman untuk klien (K-8): hanya zod dan potongan bersama.
 *
 * Nama isian FormData: jenis (bahan | satuan | jenis_kegiatan | pilihan), nama, lalu per jenis:
 * - bahan: satuan_pakai_id (wajib), kemasan_beli_id, isi_per_kemasan, batas_menipis, stok_awal (Pemodal saja ≠ 0);
 * - satuan: tanda_hok (Pemodal saja);
 * - jenis_kegiatan: sub_kategori_upah_id;
 * - pilihan: daftar (kode daftar yang dinyatakan modul).
 * Kolom lain dibuang (whitelist §3.3).
 */
import { z } from "zod";
import { zBool, zDesimal, zId, zIdWajib, zTeksWajib } from "../bersama/form";

export const JENIS_DAFTAR_LAPANGAN = ["bahan", "satuan", "jenis_kegiatan", "pilihan"] as const;
export type JenisDaftarLapangan = (typeof JENIS_DAFTAR_LAPANGAN)[number];

/** Label jenis daftar untuk pesan dan tombol. */
export const LABEL_DAFTAR_LAPANGAN: Record<JenisDaftarLapangan, string> = {
  bahan: "Bahan",
  satuan: "Satuan",
  jenis_kegiatan: "Jenis kegiatan",
  pilihan: "Pilihan",
};

const zNama = (label: string) => zTeksWajib(label, 100);

export const SkemaDaftarLapangan = z.discriminatedUnion(
  "jenis",
  [
    z.object({
      jenis: z.literal("bahan"),
      nama: zNama("Nama bahan"),
      satuan_pakai_id: zIdWajib("satuan pakai"),
      kemasan_beli_id: zId("kemasan beli"),
      isi_per_kemasan: zDesimal("Isi per kemasan", { lebihDari: 0 }),
      batas_menipis: zDesimal("Batas menipis"),
      stok_awal: zDesimal("Stok awal"),
    }),
    z.object({
      jenis: z.literal("satuan"),
      nama: zNama("Nama satuan"),
      tanda_hok: zBool(),
    }),
    z.object({
      jenis: z.literal("jenis_kegiatan"),
      nama: zNama("Nama jenis kegiatan"),
      sub_kategori_upah_id: zId("sub kategori upah"),
    }),
    z.object({
      jenis: z.literal("pilihan"),
      daftar: z.string("Daftar pilihan tidak sah.").regex(/^[a-z0-9_]{1,40}$/, "Daftar pilihan tidak sah."),
      nama: zNama("Nama pilihan"),
    }),
  ],
  { error: "Jenis daftar tidak sah." },
);

export type IsianDaftarLapangan = z.infer<typeof SkemaDaftarLapangan>;
