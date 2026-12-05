/**
 * Isi awal dan prinsip "data, bukan kode" (RANCANGAN §2.3 butir 7; §12 uji tanpa isi awal; rancangan Tahap 5 §8.8
 * T-SCAN: daftar nama diturunkan dari isi awal inti + agronomi, jalur pindaian Tahap 5, penjaga angka agronomi).
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun } from "./bantu/kebun";
import { isiAwalJagungManis } from "@/modul/tanaman/templat/jagung-manis";
import { isiAwalAgronomiJagungManis } from "@/modul/tanaman/templat/jagung-manis-agronomi";
import { PARAMETER_PANEN_BAWAAN, SENSITIVITAS_HARGA_BAWAAN, SENSITIVITAS_PRODUKTIVITAS_BAWAAN } from "@/modul/tanaman/hitung/jenis";
import { eq } from "drizzle-orm";
import { daftarkanModul } from "@/inti/kontrak/modul";
import { modulTanaman } from "@/modul/tanaman";
import type { IsiAwalTanaman, TemplatIsiAwal } from "@/modul/tanaman/templat/jenis";
import { pasangIsiAwalAgronomi, pratinjauIsiAwalAgronomi, pratinjauIsiAwalDari, rencanaIsiAwal } from "@/modul/tanaman/catat/isi-awal";
import { muatPustaka } from "@/modul/tanaman/tampil/muat";
import { siapkanKebunKosong } from "./bantu/kebun";

// Pemuat layar (`muatPustaka`) bertanda server-only; di uji, penanda itu dikosongkan seperti uji alur lainnya.
vi.mock("server-only", () => ({}));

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

  it("isi awal agronomi ikut tersalin (Tahap 5 D-26): 3 jenis kerja, 1 templat, 6 fase templat, 18 baris, 3 pustaka", async () => {
    expect((await A.daftar(k.kxA, T.jenis_kerja)).length).toBe(3);
    expect((await A.daftar(k.kxA, T.templat_timeline)).map((t) => t.kode_asal)).toEqual([isiAwalJagungManis.kode]);
    expect((await A.daftar(k.kxA, T.templat_fase)).length).toBe(6);
    expect((await A.daftar(k.kxA, T.templat_timeline_baris)).length).toBe(18);
    expect((await A.daftar(k.kxA, T.pustaka)).length).toBe(3);
    // Isi awal tidak membuat data bermusim (timeline, fase, parameter, tanam): musim belum ada saat kebun dibuat.
    for (const t of [T.timeline, T.fase_tanam, T.parameter_tanam, T.tanam]) expect((await A.daftar(k.kxA, t)).length).toBe(0);
  });

  it("kebun kosong benar-benar kosong", async () => {
    for (const t of [S.kategori, S.sub_kategori, S.bahan, S.satuan, S.jenis_kegiatan, S.pilihan, T.jenis_kerja, T.templat_timeline, T.pustaka]) {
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

// ---------------------------------------------------------------------------
// Daftar nama isi awal, diturunkan dari isi awal (inti + agronomi), tidak ditulis tangan (rancangan Tahap 5 §8.8).
// ---------------------------------------------------------------------------

const ag = isiAwalAgronomiJagungManis;
/** Nama isi awal agronomi: jenis kerja, templat, fase templat, teks kegiatan baris, judul pustaka, komoditas. */
const NAMA_AGRONOMI = [
  ...new Set([
    ...ag.jenis_kerja.map((j) => j.nama),
    ...ag.templat.flatMap((t) => [t.nama, ...(t.komoditas ? [t.komoditas] : []), ...t.fase.map((f) => f.nama), ...t.baris.map((b) => b.kegiatan)]),
    ...ag.pustaka.map((p) => p.judul),
  ]),
];
/**
 * Kata umum yang kebetulan juga nama isi awal; dipakai antarmuka dan aturan sebagai kata biasa (status "Panen", menu
 * "Lainnya"), sehingga tidak dipindai sebagai nama.
 */
const KATA_UMUM = new Set(["Lainnya", "Panen"]);
/** Nama yang tidak boleh tertanam di kode di luar folder isi awal: bahan, jenis kegiatan, dan semua nama agronomi. */
const NAMA_AGRONOMI_DAN_BAHAN = [
  ...new Set([
    ...isiAwalJagungManis.inti.bahan.map((b) => b.nama),
    ...isiAwalJagungManis.inti.jenis_kegiatan.map((j) => j.nama),
    ...NAMA_AGRONOMI,
  ]),
].filter((n) => !KATA_UMUM.has(n));

