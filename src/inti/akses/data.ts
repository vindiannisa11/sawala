/**
 * Akses data milik usaha. Setiap fungsi:
 * - menyaring dengan `usaha_id` konteks (baca, ubah, hapus) atau memaksakannya (buat),
 * - memeriksa izin tindakan sebelum menulis,
 * - memeriksa bahwa setiap rujukan menunjuk baris hidup di usaha yang sama,
 * - mencatat riwayat dalam transaksi yang sama dengan perubahan.
 *
 * Kode di luar src/inti/akses tidak boleh membuat kueri sendiri.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { and, eq, ne, isNull, getTableName, getTableColumns, sql, type SQL } from "drizzle-orm";
import { getTableConfig, type SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { DbAtauTx } from "./db";
import { riwayat } from "../skema/akun";
import { pengaturan_usaha, kategori, sub_kategori, pilihan } from "../skema/induk";
import { PEMILIK_LAMPIRAN } from "../skema/pembukuan";
import { kegiatan } from "../skema/operasional";
import { buangBerkasTertunda, lupakanBerkasTertunda, pindahkanBerkasTertunda } from "./berkas";
import { type Konteks, wajibBoleh } from "./konteks";
import type { Tindakan } from "./izin";
import { semuaTabelUsaha, tabelUsahaBernama, tindakanTabelSah, type TabelUsaha } from "./tabel";
import { AksesDitolak, GalatData, TidakDitemukan } from "./galat";
import { waktuSekarang } from "../skema/kolom";

type Baris<T extends TabelUsaha> = T["$inferSelect"];
type Isian<T extends TabelUsaha> = Partial<Omit<T["$inferInsert"], KolomSistem>>;

const KOLOM_SISTEM = ["id", "usaha_id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "dihapus_pada"] as const;
type KolomSistem = (typeof KOLOM_SISTEM)[number];

/** Saringan dasar: milik usaha konteks dan belum dihapus. */
function milikUsaha(kx: Konteks, tabel: TabelUsaha, termasukTerhapus = false): SQL {
  const syarat = [eq(tabel.usaha_id, kx.usaha_id)];
  if (!termasukTerhapus) syarat.push(isNull(tabel.dihapus_pada));
  return and(...syarat)!;
}

export type OpsiDaftar = {
  termasukTerhapus?: boolean;
  /** Saringan tambahan; selalu digabung dengan saringan usaha. */
  saring?: SQL;
  urut?: (SQLiteColumn | SQL)[];
  batas?: number;
};

export async function daftar<T extends TabelUsaha>(kx: Konteks, tabel: T, opsi: OpsiDaftar = {}): Promise<Baris<T>[]> {
  let q: any = kx.db
    .select()
    .from(tabel as any)
    .where(opsi.saring ? and(milikUsaha(kx, tabel, opsi.termasukTerhapus), opsi.saring) : milikUsaha(kx, tabel, opsi.termasukTerhapus));
  if (opsi.urut?.length) q = q.orderBy(...opsi.urut);
  if (opsi.batas) q = q.limit(opsi.batas);
  return (await q) as Baris<T>[];
}

export async function ambil<T extends TabelUsaha>(
  kx: Konteks,
  tabel: T,
  id: string,
  opsi: { termasukTerhapus?: boolean; db?: DbAtauTx } = {},
): Promise<Baris<T> | null> {
  const rows = (await (opsi.db ?? kx.db)
    .select()
    .from(tabel as any)
    .where(and(eq(tabel.id, id), milikUsaha(kx, tabel, opsi.termasukTerhapus)))
    .limit(1)) as Baris<T>[];
  return rows[0] ?? null;
}

/** Hanya kolom milik tabel, tanpa kolom sistem. */
function bersihkan(tabel: TabelUsaha, nilai: Record<string, unknown>): Record<string, unknown> {
  const kolom = getTableColumns(tabel);
  const hasil: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(nilai)) {
    if ((KOLOM_SISTEM as readonly string[]).includes(k)) continue;
    if (!(k in kolom)) continue;
    if (v === undefined) continue;
    hasil[k] = v;
  }
  return hasil;
}

