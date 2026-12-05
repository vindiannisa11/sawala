/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Cadangan dan pulihkan pulang-pergi (rancangan Tahap 6 §8.2; kritik aman A-2, A-3, A-4, A-5, A-9, AB-8..AB-12, H-13).
 * Semua berkas di folder temp; `data/` tidak pernah disentuh.
 *
 * Kebun: `siapkanDuaKebun` (Kebun A dengan isi awal jagung manis, Kebun B diisi satu baris di setiap tabel usaha lewat
 * `isiSemuaTabel`), 2 foto, sesi dari undangan, 1 undangan terbuka + yang sudah dipakai, 1 baris `percobaan_masuk`, 1
 * baris `jejak_akun`. (Penyimpangan dari §8.2: kebun agronomi Tahap 5 tidak ikut, karena pengenalnya tetap dan butuh
 * basis data sendiri; `isiSemuaTabel` sudah menyentuh setiap tabel usaha, termasuk tabel modul.)
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import "@/modul";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { bukaDb, bacaJurnalMigrasi, berkasDariUrl, folderMigrasi } from "@/inti/akses/db";
import { buatCadangan, bacaStatusCadangan, samarkanUrl, urlBerkasDb, GalatCadangan, type ManifestCadangan } from "@/inti/akses/cadangan";
import { pulihkanCadangan, kembalikanPindahan, GalatPulihkan } from "@/inti/akses/pulihkan";
import { siapkanDuaKebun, isiSemuaTabel } from "../bantu/kebun";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 7]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 9]);
const HARI = 86_400_000;
const SAAT0 = new Date("2026-12-05T14:00:00Z"); // 21:00 WIB
const envLama = { ...process.env };

let akar: string;
let berkasDir: string;
let sumber: string;
let urlSumber: string;
let tujuan: string;
let client: Client;
let db: A.Db;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let foto: string[];
let pertama: Awaited<ReturnType<typeof buatCadangan>>;
let portTertutup: number;
let nomor = 0;

/** Folder baru di bawah akar uji. */
function folder(nama: string): string {
  const p = path.join(akar, `${nama}-${++nomor}`);
  fs.mkdirSync(p, { recursive: true });
  return p;
}

async function hitungSemua(k2: Client): Promise<Record<string, number>> {
  const nama = (await k2.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'")).rows.map((r) => String(r.name));
  const hasil: Record<string, number> = {};
  for (const n of nama) hasil[n] = Number((await k2.execute(`select count(*) as n from "${n}"`)).rows[0].n);
  return hasil;
}

async function denganKlien<T>(berkas: string, kerja: (k2: Client) => Promise<T>): Promise<T> {
  const k2 = createClient({ url: urlBerkasDb(berkas) });
  try {
    return await kerja(k2);
  } finally {
    k2.close();
  }
}

/** Mengekstrak sawala.db.gz sebuah snapshot ke berkas sementara. */
function ekstrak(snap: string): string {
  const ke = path.join(folder("ekstrak"), "sawala.db");
  fs.writeFileSync(ke, zlib.gunzipSync(fs.readFileSync(path.join(snap, "sawala.db.gz"))));
  return ke;
}

function salinFolder(asal: string): string {
  const ke = path.join(folder("salin"), path.basename(asal));
  fs.cpSync(asal, ke, { recursive: true });
  return ke;
}

/** Opsi mode ganti yang aman di laptop pengembang: /sehat di port yang pasti tertutup, tanpa fuser. */
function opsiGantiAman() {
  return { ganti: true, ya: true, alamatSehat: [`http://127.0.0.1:${portTertutup}/sehat`], periksaPemegang: () => "bebas" as const };
}

async function portBebas(): Promise<number> {
  const s = http.createServer();
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", () => r()));
  const port = (s.address() as any).port as number;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
}

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-ops-"));
  berkasDir = path.join(akar, "berkas");
  process.env.SAWALA_BERKAS_DIR = berkasDir;
  delete process.env.SAWALA_URL;
  sumber = path.join(akar, "sumber", "sawala.db");
  urlSumber = urlBerkasDb(sumber);
  ({ client, db } = await bukaDb(urlSumber));
  k = await siapkanDuaKebun(db);
  await isiSemuaTabel(k.kxB);
  foto = [(await A.simpanBerkasLampiran(k.kxA, JPEG)).berkas, (await A.simpanBerkasLampiran(k.kxA, PNG)).berkas];
  await A.buatUndanganPemodalBaru(db, k.admin, "Pemodal Terbuka");
  await db.insert(S.percobaan_masuk).values({ kunci: "p:uji|ip:uji", gagal: 2, mulai_ms: Date.now(), kunci_sampai_ms: null });
  await db.insert(S.jejak_akun).values({ pengguna_id: k.pemodalA.id, jenis: "masuk", ip_ringkas: "192.168.1.0/24", ua_ringkas: "uji", waktu_ms: SAAT0.getTime() - HARI });
  tujuan = folder("cadangan");
  portTertutup = await portBebas();
  pertama = await buatCadangan({ url: urlSumber, tujuan, berkasDir, saat: SAAT0 });
});

