/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji layar Pengaturan › Agronomi slice AG (rancangan Tahap 5 §6.2, §9 Phase 3 AG; keputusan kritik ux W-5, W-9,
 * W-11). Kebun kosong nyata (`dbUji` + `siapkanKebunKosong`, tanpa isi awal; semua nama rekaan), perintah C1 lewat
 * jalur kiriman `kirim`, dan `hitungKini`/`konteksKini` tiruan yang menghitung kebun itu sungguhan.
 *
 * Memeriksa: parameter tanam pulang-pergi (baris tersimpan → teks isian → skema perintah = baris yang sama, termasuk
 * kosong dan daftar sensitivitas), petunjuk "Kosong: dipakai …" dari konstanta mesin, gerbang peran, `?musim=` asing
 * dan musim persiapan → 404, musim terkunci hanya baca, kartu Salin hanya untuk musim kosong, keadaan kosong, pustaka
 * tampil sebagai teks (bukan HTML), jenis kerja di rute Agronomi (rute daftar umum menolaknya), kelompok menu
 * Agronomi hanya untuk kebun tanaman dengan butir "Parameter" tetap, dan tautan langkah 2 Buka musim ke Lahan.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: any; hariIni: string; ubahHasil: ((h: any) => void) | null } = { kx: null, hariIni: "2027-01-10", ubahHasil: null };
const TIDAK_ADA = new Error("NEXT_NOT_FOUND_UJI");
vi.mock("@/app/_server/hitung", async () => {
  const A = await import("@/inti/akses");
  return {
    hitungKini: async () => {
      const hasil = await A.hitungUsaha(keadaan.kx, { hariIni: keadaan.hariIni });
      keadaan.ubahHasil?.(hasil);
      return { kx: keadaan.kx, hariIni: keadaan.hariIni, hasil };
    },
  };
});
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/cache", () => ({ revalidatePath() {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw TIDAK_ADA;
  },
  usePathname: () => "/k/u1/pengaturan/agronomi/parameter",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { formatAngka } from "@/inti/angka";
import { bukaMusim } from "@/inti/catat/musim/musim";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { parameter_tanam } from "@/modul/tanaman/skema";
import { simpanParameterTanam } from "@/modul/tanaman/catat/parameter";
import { tambahFase } from "@/modul/tanaman/catat/fase";
import { hapusPustaka, tambahPustaka } from "@/modul/tanaman/catat/pustaka";
import { SkemaParameterTanam } from "@/modul/tanaman/catat/skema";
import { PARAMETER_PANEN_BAWAAN, SENSITIVITAS_HARGA_BAWAAN, SENSITIVITAS_PRODUKTIVITAS_BAWAAN } from "@/modul/tanaman/hitung/jenis";
import { masukanTanaman } from "@/modul/tanaman/tampil";
import { TEKS_PITA_KOSONG, kosongFase, kosongPustaka } from "@/modul/tanaman/tampil/teks";
import { TEKS_FASE_KOSONG } from "@/ui/grafik/pita-fase";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";
import { kirim } from "../bantu/kebun-agronomi";

import HalamanParameterTanam from "@/app/k/[usahaId]/pengaturan/agronomi/parameter/page";
import HalamanFase from "@/app/k/[usahaId]/pengaturan/agronomi/fase/page";
import HalamanPustakaAtur from "@/app/k/[usahaId]/pengaturan/agronomi/pustaka/page";
import HalamanJenisKerja from "@/app/k/[usahaId]/pengaturan/agronomi/jenis-kerja/page";
import HalamanDaftar from "@/app/k/[usahaId]/pengaturan/daftar/[daftar]/page";
import TataLetakPengaturan from "@/app/k/[usahaId]/pengaturan/layout";
import { StatusMusim } from "@/app/k/[usahaId]/pengaturan/musim/status-musim";
import { konfigDaftar } from "@/app/k/[usahaId]/pengaturan/_editor/konfigurasi";
import { dtoParameter, pilihMusimAgronomi, teksDaftarIsian } from "@/app/k/[usahaId]/pengaturan/agronomi/parameter/_bagian/dto";
import { muatParameterMentah } from "@/app/k/[usahaId]/pengaturan/agronomi/parameter/_bagian/muat";
import { isianSalin } from "@/app/k/[usahaId]/pengaturan/agronomi/parameter/_bagian/isian-salin";
import { KOLOM_PARAMETER } from "@/app/k/[usahaId]/pengaturan/agronomi/parameter/_bagian/jenis";