/** Nama kolom TS (kunci objek) untuk sebuah kolom. */
function kunciKolom(tabel: TabelUsaha, kolom: SQLiteColumn): string | undefined {
  for (const [k, c] of Object.entries(getTableColumns(tabel))) if (c === kolom || c.name === kolom.name) return k;
  return undefined;
}

/**
 * Memeriksa rujukan majemuk (usaha_id, kolom) → tabel lain: baris tujuan harus ada di usaha ini dan
 * belum dihapus. Basis data juga menolak rujukan lintas usaha; pemeriksaan ini memberi pesan yang jelas
 * dan menolak rujukan ke baris yang sudah dihapus lunak.
 */
async function periksaRujukan(kx: Konteks, db: DbAtauTx, tabel: TabelUsaha, nilai: Record<string, unknown>) {
  const { foreignKeys } = getTableConfig(tabel);
  for (const fk of foreignKeys) {
    const r = fk.reference();
    if (r.columns.length !== 2 || r.columns[0].name !== "usaha_id") continue;
    const k = kunciKolom(tabel, r.columns[1] as SQLiteColumn);
    if (!k || !(k in nilai)) continue;
    const v = nilai[k];
    if (v === null) continue;
    if (typeof v !== "string") throw new GalatData(`Rujukan ${k} tidak sah.`);
    const tujuan = r.foreignTable as unknown as TabelUsaha;
    const ada = await db
      .select({ id: tujuan.id })
      .from(tujuan as any)
      .where(and(eq(tujuan.id, v), eq(tujuan.usaha_id, kx.usaha_id), isNull(tujuan.dihapus_pada)))
      .limit(1);
    if (!ada.length) throw new GalatData(`Pilihan pada kolom ${k} tidak ditemukan di kebun ini.`);
  }
}

/**
 * Lampiran menunjuk pemiliknya lewat (pemilik_jenis, pemilik_id) tanpa kunci asing, karena pemiliknya
 * bisa beberapa tabel. Pemeriksaan ini menggantikan kunci asing itu: pemilik harus baris hidup di kebun ini.
 */
async function periksaPemilikLampiran(
  kx: Konteks,
  db: DbAtauTx,
  tabel: TabelUsaha,
  isi: Record<string, unknown>,
  lama?: Record<string, unknown>,
) {
  if (getTableName(tabel) !== "lampiran") return;
  if (lama && !("pemilik_jenis" in isi) && !("pemilik_id" in isi)) return;
  const jenis = isi.pemilik_jenis ?? lama?.pemilik_jenis;
  const id = isi.pemilik_id ?? lama?.pemilik_id;
  const tujuan = typeof jenis === "string" && (PEMILIK_LAMPIRAN as readonly string[]).includes(jenis) ? tabelUsahaBernama(jenis) : undefined;
  if (!tujuan || typeof id !== "string") throw new GalatData("Pemilik lampiran tidak sah.");
  const ada = await db
    .select({ id: tujuan.id })
    .from(tujuan as any)
    .where(and(eq(tujuan.id, id), eq(tujuan.usaha_id, kx.usaha_id), isNull(tujuan.dihapus_pada)))
    .limit(1);
  if (!ada.length) throw new GalatData("Catatan pemilik lampiran tidak ditemukan di kebun ini.");
}

async function catatRiwayat(
  db: DbAtauTx,
  kx: Konteks,
  tabel: TabelUsaha,
  baris_id: string,
  aksi: "buat" | "ubah" | "hapus" | "pulihkan",
  sebelum: unknown,
  sesudah: unknown,
) {
  await db.insert(riwayat).values({
    usaha_id: kx.usaha_id,
    pengguna_id: kx.pengguna.id,
    tabel: getTableName(tabel),
    baris_id,
    aksi,
    sebelum: sebelum == null ? null : JSON.stringify(sebelum),
    sesudah: sesudah == null ? null : JSON.stringify(sesudah),
  });
}

