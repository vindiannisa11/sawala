/**
 * Isi awal dan prinsip "data, bukan kode" (RANCANGAN §2.3 butir 7; §12 uji tanpa isi awal).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun } from "./bantu/kebun";
import { isiAwalJagungManis } from "@/modul/tanaman/templat/jagung-manis";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
});
afterAll(() => u?.tutup());

describe("isi awal jagung manis", () => {
  it("9 kategori, 36 sub kategori, 14 bahan, 10 jenis kegiatan", async () => {
    expect((await A.daftar(k.kxA, S.kategori)).length).toBe(9);
    expect((await A.daftar(k.kxA, S.sub_kategori)).length).toBe(36);
    expect((await A.daftar(k.kxA, S.bahan)).length).toBe(14);
    expect((await A.daftar(k.kxA, S.jenis_kegiatan)).length).toBe(10);
    const cuaca = await A.daftar(k.kxA, S.pilihan);
    expect(cuaca.filter((c) => c.daftar === "cuaca").map((c) => c.nama)).toEqual(["Cerah", "Berawan", "Hujan ringan", "Hujan lebat"]);
  });

  it("isi awal bebas diubah sesudah disalin", async () => {
    const [urea] = (await A.daftar(k.kxA, S.bahan)).filter((b) => b.nama === "Urea");
    await A.ubah(k.kxA, "atur_usaha", S.bahan, urea.id, { nama: "Urea Pusri", stok_awal: 100, aktif: false });
    const baru = await A.ambil(k.kxA, S.bahan, urea.id);
    expect(baru).toMatchObject({ nama: "Urea Pusri", stok_awal: 100, aktif: false });
    // Isi awal modul tidak ikut berubah
    expect(isiAwalJagungManis.inti.bahan.some((b) => b.nama === "Urea")).toBe(true);
  });

  it("peran kategori diambil dari kolom peran, bukan nama", async () => {
    const kat = await A.daftar(k.kxA, S.kategori);
    expect(kat.find((x) => x.nama === "Kasbon Pengelola")?.peran).toBe("kasbon_pengelola");
    expect(kat.find((x) => x.nama === "Operasional")?.peran).toBeNull();
  });

  it("satuan HOK bertanda upah harian", async () => {
    const sat = await A.daftar(k.kxA, S.satuan);
    expect(sat.filter((s) => s.tanda_hok).map((s) => s.nama)).toEqual(["HOK"]);
  });

  it("kebun kosong benar-benar kosong", async () => {
    for (const t of [S.kategori, S.sub_kategori, S.bahan, S.satuan, S.jenis_kegiatan, S.pilihan]) {
      const isi = await A.daftar(k.kxB, t);
      // isiSemuaTabel tidak dipanggil di sini, jadi kebun B tetap kosong
      expect(isi.length).toBe(0);
    }
  });

  it("kebun kosong bisa diisi daftar buatan sendiri tanpa mengubah kode", async () => {
    const kat = await A.buat(k.kxB, "atur_usaha", S.kategori, { nama: "Pakan", peran: "saprodi" });
    const sub = await A.buat(k.kxB, "atur_usaha", S.sub_kategori, { nama: "Pelet", kategori_id: kat.id, jenis: "biaya_usahatani" });
    const sat = await A.buat(k.kxB, "atur_usaha", S.satuan, { nama: "sak" });
    const bhn = await A.buat(k.kxB, "atur_usaha", S.bahan, { nama: "Pelet apung", satuan_pakai_id: sat.id, stok_awal: 5 });
    expect(sub.kategori_id).toBe(kat.id);
    expect(bhn.satuan_pakai_id).toBe(sat.id);
  });
});

describe("tidak ada nama isi awal yang tertanam di kode inti", () => {
  function semuaBerkas(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? semuaBerkas(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
    });
  }
  const nama = [
    ...isiAwalJagungManis.inti.bahan.map((b) => b.nama),
    ...isiAwalJagungManis.inti.jenis_kegiatan.map((j) => j.nama).filter((n) => n !== "Lainnya" && n !== "Panen"),
    "Semprot",
    "Kocor",
    "Tabur",
  ];
  it("src/inti tidak memuat nama bahan atau jenis kegiatan", () => {
    const berkas = semuaBerkas(path.resolve(__dirname, "../src/inti"));
    expect(berkas.length).toBeGreaterThan(5);
    const temuan: string[] = [];
    for (const f of berkas) {
      const isi = fs.readFileSync(f, "utf8");
      for (const n of nama) if (isi.includes(`"${n}"`) || isi.includes(`'${n}'`)) temuan.push(`${path.basename(f)}: ${n}`);
    }
    expect(temuan).toEqual([]);
  });
});
