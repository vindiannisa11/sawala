/**
 * Kartu langkah persiapan Pemodal dan spanduk Pengelola (rancangan Tahap 6 D-9, D-10; keputusan kritik BB-1/W-1, W-2,
 * W-3). Bagian murni dirender dari langkah buatan; skenario basis data memanggil komponen server `LangkahPersiapan`
 * langsung di atas `siapkanDuaKebun` (konteks dibaca ulang setiap panggilan, seperti `konteksKini` per permintaan).
 *
 * - W-1: buka musim, sakelar akses, dan simpan ambang TIDAK menandai Parameter selesai; hanya `aksiUbahParameter`.
 * - W-2: tidak ada langkah "Tanggal tanam"; Templat timeline opsional dan tidak menahan kartu; kebun yang sudah jalan
 *   (musim kedua dibuka tanpa tanggal tanam) tidak menampilkan kartu.
 * - Gerbang A2 (`persiapanSaja`, temuan pemeriksa 3d): hanya kebun tanpa data yang kehilangan Dashboard; kebun berjalan
 *   yang langkah wajibnya mundur (Pengelola satu-satunya dikeluarkan) tetap melihat Dashboard dengan kartu di atasnya.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn(), notFound: vi.fn() }));
const keadaan: { kx: (usahaId: string) => Promise<unknown> } = { kx: async () => null };
vi.mock("@/app/_server/sesi", () => ({ konteksKini: (usahaId: string) => keadaan.kx(usahaId) }));

import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { bukaMusim } from "@/inti/catat/musim/musim";
import { NAMA_PERAN_KATEGORI } from "@/inti/tampil/teks-umum";
import {
  kebunSiap,
  persiapanSaja,
  persiapanTampil,
  spandukPersiapan,
  susunLangkahPersiapan,
  TEKS_PARAMETER_BELUM_DIPERIKSA,
  TEKS_SPANDUK_BELUM_SIAP,
  type LangkahPersiapan as Langkah,
  type MasukanLangkahPersiapan,
} from "@/inti/tampil/persiapan";
import { dbUji } from "../bantu/db";
import { siapkanDuaKebun } from "../bantu/kebun";

const { KartuLangkahPersiapan, LangkahPersiapan, muatLangkahPersiapan } = await import("@/app/k/[usahaId]/_dashboard/persiapan");
const { SpandukBelumSiap } = await import("@/app/k/[usahaId]/_hari-ini/tampilan");
const { aksiUbahParameter } = await import("@/app/k/[usahaId]/pengaturan/parameter/aksi");

const KATEGORI_LENGKAP = [
  { peran: "tenaga_kerja" as const, aktif: true },
  { peran: "saprodi" as const, aktif: true },
  { peran: "kasbon_pengelola" as const, aktif: true },
];

function masukan(o: Partial<MasukanLangkahPersiapan> = {}): MasukanLangkahPersiapan {
  return {
    musim: [{ status: "terbuka" }],
    lahan: [{ aktif: true }],
    kategori: KATEGORI_LENGKAP,
    jumlah_tahun_usaha: 1,
    jumlah_bahan: 2,
    parameter_diperiksa: true,
    ada_kiriman_dana: true,
    jumlah_pengelola: 1,
    modul: [],
    ...o,
  };
}
const susun = (o: Partial<MasukanLangkahPersiapan> = {}) => susunLangkahPersiapan(masukan(o), "/k/u1", NAMA_PERAN_KATEGORI);
const cari = (l: Langkah[], kode: string) => l.find((x) => x.kode === kode)!;

describe("susunLangkahPersiapan (murni)", () => {
  it("urutan langkah, href mutlak, tanpa langkah Tanggal tanam (W-2)", () => {
    const l = susun({ modul: [{ kode: "templat", judul: "Templat timeline", ket: "x", selesai: false, href: "/pengaturan/agronomi/templat", opsional: true }] });
    expect(l.map((x) => x.kode)).toEqual(["daftar", "parameter", "lahan", "musim", "modul:templat", "dana", "pengelola"]);
    expect(cari(l, "modul:templat")).toMatchObject({ href: "/k/u1/pengaturan/agronomi/templat", opsional: true });
    expect(cari(l, "dana").href).toBe("/k/u1/buku/dana");
    expect(cari(l, "parameter").href).toBe("/k/u1/pengaturan/parameter");
    expect(l.some((x) => /tanam/i.test(x.judul))).toBe(false);
  });

  it("langkah opsional yang belum selesai tidak menahan kartu", () => {
    const l = susun({ modul: [{ kode: "templat", judul: "Templat timeline", ket: "x", selesai: false, href: "/t", opsional: true }] });
    expect(persiapanTampil(l)).toBe(false);
    expect(persiapanTampil(susun({ ada_kiriman_dana: false }))).toBe(true);
    // Gerbang A2: hanya kebun tanpa data yang Dashboard-nya diganti kartu persiapan.
    expect(persiapanSaja(susun({ ada_kiriman_dana: false }), false)).toBe(true);
    expect(persiapanSaja(susun({ jumlah_pengelola: 0 }), true)).toBe(false);
    expect(persiapanSaja(l, false)).toBe(false);
  });

  it('peran kategori kurang disebut namanya: "Tenaga Kerja, Saprodi, dan Kasbon Pengelola"', () => {
    const d = cari(susun({ kategori: [{ peran: "tanah", aktif: true }] }), "daftar");
    expect(d.selesai).toBe(false);
    expect(d.ket).toBe("Belum ada kategori berperan Tenaga Kerja, Saprodi, dan Kasbon Pengelola");
    expect(cari(susun({ kategori: [KATEGORI_LENGKAP[0], { peran: "saprodi", aktif: false }, KATEGORI_LENGKAP[2]] }), "daftar").ket).toBe(
      "Belum ada kategori berperan Saprodi",
    );
  });

  it('musim ada tetapi belum dibuka: "Musim belum dibuka", belum selesai', () => {
    const m = cari(susun({ musim: [{ status: "rencana" }] }), "musim");
    expect(m).toMatchObject({ selesai: false, ket: "Musim belum dibuka" });
    expect(cari(susun({ jumlah_tahun_usaha: 0, musim: [] }), "musim").selesai).toBe(false);
  });

  it("Parameter belum diperiksa: petunjuk Periksa lalu Simpan", () => {
    expect(cari(susun({ parameter_diperiksa: false }), "parameter")).toMatchObject({ selesai: false, ket: TEKS_PARAMETER_BELUM_DIPERIKSA });
  });
});

describe("KartuLangkahPersiapan", () => {
  it('tombol "Atur" setinggi 44 px, chip Opsional, langkah selesai berchip Sudah', () => {
    const l = susun({
      parameter_diperiksa: false,
      modul: [{ kode: "templat", judul: "Templat timeline", ket: "x", selesai: false, href: "/t", opsional: true }],
    });
    const html = renderToStaticMarkup(createElement(KartuLangkahPersiapan, { langkah: l }));
    expect(html).toContain('data-langkah="parameter"');
    expect(html).toContain("Opsional");
    expect(html).toContain("Sudah");
    const tombolAtur = [...html.matchAll(/<a [^>]*>Atur<\/a>/g)].map((m) => m[0]);
    expect(tombolAtur.length).toBe(2);
    // Redesign Lapangan: daftar langkah rapat, jadi tombol "Atur" memakai ukuran padat 44 px. Aksi berikutnya (langkah
    // wajib pertama yang belum selesai) satu-satunya tombol utama (gap A2, prinsip 4): muka 41 px + bayangan 3 px, sasaran
    // sentuh tetap 44 px lewat `after:`; yang lain ragam kedua `min-h-11`.
    expect(tombolAtur.filter((t) => t.includes("bg-hijau"))).toHaveLength(1);
    for (const t of tombolAtur) expect(t).toMatch(t.includes("bg-hijau") ? / min-h-\[41px\] .*after:-bottom-\[5px\]/ : / min-h-11 /);
  });
});

describe("spandukPersiapan (W-3)", () => {
  it("null bila kebun siap; teks netral bila belum", () => {
    expect(spandukPersiapan(masukan())).toBeNull();
    expect(spandukPersiapan(masukan({ lahan: [] }))).toEqual(TEKS_SPANDUK_BELUM_SIAP);
    expect(spandukPersiapan(masukan({ musim: [{ status: "rencana" }] }))).toEqual(TEKS_SPANDUK_BELUM_SIAP);
    expect(spandukPersiapan(masukan({ kategori: KATEGORI_LENGKAP.slice(0, 2) }))).toEqual(TEKS_SPANDUK_BELUM_SIAP);
  });

  // Perbaikan tinjauan Tahap 6 (temuan 11, 16).
  it("kebun yang sudah pernah menjalankan musim, di antara musim (satu ditutup, berikutnya rencana): siap, kartu tidak muncul", () => {
    const antara = { musim: [{ status: "ditutup" }, { status: "rencana" }] };
    expect(kebunSiap(masukan(antara))).toBe(true);
    expect(spandukPersiapan(masukan(antara))).toBeNull();
    expect(cari(susun(antara), "musim").selesai).toBe(true);
    expect(persiapanTampil(susun(antara))).toBe(false);
  });

  it("teks spanduk menyebut ketiga syarat (lahan, musim, daftar pilihan); satu sumber dipakai komponen Hari ini", () => {
    expect(TEKS_SPANDUK_BELUM_SIAP.ket).toMatch(/lahan/);
    expect(TEKS_SPANDUK_BELUM_SIAP.ket).toMatch(/musim/);
    expect(TEKS_SPANDUK_BELUM_SIAP.ket).toMatch(/daftar pilihan/);
    const html = renderToStaticMarkup(createElement(SpandukBelumSiap, { siap: false }));
    expect(html).toContain(TEKS_SPANDUK_BELUM_SIAP.judul);
    expect(html).toContain(TEKS_SPANDUK_BELUM_SIAP.ket);
  });
});

describe("LangkahPersiapan di atas basis data", () => {
  const HARI_INI = "2026-12-05";
  let u: Awaited<ReturnType<typeof dbUji>>;
  let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
  let n = 0;
  const kunci = () => (++n).toString(16).padStart(32, "a");

  beforeAll(async () => {
    u = await dbUji();
    k = await siapkanDuaKebun(u.db);
    keadaan.kx = async (usahaId) => A.konteksUsaha(u.db, usahaId === k.usahaA ? k.pemodalA : k.pemodalB, usahaId);
  });
  afterAll(() => u.tutup());

  async function kartu(usahaId: string): Promise<string> {
    const el = await LangkahPersiapan({ usahaId });
    return el ? renderToStaticMarkup(el) : "";
  }
  const selesai = (html: string, kode: string) => {
    const m = html.match(new RegExp(`<li[^>]*data-langkah="${kode}"[^>]*>([\\s\\S]*?)</li>`));
    expect(m, `langkah ${kode}`).not.toBeNull();
    return m![1].includes("Sudah</span>");
  };

  it("kebun kosong: daftar, parameter, templat belum", async () => {
    const html = await kartu(k.usahaB);
    expect(html).toContain("Langkah persiapan");
    expect(selesai(html, "daftar")).toBe(false);
    expect(selesai(html, "parameter")).toBe(false);
    expect(selesai(html, "modul:templat")).toBe(false);
    expect(html).toContain("Belum ada kategori berperan Tenaga Kerja, Saprodi, dan Kasbon Pengelola");
  });

  it("W-1: buka musim, sakelar akses, dan ambang tidak menandai Parameter; hanya aksi Parameter", async () => {
    const kx = await A.konteksUsaha(u.db, k.pemodalA, k.usahaA);
    await A.buat(kx, "atur_usaha", S.unit, { kode: "L1", ukuran: 1000 });
    const th = (await A.buat(kx, "atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" })) as { id: string };
    const s1 = (await A.buat(kx, "atur_usaha", S.siklus, { nama: "Musim Uji 1", tahun_usaha_id: th.id })) as { id: string };
    await bukaMusim(kx, { siklus_id: s1.id, tanggal_buka: "2026-12-01", jadikan_berjalan: "ya" }, { hariIni: HARI_INI, kunci: kunci() });
    await A.ubahPengaturanUsaha(await A.konteksUsaha(u.db, k.pemodalA, k.usahaA), { lihat_semua_transaksi: true });
    await A.ubahPengaturanUsaha(await A.konteksUsaha(u.db, k.pemodalA, k.usahaA), { ambang_sorotan: null });

    let html = await kartu(k.usahaA);
    expect(selesai(html, "daftar")).toBe(true);
    expect(selesai(html, "lahan")).toBe(true);
    expect(selesai(html, "musim")).toBe(true);
    expect(selesai(html, "pengelola")).toBe(true);
    expect(selesai(html, "modul:templat")).toBe(true);
    expect(selesai(html, "parameter")).toBe(false);
    expect(html).toContain(TEKS_PARAMETER_BELUM_DIPERIKSA);

    const fd = new FormData();
    for (const [kk, v] of Object.entries({
      upah_per_hok: "100.000",
      porsi_pengelola: "50",
      perlakuan_rugi: S.PERLAKUAN_RUGI[0],
      jatah_pribadi_per_minggu: "",
      siklus_per_tahun: "3",
      masa_manfaat_persiapan_milik_tahun: "5",
      siklus_berjalan_id: s1.id,
    }))
      fd.set(kk, v);
    const r = await aksiUbahParameter(k.usahaA, {}, fd);
    expect(r).toMatchObject({ ok: true });
    html = await kartu(k.usahaA);
    expect(selesai(html, "parameter")).toBe(true);
    expect(selesai(html, "dana")).toBe(false);
  });

  it("W-2: sesudah kiriman dana pertama kartu hilang; musim kedua tanpa tanggal tanam tidak memunculkannya lagi", async () => {
    const kx = await A.konteksUsaha(u.db, k.pemodalA, k.usahaA);
    await A.buat(kx, "atur_usaha", S.dana_operasional, { tanggal: "2026-12-03", jumlah: 1_000_000 });
    expect(await kartu(k.usahaA)).toBe("");

    const th = (await A.daftar(kx, S.tahun_usaha))[0] as { id: string };
    const s2 = (await A.buat(kx, "atur_usaha", S.siklus, { nama: "Musim Uji 2", tahun_usaha_id: th.id })) as { id: string };
    await bukaMusim(await A.konteksUsaha(u.db, k.pemodalA, k.usahaA), { siklus_id: s2.id, tanggal_buka: "2026-12-04" }, { hariIni: HARI_INI, kunci: kunci() });
    expect(await kartu(k.usahaA)).toBe("");
  });

  it("A2: kebun kosong hanya Langkah persiapan; kebun berjalan yang kehilangan Pengelola tetap ber-Dashboard dengan kartu", async () => {
    expect(await muatLangkahPersiapan(k.usahaB)).toMatchObject({ saja: true });

    const kx = await A.konteksUsaha(u.db, k.pemodalA, k.usahaA);
    const pengelola = (await A.daftarAnggota(kx)).filter((a) => a.peran === "pengelola");
    expect(pengelola.length).toBeGreaterThan(0);
    for (const a of pengelola) await A.keluarkanAnggota(await A.konteksUsaha(u.db, k.pemodalA, k.usahaA), a.id);

    const p = await muatLangkahPersiapan(k.usahaA);
    expect(p).not.toBeNull();
    expect(p!.saja).toBe(false);
    expect(p!.langkah.find((l) => l.kode === "pengelola")?.selesai).toBe(false);
    expect(await kartu(k.usahaA)).toContain("Langkah persiapan");
  });
});
