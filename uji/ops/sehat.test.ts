/**
 * `periksaSehat` dan `GET /sehat` (rancangan Tahap 6 §8.2 `uji/ops/sehat.test.ts`, D-5, H-14): DB termigrasi → ok; DB
 * berhenti di 0004 dengan SAWALA_MIGRASI_OTOMATIS=0 → 503 `migrasi`; klien rusak → 503 `db`; isi jawaban tanpa kunci lain.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { bukaDb, folderMigrasi, statusMigrasi, bacaJurnalMigrasi } from "@/inti/akses/db";
import { periksaSehat } from "@/inti/akses/sehat";

const envLama = { ...process.env };
let akar: string;
let berkas0004: string;

function url(p: string) {
  return "file:" + p.split(path.sep).join("/");
}

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-sehat-"));
  const lama = path.join(akar, "drizzle-0004");
  fs.mkdirSync(path.join(lama, "meta"), { recursive: true });
  const jurnal = JSON.parse(fs.readFileSync(path.join(folderMigrasi(), "meta", "_journal.json"), "utf8"));
  jurnal.entries = jurnal.entries.filter((e: { idx: number }) => e.idx <= 4);
  for (const e of jurnal.entries) fs.copyFileSync(path.join(folderMigrasi(), `${e.tag}.sql`), path.join(lama, `${e.tag}.sql`));
  fs.writeFileSync(path.join(lama, "meta", "_journal.json"), JSON.stringify(jurnal));
  berkas0004 = path.join(akar, "db-0004.db");
  const k = createClient({ url: url(berkas0004) });
  await migrate(drizzle(k), { migrationsFolder: lama });
  k.close();
});

afterAll(() => {
  process.env = envLama;
  try {
    fs.rmSync(akar, { recursive: true, force: true });
  } catch {
    /* Windows */
  }
});

describe("periksaSehat", () => {
  it("DB termigrasi → {ok:true}", async () => {
    const { db, client } = await bukaDb(url(path.join(akar, "baru.db")));
    try {
      expect(await periksaSehat(db)).toEqual({ ok: true });
    } finally {
      client.close();
    }
  });

  it("DB berhenti di 0004 (tanpa migrasi otomatis) → {ok:false, sebab:'migrasi'}", async () => {
    const { db, client } = await bukaDb(url(berkas0004), { migrasi: false });
    try {
      expect(await periksaSehat(db)).toEqual({ ok: false, sebab: "migrasi" });
      const st = await statusMigrasi(client);
      expect(st).toMatchObject({ jumlah: 5, terakhir_tag: "0004_tahap5_agronomi", tertinggal: true, lebih_baru: false });
      expect(st.jurnal_jumlah).toBe(bacaJurnalMigrasi().length);
    } finally {
      client.close();
    }
  });

  it("DB tanpa tabel migrasi → 'migrasi'; klien tertutup → 'db'", async () => {
    const kosong = await bukaDb(url(path.join(akar, "kosong.db")), { migrasi: false });
    expect(await periksaSehat(kosong.db)).toEqual({ ok: false, sebab: "migrasi" });
    kosong.client.close();
    expect(await periksaSehat(kosong.db)).toEqual({ ok: false, sebab: "db" });
  });
});

describe("GET /sehat", () => {
  it("SAWALA_MIGRASI_OTOMATIS=0 pada DB 0004 → 503 {ok:false,sebab:'migrasi'}, no-store, tanpa kunci lain", async () => {
    process.env.SAWALA_DB_URL = url(berkas0004);
    process.env.SAWALA_MIGRASI_OTOMATIS = "0";
    const { GET } = await import("@/app/sehat/route");
    const r = await GET();
    expect(r.status).toBe(503);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ ok: false, sebab: "migrasi" });
    // Status migrasi otomatis mati: aplikasi tidak memigrasi DB itu.
    const k = createClient({ url: url(berkas0004) });
    expect((await statusMigrasi(k)).jumlah).toBe(5);
    k.close();
  });

  it("isi jawaban sehat persis {ok:true}", async () => {
    // Satu proses, satu koneksi aplikasi: DB yang sama, kini dimigrasi lewat bukaDb lalu dibaca ulang oleh rute.
    const { client } = await bukaDb(url(berkas0004));
    client.close();
    const { GET } = await import("@/app/sehat/route");
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('{"ok":true}');
  });
});