afterAll(() => {
  client?.close();
  process.env = envLama;
  try {
    fs.rmSync(akar, { recursive: true, force: true });
  } catch {
    /* Windows kadang masih mengunci berkas */
  }
});

describe("cadangan", () => {
  it("manifest: integritas, migrasi, sha256, foto, dan hitungan baris per tabel sama dengan sumber", async () => {
    const m = pertama.manifest;
    const jurnal = bacaJurnalMigrasi();
    expect(pertama.ok).toBe(true);
    expect(m.integritas).toBe("ok");
    expect(m.curiga).toBeUndefined();
    expect(m.migrasi.jumlah).toBe(jurnal.length);
    expect(m.migrasi.terakhir_tag).toBe(jurnal.at(-1)!.tag);
    expect(m.migrasi.terakhir_tag).toBe("0005_tahap6_bersama");
    expect(m.stempel).toBe("20261205-2100");
    expect(path.basename(pertama.folder)).toBe("sawala-20261205-2100");
    expect(m.db.sha256).toBe(await A.sha256BerkasCadangan(path.join(pertama.folder, "sawala.db.gz")));
    expect(m.berkas.jumlah).toBe(2);
    expect(m.berkas.daftar.map((d) => d.kunci).sort()).toEqual([...foto].sort());
    expect(m.baris).toEqual(await hitungSemua(client));
    expect(m.baris.sesi).toBeGreaterThan(0);
    expect(m.baris.percobaan_masuk).toBeGreaterThanOrEqual(1);
    expect(m.baris.jejak_akun).toBeGreaterThanOrEqual(1);
    // Baris lampiran isiSemuaTabel menunjuk "x.jpg" yang tidak ada: peringatan, bukan gagal.
    expect(m.foto_hilang).toEqual(["x.jpg"]);
    expect(fs.readdirSync(pertama.folder).sort()).toEqual(["berkas", "manifest.json", "sawala.db.gz"]);
    expect(JSON.stringify(m)).not.toMatch(/sandi|token_hash/);
  });

  it("terakhir.json dibaca untuk kartu /admin", async () => {
    const st = await bacaStatusCadangan(tujuan);
    expect(st).toMatchObject({ stempel: "20261205-2100", dibuat_wib: "2026-12-05 21:00", waktu_ms: SAAT0.getTime(), ok: true, jenis_url: "file" });
    expect(await bacaStatusCadangan(null)).toBeNull();
    expect(await bacaStatusCadangan(folder("kosong"))).toBeNull();
  });

  it("cadangan kedua: foto di-hard-link dan mewarisi sha256; menit yang sama mendapat akhiran -2", async () => {
    const t = folder("cadangan-dua");
    const a = await buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: SAAT0 });
    const b = await buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: new Date(SAAT0.getTime() + HARI) });
    // Tanpa rotasi: rotasi harian akan melepas b (hari yang sama, c lebih baru).
    const c = await buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: new Date(SAAT0.getTime() + HARI), rotasi: false });
    expect(path.basename(c.folder)).toBe("sawala-20261206-2100-2");
    expect(b.manifest.berkas.daftar).toEqual(a.manifest.berkas.daftar);
    const nlink = fs.statSync(path.join(b.folder, "berkas", ...foto[0].split("/"))).nlink;
    if (nlink === 1) console.warn("Sistem berkas tanpa hard link: foto disalin (uji nlink dilewati).");
    else expect(nlink).toBeGreaterThan(1);
    expect(b.ringkasan).toMatch(/2 foto \(0 baru\)/);
  });

  it("snapshot saat transaksi tulis terbuka: baris yang belum di-commit tidak ikut; salinan lolos integritas", async () => {
    const kl = createClient({ url: urlSumber });
    const tx = await kl.transaction("write");
    try {
      await tx.execute("insert into percobaan_masuk (kunci, gagal, mulai_ms) values ('belum-commit', 1, 1)");
      const h = await buatCadangan({ url: urlSumber, tujuan: folder("cadangan-tx"), berkasDir, saat: SAAT0 });
      expect(h.manifest.integritas).toBe("ok");
      const n = await denganKlien(ekstrak(h.folder), async (k2) => (await k2.execute("select count(*) as n from percobaan_masuk where kunci = 'belum-commit'")).rows[0].n);
      expect(Number(n)).toBe(0);
    } finally {
      await tx.rollback();
      kl.close();
    }
  });

  it("A-2: sumber tidak ada → ditolak tanpa membuat berkas; jalur relatif ditolak; tanpa migrasi ditolak", async () => {
    const hilang = path.join(akar, "tidak-ada", "sawala.db");
    const t = folder("cadangan-tolak");
    await expect(buatCadangan({ url: urlBerkasDb(hilang), tujuan: t, berkasDir })).rejects.toThrow(GalatCadangan);
    expect(fs.existsSync(hilang)).toBe(false);
    expect(fs.existsSync(path.dirname(hilang))).toBe(false);
    await expect(buatCadangan({ url: "file:data/sawala.db", tujuan: t, berkasDir })).rejects.toThrow(/relatif/);

    const tanpaSkema = path.join(folder("tanpa-skema"), "x.db");
    await denganKlien(tanpaSkema, (k2) => k2.execute("create table a (x)"));
    await expect(buatCadangan({ url: urlBerkasDb(tanpaSkema), tujuan: t, berkasDir })).rejects.toThrow(/migrasi/);
    expect(fs.readdirSync(t)).toEqual([]);
  });

  it("A-2: snapshot kosong sesudah snapshot berisi → curiga, keluar gagal, rotasi tidak menghapus apa pun", async () => {
    const t = folder("cadangan-curiga");
    for (let i = 0; i < 10; i++) await buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: new Date(SAAT0.getTime() + i * HARI), rotasi: false });
    const kosong = path.join(folder("kosong-db"), "sawala.db");
    const bk = await bukaDb(urlBerkasDb(kosong));
    bk.client.close();
    const h = await buatCadangan({ url: urlBerkasDb(kosong), tujuan: t, berkasDir: folder("berkas-kosong"), saat: new Date(SAAT0.getTime() + 10 * HARI) });
    expect(h.ok).toBe(false);
    expect(h.manifest.curiga).toBe(true);
    expect(h.manifest.catatan!.join(" ")).toMatch(/pengguna/);
    expect(h.dihapus).toEqual([]);
    expect(fs.readdirSync(t).filter((n) => n.startsWith("sawala-"))).toHaveLength(11);
    expect((await bacaStatusCadangan(t))!.ok).toBe(false);
    // Putaran sehat berikutnya merotasi, tetapi snapshot curiga tidak pernah ikut dihitung/dihapus.
    const lagi = await buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: new Date(SAAT0.getTime() + 11 * HARI) });
    expect(lagi.ok).toBe(true);
    expect(lagi.dihapus.length).toBeGreaterThan(0);
    expect(fs.existsSync(h.folder)).toBe(true);
  });

  it("AB-10: kunci folder yang masih baru menolak; kunci basi (> 2 jam) diambil alih", async () => {
    const t = folder("cadangan-kunci");
    fs.writeFileSync(path.join(t, ".kunci"), "{}");
    await expect(buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: SAAT0 })).rejects.toThrow(/sedang berjalan/);
    const lama = new Date(Date.now() - 3 * 60 * 60 * 1000);
    fs.utimesSync(path.join(t, ".kunci"), lama, lama);
    const h = await buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: SAAT0 });
    expect(h.ok).toBe(true);
    expect(fs.existsSync(path.join(t, ".kunci"))).toBe(false);
  });

  it.skipIf(process.platform === "win32")("AB-9: folder snapshot 0700 dan berkasnya 0600 (POSIX)", () => {
    expect(fs.statSync(pertama.folder).mode & 0o777).toBe(0o700);
    expect(fs.statSync(path.join(pertama.folder, "manifest.json")).mode & 0o777).toBe(0o600);
  });

  it("H-13: token libsql tidak pernah muncul di pesan maupun sumber yang disamarkan", async () => {
    const url = "libsql://kebun-uji.contoh.invalid?authToken=RAHASIA-xyz";
    await expect(buatCadangan({ url, tujuan: folder("libsql"), berkasDir })).rejects.toThrow(/penyedia/);
    try {
      await buatCadangan({ url, tujuan: folder("libsql"), berkasDir });
    } catch (e) {
      expect((e as Error).message).not.toContain("RAHASIA");
    }
    expect(samarkanUrl(url)).toBe("libsql://kebun-uji.contoh.invalid");
    expect(samarkanUrl("https://u:sandi@db.contoh.invalid/x?authToken=RAHASIA")).toBe("https://db.contoh.invalid/x");
    expect(samarkanUrl("file:/srv/sawala.db?mode=ro")).toBe("file:/srv/sawala.db");
  });
});

