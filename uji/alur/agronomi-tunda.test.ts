/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Butir tunda Tahap 6 dengan angka persis, ujung ke ujung lewat perintah (rancangan Tahap 6 §8.3, §9 slice S;
 * keputusan kritik W-9; kritik benar BB-5..BB-10; kritik ux W-4).
 *
 * Skenario = kebun §8.2 Tahap 5 (`siapkanKebunTemplat`): L1 5.147, L2 6.645, L3 5.144 m², semua ikut; L2 ditanam
 * 2026-12-01 (L1/L3 tanpa tanggal); musim dibuka 2026-11-14; stok Urea 300 kg (6 Karung × 50, ST-3); NPK, KCl, SP-36
 * tidak pernah dibeli. Kebutuhan per L2 = dosis per 1.000 m² × 6,645. Nomor baris r1..r18 dan TL-1 L2 seperti kepala
 * `uji/alur/agronomi-templat.test.ts`:
 *   r1/r2 −14 → 11-17; r3 Marshal (dosis kosong), r4 fungisida (tanpa bahan), r5 SP-36 15, r6 NPK 8,3 → 12-01;
 *   r7 Urea 6,7, r8 pantau → 12-08; r9 pantau → 12-15; r10 NPK 8,3, r11 Urea 6,7, r12 KCl 5 → 12-16;
 *   r13 penyiangan → 12-17; r14 NPK 8,4, r15 Urea 6,6, r16 KCl 5, r17 penyiangan → 12-31; r18 panen.
 *
 * Angka tangan (diperiksa mesin dengan toBeCloseTo 6 digit):
 *   NPK 8,3 × 6,645 = 55,1535; Urea 6,7 × 6,645 = 44,5215; KCl 5 × 6,645 = 33,225; SP-36 15 × 6,645 = 99,675;
 *   NPK 8,4 × 6,645 = 55,818; Urea 6,6 × 6,645 = 43,857.
 *
 * Urutan `it` penting: semua memakai SATU kebun dan perubahan bertumpuk (kaitan, abaikan, pos anggaran).
 *
 * Slice D (keputusan kritik W-9): pengganti `[K6]` diganti perintah nyata. Kaitan lewat `catatKegiatanTertaut`
 * (`catatKegiatan` + kait `rujukanKegiatan.periksa`), "Tidak dikerjakan" lewat `abaikanJadwalPerintah`/
 * `batalAbaikanJadwalPerintah` (`abaikanJadwal`/`batalAbaikanJadwal`, jalur kiriman). Baris `it.todo` dinyalakan
 * sebagai uji di kebun ini; kunci per lahan dan Tabel B diuji di berkas pemiliknya (catatan di akhir berkas).
 *
 * TL-11/TL-12 mode setia (workbook 18.11, timeline kosong → `terlewat = []`, `kurang_hari_ini = []`) dan identitas
 * AG-12 pada data workbook dicakup F0 di `uji/hitung/jadwal.test.ts` dan `uji/hitung/anggaran.test.ts`; berkas ini
 * tidak membaca workbook.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import type { DataHitung, Tanggal } from "@/inti/hitung";