function terjemahkanGalatDb(e: unknown): never {
  const pesan = String((e as any)?.message ?? e) + String((e as any)?.cause?.message ?? "");
  if (pesan.includes("FOREIGN KEY")) throw new GalatData("Rujukan tidak sah untuk kebun ini.");
  if (pesan.includes("UNIQUE")) throw new GalatData("Data yang sama sudah ada.");
  throw e;
}

/**
 * Menjalankan fungsi dalam satu transaksi. Dipakai untuk menulis beberapa baris sekaligus.
 * Bila `kx` sudah konteks transaksi, transaksi bersarang menjadi savepoint.
 * Berkas lampiran yang ditulis di dalamnya (berkas.ts) dihapus lagi bila transaksi gagal.
 */
export async function dalamTransaksi<R>(kx: Konteks, fn: (tkx: Konteks & { db: any }) => Promise<R>): Promise<R> {
  let txDipakai: object | null = null;
  try {
    const hasil = await kx.db.transaction(async (tx) => {
      txDipakai = tx;
      return fn({ ...kx, db: tx as any });
    });
    if (txDipakai) {
      if (typeof (kx.db as any).rollback === "function") pindahkanBerkasTertunda(txDipakai, kx.db);
      else lupakanBerkasTertunda(txDipakai);
    }
    return hasil;
  } catch (e) {
    if (txDipakai) await buangBerkasTertunda(txDipakai);
    throw e;
  }
}

/**
 * Sub kategori jatah (K-3): bila baris hasil akhir bertanda jatah, sub harus berjenis piutang_pengelola, kategorinya
 * berperan kasbon_pengelola, dan tidak ada baris hidup lain yang bertanda. Berlaku untuk semua jalur tulis
 * (penyunting daftar, isi awal, perintah lain).
 */
async function periksaTandaJatah(kx: Konteks, db: DbAtauTx, tabel: TabelUsaha, isi: Record<string, unknown>, lama?: Record<string, unknown>) {
  if ((tabel as unknown) !== (sub_kategori as unknown)) return;
  const akhir = { ...(lama ?? {}), ...isi };
  if (akhir.tanda_jatah !== true) return;
  if (akhir.jenis !== "piutang_pengelola") {
    throw new GalatData("Sub kategori jatah mingguan harus berjenis Piutang Pengelola.");
  }
  const [kat] = await db
    .select({ peran: kategori.peran })
    .from(kategori)
    .where(and(eq(kategori.id, String(akhir.kategori_id)), eq(kategori.usaha_id, kx.usaha_id), isNull(kategori.dihapus_pada)))
    .limit(1);
  if (kat?.peran !== "kasbon_pengelola") {
    throw new GalatData("Sub kategori jatah mingguan harus berada di kategori berperan Kasbon Pengelola.");
  }
  const lain = await db
    .select({ id: sub_kategori.id, nama: sub_kategori.nama })
    .from(sub_kategori)
    .where(
      and(
        eq(sub_kategori.usaha_id, kx.usaha_id),
        isNull(sub_kategori.dihapus_pada),
        eq(sub_kategori.tanda_jatah, true),
        lama?.id ? ne(sub_kategori.id, String(lama.id)) : undefined,
      ),
    )
    .limit(1);
  if (lain.length) {
    throw new GalatData(`Sub kategori jatah mingguan sudah ditandai: ${lain[0].nama}. Lepas tandanya dulu.`);
  }
}

/**
 * Apakah sebuah pilihan dipakai sebagai nilai atribut kegiatan hidup (JSON `kegiatan.atribut`, Tahap 2 K-15).
 * Mencari di semua nilai atribut, sehingga inti tidak perlu tahu kunci atribut yang dinyatakan modul.
 */
export async function pilihanDipakaiAtribut(kx: Konteks, pilihan_id: string, db: DbAtauTx = kx.db): Promise<boolean> {
  const ada = await db.all<{ n: number }>(sql`
    SELECT 1 AS n FROM ${kegiatan},
      json_each(CASE WHEN json_valid(${kegiatan.atribut}) THEN ${kegiatan.atribut} ELSE '{}' END) AS isi
    WHERE ${kegiatan.usaha_id} = ${kx.usaha_id}
      AND ${kegiatan.dihapus_pada} IS NULL
      AND isi.value = ${pilihan_id}
    LIMIT 1`);
  return ada.length > 0;
}