describe("pulihkan (latihan)", () => {
  let ke: string;
  let berkasKe: string;
  let sesudah: Record<string, number>;
  let hasil: Awaited<ReturnType<typeof pulihkanCadangan>>;

  beforeAll(async () => {
    const f = folder("latih");
    ke = path.join(f, "sawala.db");
    berkasKe = path.join(f, "berkas");
    hasil = await pulihkanCadangan({ dari: pertama.folder, ke, berkasKe, urlHidup: urlSumber });
    sesudah = await denganKlien(ke, hitungSemua);
  });

  it("integritas; setiap tabel sama kecuali sesi = 0, percobaan_masuk = 0, riwayat + 1 + satu per usaha", async () => {
    expect(hasil.ok).toBe(true);
    expect(hasil.mode).toBe("latihan");
    expect(hasil.sebelum_pulih).toBeNull();
    expect(hasil.akun_diketatkan).toEqual([]);
    const asli = pertama.manifest.baris;
    const nUsaha = asli.usaha;
    expect(nUsaha).toBe(2);
    expect(sesudah.sesi).toBe(0);
    expect(sesudah.percobaan_masuk).toBe(0);
    expect(sesudah.riwayat).toBe(asli.riwayat + 1 + nUsaha);
    const lain = (b: Record<string, number>) => Object.fromEntries(Object.entries(b).filter(([n]) => !["sesi", "percobaan_masuk", "riwayat"].includes(n)));
    expect(lain(sesudah)).toEqual(lain(asli));
    await denganKlien(ke, async (k2) => {
      expect((await k2.execute("PRAGMA integrity_check")).rows[0].integrity_check).toBe("ok");
      expect((await k2.execute("PRAGMA foreign_key_check")).rows).toHaveLength(0);
      const sistem = (await k2.execute("select usaha_id, pengguna_id, baris_id, aksi from riwayat where tabel = 'sistem'")).rows;
      expect(sistem).toHaveLength(1 + nUsaha);
      expect(sistem.every((r) => r.pengguna_id === null && r.baris_id === "pulih-20261205-2100" && r.aksi === "ubah")).toBe(true);
      expect(sistem.filter((r) => r.usaha_id === null)).toHaveLength(1);
    });
  });

  it("undangan terbuka dikedaluwarsakan (baris tetap); undangan yang sudah dipakai tidak berubah", async () => {
    const { db: d2, client: c2 } = await bukaDb(urlBerkasDb(ke), { migrasi: false });
    try {
      const semua = await d2.select().from(S.undangan);
      const kini = new Date().toISOString();
      const terbuka = semua.find((u) => u.nama_usulan === "Pemodal Terbuka")!;
      expect(terbuka.kedaluwarsa <= kini).toBe(true);
      expect(A.alasanTidakSah(terbuka)).toMatch(/kedaluwarsa/);
      expect(semua.filter((u) => u.dipakai_pada).length).toBeGreaterThan(0);
      expect(semua.filter((u) => !u.dipakai_pada && !u.dicabut_pada).every((u) => u.kedaluwarsa <= kini)).toBe(true);
    } finally {
      c2.close();
    }
  });

  it("mesin hitung: hasil setiap kebun di sumber dan di hasil pulih sama persis", async () => {
    const { db: d2, client: c2 } = await bukaDb(urlBerkasDb(ke), { migrasi: false });
    try {
      for (const [p, usaha] of [
        [k.pemodalA, k.usahaA],
        [k.pemodalB, k.usahaB],
      ] as const) {
        const a = await A.hitungUsaha(await A.konteksUsaha(db, p, usaha), { hariIni: "2026-12-02" });
        const b = await A.hitungUsaha(await A.konteksUsaha(d2, p, usaha), { hariIni: "2026-12-02" });
        expect(b).toEqual(a);
      }
    } finally {
      c2.close();
    }
  });

  it("foto: isi yang dibaca di sisi pulih sama (sha256)", async () => {
    expect(hasil.foto_disalin).toBe(2);
    expect(hasil.foto_hilang).toEqual(["x.jpg"]);
    const { db: d2, client: c2 } = await bukaDb(urlBerkasDb(ke), { migrasi: false });
    process.env.SAWALA_BERKAS_DIR = berkasKe;
    try {
      const kx2 = await A.konteksUsaha(d2, k.pemodalA, k.usahaA);
      expect(Array.from(await A.bacaBerkasLampiran(kx2, foto[0]))).toEqual(Array.from(JPEG));
      expect(Array.from(await A.bacaBerkasLampiran(kx2, foto[1]))).toEqual(Array.from(PNG));
    } finally {
      process.env.SAWALA_BERKAS_DIR = berkasDir;
      c2.close();
    }
  });

  it("A-4: tujuan yang sudah ada ditolak; tujuan = DB hidup dieja relatif/huruf beda ditolak; tanpa --ke ditolak", async () => {
    await expect(pulihkanCadangan({ dari: pertama.folder, ke, urlHidup: urlSumber })).rejects.toThrow(/sudah ada/);
    const hidupBaru = path.join(folder("hidup-belum"), "hidup.db");
    const relatif = path.relative(process.cwd(), hidupBaru);
    await expect(pulihkanCadangan({ dari: pertama.folder, ke: relatif, urlHidup: urlBerkasDb(hidupBaru) })).rejects.toThrow(/sama dengan basis data hidup/);
    if (process.platform === "win32") {
      await expect(pulihkanCadangan({ dari: pertama.folder, ke: hidupBaru.toUpperCase(), urlHidup: urlBerkasDb(hidupBaru) })).rejects.toThrow(/sama dengan basis data hidup/);
    }
    expect(fs.existsSync(hidupBaru)).toBe(false);
    await expect(pulihkanCadangan({ dari: pertama.folder, urlHidup: urlSumber })).rejects.toThrow(/--ke/);
  });

  it("--pertahankan-sesi: jumlah sesi sama", async () => {
    const ke2 = path.join(folder("latih-sesi"), "sawala.db");
    await pulihkanCadangan({ dari: pertama.folder, ke: ke2, urlHidup: urlSumber, pertahankanSesi: true });
    const n = await denganKlien(ke2, hitungSemua);
    expect(n.sesi).toBe(pertama.manifest.baris.sesi);
  });
});