const HARI = "2027-01-10";
let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nomor = 0;
const kunci = () => (0xa6000 + ++nomor).toString(16).padStart(32, "0");

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db, { isi_awal: null, nama: "Kebun Agro Uji" });
  P = k.kxPemodal;
  id.th = (await A.buat(P, "atur_usaha", S.tahun_usaha, { nama: "Tahun Uji", mulai: "2026-12-01", akhir: "2027-11-30" })).id;
  id.sp = (await A.buat(P, "kelola_musim", S.siklus, { nama: "Persiapan Uji", jenis: "persiapan", tahun_usaha_id: id.th, urutan: 1 })).id;
  id.s1 = (await A.buat(P, "kelola_musim", S.siklus, { nama: "Musim Uji Satu", jenis: "produksi", tahun_usaha_id: id.th, tanggung_biaya_bersama: true, urutan: 2 })).id;
  id.s2 = (await A.buat(P, "kelola_musim", S.siklus, { nama: "Musim Uji Dua", jenis: "produksi", tahun_usaha_id: id.th, tanggung_biaya_bersama: true, urutan: 3 })).id;
  await kirim(P, bukaMusim, { siklus_id: id.s1, tanggal_buka: "2027-01-02", jadikan_berjalan: "ya" }, "2027-01-02", kunci());
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
}, 60_000);

afterAll(() => u?.tutup());

type Cari = Record<string, string>;
const params = () => Promise.resolve({ usahaId: P.usaha_id });
async function render(halaman: (p: any) => Promise<any>, cari: Cari = {}): Promise<string> {
  const el = await halaman({ params: params(), searchParams: Promise.resolve(cari) });
  return el == null ? "" : renderToStaticMarkup(el);
}
function sebagai(kx: A.Konteks, ubahHasil: ((h: any) => void) | null = null) {
  keadaan.kx = kx;
  keadaan.hariIni = HARI;
  keadaan.ubahHasil = ubahHasil;
}

// ---------------------------------------------------------------------------------------------------------------

