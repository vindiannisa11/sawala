/**
 * Migrasi 0001 (Tahap 1) membangun ulang tabel pengaturan_usaha, kegiatan, dan hutang. Uji ini memastikan
 * data yang sudah ada sebelum 0001 tetap utuh: basis data dimigrasi sampai 0000, diisi, lalu dimigrasi penuh.
 * Migrator libsql mematikan foreign_keys selama migrasi, jadi kesalahan pemetaan kolom hanya terlihat lewat
 * PRAGMA foreign_key_check dan pemeriksaan nilai di sini.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const FOLDER_ASLI = path.join(process.cwd(), "drizzle");
let folder: string;
let client: Client;

async function satu(sql: string) {
  return (await client.execute(sql)).rows;
}

beforeAll(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-migrasi-"));
  // Salinan folder migrasi yang hanya berisi 0000.
  const lama = path.join(folder, "drizzle-0000");
  fs.mkdirSync(path.join(lama, "meta"), { recursive: true });
  fs.copyFileSync(path.join(FOLDER_ASLI, "0000_awal.sql"), path.join(lama, "0000_awal.sql"));
  const jurnal = JSON.parse(fs.readFileSync(path.join(FOLDER_ASLI, "meta", "_journal.json"), "utf8"));
  jurnal.entries = jurnal.entries.filter((e: { tag: string }) => e.tag === "0000_awal");
  fs.writeFileSync(path.join(lama, "meta", "_journal.json"), JSON.stringify(jurnal));

  client = createClient({ url: "file:" + path.join(folder, "uji.db").split(path.sep).join("/") });
  await client.execute("PRAGMA foreign_keys = ON");
  await migrate(drizzle(client), { migrationsFolder: lama });

  const w = "'2026-12-01T00:00:00.000Z'";
  const dasar = `${w}, ${w}`;
  await client.batch(
    [
      `INSERT INTO usaha (id, dibuat_pada, diubah_pada, nama, modul) VALUES ('u1', ${dasar}, 'Kebun', 'tanaman')`,
      `INSERT INTO pengaturan_usaha (id, dibuat_pada, diubah_pada, usaha_id, jatah_pribadi_per_minggu, upah_per_hok) VALUES ('p1', ${dasar}, 'u1', 350000, 90000)`,
      `INSERT INTO unit (id, dibuat_pada, diubah_pada, usaha_id, kode, ukuran) VALUES ('l1', ${dasar}, 'u1', 'L1', 5147)`,
      `INSERT INTO tahun_usaha (id, dibuat_pada, diubah_pada, usaha_id, nama, mulai, akhir) VALUES ('t1', ${dasar}, 'u1', '2026/27', '2026-12-01', '2027-11-30')`,
      `INSERT INTO satuan (id, dibuat_pada, diubah_pada, usaha_id, nama) VALUES ('s1', ${dasar}, 'u1', 'kg')`,
      `INSERT INTO bahan (id, dibuat_pada, diubah_pada, usaha_id, nama, satuan_pakai_id) VALUES ('b1', ${dasar}, 'u1', 'Urea', 's1')`,
      `INSERT INTO hutang (id, dibuat_pada, diubah_pada, usaha_id, tanggal, pihak, uraian, jumlah_awal, jatuh_tempo, terkait, tahun_usaha_id) VALUES ('h1', ${dasar}, 'u1', '2026-11-26', 'Pak S', 'Sisa sewa', 500000, '2027-01-01', 'sewa', 't1')`,
      `INSERT INTO transaksi (id, dibuat_pada, diubah_pada, usaha_id, tanggal, no_bukti, jumlah, status, sumber_dana, hutang_id) VALUES ('x1', ${dasar}, 'u1', '2026-12-01', 'TR-001', 500000, 'cicilan_hutang', 'kas_pemodal', 'h1')`,
      `INSERT INTO kegiatan (id, dibuat_pada, diubah_pada, usaha_id, tanggal, unit_id, jumlah_pekerja, pekerja_harian) VALUES ('k1', ${dasar}, 'u1', '2026-11-14', 'l1', 5, NULL)`,
      `INSERT INTO kegiatan (id, dibuat_pada, diubah_pada, usaha_id, tanggal, unit_id, jumlah_pekerja, pekerja_harian) VALUES ('k2', ${dasar}, 'u1', '2026-11-15', 'l1', 3, 1)`,
      `INSERT INTO pemakaian_bahan (id, dibuat_pada, diubah_pada, usaha_id, kegiatan_id, bahan_id, jumlah) VALUES ('pb1', ${dasar}, 'u1', 'k1', 'b1', 25)`,
      `INSERT INTO anggaran_pos (id, dibuat_pada, diubah_pada, usaha_id, uraian, cara_kuantitas, kebutuhan_per_1000, pembulatan) VALUES ('a1', ${dasar}, 'u1', 'Urea', 'per_ukuran', 20, 50)`,
      `INSERT INTO kategori (id, dibuat_pada, diubah_pada, usaha_id, nama, peran) VALUES ('kt1', ${dasar}, 'u1', 'Kasbon', 'kasbon_pengelola')`,
      `INSERT INTO sub_kategori (id, dibuat_pada, diubah_pada, usaha_id, kategori_id, nama, jenis) VALUES ('sk1', ${dasar}, 'u1', 'kt1', 'Jatah', 'piutang_pengelola')`,
      // Baris yang disentuh indeks 0003 (rancangan Tahap 4 D-19).
      `INSERT INTO siklus (id, dibuat_pada, diubah_pada, usaha_id, nama, tahun_usaha_id) VALUES ('m1', ${dasar}, 'u1', 'MT1', 't1')`,
      `INSERT INTO anggaran_pos_unit (id, dibuat_pada, diubah_pada, usaha_id, pos_id, unit_id, kuantitas) VALUES ('apu1', ${dasar}, 'u1', 'a1', 'l1', 10)`,
      `INSERT INTO tutup_buku (id, dibuat_pada, diubah_pada, usaha_id, siklus_id, tanggal_tutup, angka, transaksi_dicakup) VALUES ('tb0', ${dasar}, 'u1', 'm1', '2027-03-01', '{}', '[]')`,
      `INSERT INTO pembayaran_bagi_hasil (id, dibuat_pada, diubah_pada, usaha_id, tanggal, siklus_id, jumlah_dibayar) VALUES ('pbh1', ${dasar}, 'u1', '2027-03-05', 'm1', 100000)`,
      // Baris yang disentuh 0004 (rancangan Tahap 5 D-3).
      `INSERT INTO tanam (id, dibuat_pada, diubah_pada, usaha_id, siklus_id, unit_id, tanggal_tanam, varietas) VALUES ('tn1', ${dasar}, 'u1', 'm1', 'l1', '2026-12-01', 'Var')`,
      `INSERT INTO fase_tanam (id, dibuat_pada, diubah_pada, usaha_id, siklus_id, nama, hst_mulai) VALUES ('f1', ${dasar}, 'u1', 'm1', 'Fase Lama', 40)`,
      `INSERT INTO templat_timeline (id, dibuat_pada, diubah_pada, usaha_id, nama) VALUES ('tt1', ${dasar}, 'u1', 'Templat Lama')`,
    ],
    "write",
  );

  await migrate(drizzle(client), { migrationsFolder: FOLDER_ASLI });
});

afterAll(() => {
  client?.close();
  try {
    fs.rmSync(folder, { recursive: true, force: true });
  } catch {
    /* Windows kadang masih mengunci berkas WAL */
  }
});

