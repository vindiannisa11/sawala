/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Kriteria selesai Tahap 5 "templat → jadwal + daftar belanja" (RANCANGAN §11 Tahap 5; rancangan Tahap 5 §8.2 dengan
 * keputusan kritik §2 "Akibat bagi angka §8.2", cocok W-1, S-4, S-5, S-6, S-7, S-10, S-11b).
 *
 * Kebun dibangun lewat perintah nyata (`uji/bantu/kebun-agronomi.ts` `siapkanKebunTemplat`): isi awal jagung manis →
 * buka musim → lahan ikut → parameter dan fase dari templat → Pakai templat (ganti) oleh Pemodal → tanggal tanam L2
 * oleh Pengelola → belanja Urea. Angka dibaca dari `A.hitungUsaha(kx, {hariIni})` (mesin) dan dari DTO proyektor
 * (`potongJadwal`, `potongLahan`, `potongTimeline`, `muatPratinjauSusun`).
 *
 * Luas lahan dari ATURAN 18.9 (L1 5.147, L2 6.645, L3 5.144 m²; total 16.936); pembelian sintetis 6 Karung × 150.000.
 * Tidak ada angka kebun lain di berkas ini. Semua harapan dihitung tangan di komentar lalu diperiksa mesin.
 *
 * Nomor baris r1..r18 = urutan baris templat isi awal (18 baris, keputusan kritik S-11b dan S-10), yang juga urutan
 * baris timeline sesudah Pakai templat ke musim kosong (diperiksa uji pertama):
 *   r1  −14 Pra-tanam       Olah tanah dan buat guludan          –
 *   r2  −14 Pra-tanam       Pupuk dasar organik                  Pupuk Kandang 1.000  Tabur
 *   r3    0 Vegetatif awal  Perlakuan benih: insektisida         Marshal 25DS (dosis kosong)
 *   r4    0 Vegetatif awal  Perlakuan benih: fungisida bulai     – (bahan kosong)
 *   r5    0 Vegetatif awal  Pupuk dasar SP-36                    SP-36 15             (bersama NPK)
 *   r6    0 Vegetatif awal  Pemupukan NPK 1                      NPK 8,3              Tabur
 *   r7    7 Vegetatif awal  Urea susulan 1                       Urea 6,7             Tabur
 *   r8    7 Vegetatif awal  Pantau gejala bulai                  –
 *   r9   14 Vegetatif awal  Pantau gejala bulai                  –
 *   r10  15 Vegetatif awal  Pemupukan NPK 2                      NPK 8,3              Tabur
 *   r11  15 Vegetatif awal  Urea susulan 2                       Urea 6,7             (bersama NPK)
 *   r12  15 Vegetatif awal  KCl 1                                KCl 5                (bersama Urea)
 *   r13  16 Vegetatif awal  Penyiangan gulma 1                   –
 *   r14  30 Vegetatif       Pemupukan NPK 3                      NPK 8,4              Tabur
 *   r15  30 Vegetatif       Urea susulan 3                       Urea 6,6             (bersama NPK)
 *   r16  30 Vegetatif       KCl 2                                KCl 5                (bersama Urea)
 *   r17  30 Vegetatif       Penyiangan 2 dan pembumbunan         –
 *   r18   – Panen           Panen masak susu                     –  (HST kosong: ikut umur panen awal)
 *
 * TL-1 L2 = 2026-12-01 + HST: r1/r2 11-17, r3..r6 12-01, r7/r8 12-08, r9 12-15, r10..r12 12-16, r13 12-17,
 * r14..r17 12-31; r18 (Sawala, cocok W-1) = PL-5 mulai = 12-01 + 68 = 2027-02-07. L1 dan L3 belum bertanggal.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { kiriman_klien } from "@/inti/skema/kiriman";
import type { Tanggal } from "@/inti/hitung";
import { penontonDari } from "@/inti/tampil/dashboard";
import * as T from "@/modul/tanaman/skema";
import type { HasilTanaman } from "@/modul/tanaman/hitung/jenis";
import { isiAwalAgronomiJagungManis } from "@/modul/tanaman/templat/jagung-manis-agronomi";
import { pratinjauIsiAwalAgronomi } from "@/modul/tanaman/catat/isi-awal";
import { catatKeluarRambut } from "@/modul/tanaman/catat/tanam";
import { simpanBarisTimeline } from "@/modul/tanaman/catat/timeline";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun, type DtoSusunPos } from "@/modul/tanaman/catat/susun-muat";
import { bolehTanamanKx, masukanTanaman, potongJadwal, potongLahan, potongTimeline } from "@/modul/tanaman/tampil";
import {
  TANGGAL_TEMPLAT,
  banyakBaris,
  faseMusim,
  kirim,
  kodePeringatan,
  kunciBaru,
  rp,
  siapkanKebunTemplat,
  timelineMusim,
  type KebunAgronomi,
} from "../bantu/kebun-agronomi";

