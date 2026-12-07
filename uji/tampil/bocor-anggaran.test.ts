/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Laporan › Anggaran kartu "Per sub kategori" per musim (rancangan Tahap 6 D-30, AG-12; §8.3 "AG-12 numbers", §8.5
 * baris `per_musim_sub`, §8.7 LP; kritik ux W-7; kritik benar BB-10). Milik slice LP.
 *
 * Skenario = kebun §8.2 Tahap 5 (`siapkanKebunTemplat`): belanja Urea 900.000 (Kas Pemodal, sub "Pupuk & Pembenah
 * Tanah", musim s1), lalu susun lima pos dari timeline dengan sub yang sama (Urea 339 × 3.000 = 1.017.000; NPK, SP-36,
 * KCl, Pupuk Kandang tanpa harga = 4 belum diketahui).
 *
 * 1. Angka lewat DTO (bukan mesin): baris (Musim Hujan, Pupuk & Pembenah Tanah) rencana 1.017.000, belum diketahui 4,
 *    realisasi 900.000; sesudah harga NPK 12.000: 6.117.000 dan 3. Baris kartu + belum diklasifikasi = AG-5 musim itu.
 * 2. Sapuan gerbang: Pemodal dan 8 kombinasi T/L/N untuk setiap pilihan musim. Tanpa N → null; N → nilai ada, tautan
 *    Buku bersaring sub + musim hanya T∧N (Pemodal dan N+T sebagai kontrol positif).
 * 3. Layar (renderToStaticMarkup halaman dengan hitungKini tiruan): judul kartu memuat pilihan aktif (W-7), kepala tanpa
 *    musim, pasangan cetak HP `print:hidden` / tabel `print:block`, tombol cetak hanya di cabang terbuka, `?musim=` tak
 *    dikenal → 404.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: unknown; hasil: unknown } = { kx: null, hasil: null };
