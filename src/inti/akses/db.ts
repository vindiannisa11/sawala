/**
 * Klien basis data. HANYA boleh diimpor dari dalam src/inti/akses/ (dijaga aturan ESLint).
 * Semua kueri lain melewati lapisan akses agar selalu tersaring per usaha (RANCANGAN §10).
 *
 * Penulisan serentak (Tahap 2, Kritik 1):
 * - Klien libsql lokal memegang kumpulan koneksi (bawaan 20) dan menjalankan SQL secara sinkron. Transaksi tulis
 *   dibuka sebagai BEGIN IMMEDIATE.
 * - Bila dua transaksi tulis dalam SATU proses berebut kunci tulis, `busy_timeout` tidak menolong: penantian kedua
 *   memblok event loop sehingga transaksi pertama tidak bisa selesai, lalu yang kedua gagal SQLITE_BUSY.
 * - Karena itu setiap klien dibungkus `antreTulis`: transaksi tulis, batch, dan pernyataan tulis tunggal berjalan
 *   bergiliran di dalam proses. Bacaan biasa tidak ikut antre (WAL membolehkan baca bersamaan).
 * - `timeout: 5000` tetap dipasang (berlaku untuk setiap koneksi kumpulan) untuk perebutan antar-proses, misalnya
 *   server dev dan skrip admin pada berkas yang sama.
 * - Di dalam transaksi, selalu pakai objek transaksi itu (`tkx`). Menulis lewat klien luar dari dalam transaksi akan
 *   menunggu dirinya sendiri; penantian seperti itu dihentikan sesudah BATAS_ANTRE_MS dengan galat yang jelas.
 */
import { createClient, type Client, type InStatement, type Transaction, type TransactionMode } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import path from "node:path";
import fs from "node:fs";

export type Db = LibSQLDatabase;
/** Db atau transaksi; keduanya punya API kueri yang sama. */
export type DbAtauTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

type Simpanan = { client: Client; db: Db; siap: Promise<void> };
const g = globalThis as unknown as { __sawalaDb?: Simpanan };

export const URL_BAWAAN = "file:data/sawala.db";

/**
 * Folder migrasi kode (rancangan Tahap 6 D-5): `SAWALA_MIGRASI_DIR`, atau `<cwd>/drizzle`. Dibaca setiap kali dipakai,
 * karena `chdir` server standalone tidak terdokumentasi dan uji mengganti nilainya.
 */
export function folderMigrasi(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.SAWALA_MIGRASI_DIR || path.join(process.cwd(), "drizzle"));
}

/** Migrasi otomatis saat aplikasi mulai (D-5): bawaan ya; `SAWALA_MIGRASI_OTOMATIS=0` = hanya memeriksa (/sehat 503). */
export function migrasiOtomatis(): boolean {
  return process.env.SAWALA_MIGRASI_OTOMATIS !== "0";
}

export type EntriJurnal = { idx: number; when: number; tag: string };

/** Entri jurnal migrasi kode (`meta/_journal.json`), urut menurut idx. */
export function bacaJurnalMigrasi(folder: string = folderMigrasi()): EntriJurnal[] {
  const isi = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ path.join(folder, "meta", "_journal.json"), "utf8")) as { entries?: EntriJurnal[] };
  return [...(isi.entries ?? [])].sort((a, b) => a.idx - b.idx);
}

/**
 * Keadaan skema sebuah basis data dibanding jurnal kode (catatan-ops T14: `__drizzle_migrations.created_at` = `when`).
 * - `jumlah`: baris migrasi terpasang (0 bila tabelnya belum ada).
 * - `tertinggal`: ada entri jurnal yang lebih baru dari migrasi terakhir yang terpasang.
 * - `lebih_baru`: basis data memuat migrasi yang tidak dikenal jurnal ini (aplikasi lebih lama dari datanya).
 */
export type StatusMigrasi = {
  jumlah: number;
  terakhir_when: number | null;
  terakhir_tag: string | null;
  jurnal_jumlah: number;
  jurnal_tag: string | null;
  tertinggal: boolean;
  lebih_baru: boolean;
};

/** Pembaca kueri minimal (klien libsql mentah atau yang dibungkus). */
export type PembacaSql = { execute(sql: string): Promise<{ rows: ArrayLike<Record<string, unknown>> }> };

/**
 * `skema`: nama skema SQLite (bawaan `main`); berkas yang di-ATTACH ke klien penampung dibaca lewat namanya. Skrip
 * memakai ATTACH/DETACH karena di Windows klien libsql yang sudah ditutup masih memegang berkasnya sampai GC, sehingga
 * berkas itu tidak bisa di-rename (dicoba Tahap 6 slice OP).
 */