describe("Parameter tanam: pulang-pergi isian", () => {
  it("baris tersimpan → teks isian → skema perintah = baris yang sama (angka, kosong, daftar sensitivitas)", async () => {
    await kirim(
      P,
      simpanParameterTanam,
      {
        siklus_id: id.s1,
        umur_panen_awal_hst: 61,
        umur_panen_akhir_hst: "",
        hari_rambut_ke_panen_awal: 17,
        hari_rambut_ke_panen_akhir: 23,
        potensi_hasil_min_ton_ha: 8.25,
        potensi_hasil_maks_ton_ha: "",
        produktivitas_acuan_ton_ha: 11.5,
        harga_jual_acuan_per_kg: "4.250",
        harga_jual_proyeksi_per_kg: "",
        sensitivitas_produktivitas: "9; 10,5; 13",
        sensitivitas_harga: "",
      },
      HARI,
      kunci(),
    );
    const [lama] = await A.daftar(P, parameter_tanam, {});
    const mentah = await muatParameterMentah(P, id.s1);
    expect(mentah).not.toBeNull();
    sebagai(P);
    const m = masukanTanaman(await A.hitungUsaha(P, { hariIni: HARI }));
    const pm = pilihMusimAgronomi(m, HARI, id.s1, "parameter", "/k/x");
    const dto = dtoParameter(m, HARI, pm, mentah, [], "HST");
    expect(dto.ada_baris).toBe(true);
    expect(dto.nilai.potensi_hasil_min_ton_ha).toBe("8,25");
    expect(dto.nilai.sensitivitas_produktivitas).toBe("9; 10,5; 13");
    expect(dto.nilai.sensitivitas_harga).toBe("");
    expect(dto.nilai.umur_panen_akhir_hst).toBe("");

    // Formulir dikirim tanpa perubahan: skema perintah menghasilkan nilai yang sama dengan baris tersimpan.
    const isian: Record<string, string> = { siklus_id: id.s1 };
    for (const kol of KOLOM_PARAMETER) isian[kol] = dto.nilai[kol];
    const n = SkemaParameterTanam.parse(isian);
    for (const kol of KOLOM_PARAMETER) {
      const tersimpan = (lama as any)[kol];
      if (kol === "sensitivitas_produktivitas" || kol === "sensitivitas_harga") {
        expect(n[kol]).toEqual(tersimpan == null ? null : JSON.parse(tersimpan));
      } else {
        expect(n[kol]).toBe(tersimpan);
      }
    }

    // Simpan ulang tanpa perubahan lewat jalur kiriman: baris tidak berubah.
    await kirim(P, simpanParameterTanam, isian, HARI, kunci());
    const [baru] = await A.daftar(P, parameter_tanam, {});
    for (const kol of KOLOM_PARAMETER) expect((baru as any)[kol]).toBe((lama as any)[kol]);
    expect(baru.diubah_pada).toBe(lama.diubah_pada);
  });

  it("daftar JSON yang tidak terbaca tetap terlihat apa adanya", () => {
    expect(teksDaftarIsian("[4,6.5]")).toBe("4; 6,5");
    expect(teksDaftarIsian(null)).toBe("");
    expect(teksDaftarIsian("bukan json")).toBe("bukan json");
  });

  it("petunjuk bawaan dari konstanta mesin (D-10)", async () => {
    sebagai(P);
    const m = masukanTanaman(await A.hitungUsaha(P, { hariIni: HARI }));
    const dto = dtoParameter(m, HARI, pilihMusimAgronomi(m, HARI, id.s2, "parameter", "/k/x"), null, [], "HST");
    expect(dto.petunjuk.umur_panen_awal_hst).toBe(`Kosong: dipakai ${formatAngka(PARAMETER_PANEN_BAWAAN.umur_panen_awal_hst)} HST`);
    expect(dto.petunjuk.hari_rambut_ke_panen_akhir).toBe(`Kosong: dipakai ${formatAngka(PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_akhir)} hari`);
    expect(dto.petunjuk.sensitivitas_produktivitas).toContain(SENSITIVITAS_PRODUKTIVITAS_BAWAAN.map((x) => formatAngka(x)).join("; "));
    expect(dto.petunjuk.sensitivitas_harga).toContain(SENSITIVITAS_HARGA_BAWAAN.map((x) => formatAngka(x)).join("; "));
    expect(dto.petunjuk.produktivitas_acuan_ton_ha).toBeNull();
    // Musim kosong yang tidak terkunci: sumber salin = musim lain yang berisi (bawaan musim sebelumnya).
    expect(dto.salin?.sumber.map((s) => s.nilai)).toEqual([`musim:${id.s1}`]);
    expect(dto.salin?.bawaan).toBe(`musim:${id.s1}`);
  });

  it("isian salin: tepat satu sumber dari pilihan", () => {
    expect(isianSalin("musim:abc", "t")).toEqual({ dari_siklus_id: "abc", ke_siklus_id: "t" });
    expect(isianSalin("templat:x:y", "t")).toEqual({ dari_templat_id: "x:y", ke_siklus_id: "t" });
    expect(isianSalin("lain", "t")).toEqual({ ke_siklus_id: "t" });
  });
});

describe("halaman Parameter tanam", () => {
  it("Pemodal: musim berjalan, petunjuk bawaan, formulir; musim kosong mendapat kartu Salin", async () => {
    sebagai(P);
    const html = await render(HalamanParameterTanam);
    expect(html).toContain("Parameter tanam");
    expect(html).toContain("Musim Uji Satu");
    expect(html).toContain("Kosong: dipakai");
    expect(html).toContain("Simpan parameter");
    expect(html).toContain('value="9; 10,5; 13"');
    // Pulau Salin tetap terpasang (pesan sesudah berhasil), tetapi tombolnya hanya untuk musim kosong.
    expect(html).not.toContain("Salin dari…");
    expect(html).toContain("/pengaturan/parameter");
    const dua = await render(HalamanParameterTanam, { musim: id.s2 });
    expect(dua).toContain("Salin dari…");
    expect(dua).toContain("Salin parameter");
    expect(dua).toContain("Simpan parameter");
  });

  it("?musim= asing atau musim persiapan → 404; Pengelola → kosong", async () => {
    sebagai(P);
    await expect(render(HalamanParameterTanam, { musim: "bukan-musim" })).rejects.toBe(TIDAK_ADA);
    await expect(render(HalamanParameterTanam, { musim: id.sp })).rejects.toBe(TIDAK_ADA);
    sebagai(G);
    expect(await render(HalamanParameterTanam)).toBe("");
    expect(await render(HalamanFase)).toBe("");
    expect(await render(HalamanPustakaAtur)).toBe("");
    expect(await render(HalamanJenisKerja)).toBe("");
  });

  it("musim terkunci: hanya baca dengan pesan terkunci, tanpa formulir dan tanpa Salin", async () => {
    sebagai(P, (h) => {
      const s = h.data.siklus.find((x: any) => x.id === id.s2);
      s.status = "ditutup";
    });
    const html = await render(HalamanParameterTanam, { musim: id.s2 });
    expect(html).toContain(PESAN_TERKUNCI);
    expect(html).not.toContain("Simpan parameter");
    expect(html).not.toContain("Salin dari…");
    expect(html).not.toContain("Salin parameter");
    expect(html).toContain("bawaan");
    const fase = await render(HalamanFase, { musim: id.s2 });
    expect(fase).toContain(PESAN_TERKUNCI);
    expect(fase).not.toContain("Tambah fase");
  });
});