describe("migrasi 0001 dan 0002 mempertahankan data lama", () => {
  it("integritas dan kunci tamu tetap sah", async () => {
    expect(await satu("PRAGMA foreign_key_check")).toEqual([]);
    const cek = await satu("PRAGMA integrity_check");
    expect(cek[0][0]).toBe("ok");
  });

  it("pengaturan usaha: nilai tetap, jatah boleh kosong", async () => {
    const [p] = await satu("SELECT jatah_pribadi_per_minggu, upah_per_hok FROM pengaturan_usaha WHERE id = 'p1'");
    expect(p.jatah_pribadi_per_minggu).toBe(350000);
    expect(p.upah_per_hok).toBe(90000);
    await client.execute("UPDATE pengaturan_usaha SET jatah_pribadi_per_minggu = NULL WHERE id = 'p1'");
    const [q] = await satu("SELECT jatah_pribadi_per_minggu FROM pengaturan_usaha WHERE id = 'p1'");
    expect(q.jatah_pribadi_per_minggu).toBeNull();
  });

  it("hutang: baris dan rujukan cicilan utuh, unit_id baru kosong", async () => {
    const [h] = await satu("SELECT pihak, jumlah_awal, jatuh_tempo, terkait, tahun_usaha_id, unit_id FROM hutang WHERE id = 'h1'");
    expect(h).toMatchObject({ pihak: "Pak S", jumlah_awal: 500000, jatuh_tempo: "2027-01-01", terkait: "sewa", tahun_usaha_id: "t1", unit_id: null });
    const [x] = await satu("SELECT hutang_id FROM transaksi WHERE id = 'x1'");
    expect(x.hutang_id).toBe("h1");
    // Kunci tamu majemuk baru (usaha_id, unit_id) berlaku.
    await client.execute("PRAGMA foreign_keys = ON");
    await expect(client.execute("UPDATE hutang SET unit_id = 'tidak-ada' WHERE id = 'h1'")).rejects.toThrow();
    await client.execute("UPDATE hutang SET unit_id = 'l1' WHERE id = 'h1'");
  });

  it("kegiatan: pekerja_harian NULL menjadi 0, pemakaian bahan tetap menunjuk kegiatan", async () => {
    const rows = await satu("SELECT id, pekerja_harian FROM kegiatan ORDER BY id");
    expect(rows.map((r) => [r.id, r.pekerja_harian])).toEqual([
      ["k1", 0],
      ["k2", 1],
    ]);
    const [pb] = await satu("SELECT kegiatan_id, jumlah FROM pemakaian_bahan WHERE id = 'pb1'");
    expect(pb).toMatchObject({ kegiatan_id: "k1", jumlah: 25 });
    await expect(client.execute("UPDATE kegiatan SET pekerja_harian = NULL WHERE id = 'k1'")).rejects.toThrow();
  });

  it("anggaran_pos: pembulatan dihapus, cara_pembulatan bawaan atas_per_unit", async () => {
    const kolom = (await satu("PRAGMA table_info(anggaran_pos)")).map((r) => r.name);
    expect(kolom).not.toContain("pembulatan");
    const [a] = await satu("SELECT cara_pembulatan, kebutuhan_per_1000 FROM anggaran_pos WHERE id = 'a1'");
    expect(a).toMatchObject({ cara_pembulatan: "atas_per_unit", kebutuhan_per_1000: 20 });
  });

  it("indeks pada tabel yang dibangun ulang ada lagi", async () => {
    const nama = (await satu("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name IN ('hutang','kegiatan','pengaturan_usaha')")).map((r) => r.name);
    expect(nama).toEqual(
      expect.arrayContaining(["hutang_usaha_id_id", "hutang_usaha", "kegiatan_usaha_id_id", "kegiatan_usaha_tanggal", "pengaturan_usaha_usaha"]),
    );
  });

  it("0002: sub_kategori lama mendapat tanda_jatah 0, kolom baru NOT NULL bawaan 0", async () => {
    const [s] = await satu("SELECT nama, jenis, tanda_jatah FROM sub_kategori WHERE id = 'sk1'");
    expect(s).toMatchObject({ nama: "Jatah", jenis: "piutang_pengelola", tanda_jatah: 0 });
    const kolom = (await satu("PRAGMA table_info(sub_kategori)")).find((r) => r.name === "tanda_jatah");
    expect(kolom).toMatchObject({ notnull: 1 });
    expect(String(kolom?.dflt_value)).toMatch(/^(false|0)$/);
  });

  it("0002: tabel kiriman_klien dengan indeks unik (usaha, pengguna, kunci)", async () => {
    const kolom = (await satu("PRAGMA table_info(kiriman_klien)")).map((r) => r.name);
    expect(kolom).toEqual(["id", "usaha_id", "pengguna_id", "kunci", "jenis", "hasil", "dibuat_pada"]);
    const idx = (await satu("PRAGMA index_list(kiriman_klien)")).find((r) => r.name === "kiriman_klien_kunci");
    expect(idx?.unique).toBe(1);
    const isi = (await satu("PRAGMA index_info(kiriman_klien_kunci)")).map((r) => r.name);
    expect(isi).toEqual(["usaha_id", "pengguna_id", "kunci"]);
    // Bukan tabel data usaha: tanpa hapus lunak
    expect(kolom).not.toContain("dihapus_pada");
  });

  it("0002 hanya menambah: tanpa pembangunan ulang tabel", () => {
    const berkas = fs.readdirSync(FOLDER_ASLI).find((f) => f.startsWith("0002_"))!;
    const isi = fs
      .readFileSync(path.join(FOLDER_ASLI, berkas), "utf8")
      .split("\n")
      .filter((b) => !b.startsWith("-- "))
      .join("\n");
    const pernyataan = isi.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    expect(pernyataan.map((s) => s.split(/\s+/).slice(0, 3).join(" "))).toEqual(["CREATE TABLE `kiriman_klien`", "CREATE UNIQUE INDEX", "ALTER TABLE `sub_kategori`"]);
  });

  it("kolom modul baru punya nilai bawaan", async () => {
    const tl = (await satu("PRAGMA table_info(timeline)")).find((r) => r.name === "satuan_dosis");
    expect(tl?.dflt_value).toBe("'pakai'");
    const pt = (await satu("PRAGMA table_info(parameter_tanam)")).map((r) => r.name);
    expect(pt).toEqual(expect.arrayContaining(["sensitivitas_produktivitas", "sensitivitas_harga"]));
  });
});