describe("pulihkan menolak cadangan yang tidak layak", () => {
  it("satu bita berubah di sawala.db.gz → ditolak (sha256); tujuan tidak tersentuh", async () => {
    const snap = salinFolder(pertama.folder);
    const gz = path.join(snap, "sawala.db.gz");
    const b = fs.readFileSync(gz);
    b[Math.floor(b.length / 2)] ^= 0xff;
    fs.writeFileSync(gz, b);
    const ke = path.join(folder("latih-rusak"), "sawala.db");
    await expect(pulihkanCadangan({ dari: snap, ke, urlHidup: urlSumber })).rejects.toThrow(/sha256/);
    expect(fs.readdirSync(path.dirname(ke))).toEqual([]);
  });

  it("manifest dengan migrasi lebih banyak atau `when` yang tidak dikenal → ditolak (lebih baru)", async () => {
    for (const ubah of [(m: ManifestCadangan) => (m.migrasi.jumlah = 7), (m: ManifestCadangan) => (m.migrasi.terakhir_when = 1999999999999)]) {
      const snap = salinFolder(pertama.folder);
      const jm = path.join(snap, "manifest.json");
      const m = JSON.parse(fs.readFileSync(jm, "utf8"));
      ubah(m);
      fs.writeFileSync(jm, JSON.stringify(m));
      await expect(pulihkanCadangan({ dari: snap, ke: path.join(folder("latih-baru"), "sawala.db"), urlHidup: urlSumber })).rejects.toThrow(/lebih baru/);
    }
  });

  it("folder tanpa manifest, atau snapshot berintegritas gagal → ditolak", async () => {
    await expect(pulihkanCadangan({ dari: folder("bukan"), ke: path.join(folder("x"), "a.db") })).rejects.toThrow(/bukan cadangan/);
    const snap = salinFolder(pertama.folder);
    const jm = path.join(snap, "manifest.json");
    fs.writeFileSync(jm, JSON.stringify({ ...JSON.parse(fs.readFileSync(jm, "utf8")), integritas: "gagal" }));
    await expect(pulihkanCadangan({ dari: snap, ke: path.join(folder("x"), "a.db") })).rejects.toThrow(/integritas/);
  });
});