function semuaBerkas(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? semuaBerkas(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}
const AKAR = path.resolve(__dirname, "..");
const relatif = (f: string) => path.relative(AKAR, f).replace(/\\/g, "/");

describe("tidak ada nama isi awal yang tertanam di kode inti", () => {
  const nama = NAMA_AGRONOMI_DAN_BAHAN;
  it("daftar nama diturunkan dari isi awal inti dan agronomi", () => {
    expect(nama).toEqual(expect.arrayContaining(["Urea", "Olah lahan", "Semprot", "Kocor", "Tabur", "Vegetatif awal", "Berbunga"]));
    expect(nama).not.toContain("Panen");
  });
  it("src/inti tidak memuat nama bahan, jenis kegiatan, atau nama agronomi", () => {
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
      // Isi awal agronomi (fase, jenis kerja, templat, kegiatan, pustaka), diturunkan dari data isi awal.
      ...NAMA_AGRONOMI,
    ]),
  ];
  const periksa = buatPemeriksa(nama, IZIN);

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

describe("T-SCAN Tahap 5: nama isi awal hanya di src/modul/tanaman/templat (rancangan §8.8)", () => {
  // Jalur yang dipindai: inti hitung/tampil/catat, seluruh Modul Tanaman kecuali templat/, rute Agronomi, dan grafik.
  // Rute yang belum dibuat slice layar dilewati (existsSync) dan otomatis ikut dipindai begitu ada.
  const JALUR = [
    "src/inti/hitung",
    "src/inti/tampil",
    "src/inti/catat",
    "src/modul/tanaman",
    "src/app/k/[usahaId]/lahan",
    "src/app/k/[usahaId]/jadwal",
    "src/app/k/[usahaId]/pustaka",
    "src/app/k/[usahaId]/lainnya",
    "src/app/k/[usahaId]/laporan/kelayakan",
    "src/app/k/[usahaId]/pengaturan/agronomi",
    "src/ui/grafik",
  ];
  const RUMAH_ISI_AWAL = "src/modul/tanaman/templat/";
  // Pengecualian sempit per berkas, dengan alasan. Kunci: "<berkas relatif>|<nama>".
  const IZIN = new Set<string>([
    // Judul kolom "Tanam" (tanggal tanam) di tabel kembar lini masa (rancangan §7.1), kata umum, bukan jenis kegiatan.
    "src/ui/grafik/pita-fase.tsx|Tanam",
  ]);
  const periksa = buatPemeriksa(NAMA_AGRONOMI_DAN_BAHAN, IZIN);
  const berkas = () => JALUR.flatMap((j) => semuaBerkas(path.join(AKAR, j))).filter((f) => !relatif(f).startsWith(RUMAH_ISI_AWAL));

  it("folder templat adalah satu-satunya rumah isi awal; jalur pindaian mencakup modul, inti, dan rute yang ada", () => {
    const semua = berkas().map(relatif);
    expect(semua.some((f) => f.startsWith("src/modul/tanaman/catat/"))).toBe(true);
    expect(semua.some((f) => f.startsWith("src/modul/tanaman/layar/"))).toBe(true);
    expect(semua.some((f) => f.startsWith("src/inti/tampil/"))).toBe(true);
    expect(semua.some((f) => f.startsWith(RUMAH_ISI_AWAL))).toBe(false);
    expect(semuaBerkas(path.join(AKAR, RUMAH_ISI_AWAL)).length).toBeGreaterThan(0);
  });

  it("berkas baru Tahap 6 ikut dipindai (rancangan Tahap 6 §8.8): kait layar persiapan dan rujukan, jadwal abaikan, rute Jadwal", () => {
    const semua = new Set(berkas().map(relatif));
    for (const f of ["src/modul/tanaman/layar/persiapan.ts", "src/modul/tanaman/layar/rujukan.ts"]) {
      expect(fs.existsSync(path.join(AKAR, f)), f).toBe(true);
      expect(semua.has(f), f).toBe(true);
    }
    // Dibuat slice lain; ikut dipindai begitu ada.
    const jadwalAbaikan = "src/modul/tanaman/catat/jadwal-abaikan.ts";
    if (fs.existsSync(path.join(AKAR, jadwalAbaikan))) expect(semua.has(jadwalAbaikan)).toBe(true);
    const rute = semuaBerkas(path.join(AKAR, "src/app/k/[usahaId]/jadwal")).map(relatif);
    for (const f of rute) expect(semua.has(f), f).toBe(true);
  });

  it("tidak ada nama bahan, jenis kegiatan, fase, jenis kerja, templat, kegiatan, atau pustaka isi awal di jalur pindaian", () => {
    expect(berkas().flatMap((f) => periksa(f))).toEqual([]);
  });

  it("pemeriksa juga membaca teks JSX dan berkas .tsx", () => {
    const contoh = 'export const X = () => <p title="Tabur">Vegetatif awal</p>;';
    const t = periksa(path.join(AKAR, "contoh.tsx"), contoh).map((s) => s.replace(/^.*?:(\d+) /, "$1 "));
    expect(t).toEqual(['1 literal "Tabur"', '1 jsx "Vegetatif awal"']);
  });
});

describe("T-SCAN Tahap 5: teks antarmuka tanpa contoh nama isi awal (catatan kebun kosong §1.3)", () => {
  // Contoh di teks bantuan dan placeholder ("Misalnya Urea 2 karung") menamai data isi awal. Dicari sebagai kata utuh di
  // dalam teks (literal, JSX, komentar), tanpa membedakan huruf besar.
  const BERKAS = ["src/app/k/[usahaId]/catatan/belanja/form.tsx", "src/app/k/[usahaId]/pengaturan/_editor/konfigurasi.ts", "src/ui/draf/rekaman.ts"];
  // Kata umum yang juga nama jenis kegiatan ("tanggal tanam", "musim panen", "biaya olah lahan" = konsep tanda olah
  // lahan inti) tidak dicari sebagai kata.
  const UMUM = new Set([...KATA_UMUM, "Tanam", "Pengairan", "Olah lahan"]);
  const nama = [
    ...new Set([
      ...isiAwalJagungManis.inti.bahan.map((b) => b.nama),
      ...isiAwalJagungManis.inti.jenis_kegiatan.map((j) => j.nama),
      ...ag.jenis_kerja.map((j) => j.nama),
      ...ag.templat.flatMap((t) => (t.komoditas ? [t.komoditas] : [])),
    ]),
  ].filter((n) => !UMUM.has(n));
  const pola = (n: string) => new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");

  function kataDalamTeks(f: string): string[] {
    const teks = fs.readFileSync(path.join(AKAR, f), "utf8");
    const temuan: string[] = [];
    teks.split(/\r?\n/).forEach((baris, i) => {
      for (const n of nama) if (pola(n).test(baris)) temuan.push(`${f}:${i + 1} "${n}"`);
    });
    return temuan;
  }

  it("berkas teks antarmuka yang dulu memuat contoh jagung tidak menamai bahan, jenis kegiatan, jenis kerja, atau komoditas", () => {
    for (const f of BERKAS) expect(fs.existsSync(path.join(AKAR, f)), f).toBe(true);
    expect(BERKAS.flatMap(kataDalamTeks)).toEqual([]);
  });
});

describe("T-SCAN Tahap 5: penjaga angka agronomi di src/modul/tanaman/{catat,tampil,layar} (rancangan §8.8; cocok S-9)", () => {
  // Umur panen dan hari rambut ke panen (bawaan D-10 hanya di mesin, src/modul/tanaman/hitung/jenis.ts), 66 (umur panen
  // di prototipe), 30 (tanggal tanam jauh; cocok S-9). Diturunkan dari konstanta mesin, tidak ditulis ulang.
  // 14 tidak dilarang: jendela W-RAMBUT-MELESET kini diturunkan dari parameter (cocok S-9), dan 14 dipakai aturan
  // tampilan yang bukan angka tanaman (jendela jadwal, langkah sumbu 7/14/28 hari).
  const DILARANG = new Set<number>([
    66,
    PARAMETER_PANEN_BAWAAN.umur_panen_awal_hst,
    PARAMETER_PANEN_BAWAAN.umur_panen_akhir_hst,
    PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_awal,
    PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_akhir,
    30,
  ]);
  const DERET_DILARANG = [SENSITIVITAS_PRODUKTIVITAS_BAWAAN, SENSITIVITAS_HARGA_BAWAAN];
  /**
   * Konstanta bernama yang boleh memakai angka di atas, dengan alasan:
   * - HARI_JADWAL: jendela jadwal (RANCANGAN §7.2), aturan tampilan, bukan angka tanaman (dijaga bila 14 kelak dilarang);
   * - HARI_TANAM_JAUH: peringatan tanggal tanam lebih dari 30 hari ke depan, pemeriksaan tanggal umum (cocok S-9).
   */
  // - HARI_TERLEWAT: batas umur baris Terlewat (rancangan Tahap 6 §8.8, TL-12), aturan tampilan jadwal seperti
  //   HARI_JADWAL. Kini berada di src/modul/tanaman/hitung (di luar penjaga ini); dicantumkan agar penjaga yang kelak
  //   diperluas ke hitung/ tidak menandainya.
  const KONSTANTA_BOLEH = new Set(["HARI_JADWAL", "HARI_TANAM_JAUH", "HARI_TERLEWAT"]);
  const JALUR = ["src/modul/tanaman/catat", "src/modul/tanaman/tampil", "src/modul/tanaman/layar"];

  function periksaAngka(berkas: string, teks = fs.readFileSync(berkas, "utf8")): string[] {
    const kind = berkas.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(berkas, teks, ts.ScriptTarget.Latest, true, kind);
    const rel = relatif(berkas);
    const temuan: string[] = [];
    const baris = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
    const dalamKonstantaBoleh = (n: ts.Node): boolean => {
      for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
        if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return KONSTANTA_BOLEH.has(p.name.text);
      }
      return false;
    };
    const nilaiAngka = (e: ts.Expression): number | null => {
      if (ts.isNumericLiteral(e)) return Number(e.text);
      if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(e.operand)) return -Number(e.operand.text);
      return null;
    };
    const jelajah = (node: ts.Node) => {
      if (ts.isNumericLiteral(node) && DILARANG.has(Number(node.text)) && !dalamKonstantaBoleh(node)) {
        temuan.push(`${rel}:${baris(node)} angka ${node.text}`);
      } else if (ts.isArrayLiteralExpression(node)) {
        const isi = node.elements.map((e) => nilaiAngka(e as ts.Expression));
        for (const d of DERET_DILARANG) if (isi.length === d.length && isi.every((x, i) => x === d[i])) temuan.push(`${rel}:${baris(node)} deret [${d.join(", ")}]`);
      }
      ts.forEachChild(node, jelajah);
    };
    jelajah(sf);
    return temuan;
  }

  it("tidak ada angka umur panen, hari rambut, atau deret sensitivitas bawaan di perintah, proyektor, dan kait layar", () => {
    const berkas = JALUR.flatMap((j) => semuaBerkas(path.join(AKAR, j)));
    expect(berkas.length).toBeGreaterThan(3);
    expect(berkas.flatMap((f) => periksaAngka(f))).toEqual([]);
  });

  it("penjaga menangkap literal dan deret, dan melewatkan konstanta yang diizinkan", () => {
    const contoh = [
      "const a = 68;",
      "const HARI_JADWAL = 14;",
      "const b = tambahHari(h, 30);",
      "const c = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 25];",
      "const d = 1000 / 10000;",
      "const HARI_TANAM_JAUH = 30;",
      "const e = [3000, 4000, 5000, 6000, 7000];",
    ].join("\n");
    const t = periksaAngka(path.join(AKAR, "contoh.ts"), contoh).map((s) => s.replace(/^.*?:(\d+) /, "$1 "));
    expect(t).toEqual([
      "1 angka 68",
      "3 angka 30",
      "4 deret [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 25]",
      "4 angka 18",
      "4 angka 24",
      "7 deret [3000, 4000, 5000, 6000, 7000]",
    ]);
  });
});