const WAKTU = 120_000;
const HARI = "2026-12-02";
const HARI_PEKAN = "2026-12-08";
const SEED = isiAwalAgronomiJagungManis.templat[0];

let kb: KebunAgronomi;
/** r1..r18 → id baris timeline musim (lihat kepala berkas). */
const r: Record<number, string> = {};

beforeAll(async () => {
  kb = await siapkanKebunTemplat();
  const baris = await timelineMusim(kb, kb.id.s1);
  baris.forEach((b, i) => (r[i + 1] = b.id));
}, WAKTU);
afterAll(() => kb?.u.tutup());

async function hitung(kx: A.Konteks, hariIni: Tanggal) {
  const hasil = await A.hitungUsaha(kx, { hariIni });
  const m = masukanTanaman(hasil);
  return { hasil, m, modul: hasil.modul as HasilTanaman, p: penontonDari(kx), b: bolehTanamanKx(kx) };
}

const pantauUnit = (modul: HasilTanaman, unit_id: string) => modul.pantau.unit.find((u) => u.unit_id === unit_id)!;
const butuh = (xs: HasilTanaman["jadwal"]["butuh_bahan"], bahan_id: string) => xs.find((x) => x.bahan_id === bahan_id)!;

// ---------------------------------------------------------------------------------------------------------------

describe("§8.2 penyiapan: isi awal dan perintah", () => {
  it("kait isi awal menyalin 3 jenis kerja, 1 templat (kode_asal), 6 fase templat, 18 baris, 3 pustaka; semua bahan cocok", async () => {
    expect(await banyakBaris(kb, T.jenis_kerja)).toBe(3);
    const templat = await A.daftar(kb.P, T.templat_timeline);
    expect(templat.map((t) => t.kode_asal)).toEqual(["jagung_manis"]);
    expect(await banyakBaris(kb, T.templat_fase)).toBe(6);
    expect(await banyakBaris(kb, T.templat_timeline_baris)).toBe(18);
    expect(await banyakBaris(kb, T.pustaka)).toBe(3);
    // `buatUsaha` tidak mengembalikan peringatan kait; pengganti "0 peringatan": setiap baris isi awal yang menyebut bahan
    // tersimpan dengan bahan_id kebun bernama sama, dan pratinjau isi awal tidak menemukan bahan tak cocok.
    const bahan = new Map((await A.daftar(kb.P, S.bahan)).map((b) => [b.id, b.nama]));
    const baris = [...(await A.daftar(kb.P, T.templat_timeline_baris))].sort((a, b) => a.urutan - b.urutan);
    expect(baris.map((b) => (b.bahan_id ? bahan.get(b.bahan_id) : null))).toEqual(SEED.baris.map((b) => b.bahan));
    expect(await pratinjauIsiAwalAgronomi(kb.P, "jagung_manis")).toMatchObject({ sudah_terpasang: true, bahan_tak_cocok: [] });
  });

  it("buka musim sebelum tahun usaha memberi W-BUKA-TAHUN; perintah lain lewat tanpa galat", () => {
    expect(kodePeringatan(kb.langkah.buka)).toContain("W-BUKA-TAHUN");
    for (const n of ["ikut", "parameter", "fase", "templat", "belanja", "tanam"]) expect(kb.langkah[n].id, n).toBeTruthy();
  });

  it("Pakai templat ke musim kosong: 18 baris dengan urutan 1..18 sesuai isi awal; fase dan parameter dari templat", async () => {
    const baris = await timelineMusim(kb, kb.id.s1);
    expect(baris.map((b) => b.urutan)).toEqual(SEED.baris.map((_, i) => i + 1));
    expect(baris.map((b) => [b.hst, b.kegiatan])).toEqual(SEED.baris.map((b) => [b.hst, b.kegiatan]));
    const fase = await faseMusim(kb, kb.id.s1);
    expect(fase.map((f) => [f.nama, f.hst_mulai, f.tanda_panen, f.tanda_rambut])).toEqual(
      SEED.fase.map((f) => [f.nama, f.hst_mulai, f.tanda_panen ?? false, f.tanda_rambut ?? false]),
    );
    const namaFase = new Map(fase.map((f) => [f.id, f.nama]));
    expect(baris.map((b) => (b.fase_id ? namaFase.get(b.fase_id) : null))).toEqual(SEED.baris.map((b) => b.fase));
    const [param] = await A.daftar(kb.P, T.parameter_tanam);
    expect(param).toMatchObject({ siklus_id: kb.id.s1, ...SEED.parameter });
    // Fase dan parameter sudah ada sebelum Pakai templat: tidak ada fase atau parameter yang ditambah lagi.
    expect(kodePeringatan(kb.langkah.templat)).not.toContain("W-TL-FASE-DITAMBAH");
    expect(kodePeringatan(kb.langkah.templat)).not.toContain("W-TL-PARAMETER");
    const tanam = await A.daftar(kb.P, T.tanam);
    expect(tanam.map((t) => [t.unit_id, t.tanggal_tanam]).sort()).toEqual(
      [
        [kb.id.L1, null],
        [kb.id.L2, TANGGAL_TEMPLAT.tanam_L2],
        [kb.id.L3, null],
      ].sort(),
    );
  });
});