describe("migrasi 0003 (rancangan Tahap 4 D-19)", () => {
  const w = "'2026-12-02T00:00:00.000Z'";
  const dasar = `${w}, ${w}`;
  const posUnit = (id: string, dihapus = "NULL") =>
    client.execute(
      `INSERT INTO anggaran_pos_unit (id, dibuat_pada, diubah_pada, usaha_id, pos_id, unit_id, kuantitas, dihapus_pada) VALUES ('${id}', ${dasar}, 'u1', 'a1', 'l1', 5, ${dihapus})`,
    );
  const tutup = (id: string, dibatalkan = "NULL", dihapus = "NULL") =>
    client.execute(
      `INSERT INTO tutup_buku (id, dibuat_pada, diubah_pada, usaha_id, siklus_id, tanggal_tutup, angka, transaksi_dicakup, dibatalkan_pada, dihapus_pada) VALUES ('${id}', ${dasar}, 'u1', 'm1', '2027-03-02', '{}', '[]', ${dibatalkan}, ${dihapus})`,
    );

  it("data sebelum 0003 utuh; indeks baru ada dengan bentuk yang benar", async () => {
    expect((await satu("SELECT pos_id, unit_id, kuantitas FROM anggaran_pos_unit WHERE id = 'apu1'"))[0]).toMatchObject({ pos_id: "a1", unit_id: "l1", kuantitas: 10 });
    expect((await satu("SELECT siklus_id, tanggal_tutup FROM tutup_buku WHERE id = 'tb0'"))[0]).toMatchObject({ siklus_id: "m1", tanggal_tutup: "2027-03-01" });
    expect((await satu("SELECT jumlah_dibayar FROM pembayaran_bagi_hasil WHERE id = 'pbh1'"))[0].jumlah_dibayar).toBe(100000);
    const sqlIndeks = async (nama: string) => String((await satu(`SELECT sql FROM sqlite_master WHERE type = 'index' AND name = '${nama}'`))[0]?.sql ?? "");
    expect(await sqlIndeks("anggaran_pos_unit_pos_unit")).toMatch(/^CREATE UNIQUE INDEX .*WHERE "anggaran_pos_unit"\."dihapus_pada" IS NULL$/);
    expect(await sqlIndeks("tutup_buku_berlaku")).toMatch(/^CREATE UNIQUE INDEX .*WHERE "tutup_buku"\."dibatalkan_pada" IS NULL AND "tutup_buku"\."dihapus_pada" IS NULL$/);
    expect(await sqlIndeks("pembayaran_bagi_hasil_siklus")).toMatch(/^CREATE INDEX /);
    expect(await satu("PRAGMA foreign_key_check")).toEqual([]);
  });

  it("anggaran_pos_unit: lahan yang dihapus lunak boleh ditambahkan lagi; dua baris hidup tetap ditolak", async () => {
    await expect(posUnit("apu-ganda")).rejects.toThrow(/UNIQUE/);
    await client.execute(`UPDATE anggaran_pos_unit SET dihapus_pada = ${w} WHERE id = 'apu1'`);
    await posUnit("apu2");
    await expect(posUnit("apu3")).rejects.toThrow(/UNIQUE/);
    // Baris terhapus lain boleh ada berdampingan.
    await posUnit("apu4", w);
  });

  it("tutup_buku: dua tutup buku berlaku untuk satu musim ditolak; yang dibatalkan atau terhapus tidak dihitung", async () => {
    await expect(tutup("tb-ganda")).rejects.toThrow(/UNIQUE/);
    await client.execute(`UPDATE tutup_buku SET dibatalkan_pada = ${w} WHERE id = 'tb0'`);
    await tutup("tb1");
    await tutup("tb-batal", w);
    await tutup("tb-hapus", "NULL", w);
    await expect(tutup("tb-ganda2")).rejects.toThrow(/UNIQUE/);
  });
});

