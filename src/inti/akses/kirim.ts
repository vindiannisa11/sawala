/**
 * Kiriman sekali tulis (Tahap 2, K-1): kiriman ulang dengan kunci yang sama tidak menulis lagi.
 *
 * - Kunci: 32 heks acak, dibuat HP saat formulir atau lembar dibuka. Berlaku per (usaha, pengguna, kunci).
 * - Buku `kiriman_klien` hanya ditulis di sini, dengan insert langsung di akhir transaksi yang sama dengan kerja
 *   (bukan lewat `buat`: tanpa riwayat). Kerja yang gagal tidak meninggalkan baris buku.
 * - Transaksi tulis bergiliran dalam satu proses (db.ts) dan BEGIN IMMEDIATE antar-proses, sehingga kiriman ganda
 *   yang datang bersamaan berjalan berurutan dan yang kedua membaca hasil yang pertama.
 * - Jaring kedua: bila insert buku tetap bentrok UNIQUE, galat itu ditangkap sebelum diterjemahkan, lalu hasil
 *   pemenangnya dibaca ulang.
 * - Di dalam `kerja`, pakai HANYA konteks transaksi `tkx`. Memanggil `hitungUsaha`/`muatDataUsaha` dengan konteks
 *   luar dari dalam kerja akan menunggu transaksi ini sendiri.
 */
import { and, eq } from "drizzle-orm";
import type { Db, DbAtauTx } from "./db";
import type { Konteks } from "./konteks";
import { kiriman_klien } from "../skema/kiriman";
import { dalamTransaksi } from "./data";
import { GalatData } from "./galat";

export const POLA_KUNCI_KIRIM = /^[0-9a-f]{32}$/;

/** Id baris yang ditulis satu kiriman (nama bebas, misalnya { transaksi: "...", nota: "..." }). */
export type IdKiriman = Record<string, string>;

export type HasilSekaliKirim<H extends IdKiriman> = { hasil: H; ulang: boolean };

type BarisKiriman = { jenis: string; hasil: string };

async function bacaKiriman(db: DbAtauTx, kx: Konteks, kunci: string): Promise<BarisKiriman | null> {
  const [b] = await db
    .select({ jenis: kiriman_klien.jenis, hasil: kiriman_klien.hasil })
    .from(kiriman_klien)
    .where(and(eq(kiriman_klien.usaha_id, kx.usaha_id), eq(kiriman_klien.pengguna_id, kx.pengguna.id), eq(kiriman_klien.kunci, kunci)))
    .limit(1);
  return b ?? null;
}

function uraiHasil<H extends IdKiriman>(b: BarisKiriman, jenis: string): H {
  if (b.jenis !== jenis) throw new GalatData("Kunci kiriman ini sudah dipakai untuk catatan lain. Muat ulang formulir.");
  return JSON.parse(b.hasil) as H;
}

/** Apakah galat ini bentrok UNIQUE pada buku kiriman (bukan pada tabel lain). */
export function galatKunciKembar(e: unknown): boolean {
  const teks = (x: unknown) => String((x as { message?: unknown })?.message ?? "");
  const pesan = teks(e) + " " + teks((e as { cause?: unknown })?.cause);
  return pesan.includes("UNIQUE") && pesan.includes("kiriman_klien");
}

/**
 * Menjalankan `kerja` sekali per kunci. Kiriman pertama menulis dan mengembalikan `ulang: false`; kiriman berikutnya
 * dengan kunci yang sama (pengguna dan usaha yang sama) tidak menjalankan kerja dan mengembalikan id yang sama
 * dengan `ulang: true`. `kunci` kosong hanya untuk uji yang memanggil perintah langsung.
 */