describe("§8.2 hariIni 2026-12-02 (jendela 12-02..12-16)", () => {
  it(
    "PL L2: HST 1, fase Vegetatif awal, umur 68/78 dari parameter, panen 2027-02-07..02-17 (67 hari); L1/L3 belum bertanggal",
    async () => {
      const { modul, m, p, b } = await hitung(kb.P, HARI);
      const L2 = pantauUnit(modul, kb.id.L2);
      // HST = 12-02 − 12-01 = 1; fase: hst_mulai terbesar ≤ 1 = Vegetatif awal (0).
      expect(L2.hst).toBe(1);
      const fase = await faseMusim(kb, kb.id.s1);
      expect(L2.fase).toEqual({ kode: "fase", fase_id: fase.find((f) => f.nama === "Vegetatif awal")!.id });
      // PL-3 Sawala: baris panen r18 tanpa HST dilewati → parameter 68/78. 12-01 + 68 = 2027-02-07; + 78 = 2027-02-17.
      expect(L2.umur_panen).toEqual({ awal: 68, akhir: 78 });
      // Hari menuju: 12-02 → 12-31 = 29, + Januari 31, + 7 = 67.
      expect(L2.panen).toMatchObject({ mulai: "2027-02-07", selesai: "2027-02-17", hari_menuju: 67, status: "menuju_panen", dari_rambut: false });
      for (const u of [kb.id.L1, kb.id.L3]) expect(pantauUnit(modul, u).fase.kode).toBe("belum_ada_tanggal_tanam");

      const dto = potongLahan(m, p, b, HARI);
      const d2 = dto.pantau.find((x) => x.unit_id === kb.id.L2)!;
      expect(d2).toMatchObject({ hst: 1, umur_panen: { awal: 68, akhir: 78, bawaan: false } });
      expect(d2.fase.nama).toBe("Vegetatif awal");
      expect(d2.panen).toMatchObject({ mulai: "2027-02-07", selesai: "2027-02-17", hari_menuju: 67, bawaan: false });
      expect(dto.ringkas).toMatchObject({ banyak_ikut: 3, luas_musim_m2: 16_936, luas_ditanam_m2: 6645, luas_aktif_m2: 16_936 });
    },
    WAKTU,
  );

  it(
    "TL-6: enam entri L2 (r7, r8 12-08; r9 12-15; r10, r11, r12 12-16); r1..r6 sebelum jendela, r13 sesudahnya",
    async () => {
      const { modul, m, b } = await hitung(kb.P, HARI);
      // Kebutuhan = dosis × luas L2 ÷ 1.000 (6,645): Urea 6,7 × 6,645 = 44,5215; NPK 8,3 × 6,645 = 55,1535;
      // KCl 5 × 6,645 = 33,225. Baris pantau tanpa bahan → kebutuhan null; HOK null (Tabur tanpa patokan, sisanya tanpa
      // jenis kerja). Urutan: tanggal, lalu urutan baris (r7 sebelum r8; r10, r11, r12).
      const j = modul.jadwal.jadwal;
      expect(j.map((e) => [e.timeline_id, e.unit_id, e.tanggal])).toEqual([
        [r[7], kb.id.L2, "2026-12-08"],
        [r[8], kb.id.L2, "2026-12-08"],
        [r[9], kb.id.L2, "2026-12-15"],
        [r[10], kb.id.L2, "2026-12-16"],
        [r[11], kb.id.L2, "2026-12-16"],
        [r[12], kb.id.L2, "2026-12-16"],
      ]);
      const keb = j.map((e) => e.kebutuhan_bahan);
      expect(keb[0]).toBeCloseTo(44.5215, 6);
      expect(keb[1]).toBeNull();
      expect(keb[2]).toBeNull();
      expect(keb[3]).toBeCloseTo(55.1535, 6);
      expect(keb[4]).toBeCloseTo(44.5215, 6);
      expect(keb[5]).toBeCloseTo(33.225, 6);
      expect(j.map((e) => e.hok)).toEqual([null, null, null, null, null, null]);

      // DTO Jadwal untuk Pengelola (selalu terlihat): hari ber-entri, judul hari, nama kegiatan dan bahan, satuan pakai.
      const dto = potongJadwal(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI);
      expect(dto.kosong).toBeNull();
      expect(dto.hari.map((h) => [h.tanggal, h.judul, h.entri.length])).toEqual([
        ["2026-12-08", "Selasa, 8 Desember", 2],
        ["2026-12-15", "Selasa, 15 Desember", 1],
        ["2026-12-16", "Rabu, 16 Desember", 3],
      ]);
      const e = dto.hari.flatMap((h) => h.entri);
      expect(e.map((x) => [x.kode, x.hst, x.kegiatan, x.bahan, x.satuan, x.jenis_kerja])).toEqual([
        ["L2", 7, SEED.baris[6].kegiatan, "Urea", "kg", "Tabur"],
        ["L2", 7, SEED.baris[7].kegiatan, null, null, null],
        ["L2", 14, SEED.baris[8].kegiatan, null, null, null],
        ["L2", 15, SEED.baris[9].kegiatan, "NPK 16-16-16", "kg", "Tabur"],
        ["L2", 15, SEED.baris[10].kegiatan, "Urea", "kg", null],
        ["L2", 15, SEED.baris[11].kegiatan, "KCl", "kg", null],
      ]);
      expect(e.every((x) => x.href_catat !== null)).toBe(true);
      expect(dto.lahan_tanpa_tanggal.map((x) => x.kode)).toEqual(["L1", "L3"]);
      void b;
    },
    WAKTU,
  );

  it(
    "TL-7/8 daftar belanja: Urea 89,043 / sisa 300 / kurang 0; NPK 55,1535 / 0 / 55,1535; KCl 33,225 / 0 / 33,225; tidak ada baris lain",
    async () => {
      const { modul, m } = await hitung(kb.P, HARI);
      // Urea: 44,5215 (r7) + 44,5215 (r11) = 89,043. Sisa Urea = 6 Karung × isi 50 = 300 → kurang maks(0, 89,043 − 300) = 0.
      const xs = modul.jadwal.butuh_bahan;
      expect(butuh(xs, kb.id.urea).butuh).toBeCloseTo(89.043, 6);
      expect(butuh(xs, kb.id.urea).sisa_stok).toBe(300);
      expect(butuh(xs, kb.id.urea).kurang).toBe(0);
      expect(butuh(xs, kb.id.npk)).toMatchObject({ sisa_stok: 0, belum_diketahui: 0 });
      expect(butuh(xs, kb.id.npk).butuh).toBeCloseTo(55.1535, 6);
      expect(butuh(xs, kb.id.npk).kurang).toBeCloseTo(55.1535, 6);
      expect(butuh(xs, kb.id.kcl).butuh).toBeCloseTo(33.225, 6);
      expect(butuh(xs, kb.id.kcl).kurang).toBeCloseTo(33.225, 6);

      const dto = potongJadwal(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI);
      expect(dto.belanja.map((x) => x.bahan_id)).toEqual([kb.id.urea, kb.id.npk, kb.id.kcl]);
      expect(dto.belanja.map((x) => [x.nama, x.satuan, x.sisa, x.belum_diketahui, x.kemasan_saran])).toEqual([
        ["Urea", "kg", 300, 0, null], // kurang 0 → tanpa saran kemasan (cocok S-7)
        ["NPK 16-16-16", "kg", 0, 0, null], // isi kemasan kosong → tanpa saran
        ["KCl", "kg", 0, 0, null],
      ]);
      expect(dto.belanja[0].kurang).toBe(0);
      // Pengelola tidak mendapat tautan Catat belanja; Pemodal mendapatnya.
      expect(dto.belanja.every((x) => x.href_belanja === null)).toBe(true);
      expect(potongJadwal(m, penontonDari(kb.P), bolehTanamanKx(kb.P), HARI).belanja.every((x) => x.href_belanja !== null)).toBe(true);
    },
    WAKTU,
  );

  it("TL-2 (luas total 16.936, 1 desimal) dan hok_belum hanya pada baris Tabur (cocok S-10)", async () => {
    const { modul } = await hitung(kb.P, HARI);
    const baris = new Map(modul.jadwal.baris.map((x) => [x.timeline_id, x]));
    // dosis × 16,936: r2 1.000 → 16.936; r5 15 → 254,04 → 254; r6 8,3 → 140,5688 → 140,6; r7 6,7 → 113,4712 → 113,5;
    // r12 5 → 84,68 → 84,7; r14 8,4 → 142,2624 → 142,3; r15 6,6 → 111,7776 → 111,8.
    const tl2: [number, number][] = [
      [2, 16_936],
      [5, 254],
      [6, 140.6],
      [7, 113.5],
      [12, 84.7],
      [14, 142.3],
      [15, 111.8],
    ];
    for (const [n, v] of tl2) expect(baris.get(r[n])!.kebutuhan_total, `r${n}`).toBeCloseTo(v, 6);
    for (const n of [1, 3, 4, 8, 9, 13, 17, 18]) expect(baris.get(r[n])!.kebutuhan_total, `r${n}`).toBeNull();
    // Tabur (per luas, patokan kosong) = r2, r6, r7, r10, r14 → HOK belum diketahui; SP-36, Urea 15/30, KCl tanpa jenis kerja.
    const belum = Object.keys(r)
      .map(Number)
      .filter((n) => baris.get(r[n])!.hok_belum_diketahui);
    expect(belum).toEqual([2, 6, 7, 10, 14]);
  });

  it("berikutnya = r13 L2 2026-12-17 (TL-1 pertama sesudah 12-16)", async () => {
    const { modul, m, p, b } = await hitung(kb.P, HARI);
    expect(modul.jadwal.berikutnya).toEqual({ timeline_id: r[13], unit_id: kb.id.L2, tanggal: "2026-12-17" });
    expect(potongJadwal(m, p, b, HARI).berikutnya).toEqual({ tanggal: "2026-12-17", kode: "L2", kegiatan: SEED.baris[12].kegiatan });
  });

  it(
    "TL-9 sisa kebutuhan musim: Urea 338,72 (kurang 38,72), NPK 368,2465, SP-36 154,365, KCl 169,36, Pupuk Kandang 10.291, Marshal belum diketahui 2",
    async () => {
      const { modul, m, p, b } = await hitung(kb.P, HARI);
      // Pasangan (baris ber-bahan, lahan ikut) dengan TL-1 ≥ 12-02 atau TL-1 belum diketahui. L1 + L3 (tanpa tanggal):
      // semua baris, luas 5,147 + 5,144 = 10,291. L2: hanya HST ≥ 1 (r7, r10, r11, r12, r14, r15, r16), luas 6,645.
      // - Urea: L2 (6,7 + 6,7 + 6,6) × 6,645 = 132,9; L1+L3 20 × 10,291 = 205,82; jumlah 338,72; kurang 338,72 − 300 = 38,72.
      // - NPK: L2 (8,3 + 8,4) × 6,645 = 110,9715; L1+L3 25 × 10,291 = 257,275; jumlah 368,2465.
      // - SP-36 (HST 0, L2 sudah lewat): 15 × 10,291 = 154,365. KCl: 10 × 16,936 = 169,36.
      // - Pupuk Kandang (HST −14, L2 lewat): 1.000 × 10,291 = 10.291.
      // - Marshal (dosis kosong; cocok S-4): 0 + belum diketahui pada pasangan L1 dan L3 = 2 (L2 HST 0 sudah lewat).
      const xs = modul.jadwal.butuh_musim;
      const harapan: [string, number, number][] = [
        ["urea", 338.72, 38.72],
        ["npk", 368.2465, 368.2465],
        ["sp36", 154.365, 154.365],
        ["kcl", 169.36, 169.36],
        ["kandang", 10_291, 10_291],
      ];
      for (const [k, v, kurang] of harapan) {
        expect(butuh(xs, kb.id[k]).butuh, k).toBeCloseTo(v, 6);
        expect(butuh(xs, kb.id[k]).kurang, k).toBeCloseTo(kurang, 6);
        expect(butuh(xs, kb.id[k]).belum_diketahui, k).toBe(0);
      }
      expect(butuh(xs, kb.id.marshal)).toMatchObject({ butuh: 0, belum_diketahui: 2, kurang: 0 });

      // DTO Timeline (selalu): baris dengan butuh, kurang, atau belum diketahui (cocok W-2), termasuk Marshal.
      const dto = potongTimeline(m, p, b, HARI, kb.id.s1, { opsi: null, sidik: null, lahan: kb.id.L2 });
      const km = new Map(dto.kebutuhan_musim.map((x) => [x.bahan_id, x]));
      expect([...km.keys()].sort()).toEqual([kb.id.urea, kb.id.npk, kb.id.sp36, kb.id.kcl, kb.id.kandang, kb.id.marshal].sort());
      expect(km.get(kb.id.urea)!.butuh).toBeCloseTo(338.72, 6);
      expect(km.get(kb.id.marshal)).toMatchObject({ butuh: 0, belum_diketahui: 2 });
    },
    WAKTU,
  );
});

