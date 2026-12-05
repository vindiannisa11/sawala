/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Kaitan kegiatan ke jadwal, Terlewat, "Tidak dikerjakan", perkiraan rupiah belanja, dan lini masa dashboard lewat
 * perintah dan DTO (rancangan Tahap 6 D-25..D-27, D-31, §8.3 baris TJ, §8.4 baris 10; keputusan kritik W-4, BB-8,
 * BB-9; slice TJ).
 *
 * Skenario = kebun §8.2 Tahap 5 (`siapkanKebunTemplat`): L1/L2/L3 ikut, L2 ditanam 2026-12-01, stok Urea 300 kg,
 * NPK/KCl/SP-36 tidak pernah dibeli. Nomor baris r1..r18 seperti kepala `uji/alur/agronomi-tunda.test.ts`:
 *   r1/r2 −14 → 11-17; r3 Marshal, r4 fungisida, r5 SP-36, r6 NPK → 12-01; r7 Urea, r8 pantau → 12-08;
 *   r9 pantau → 12-15; r10 NPK 8,3, r11 Urea, r12 KCl 5 → 12-16; r13 penyiangan → 12-17;
 *   r14 NPK 8,4, r15 Urea, r16 KCl, r17 penyiangan → 12-31; r18 panen.
 * Angka: NPK 8,3 × 6,645 = 55,1535; KCl 5 × 6,645 = 33,225; 55,1535 × 12.000 = 661.842.
 *
 * Urutan `it` penting: satu kebun, perubahan bertumpuk. Kebun kedua (Pemodal dan Pengelola sama) di basis data yang
 * sama menjadi sumber id asing.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { and, eq, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import type { Tanggal } from "@/inti/hitung";
import { catatKegiatan, hapusKegiatan, ubahKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { simpanPosAnggaran } from "@/inti/catat/anggaran/anggaran";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import * as T from "@/modul/tanaman/skema";
import type { HasilTanaman } from "@/modul/tanaman/hitung/jenis";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun } from "@/modul/tanaman/catat/susun-muat";
import { terapkanTemplat } from "@/modul/tanaman/catat/timeline";
import { sidikTimeline } from "@/modul/tanaman/catat/sidik-timeline";
import { abaikanJadwal, batalAbaikanJadwal, PESAN_ABAIKAN_BARIS, PESAN_ABAIKAN_LAHAN } from "@/modul/tanaman/catat/jadwal-abaikan";
import { PESAN_RUJUKAN_TIDAK_ADA } from "@/modul/tanaman/layar/rujukan";
import { KODE_KURANG_HARI_INI } from "@/modul/tanaman/layar/hari-ini";
import { bolehTanamanKx, hargaSatuanPakai, isianDariJadwal, masukanTanaman, potongJadwal, potongLahan, potongLiniMasa } from "@/modul/tanaman/tampil";
import { muatOpsiKegiatan, saringIsianJadwal } from "@/app/k/[usahaId]/catatan/kegiatan/opsi";
import { kirim, kunciBaru, rp, siapkanKebunTemplat, timelineMusim, type KebunAgronomi } from "./bantu/kebun-agronomi";

const WAKTU = 180_000;

let kb: KebunAgronomi;
let asing: KebunAgronomi;
const r: Record<number, string> = {};
const ra: Record<number, string> = {};

beforeAll(async () => {
  kb = await siapkanKebunTemplat();
  asing = await siapkanKebunTemplat({ db: kb.u.db, pendahulu: kb });
  (await timelineMusim(kb, kb.id.s1)).forEach((b, i) => (r[i + 1] = b.id));
  (await timelineMusim(asing, asing.id.s1)).forEach((b, i) => (ra[i + 1] = b.id));
}, WAKTU * 2);
afterAll(() => kb?.u.tutup());

async function jadwalDto(kx: A.Konteks, hariIni: Tanggal, opsi = {}) {
  const hasil = await A.hitungUsaha(kx, { hariIni });
  return potongJadwal(masukanTanaman(hasil), penontonDari(kx), bolehTanamanKx(kx), hariIni, opsi);
}
async function hariIniDto(kx: A.Konteks, hariIni: Tanggal) {
  const hasil = await A.hitungUsaha(kx, { hariIni });
  return potongHariIni(kx, hasil, hariIni, await muatHariIni(kx, hariIni));
}
async function mesin(hariIni: Tanggal) {
  return ((await A.hitungUsaha(kb.P, { hariIni })).modul as HasilTanaman).jadwal;
}
const tl = (d: { perhatian: { kode: string; teks: string }[] }) => d.perhatian.filter((x) => x.kode === KODE_KURANG_HARI_INI);
const pasangan = (xs: { timeline_id: string; unit_id: string; tanggal: string }[]) => xs.map((x) => [x.timeline_id, x.unit_id, x.tanggal]);

/** Banyak baris tabel inti/modul milik kebun utama + riwayat + kiriman_klien (untuk "tidak ada yang berubah"). */
async function jejak() {
  const n = async (t: any) => (await kb.u.db.select({ n: sql<number>`count(*)` }).from(t).where(eq(t.usaha_id, kb.P.usaha_id)))[0].n;
  return { kegiatan: await n(S.kegiatan), abaikan: await n(T.jadwal_abaikan), riwayat: await n(S.riwayat), kiriman: await n(S.kiriman_klien) };
}
async function namaBahan(id: string) {
  return (await A.ambil(kb.P, S.bahan, id))!.nama;
}

// ---------------------------------------------------------------------------------------------------------------
// Terlewat sebelum kaitan dan perkiraan rupiah belanja (D-31)
// ---------------------------------------------------------------------------------------------------------------

describe("Terlewat 2026-12-02 dan belanja rupiah", () => {
  it(
    "2026-12-02 tanpa kaitan: terlewat 4 (empat baris HST 0 × L2 pada 12-01), Catat + Tidak dikerjakan untuk Pengelola",
    async () => {
      const d = await jadwalDto(kb.G, "2026-12-02");
      expect(pasangan(d.terlewat)).toEqual([r[3], r[4], r[5], r[6]].map((t) => [t, kb.id.L2, "2026-12-01"]));
      for (const x of d.terlewat) {
        expect(x.href_catat).toBe(`/k/${kb.P.usaha_id}/catatan/kegiatan?dari=jadwal&baris=${x.timeline_id}&lahan=${kb.id.L2}&tanggal=2026-12-01`);
        expect(x.abaikan).toEqual({ siklus_id: kb.id.s1, timeline_id: x.timeline_id, unit_id: kb.id.L2 });
        expect(x.kode).toBe("L2");
      }
      expect(d.hari.flatMap((h) => h.entri).every((e) => e.status_catat === null)).toBe(true);
    },
    WAKTU,
  );

  it(
    "sesudah susun (Urea 3.000/kg): Urea {3.000, 0}; NPK dan KCl {null, null}; total {0, sebagian}. Pengelola Ops: null",
    async () => {
      const HARI = "2026-12-02";
      const p = (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni: HARI }), kb.id.s1))!;
      const pilih = (k: string, o: Record<string, unknown> = {}) => ({ bahan_id: kb.id[k], pilih: true, sub_kategori_id: kb.id.subPupuk, ...o });
      await kirim(
        kb.P,
        susunAnggaranDariTimeline,
        { siklus_id: kb.id.s1, sidik: p.sidik, pilihan: [pilih("urea", { harga_satuan: rp(3000) }), pilih("npk"), pilih("sp36"), pilih("kcl"), pilih("kandang")] as any },
        HARI,
        kunciBaru(kb),
      );
      const d = await jadwalDto(kb.P, HARI);
      const b = (id: string) => d.belanja.find((x) => x.bahan_id === id)!;
      expect(b(kb.id.urea).rupiah).toEqual({ harga_satuan: 3000, perkiraan_kurang: 0 });
      expect(b(kb.id.npk).rupiah).toEqual({ harga_satuan: null, perkiraan_kurang: null });
      expect(b(kb.id.kcl).rupiah).toEqual({ harga_satuan: null, perkiraan_kurang: null });
      // W-1 (walkthrough Tahap 6): Urea berharga tetapi Cukup; tidak satu pun baris kurang berharga → berharga false.
      expect(d.total_kurang_rupiah).toMatchObject({ jumlah: 0, sebagian: true, berharga: false });
      expect(d.total_kurang_rupiah!.tanpa_harga).toEqual(expect.arrayContaining([b(kb.id.npk).nama, b(kb.id.kcl).nama]));
      expect(d.total_kurang_rupiah!.tanpa_harga).not.toContain(b(kb.id.urea).nama);
      expect(d.href_anggaran).toBe(`/k/${kb.P.usaha_id}/pengaturan/anggaran`);
      const g = await jadwalDto(kb.G, HARI);
      expect(g.belanja.every((x) => x.rupiah === null && "rupiah" in x)).toBe(true);
      expect(g.total_kurang_rupiah).toBeNull();
      expect(g.href_anggaran).toBeNull();
    },
    WAKTU,
  );

  it(
    "harga pos susun NPK 12.000/kg: NPK {12.000, 661.842}; total {661.842, sebagian true}",
    async () => {
      const HARI = "2026-12-02";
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
      const d = await jadwalDto(kb.P, HARI);
      const npk = d.belanja.find((x) => x.bahan_id === kb.id.npk)!;
      expect(npk.kurang).toBeCloseTo(55.1535, 6);
      expect(npk.rupiah).toEqual({ harga_satuan: 12_000, perkiraan_kurang: 661_842 });
      // W-1 (walkthrough Tahap 6): NPK kini berharga → angka berarti; KCl masih disebut "belum termasuk".
      expect(d.total_kurang_rupiah).toMatchObject({ jumlah: 661_842, sebagian: true, berharga: true });
      const kcl = d.belanja.find((x) => x.bahan_id === kb.id.kcl)!;
      expect(d.total_kurang_rupiah!.tanpa_harga).toContain(kcl.nama);
      expect(d.total_kurang_rupiah!.tanpa_harga).not.toContain(npk.nama);
      // Poles W-1 lanjutan: tidak ada baris berharga yang kebutuhannya belum diketahui di kebun ini.
      expect(d.total_kurang_rupiah!.belum_diketahui).toEqual([]);
    },
    WAKTU,
  );
});