import type { HasilTanaman } from "@/modul/tanaman/hitung/jenis";
import { simpanPosAnggaran } from "@/inti/catat/anggaran/anggaran";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun } from "@/modul/tanaman/catat/susun-muat";
import { sql } from "drizzle-orm";
import { catatKegiatan, ubahKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { penontonDari } from "@/inti/tampil/dashboard";
import { potongLaporanAnggaran } from "@/inti/tampil/laporan/anggaran";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import { PESAN_ABAIKAN_SUDAH, JENIS_JADWAL_ABAIKAN } from "@/modul/tanaman/catat/jadwal-abaikan";
import * as T from "@/modul/tanaman/skema";
import { bolehTanamanKx, hargaSatuanPakai, masukanTanaman, potongJadwal, potongLahan, potongLiniMasa } from "@/modul/tanaman/tampil";
import {
  abaikanJadwalPerintah,
  batalAbaikanJadwalPerintah,
  catatKegiatanTertaut,
  kirim,
  kunciBaru,
  rp,
  siapkanKebunTemplat,
  timelineMusim,
  type KebunAgronomi,
} from "../bantu/kebun-agronomi";

const WAKTU = 120_000;

let kb: KebunAgronomi;
/** r1..r18 → id baris timeline musim. */
const r: Record<number, string> = {};

beforeAll(async () => {
  kb = await siapkanKebunTemplat();
  const baris = await timelineMusim(kb, kb.id.s1);
  baris.forEach((b, i) => (r[i + 1] = b.id));
  for (const b of await A.daftar(kb.P, S.bahan)) for (const k of ["urea", "npk", "kcl", "sp36"]) if (b.id === kb.id[k]) nama[k] = b.nama;
}, WAKTU);
afterAll(() => kb?.u.tutup());

async function jadwal(hariIni: Tanggal) {
  const hasil = await A.hitungUsaha(kb.P, { hariIni });
  return { hasil, j: (hasil.modul as HasilTanaman).jadwal };
}

/** DTO Hari ini (Pengelola atau Pemodal) pada hariIni. */
async function hariIni(kx: A.Konteks, hari: Tanggal) {
  return potongHariIni(kx, await A.hitungUsaha(kx, { hariIni: hari }), hari, await muatHariIni(kx, hari));
}

/** DTO Jadwal untuk penonton kx pada hariIni. */
async function jadwalDto(kx: A.Konteks, hari: Tanggal) {
  return potongJadwal(masukanTanaman(await A.hitungUsaha(kx, { hariIni: hari })), penontonDari(kx), bolehTanamanKx(kx), hari);
}

/** Konteks Pengelola dengan sakelar lihat diganti di memori (tanpa menulis pengaturan kebun). */
const pengelolaDengan = (setelan: Partial<A.Konteks["pengaturan"]>): A.Konteks => ({ ...kb.G, pengaturan: { ...kb.G.pengaturan, ...setelan } });

/** Nama bahan dari data kebun (isi awal), bukan diketik ulang di uji. */
const nama: Record<string, string> = {};

/** Pasangan terlewat sebagai [timeline_id, unit_id, tanggal]. */
const pasangan = (xs: { timeline_id: string; unit_id: string; tanggal: string }[]) => xs.map((x) => [x.timeline_id, x.unit_id, x.tanggal]);

// ---------------------------------------------------------------------------------------------------------------
// TL-11 kurang hari ini (D-26; kritik benar BB-8)
// ---------------------------------------------------------------------------------------------------------------

describe("TL-11 kurang hari ini (sebelum ada kaitan)", () => {
  it(
    "2026-12-08: [] (Urea r7 44,5215 ≤ sisa 300; pantau r8 tanpa bahan)",
    async () => {
      const { hasil, j } = await jadwal("2026-12-08");
      expect(hasil.inti.stok.bahan.find((s) => s.bahan_id === kb.id.urea)!.sisa).toBe(300);
      expect(j.kurang_hari_ini).toEqual([]);
    },
    WAKTU,
  );

  it(
    "2026-12-01: [NPK 55,1535, SP-36 99,675] urutan data.bahan; Marshal (dosis kosong, hanya belum diketahui) tidak ada",
    async () => {
      const { j } = await jadwal("2026-12-01");
      // Entri hari ini: r3 Marshal (belum diketahui), r4 tanpa bahan, r5 SP-36 99,675, r6 NPK 55,1535; stok keduanya 0.
      expect(j.kurang_hari_ini.map((x) => x.bahan_id)).toEqual([kb.id.npk, kb.id.sp36]);
      const [npk, sp36] = j.kurang_hari_ini;
      expect(npk.butuh).toBeCloseTo(55.1535, 6);
      expect(npk.sisa_stok).toBe(0);
      expect(npk.kurang).toBeCloseTo(55.1535, 6);
      expect(sp36.butuh).toBeCloseTo(99.675, 6);
      expect(sp36.kurang).toBeCloseTo(99.675, 6);
      expect(j.kurang_hari_ini.some((x) => x.bahan_id === kb.id.marshal)).toBe(false);
      // Bahan tanpa entri hari ini (Urea, KCl, Pupuk Kandang) tidak muncul.
      expect(j.kurang_hari_ini.some((x) => x.bahan_id === kb.id.urea || x.bahan_id === kb.id.kcl || x.bahan_id === kb.id.kandang)).toBe(false);
    },
    WAKTU,
  );

  it(
    "2026-12-16: [NPK {55,1535, 0, 55,1535}, KCl {33,225, 0, 33,225}]; Urea r11 44,5215 ≤ 300 tidak ada",
    async () => {
      const { j } = await jadwal("2026-12-16");
      expect(j.kurang_hari_ini.map((x) => x.bahan_id)).toEqual([kb.id.npk, kb.id.kcl]);
      const [npk, kcl] = j.kurang_hari_ini;
      expect([npk.butuh, npk.sisa_stok, npk.kurang]).toEqual([expect.closeTo(55.1535, 6), 0, expect.closeTo(55.1535, 6)]);
      expect([kcl.butuh, kcl.sisa_stok, kcl.kurang]).toEqual([expect.closeTo(33.225, 6), 0, expect.closeTo(33.225, 6)]);
      expect(npk.belum_diketahui).toBe(0);
    },
    WAKTU,
  );

  it(
    "2026-12-16 sesudah Pengelola mencatat KCl r12 (selesai, L2, tanpa pemakaian): hanya [NPK 55,1535]",
    async () => {
      kb.id.kegKcl = await catatKegiatanTertaut(kb, kb.G, { tanggal: "2026-12-16", unit_id: kb.id.L2, status: "selesai" }, r[12], "2026-12-16");
      const { j } = await jadwal("2026-12-16");
      expect(j.kurang_hari_ini.map((x) => x.bahan_id)).toEqual([kb.id.npk]);
      expect(j.kurang_hari_ini[0].kurang).toBeCloseTo(55.1535, 6);
      // Entri r12 hari ini kini tertaut ke kegiatan selesai itu.
      const e12 = j.jadwal.find((e) => e.timeline_id === r[12] && e.unit_id === kb.id.L2)!;
      expect([e12.kegiatan_id, e12.status_catat]).toEqual([kb.id.kegKcl, "selesai"]);
    },
    WAKTU,
  );

  it(
    "Hari ini 2026-12-16 (sesudah kaitan KCl): `perhatian` memuat tepat 1 baris TL-KURANG-HARI-INI berisi nama bahan " +
      "NPK dari data (bukan KCl); bahan itu tidak muncul dua kali (ST-MINUS, ST-BELUM-DIBELI, kurang_stok rencana; D-26)",
    async () => {
      const dto = await hariIni(kb.G, "2026-12-16");
      const tl = dto.perhatian.filter((x) => x.kode === "TL-KURANG-HARI-INI");
      expect(tl).toHaveLength(1);
      expect(tl[0].teks).toContain(nama.npk);
      expect(tl[0].teks).not.toContain(nama.kcl);
      expect(dto.perhatian.filter((x) => x.teks.includes(nama.npk))).toHaveLength(1);
    },
    WAKTU,
  );

  it(
    "W-4: entri jadwal panel Hari ini 12-16 punya `href_catat` dan `status_catat`; KCl r12 yang tertaut → chip " +
      "'selesai' dan `href_catat` null; NPK r10 → href Catat kegiatan dengan baris, lahan, dan tanggal entri itu",
    async () => {
      const dto = await hariIni(kb.G, "2026-12-16");
      const jadwal = dto.panel!.jadwal;
      expect(jadwal.length).toBeGreaterThanOrEqual(3);
      const kcl = jadwal.filter((x) => x.status_catat === "selesai");
      expect(kcl).toHaveLength(1);
      expect(kcl[0].href_catat).toBeNull();
      const belum = jadwal.filter((x) => x.status_catat == null);
      expect(belum.length).toBe(jadwal.length - 1);
      const hrefs = belum.map((x) => new URL(x.href_catat!, "http://contoh.invalid"));
      for (const u of hrefs) {
        expect(u.pathname).toBe(`/k/${kb.P.usaha_id}/catatan/kegiatan`);
        expect([u.searchParams.get("dari"), u.searchParams.get("lahan"), u.searchParams.get("tanggal")]).toEqual(["jadwal", kb.id.L2, "2026-12-16"]);
      }
      expect(hrefs.map((u) => u.searchParams.get("baris")).sort()).toEqual([r[10], r[11]].sort());
    },
    WAKTU,
  );
});

// ---------------------------------------------------------------------------------------------------------------
// TL-12 kaitan dan terlewat (D-27; kritik benar BB-9)
// ---------------------------------------------------------------------------------------------------------------

describe("TL-12 terlewat", () => {
  it(
    "2026-12-02 (tanpa kaitan sebelum 12-02): 4 pasangan r3..r6 × L2 pada 12-01; r1/r2 (11-17) di luar jendela 11-18..12-01",
    async () => {
      const { j } = await jadwal("2026-12-02");
      expect(pasangan(j.terlewat)).toEqual([3, 4, 5, 6].map((n) => [r[n], kb.id.L2, "2026-12-01"]));
      // TL-6 jendela 12-02..12-16 = 6 entri (r7, r8, r9, r10, r11, r12). Kaitan tidak bergantung pada hariIni: entri r12
      // (12-16, tepi atas) sudah tertaut ke kegiatan KCl dari uji sebelumnya; lima lainnya tanpa kaitan.
      expect(j.jadwal).toHaveLength(6);
      expect(j.jadwal.filter((e) => e.timeline_id !== r[12]).every((e) => e.kegiatan_id === null && e.status_catat === null)).toBe(true);
    },
    WAKTU,
  );

  it(
    "2026-12-20 (jendela 12-06..12-19), sesudah kaitan KCl r12: 6 = r7, r8, r9, r10, r11, r13 (7 pasangan L2 − KCl)",
    async () => {
      const { j } = await jadwal("2026-12-20");
      expect(pasangan(j.terlewat)).toEqual([
        [r[7], kb.id.L2, "2026-12-08"],
        [r[8], kb.id.L2, "2026-12-08"],
        [r[9], kb.id.L2, "2026-12-15"],
        [r[10], kb.id.L2, "2026-12-16"],
        [r[11], kb.id.L2, "2026-12-16"],
        [r[13], kb.id.L2, "2026-12-17"],
      ]);
    },
    WAKTU,
  );

  it(
    "+ Tidak dikerjakan r9 (pantau HST 14, L2): 5",
    async () => {
      kb.id.abaikanR9 = (await abaikanJadwalPerintah(kb, kb.G, { siklus_id: kb.id.s1, timeline_id: r[9], unit_id: kb.id.L2, alasan: "Tidak sempat" }, "2026-12-20")).id;
      const { j } = await jadwal("2026-12-20");
      expect(pasangan(j.terlewat).map((x) => x[0])).toEqual([r[7], r[8], r[10], r[11], r[13]]);
    },
    WAKTU,
  );

  it(
    "+ kegiatan rencana 12-16 tertaut r11 (Urea HST 15): 4 = r7, r8, r10, r13 (rencana dihitung tertaut)",
    async () => {
      kb.id.kegR11 = await catatKegiatanTertaut(kb, kb.G, { tanggal: "2026-12-16", unit_id: kb.id.L2, status: "rencana" }, r[11], "2026-12-20");
      const { j } = await jadwal("2026-12-20");
      expect(pasangan(j.terlewat)).toEqual([
        [r[7], kb.id.L2, "2026-12-08"],
        [r[8], kb.id.L2, "2026-12-08"],
        [r[10], kb.id.L2, "2026-12-16"],
        [r[13], kb.id.L2, "2026-12-17"],
      ]);
    },
    WAKTU,
  );

  it(
    "+ kegiatan tanpa lahan tertaut r13 (penyiangan HST 16): 3 = r7, r8, r10 (aturan unit null: semua lahan ikut)",
    async () => {
      kb.id.kegR13 = await catatKegiatanTertaut(kb, kb.G, { tanggal: "2026-12-17", status: "selesai" }, r[13], "2026-12-20");
      expect((await A.ambil(kb.P, S.kegiatan, kb.id.kegR13))!.unit_id).toBeNull();
      const { j } = await jadwal("2026-12-20");
      expect(pasangan(j.terlewat).map((x) => x[0])).toEqual([r[7], r[8], r[10]]);
    },
    WAKTU,
  );

  it(
    "Batalkan Tidak dikerjakan r9: kembali 4 = r7, r8, r9, r10 (himpunan berbeda dari 4 sebelumnya)",
    async () => {
      await batalAbaikanJadwalPerintah(kb, kb.G, kb.id.abaikanR9, "2026-12-20");
      const { j } = await jadwal("2026-12-20");
      expect(pasangan(j.terlewat)).toEqual([
        [r[7], kb.id.L2, "2026-12-08"],
        [r[8], kb.id.L2, "2026-12-08"],
        [r[9], kb.id.L2, "2026-12-15"],
        [r[10], kb.id.L2, "2026-12-16"],
      ]);
    },
    WAKTU,
  );

  it(
    "Tidak dikerjakan lagi untuk pasangan yang sama sesudah batal diterima (indeks unik parsial); dua yang hidup ditolak",
    async () => {
      const { id } = await abaikanJadwalPerintah(kb, kb.G, { siklus_id: kb.id.s1, timeline_id: r[9], unit_id: kb.id.L2 }, "2026-12-20");
      await expect(abaikanJadwalPerintah(kb, kb.G, { siklus_id: kb.id.s1, timeline_id: r[9], unit_id: kb.id.L2 }, "2026-12-20")).rejects.toThrow(PESAN_ABAIKAN_SUDAH);
      await batalAbaikanJadwalPerintah(kb, kb.G, id, "2026-12-20");
      expect(pasangan((await jadwal("2026-12-20")).j.terlewat)).toHaveLength(4);
    },
    WAKTU,
  );

  it(
    "chip status 2026-12-20 (jendela 12-20..01-03): rencana 12-31 tertaut r14 NPK L2 → r14 'rencana' + kegiatan_id; " +
      "r15 Urea 43,857, r16 KCl 33,225, r17 penyiangan tanpa kaitan",
    async () => {
      kb.id.kegR14 = await catatKegiatanTertaut(kb, kb.G, { tanggal: "2026-12-31", unit_id: kb.id.L2, status: "rencana" }, r[14], "2026-12-20");
      const { j } = await jadwal("2026-12-20");
      expect(j.jadwal.map((e) => [e.timeline_id, e.unit_id, e.tanggal, e.kegiatan_id, e.status_catat])).toEqual([
        [r[14], kb.id.L2, "2026-12-31", kb.id.kegR14, "rencana"],
        [r[15], kb.id.L2, "2026-12-31", null, null],
        [r[16], kb.id.L2, "2026-12-31", null, null],
        [r[17], kb.id.L2, "2026-12-31", null, null],
      ]);
      expect(j.jadwal[0].kebutuhan_bahan).toBeCloseTo(55.818, 6);
      expect(j.jadwal[1].kebutuhan_bahan).toBeCloseTo(43.857, 6);
      expect(j.jadwal[2].kebutuhan_bahan).toBeCloseTo(33.225, 6);
      expect(j.jadwal[3].kebutuhan_bahan).toBeNull();
    },
    WAKTU,
  );

  it(
    "kaitan ganda pada satu pasangan: selesai didahulukan atas rencana (BB-9)",
    async () => {
      // r14 L2 sudah tertaut rencana 12-31; tambah kegiatan selesai 12-20 tertaut r14 di L2 → entri memakai yang selesai.
      kb.id.kegR14Selesai = await catatKegiatanTertaut(kb, kb.G, { tanggal: "2026-12-20", unit_id: kb.id.L2, status: "selesai" }, r[14], "2026-12-20");
      const { j } = await jadwal("2026-12-20");
      const e14 = j.jadwal.find((e) => e.timeline_id === r[14])!;
      expect([e14.kegiatan_id, e14.status_catat]).toEqual([kb.id.kegR14Selesai, "selesai"]);
    },
    WAKTU,
  );

  it(
    "perintah nyata: abaikanJadwal/batalAbaikanJadwal dengan kunci yang sama dua kali → satu baris, `ulang:true`; " +
      "kaitan lewat catatKegiatan ke baris kebun lain/tidak ada tidak pernah tersimpan (catatan disimpan tanpa kaitan)",
    async () => {
      const semua = async () => (await A.daftar(kb.P, T.jadwal_abaikan, { termasukTerhapus: true })).length;
      const sebelum = await semua();
      const k1 = kunciBaru(kb);
      const a = await abaikanJadwalPerintah(kb, kb.G, { siklus_id: kb.id.s1, timeline_id: r[9], unit_id: kb.id.L2 }, "2026-12-20", k1);
      const a2 = await abaikanJadwalPerintah(kb, kb.G, { siklus_id: kb.id.s1, timeline_id: r[9], unit_id: kb.id.L2 }, "2026-12-20", k1);
      expect([a.ulang, a2.ulang, a2.id]).toEqual([false, true, a.id]);
      expect(await semua()).toBe(sebelum + 1);
      const k2 = kunciBaru(kb);
      expect((await batalAbaikanJadwalPerintah(kb, kb.G, a.id, "2026-12-20", k2)).ulang).toBe(false);
      expect((await batalAbaikanJadwalPerintah(kb, kb.G, a.id, "2026-12-20", k2)).ulang).toBe(true);
      expect(await semua()).toBe(sebelum + 1);
      expect(JENIS_JADWAL_ABAIKAN).toBe("jadwal_abaikan");
      // Rujukan tidak dikenal → catatan baru disimpan TANPA kaitan + W-RUJUKAN-LEPAS (perbaikan tinjauan Tahap 6:
      // draf luring dengan kaitan basi tidak boleh ditolak terus); terlewat tetap 4.
      const nKeg = (await A.daftar(kb.P, S.kegiatan)).length;
      const lepas = await kirim(kb.G, catatKegiatan, { tanggal: "2026-12-20", unit_id: kb.id.L2, status: "selesai", rujukan_modul: kb.id.L1 }, "2026-12-20", kunciBaru(kb));
      expect(lepas.peringatan.map((p) => p.kode)).toContain("W-RUJUKAN-LEPAS");
      expect((await A.ambil(kb.P, S.kegiatan, lepas.id))!.rujukan_modul).toBeNull();
      expect((await A.daftar(kb.P, S.kegiatan)).length).toBe(nKeg + 1);
      await A.hapus(kb.G, "catat_kegiatan", S.kegiatan, lepas.id);
      expect(pasangan((await jadwal("2026-12-20")).j.terlewat)).toHaveLength(4);
    },
    WAKTU,
  );

  it(
    "ubahKegiatan tanpa isian rujukan_modul mempertahankan kaitan; kaitan ke baris yang kemudian dihapus tidak " +
      "menggagalkan ubah kolom lain (kait hanya berjalan bila rujukan berubah, BB-9)",
    async () => {
      await kirim(kb.G, ubahKegiatan, { id: kb.id.kegR11, tanggal: "2026-12-16", unit_id: kb.id.L2, status: "rencana", uraian: "Diubah sekali" }, "2026-12-20", kunciBaru(kb));
      expect((await A.ambil(kb.P, S.kegiatan, kb.id.kegR11))!.rujukan_modul).toBe(r[11]);
      // Baris r13 dihapus lunak sementara (langsung di basis data uji), lalu kegiatan yang tertaut ke r13 diubah.
      await kb.u.db.run(sql`UPDATE timeline SET dihapus_pada = '2026-12-20T00:00:00.000Z' WHERE id = ${r[13]}`);
      try {
        await kirim(kb.G, ubahKegiatan, { id: kb.id.kegR13, tanggal: "2026-12-17", status: "selesai", uraian: "Diubah sesudah baris dihapus" }, "2026-12-20", kunciBaru(kb));
        const g = (await A.ambil(kb.P, S.kegiatan, kb.id.kegR13))!;
        expect([g.uraian, g.rujukan_modul]).toEqual(["Diubah sesudah baris dihapus", r[13]]);
      } finally {
        await kb.u.db.run(sql`UPDATE timeline SET dihapus_pada = NULL WHERE id = ${r[13]}`);
      }
      expect(pasangan((await jadwal("2026-12-20")).j.terlewat).map((x) => x[0])).toEqual([r[7], r[8], r[9], r[10]]);
    },
    WAKTU,
  );

  it(
    "DTO Jadwal 2026-12-20: Terlewat 4 baris (r7, r8, r9, r10) dengan Catat dan Tidak dikerjakan bagi Pengelola; chip " +
      "dari `status_catat`; Catat hilang pada entri tertaut; Operasional saja tetap melihat Terlewat (selalu)",
    async () => {
      const d = await jadwalDto(kb.G, "2026-12-20");
      expect(d.terlewat.map((x) => x.timeline_id)).toEqual([r[7], r[8], r[9], r[10]]);
      for (const t of d.terlewat) {
        expect(t.href_catat).toMatch(new RegExp(`^/k/${kb.P.usaha_id}/catatan/kegiatan\\?`));
        expect(t.abaikan).toEqual({ siklus_id: kb.id.s1, timeline_id: t.timeline_id, unit_id: kb.id.L2 });
      }
      const entri = d.hari.flatMap((h) => h.entri);
      const e14 = entri.find((e) => e.timeline_id === r[14])!;
      expect([e14.status_catat, e14.href_catat]).toEqual(["selesai", null]);
      const e15 = entri.find((e) => e.timeline_id === r[15])!;
      expect(e15.status_catat).toBeNull();
      expect(e15.href_catat).not.toBeNull();
      const ops = await jadwalDto(pengelolaDengan({ lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false }), "2026-12-20");
      expect(ops.terlewat.map((x) => x.timeline_id)).toEqual(d.terlewat.map((x) => x.timeline_id));
    },
    WAKTU,
  );
});

// ---------------------------------------------------------------------------------------------------------------
// AG-12 musim × sub kategori (D-30; kritik benar BB-10)
// ---------------------------------------------------------------------------------------------------------------

describe("AG-12 musim × sub kategori sesudah susun pos", () => {
  const HARI = "2026-12-02";

  it(
    "susun lima pos (sub Pupuk & Pembenah Tanah, Urea 3.000): baris (Musim Hujan, Pupuk) rencana 1.017.000, " +
      "belum diketahui 4, realisasi 900.000; identitas Σ musim = AG-6 dan Σ sub + belum diklasifikasi = AG-5",
    async () => {
      const p = (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni: HARI }), kb.id.s1))!;
      const pilih = (k: string, o: Record<string, unknown> = {}) => ({ bahan_id: kb.id[k], pilih: true, sub_kategori_id: kb.id.subPupuk, ...o });
      const h = await kirim(
        kb.P,
        susunAnggaranDariTimeline,
        { siklus_id: kb.id.s1, sidik: p.sidik, pilihan: [pilih("urea", { harga_satuan: rp(3000) }), pilih("npk"), pilih("sp36"), pilih("kcl"), pilih("kandang")] as any },
        HARI,
        kunciBaru(kb),
      );
      expect(h.ids).toMatchObject({ dibuat: "5" });

      const ag = (await A.hitungUsaha(kb.P, { hariIni: HARI })).inti.anggaran;
      // Urea 339 × 3.000 = 1.017.000; NPK, SP-36, KCl, Pupuk Kandang tanpa harga = 4 belum diketahui; realisasi = belanja
      // Urea 900.000 (Kas Pemodal, sub Pupuk, musim s1).
      const baris = ag.per_musim_sub.find((x) => x.siklus_id === kb.id.s1 && x.sub_kategori_id === kb.id.subPupuk)!;
      expect(baris).toMatchObject({ rencana: 1_017_000, pos_belum_diketahui: 4, realisasi: 900_000 });

      for (const sub of ag.per_sub_kategori) {
        const xs = ag.per_musim_sub.filter((x) => x.sub_kategori_id === sub.sub_kategori_id);
        expect(xs.reduce((a, x) => a + x.rencana, 0), sub.sub_kategori_id).toBeCloseTo(sub.rencana, 6);
        expect(xs.reduce((a, x) => a + x.realisasi, 0), sub.sub_kategori_id).toBeCloseTo(sub.realisasi, 6);
      }
      for (const m of ag.per_musim) {
        const xs = ag.per_musim_sub.filter((x) => x.siklus_id === m.siklus_id);
        const sisa = ag.per_musim_belum_diklasifikasi.find((x) => x.siklus_id === m.siklus_id)!;
        expect(sisa, String(m.siklus_id)).toBeDefined();
        expect(xs.reduce((a, x) => a + x.rencana, 0) + sisa.rencana, String(m.siklus_id)).toBeCloseTo(m.rencana, 6);
        expect(xs.reduce((a, x) => a + x.realisasi, 0) + sisa.realisasi, String(m.siklus_id)).toBeCloseTo(m.realisasi, 6);
      }
    },
    WAKTU,
  );

  it(
    "belanja dengan rupiah (D-31) 2026-12-02 sesudah susun: Urea {3.000, 0}; NPK dan KCl {null, null}; total " +
      "{jumlah 0, sebagian true}",
    async () => {
      const d = await jadwalDto(kb.P, HARI);
      const b = (k: string) => d.belanja.find((x) => x.bahan_id === kb.id[k])!;
      expect(b("urea").rupiah).toEqual({ harga_satuan: 3_000, perkiraan_kurang: 0 });
      expect(b("npk").rupiah).toEqual({ harga_satuan: null, perkiraan_kurang: null });
      expect(b("kcl").rupiah).toEqual({ harga_satuan: null, perkiraan_kurang: null });
      // W-1 (walkthrough Tahap 6): tidak satu pun bahan kurang berharga → layar tidak menulis "Rp 0".
      expect(d.total_kurang_rupiah).toMatchObject({ jumlah: 0, sebagian: true, berharga: false });
      expect(d.total_kurang_rupiah!.tanpa_harga).toEqual(expect.arrayContaining([b("npk").nama, b("kcl").nama]));
      expect(d.total_kurang_rupiah!.tanpa_harga).not.toContain(b("urea").nama);
    },
    WAKTU,
  );

  it(
    "Pemodal mengisi harga pos susun NPK 12.000/kg (simpanPosAnggaran, isian lengkap): rencana 6.117.000 " +
      "(+ 425 × 12.000), belum diketahui 3",
    async () => {
      const pos = (await A.daftar(kb.P, S.anggaran_pos)).find((x) => x.asal === "susun" && x.bahan_id === kb.id.npk && x.siklus_id === kb.id.s1)!;
      expect(pos).toBeDefined();
      const lahan = (await A.daftar(kb.P, S.anggaran_pos_unit)).filter((x) => x.pos_id === pos.id);
      expect(lahan.map((x) => x.kuantitas).sort()).toEqual([129, 129, 167]);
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
      const ag = (await A.hitungUsaha(kb.P, { hariIni: HARI })).inti.anggaran;
      const baris = ag.per_musim_sub.find((x) => x.siklus_id === kb.id.s1 && x.sub_kategori_id === kb.id.subPupuk)!;
      // 1.017.000 + (129 + 167 + 129) × 12.000 = 1.017.000 + 5.100.000 = 6.117.000.
      expect(baris).toMatchObject({ rencana: 6_117_000, pos_belum_diketahui: 3, realisasi: 900_000 });
    },
    WAKTU,
  );

  it(
    "belanja sesudah harga NPK 12.000: NPK {12.000, 661.842} (55,1535 × 12.000); total {661.842, sebagian true}; " +
      "Pengelola Operasional saja: setiap rupiah dan total null (kunci ada)",
    async () => {
      const d = await jadwalDto(kb.P, HARI);
      const npk = d.belanja.find((x) => x.bahan_id === kb.id.npk)!;
      expect(npk.kurang).toBeCloseTo(55.1535, 6);
      expect(npk.rupiah).toEqual({ harga_satuan: 12_000, perkiraan_kurang: 661_842 });
      expect(d.total_kurang_rupiah).toMatchObject({ jumlah: 661_842, sebagian: true, berharga: true });
      expect(d.total_kurang_rupiah!.tanpa_harga).toContain(d.belanja.find((x) => x.bahan_id === kb.id.kcl)!.nama);
      expect(d.total_kurang_rupiah!.tanpa_harga).not.toContain(npk.nama);
      const ops = await jadwalDto(pengelolaDengan({ lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false }), HARI);
      expect(ops.belanja.length).toBe(d.belanja.length);
      expect(ops.belanja.every((x) => "rupiah" in x && x.rupiah === null)).toBe(true);
      expect(ops.total_kurang_rupiah).toBeNull();
    },
    WAKTU,
  );

  it(
    "kemasan (BB-5) dengan bahan Urea kebun ini (Karung isi 50): pos manual satuan Karung 175.000 tanpa pos susun → " +
      "3.500 per kg; isi kemasan kosong → null; pos lumpsum → null",
    async () => {
      const hasil = await A.hitungUsaha(kb.P, { hariIni: HARI });
      const urea = hasil.data.bahan.find((x) => x.id === kb.id.urea)!;
      expect(urea.isi_per_kemasan).toBe(50);
      expect(urea.kemasan_beli_id).not.toBeNull();
      const pos = { siklus_id: kb.id.s1, satuan_id: urea.kemasan_beli_id, harga_satuan: 175_000, cara_kuantitas: "per_ukuran", urutan: 1, bahan_id: urea.id, asal: "isian" } as any;
      expect(hargaSatuanPakai(urea, [pos], kb.id.s1)).toBe(3_500);
      expect(hargaSatuanPakai({ ...urea, isi_per_kemasan: null }, [pos], kb.id.s1)).toBeNull();
      expect(hargaSatuanPakai(urea, [{ ...pos, cara_kuantitas: "lumpsum" }], kb.id.s1)).toBeNull();
    },
    WAKTU,
  );

  it(
    "Laporan › Anggaran kartu 'Per sub kategori': pilihan aktif sebagai teks (W-7); href sel ke Buku hanya T∧N",
    async () => {
      const hasil = await A.hitungUsaha(kb.P, { hariIni: HARI });
      const semua = potongLaporanAnggaran(penontonDari(kb.P), hasil, {})!;
      expect(semua.per_musim_sub).toBeNull();
      expect(semua.pilihan_musim_sub.find((x) => x.terpilih)!.id).toBeNull();
      const p = potongLaporanAnggaran(penontonDari(kb.P), hasil, { musim: kb.id.s1 })!;
      expect(p.judul_musim_sub).toBe("Musim Hujan");
      const baris = p.per_musim_sub!.kelompok.flatMap((k) => k.baris);
      const pupuk = baris.find((x) => x.rencana === 6_117_000)!;
      expect(pupuk.href).toMatch(/sub=/);
      expect(pupuk.href).toMatch(new RegExp(`musim=${kb.id.s1}`));
      // Pengelola N tanpa T: angka ada, tautan Buku tidak ada. Operasional saja: null.
      const gN = pengelolaDengan({ lihat_semua_transaksi: false, lihat_neraca_anggaran: true });
      const n = potongLaporanAnggaran(penontonDari(gN), await A.hitungUsaha(gN, { hariIni: HARI }), { musim: kb.id.s1 })!;
      expect(n.per_musim_sub!.kelompok.flatMap((k) => k.baris).every((x) => x.href === null)).toBe(true);
      const gNT = pengelolaDengan({ lihat_semua_transaksi: true, lihat_neraca_anggaran: true });
      const nt = potongLaporanAnggaran(penontonDari(gNT), await A.hitungUsaha(gNT, { hariIni: HARI }), { musim: kb.id.s1 })!;
      expect(nt.per_musim_sub!.kelompok.flatMap((k) => k.baris).some((x) => x.href != null)).toBe(true);
      const ops = pengelolaDengan({ lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false });
      expect(potongLaporanAnggaran(penontonDari(ops), await A.hitungUsaha(ops, { hariIni: HARI }), { musim: kb.id.s1 })).toBeNull();
    },
    WAKTU,
  );
});


