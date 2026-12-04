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
const FOLDER_MIGRASI = path.join(process.cwd(), "drizzle");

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

function bukaKlien(url: string): Client {
  return antreTulis(createClient({ url, timeout: BUSY_TIMEOUT_MS }));
}

/** Membuat koneksi baru dan menjalankan migrasi. Dipakai uji (dengan berkas sementara) dan skrip. */
export async function bukaDb(url: string): Promise<{ client: Client; db: Db }> {
  if (url.startsWith("file:")) {
    const berkas = url.slice("file:".length);
    if (berkas !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(berkas)), { recursive: true });
  }
  const client = bukaKlien(url);
  await client.execute("PRAGMA foreign_keys = ON");
  if (url.startsWith("file:")) {
    await client.execute("PRAGMA journal_mode = WAL");
    await client.execute(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  }
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: FOLDER_MIGRASI });
  return { client, db };
}

/** Koneksi bersama untuk aplikasi. Migrasi dijalankan sekali saat pertama dipakai. */
export async function dbAplikasi(): Promise<Db> {
  if (!g.__sawalaDb) {
    const url = process.env.SAWALA_DB_URL ?? URL_BAWAAN;
    const client = bukaKlien(url);
    const db = drizzle(client);
    const siap = (async () => {
      if (url.startsWith("file:")) fs.mkdirSync(path.dirname(path.resolve(url.slice(5))), { recursive: true });
      await client.execute("PRAGMA foreign_keys = ON");
      if (url.startsWith("file:")) {
        await client.execute("PRAGMA journal_mode = WAL");
        await client.execute(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
      }
      await migrate(db, { migrationsFolder: FOLDER_MIGRASI });
    })();
    g.__sawalaDb = { client, db, siap };
  }
  await g.__sawalaDb.siap;
  return g.__sawalaDb.db;
}