describe("hargaSatuanPakai (D-31; kritik BB-4, BB-5), fungsi murni", () => {
  const bahan = { id: "b", satuan_pakai_id: "kg", kemasan_beli_id: "karung", isi_per_kemasan: 50 as number | null };
  const pos = (o: Record<string, unknown>) =>
    ({ siklus_id: "s", satuan_id: "kg", harga_satuan: 1000, cara_kuantitas: "per_ukuran", urutan: 1, bahan_id: "b", asal: "isian", ...o }) as any;

  it("pos manual satuan kemasan (Karung isi 50, 175.000) → 3.500 per satuan pakai; isi kosong → null", () => {
    expect(hargaSatuanPakai(bahan, [pos({ satuan_id: "karung", harga_satuan: 175_000 })], "s")).toBe(3500);
    expect(hargaSatuanPakai({ ...bahan, isi_per_kemasan: null }, [pos({ satuan_id: "karung", harga_satuan: 175_000 })], "s")).toBeNull();
  });
  it("lumpsum, satuan kosong, satuan lain, musim lain, bahan lain → null", () => {
    expect(hargaSatuanPakai(bahan, [pos({ cara_kuantitas: "lumpsum" })], "s")).toBeNull();
    expect(hargaSatuanPakai(bahan, [pos({ satuan_id: null })], "s")).toBeNull();
    expect(hargaSatuanPakai(bahan, [pos({ satuan_id: "liter" })], "s")).toBeNull();
    expect(hargaSatuanPakai(bahan, [pos({ siklus_id: "s2" })], "s")).toBeNull();
    expect(hargaSatuanPakai(bahan, [pos({ bahan_id: "c" })], "s")).toBeNull();
  });
  it("pos susun didahulukan atas isian, lalu urutan; calon yang tidak bisa dikonversi dilewati", () => {
    expect(hargaSatuanPakai(bahan, [pos({ harga_satuan: 1000, urutan: 1 }), pos({ harga_satuan: 2000, urutan: 9, asal: "susun" })], "s")).toBe(2000);
    expect(hargaSatuanPakai(bahan, [pos({ harga_satuan: 5, urutan: 2 }), pos({ harga_satuan: 7, urutan: 1 })], "s")).toBe(7);
    expect(hargaSatuanPakai(bahan, [pos({ asal: "susun", satuan_id: null }), pos({ harga_satuan: 4000 })], "s")).toBe(4000);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// TL-11 Hari ini dan W-4 (catat dari Hari ini menaut)
// ---------------------------------------------------------------------------------------------------------------

describe("Hari ini 2026-12-16: baris TL-11 dan Catat dari jadwal (W-4)", () => {
  const HARI = "2026-12-16";

  it(
    "sebelum kaitan: dua baris TL-KURANG-HARI-INI (NPK, KCl) dengan nama dari data; panel memberi Catat per entri",
    async () => {
      const d = await hariIniDto(kb.G, HARI);
      const baris = tl(d);
      expect(baris).toHaveLength(2);
      expect(baris[0].teks).toContain(await namaBahan(kb.id.npk));
      expect(baris[1].teks).toContain(await namaBahan(kb.id.kcl));
      expect(d.perhatian.some((x) => x.kode === "ST-MINUS" || x.kode === "ST-BELUM-DIBELI")).toBe(false);
      expect(d.panel!.jadwal.length).toBeGreaterThan(0);
      expect(d.panel!.jadwal.every((j) => j.href_catat?.startsWith(`/k/${kb.P.usaha_id}/catatan/kegiatan?dari=jadwal&`) && j.status_catat === null)).toBe(true);
    },
    WAKTU,
  );

  it(
    "Pengelola mengikuti Catat KCl r12 dari Hari ini (tanpa pemakaian): rujukan tersimpan, TL-11 hanya NPK, perhatian tepat 1 baris TL",
    async () => {
      const d = await hariIniDto(kb.G, HARI);
      const href = d.panel!.jadwal.map((j) => j.href_catat!).find((h) => h.includes(`baris=${r[12]}`))!;
      const q = new URL(href, "http://x").searchParams;
      const hasil = await A.hitungUsaha(kb.G, { hariIni: HARI });
      const isi = isianDariJadwal(masukanTanaman(hasil), bolehTanamanKx(kb.G), HARI, { baris: q.get("baris"), lahan: q.get("lahan"), tanggal: q.get("tanggal") });
      const awal = saringIsianJadwal(isi, await muatOpsiKegiatan(kb.G, hasil, HARI))!;
      expect(awal.rujukan_modul).toBe(r[12]);
      const h = await kirim(
        kb.G,
        catatKegiatan,
        { tanggal: awal.tanggal, unit_id: awal.unit_id, status: awal.status, uraian: awal.uraian, rujukan_modul: awal.rujukan_modul! },
        HARI,
        kunciBaru(kb),
      );
      kb.id.kegKcl = h.id;
      expect((await A.ambil(kb.P, S.kegiatan, h.id))!.rujukan_modul).toBe(r[12]);
      expect((await mesin(HARI)).kurang_hari_ini.map((x) => x.bahan_id)).toEqual([kb.id.npk]);
      const sesudah = await hariIniDto(kb.G, HARI);
      expect(tl(sesudah)).toHaveLength(1);
      expect(tl(sesudah)[0].teks).toContain(await namaBahan(kb.id.npk));
      expect(tl(sesudah)[0].teks).not.toContain(await namaBahan(kb.id.kcl));
      // Entri KCl kini tertaut: chip Sudah dicatat, Catat hilang.
      const kcl = sesudah.panel!.jadwal.find((j) => j.status_catat !== null)!;
      expect(kcl).toMatchObject({ status_catat: "selesai", href_catat: null });
      expect(sesudah.panel!.jadwal.filter((j) => j.href_catat !== null).length).toBe(sesudah.panel!.jadwal.length - 1);
    },
    WAKTU,
  );

  it(
    "TL-11 tanpa duplikat (D-26): rencana hari ini dengan pemakaian NPK > sisa → baris TL NPK hilang (sudah disebut kurang_stok)",
    async () => {
      const h = await kirim(
        kb.G,
        catatKegiatan,
        { tanggal: HARI, unit_id: kb.id.L1, status: "rencana", uraian: "rencana uji", bahan: [{ bahan_id: kb.id.npk, jumlah: 10 }] },
        HARI,
        kunciBaru(kb),
      );
      const d = await hariIniDto(kb.G, HARI);
      expect(tl(d)).toHaveLength(0);
      expect(d.rencana.find((x) => x.id === h.id)!.kurang_stok).toContain(await namaBahan(kb.id.npk));
      await kirim(kb.G, hapusKegiatan, { id: h.id }, HARI, kunciBaru(kb));
      expect(tl(await hariIniDto(kb.G, HARI))).toHaveLength(1);
    },
    WAKTU,
  );
});

// ---------------------------------------------------------------------------------------------------------------
// Terlewat 2026-12-20 lewat perintah abaikanJadwal / batalAbaikanJadwal (D-27)
// ---------------------------------------------------------------------------------------------------------------

describe("Terlewat 2026-12-20", () => {
  const HARI = "2026-12-20";

  it(
    "sesudah kaitan KCl dari Hari ini: 6 (KCl r12 tidak ada)",
    async () => {
      const d = await jadwalDto(kb.G, HARI);
      expect(d.terlewat.map((x) => x.timeline_id)).toEqual([r[7], r[8], r[9], r[10], r[11], r[13]]);
      expect(d.diabaikan).toEqual([]);
    },
    WAKTU,
  );

  it(
    "abaikanJadwal r9 (pantau HST 14, L2): 5; kunci sama dua kali → satu baris, ulang:true; daftar diabaikan dengan Batalkan",
    async () => {
      const kunci = kunciBaru(kb);
      const isian = { siklus_id: kb.id.s1, timeline_id: r[9], unit_id: kb.id.L2, alasan: "Tidak sempat" };
      const h1 = await kirim(kb.G, abaikanJadwal, isian, HARI, kunci);
      const h2 = await kirim(kb.G, abaikanJadwal, isian, HARI, kunci);
      expect(h1.ulang).toBe(false);
      expect([h2.ulang, h2.id]).toEqual([true, h1.id]);
      expect((await A.daftar(kb.P, T.jadwal_abaikan)).length).toBe(1);
      kb.id.abaikanR9 = h1.id;
      // Kunci baru untuk pasangan yang sama → pesan ramah, tanpa baris kedua.
      await expect(kirim(kb.G, abaikanJadwal, isian, HARI, kunciBaru(kb))).rejects.toThrow(A.GalatData);
      const d = await jadwalDto(kb.G, HARI);
      expect(d.terlewat.map((x) => x.timeline_id)).toEqual([r[7], r[8], r[10], r[11], r[13]]);
      expect(d.diabaikan).toEqual([{ id: h1.id, kode: "L2", kegiatan: expect.any(String), tanggal: "2026-12-15", batal: true }]);
    },
    WAKTU,
  );

  it(
    "rencana 12-16 tertaut r11 Urea → 4, urut (tanggal, urutan); kegiatan tanpa lahan tertaut r13 → 3",
    async () => {
      await kirim(kb.G, catatKegiatan, { tanggal: "2026-12-16", unit_id: kb.id.L2, status: "rencana", uraian: "Urea", rujukan_modul: r[11] }, HARI, kunciBaru(kb));
      let d = await jadwalDto(kb.G, HARI);
      expect(pasangan(d.terlewat)).toEqual([
        [r[7], kb.id.L2, "2026-12-08"],
        [r[8], kb.id.L2, "2026-12-08"],
        [r[10], kb.id.L2, "2026-12-16"],
        [r[13], kb.id.L2, "2026-12-17"],
      ]);
      await kirim(kb.G, catatKegiatan, { tanggal: "2026-12-17", status: "selesai", uraian: "Penyiangan", rujukan_modul: r[13] }, HARI, kunciBaru(kb));
      d = await jadwalDto(kb.G, HARI);
      expect(d.terlewat.map((x) => x.timeline_id)).toEqual([r[7], r[8], r[10]]);
    },
    WAKTU,
  );

  it(
    "batalAbaikanJadwal → kembali 4; kunci sama dua kali → ulang:true",
    async () => {
      const kunci = kunciBaru(kb);
      const h1 = await kirim(kb.G, batalAbaikanJadwal, { id: kb.id.abaikanR9 }, HARI, kunci);
      const h2 = await kirim(kb.G, batalAbaikanJadwal, { id: kb.id.abaikanR9 }, HARI, kunci);
      expect([h1.ulang, h2.ulang]).toEqual([false, true]);
      const d = await jadwalDto(kb.G, HARI);
      expect(d.terlewat.map((x) => x.timeline_id)).toEqual([r[7], r[8], r[9], r[10]]);
      expect(d.diabaikan).toEqual([]);
    },
    WAKTU,
  );

  it(
    "chip status: rencana 12-31 tertaut r14 NPK → entri NPK 'rencana' tanpa Catat; tiga entri lain null dengan Catat",
    async () => {
      const h = await kirim(kb.G, catatKegiatan, { tanggal: "2026-12-31", unit_id: kb.id.L2, status: "rencana", uraian: "NPK", rujukan_modul: r[14] }, HARI, kunciBaru(kb));
      kb.id.kegR14 = h.id;
      const d = await jadwalDto(kb.G, HARI, { kegiatanBoleh: new Set([h.id]) });
      const hari = d.hari.find((x) => x.tanggal === "2026-12-31")!;
      expect(hari.entri.map((e) => [e.timeline_id, e.status_catat, e.href_catat === null])).toEqual([
        [r[14], "rencana", true],
        [r[15], null, false],
        [r[16], null, false],
        [r[17], null, false],
      ]);
      expect(hari.entri[0].href_kegiatan).toBe(`/k/${kb.P.usaha_id}/catatan/kegiatan/${h.id}`);
      // Tanpa izin ubah entri itu: teks saja.
      expect((await jadwalDto(kb.G, HARI)).hari.find((x) => x.tanggal === "2026-12-31")!.entri[0].href_kegiatan).toBeNull();
    },
    WAKTU,
  );

  it(
    "BB-9: selesai didahulukan atas rencana untuk pasangan yang sama",
    async () => {
      const h = await kirim(kb.G, catatKegiatan, { tanggal: HARI, unit_id: kb.id.L2, status: "selesai", uraian: "NPK awal", rujukan_modul: r[14] }, HARI, kunciBaru(kb));
      const e14 = (await mesin(HARI)).jadwal.find((e) => e.timeline_id === r[14])!;
      expect([e14.kegiatan_id, e14.status_catat]).toEqual([h.id, "selesai"]);
    },
    WAKTU,
  );
});

// ---------------------------------------------------------------------------------------------------------------
// Keamanan rujukan dan abaikan (§8.4 baris 10) dan BB-9 ubah
// ---------------------------------------------------------------------------------------------------------------

describe("keamanan rujukan_modul dan jadwal_abaikan (§8.4 baris 10)", () => {
  const HARI = "2026-12-20";

  it(
    "rujukan_modul = baris timeline kebun lain → kaitan tidak pernah tersimpan (catatan baru disimpan tanpa kaitan + W-RUJUKAN-LEPAS)",
    async () => {
      const awal = await jejak();
      const h = await kirim(kb.G, catatKegiatan, { tanggal: HARI, unit_id: kb.id.L2, status: "selesai", uraian: "x", rujukan_modul: ra[12] }, HARI, kunciBaru(kb));
      expect(h.peringatan.map((p) => p.kode)).toContain("W-RUJUKAN-LEPAS");
      expect((await A.ambil(kb.P, S.kegiatan, h.id))!.rujukan_modul).toBeNull();
      expect((await jejak()).kegiatan).toBe(awal.kegiatan + 1);
      // Tidak ada baris kebun ini yang menunjuk id kebun lain.
      const tunjuk = await kb.u.db.select({ n: sql<number>`count(*)` }).from(S.kegiatan).where(eq(S.kegiatan.rujukan_modul, ra[12]));
      expect(tunjuk[0].n).toBe(0);
      await A.hapus(kb.G, "catat_kegiatan", S.kegiatan, h.id);
    },
    WAKTU,
  );

  it(
    "baris yang sudah dihapus → catatan baru (juga draf luring) disimpan tanpa kaitan + W-RUJUKAN-LEPAS; Ubah tanpa isian rujukan mempertahankan kaitan yang menggantung",
    async () => {
      const rx = ((await A.buat(kb.P, "atur_usaha", T.timeline, { siklus_id: kb.id.s1, hst: 25, kegiatan: "baris sementara", urutan: 99 })) as any).id as string;
      const h = await kirim(kb.G, catatKegiatan, { tanggal: HARI, unit_id: kb.id.L1, status: "selesai", uraian: "awal", rujukan_modul: rx }, HARI, kunciBaru(kb));
      await A.hapus(kb.P, "atur_usaha", T.timeline, rx);
      const awal = await jejak();
      const lepas = await kirim(kb.G, catatKegiatan, { tanggal: HARI, unit_id: kb.id.L1, status: "selesai", uraian: "x", rujukan_modul: rx }, HARI, kunciBaru(kb));
      expect(lepas.peringatan.find((p) => p.kode === "W-RUJUKAN-LEPAS")?.pesan).toMatch(/tanpa kaitan jadwal/);
      expect(await A.ambil(kb.P, S.kegiatan, lepas.id)).toMatchObject({ uraian: "x", rujukan_modul: null });
      expect((await jejak()).kegiatan).toBe(awal.kegiatan + 1);
      await A.hapus(kb.G, "catat_kegiatan", S.kegiatan, lepas.id);

      // Ubah kolom lain tanpa kunci rujukan_modul: berhasil, kaitan tersimpan tetap.
      await kirim(kb.G, ubahKegiatan, { id: h.id, tanggal: HARI, unit_id: kb.id.L1, status: "selesai", uraian: "diubah" }, HARI, kunciBaru(kb));
      expect(await A.ambil(kb.P, S.kegiatan, h.id)).toMatchObject({ uraian: "diubah", rujukan_modul: rx });
      // Mengirim rujukan yang sama (tidak berubah): tidak diperiksa ulang, tetap berhasil.
      await kirim(kb.G, ubahKegiatan, { id: h.id, tanggal: HARI, unit_id: kb.id.L1, status: "selesai", uraian: "lagi", rujukan_modul: rx }, HARI, kunciBaru(kb));
      expect(await A.ambil(kb.P, S.kegiatan, h.id)).toMatchObject({ uraian: "lagi", rujukan_modul: rx });
      // Kunci rujukan kosong: kaitan dilepas.
      await kirim(kb.G, ubahKegiatan, { id: h.id, tanggal: HARI, unit_id: kb.id.L1, status: "selesai", uraian: "lepas", rujukan_modul: "" }, HARI, kunciBaru(kb));
      expect((await A.ambil(kb.P, S.kegiatan, h.id))!.rujukan_modul).toBeNull();
      // Mengganti ke baris asing saat Ubah juga ditolak.
      await expect(
        kirim(kb.G, ubahKegiatan, { id: h.id, tanggal: HARI, unit_id: kb.id.L1, status: "selesai", uraian: "lepas", rujukan_modul: ra[3] }, HARI, kunciBaru(kb)),
      ).rejects.toThrow(PESAN_RUJUKAN_TIDAK_ADA);
    },
    WAKTU,
  );

  it(
    "abaikanJadwal dengan timeline_id / unit_id / siklus_id kebun lain → ditolak tanpa jejak",
    async () => {
      const awal = await jejak();
      const dasar = { siklus_id: kb.id.s1, timeline_id: r[8], unit_id: kb.id.L2 };
      await expect(kirim(kb.G, abaikanJadwal, { ...dasar, timeline_id: ra[8] }, HARI, kunciBaru(kb))).rejects.toThrow(PESAN_ABAIKAN_BARIS);
      await expect(kirim(kb.G, abaikanJadwal, { ...dasar, unit_id: asing.id.L2 }, HARI, kunciBaru(kb))).rejects.toThrow(PESAN_ABAIKAN_LAHAN);
      await expect(kirim(kb.G, abaikanJadwal, { ...dasar, siklus_id: asing.id.s1 }, HARI, kunciBaru(kb))).rejects.toThrow(A.TidakDitemukan);
      // Kolom tambahan ditolak skema .strict().
      await expect(kirim(kb.G, abaikanJadwal, { ...dasar, usaha_id: asing.P.usaha_id } as any, HARI, kunciBaru(kb))).rejects.toThrow(A.GalatData);
      // Batalkan baris abaikan milik kebun lain: tidak ditemukan.
      const lain = await kirim(asing.G, abaikanJadwal, { siklus_id: asing.id.s1, timeline_id: ra[8], unit_id: asing.id.L2 }, HARI, kunciBaru(asing));
      await expect(kirim(kb.G, batalAbaikanJadwal, { id: lain.id }, HARI, kunciBaru(kb))).rejects.toThrow(A.TidakDitemukan);
      expect(await jejak()).toEqual(awal);
    },
    WAKTU,
  );
});

// ---------------------------------------------------------------------------------------------------------------
// Lini masa dashboard (D-25)
// ---------------------------------------------------------------------------------------------------------------

describe("lini masa dashboard (D-25)", () => {
  it(
    "2026-12-02: potongLiniMasa = potongLahan(...).lini_masa musim berjalan; tanpa musim berjalan → null; tanpa kunci uang",
    async () => {
      const HARI = "2026-12-02";
      const hasil = await A.hitungUsaha(kb.P, { hariIni: HARI });
      const m = masukanTanaman(hasil);
      const p = penontonDari(kb.P);
      const b = bolehTanamanKx(kb.P);
      const l = potongLiniMasa(m, p, b, HARI);
      expect(l).not.toBeNull();
      expect(l).toEqual(potongLahan(m, p, b, HARI).lini_masa);
      expect(JSON.stringify(l)).not.toMatch(/"[^"]*(rupiah|biaya|harga|nilai)[^"]*":/);
      const tanpa = { ...m, data: { ...m.data, pengaturan: { ...m.data.pengaturan, siklus_berjalan_id: null } } };
      expect(potongLiniMasa(tanpa, p, b, HARI)).toBeNull();
      // Pengelola Operasional saja juga menerimanya (pantau, selalu).
      expect(potongLiniMasa(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI)).toEqual(l);
    },
    WAKTU,
  );
});

// Pemeriksaan kecil: tabel abaikan tetap terisolasi per kebun (baris kebun lain tidak terbaca).
describe("isolasi jadwal_abaikan", () => {
  it("daftar kebun utama tidak memuat baris kebun asing", async () => {
    const semua = await kb.u.db.select().from(T.jadwal_abaikan).where(and(eq(T.jadwal_abaikan.usaha_id, asing.P.usaha_id)));
    expect(semua.length).toBeGreaterThan(0);
    const milik = await A.daftar(kb.P, T.jadwal_abaikan);
    expect(milik.some((x) => x.usaha_id === asing.P.usaha_id)).toBe(false);
  });
});

// Perbaikan tinjauan Tahap 6 (temuan 10): susun ulang "ganti" memindah kaitan ke baris baru yang sepadan.
// Memakai kebun `asing` (terakhir: mengubah timeline kebun itu).
describe("susun ulang 'ganti' mempertahankan kaitan dan 'Tidak dikerjakan'", () => {
  it(
    "kaitkan ra3 (catat) dan ra4 (abaikan) di L2, lalu Pakai templat ganti: Terlewat tetap dua (padanan ra5, ra6), kaitan menunjuk baris hidup",
    async () => {
      const HARI = "2026-12-02";
      const g = await kirim(asing.G, catatKegiatan, { tanggal: "2026-12-01", unit_id: asing.id.L2, status: "selesai", uraian: "Marshal", rujukan_modul: ra[3] }, HARI, kunciBaru(asing));
      await kirim(asing.G, abaikanJadwal, { siklus_id: asing.id.s1, timeline_id: ra[4], unit_id: asing.id.L2 }, HARI, kunciBaru(asing));
      const sebelum = await jadwalDto(asing.G, HARI);
      expect(sebelum.terlewat.map((x) => x.timeline_id)).toEqual([ra[5], ra[6]]);

      const h = await kirim(
        asing.P,
        terapkanTemplat,
        { siklus_id: asing.id.s1, templat_id: asing.id.templat, cara: "ganti", sidik_lama: await sidikTimeline(asing.P, asing.id.s1) },
        HARI,
        kunciBaru(asing),
      );
      expect(h.peringatan.map((p) => p.kode)).not.toContain("W-TL-KAITAN-LEPAS");
      const baru = await timelineMusim(asing, asing.id.s1);
      expect(baru.some((b) => b.id === ra[3])).toBe(false);
      const sesudah = await jadwalDto(asing.G, HARI);
      expect(sesudah.terlewat).toHaveLength(2);
      expect(sesudah.terlewat.map((x) => x.timeline_id)).toEqual([baru[4].id, baru[5].id]);
      const k = (await A.ambil(asing.P, S.kegiatan, g.id))!;
      expect(k.rujukan_modul).toBe(baru[2].id);
      // Dua tanda abaikan kebun ini (ra4 di sini, ra8 dari uji isolasi di atas) ikut pindah ke padanannya.
      expect(sesudah.diabaikan).toHaveLength(2);
      const abaikanHidup = (await A.daftar(asing.P, T.jadwal_abaikan)).map((a) => [a.timeline_id, a.unit_id]);
      expect(abaikanHidup.sort()).toEqual([[baru[3].id, asing.id.L2], [baru[7].id, asing.id.L2]].sort());
    },
    WAKTU,
  );
});