vi.mock("@/app/_server/hitung", () => ({ hitungKini: async () => ({ kx: keadaan.kx, hariIni: HARI, hasil: keadaan.hasil }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/k/u1/laporan/anggaran",
  useRouter: () => ({ refresh() {}, push() {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import type { HasilHitungUsaha } from "@/inti/akses/muat";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { kunciMusimSub, potongLaporanAnggaran, MUSIM_UMUM } from "@/inti/tampil/laporan/anggaran";
import { simpanPosAnggaran } from "@/inti/catat/anggaran/anggaran";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun } from "@/modul/tanaman/catat/susun-muat";
import Anggaran from "@/app/k/[usahaId]/laporan/anggaran/page";
import { kirim, kunciBaru, rp, siapkanKebunTemplat, type KebunAgronomi } from "../bantu/kebun-agronomi";

const HARI = "2026-12-02";
const WAKTU = 120_000;

let kb: KebunAgronomi;
let hasil: HasilHitungUsaha;

async function hitung() {
  hasil = await A.hitungUsaha(kb.P, { hariIni: HARI });
}

beforeAll(async () => {
  kb = await siapkanKebunTemplat();
  const p = (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni: HARI }), kb.id.s1))!;
  const pilih = (k: string, o: Record<string, unknown> = {}) => ({ bahan_id: kb.id[k], pilih: true, sub_kategori_id: kb.id.subPupuk, ...o });
  await kirim(
    kb.P,
    susunAnggaranDariTimeline,
    { siklus_id: kb.id.s1, sidik: p.sidik, pilihan: [pilih("urea", { harga_satuan: rp(3000) }), pilih("npk"), pilih("sp36"), pilih("kcl"), pilih("kandang")] as any },
    HARI,
    kunciBaru(kb),
  );
  await hitung();
}, WAKTU);
afterAll(() => kb?.u.tutup());

const penonton = (peran: "pemodal" | "pengelola", T = false, L = false, N = false): Penonton => ({
  peran,
  sakelar: { lihat_semua_transaksi: T, lihat_laba_bagi_hasil: L, lihat_neraca_anggaran: N },
  usaha_id: kb.P.usaha_id,
});
const PEMODAL = () => penonton("pemodal");

/** Baris kartu musim terpilih untuk sub Pupuk. */
function barisPupuk(p: Penonton, musim: string) {
  const dto = potongLaporanAnggaran(p, hasil as any, { musim })!;
  const nama = hasil.data.sub_kategori.find((s) => s.id === kb.id.subPupuk)!.nama;
  return { dto, baris: dto.per_musim_sub!.kelompok.flatMap((k) => k.baris).find((b) => b.nama === nama)! };
}

describe("AG-12 lewat DTO (§8.3)", () => {
  it(
    "Musim Hujan × Pupuk & Pembenah Tanah: rencana 1.017.000, 4 belum diketahui, realisasi 900.000; jumlah kartu = AG-5",
    () => {
      const { dto, baris } = barisPupuk(PEMODAL(), kb.id.s1);
      expect(baris).toMatchObject({ rencana: 1_017_000, pos_belum_diketahui: 4, realisasi: 900_000, selisih: 117_000 });
      expect(dto.judul_musim_sub).toBe("Musim Hujan");
      const m = dto.per_musim_sub!;
      const ag5 = dto.per_musim.find((x) => x.siklus_id === kb.id.s1)!;
      expect(m.total).toMatchObject({ rencana: ag5.rencana, realisasi: ag5.realisasi, pos_belum_diketahui: ag5.pos_belum_diketahui });
      // BB-10: Σ baris kartu + belum diklasifikasi = baris AG-5 musim itu.
      const semua = m.kelompok.flatMap((k) => k.baris);
      const bk = m.belum_diklasifikasi ?? { rencana: 0, realisasi: 0 };
      expect(semua.reduce((a, x) => a + x.rencana, 0) + bk.rencana).toBeCloseTo(ag5.rencana, 6);
      expect(semua.reduce((a, x) => a + x.realisasi, 0) + bk.realisasi).toBeCloseTo(ag5.realisasi, 6);
    },
    WAKTU,
  );

  it("Semua musim (bawaan): per_musim_sub null, per_sub AG-6 tetap; pilihan = Semua + musim AG-5 (Umum sebagai 'umum')", () => {
    const dto = potongLaporanAnggaran(PEMODAL(), hasil as any)!;
    expect(dto.per_musim_sub).toBeNull();
    expect(dto.judul_musim_sub).toBe("Semua musim");
    expect(dto.pilihan_musim_sub[0]).toMatchObject({ id: null, nama: "Semua musim", terpilih: true, href: `/k/${kb.P.usaha_id}/laporan/anggaran` });
    expect(dto.pilihan_musim_sub.slice(1).map((x) => x.id)).toEqual(dto.per_musim.map((x) => x.siklus_id ?? MUSIM_UMUM));
    const s1 = dto.pilihan_musim_sub.find((x) => x.id === kb.id.s1)!;
    expect(s1).toMatchObject({ nama: "Musim Hujan", terpilih: false, href: `/k/${kb.P.usaha_id}/laporan/anggaran?musim=${kb.id.s1}` });
    // Nilai tidak dikenal: projektor jatuh ke Semua musim; halaman memakai kunciMusimSub untuk 404.
    expect(potongLaporanAnggaran(PEMODAL(), hasil as any, { musim: "bukan-musim" })!.per_musim_sub).toBeNull();
    expect(kunciMusimSub(hasil as any, "bukan-musim")).toBe(false);
    expect(kunciMusimSub(hasil as any, "")).toBeNull();
    expect(kunciMusimSub(hasil as any, kb.id.s1)).toBe(kb.id.s1);
  });

  it(
    "harga pos susun NPK 12.000/kg: rencana 6.117.000 (+ 425 × 12.000), belum diketahui 3",
    async () => {
      const pos = (await A.daftar(kb.P, S.anggaran_pos)).find((x) => x.asal === "susun" && x.bahan_id === kb.id.npk && x.siklus_id === kb.id.s1)!;
      const lahan = (await A.daftar(kb.P, S.anggaran_pos_unit)).filter((x) => x.pos_id === pos.id);
      await kirim(
        kb.P,
        simpanPosAnggaran,
        {
          id: pos.id,
          kelompok: pos.kelompok,
          uraian: pos.uraian,
          sub_kategori_id: pos.sub_kategori_id,
          siklus_id: pos.siklus_id,
          cara_kuantitas: pos.cara_kuantitas,
          satuan_id: pos.satuan_id,
          harga_satuan: rp(12_000),
          kebutuhan_per_1000: pos.kebutuhan_per_1000,
          cara_pembulatan: pos.cara_pembulatan,
          kuantitas_total: pos.kuantitas_total,
          jumlah: pos.jumlah,
          lahan: lahan.map((x) => ({ unit_id: x.unit_id, kuantitas: x.kuantitas, berlaku: true })),
        },
        HARI,
        kunciBaru(kb),
      );
      await hitung();
      expect(barisPupuk(PEMODAL(), kb.id.s1).baris).toMatchObject({ rencana: 6_117_000, pos_belum_diketahui: 3, realisasi: 900_000 });
    },
    WAKTU,
  );
});

describe("sapuan gerbang per_musim_sub (§8.5)", () => {
  const POLA_BUKU = /\/buku\/transaksi\?[^"]*sub=[^"&]+[^"]*musim=/;
  const kombinasi = [false, true].flatMap((T) => [false, true].flatMap((L) => [false, true].map((N) => ({ T, L, N }))));

  it("tanpa N → null untuk setiap pilihan; N → nilai ada; tautan Buku sub+musim hanya T∧N", () => {
    const pilihan = [null, ...potongLaporanAnggaran(PEMODAL(), hasil as any)!.pilihan_musim_sub.slice(1).map((x) => x.id)];
    expect(pilihan.length).toBeGreaterThan(1);
    for (const musim of pilihan) {
      const p = PEMODAL();
      const dP = potongLaporanAnggaran(p, hasil as any, { musim })!;
      if (musim === kb.id.s1) expect(JSON.stringify(dP.per_musim_sub)).toMatch(POLA_BUKU);
      for (const { T, L, N } of kombinasi) {
        const label = `T${+T}L${+L}N${+N} ${musim}`;
        const d = potongLaporanAnggaran(penonton("pengelola", T, L, N), hasil as any, { musim });
        if (!N) {
          expect(d, label).toBeNull();
          continue;
        }
        expect(d!.judul_musim_sub, label).toBe(dP.judul_musim_sub);
        const teks = JSON.stringify(d!.per_musim_sub);
        if (musim === kb.id.s1) {
          expect(teks, label).toContain("900000");
          if (T) expect(teks, label).toMatch(POLA_BUKU);
          else expect(teks, label).not.toContain("/buku/");
        }
        if (!T) expect(JSON.stringify(d), label).not.toContain("/buku/transaksi");
      }
    }
  });
});

describe("layar Laporan › Anggaran (§8.7 LP; W-7; D-23)", () => {
  const kxUji = (peran: "pemodal" | "pengelola", T = false, N = false) => ({
    peran,
    usaha_id: kb.P.usaha_id,
    usaha: { id: kb.P.usaha_id, nama: "Kebun Templat", modul: "tanaman", lokasi: null },
    pengguna: { id: "p1", nama: "Uji" },
    pengaturan: { lihat_semua_transaksi: T, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: N },
  });
  const render = async (musim?: string) => {
    keadaan.hasil = hasil;
    const el = await Anggaran({ params: Promise.resolve({ usahaId: kb.P.usaha_id }), searchParams: Promise.resolve(musim ? { musim } : {}) });
    return renderToStaticMarkup(el);
  };

  it("Pemodal, musim terpilih: judul kartu memuat nama musim, kepala tanpa musim, pasangan cetak, tombol cetak", async () => {
    keadaan.kx = kxUji("pemodal");
    const html = await render(kb.id.s1);
    expect(html).toContain("Per sub kategori, Musim Hujan");
    expect(html).toContain("Jumlah musim ini");
    expect(html).toContain("Cetak / Simpan PDF");
    // Kepala: "Laporan" saja (kartu AG-4/AG-5 mencakup semua musim).
    expect(html).not.toContain("Laporan, ");
    // Pemilih: tautan aktif, disembunyikan saat cetak.
    expect(html).toMatch(/<nav[^>]*aria-label="Pilih musim untuk sub kategori"[^>]*class="[^"]*print:hidden/);
    expect(html).toMatch(new RegExp(`<a aria-current="page"[^>]*href="/k/${kb.P.usaha_id}/laporan/anggaran\\?musim=${kb.id.s1}"`));
    // Pasangan cetak: daftar HP print:hidden, tabel laptop print:block (kartu per musim dan per sub).
    expect(html).toMatch(/class="flex flex-col gap-3 lg:hidden print:hidden"/);
    // Dua tabel berpasangan: Per musim (`Tabel hp`, §3.5 butir 2) dan Per sub kategori.
    expect(html.match(/class="overflow-x-auto hidden lg:block print:block"/g)?.length).toBe(2);
    expect(html).toMatch(/<div class="lg:hidden print:hidden"><div class="flex flex-col"><ul/);
    expect(html).toMatch(/\/buku\/transaksi\?sub=[^"]+&amp;musim=/);
  });

  it("Pemodal, Semua musim: judul 'Semua musim'; details HP print:hidden, tabel bergolongan print:block", async () => {
    keadaan.kx = kxUji("pemodal");
    const html = await render();
    expect(html).toContain("Per sub kategori, Semua musim");
    expect(html).toMatch(/class="flex flex-col divide-y divide-garis lg:hidden print:hidden"/);
    expect(html).toContain('class="overflow-x-auto hidden lg:block print:block"');
    expect(html).not.toContain("Jumlah musim ini");
  });

  it("Pengelola N tanpa T: angka ada, tanpa tautan Buku; Operasional saja: kartu tertutup tanpa tombol cetak", async () => {
    keadaan.kx = kxUji("pengelola", false, true);
    const html = await render(kb.id.s1);
    expect(html).toContain("Per sub kategori, Musim Hujan");
    expect(html).toContain("Cetak / Simpan PDF");
    expect(html).not.toContain("/buku/transaksi");
    keadaan.kx = kxUji("pengelola");
    const tutup = await render(kb.id.s1);
    expect(tutup).not.toContain("Cetak / Simpan PDF");
    expect(tutup).not.toContain("Per sub kategori");
  });

  it("?musim= tak dikenal → 404 (sesudah gerbang); Operasional saja tidak bisa menebak id lewat beda 404", async () => {
    keadaan.kx = kxUji("pemodal");
    await expect(render("bukan-musim")).rejects.toThrow("NEXT_NOT_FOUND");
    keadaan.kx = kxUji("pengelola");
    await expect(render("bukan-musim")).resolves.toContain("Anggaran vs realisasi");
  });
});
