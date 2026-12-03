/**
 * Klien basis data. HANYA boleh diimpor dari dalam src/inti/akses/ (dijaga aturan ESLint).
 * Semua kueri lain melewati lapisan akses agar selalu tersaring per usaha (RANCANGAN §10).
 */
import { createClient, type Client } from "@libsql/client";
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

/** Membuat koneksi baru dan menjalankan migrasi. Dipakai uji (dengan berkas sementara) dan skrip. */
export async function bukaDb(url: string): Promise<{ client: Client; db: Db }> {
  if (url.startsWith("file:")) {
    const berkas = url.slice("file:".length);
    if (berkas !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(berkas)), { recursive: true });
  }
  const client = createClient({ url });
  await client.execute("PRAGMA foreign_keys = ON");
  if (url.startsWith("file:")) {
    await client.execute("PRAGMA journal_mode = WAL");
    await client.execute("PRAGMA busy_timeout = 5000");
  }
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: FOLDER_MIGRASI });
  return { client, db };
}

/** Koneksi bersama untuk aplikasi. Migrasi dijalankan sekali saat pertama dipakai. */
export async function dbAplikasi(): Promise<Db> {
  if (!g.__sawalaDb) {
    const url = process.env.SAWALA_DB_URL ?? URL_BAWAAN;
    const client = createClient({ url });
    const db = drizzle(client);
    const siap = (async () => {
      if (url.startsWith("file:")) fs.mkdirSync(path.dirname(path.resolve(url.slice(5))), { recursive: true });
      await client.execute("PRAGMA foreign_keys = ON");
      if (url.startsWith("file:")) {
        await client.execute("PRAGMA journal_mode = WAL");
        await client.execute("PRAGMA busy_timeout = 5000");
      }
      await migrate(db, { migrationsFolder: FOLDER_MIGRASI });
    })();
    g.__sawalaDb = { client, db, siap };
  }
  await g.__sawalaDb.siap;
  return g.__sawalaDb.db;
}