describe("§8.2 hariIni 2026-12-08 (jendela 12-08..12-22)", () => {
  it(
    "tujuh entri (r7 di tepi bawah 12-08, r8, r9, r10..r12, r13 12-17 tanpa bahan); belanja tetap; berikutnya r14 12-31",
    async () => {
      const { modul, m, p, b } = await hitung(kb.P, HARI_PEKAN);
      expect(modul.jadwal.jadwal.map((e) => [e.timeline_id, e.tanggal])).toEqual([
        [r[7], "2026-12-08"],
        [r[8], "2026-12-08"],
        [r[9], "2026-12-15"],
        [r[10], "2026-12-16"],
        [r[11], "2026-12-16"],
        [r[12], "2026-12-16"],
        [r[13], "2026-12-17"],
      ]);
      // Belanja sama dengan 12-02: entri baru (r13) tanpa bahan.
      const xs = modul.jadwal.butuh_bahan;
      expect(butuh(xs, kb.id.urea).butuh).toBeCloseTo(89.043, 6);
      expect(butuh(xs, kb.id.npk).kurang).toBeCloseTo(55.1535, 6);
      expect(butuh(xs, kb.id.kcl).kurang).toBeCloseTo(33.225, 6);
      expect(xs.filter((x) => x.butuh > 0 || x.kurang > 0 || x.belum_diketahui > 0).map((x) => x.bahan_id)).toEqual([kb.id.urea, kb.id.npk, kb.id.kcl]);
      // TL-1 berikutnya > 12-22: HST 30 → 12-31 (r14..r17); pertama menurut urutan = r14.
      expect(modul.jadwal.berikutnya).toEqual({ timeline_id: r[14], unit_id: kb.id.L2, tanggal: "2026-12-31" });
      const dto = potongJadwal(m, p, b, HARI_PEKAN);
      expect(dto.hari[0]).toMatchObject({ tanggal: "2026-12-08", tanda: "hari_ini" });
    },
    WAKTU,
  );
});