/**
 * Peta tindakan per tabel modul (rancangan Tahap 5 D-6; kritik bocor W-1): verba di luar peta, atau kolom `ubah` di luar
 * allowlist tindakan itu, ditolak sebelum basis data dibaca. Pesan tanpa angka. Tabel tanpa peta (inti) tidak diperiksa.
 */
function wajibTindakanTabel(tabel: TabelUsaha, verba: "buat" | "ubah" | "hapus", tindakan: Tindakan, isi?: Record<string, unknown>) {
  if (!tindakanTabelSah(getTableName(tabel), verba, tindakan, isi ? Object.keys(isi) : [])) throw new AksesDitolak();
}

export async function buat<T extends TabelUsaha>(kx: Konteks, tindakan: Tindakan, tabel: T, nilai: Isian<T>): Promise<Baris<T>> {
  wajibBoleh(kx, tindakan);
  wajibTindakanTabel(tabel, "buat", tindakan);
  const isi = bersihkan(tabel, nilai as Record<string, unknown>);
  const kerja = async (db: DbAtauTx) => {
    await periksaRujukan(kx, db, tabel, isi);
    await periksaPemilikLampiran(kx, db, tabel, isi);
    await periksaTandaJatah(kx, db, tabel, isi);
    const [baru] = (await db
      .insert(tabel as any)
      .values({ ...isi, usaha_id: kx.usaha_id, dibuat_oleh: kx.pengguna.id } as any)
      .returning()) as Baris<T>[];
    await catatRiwayat(db, kx, tabel, (baru as any).id, "buat", null, baru);
    return baru;
  };
  try {
    return await jalankan(kx, kerja);
  } catch (e) {
    if (e instanceof GalatData) throw e;
    terjemahkanGalatDb(e);
  }
}

export type OpsiUbah<T extends TabelUsaha> = {
  /**
   * Pemeriksaan tambahan atas baris lama, misalnya "hanya entri sendiri" dan kunci musim. Lempar galat untuk menolak.
   * Berjalan di dalam transaksi tulis. `baru` = nilai yang akan disimpan (sudah dibersihkan) pada `ubah`; kosong
   * pada `hapus`.
   */
  syarat?: (lama: Baris<T>, baru?: Record<string, unknown>) => void | Promise<void>;
};

export async function ubah<T extends TabelUsaha>(
  kx: Konteks,
  tindakan: Tindakan,
  tabel: T,
  id: string,
  nilai: Isian<T>,
  opsi: OpsiUbah<T> = {},
): Promise<Baris<T>> {
  wajibBoleh(kx, tindakan);
  const isi = bersihkan(tabel, nilai as Record<string, unknown>);
  wajibTindakanTabel(tabel, "ubah", tindakan, isi);
  const kerja = async (db: DbAtauTx) => {
    const lama = await ambil(kx, tabel, id, { db });
    if (!lama) throw new TidakDitemukan();
    await opsi.syarat?.(lama, isi);
    await periksaRujukan(kx, db, tabel, isi);
    await periksaPemilikLampiran(kx, db, tabel, isi, lama as Record<string, unknown>);
    await periksaTandaJatah(kx, db, tabel, isi, lama as Record<string, unknown>);
    const [baru] = (await db
      .update(tabel as any)
      .set({ ...isi, diubah_pada: waktuSekarang() } as any)
      .where(and(eq(tabel.id, id), eq(tabel.usaha_id, kx.usaha_id), isNull(tabel.dihapus_pada)))
      .returning()) as Baris<T>[];
    if (!baru) throw new TidakDitemukan();
    await catatRiwayat(db, kx, tabel, id, "ubah", lama, baru);
    return baru;
  };
  try {
    return await jalankan(kx, kerja);
  } catch (e) {
    if (e instanceof GalatData || e instanceof TidakDitemukan) throw e;
    terjemahkanGalatDb(e);
  }
}

