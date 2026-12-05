/**
 * Skema isian perintah tanam, parameter tanam, fase, dan pustaka (rancangan Tahap 5 §4.1; catatan data §4.A-§4.E;
 * keputusan kritik: bocor S-3, S-5; cocok S-9). Aman untuk klien (K-8): hanya zod dan potongan skema bersama, tanpa
 * lapisan akses dan tanpa mesin hitung (pemeriksaan daftar sensitivitas dengan `SkemaDaftarAngka` ada di parameter.ts).
 *
 * Semua skema `.strict()`: Server Action memilih kolomnya sendiri (pola `buku/aset/aksi.ts`, `teksIsian`), sehingga
 * kolom kiriman (`kunci_kirim`, `pengguna_draf`, `usaha_draf`) tidak pernah sampai ke perintah.
 *
 * Batas angka adalah batas kewajaran, bukan isi tanaman (cocok S-9): HST mulai fase, umur panen, dan hari rambut ke
 * panen paling besar `BATAS_HARI` (3.650 hari, cukup untuk tanaman tahunan).
 */
import { z } from "zod";
import { uraiDesimal } from "../../../inti/angka";
import { zBool, zBulat, zDesimal, zId, zIdWajib, zRupiah, zTanggal, zTanggalWajib, zTeks, zTeksWajib } from "../../../inti/catat/bersama/form";
import {
  PESAN_POTENSI_TERBALIK,
  PESAN_RAMBUT_TERBALIK,
  PESAN_SALIN_SAMA,
  PESAN_SALIN_SATU_SUMBER,
  PESAN_UMUR_TERBALIK,
  pesanDaftarBanyak,
  pesanDaftarKembar,
  pesanDaftarTidakSah,
} from "./teks";

/** Batas atas HST mulai fase, umur panen, dan hari rambut ke panen (cocok S-9). */
export const BATAS_HARI = 3650;
/** Paling banyak lahan per kiriman Atur lahan yang ikut. */
export const BATAS_LAHAN_IKUT = 200;
/** Paling banyak angka per daftar sensitivitas (catatan data §4.B). */
export const BATAS_DAFTAR_SENSITIVITAS = 20;
/** Batas panjang teks (catatan data §4). */
export const PANJANG = { varietas: 80, catatan: 500, nama_fase: 60, judul: 120, isi: 20_000, sumber: 300 } as const;
/** Batas atas produktivitas dan potensi hasil (ton/ha), batas kewajaran. */
const BATAS_TON_HA = 1000;