describe("§8.2 susun pos anggaran dari timeline (D-14, cocok S-5, S-6, S-7)", () => {
  const pratinjau = async () => (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni: HARI }), kb.id.s1))!;
  const baris = (p: DtoSusunPos, bahan_id: string) => p.baris.find((x) => x.bahan_id === bahan_id)!;
  const riwayatPos = async () =>
    (await A.riwayatUsaha(kb.P, { tabel: "anggaran_pos" })).length + (await A.riwayatUsaha(kb.P, { tabel: "anggaran_pos_unit" })).length;
  const posSusun = async () => (await A.daftar(kb.P, S.anggaran_pos)).filter((x) => x.asal === "susun" && x.siklus_id === kb.id.s1);
  const banyakKiriman = async () =>
    (await kb.u.db.select().from(kiriman_klien).where(and(eq(kiriman_klien.usaha_id, kb.P.usaha_id), eq(kiriman_klien.pengguna_id, kb.P.pengguna.id)))).length;

  it(
    "pratinjau: per lahan bulat-atas, Urea 339 × 3.000 (saran 900.000 ÷ 300) = 1.017.000; Marshal belum bisa disusun",
    async () => {
      expect(await muatPratinjauSusun(kb.G, await A.hitungUsaha(kb.G, { hariIni: HARI }), kb.id.s1)).toBeNull();
      const p = await pratinjau();
      // Semua lahan ikut → tetap per lahan (cocok S-6). bulat-atas(per_1000 × luas ÷ 1.000) per lahan L1/L2/L3:
      // Urea 20: 102,94 → 103; 132,9 → 133; 102,88 → 103 = 339. NPK 25: 128,675 → 129; 166,125 → 167; 128,6 → 129 = 425.
      // SP-36 15: 77,205 → 78; 99,675 → 100; 77,16 → 78 = 256. KCl 10: 51,47 → 52; 66,45 → 67; 51,44 → 52 = 171.
      // Pupuk Kandang 1.000: 5.147 + 6.645 + 5.144 = 16.936.
      expect(p.baris.filter((x) => x.kelompok === "baru").map((x) => x.bahan_id)).toEqual([kb.id.urea, kb.id.npk, kb.id.kcl, kb.id.sp36, kb.id.kandang]);
      expect(p.baris.filter((x) => x.kelompok === "belum_bisa").map((x) => x.bahan_id)).toEqual([kb.id.marshal]);
      const harapan: [string, number, number[], number][] = [
        ["urea", 20, [103, 133, 103], 339],
        ["npk", 25, [129, 167, 129], 425],
        ["sp36", 15, [78, 100, 78], 256],
        ["kcl", 10, [52, 67, 52], 171],
        ["kandang", 1000, [5147, 6645, 5144], 16_936],
      ];
      for (const [k, per1000, perLahan, total] of harapan) {
        const x = baris(p, kb.id[k]);
        expect(x.per_1000, k).toBeCloseTo(per1000, 9);
        expect(x.per_lahan.map((l) => l.kuantitas), k).toEqual(perLahan);
        expect(x.kuantitas_total, k).toBe(total);
      }
      expect(baris(p, kb.id.urea).saran).toMatchObject({ harga_satuan: 3000, sub_kategori_id: kb.id.subPupuk });
      expect(baris(p, kb.id.urea).jumlah_sesudah).toBe(1_017_000);
      for (const k of ["npk", "sp36", "kcl", "kandang"]) expect(baris(p, kb.id[k]).saran.harga_satuan, k).toBeNull();
    },
    WAKTU,
  );

  it(
    "susun: lima pos per lahan, AG-4 musim 1.017.000 dengan 4 pos belum diketahui; kirim ulang tanpa perubahan = 0 tulisan",
    async () => {
      const p = await pratinjau();
      const pilih = (k: string, o: Record<string, unknown> = {}) => ({ bahan_id: kb.id[k], pilih: true, sub_kategori_id: kb.id.subPupuk, ...o });
      const h = await kirim(
        kb.P,
        susunAnggaranDariTimeline,
        { siklus_id: kb.id.s1, sidik: p.sidik, pilihan: [pilih("urea", { harga_satuan: rp(3000) }), pilih("npk"), pilih("sp36"), pilih("kcl"), pilih("kandang")] as any },
        HARI,
        kunciBaru(kb),
      );
      expect(h.ids).toMatchObject({ dibuat: "5", diperbarui: "0", dihapus: "0" });
      expect(await posSusun()).toHaveLength(5);
      const ag = (await A.hitungUsaha(kb.P, { hariIni: HARI })).inti.anggaran;
      const musim = ag.per_musim.find((x) => x.siklus_id === kb.id.s1)!;
      // 339 × 3.000 = 1.017.000; NPK, SP-36, KCl, Pupuk Kandang tanpa harga → belum diketahui 4 (AG-4 hanya Urea).
      expect(musim.rencana).toBe(1_017_000);
      expect(musim.pos_belum_diketahui).toBe(4);
      const urea = (await posSusun()).find((x) => x.bahan_id === kb.id.urea)!;
      expect(ag.pos.find((x) => x.pos_id === urea.id)!.kuantitas_per_unit).toEqual({ [kb.id.L1]: 103, [kb.id.L2]: 133, [kb.id.L3]: 103 });

      // Susun ulang tanpa perubahan timeline: semua Tetap; tidak ada tulisan pos dan tidak ada riwayat pos.
      const sebelum = await riwayatPos();
      const p2 = await pratinjau();
      expect(p2.baris.filter((x) => x.kelompok === "tetap").map((x) => x.bahan_id).sort()).toEqual(
        [kb.id.urea, kb.id.npk, kb.id.sp36, kb.id.kcl, kb.id.kandang].sort(),
      );
      const kiriman = await banyakKiriman();
      const h2 = await kirim(kb.P, susunAnggaranDariTimeline, { siklus_id: kb.id.s1, sidik: p2.sidik }, HARI, kunciBaru(kb));
      expect(h2.ids).toMatchObject({ dibuat: "0", diperbarui: "0", dihapus: "0" });
      expect(kodePeringatan(h2)).toContain("W-SUSUN-TETAP");
      expect(await riwayatPos()).toBe(sebelum);
      expect(await banyakKiriman()).toBe(kiriman + 1);
    },
    WAKTU,
  );

  it(
    "dosis r15 Urea 6,6 → 7,6: Urea Diperbarui per 1.000 m² 21 (109/140/109 = 358); harga dan sub kategori tetap",
    async () => {
      // Ubah baris = isian lengkap (kolom tidak dikirim menjadi kosong): kirim ulang semua kolom baris r15.
      const [lama] = (await timelineMusim(kb, kb.id.s1)).filter((x) => x.id === r[15]);
      expect([lama.hst, lama.dosis_per_1000]).toEqual([30, 6.6]);
      const h = await kirim(
        kb.P,
        simpanBarisTimeline,
        {
          id: lama.id,
          siklus_id: kb.id.s1,
          hst: lama.hst,
          fase_id: lama.fase_id,
          kegiatan: lama.kegiatan,
          bahan_id: lama.bahan_id,
          dosis_per_1000: 7.6,
          satuan_dosis: lama.satuan_dosis,
          tangki_per_1000: lama.tangki_per_1000,
          jenis_kerja_id: lama.jenis_kerja_id,
          cara_aplikasi: lama.cara_aplikasi,
        },
        HARI,
        kunciBaru(kb),
      );
      expect(h.id).toBe(lama.id);
      const [baru] = (await timelineMusim(kb, kb.id.s1)).filter((x) => x.id === r[15]);
      expect({ ...baru, dosis_per_1000: 6.6, diubah_pada: lama.diubah_pada }).toEqual(lama);

      // Urea per 1.000 = 6,7 + 6,7 + 7,6 = 21. Per lahan: 108,087 → 109; 139,545 → 140; 108,024 → 109 = 358.
      // Rencana belum berubah sebelum susun ulang (D-14 sekali jalan).
      const sebelum = (await A.hitungUsaha(kb.P, { hariIni: HARI })).inti.anggaran.per_musim.find((x) => x.siklus_id === kb.id.s1)!;
      expect(sebelum.rencana).toBe(1_017_000);
      const p = await pratinjau();
      const urea = baris(p, kb.id.urea);
      expect(urea.kelompok).toBe("diperbarui");
      expect(urea.per_1000).toBeCloseTo(21, 9);
      expect(urea.per_lahan.map((l) => l.kuantitas)).toEqual([109, 140, 109]);
      expect(p.baris.filter((x) => x.kelompok === "diperbarui").map((x) => x.bahan_id)).toEqual([kb.id.urea]);
      const h2 = await kirim(kb.P, susunAnggaranDariTimeline, { siklus_id: kb.id.s1, sidik: p.sidik, pilihan: [{ bahan_id: kb.id.urea, pilih: true }] as any }, HARI, kunciBaru(kb));
      expect(h2.ids).toMatchObject({ dibuat: "0", diperbarui: "1", dihapus: "0" });
      const pos = (await posSusun()).find((x) => x.bahan_id === kb.id.urea)!;
      expect(pos).toMatchObject({ harga_satuan: 3000, sub_kategori_id: kb.id.subPupuk, cara_kuantitas: "per_unit" });
      const ag = (await A.hitungUsaha(kb.P, { hariIni: HARI })).inti.anggaran;
      expect(ag.pos.find((x) => x.pos_id === pos.id)!.kuantitas_per_unit).toEqual({ [kb.id.L1]: 109, [kb.id.L2]: 140, [kb.id.L3]: 109 });
      // 358 × 3.000 = 1.074.000.
      expect(ag.per_musim.find((x) => x.siklus_id === kb.id.s1)!.rencana).toBe(1_074_000);
    },
    WAKTU,
  );
});