describe("migrasi 0004 (rancangan Tahap 5 D-3)", () => {
  const w = "'2026-12-05T00:00:00.000Z'";
  const dasar = `${w}, ${w}`;
  const tanam = (id: string, dihapus = "NULL") =>
    client.execute(
      `INSERT INTO tanam (id, dibuat_pada, diubah_pada, usaha_id, siklus_id, unit_id, dihapus_pada) VALUES ('${id}', ${dasar}, 'u1', 'm1', 'l1', ${dihapus})`,
    );
  const pos = (id: string, asal: "isian" | "susun" | null, dihapus = "NULL") =>
    client.execute(
      asal == null
        ? `INSERT INTO anggaran_pos (id, dibuat_pada, diubah_pada, usaha_id, uraian, cara_kuantitas, siklus_id, bahan_id) VALUES ('${id}', ${dasar}, 'u1', 'Pos', 'total', 'm1', 'b1')`
        : `INSERT INTO anggaran_pos (id, dibuat_pada, diubah_pada, usaha_id, uraian, cara_kuantitas, siklus_id, bahan_id, asal, dihapus_pada) VALUES ('${id}', ${dasar}, 'u1', 'Pos', 'total', 'm1', 'b1', '${asal}', ${dihapus})`,
    );
  const sqlIndeks = async (nama: string) => String((await satu(`SELECT sql FROM sqlite_master WHERE type = 'index' AND name = '${nama}'`))[0]?.sql ?? "");

  it("data sebelum 0004 utuh; kolom baru bernilai bawaan; indeks berbentuk benar", async () => {
    expect((await satu("SELECT siklus_id, unit_id, tanggal_tanam, varietas FROM tanam WHERE id = 'tn1'"))[0]).toMatchObject({
      siklus_id: "m1", unit_id: "l1", tanggal_tanam: "2026-12-01", varietas: "Var",
    });
    expect((await satu("SELECT nama, hst_mulai, tanda_panen, tanda_rambut FROM fase_tanam WHERE id = 'f1'"))[0]).toMatchObject({
      nama: "Fase Lama", hst_mulai: 40, tanda_panen: 0, tanda_rambut: 0,
    });
    expect((await satu("SELECT nama, kode_asal, diarsipkan, umur_panen_awal_hst, potensi_hasil_maks_ton_ha FROM templat_timeline WHERE id = 'tt1'"))[0]).toMatchObject({
      nama: "Templat Lama", kode_asal: null, diarsipkan: 0, umur_panen_awal_hst: null, potensi_hasil_maks_ton_ha: null,
    });
    expect((await satu("SELECT uraian, kebutuhan_per_1000, asal, bahan_id FROM anggaran_pos WHERE id = 'a1'"))[0]).toMatchObject({
      uraian: "Urea", kebutuhan_per_1000: 20, asal: "isian", bahan_id: null,
    });
    expect(await sqlIndeks("tanam_siklus_unit")).toMatch(/^CREATE UNIQUE INDEX .*WHERE "tanam"\."dihapus_pada" IS NULL$/);
    expect(await sqlIndeks("anggaran_pos_susun")).toMatch(/^CREATE UNIQUE INDEX .*WHERE "anggaran_pos"\."asal" = 'susun' AND "anggaran_pos"\."dihapus_pada" IS NULL$/);
    const kolom = (await satu("PRAGMA table_info(templat_fase)")).map((r) => r.name);
    expect(kolom).toEqual(expect.arrayContaining(["templat_id", "nama", "hst_mulai", "tanda_panen", "tanda_rambut", "urutan", "dihapus_pada"]));
    expect(await satu("PRAGMA foreign_key_check")).toEqual([]);
  });

  it("tanam: lahan yang dikeluarkan (hapus lunak) boleh diikutkan lagi; dua baris hidup tetap ditolak", async () => {
    await expect(tanam("tn-ganda")).rejects.toThrow(/UNIQUE/);
    await client.execute(`UPDATE tanam SET dihapus_pada = ${w} WHERE id = 'tn1'`);
    await tanam("tn2");
    await expect(tanam("tn3")).rejects.toThrow(/UNIQUE/);
    await tanam("tn4", w);
  });

  it("anggaran_pos: dua pos susun hidup untuk (musim, bahan) yang sama ditolak; isian + susun boleh", async () => {
    await pos("ap-isian", null);
    await pos("ap-isian2", "isian");
    await pos("ap-susun", "susun");
    await expect(pos("ap-susun2", "susun")).rejects.toThrow(/UNIQUE/);
    await pos("ap-susun-hapus", "susun", w);
    await client.execute(`UPDATE anggaran_pos SET dihapus_pada = ${w} WHERE id = 'ap-susun'`);
    await pos("ap-susun3", "susun");
  });

  it("templat_fase: kunci tamu majemuk ke templat kebun yang sama", async () => {
    await client.execute("PRAGMA foreign_keys = ON");
    await client.execute(`INSERT INTO templat_fase (id, dibuat_pada, diubah_pada, usaha_id, templat_id, nama) VALUES ('tf1', ${dasar}, 'u1', 'tt1', 'Fase')`);
    await expect(
      client.execute(`INSERT INTO templat_fase (id, dibuat_pada, diubah_pada, usaha_id, templat_id, nama) VALUES ('tf2', ${dasar}, 'u1', 'tidak-ada', 'Fase')`),
    ).rejects.toThrow();
  });

  it("0004 hanya menambah: tanpa pembangunan ulang tabel", () => {
    const berkas = fs.readdirSync(FOLDER_ASLI).find((f) => f.startsWith("0004_"))!;
    const isi = fs
      .readFileSync(path.join(FOLDER_ASLI, berkas), "utf8")
      .split("\n")
      .filter((b) => !b.startsWith("-- "))
      .join("\n");
    expect(isi).not.toMatch(/__new_|INSERT INTO|DROP TABLE|RENAME/);
    const pernyataan = isi.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    const awal = pernyataan.map((s) => s.split(/\s+/).slice(0, 3).join(" "));
    expect(awal).toEqual([
      "CREATE TABLE `templat_fase`",
      "CREATE UNIQUE INDEX",
      "CREATE INDEX `templat_fase_templat`",
      "DROP INDEX `tanam_siklus_unit`;",
      "CREATE UNIQUE INDEX",
      "ALTER TABLE `anggaran_pos`",
      "ALTER TABLE `anggaran_pos`",
      "CREATE UNIQUE INDEX",
      "ALTER TABLE `fase_tanam`",
      ...Array(8).fill("ALTER TABLE `templat_timeline`"),
    ]);
  });
});

