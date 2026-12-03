import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import "@/modul";
import { bukaDb } from "@/inti/akses/db";

/** Basis data sementara di folder temp, dengan migrasi terpasang. */
export async function dbUji() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-uji-"));
  const { client, db } = await bukaDb("file:" + path.join(folder, "uji.db").split(path.sep).join("/"));
  return {
    db,
    tutup: () => {
      client.close();
      try {
        fs.rmSync(folder, { recursive: true, force: true });
      } catch {
        /* Windows kadang masih mengunci berkas WAL */
      }
    },
  };
}