export async function statusMigrasi(klien: PembacaSql, jurnal: EntriJurnal[] = bacaJurnalMigrasi(), skema = "main"): Promise<StatusMigrasi> {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(skema)) throw new Error("Nama skema tidak sah.");
  const ada = await klien.execute(`select name from ${skema}.sqlite_master where type = 'table' and name = '__drizzle_migrations'`);
  const whens: number[] = [];
  if (ada.rows.length > 0) {
    const r = await klien.execute(`select created_at from ${skema}.__drizzle_migrations`);
    for (const baris of Array.from(r.rows)) whens.push(Number(baris.created_at));
  }
  const dikenal = new Set(jurnal.map((e) => e.when));
  const terakhir = whens.length ? Math.max(...whens) : null;
  const akhirJurnal = jurnal.at(-1) ?? null;
  return {
    jumlah: whens.length,
    terakhir_when: terakhir,
    terakhir_tag: terakhir === null ? null : (jurnal.find((e) => e.when === terakhir)?.tag ?? null),
    jurnal_jumlah: jurnal.length,
    jurnal_tag: akhirJurnal?.tag ?? null,
    tertinggal: akhirJurnal !== null && (terakhir === null || terakhir < akhirJurnal.when),
    lebih_baru: whens.some((w) => !dikenal.has(w)) || whens.length > jurnal.length,
  };
}

/** Pesan baku untuk skema yang tertinggal (skrip admin, D-5). */
export const PESAN_SKEMA_TERTINGGAL = "Skema basis data tertinggal. Jalankan `npm run migrasi` dulu.";

/**
 * Jalur berkas dari URL `file:` (tanpa query), atau null untuk URL lain dan `:memory:`. `%XX` didekode seperti libsql
 * mendekodenya, agar pemeriksaan `existsSync` dan berkas yang dibuka libsql selalu jalur yang sama (perbaikan tinjauan);
 * `%` yang tidak sah dibiarkan apa adanya.
 */
export function berkasDariUrl(url: string): string | null {
  if (!url.startsWith("file:")) return null;
  const tanpaQuery = url.slice("file:".length).split("?")[0];
  if (!tanpaQuery || tanpaQuery === ":memory:") return null;
  try {
    return decodeURIComponent(tanpaQuery);
  } catch {
    return tanpaQuery;
  }
}

/** Batas tunggu giliran menulis di dalam satu proses. */
export const BATAS_ANTRE_MS = 30_000;
/** Busy timeout SQLite untuk setiap koneksi (perebutan antar-proses). */
const BUSY_TIMEOUT_MS = 5000;

/** Kunci giliran sederhana (FIFO) untuk penulisan dalam satu proses. */
class Giliran {
  #sibuk = false;
  #antre: { jalan: () => void; batal: (e: Error) => void; waktu: ReturnType<typeof setTimeout> }[] = [];