// ---------------------------------------------------------------------------------------------------------------
// Lini masa (D-25) dan S-3 (D-29) pada kebun yang sama; baris yang sudah diuji di berkas pemiliknya (W-9)
// ---------------------------------------------------------------------------------------------------------------

describe("lini masa dashboard (D-25)", () => {
  it(
    "2026-12-02: potongLiniMasa = potongLahan(...).lini_masa musim berjalan; tanpa musim berjalan → null; tanpa kunci uang",
    async () => {
      const HARI = "2026-12-02";
      const m = masukanTanaman(await A.hitungUsaha(kb.P, { hariIni: HARI }));
      const p = penontonDari(kb.P);
      const b = bolehTanamanKx(kb.P);
      const l = potongLiniMasa(m, p, b, HARI);
      expect(l).not.toBeNull();
      expect(l).toEqual(potongLahan(m, p, b, HARI).lini_masa);
      expect(JSON.stringify(l)).not.toMatch(/"[^"]*(rupiah|biaya|harga|nilai)[^"]*":/);
      const tanpa = { ...m, data: { ...m.data, pengaturan: { ...m.data.pengaturan, siklus_berjalan_id: null } } };
      expect(potongLiniMasa(tanpa, p, b, HARI)).toBeNull();
    },
    WAKTU,
  );
});