describe("halaman Fase", () => {
  it("kosong: keadaan kosong + Tambah fase; sesudah diisi: daftar, pita pratinjau, musim lain mendapat Salin", async () => {
    sebagai(P);
    const kosong = await render(HalamanFase, { musim: id.s1 });
    expect(kosong).toContain(kosongFase("pemodal"));
    expect(kosong).toContain("Tambah fase");
    expect(kosong).not.toContain("Salin dari…");

    await kirim(P, tambahFase, { siklus_id: id.s1, nama: "Fase Rekaan A", hst_mulai: 0 }, HARI, kunci());
    await kirim(P, tambahFase, { siklus_id: id.s1, nama: "Fase Rekaan B", hst_mulai: 25, tanda_rambut: true }, HARI, kunci());
    await kirim(P, tambahFase, { siklus_id: id.s1, nama: "Fase Rekaan P", tanda_panen: true }, HARI, kunci());
    const isi = await render(HalamanFase, { musim: id.s1 });
    expect(isi).toContain("Fase Rekaan A");
    expect(isi).toContain("Fase Rekaan P");
    expect(isi).toContain("Pratinjau pita fase");
    // Pita benar-benar tergambar (ruas fase tidak terikat lahan; kebun ini belum punya lahan).
    expect(isi).not.toContain(TEKS_PITA_KOSONG);
    expect(isi).not.toContain(TEKS_FASE_KOSONG);
    expect(isi.match(/data-ruas=""/g)?.length).toBe(3);
    expect(isi).toContain("Fase panen");
    expect(isi).toContain("Rambut keluar");
    expect(isi).toContain(`Mulai pada umur panen, ${formatAngka(61, 0)}`);
    expect(isi).toContain('name="ids"');
    const dua = await render(HalamanFase, { musim: id.s2 });
    expect(dua).toContain("Salin dari…");
    expect(dua).toContain("Salin fase");
    expect(dua).toContain("Musim Uji Satu");
    await expect(render(HalamanFase, { musim: id.sp })).rejects.toBe(TIDAK_ADA);
  });
});

describe("halaman Pustaka", () => {
  it("kosong, lalu isi tampil sebagai teks polos; ?id= yang tidak ditemukan diabaikan (bukan 404)", async () => {
    sebagai(P);
    expect(await render(HalamanPustakaAtur)).toContain(kosongPustaka("pemodal"));
    const h = await kirim(P, tambahPustaka, { judul: "Catatan Rekaan", isi: "Baris satu <b>tebal</b>\n\nBaris dua", sumber: "Sumber Rekaan" }, HARI, kunci());
    const html = await render(HalamanPustakaAtur, { id: (h as any).id });
    expect(html).toContain("Catatan Rekaan");
    expect(html).toContain("&lt;b&gt;tebal&lt;/b&gt;");
    expect(html).not.toContain("<b>tebal</b>");
    expect(html).toContain("Sumber: Sumber Rekaan");
    // Temuan tinjauan: sesudah Hapus dari halaman ini, revalidasi merender ulang `?id=` yang sudah terhapus. Halaman
    // tetap tampil (tanpa lembar Ubah yang terbuka), jadi pesan "Halaman pustaka dihapus." tidak diganti 404.
    const asing = await render(HalamanPustakaAtur, { id: "bukan-halaman" });
    expect(asing).toContain("Catatan Rekaan");
    await kirim(P, hapusPustaka, { id: (h as any).id }, HARI, kunci());
    expect(await render(HalamanPustakaAtur, { id: (h as any).id })).toContain(kosongPustaka("pemodal"));
  });
});