/**
 * Apakah baris ini dirujuk baris hidup lain di usaha yang sama. Mencari lewat kunci tamu majemuk
 * semua tabel terdaftar, sehingga tabel modul ikut diperiksa.
 */
export async function sudahDipakai(kx: Konteks, tabel: TabelUsaha, id: string, db: DbAtauTx = kx.db): Promise<boolean> {
  // pengaturan_usaha bukan tabel data biasa (tanpa hapus lunak) tetapi ikut merujuk, misalnya musim berjalan.
  const perujuk: any[] = [...semuaTabelUsaha(), pengaturan_usaha];
  for (const lain of perujuk) {
    for (const fk of getTableConfig(lain).foreignKeys) {
      const r = fk.reference();
      if (r.foreignTable !== (tabel as any) || r.columns.length !== 2) continue;
      const kol = r.columns[1] as SQLiteColumn;
      const syarat = [eq(lain.usaha_id, kx.usaha_id), eq(kol, id)];
      if (lain.dihapus_pada) syarat.push(isNull(lain.dihapus_pada));
      const ada = await db
        .select({ n: sql<number>`1` })
        .from(lain as any)
        .where(and(...syarat))
        .limit(1);
      if (ada.length) return true;
    }
  }
  return false;
}

/**
 * Hapus lunak. Baris induk yang sudah dipakai tidak bisa dihapus, hanya dinonaktifkan (§5.7).
 */
export async function hapus<T extends TabelUsaha>(
  kx: Konteks,
  tindakan: Tindakan,
  tabel: T,
  id: string,
  opsi: OpsiUbah<T> = {},
): Promise<void> {
  wajibBoleh(kx, tindakan);
  wajibTindakanTabel(tabel, "hapus", tindakan);
  await jalankan(kx, async (db) => {
    const lama = await ambil(kx, tabel, id, { db });
    if (!lama) throw new TidakDitemukan();
    await opsi.syarat?.(lama);
    if ((tabel as unknown) === (pilihan as unknown) && (await pilihanDipakaiAtribut(kx, id, db))) {
      throw new GalatData("Pilihan ini dipakai di catatan kegiatan sehingga tidak bisa dihapus. Nonaktifkan saja.");
    }
    if (await sudahDipakai(kx, tabel, id, db)) {
      throw new GalatData(
        "aktif" in getTableColumns(tabel)
          ? "Data ini sudah dipakai sehingga tidak bisa dihapus. Nonaktifkan saja."
          : "Data ini masih dirujuk data lain sehingga tidak bisa dihapus.",
      );
    }
    const kini = waktuSekarang();
    await db
      .update(tabel as any)
      .set({ dihapus_pada: kini, diubah_pada: kini } as any)
      .where(and(eq(tabel.id, id), eq(tabel.usaha_id, kx.usaha_id), isNull(tabel.dihapus_pada)));
    await catatRiwayat(db, kx, tabel, id, "hapus", lama, null);
  });
}

/** Menjalankan kerja dalam transaksi; bila konteks sudah di dalam transaksi, pakai transaksi itu. */
async function jalankan<R>(kx: Konteks, kerja: (db: DbAtauTx) => Promise<R>): Promise<R> {
  const db: any = kx.db;
  if (typeof db.rollback === "function") return kerja(db); // sudah transaksi
  return kx.db.transaction(async (tx) => kerja(tx));
}

/** Baris riwayat usaha ini, terbaru dulu. Hanya Pemodal (tindakan lihat_riwayat). */
export async function riwayatUsaha(kx: Konteks, opsi: { tabel?: string; baris_id?: string; batas?: number } = {}) {
  wajibBoleh(kx, "lihat_riwayat");
  const syarat = [eq(riwayat.usaha_id, kx.usaha_id)];
  if (opsi.tabel) syarat.push(eq(riwayat.tabel, opsi.tabel));
  if (opsi.baris_id) syarat.push(eq(riwayat.baris_id, opsi.baris_id));
  return kx.db
    .select()
    .from(riwayat)
    .where(and(...syarat))
    .orderBy(sql`${riwayat.waktu} desc`)
    .limit(opsi.batas ?? 200);
}