export async function sekaliKirim<H extends IdKiriman>(
  kx: Konteks,
  kunci: string | undefined,
  jenis: string,
  kerja: (tkx: Konteks) => Promise<H>,
): Promise<HasilSekaliKirim<H>> {
  if (kunci === undefined) return { hasil: await dalamTransaksi(kx, kerja), ulang: false };
  if (!POLA_KUNCI_KIRIM.test(kunci)) throw new GalatData("Kunci kiriman tidak sah. Muat ulang formulir.");
  if (!jenis) throw new GalatData("Jenis kiriman kosong.");
  try {
    return await dalamTransaksi(kx, async (tkx) => {
      const ada = await bacaKiriman(tkx.db, tkx, kunci);
      if (ada) return { hasil: uraiHasil<H>(ada, jenis), ulang: true };
      const hasil = await kerja(tkx);
      await tkx.db.insert(kiriman_klien).values({
        usaha_id: kx.usaha_id,
        pengguna_id: kx.pengguna.id,
        kunci,
        jenis,
        hasil: JSON.stringify(hasil),
      });
      return { hasil, ulang: false };
    });
  } catch (e) {
    if (!galatKunciKembar(e)) throw e;
    const pemenang = await bacaKiriman(kx.db, kx, kunci);
    if (!pemenang) throw e;
    return { hasil: uraiHasil<H>(pemenang, jenis), ulang: true };
  }
}

/**
 * Seperti `sekaliKirim`, untuk kiriman yang MEMBUAT usahanya sendiri (Buat kebun), sehingga belum ada konteks usaha.
 * Kunci dicari per pengguna di semua usaha; baris buku ditulis dengan `usaha_id` yang dikembalikan `kerja` (usaha
 * baru itu). Indeks UNIQUE (usaha, pengguna, kunci) tidak menangkap kembaran lintas usaha, tetapi pencarian dan
 * penulisan berada di satu transaksi tulis yang bergiliran (db.ts), jadi kiriman ganda tetap berurutan dan yang kedua
 * membaca hasil yang pertama. `kunci` kosong hanya untuk skrip dan uji yang memanggil langsung.
 */
export async function sekaliKirimPengguna<H extends IdKiriman>(
  db: Db,
  pengguna_id: string,
  kunci: string | undefined,
  jenis: string,
  kerja: (tx: DbAtauTx) => Promise<{ usaha_id: string; hasil: H }>,
): Promise<HasilSekaliKirim<H>> {
  if (kunci === undefined) return { hasil: (await db.transaction((tx) => kerja(tx))).hasil, ulang: false };
  if (!POLA_KUNCI_KIRIM.test(kunci)) throw new GalatData("Kunci kiriman tidak sah. Muat ulang formulir.");
  if (!jenis) throw new GalatData("Jenis kiriman kosong.");
  return db.transaction(async (tx) => {
    const [ada] = await tx
      .select({ jenis: kiriman_klien.jenis, hasil: kiriman_klien.hasil })
      .from(kiriman_klien)
      .where(and(eq(kiriman_klien.pengguna_id, pengguna_id), eq(kiriman_klien.kunci, kunci)))
      .limit(1);
    if (ada) return { hasil: uraiHasil<H>(ada, jenis), ulang: true };
    const { usaha_id, hasil } = await kerja(tx);
    await tx.insert(kiriman_klien).values({ usaha_id, pengguna_id, kunci, jenis, hasil: JSON.stringify(hasil) });
    return { hasil, ulang: false };
  });
}

/**
 * Hasil kiriman terdahulu pengguna ini di usaha ini (misalnya baris pertama nota untuk `kunci_asal`), atau null bila
 * kunci itu belum sampai ke server. Kiriman pengguna lain atau kebun lain tidak pernah terbaca.
 */
export async function hasilKiriman(kx: Konteks, kunci: string): Promise<{ jenis: string; hasil: IdKiriman } | null> {
  if (!POLA_KUNCI_KIRIM.test(kunci)) return null;
  const b = await bacaKiriman(kx.db, kx, kunci);
  return b ? { jenis: b.jenis, hasil: JSON.parse(b.hasil) as IdKiriman } : null;
}