describe("§8.2 baris panen bertanggal (aturan Sawala, cocok W-1)", () => {
  it(
    "hariIni 2027-01-25: satu-satunya entri = r18 L2 2027-02-07 (12-01 + umur panen awal 68), HST 68",
    async () => {
      const { modul, m, p, b } = await hitung(kb.P, "2027-01-25");
      // Jendela 01-25..02-08. HST L2 = 55: semua baris ber-HST (≤ 30) sudah lewat; L1/L3 tanpa tanggal.
      expect(modul.jadwal.jadwal.map((e) => [e.timeline_id, e.unit_id, e.tanggal])).toEqual([[r[18], kb.id.L2, "2027-02-07"]]);
      const dto = potongJadwal(m, p, b, "2027-01-25");
      expect(dto.hari.flatMap((h) => h.entri).map((e) => [e.kode, e.hst, e.kegiatan])).toEqual([["L2", 68, SEED.baris[17].kegiatan]]);
    },
    WAKTU,
  );

  it(
    "keluar rambut L2 2027-01-18 (Pengelola): r18 pindah ke 2027-02-05 (rambut + 18); PL-5 02-05..02-11 dari rambut",
    async () => {
      // HST rambut = 01-18 − 12-01 = 48, di dalam jendela wajar [68 − 24, 78 − 18] = [44, 60] → tanpa W-RAMBUT-MELESET.
      const h = await kirim(kb.G, catatKeluarRambut, { siklus_id: kb.id.s1, unit_id: kb.id.L2, tanggal_keluar_rambut: "2027-01-18" }, "2027-01-25", kunciBaru(kb));
      expect(kodePeringatan(h)).not.toContain("W-RAMBUT-MELESET");
      const { modul, m, p, b } = await hitung(kb.P, "2027-01-25");
      expect(modul.jadwal.jadwal.map((e) => [e.timeline_id, e.unit_id, e.tanggal])).toEqual([[r[18], kb.id.L2, "2027-02-05"]]);
      // 01-18 + 18 = 02-05; + 24 = 02-11.
      expect(pantauUnit(modul, kb.id.L2).panen).toMatchObject({ mulai: "2027-02-05", selesai: "2027-02-11", dari_rambut: true });
      const d2 = potongLahan(m, p, b, "2027-01-25").pantau.find((x) => x.unit_id === kb.id.L2)!;
      expect(d2.panen).toMatchObject({ mulai: "2027-02-05", selesai: "2027-02-11", dari_rambut: true, bawaan: false });
      expect(d2.tanggal_keluar_rambut).toBe("2027-01-18");
      // Entri jadwal: HST efektif = 02-05 − 12-01 = 66.
      expect(potongJadwal(m, p, b, "2027-01-25").hari.flatMap((x) => x.entri).map((e) => e.hst)).toEqual([66]);
    },
    WAKTU,
  );
});