// ---------------------------------------------------------------------------
// Pemeriksa nama (AST): literal utuh (string, templat, teks JSX), isi regex, dan teks berkutip di komentar.
// Komentar yang mengutip ATURAN-HITUNG (memuat "ATURAN" atau sebuah kode aturan) boleh menyebut nama.
// ---------------------------------------------------------------------------

// Hanya awalan keluarga aturan yang nyata, agar nama seperti "SP-36" tidak terbaca sebagai rujukan aturan.
const KELUARGA = "TX|DO|HT|ST|TK|LB|BH|AS|NR|AG|KL|PR|DN|PL|TL|AK|KA|SR|KD";
const MENGUTIP_ATURAN = new RegExp(`ATURAN|(?<![A-Za-z0-9_-])(?:${KELUARGA})-\\d`);

/** Pemeriksa untuk daftar `nama`; `izin` = pengecualian sempit "<berkas relatif>|<nama>". */
function buatPemeriksa(nama: readonly string[], izin: ReadonlySet<string>) {
  return function periksa(berkas: string, teks = fs.readFileSync(berkas, "utf8")): string[] {
    const kind = berkas.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(berkas, teks, ts.ScriptTarget.Latest, true, kind);
    const rel = relatif(berkas);
    const temuan: string[] = [];
    const lapor = (pos: number, n: string, asal: string) => {
      if (izin.has(`${rel}|${n}`)) return;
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
      } else if (ts.isJsxText(node)) {
        const isi = node.text.trim();
        for (const n of nama) if (isi === n) lapor(node.getStart(), n, "jsx");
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
  };
}

function semuaBerkasTs(dir: string): string[] {
  return semuaBerkas(dir);
}

// ---------------------------------------------------------------------------
// Rancangan Tahap 6 D-32 (§8.3 baris Tabel B): saluran templat arsip, diuji dengan isi awal KHUSUS UJI. Data arsip
// sebenarnya (transkripsi workbook) belum dibuat dan menunggu pemilik; teks di bawah sengaja netral.
// ---------------------------------------------------------------------------

describe("templat arsip di isi awal (rancangan Tahap 6 D-32; kritik ux S-4)", () => {
  const KODE_MODUL_UJI = "uji_isi_awal_arsip";
  const bahanContoh = ag.templat[0].baris.find((b) => b.bahan)!.bahan!;
  const templatArsip: TemplatIsiAwal = {
    kode_asal: "uji_arsip_kedua",
    nama: "Templat arsip uji",
    komoditas: null,
    keterangan: "Templat uji yang disalin dalam keadaan diarsipkan.",
    diarsipkan: true,
    parameter: {
      umur_panen_awal_hst: null,
      umur_panen_akhir_hst: null,
      hari_rambut_ke_panen_awal: null,
      hari_rambut_ke_panen_akhir: null,
      potensi_hasil_min_ton_ha: null,
      potensi_hasil_maks_ton_ha: null,
    },
    fase: [{ nama: "Fase uji", hst_mulai: 0 }],
    baris: [
      { hst: 3, fase: "Fase uji", kegiatan: "Kegiatan arsip uji 1", bahan: bahanContoh, dosis_per_1000: 2, jenis_kerja: null, cara_aplikasi: null },
      { hst: 9, fase: "Fase uji", kegiatan: "Kegiatan arsip uji 2", bahan: null, dosis_per_1000: null, jenis_kerja: null, cara_aplikasi: null },
    ],
  };
  const pustakaArsip = { judul: "Halaman arsip uji", isi: "Isi halaman uji.", sumber: null };
  const isiUji: IsiAwalTanaman = { ...ag, templat: [...ag.templat, templatArsip], pustaka: [...ag.pustaka, pustakaArsip] };
  const kodeIsi = isiAwalJagungManis.kode;
  const kunciUji = (n: number) => (0x1a6d32 + n).toString(16).padStart(32, "0");

  let kb: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  let kx: A.Konteks;

  beforeAll(async () => {
    daftarkanModul({ ...modulTanaman, kode: KODE_MODUL_UJI, tabel: [], tindakanTabel: undefined, isiAwal: [{ ...isiAwalJagungManis, modul: isiUji }] });
    // Kebun dibuat dari isi awal sebenarnya (satu templat), lalu dipindah ke modul uji yang isi awalnya punya templat
    // arsip tambahan: keadaan kebun lama sesudah data arsip kelak ditambahkan ke isi awal.
    kb = await siapkanKebunKosong(u.db, { isi_awal: kodeIsi, nama: "Kebun Arsip Uji" });
    await u.db.update(S.usaha).set({ modul: KODE_MODUL_UJI }).where(eq(S.usaha.id, kb.usaha));
    kx = await A.konteksUsaha(u.db, kb.pemodal, kb.usaha);
  });

  it("isi awal sebenarnya tidak memuat templat arsip; tanpa templat arsip tawaran tidak muncul", async () => {
    expect(ag.templat.every((t) => !t.diarsipkan)).toBe(true);
    const pra = await pratinjauIsiAwalDari(kx, kodeIsi, ag);
    expect(pra?.sudah_terpasang).toBe(true);
  });

  it("kebun yang baru punya templat pertama ditawari Tambahkan isi awal (menurut kode asal templat arsip)", async () => {
    const pra = await pratinjauIsiAwalAgronomi(kx, kodeIsi);
    expect(pra).toMatchObject({
      kode: kodeIsi,
      sudah_terpasang: false,
      templat_baru: 1,
      baris_baru: templatArsip.baris.length,
      jenis_kerja_baru: 0,
      pustaka_baru: 1,
      bahan_tak_cocok: [],
    });
  });

  it("sesudah dipasang: 2 templat, yang diarsipkan tidak tampil di Pakai templat, pustaka ada; pemasangan kedua menulis 0 baris", async () => {
    const h = await pasangIsiAwalAgronomi(kx, { kode: kodeIsi }, { hariIni: "2026-12-05", kunci: kunciUji(1) });
    expect(h.ulang).toBe(false);
    expect(h.banyak).toEqual({ jenis_kerja: 0, templat: 1, fase: 1, baris: 2, pustaka: 1 });

    const templat = await A.daftar(kx, T.templat_timeline);
    expect(templat).toHaveLength(2);
    const arsip = templat.find((t) => t.kode_asal === templatArsip.kode_asal)!;
    expect(arsip).toMatchObject({ nama: templatArsip.nama, diarsipkan: true });
    const utama = templat.find((t) => t.kode_asal === kodeIsi)!;
    expect(utama.diarsipkan).toBe(false);
    const barisArsip = (await A.daftar(kx, T.templat_timeline_baris)).filter((r) => r.templat_id === arsip.id);
    expect(barisArsip.map((r) => r.kegiatan)).toEqual(templatArsip.baris.map((b) => b.kegiatan));
    expect(barisArsip[0].bahan_id).not.toBeNull();

    // Pakai templat dan Pustaka membaca templat tanpa arsip (muatTemplatSemua(kx, false), sama dengan muatOpsiTimeline).
    const sumber = await muatPustaka(kx);
    expect(sumber.templat.map((t) => t.id)).toEqual([utama.id]);
    expect(sumber.halaman.map((p) => p.judul)).toContain(pustakaArsip.judul);
    expect(sumber.halaman).toHaveLength(ag.pustaka.length + 1);

    const pra = await pratinjauIsiAwalAgronomi(kx, kodeIsi);
    expect(pra?.sudah_terpasang).toBe(true);

    const riwayatSebelum = (await A.riwayatUsaha(kx, { batas: 10_000 })).length;
    const h2 = await pasangIsiAwalAgronomi(kx, { kode: kodeIsi }, { hariIni: "2026-12-05", kunci: kunciUji(2) });
    expect(h2.ulang).toBe(false);
    expect(h2.banyak).toEqual({ jenis_kerja: 0, templat: 0, fase: 0, baris: 0, pustaka: 0 });
    expect(h2.peringatan.map((p) => p.kode)).toEqual(["W-ISI-AWAL-ADA"]);
    expect(await A.daftar(kx, T.templat_timeline)).toHaveLength(2);
    expect((await A.riwayatUsaha(kx, { batas: 10_000 })).length).toBe(riwayatSebelum);
  });

  it("kritik ux S-4: pustaka bawaan yang diganti judul atau dihapus tidak memunculkan tawaran lagi", async () => {
    const halaman = await A.daftar(kx, T.pustaka);
    const [a, b] = halaman.filter((p) => ag.pustaka.some((x) => x.judul === p.judul));
    await A.ubah(kx, "atur_usaha", T.pustaka, a.id, { judul: "Judul pilihan Pemodal" });
    await A.hapus(kx, "atur_usaha", T.pustaka, b.id);
    const pra = await pratinjauIsiAwalAgronomi(kx, kodeIsi);
    expect(pra?.sudah_terpasang).toBe(true);
    expect(pra?.pustaka_baru).toBe(2);
  });

  it("kode asal kembar di satu isi awal = isi awal rusak", () => {
    const kembar: IsiAwalTanaman = { ...ag, templat: [...ag.templat, { ...templatArsip, kode_asal: ag.templat[0].kode_asal }] };
    expect(() => rencanaIsiAwal(kembar, { bahan: [], jenis_kerja: [], templat: [], pustaka: [] })).toThrow(/Isi awal rusak/);
  });

  // Sapuan kebun kosong atas medan DTO baru Tahap 6 ada di uji/alur/kebun-kosong.test.ts ("§8.3 medan DTO Tahap 6 di
  // kebun kosong", slice D).
});