describe("A-3: snapshot dari basis data yang berhenti di 0004", () => {
  it("hasil pulih termigrasi sampai migrasi terakhir; sesi kosong; undangan terbuka kedaluwarsa", async () => {
    const f = folder("db-0004");
    const lama = path.join(f, "drizzle-0004");
    fs.mkdirSync(path.join(lama, "meta"), { recursive: true });
    const jurnal = JSON.parse(fs.readFileSync(path.join(folderMigrasi(), "meta", "_journal.json"), "utf8"));
    jurnal.entries = jurnal.entries.filter((e: { idx: number }) => e.idx <= 4);
    for (const e of jurnal.entries) fs.copyFileSync(path.join(folderMigrasi(), `${e.tag}.sql`), path.join(lama, `${e.tag}.sql`));
    fs.writeFileSync(path.join(lama, "meta", "_journal.json"), JSON.stringify(jurnal));
    const berkas0004 = path.join(f, "sawala.db");
    const kl = createClient({ url: urlBerkasDb(berkas0004) });
    const w = "'2026-12-01T00:00:00.000Z'";
    try {
      await kl.execute("PRAGMA foreign_keys = ON");
      await migrate(drizzle(kl), { migrationsFolder: lama });
      await kl.execute(`insert into pengguna (id, dibuat_pada, diubah_pada, nama, pengenal_masuk, sandi_hash) values ('p1', ${w}, ${w}, 'Lama', 'lama@contoh.test', 'x')`);
      await kl.execute(`insert into sesi (id, dibuat_pada, diubah_pada, pengguna_id, token_hash, kedaluwarsa) values ('s1', ${w}, ${w}, 'p1', 'h1', '2099-01-01T00:00:00.000Z')`);
      await kl.execute(
        `insert into undangan (id, dibuat_pada, diubah_pada, jenis, token_hash, kedaluwarsa) values ('u1', ${w}, ${w}, 'pemodal_baru', 'h2', '2099-01-01T00:00:00.000Z')`,
      );
    } finally {
      kl.close();
    }
    const snap = await buatCadangan({ url: urlBerkasDb(berkas0004), tujuan: folder("cadangan-0004"), berkasDir: folder("berkas-0004"), saat: SAAT0 });
    expect(snap.manifest.migrasi.terakhir_tag).toBe("0004_tahap5_agronomi");
    expect(snap.manifest.baris.percobaan_masuk).toBeUndefined();
    const ke = path.join(folder("latih-0004"), "sawala.db");
    const h = await pulihkanCadangan({ dari: snap.folder, ke, urlHidup: urlBerkasDb(berkas0004) });
    expect(h.migrasi_tag).toBe(bacaJurnalMigrasi().at(-1)!.tag);
    await denganKlien(ke, async (k2) => {
      expect(Number((await k2.execute("select count(*) as n from __drizzle_migrations")).rows[0].n)).toBe(bacaJurnalMigrasi().length);
      expect(Number((await k2.execute("select count(*) as n from sesi")).rows[0].n)).toBe(0);
      expect(Number((await k2.execute("select count(*) as n from percobaan_masuk")).rows[0].n)).toBe(0);
      expect(String((await k2.execute("select kedaluwarsa from undangan where id = 'u1'")).rows[0].kedaluwarsa) <= new Date().toISOString()).toBe(true);
    });
  });
});

