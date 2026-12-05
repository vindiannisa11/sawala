/**
 * Bentuk isian Catat kegiatan dan Tandai selesai (rancangan Tahap 2 §3.4; alur S2, S7). Dipakai formulir (klien) dan
 * perintah (server); server tetap penentu. Aman untuk klien (K-8): hanya zod, potongan bersama, dan jenis.
 *
 * Nama isian FormData:
 * - id (ubah), tanggal, unit_id (kosong = Umum), jenis_kegiatan_id, uraian, jumlah_pekerja, pekerja_harian, porsi_hok,
 *   status (selesai | rencana), kondisi;
 * - atribut.<kunci> = id pilihan (kunci dinyatakan modul lewat Modul.layar.atributKegiatan);
 * - bahan.N.bahan_id, bahan.N.jumlah (dalam satuan pakai);
 * - foto (berkas, boleh berulang), hapus_foto (id lampiran lama, boleh berulang; hanya saat ubah).
 *
 * Hanya bentuk yang ditolak di sini. Kebiasaan formulir (jenis kegiatan wajib, porsi ≤ 4, bahan tidak kembar, jumlah
 * bahan > 0) BUKAN aturan server, karena setiap baris workbook nyata harus tetap diterima (§3.2 "Hard errors vs
 * warnings"); yang menyimpang diberi peringatan.
 */
import { z } from "zod";
import { zBool, zBulat, zDesimal, zId, zIdWajib, zTanggal, zTanggalWajib, zTeks } from "../bersama/form";
import type { STATUS_KEGIATAN as STATUS_SKEMA } from "../../skema/operasional";

/** Sama dengan STATUS_KEGIATAN di skema; disalin agar formulir klien tidak memuat drizzle. Jenisnya diperiksa di bawah. */
export const STATUS_KEGIATAN = ["selesai", "rencana"] as const satisfies typeof STATUS_SKEMA;

/** Batas atas yang masuk akal (bukan aturan usaha): menangkap salah ketik seperti 15 juta pekerja. */
export const MAKS_PEKERJA = 999;
export const MAKS_PORSI_HOK = 100;
/** Porsi HOK di atas ini diberi peringatan (tombol formulir: ½ · 1 · 2 · lainnya). */
export const PORSI_HOK_LAZIM = 4;

const kosong = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

/** Larik dari isian yang bisa satu nilai atau larik (FormData dengan kunci berulang). */
function larik(v: unknown): unknown[] {
  if (v === undefined || v === null || v === "") return [];
  return Array.isArray(v) ? v : [v];
}

const zBarisBahan = z.object({
  bahan_id: zId("bahan"),
  jumlah: zDesimal("Jumlah bahan"),
});

/** Baris bahan: baris yang sepenuhnya kosong dibuang; jumlah tanpa bahan ditolak. */
const zDaftarBahan = z
  .preprocess(larik, z.array(zBarisBahan, "Daftar bahan tidak sah.").max(50, "Bahan terlalu banyak (paling banyak 50 baris)."))
  .transform((baris, ctx) => {
    const hasil: { bahan_id: string; jumlah: number | null }[] = [];
    for (const b of baris) {
      if (b.bahan_id === null) {
        if (b.jumlah !== null) ctx.addIssue({ code: "custom", message: "Pilih bahan untuk setiap jumlah yang diisi." });
        continue;
      }
      hasil.push({ bahan_id: b.bahan_id, jumlah: b.jumlah });
    }
    return hasil;
  });

/** Atribut modul: { kunci: id pilihan }. Kunci yang tidak dinyatakan modul dibuang server; nilai kosong dibuang. */
const zAtribut = z
  .preprocess((v) => (kosong(v) ? {} : v), z.record(z.string(), z.unknown(), "Isian atribut tidak sah."))
  .transform((o, ctx) => {
    const hasil: Record<string, string> = {};
    for (const [k, v] of Object.entries(o)) {
      if (kosong(v)) continue;
      if (typeof v !== "string" || v.length > 100 || !/^[a-z0-9_]{1,40}$/.test(k)) {
        ctx.addIssue({ code: "custom", message: "Pilihan atribut tidak sah." });
        continue;
      }
      hasil[k] = v;
    }
    return hasil;
  });

const zFoto = z.preprocess(
  larik,
  z.array(z.instanceof(Blob, { message: "Foto tidak sah." }), "Foto tidak sah.").max(3, "Paling banyak 3 foto per catatan."),
);

const zIdLarik = z.preprocess(larik, z.array(z.string("Foto lama tidak sah.").min(1).max(100), "Foto lama tidak sah.").max(10));

/** Isian Catat kegiatan (baru dan ubah). */
export const SkemaKegiatan = z.object({
  id: zId("kegiatan"),
  tanggal: zTanggalWajib("Tanggal"),
  unit_id: zId("lahan"),
  jenis_kegiatan_id: zId("jenis kegiatan"),
  uraian: zTeks("Uraian", 200),
  jumlah_pekerja: zBulat("Jumlah pekerja", { maks: MAKS_PEKERJA }),
  pekerja_harian: zBool(),
  porsi_hok: zDesimal("Porsi HOK", { maks: MAKS_PORSI_HOK }),
  status: z.preprocess((v) => (kosong(v) ? "selesai" : v), z.enum(STATUS_KEGIATAN, "Status kegiatan tidak sah.")),
  kondisi: zTeks("Kondisi", 500),
  atribut: zAtribut,
  bahan: zDaftarBahan,
  foto: zFoto,
  hapus_foto: zIdLarik,
  /**
   * Kaitan ke baris modul (rancangan Tahap 6 D-27; misalnya baris timeline "Catat dari jadwal"). `zId` memetakan "tidak
   * dikirim" dan "kosong" sama-sama ke null; perintah membedakan keduanya dari isian mentah (`rujukanDikirim`): kunci
   * yang tidak ada = nilai tersimpan tetap (Ubah biasa, Tandai selesai), kunci kosong = kaitan dilepas.
   */
  rujukan_modul: zId("baris jadwal"),
});

export type IsianKegiatan = z.infer<typeof SkemaKegiatan>;

/** Apakah isian mentah membawa kunci `rujukan_modul` (dikirim formulir, walau kosong). */
export function rujukanDikirim(isian: unknown): boolean {
  return !!isian && typeof isian === "object" && Object.prototype.hasOwnProperty.call(isian, "rujukan_modul");
}

/**
 * Isian Tandai selesai (alur S7). Isian yang kosong memakai nilai rencana:
 * - tanggal kosong → tanggal rencana bila ≤ hari ini, selain itu hari ini;
 * - jumlah_pekerja / porsi_hok kosong → nilai rencana; pekerja_harian hanya berubah bila dikirim;
 * - bahan tidak dikirim → bahan rencana tetap; `tanpa_bahan` = hapus semua bahan rencana.
 */
export const SkemaTandaiSelesai = z.object({
  id: zIdWajib("kegiatan"),
  tanggal: zTanggal("Tanggal"),
  jumlah_pekerja: zBulat("Jumlah pekerja", { maks: MAKS_PEKERJA }),
  pekerja_harian: z.preprocess((v) => (v === undefined || v === null ? undefined : v), zBool().optional()),
  porsi_hok: zDesimal("Porsi HOK", { maks: MAKS_PORSI_HOK }),
  bahan: zDaftarBahan.optional(),
  tanpa_bahan: zBool(),
  foto: zFoto,
});

export type IsianTandaiSelesai = z.infer<typeof SkemaTandaiSelesai>;

/** Isian Hapus kegiatan. */
export const SkemaHapusKegiatan = z.object({ id: zIdWajib("kegiatan") });