describe("Jenis kerja dan menu Pengaturan", () => {
  it("jenis kerja di rute Agronomi (ux W-5); rute daftar umum menolaknya", async () => {
    expect(konfigDaftar("jenis-kerja")?.kelompok).toBe("agronomi");
    expect(konfigDaftar("jenis-kerja")?.jalur).toBe("agronomi/jenis-kerja");
    // Penyunting umum adalah komponen server async (tidak bisa dirender renderToStaticMarkup): cukup halaman terpasang
    // untuk Pemodal dengan kode "jenis-kerja", dan kosong untuk Pengelola (uji gerbang di atas).
    sebagai(P);
    const el: any = await HalamanJenisKerja({ params: params(), searchParams: Promise.resolve({}) });
    expect(el).not.toBeNull();
    expect(JSON.stringify(el.props.children[1].props)).toContain('"kode":"jenis-kerja"');
    await expect(HalamanDaftar({ params: Promise.resolve({ usahaId: P.usaha_id, daftar: "jenis-kerja" }), searchParams: Promise.resolve({}) } as any)).rejects.toBe(TIDAK_ADA);
  });

  it("kelompok Agronomi hanya untuk kebun tanaman; butir Parameter inti tetap (ux W-11) dan tanpa kolom menu ganda di halaman", async () => {
    sebagai(P);
    const html = renderToStaticMarkup(await TataLetakPengaturan({ children: null, params: params() }));
    const d = `/k/${P.usaha_id}/pengaturan`;
    expect(html).toContain(`href="${d}/parameter"`);
    expect(html).toContain(">Parameter<");
    expect(html).toContain(">Agronomi<");
    expect(html).not.toContain("256px");
    for (const h of ["parameter", "fase", "jenis-kerja", "templat", "pustaka"]) expect(html).toContain(`href="${d}/agronomi/${h}"`);
    sebagai({ ...P, usaha: { ...P.usaha, modul: null } } as any);
    const lain = renderToStaticMarkup(await TataLetakPengaturan({ children: null, params: params() }));
    expect(lain).not.toContain(">Agronomi<");
    expect(lain).toContain(`href="${d}/parameter"`);
  });
});

describe("Status musim: langkah 2 Buka musim (ux W-9)", () => {
  it("musim produksi yang belum ditutup mendapat tautan Atur lahan yang ikut ke Lahan ?atur=ikut; persiapan tidak", async () => {
    sebagai(P);
    const html = renderToStaticMarkup((await StatusMusim({ usahaId: P.usaha_id }))!);
    expect(html).toContain("Atur lahan yang ikut ›");
    expect(html).toContain(`/lahan?musim=${id.s1}&amp;atur=ikut`);
    expect(html).toContain(`/lahan?musim=${id.s2}&amp;atur=ikut`);
    expect(html).not.toContain(`musim=${id.sp}&amp;atur=ikut`);
  });
});

// ---------------------------------------------------------------------------------------------------------------

const AKAR = path.join(process.cwd(), "src", "app", "k", "[usahaId]", "pengaturan", "agronomi");
function semuaBerkas(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? semuaBerkas(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

describe("batas klien dan teks polos (K-8, D-21)", () => {
  // Hanya folder slice AG (templat milik slice TL).
  const berkas = ["parameter", "fase", "pustaka", "jenis-kerja"].flatMap((h) => semuaBerkas(path.join(AKAR, h))).filter((f) => /\.(ts|tsx)$/.test(f));
  it("berkas \"use client\" tidak mengimpor modul server, mesin, atau pemuat", () => {
    const klien = berkas.filter((f) => /^\s*["']use client["']/.test(fs.readFileSync(f, "utf8")));
    expect(klien.length).toBeGreaterThanOrEqual(4);
    const salah = klien.flatMap((f) => {
      const src = fs.readFileSync(f, "utf8");
      const impor = [...src.matchAll(/^import\s+(type\s+)?[^;]*?from\s+["']([^"']+)["']/gm)].filter((m) => !m[1]).map((m) => m[2]);
      return impor.filter((p) => /server-only|_server|@\/inti\/akses|drizzle|@\/modul\/tanaman\/(hitung|catat|skema)|\/muat$|\/dto$|\/aksi$/.test(p)).map((p) => `${path.basename(f)}: ${p}`);
    });
    expect(salah).toEqual([]);
  });

  it("tidak ada dangerouslySetInnerHTML; halaman memeriksa gerbang sendiri", () => {
    for (const f of berkas) expect(fs.readFileSync(f, "utf8")).not.toContain("dangerouslySetInnerHTML");
    for (const h of ["parameter", "fase", "pustaka", "jenis-kerja"]) expect(fs.readFileSync(path.join(AKAR, h, "page.tsx"), "utf8")).toContain("gerbangAgronomi(usahaId)");
  });
});