describe("pulihkan --ganti", () => {
  /** Basis data "hidup" tiruan: hasil latihan dari snapshot pertama. Semua klien ditutup sebelum tukar. */
  async function hidupTiruan(): Promise<string> {
    const p = path.join(folder("hidup"), "sawala.db");
    await pulihkanCadangan({ dari: pertama.folder, ke: p, berkasKe: path.join(path.dirname(p), "berkas"), urlHidup: urlSumber });
    return p;
  }

  it("-wal/-shm palsu ikut dipindah ke sebelum-pulih-*; hasilnya lolos integritas", async () => {
    const hidup = await hidupTiruan();
    fs.writeFileSync(`${hidup}-wal`, "wal-palsu");
    fs.writeFileSync(`${hidup}-shm`, "shm-palsu");
    // `ke` = DB tiruan; DB hidup (sumber A-9) di jalur lain yang tidak ada, agar -wal palsu tidak dibaca SQLite.
    const h = await pulihkanCadangan({
      dari: pertama.folder,
      ke: hidup,
      urlHidup: urlBerkasDb(path.join(akar, "tidak-ada-hidup.db")),
      berkasKe: path.join(path.dirname(hidup), "berkas"),
      ...opsiGantiAman(),
    });
    expect(h.ok).toBe(true);
    expect(h.mode).toBe("ganti");
    expect(h.sebelum_pulih).not.toBeNull();
    expect(fs.readdirSync(h.sebelum_pulih!).sort()).toEqual(["sawala.db", "sawala.db-shm", "sawala.db-wal"]);
    expect(fs.readFileSync(path.join(h.sebelum_pulih!, "sawala.db-wal"), "utf8")).toBe("wal-palsu");
    expect(fs.existsSync(`${hidup}-wal`)).toBe(false);
    expect(fs.readdirSync(path.dirname(hidup)).filter((n) => n.includes(".pulih-"))).toEqual([]);
    await denganKlien(hidup, async (k2) => expect((await k2.execute("PRAGMA integrity_check")).rows[0].integrity_check).toBe("ok"));
  });

  it("A-5: /sehat menjawab di PORT → ditolak, tidak ada yang dipindah", async () => {
    const hidup = await hidupTiruan();
    const ukuran = fs.statSync(hidup).size;
    const server = http.createServer((_q, r) => {
      r.writeHead(200, { "content-type": "application/json" });
      r.end('{"ok":true}');
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    process.env.PORT = String((server.address() as any).port);
    try {
      await expect(
        pulihkanCadangan({ dari: pertama.folder, urlHidup: urlBerkasDb(hidup), ganti: true, ya: true, periksaPemegang: () => "bebas" }),
      ).rejects.toThrow(/masih hidup/);
    } finally {
      delete process.env.PORT;
      await new Promise<void>((r) => server.close(() => r()));
    }
    expect(fs.statSync(hidup).size).toBe(ukuran);
    expect(fs.readdirSync(path.dirname(hidup)).sort()).toEqual(["berkas", "sawala.db"]);
  });

  it("A-5: tanpa fuser dan tanpa --layanan-sudah-mati → ditolak; fuser menemukan pemegang → ditolak; tanpa --ya → ditolak", async () => {
    const hidup = await hidupTiruan();
    const dasar = { dari: pertama.folder, urlHidup: urlBerkasDb(hidup), ...opsiGantiAman(), platform: "linux" as const };
    await expect(pulihkanCadangan({ ...dasar, periksaPemegang: () => "tanpa_alat" })).rejects.toThrow(/fuser/);
    await expect(pulihkanCadangan({ ...dasar, periksaPemegang: () => "dipegang" })).rejects.toThrow(/dibuka proses lain/);
    await expect(pulihkanCadangan({ ...dasar, ya: false })).rejects.toThrow(/--ya/);
    expect(fs.readdirSync(path.dirname(hidup)).sort()).toEqual(["berkas", "sawala.db"]);
    const h = await pulihkanCadangan({ ...dasar, periksaPemegang: () => "tanpa_alat", layananSudahMati: true, berkasKe: path.join(path.dirname(hidup), "berkas") });
    expect(h.ok).toBe(true);
  });

  it.runIf(process.platform === "win32")("A-5 (Windows): DB hidup masih dibuka → rename gagal, batal tanpa ada yang terpindah", async () => {
    const hidup = await hidupTiruan();
    const pegang = createClient({ url: urlBerkasDb(hidup) });
    try {
      await pegang.execute("select count(*) from pengguna");
      await expect(
        pulihkanCadangan({ dari: pertama.folder, urlHidup: urlBerkasDb(hidup), berkasKe: path.join(path.dirname(hidup), "berkas"), ...opsiGantiAman() }),
      ).rejects.toThrow(GalatPulihkan);
    } finally {
      pegang.close();
    }
    expect(fs.readdirSync(path.dirname(hidup)).sort()).toEqual(["berkas", "sawala.db"]);
  });
});

// Perbaikan tinjauan Tahap 6 (temuan 4-8).
describe("perbaikan tinjauan: pulihkan dan cadangan", () => {
  function sampah(jalur: string) {
    fs.mkdirSync(path.dirname(jalur), { recursive: true });
    fs.writeFileSync(jalur, Buffer.alloc(8192, 0x5a));
  }

  it("temuan 4: DB hidup rusak tidak menggagalkan latihan; pengetatan dilewati dengan peringatan", async () => {
    const rusak = path.join(folder("hidup-rusak-l"), "sawala.db");
    sampah(rusak);
    const ke = path.join(folder("latih-hidup-rusak"), "sawala.db");
    const h = await pulihkanCadangan({ dari: pertama.folder, ke, urlHidup: urlBerkasDb(rusak) });
    expect(h.ok).toBe(true);
    expect(h.akun_diketatkan).toEqual([]);
    expect(h.ringkasan).toMatch(/basis data hidup tidak terbaca/);
  });

  it("temuan 4: --ganti menimpa DB hidup yang rusak; berkas rusak disimpan di sebelum-pulih-*", async () => {
    const hidup = path.join(folder("hidup-rusak-g"), "sawala.db");
    sampah(hidup);
    const h = await pulihkanCadangan({ dari: pertama.folder, urlHidup: urlBerkasDb(hidup), berkasKe: path.join(path.dirname(hidup), "berkas"), ...opsiGantiAman() });
    expect(h.ok).toBe(true);
    expect(h.ringkasan).toMatch(/basis data hidup tidak terbaca/);
    expect(fs.readFileSync(path.join(h.sebelum_pulih!, "sawala.db")).equals(Buffer.alloc(8192, 0x5a))).toBe(true);
    await denganKlien(hidup, async (k2) => expect((await k2.execute("PRAGMA integrity_check")).rows[0].integrity_check).toBe("ok"));
  });

  it("temuan 5: rename-balik yang gagal tidak menghapus folder sebelum-pulih; semua berhasil → folder kosong dilepas", () => {
    const f = folder("sebelum-pulih-uji");
    const asal = path.join(folder("asal-uji"), "sawala.db");
    const ke = path.join(f, "sawala.db");
    fs.writeFileSync(ke, "db-hidup");
    const gagal = kembalikanPindahan([[asal, ke]], f, () => {
      throw Object.assign(new Error("EPERM"), { code: "EPERM" });
    });
    expect(gagal).toEqual([ke]);
    expect(fs.readFileSync(ke, "utf8")).toBe("db-hidup");
    // Semua kembali → folder kosong dihapus (bukan rekursif).
    expect(kembalikanPindahan([[asal, ke]], f)).toEqual([]);
    expect(fs.readFileSync(asal, "utf8")).toBe("db-hidup");
    expect(fs.existsSync(f)).toBe(false);
    // Folder yang masih berisi berkas lain tidak pernah dihapus.
    const f2 = folder("sebelum-pulih-isi");
    fs.writeFileSync(path.join(f2, "lain"), "x");
    expect(kembalikanPindahan([], f2)).toEqual([]);
    expect(fs.existsSync(path.join(f2, "lain"))).toBe(true);
  });

  it("temuan 6: --terima-turun menjadikan snapshot yang turun tajam patokan baru (ok, terverifikasi, rotasi jalan)", async () => {
    const t = folder("cadangan-terima");
    for (let i = 0; i < 3; i++) await buatCadangan({ url: urlSumber, tujuan: t, berkasDir, saat: new Date(SAAT0.getTime() + i * HARI), rotasi: false });
    const kosong = path.join(folder("kosong-terima"), "sawala.db");
    (await bukaDb(urlBerkasDb(kosong))).client.close();
    const bk = folder("berkas-kosong-terima");
    const ditolak = await buatCadangan({ url: urlBerkasDb(kosong), tujuan: t, berkasDir: bk, saat: new Date(SAAT0.getTime() + 3 * HARI) });
    expect(ditolak.ok).toBe(false);
    const terima = await buatCadangan({ url: urlBerkasDb(kosong), tujuan: t, berkasDir: bk, saat: new Date(SAAT0.getTime() + 4 * HARI), terimaTurun: true });
    expect(terima.ok).toBe(true);
    expect(terima.manifest.curiga).toBeUndefined();
    expect(terima.manifest.turun_diterima!.join(" ")).toMatch(/pengguna/);
    expect(terima.ringkasan).toMatch(/patokan baru/);
    // Putaran berikutnya tanpa flag membandingkan dengan patokan baru.
    const lagi = await buatCadangan({ url: urlBerkasDb(kosong), tujuan: t, berkasDir: bk, saat: new Date(SAAT0.getTime() + 5 * HARI) });
    expect(lagi.ok).toBe(true);
    expect(fs.existsSync(ditolak.folder)).toBe(true);
  });

  it("temuan 7: latihan tidak pernah memakai folder foto hidup (bawaan maupun --berkas-ke)", async () => {
    const live = path.resolve(process.env.SAWALA_BERKAS_DIR!);
    // --ke di sebelah folder foto hidup (tata letak data/): bawaan lama = folder foto hidup.
    const ke = path.join(path.dirname(live), `latih-sebelah-${++nomor}.db`);
    const h = await pulihkanCadangan({ dari: pertama.folder, ke, urlHidup: urlSumber });
    expect(h.ringkasan).not.toContain(`SAWALA_BERKAS_DIR=${live} `);
    await expect(pulihkanCadangan({ dari: pertama.folder, ke: path.join(folder("latih-live"), "a.db"), berkasKe: live, urlHidup: urlSumber })).rejects.toThrow(
      /folder foto hidup/,
    );
    await expect(
      pulihkanCadangan({ dari: pertama.folder, ke: path.join(folder("latih-live2"), "a.db"), berkasKe: path.join(live, "lampiran"), urlHidup: urlSumber }),
    ).rejects.toThrow(/folder foto hidup/);
  });

  it("temuan 8: jalur dengan '#' dan '%20' dipulihkan dan dicadangkan di berkas yang sama persis", async () => {
    for (const nama of ["uji#1", "x%20y"]) {
      const f = path.join(folder("aneh"), nama);
      const ke = path.join(f, "sawala.db");
      const h = await pulihkanCadangan({ dari: pertama.folder, ke, berkasKe: path.join(f, "foto"), urlHidup: urlSumber });
      expect(h.ok).toBe(true);
      expect(fs.existsSync(ke)).toBe(true);
      expect(path.resolve(berkasDariUrl(urlBerkasDb(ke))!)).toBe(path.resolve(ke));
      const c = await buatCadangan({ url: urlBerkasDb(ke), tujuan: folder("cadangan-aneh"), berkasDir: path.join(f, "foto"), saat: SAAT0 });
      expect(c.ok).toBe(true);
      expect(c.manifest.baris.pengguna).toBe(pertama.manifest.baris.pengguna);
    }
  });
});

// Terakhir: mengubah basis data sumber.
describe("A-9: pengetatan sesudah snapshot diterapkan ulang dari basis data hidup", () => {
  it("sandi baru X, Y nonaktif, admin dicabut, dan jejak keduanya ada di hasil pulih", async () => {
    const [xLama] = await db.select().from(S.pengguna).where(eq(S.pengguna.id, k.pemodalB.id));
    await A.gantiSandi(db, k.pemodalB, "sandi-rahasia-1", "sandi-baru-9876");
    await db.update(S.pengguna).set({ aktif: false }).where(eq(S.pengguna.id, k.pengelolaA.id));
    await db.update(S.pengguna).set({ admin_situs: false }).where(eq(S.pengguna.id, k.admin.id));
    const kemudian = SAAT0.getTime() + 60_000;
    await db.insert(S.jejak_akun).values([
      { id: "jejak-x", pengguna_id: k.pemodalB.id, jenis: "ganti_sandi", waktu_ms: kemudian },
      { id: "jejak-y", pengguna_id: k.pengelolaA.id, jenis: "dinonaktifkan", waktu_ms: kemudian },
    ]);
    // Akun yang lahir sesudah snapshot: jejaknya tetap masuk, tanpa pengguna_id (akun itu tidak ada di salinan).
    const [baru] = await db.insert(S.pengguna).values({ nama: "Baru", pengenal_masuk: "baru@contoh.test", sandi_hash: "x" }).returning();
    await db.insert(S.jejak_akun).values({ id: "jejak-baru", pengguna_id: baru.id, jenis: "masuk", waktu_ms: kemudian });

    const ke = path.join(folder("latih-ketat"), "sawala.db");
    const h = await pulihkanCadangan({ dari: pertama.folder, ke, urlHidup: urlSumber });
    expect(h.akun_diketatkan).toEqual([k.admin.id, k.pemodalB.id, k.pengelolaA.id].sort());
    const [xHidup] = await db.select().from(S.pengguna).where(eq(S.pengguna.id, k.pemodalB.id));
    expect(xHidup.sandi_hash).not.toBe(xLama.sandi_hash);
    await denganKlien(ke, async (k2) => {
      const p = async (id: string) => (await k2.execute({ sql: "select aktif, admin_situs, sandi_hash from pengguna where id = ?", args: [id] })).rows[0];
      expect((await p(k.pemodalB.id)).sandi_hash).toBe(xHidup.sandi_hash);
      expect(Number((await p(k.pengelolaA.id)).aktif)).toBe(0);
      expect(Number((await p(k.admin.id)).admin_situs)).toBe(0);
      const jejak = (await k2.execute("select id, pengguna_id from jejak_akun where id like 'jejak-%' order by id")).rows;
      expect(jejak.map((r) => [r.id, r.pengguna_id])).toEqual([
        ["jejak-baru", null],
        ["jejak-x", k.pemodalB.id],
        ["jejak-y", k.pengelolaA.id],
      ]);
      expect(Number((await k2.execute({ sql: "select count(*) as n from pengguna where id = ?", args: [baru.id] })).rows[0].n)).toBe(0);
    });
    expect(h.ringkasan).not.toMatch(/sandi_hash|\$scrypt/);
  });
});