  ambil(): Promise<() => void> {
    if (!this.#sibuk) {
      this.#sibuk = true;
      return Promise.resolve(this.#pelepas());
    }
    return new Promise((resolve, reject) => {
      const entri = {
        jalan: () => {
          clearTimeout(entri.waktu);
          resolve(this.#pelepas());
        },
        batal: (e: Error) => reject(e),
        waktu: setTimeout(() => {
          const i = this.#antre.indexOf(entri);
          if (i >= 0) this.#antre.splice(i, 1);
          reject(new Error("Basis data sedang sibuk terlalu lama. Coba lagi."));
        }, BATAS_ANTRE_MS),
      };
      this.#antre.push(entri);
    });
  }

  #pelepas(): () => void {
    let sudah = false;
    return () => {
      if (sudah) return;
      sudah = true;
      const berikut = this.#antre.shift();
      if (berikut) berikut.jalan();
      else this.#sibuk = false;
    };
  }
}

/** Pernyataan yang hanya membaca (tidak perlu antre). Selain ini dianggap menulis. */
const POLA_BACA = /^\s*(select\b|explain\b|pragma\s+[\w.]+\s*(\(\s*[\w"']*\s*\))?\s*;?\s*$)/i;

function sqlDari(stmt: InStatement | string): string {
  return typeof stmt === "string" ? stmt : stmt.sql;
}

/**
 * Membungkus klien libsql agar penulisan dalam satu proses bergiliran (lihat komentar berkas).
 * Bentuk klien tetap sama, sehingga drizzle dan migrator tidak tahu bedanya.
 */
export function antreTulis(asli: Client): Client {
  const giliran = new Giliran();
  const denganGiliran = async <R>(kerja: () => Promise<R>): Promise<R> => {
    const lepas = await giliran.ambil();
    try {
      return await kerja();
    } finally {
      lepas();
    }
  };

  async function transaksi(mode?: TransactionMode): Promise<Transaction> {
    if (mode === "read") return asli.transaction(mode);
    const lepas = await giliran.ambil();
    let tx: Transaction;
    try {
      tx = await (mode === undefined ? asli.transaction() : asli.transaction(mode));
    } catch (e) {
      lepas();
      throw e;
    }
    const commit = tx.commit.bind(tx);
    const rollback = tx.rollback.bind(tx);
    const close = tx.close.bind(tx);
    return Object.assign(tx, {
      commit: async () => {
        try {
          await commit();
        } finally {
          lepas();
        }
      },
      rollback: async () => {
        try {
          await rollback();
        } finally {
          lepas();
        }
      },
      close: () => {
        try {
          close();
        } finally {
          lepas();
        }
      },
    });
  }

  return new Proxy(asli, {
    get(sasaran, nama, penerima) {
      switch (nama) {
        case "transaction":
          return transaksi;
        case "execute":
          return (stmt: InStatement | string, args?: unknown) => {
            const jalan = () => (args === undefined ? sasaran.execute(stmt as InStatement) : sasaran.execute(stmt as string, args as never));
            return POLA_BACA.test(sqlDari(stmt)) ? jalan() : denganGiliran(jalan);
          };
        case "batch":
          return (stmts: Parameters<Client["batch"]>[0], mode?: TransactionMode) =>
            mode === "read" ? sasaran.batch(stmts, mode) : denganGiliran(() => sasaran.batch(stmts, mode));
        case "migrate":
          return (stmts: InStatement[]) => denganGiliran(() => sasaran.migrate(stmts));
        case "executeMultiple":
          return (s: string) => denganGiliran(() => sasaran.executeMultiple(s));
        default: {
          const v = Reflect.get(sasaran, nama, penerima);
          return typeof v === "function" ? v.bind(sasaran) : v;
        }
      }
    },
  });
}

/**
 * Klien libsql (D-6): `SAWALA_DB_TOKEN` diteruskan sebagai `authToken` untuk URL jarak jauh (`libsql://`, `https://`).
 * Token tidak pernah dicatat atau dimasukkan ke pesan galat.
 */
function bukaKlien(url: string): Client {
  const token = url.startsWith("file:") ? undefined : process.env.SAWALA_DB_TOKEN || undefined;
  return antreTulis(createClient({ url, timeout: BUSY_TIMEOUT_MS, ...(token ? { authToken: token } : {}) }));
}

export type OpsiBukaDb = {
  /** Jalankan migrasi (bawaan ya). Skrip admin memakai `false` lalu memeriksa `statusMigrasi` (D-5). */
  migrasi?: boolean;
  /** Folder migrasi (bawaan `folderMigrasi()`). */
  folder?: string;
};

/** Membuat koneksi baru dan (bawaan) menjalankan migrasi. Dipakai uji (dengan berkas sementara) dan skrip. */
export async function bukaDb(url: string, opsi: OpsiBukaDb = {}): Promise<{ client: Client; db: Db }> {
  const berkas = berkasDariUrl(url);
  // turbopackIgnore: jalur dari SAWALA_DB_URL saat berjalan; tanpa ini build standalone melacak seluruh proyek,
  // termasuk folder data/ (slice D Tahap 6).
  if (berkas) fs.mkdirSync(path.dirname(path.resolve(/*turbopackIgnore: true*/ berkas)), { recursive: true });
  const client = bukaKlien(url);
  await client.execute("PRAGMA foreign_keys = ON");
  if (url.startsWith("file:")) {
    await client.execute("PRAGMA journal_mode = WAL");
    await client.execute(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  }
  const db = drizzle(client);
  if (opsi.migrasi !== false) await migrate(db, { migrationsFolder: opsi.folder ?? folderMigrasi() });
  return { client, db };
}

/**
 * Koneksi bersama untuk aplikasi. Migrasi dijalankan sekali saat pertama dipakai, kecuali `SAWALA_MIGRASI_OTOMATIS=0`
 * (D-5: hanya memeriksa; `/sehat` menjawab 503 `migrasi` bila tertinggal). Bila penyiapan gagal (mis. berkas terkunci),
 * simpanan dibuang agar permintaan berikutnya mencoba lagi, bukan menolak selamanya.
 */
export async function dbAplikasi(): Promise<Db> {
  if (!g.__sawalaDb) {
    const url = process.env.SAWALA_DB_URL ?? URL_BAWAAN;
    const client = bukaKlien(url);
    const db = drizzle(client);
    const siap = (async () => {
      const berkas = berkasDariUrl(url);
      if (berkas) fs.mkdirSync(path.dirname(path.resolve(/*turbopackIgnore: true*/ berkas)), { recursive: true });
      await client.execute("PRAGMA foreign_keys = ON");
      if (url.startsWith("file:")) {
        await client.execute("PRAGMA journal_mode = WAL");
        await client.execute(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
      }
      if (migrasiOtomatis()) await migrate(db, { migrationsFolder: folderMigrasi() });
    })();
    const simpanan: Simpanan = { client, db, siap };
    g.__sawalaDb = simpanan;
    siap.catch(() => {
      if (g.__sawalaDb === simpanan) {
        g.__sawalaDb = undefined;
        try {
          client.close();
        } catch {
          /* klien sudah tertutup */
        }
      }
    });
  }
  await g.__sawalaDb.siap;
  return g.__sawalaDb.db;
}