/** Larik id (satu teks juga diterima, pola FormData); kosong → []; dibuat unik dengan urutan tetap. */
function zDaftarId(label: string, maks: number) {
  return z.preprocess(
    (v) => {
      if (v === undefined || v === null || v === "") return [];
      const larik = Array.isArray(v) ? v : [v];
      return [...new Set(larik.filter((x) => !(typeof x === "string" && x.trim() === "")).map((x) => (typeof x === "string" ? x.trim() : x)))];
    },
    z
      .array(z.string(`Pilihan ${label} tidak sah.`).min(1).max(100, `Pilihan ${label} tidak sah.`), `Pilihan ${label} tidak sah.`)
      .max(maks, `Paling banyak ${maks} ${label} sekaligus.`),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Tanam
// ---------------------------------------------------------------------------------------------------------------

/** Atur lahan yang ikut musim (D-20, D-5): himpunan akhir lahan yang ikut. Kosong = tidak ada baris (semua lahan aktif). */
export const SkemaAturLahanMusim = z
  .object({
    siklus_id: zIdWajib("musim"),
    unit_ids: zDaftarId("lahan", BATAS_LAHAN_IKUT),
    yakin: zBool().optional(),
  })
  .strict();
export type IsianAturLahanMusim = z.infer<typeof SkemaAturLahanMusim>;

/**
 * Catat tanggal tanam, keluar rambut, varietas, catatan (D-4, D-5). Kunci yang TIDAK dikirim = tidak berubah;
 * teks kosong ("") = dikosongkan (NULL). `siklus_id` dan `unit_id` hanya kunci pencarian, tidak pernah ditulis.
 */
export const SkemaCatatTanam = z
  .object({
    siklus_id: zIdWajib("musim"),
    unit_id: zIdWajib("lahan"),
    tanggal_tanam: zTanggal("Tanggal tanam").optional(),
    tanggal_keluar_rambut: zTanggal("Tanggal keluar rambut").optional(),
    varietas: zTeks("Varietas", PANJANG.varietas).optional(),
    catatan: zTeks("Catatan", PANJANG.catatan).optional(),
  })
  .strict();
export type IsianCatatTanam = z.infer<typeof SkemaCatatTanam>;

/**
 * Catat keluar rambut dari Hari ini (bocor S-3 pilihan a: daring saja). Musim dan tanggal WAJIB dikirim klien (lembar
 * mengisi hari ini sebagai bawaan); server menolak bila musim itu bukan lagi musim berjalan atau sudah ditutup.
 */
export const SkemaCatatKeluarRambut = z
  .object({
    siklus_id: zIdWajib("musim"),
    unit_id: zIdWajib("lahan"),
    tanggal_keluar_rambut: zTanggalWajib("Tanggal keluar rambut"),
  })
  .strict();
export type IsianCatatKeluarRambut = z.infer<typeof SkemaCatatKeluarRambut>;

// ---------------------------------------------------------------------------------------------------------------
// Parameter tanam
// ---------------------------------------------------------------------------------------------------------------

/**
 * Daftar angka sensitivitas sebagai teks "4; 6; 8" (titik koma, karena koma adalah tanda desimal). Kosong → null
 * (daftar bawaan mesin). Hasil: angka positif unik, urut naik, paling banyak `BATAS_DAFTAR_SENSITIVITAS`.
 * Larik angka juga diterima (uji, salin).
 */
export function zDaftarSensitivitas(label: string) {
  const TIDAK_SAH = Number.NaN;
  return z
    .preprocess((v) => {
      if (v === undefined || v === null) return null;
      if (Array.isArray(v)) return v.map((x) => (typeof x === "number" ? x : TIDAK_SAH));
      if (typeof v !== "string") return [TIDAK_SAH];
      const bagian = v
        .split(/[;\n]/)
        .map((s) => s.trim())
        .filter((s) => s !== "");
      if (!bagian.length) return null;
      return bagian.map((s) => uraiDesimal(s) ?? TIDAK_SAH);
    }, z.array(z.number(pesanDaftarTidakSah(label)), pesanDaftarTidakSah(label)).nullable())
    .superRefine((d, ctx) => {
      if (d === null) return;
      if (d.length === 0 || d.some((n) => !Number.isFinite(n) || !(n > 0) || n > 1e12)) {
        ctx.addIssue({ code: "custom", message: pesanDaftarTidakSah(label) });
        return;
      }
      if (d.length > BATAS_DAFTAR_SENSITIVITAS) ctx.addIssue({ code: "custom", message: pesanDaftarBanyak(label, BATAS_DAFTAR_SENSITIVITAS) });
      if (new Set(d).size !== d.length) ctx.addIssue({ code: "custom", message: pesanDaftarKembar(label) });
    })
    .transform((d) => (d === null ? null : [...d].sort((a, b) => a - b)));
}

/**
 * Simpan parameter tanam satu musim (upsert, satu baris per musim). Formulir lengkap: kolom yang kosong atau tidak
 * dikirim ditulis NULL ("kosong: dipakai bawaan" di layar).
 */
export const SkemaParameterTanam = z
  .object({
    siklus_id: zIdWajib("musim"),
    umur_panen_awal_hst: zBulat("Umur panen awal", { min: 1, maks: BATAS_HARI }),
    umur_panen_akhir_hst: zBulat("Umur panen akhir", { min: 1, maks: BATAS_HARI }),
    hari_rambut_ke_panen_awal: zBulat("Hari rambut ke panen awal", { min: 1, maks: BATAS_HARI }),
    hari_rambut_ke_panen_akhir: zBulat("Hari rambut ke panen akhir", { min: 1, maks: BATAS_HARI }),
    potensi_hasil_min_ton_ha: zDesimal("Potensi hasil minimum", { lebihDari: 0, maks: BATAS_TON_HA }),
    potensi_hasil_maks_ton_ha: zDesimal("Potensi hasil maksimum", { lebihDari: 0, maks: BATAS_TON_HA }),
    produktivitas_acuan_ton_ha: zDesimal("Produktivitas acuan", { lebihDari: 0, maks: BATAS_TON_HA }),
    harga_jual_acuan_per_kg: zRupiah("Harga jual acuan", { lebihDari: 0 }),
    harga_jual_proyeksi_per_kg: zRupiah("Harga jual proyeksi", { lebihDari: 0 }),
    sensitivitas_produktivitas: zDaftarSensitivitas("Daftar produktivitas"),
    sensitivitas_harga: zDaftarSensitivitas("Daftar harga jual"),
  })
  .strict()
  .superRefine((p, ctx) => {
    const terbalik = (a: number | null, b: number | null) => a != null && b != null && b < a;
    if (terbalik(p.umur_panen_awal_hst, p.umur_panen_akhir_hst)) ctx.addIssue({ code: "custom", message: PESAN_UMUR_TERBALIK });
    if (terbalik(p.hari_rambut_ke_panen_awal, p.hari_rambut_ke_panen_akhir)) ctx.addIssue({ code: "custom", message: PESAN_RAMBUT_TERBALIK });
    if (terbalik(p.potensi_hasil_min_ton_ha, p.potensi_hasil_maks_ton_ha)) ctx.addIssue({ code: "custom", message: PESAN_POTENSI_TERBALIK });
  });
export type IsianParameterTanam = z.infer<typeof SkemaParameterTanam>;

/** Sumber salin: tepat satu dari musim lain atau templat (bocor S-5), ke musim tujuan yang berbeda. */
function skemaSalin() {
  return z
    .object({
      dari_siklus_id: zId("musim sumber").optional(),
      dari_templat_id: zId("templat").optional(),
      ke_siklus_id: zIdWajib("musim tujuan"),
    })
    .strict()
    .superRefine((s, ctx) => {
      const n = (s.dari_siklus_id ? 1 : 0) + (s.dari_templat_id ? 1 : 0);
      if (n !== 1) ctx.addIssue({ code: "custom", message: PESAN_SALIN_SATU_SUMBER });
      else if (s.dari_siklus_id && s.dari_siklus_id === s.ke_siklus_id) ctx.addIssue({ code: "custom", message: PESAN_SALIN_SAMA });
    });
}

export const SkemaSalinParameterTanam = skemaSalin();
export type IsianSalin = z.infer<typeof SkemaSalinParameterTanam>;

// ---------------------------------------------------------------------------------------------------------------
// Fase
// ---------------------------------------------------------------------------------------------------------------

const kolomFase = {
  nama: zTeksWajib("Nama fase", PANJANG.nama_fase),
  hst_mulai: zBulat("HST mulai", { min: 0, maks: BATAS_HARI }),
  tanda_panen: zBool(),
  tanda_rambut: zBool(),
  /** Kosong: di akhir daftar (tambah) atau tetap (ubah). */
  urutan: zBulat("Urutan", { maks: 1_000_000 }).optional(),
};

export const SkemaTambahFase = z.object({ siklus_id: zIdWajib("musim"), ...kolomFase }).strict();
export type IsianTambahFase = z.infer<typeof SkemaTambahFase>;

/** Ubah fase: musimnya tidak bisa dipindah (tidak ada `siklus_id` di isian). */
export const SkemaUbahFase = z.object({ id: zIdWajib("fase"), ...kolomFase }).strict();
export type IsianUbahFase = z.infer<typeof SkemaUbahFase>;

export const SkemaHapusFase = z.object({ id: zIdWajib("fase") }).strict();

/** Urutan baru seluruh fase satu musim (semua id fase hidup musim itu, masing-masing sekali). */
export const SkemaUrutkanFase = z
  .object({
    siklus_id: zIdWajib("musim"),
    ids: z.preprocess(
      (v) => (v === undefined || v === null || v === "" ? [] : Array.isArray(v) ? v : [v]),
      z.array(z.string("Pilihan fase tidak sah.").min(1).max(100, "Pilihan fase tidak sah."), "Pilihan fase tidak sah.").min(1, "Pilih fase yang diurutkan.").max(500, "Terlalu banyak fase."),
    ),
  })
  .strict();
export type IsianUrutkanFase = z.infer<typeof SkemaUrutkanFase>;

export const SkemaSalinFase = skemaSalin();

// ---------------------------------------------------------------------------------------------------------------
// Pustaka (D-21: teks polos)
// ---------------------------------------------------------------------------------------------------------------

const kolomPustaka = {
  judul: zTeksWajib("Judul", PANJANG.judul),
  isi: zTeksWajib("Isi", PANJANG.isi),
  sumber: zTeks("Sumber", PANJANG.sumber),
};

export const SkemaTambahPustaka = z.object(kolomPustaka).strict();
export const SkemaUbahPustaka = z.object({ id: zIdWajib("halaman pustaka"), ...kolomPustaka }).strict();
export const SkemaHapusPustaka = z.object({ id: zIdWajib("halaman pustaka") }).strict();
export type IsianPustaka = z.infer<typeof SkemaTambahPustaka>;