describe("saran S-3 semua lahan sudah dipanen (D-29), pratinjau tutup buku kebun ini", () => {
  const HARI = "2026-12-31";
  const s3 = async (ubah: (d: DataHitung) => DataHitung = (d) => d) => {
    const data = ubah(await A.muatDataHitung(kb.P));
    return pratinjauTutup({ data, hariIni: HARI, siklus_id: kb.id.s1, tanggal: HARI }).periksa.find((x) => x.kode === "S-3")!;
  };
  const jual = (unit_id: string | null, berat_kg: number) =>
    A.buat(kb.P, "atur_usaha", S.penjualan, { tanggal: "2026-12-30", unit_id, siklus_id: kb.id.s1, berat_kg, harga_per_kg: 5_000 } as never);

  it(
    "tanpa penjualan → saran, banyak 3, ids {L1, L2, L3}; penjualan L2 100 kg → 2; penjualan tanpa lahan → nilai 1; " +
      "L1 dan L3 juga terjual → lulus; gagal panen → lulus; musim tanpa catatan keikutsertaan → semua lahan aktif",
    async () => {
      const awal = await s3();
      expect(awal).toMatchObject({ tingkat: "saran", lulus: false, banyak: 3, nilai: 0 });
      expect([...awal.ids].sort()).toEqual([kb.id.L1, kb.id.L2, kb.id.L3].sort());
      await jual(kb.id.L2, 100);
      expect(await s3()).toMatchObject({ lulus: false, banyak: 2 });
      await jual(null, 50);
      expect(await s3()).toMatchObject({ lulus: false, banyak: 2, nilai: 1 });
      // Musim tanpa catatan keikutsertaan (di memori): semua lahan aktif dihitung, L2 sudah terjual → 2.
      expect(await s3((d) => ({ ...d, masukan_modul: { ...d.masukan_modul, keikutsertaan: null } }))).toMatchObject({ banyak: 2 });
      expect(await s3((d) => ({ ...d, siklus: d.siklus.map((x) => (x.id === kb.id.s1 ? { ...x, gagal_panen: true } : x)) }))).toMatchObject({ lulus: true, banyak: 0 });
      await jual(kb.id.L1, 10);
      await jual(kb.id.L3, 10);
      expect(await s3()).toMatchObject({ lulus: true, banyak: 0 });
    },
    WAKTU,
  );
});

// Kunci kegiatan per lahan (D-28; MT1 {A} / MT2 {B}, NULL lama, I-2 = banyak penolakan, BB-6, BB-7) butuh dua musim
// dengan lahan terpisah; diuji lewat perintah nyata di berkas pemiliknya `uji/catat/tutup-lahan.test.ts` Bagian 2
// (keputusan kritik W-9: uji dipindah ke berkas pemilik fungsinya). Tabel B (D-32): `uji/isi-awal.test.ts` describe
// "templat arsip di isi awal" (modul uji `uji_isi_awal_arsip`, perintah nyata `pasangIsiAwalAgronomi`).
