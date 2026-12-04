/**
 * Isi awal dan prinsip "data, bukan kode" (RANCANGAN §2.3 butir 7; §12 uji tanpa isi awal).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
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

describe("sub kategori jatah mingguan (Tahap 2 K-3)", () => {
  it("templat menandai tepat satu sub, berjenis piutang_pengelola di kategori berperan kasbon_pengelola", () => {
    const ia = isiAwalJagungManis.inti;
    const tanda = ia.sub_kategori.filter((s) => s.tanda_jatah);
    expect(tanda).toHaveLength(1);
    expect(tanda[0].jenis).toBe("piutang_pengelola");
    expect(ia.kategori.find((k) => k.nama === tanda[0].kategori)?.peran).toBe("kasbon_pengelola");
  });

  it("tanda ikut tersalin ke kebun; subKategoriJatah menemukannya dan siap dipakai", async () => {
    const subs = await A.daftar(k.kxA, S.sub_kategori);
    const tanda = subs.filter((s) => s.tanda_jatah);
    expect(tanda).toHaveLength(1);
    const j = await A.subKategoriJatah(k.kxA);
    expect(j?.sub.id).toBe(tanda[0].id);
    expect(j?.kategori?.peran).toBe("kasbon_pengelola");
    expect(j?.siap).toBe(true);
    // Kebun tanpa isi awal belum punya sub jatah: tombol mati.
    expect(await A.subKategoriJatah(k.kxB)).toBeNull();
  });

  it("tanda kedua, tanda di kategori lain, dan tanda pada jenis lain ditolak lapisan akses (jalur penyunting umum)", async () => {
    const subs = await A.daftar(k.kxA, S.sub_kategori);
    const kat = await A.daftar(k.kxA, S.kategori);
    const kasbon = kat.find((x) => x.peran === "kasbon_pengelola")!;
    const pribadiLain = subs.find((s) => s.kategori_id === kasbon.id && !s.tanda_jatah)!;
    // Tanda kedua
    await expect(A.ubah(k.kxA, "atur_usaha", S.sub_kategori, pribadiLain.id, { tanda_jatah: true })).rejects.toThrow(/sudah ditandai/);
    await expect(
      A.buat(k.kxA, "atur_usaha", S.sub_kategori, { nama: "Jatah 2", kategori_id: kasbon.id, jenis: "piutang_pengelola", tanda_jatah: true }),
    ).rejects.toBeInstanceOf(A.GalatData);
    // Kategori bukan kasbon_pengelola
    const lain = kat.find((x) => x.peran === "tenaga_kerja")!;
    const subLain = subs.find((s) => s.kategori_id === lain.id)!;
    await expect(A.ubah(k.kxA, "atur_usaha", S.sub_kategori, subLain.id, { tanda_jatah: true })).rejects.toBeInstanceOf(A.GalatData);
    // Jenisnya benar (piutang_pengelola) tetapi kategorinya bukan kasbon_pengelola: ditolak karena peran kategori.
    await expect(
      A.buat(k.kxA, "atur_usaha", S.sub_kategori, { nama: "Jatah Salah Kategori", kategori_id: lain.id, jenis: "piutang_pengelola", tanda_jatah: true }),
    ).rejects.toThrow(/Kasbon Pengelola/);
    // Jenis bukan piutang_pengelola pada sub yang bertanda
    const jatah = subs.find((s) => s.tanda_jatah)!;
    await expect(A.ubah(k.kxA, "atur_usaha", S.sub_kategori, jatah.id, { jenis: "biaya_umum" })).rejects.toThrow(/Piutang Pengelola/);
    // Memindahkan tanda: lepas dulu, lalu tandai yang lain
    await A.ubah(k.kxA, "atur_usaha", S.sub_kategori, jatah.id, { tanda_jatah: false });
    await A.ubah(k.kxA, "atur_usaha", S.sub_kategori, pribadiLain.id, { tanda_jatah: true });
    expect((await A.subKategoriJatah(k.kxA))?.sub.id).toBe(pribadiLain.id);
    // Kembalikan seperti semula
    await A.ubah(k.kxA, "atur_usaha", S.sub_kategori, pribadiLain.id, { tanda_jatah: false });
    await A.ubah(k.kxA, "atur_usaha", S.sub_kategori, jatah.id, { tanda_jatah: true });
  });

  it("sub bertanda yang nonaktif membuat tombol tidak siap", async () => {
    const j = (await A.subKategoriJatah(k.kxA))!;
    await A.ubah(k.kxA, "atur_usaha", S.sub_kategori, j.sub.id, { aktif: false });
    expect((await A.subKategoriJatah(k.kxA))?.siap).toBe(false);
    await A.ubah(k.kxA, "atur_usaha", S.sub_kategori, j.sub.id, { aktif: true });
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

describe("mesin hitung tidak memuat nama isi awal (ATURAN-HITUNG §0, §19 nomor 23)", () => {
  // Mesin hitung membedakan lewat tanda dan peran pada data, tidak pernah lewat nama.
  // Nama dicari sebagai literal utuh (string, templat, atau isi regex) di kode, dan sebagai teks berkutip di komentar.
  // Komentar yang mengutip ATURAN-HITUNG (memuat "ATURAN" atau sebuah kode aturan) boleh menyebut nama.
  const DIREKTORI = ["../src/inti/hitung", "../src/modul/tanaman/hitung"].map((d) => path.resolve(__dirname, d));
  // Pengecualian sempit per berkas, dengan alasan. Kunci: "<berkas relatif>|<nama>".
  const IZIN = new Set([
    // Label tampilan kode fase 'panen' (dipakai bila tidak ada fase bertanda panen), bukan pembeda hitung.
    "src/modul/tanaman/hitung/label.ts|Panen",
  ]);
  const ia = isiAwalJagungManis.inti;
  const nama = [
    ...new Set([
      ...ia.kategori.map((x) => x.nama),
      ...ia.sub_kategori.map((x) => x.nama),
      ...ia.satuan.map((x) => x.nama),
      ...ia.bahan.map((x) => x.nama),
      ...ia.jenis_kegiatan.map((x) => x.nama),
      ...Object.values(ia.pilihan).flat(),
      // Isi awal fase dan jenis kerja (RANCANGAN §5, fase_tanam dan jenis_kerja); belum ada di templat isi awal
      "Pra-tanam",
      "Vegetatif awal",
      "Vegetatif",
      "Berbunga",
      "Pengisian biji",
      "Kocor",
      "Semprot",
      "Tabur",
      "HOK",
    ]),
  ];
  // Hanya awalan keluarga aturan yang nyata, agar nama seperti "SP-36" tidak terbaca sebagai rujukan aturan.
  const KELUARGA = "TX|DO|HT|ST|TK|LB|BH|AS|NR|AG|KL|PR|DN|PL|TL|AK|KA|SR|KD";
  const MENGUTIP_ATURAN = new RegExp(`ATURAN|(?<![A-Za-z0-9_-])(?:${KELUARGA})-\\d`);

  function periksa(berkas: string, teks = fs.readFileSync(berkas, "utf8")): string[] {
    const sf = ts.createSourceFile(berkas, teks, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const rel = path.relative(path.resolve(__dirname, ".."), berkas).replace(/\\/g, "/");
    const temuan: string[] = [];
    const lapor = (pos: number, n: string, asal: string) => {
      if (IZIN.has(`${rel}|${n}`)) return;
      const { line } = sf.getLineAndCharacterOfPosition(pos);
      temuan.push(`${rel}:${line + 1} ${asal} "${n}"`);
    };
    const komentarDilihat = new Set<number>();
    const periksaKomentar = (pos: number) => {
      for (const r of [...(ts.getLeadingCommentRanges(teks, pos) ?? []), ...(ts.getTrailingCommentRanges(teks, pos) ?? [])]) {
        if (komentarDilihat.has(r.pos)) continue;
        komentarDilihat.add(r.pos);
        const isi = teks.slice(r.pos, r.end);
        if (MENGUTIP_ATURAN.test(isi)) continue;
        for (const n of nama) if (isi.includes(`"${n}"`) || isi.includes(`'${n}'`)) lapor(r.pos, n, "komentar");
      }
    };
    const jelajah = (node: ts.Node) => {
      if (node.pos < 0) return;
      periksaKomentar(node.pos);
      periksaKomentar(node.end);
      if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
        const isi = node.text.trim();
        for (const n of nama) if (isi === n) lapor(node.getStart(), n, "literal");
      } else if (ts.isRegularExpressionLiteral(node)) {
        const sumber = node.text.toLowerCase();
        for (const n of nama) if (n.length > 2 && sumber.includes(n.toLowerCase())) lapor(node.getStart(), n, "regex");
      }
      ts.forEachChild(node, jelajah);
    };
    jelajah(sf);
    periksaKomentar(sf.endOfFileToken.pos);
    const baris = (s: string) => Number(/:(\d+) /.exec(s)?.[1] ?? 0);
    return temuan.sort((a, b) => baris(a) - baris(b));
  }

  it("src/inti/hitung dan src/modul/tanaman/hitung bebas nama isi awal", () => {
    const berkas = DIREKTORI.flatMap((d) => semuaBerkasTs(d));
    expect(berkas.length).toBeGreaterThan(10);
    expect(nama).toEqual(expect.arrayContaining(["Urea", "HOK", "Tenaga Kerja", "Sewa Lahan", "Vegetatif", "Kocor", "Olah lahan"]));
    expect(berkas.flatMap((f) => periksa(f))).toEqual([]);
  });

  it("pemeriksa menangkap literal dan komentar tanpa rujukan, tetapi melewatkan komentar yang mengutip aturan", () => {
    // Contoh ini sengaja tidak memuat kode aturan nyata, agar tidak terhitung oleh gerbang cakupan-aturan.test.ts.
    const contoh = [
      'const a = x.nama === "HOK";',
      "const b = /kocor/i;",
      "const c = `Vegetatif`;",
      '// pakai "Urea" di sini',
      '// ZZ-9 bukan keluarga aturan: "Olah lahan"',
      '/** Lihat ATURAN-HITUNG: "Semprot" per tangki. */',
      'const d = "sewa";',
      '// "SP-36" bukan rujukan aturan',
    ].join("\n");
    const t = periksa(path.resolve(__dirname, "contoh.ts"), contoh).map((s) => s.replace(/^.*?:(\d+) /, "$1 "));
    expect(t).toEqual([
      '1 literal "HOK"',
      '2 regex "Kocor"',
      '3 literal "Vegetatif"',
      '4 komentar "Urea"',
      '5 komentar "Olah lahan"',
      '8 komentar "SP-36"',
    ]);
  });
});

function semuaBerkasTs(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? semuaBerkasTs(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}