describe("migrasi 0005 (rancangan Tahap 6 §4)", () => {
  const w = "'2026-12-06T00:00:00.000Z'";
  const dasar = `${w}, ${w}`;
  const abaikan = (id: string, dihapus = "NULL") =>
    client.execute(
      `INSERT INTO jadwal_abaikan (id, dibuat_pada, diubah_pada, usaha_id, siklus_id, timeline_id, unit_id, dihapus_pada) VALUES ('${id}', ${dasar}, 'u1', 'm1', 'tl1', 'l1', ${dihapus})`,
    );

  it("data sebelum 0005 utuh; backfill parameter_diperiksa_pada = diubah_pada; kolom baru kosong", async () => {
    expect((await satu("SELECT COUNT(*) AS n FROM pengaturan_usaha"))[0].n).toBe(1);
    expect((await satu("SELECT COUNT(*) AS n FROM kegiatan"))[0].n).toBe(2);
    expect((await satu("SELECT upah_per_hok, diubah_pada, parameter_diperiksa_pada FROM pengaturan_usaha WHERE id = 'p1'"))[0]).toMatchObject({
      upah_per_hok: 90000, diubah_pada: "2026-12-01T00:00:00.000Z", parameter_diperiksa_pada: "2026-12-01T00:00:00.000Z",
    });
    expect((await satu("SELECT unit_dicakup, transaksi_dicakup FROM tutup_buku WHERE id = 'tb0'"))[0]).toMatchObject({ unit_dicakup: null, transaksi_dicakup: "[]" });
    expect((await satu("SELECT rujukan_modul, jumlah_pekerja FROM kegiatan WHERE id = 'k1'"))[0]).toMatchObject({ rujukan_modul: null, jumlah_pekerja: 5 });
    const tabel = (await satu("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
    expect(tabel).toEqual(expect.arrayContaining(["jejak_akun", "percobaan_masuk", "jadwal_abaikan"]));
    expect(await satu("PRAGMA foreign_key_check")).toEqual([]);
  });

  it("jadwal_abaikan: batal (hapus lunak) lalu tandai lagi boleh; dua baris hidup ditolak; kunci tamu majemuk", async () => {
    await client.execute("PRAGMA foreign_keys = ON");
    await client.execute(`INSERT INTO timeline (id, dibuat_pada, diubah_pada, usaha_id, siklus_id) VALUES ('tl1', ${dasar}, 'u1', 'm1')`);
    await abaikan("ja1");
    await expect(abaikan("ja-ganda")).rejects.toThrow(/UNIQUE/);
    await client.execute(`UPDATE jadwal_abaikan SET dihapus_pada = ${w} WHERE id = 'ja1'`);
    await abaikan("ja2");
    await abaikan("ja3", w);
    await expect(
      client.execute(`INSERT INTO jadwal_abaikan (id, dibuat_pada, diubah_pada, usaha_id, siklus_id, timeline_id, unit_id) VALUES ('ja4', ${dasar}, 'u1', 'm1', 'tidak-ada', 'l1')`),
    ).rejects.toThrow();
  });

  it("jurnal: `when` naik tegas (migrator melewati migrasi yang tidak lebih baru dari yang terakhir dipasang)", () => {
    const jurnal = JSON.parse(fs.readFileSync(path.join(FOLDER_ASLI, "meta", "_journal.json"), "utf8")) as { entries: { idx: number; when: number }[] };
    jurnal.entries.forEach((e, i) => expect(e.idx).toBe(i));
    for (let i = 1; i < jurnal.entries.length; i++) expect(jurnal.entries[i].when, `entri ${i}`).toBeGreaterThan(jurnal.entries[i - 1].when);
  });

  it("0005 hanya menambah: tanpa pembangunan ulang tabel; satu UPDATE backfill di akhir", () => {
    const berkas = fs.readdirSync(FOLDER_ASLI).find((f) => f.startsWith("0005_"))!;
    const isi = fs
      .readFileSync(path.join(FOLDER_ASLI, berkas), "utf8")
      .split("\n")
      .filter((b) => !b.startsWith("-- "))
      .join("\n");
    expect(isi).not.toMatch(/__new_|INSERT INTO|DROP TABLE|DROP INDEX|RENAME/);
    const pernyataan = isi.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    const awal = pernyataan.map((s) => s.split(/\s+/).slice(0, 3).join(" "));
    expect(awal).toEqual([
      "CREATE TABLE `jejak_akun`",
      "CREATE INDEX `jejak_akun_pengguna_waktu`",
      "CREATE INDEX `jejak_akun_waktu`",
      "CREATE TABLE `percobaan_masuk`",
      "CREATE TABLE `jadwal_abaikan`",
      "CREATE UNIQUE INDEX",
      "CREATE UNIQUE INDEX",
      "ALTER TABLE `pengaturan_usaha`",
      "ALTER TABLE `tutup_buku`",
      "ALTER TABLE `kegiatan`",
      "CREATE INDEX `kegiatan_rujukan_modul`",
      "UPDATE `pengaturan_usaha` SET",
    ]);
  });
});
