/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji kebun kosong Tahap 5 (rancangan Tahap 5 §8.3, catatan-kosong §3; cocok W-3, keputusan kritik S-11b): kebun TANPA
 * isi awal, semua nama rekaan pengguna ("Kebun Alfa"), dibangun lewat perintah nyata (`siapkanKebunAlfa` di
 * `uji/bantu/kebun-agronomi.ts`). Tujuannya membuktikan modul tanaman tidak bergantung pada isi awal jagung manis:
 * angka benar dari data pengguna saja, dan tidak ada nama isi awal yang muncul di DTO mana pun (invarian di akhir).
 *
 * Data (semua sintetis): lahan A1 2.000, A2 3.000, A3 1.500 m² (total 6.500; A1 dan A2 ikut musim, luas musim 5.000).
 * Tanam A1 2027-03-01, A2 2027-03-05. Timeline r1..r7 (r7 HST 10 dibuat terakhir, D-9):
 *   r1  0 Tunas  Tanam bibit   –                       Tugal (per luas, patokan kosong)
 *   r2  7 Tunas  Siram Alfa    Pupuk Alfa 10 takar     Siram (per tangki: 8 tangki/orang/HOK, 4 tangki/1.000 m²)
 *   r3 14 Tunas  Semprot Beta  Cairan Beta 0,5 jeriken Siram, tangki 6/1.000 m²   (isi jeriken 20 gelas)
 *   r4 21 Rimbun Sebar Alfa    Pupuk Alfa 25 takar     Sebar (per luas 0,5 HOK/1.000 m²)
 *   r5 23 Rimbun Tabur Delta   Serbuk Delta 2 kaleng   Sebar                          (isi kaleng KOSONG)
 *   r6 55 Petik  Petik         –                       –      (fase bertanda panen milik pengguna)
 *   r7 10 –      Cek hama      –                       Lihat (tidak dihitung)
 * TL-1 A1: r1 03-01, r2 03-08, r7 03-11, r3 03-15, r4 03-22, r5 03-24, r6 04-25.
 * TL-1 A2: r1 03-05, r2 03-12, r7 03-15, r3 03-19, r4 03-26, r5 03-28, r6 04-29.
 * Entri: E1 02-25 Garap tanah A2 3 pekerja; E2 03-02 Pupuk Alfa 1 karung 400.000 (Umum); E3 03-02 Serbuk Delta
 * 2 kaleng 100.000 (Umum, isi kosong → W-KEMASAN); E4 03-08 Siram tanaman A1 2 pekerja, Pupuk Alfa 12 takar;
 * E5 03-08 Upah Lapangan A1 2 orang-hari × 90.000 = 180.000; E6 03-09 rencana Siram tanaman A2 (uji ini).
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import type { Tanggal } from "@/inti/hitung";
import { penontonDari } from "@/inti/tampil/dashboard";
import { potongLengkapi } from "@/inti/tampil/dashboard/lengkapi";
import { potongStok } from "@/inti/tampil/stok";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { MUSIM_UMUM, potongLaporanAnggaran } from "@/inti/tampil/laporan/anggaran";
import { susunLangkahPersiapan } from "@/inti/tampil/persiapan";
import { NAMA_PERAN_KATEGORI } from "@/inti/tampil/teks-umum";
import { ambilModul } from "@/inti/kontrak/modul";
import { tambahDaftarLapangan } from "@/inti/catat/daftar/daftar";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { bukaMusim } from "@/inti/catat/musim/musim";
import type { HasilTanaman } from "@/modul/tanaman/hitung/jenis";
import { isiAwalJagungManis } from "@/modul/tanaman/templat/jagung-manis";
import { aturLahanMusim } from "@/modul/tanaman/catat/tanam";
import { salinParameterTanam } from "@/modul/tanaman/catat/parameter";
import { tambahFase } from "@/modul/tanaman/catat/fase";
import { salinTimeline, terapkanTemplat } from "@/modul/tanaman/catat/timeline";
import { simpanBarisTemplat, simpanSebagaiTemplat } from "@/modul/tanaman/catat/templat";
import { sidikTimeline } from "@/modul/tanaman/catat/sidik-timeline";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun, type DtoSusunPos } from "@/modul/tanaman/catat/susun-muat";
import { bolehTanamanKx, masukanTanaman, potongJadwal, potongKartuLahan, potongKelayakan, potongLahan, potongTimeline } from "@/modul/tanaman/tampil";
import {
  TANGGAL_ALFA,
  TIMELINE_ALFA,
  buatInduk,
  faseMusim,
  kirim,
  kodePeringatan,
  kunciBaru,
  rp,
  segarkan,
  siapkanKebunAlfa,
  timelineMusim,
  type KebunAgronomi,
} from "../bantu/kebun-agronomi";

const WAKTU = 120_000;
const H = TANGGAL_ALFA;
const HARI: Tanggal = H.hariIni; // 2027-03-10

let kb: KebunAgronomi;
/** Semua DTO yang dihasilkan uji ini (Pemodal dan Pengelola), untuk invarian nama di akhir berkas. */
const dtos: { nama: string; dto: unknown }[] = [];
const simpan = <X>(nama: string, dto: X): X => {
  dtos.push({ nama, dto });
  return dto;
};

beforeAll(async () => {
  kb = await siapkanKebunAlfa({ parameter: true });
  // E6: rencana Siram tanaman A2 2027-03-09 (Pengelola), belum selesai → PL-8 A2 = 1.
  kb.langkah.E6 = await kirim(kb.G, catatKegiatan, { tanggal: H.E6, unit_id: kb.id.A2, jenis_kegiatan_id: kb.id.siram, status: "rencana" }, H.E6, kunciBaru(kb));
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

describe("§8.3 kebun kosong: penyiapan lewat perintah", () => {
  it("kebun baru tanpa isi awal benar-benar kosong (daftar inti dan modul 0 baris)", () => {
    expect(Object.keys(kb.kosong_awal).length).toBeGreaterThan(10);
    for (const [nama, n] of Object.entries(kb.kosong_awal)) expect(n, nama).toBe(0);
  });

  it("Pengelola: satuan biasa boleh, tanda HOK dan stok awal ditolak; isi kemasan kosong → W-KEMASAN", async () => {
    expect(kb.langkah.jeriken.id).toBeTruthy();
    await expect(kirim(kb.G, tambahDaftarLapangan, { jenis: "satuan", nama: "hari-kerja", tanda_hok: true }, H.buka, kunciBaru(kb))).rejects.toBeInstanceOf(
      A.AksesDitolak,
    );
    await expect(
      kirim(kb.G, tambahDaftarLapangan, { jenis: "bahan", nama: "Cairan Gamma", satuan_pakai_id: kb.id.gelas, stok_awal: 5 }, H.buka, kunciBaru(kb)),
    ).rejects.toBeInstanceOf(A.AksesDitolak);
    expect(kodePeringatan(kb.langkah.E3)).toContain("W-KEMASAN");
    for (const n of ["E1", "E2", "E4", "E5", "E6", "beta", "orang_hari", "ikut", "tanam_A1", "tanam_A2"]) expect(kb.langkah[n].id, n).toBeTruthy();
  });

  it("timeline r1..r7 berurutan 1..7 menurut pembuatan (r7 HST 10 tetap di akhir, D-9)", async () => {
    const baris = await timelineMusim(kb, kb.id.s1);
    expect(baris.map((b) => b.id)).toEqual(["r1", "r2", "r3", "r4", "r5", "r6", "r7"].map((r) => kb.id[r]));
    expect(baris.map((b) => [b.urutan, b.hst])).toEqual([
      [1, 0],
      [2, 7],
      [3, 14],
      [4, 21],
      [5, 23],
      [6, 55],
      [7, 10],
    ]);
  });
});

describe("§8.3 hariIni 2027-03-10 sebelum susun", () => {
  it("stok: Pupuk Alfa 40 − 12 = 28 menipis (batas 30); Cairan Beta 15 aman; Serbuk Delta isi kemasan kosong", async () => {
    const { hasil } = await hitung(kb.P, HARI);
    const st = simpan("stok", potongStok(kb.P, hasil));
    const b = (id: string) => st.bahan.find((x) => x.id === id)!;
    // Alfa: 1 karung × isi 40 = 40 takar dibeli, 12 dipakai (E4) → 28 < 30 → menipis.
    expect(b(kb.id.alfa)).toMatchObject({ dibeli: 40, dipakai: 12, sisa: 28, status: "menipis", satuan: "takar" });
    // Beta: stok awal 15 gelas ≥ batas 10 → aman.
    expect(b(kb.id.beta)).toMatchObject({ sisa: 15, status: "aman", satuan: "gelas" });
    expect(b(kb.id.delta).status).toBe("isi_kemasan_kosong");
    expect(st.perlu_dicek).toBe(2);
  });

  it("TL-2..TL-5 per baris (luas total 6.500 m²)", async () => {
    const { modul } = await hitung(kb.P, HARI);
    const baris = (r: string) => modul.jadwal.baris.find((x) => x.timeline_id === kb.id[r])!;
    // TL-2 = dosis × 6,5 (1 desimal): r2 10 → 65; r3 0,5 → 3,25 → 3,3; r4 25 → 162,5; r5 2 → 13.
    expect(baris("r2").kebutuhan_total).toBeCloseTo(65, 9);
    expect(baris("r3").kebutuhan_total).toBeCloseTo(3.3, 9);
    expect(baris("r4").kebutuhan_total).toBeCloseTo(162.5, 9);
    expect(baris("r5").kebutuhan_total).toBeCloseTo(13, 9);
    for (const r of ["r1", "r6", "r7"]) expect(baris(r).kebutuhan_total, r).toBeNull();
    // TL-3 tangki: r2 tangki baris kosong → patokan jenis kerja 4 × 6,5 = 26; r3 6 × 6,5 = 39.
    expect(baris("r2").tangki_total).toBeCloseTo(26, 9);
    expect(baris("r3").tangki_total).toBeCloseTo(39, 9);
    // TL-4: Siram 4 ÷ 8 = 0,5 dan 6 ÷ 8 = 0,75; Sebar 0,5. Tugal patokan kosong → belum diketahui; Lihat dan tanpa
    // jenis kerja → kosong biasa.
    expect([baris("r2"), baris("r3"), baris("r4"), baris("r5")].map((x) => x.hok_per_1000)).toEqual([0.5, 0.75, 0.5, 0.5]);
    expect(baris("r1")).toMatchObject({ hok_per_1000: null, hok_belum_diketahui: true });
    for (const r of ["r6", "r7"]) expect(baris(r), r).toMatchObject({ hok_per_1000: null, hok_belum_diketahui: false });
    // TL-5 = bulat-atas(TL-4 × 6,5): 3,25 → 4; 4,875 → 5; 3,25 → 4; 3,25 → 4.
    expect([baris("r2"), baris("r3"), baris("r4"), baris("r5")].map((x) => x.hok_total)).toEqual([4, 5, 4, 4]);
  });

  it(
    "TL-6 jendela 03-10..03-24: tujuh entri, kebutuhan dan HOK per lahan; DTO memakai jeriken dan kaleng dari data",
    async () => {
      const { modul, m } = await hitung(kb.P, HARI);
      const j = modul.jadwal.jadwal;
      // Urutan: tanggal, lalu urutan baris (r3 sebelum r7 pada 03-15).
      expect(j.map((e) => [e.timeline_id, e.unit_id, e.tanggal])).toEqual([
        [kb.id.r7, kb.id.A1, "2027-03-11"],
        [kb.id.r2, kb.id.A2, "2027-03-12"],
        [kb.id.r3, kb.id.A1, "2027-03-15"],
        [kb.id.r7, kb.id.A2, "2027-03-15"],
        [kb.id.r3, kb.id.A2, "2027-03-19"],
        [kb.id.r4, kb.id.A1, "2027-03-22"],
        [kb.id.r5, kb.id.A1, "2027-03-24"],
      ]);
      // Kebutuhan = dosis × luas ÷ 1.000: r2 A2 10 × 3 = 30 takar; r3 A1 0,5 × 2 = 1 jeriken; r3 A2 0,5 × 3 = 1,5;
      // r4 A1 25 × 2 = 50 takar; r5 A1 2 × 2 = 4 kaleng. HOK = TL-4 × luas: 0,5 × 3 = 1,5; 0,75 × 2 = 1,5;
      // 0,75 × 3 = 2,25 → 2,3 (1 desimal); 0,5 × 2 = 1; 0,5 × 2 = 1. Cek hama (Lihat) tanpa HOK.
      const keb = j.map((e) => e.kebutuhan_bahan);
      const harapKeb = [null, 30, 1, null, 1.5, 50, 4];
      harapKeb.forEach((v, i) => (v === null ? expect(keb[i], `#${i}`).toBeNull() : expect(keb[i], `#${i}`).toBeCloseTo(v, 9)));
      const hok = j.map((e) => e.hok);
      const harapHok = [null, 1.5, 1.5, null, 2.3, 1, 1];
      harapHok.forEach((v, i) => (v === null ? expect(hok[i], `#${i}`).toBeNull() : expect(hok[i], `#${i}`).toBeCloseTo(v, 9)));

      const dto = simpan("jadwal-G", potongJadwal(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI));
      const e = dto.hari.flatMap((h) => h.entri);
      expect(e.map((x) => [x.kode, x.hst, x.kegiatan, x.bahan, x.satuan, x.jenis_kerja])).toEqual([
        ["A1", 10, "Cek hama", null, null, "Lihat"],
        ["A2", 7, "Siram Alfa", "Pupuk Alfa", "takar", "Siram"],
        ["A1", 14, "Semprot Beta", "Cairan Beta", "jeriken", "Siram"],
        ["A2", 10, "Cek hama", null, null, "Lihat"],
        ["A2", 14, "Semprot Beta", "Cairan Beta", "jeriken", "Siram"],
        ["A1", 21, "Sebar Alfa", "Pupuk Alfa", "takar", "Sebar"],
        ["A1", 23, "Tabur Delta", "Serbuk Delta", "kaleng", "Sebar"],
      ]);
      expect(dto.hari[0]).toMatchObject({ tanggal: "2027-03-11", tanda: "besok" });
      simpan("jadwal-P", potongJadwal(m, penontonDari(kb.P), bolehTanamanKx(kb.P), HARI));
    },
    WAKTU,
  );

  it("TL-7/8 belanja: Alfa 80 / sisa 28 / kurang 52; Beta 50 / 15 / 35; Delta belum diketahui 1", async () => {
    const { modul, m } = await hitung(kb.P, HARI);
    const xs = modul.jadwal.butuh_bahan;
    // Alfa: 30 (r2 A2) + 50 (r4 A1) = 80 takar; sisa 28 → kurang 52.
    expect(butuh(xs, kb.id.alfa)).toMatchObject({ butuh: 80, sisa_stok: 28, kurang: 52, belum_diketahui: 0 });
    // Beta (satuan pakai gelas): (1 + 1,5) jeriken × 20 = 50 gelas; sisa 15 → kurang 35.
    expect(butuh(xs, kb.id.beta)).toMatchObject({ butuh: 50, sisa_stok: 15, kurang: 35, belum_diketahui: 0 });
    // Delta: dosis per kemasan tanpa isi → dihitung 0, belum diketahui 1 (r5 A1).
    expect(butuh(xs, kb.id.delta)).toMatchObject({ butuh: 0, kurang: 0, belum_diketahui: 1 });
    const dto = potongJadwal(m, penontonDari(kb.P), bolehTanamanKx(kb.P), HARI);
    expect(dto.belanja.map((x) => [x.nama, x.satuan, x.butuh, x.sisa, x.kurang, x.belum_diketahui])).toEqual([
      ["Pupuk Alfa", "takar", 80, 28, 52, 0],
      ["Cairan Beta", "gelas", 50, 15, 35, 0],
      ["Serbuk Delta", "sendok", 0, 0, 0, 1],
    ]);
    // Petunjuk per sebab dan per peran (temuan tinjauan): isi kemasan kolom bahan, bukan "di timeline".
    expect(dto.petunjuk_belum).toContain("Isi kemasan Serbuk Delta belum diisi; lengkapi di Pengaturan › Daftar › Bahan.");
    expect(dto.petunjuk_belum).not.toMatch(/di timeline|Minta Pemodal/i);
    const dtoG = potongJadwal(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI);
    expect(dtoG.petunjuk_belum).toContain("Isi kemasan Serbuk Delta belum diisi.");
    expect(dtoG.petunjuk_belum).toContain("Minta Pemodal melengkapinya.");
    expect(dtoG.petunjuk_belum).not.toContain("Pengaturan");
  });

  it(
    "PL: umur panen 55/62 dari baris Petik; A1 HST 9 Tunas, panen 04-25..05-02 (46 hari); A2 HST 5, 04-29..05-06; A3 tanpa tanggal",
    async () => {
      const { modul, m, p, b } = await hitung(kb.P, HARI);
      const A1 = pantauUnit(modul, kb.id.A1);
      const A2 = pantauUnit(modul, kb.id.A2);
      // PL-3 Sawala: HST baris fase bertanda panen = 55; akhir = 55 + (63 − 56) = 62 (parameter 56/63).
      expect(A1.umur_panen).toEqual({ awal: 55, akhir: 62 });
      // A1: 03-10 − 03-01 = 9 → Tunas (0 ≤ 9 < 20). Panen 03-01 + 55 = 04-25, + 62 = 05-02; 21 + 25 = 46 hari.
      expect(A1.hst).toBe(9);
      expect(A1.fase).toEqual({ kode: "fase", fase_id: kb.id["fase:Tunas"] });
      expect(A1.panen).toMatchObject({ mulai: "2027-04-25", selesai: "2027-05-02", hari_menuju: 46, status: "menuju_panen" });
      // A2: 03-10 − 03-05 = 5. Panen 03-05 + 55 = 04-29, + 62 = 05-06; 21 + 29 = 50 hari.
      expect(A2.hst).toBe(5);
      expect(A2.panen).toMatchObject({ mulai: "2027-04-29", selesai: "2027-05-06", hari_menuju: 50 });
      expect(pantauUnit(modul, kb.id.A3).fase.kode).toBe("belum_ada_tanggal_tanam");
      // PL-6: kegiatan selesai terakhir (A1 E4 03-08, A2 E1 02-25). PL-7: A1 2 orang (E4), per 1.000 = 2 × 1.000 ÷ 2.000 = 1;
      // A2 3 orang (E1), 3 × 1.000 ÷ 3.000 = 1. PL-8: rencana E6 A2.
      expect(A1.kegiatan_terakhir?.tanggal).toBe(H.E4);
      expect(A2.kegiatan_terakhir?.tanggal).toBe(H.E1);
      expect([A1.orang_hok, A1.orang_hok_per_1000, A1.rencana_belum_selesai]).toEqual([2, 1, 0]);
      expect([A2.orang_hok, A2.orang_hok_per_1000, A2.rencana_belum_selesai]).toEqual([3, 1, 1]);
      // PL-1 porsi luas dari semua lahan aktif: 2.000 / 6.500, 3.000 / 6.500, 1.500 / 6.500.
      expect(A1.porsi_luas).toBeCloseTo(2 / 6.5, 9);
      expect(A2.porsi_luas).toBeCloseTo(3 / 6.5, 9);
      expect(pantauUnit(modul, kb.id.A3).porsi_luas).toBeCloseTo(1.5 / 6.5, 9);

      const dto = simpan("lahan-P", potongLahan(m, p, b, HARI));
      const d1 = dto.pantau.find((x) => x.unit_id === kb.id.A1)!;
      expect(d1.fase.nama).toBe("Tunas");
      expect(d1.umur_panen).toEqual({ awal: 55, akhir: 62, bawaan: false });
      expect(dto.pantau.find((x) => x.unit_id === kb.id.A2)!.kegiatan_terakhir?.tanggal).toBe(H.E1);
      simpan("lahan-G", potongLahan(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI));
      simpan("kartu-A1-G", potongKartuLahan(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI, kb.id.A1, kb.id.s1));
      simpan("timeline-P", potongTimeline(m, p, b, HARI, kb.id.s1, { opsi: null, sidik: null, lahan: kb.id.A1 }));
      simpan("timeline-G", potongTimeline(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI, kb.id.s1, { opsi: null, sidik: null, lahan: kb.id.A2 }));
    },
    WAKTU,
  );

  it("Hari ini (panel modul): umur, fase, dan panen dari data; jadwal hari itu dengan bahan, jenis kerja, satuan HOK pengguna", async () => {
    const panel = async (kx: A.Konteks, hari: Tanggal) => {
      const hasil = await A.hitungUsaha(kx, { hariIni: hari });
      return simpan(`hari-ini-${hari}`, potongHariIni(kx, hasil, hari, await muatHariIni(kx, hari))).panel!;
    };
    // 02-25 (sebelum tanggal tanam): umur negatif, fase "Belum tanam"; DTO hari itu memuat entri E1 (nama jenis
    // kegiatan pengguna, diperiksa invarian di akhir berkas).
    expect((await panel(kb.G, H.E1)).unit.find((u) => u.lahan === "A1")).toMatchObject({ umur: -4, fase: "Belum tanam" });
    const p10 = await panel(kb.G, HARI);
    expect(p10.unit.find((u) => u.lahan === "A1")).toMatchObject({ lahan: "A1", umur: 9, fase: "Tunas", panen: "Menuju panen mulai 25 Apr, 46 hari lagi" });
    expect(p10.jadwal).toEqual([]);
    const p11 = await panel(kb.G, "2027-03-11");
    // Tahap 6 (W-4): baris jadwal panel juga memuat `href_catat` dan `status_catat`; isi tautan diuji uji/tampil/hari-ini.
    expect(p11.jadwal).toHaveLength(1);
    expect(p11.jadwal[0]).toMatchObject({ lahan: "A1", uraian: "Cek hama", keterangan: "Lihat", status_catat: null });
    const p12 = await panel(kb.G, "2027-03-12");
    // 30 takar, Siram, HOK 1,5 dengan nama satuan bertanda HOK milik pengguna ("orang-hari").
    expect(p12.jadwal).toHaveLength(1);
    expect(p12.jadwal[0]).toMatchObject({ lahan: "A2", uraian: "Siram Alfa", keterangan: "Pupuk Alfa 30 takar · Siram · 1,5 orang-hari", status_catat: null });
    // 04-26: A1 HST 56 ≥ umur panen awal 55 → fase panen memakai nama fase pengguna.
    const p26 = await panel(kb.G, "2027-04-26");
    expect(p26.unit.find((u) => u.lahan === "A1")!.fase).toBe("Petik");
  });

  it("pratinjau susun: Alfa 35/1.000 (70/105 takar), Beta 10 (20/30 gelas), Delta 2 kaleng (4/6); A3 tidak ikut", async () => {
    const p = simpan("susun", (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni: HARI }), kb.id.s1))!);
    expect(await muatPratinjauSusun(kb.G, await A.hitungUsaha(kb.G, { hariIni: HARI }), kb.id.s1)).toBeNull();
    expect(p.lahan.map((l) => l.kode)).toEqual(["A1", "A2"]);
    const baris = (id: string) => p.baris.find((x) => x.bahan_id === id)!;
    expect(p.baris.map((x) => [x.bahan_id, x.kelompok])).toEqual([
      [kb.id.alfa, "baru"],
      [kb.id.beta, "baru"],
      [kb.id.delta, "baru"],
    ]);
    // Alfa: 10 + 25 = 35 per 1.000 → A1 70, A2 105 takar. Beta: 0,5 jeriken × isi 20 = 10 gelas → 20 / 30.
    // Delta: isi kosong → tetap per kemasan, 2 kaleng → 4 / 6.
    expect([baris(kb.id.alfa).per_1000, baris(kb.id.alfa).satuan, baris(kb.id.alfa).per_lahan.map((l) => l.kuantitas)]).toEqual([35, "takar", [70, 105]]);
    expect([baris(kb.id.beta).per_1000, baris(kb.id.beta).satuan, baris(kb.id.beta).per_lahan.map((l) => l.kuantitas)]).toEqual([10, "gelas", [20, 30]]);
    expect([baris(kb.id.delta).per_1000, baris(kb.id.delta).satuan, baris(kb.id.delta).per_lahan.map((l) => l.kuantitas)]).toEqual([2, "kaleng", [4, 6]]);
  });
});

// Tahap 6 (rancangan Tahap 6 §8.8 butir 4; permintaan IA ke D): medan DTO baru ikut invarian nama di bawah.
describe("§8.3 medan DTO Tahap 6 di kebun kosong", () => {
  it(
    "Jadwal terlewat/status/href, perhatian Hari ini (TL-11), langkah persiapan (kait modul), kartu sub × musim (AG-12)",
    async () => {
      const { hasil, m, p, b } = await hitung(kb.P, HARI);
      // Terlewat 03-10 (jendela 02-24..03-09): A1 r1 03-01, A1 r2 03-08, A2 r1 03-05 → tidak kosong, jadi tersapu sungguh.
      const j = simpan("jadwal-P-tahap6", potongJadwal(m, p, b, HARI));
      expect(j.terlewat.length).toBeGreaterThan(0);
      simpan("jadwal-G-tahap6", potongJadwal(m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI));
      // 03-12: Siram Alfa A2 butuh Pupuk Alfa 30 takar, sisa stok 28 → baris TL-KURANG-HARI-INI dengan nama data.
      const h12 = await A.hitungUsaha(kb.G, { hariIni: "2027-03-12" });
      const hi = simpan("hari-ini-G-tahap6", potongHariIni(kb.G, h12, "2027-03-12", await muatHariIni(kb.G, "2027-03-12")));
      // Kebun Alfa tidak punya kategori berperan kasbon, jadi kebun_siap boleh false; yang diperiksa hanya teks DTO.
      expect(typeof hi.kebun_siap).toBe("boolean");
      const tl = hi.perhatian.filter((x) => x.kode === "TL-KURANG-HARI-INI");
      expect(tl.every((x) => x.teks.includes("Pupuk Alfa"))).toBe(true);
      // Langkah persiapan dengan langkah modul (Templat timeline) memakai teks aplikasi dan data pengguna saja.
      const modul = (await ambilModul(kb.P.usaha.modul)?.langkahPersiapan?.(kb.P)) ?? [];
      expect(modul.map((l) => l.kode)).toEqual(["templat"]);
      simpan(
        "persiapan-P",
        susunLangkahPersiapan(
          {
            musim: (await A.daftar(kb.P, S.siklus)).map((s) => ({ status: s.status })),
            lahan: (await A.daftar(kb.P, S.unit)).map((u) => ({ aktif: u.aktif })),
            kategori: (await A.daftar(kb.P, S.kategori)).map((k) => ({ peran: k.peran, aktif: k.aktif })),
            jumlah_tahun_usaha: (await A.daftar(kb.P, S.tahun_usaha)).length,
            jumlah_bahan: (await A.daftar(kb.P, S.bahan)).length,
            parameter_diperiksa: false,
            ada_kiriman_dana: false,
            jumlah_pengelola: 1,
            modul,
          },
          `/k/${kb.P.usaha_id}`,
          NAMA_PERAN_KATEGORI,
        ),
      );
      // AG-12: Semua musim, musim 1, dan Umum.
      for (const musim of [null, kb.id.s1, MUSIM_UMUM]) {
        const a = simpan(`anggaran-P-${musim ?? "semua"}`, potongLaporanAnggaran(p, hasil, { musim }));
        expect(a).not.toBeNull();
      }
    },
    WAKTU,
  );
});

describe("§8.3 susun (E7) dan kelayakan", () => {
  it(
    "susun Alfa 10.000/takar, Beta 2.000/gelas, Delta 50.000/kaleng: rencana A1 940.000, A2 1.410.000",
    async () => {
      const p = (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni: HARI }), kb.id.s1))! as DtoSusunPos;
      const pilih = (bahan: string, harga: number) => ({ bahan_id: kb.id[bahan], pilih: true, sub_kategori_id: kb.id.subPupuk, harga_satuan: rp(harga) });
      const h = await kirim(
        kb.P,
        susunAnggaranDariTimeline,
        { siklus_id: kb.id.s1, sidik: p.sidik, pilihan: [pilih("alfa", 10_000), pilih("beta", 2000), pilih("delta", 50_000)] as any },
        HARI,
        kunciBaru(kb),
      );
      expect(h.ids).toMatchObject({ dibuat: "3", diperbarui: "0", dihapus: "0" });
      const { modul } = await hitung(kb.P, HARI);
      const ku = (u: string) => modul.kelayakan_unit.unit.find((x) => x.unit_id === kb.id[u])!;
      // A1: 70 × 10.000 + 20 × 2.000 + 4 × 50.000 = 700.000 + 40.000 + 200.000 = 940.000.
      // A2: 105 × 10.000 + 30 × 2.000 + 6 × 50.000 = 1.050.000 + 60.000 + 300.000 = 1.410.000.
      expect(ku("A1").rencana_musim).toBe(940_000);
      expect(ku("A2").rencana_musim).toBe(1_410_000);
    },
    WAKTU,
  );

  it(
    "PL-24..27, PL-32, KL, PR, PR-11, DN-3/DN-6 dari data pengguna",
    async () => {
      const { hasil, modul, m, p, b } = await hitung(kb.P, HARI);
      const ku = (u: string) => modul.kelayakan_unit.unit.find((x) => x.unit_id === kb.id[u])!;
      // PL-32: A1 940.000 + upah E5 180.000 (realisasi langsung > rencana 0 sub Upah Lapangan) = 1.120.000; A2 1.410.000.
      const pk = (u: string) => hasil.inti.perkiraan_biaya.unit.find((x) => x.unit_id === kb.id[u])!;
      expect(pk("A1").perkiraan_biaya_akhir).toBe(1_120_000);
      expect(pk("A2").perkiraan_biaya_akhir).toBe(1_410_000);
      // PL-24: belanja Umum 400.000 + 100.000 dibagi luas lahan ikut (2.000 : 3.000) → 200.000 / 300.000; A1 + E5 180.000.
      expect(ku("A1").realisasi_biaya).toBe(380_000);
      expect(ku("A2").realisasi_biaya).toBe(300_000);
      // PL-25 = 12 t/ha × luas: A1 0,2 ha → 2.400 kg; A2 0,3 → 3.600; A3 0,15 → 1.800 (mesin; DTO menyembunyikan lahan tidak ikut).
      expect(ku("A1").estimasi_hasil_kg).toBeCloseTo(2400, 6);
      expect(ku("A2").estimasi_hasil_kg).toBeCloseTo(3600, 6);
      expect(ku("A3").estimasi_hasil_kg).toBeCloseTo(1800, 6);
      // PL-26 dengan harga acuan 6.000: A1 1.120.000 ÷ 6.000 = 186,667 kg; ÷ 0,2 ha = 0,93333 t/ha; 2.400 ÷ 186,667 = 12,857.
      // A2 1.410.000 ÷ 6.000 = 235; ÷ 0,3 = 0,78333; 3.600 ÷ 235 = 15,3191.
      expect(ku("A1").titik_impas.volume_kg).toBeCloseTo(186.6667, 3);
      expect(ku("A1").titik_impas.produktivitas_ton_ha).toBeCloseTo(0.93333, 4);
      expect(ku("A1").titik_impas.rasio_aman).toBeCloseTo(12.857, 3);
      expect(ku("A2").titik_impas.volume_kg).toBeCloseTo(235, 6);
      expect(ku("A2").titik_impas.produktivitas_ton_ha).toBeCloseTo(0.78333, 4);
      expect(ku("A2").titik_impas.rasio_aman).toBeCloseTo(15.3191, 3);
      // PL-27 dengan harga proyeksi 5.500: A1 2.400 × 5.500 − 1.120.000 = 12.080.000; A2 3.600 × 5.500 − 1.410.000 = 18.390.000.
      expect(ku("A1").estimasi.laba).toBeCloseTo(12_080_000, 3);
      expect(ku("A2").estimasi.laba).toBeCloseTo(18_390_000, 3);

      // KL: luas 0,5 ha; KL-2 = 1.120.000 + 1.410.000 = 2.530.000; KL-3 = 5.060.000/ha; KL-4 = 2.530.000 ÷ 6.000 = 421,667;
      // KL-5 = 421,667 ÷ 0,5 ÷ 1.000 = 0,84333; KL-6 = 0 (belum ada penerimaan).
      const kl = modul.kelayakan;
      expect(kl.luas_ha).toBeCloseTo(0.5, 9);
      expect(kl.perkiraan_biaya).toBe(2_530_000);
      expect(kl.biaya_per_ha).toBeCloseTo(5_060_000, 6);
      expect(kl.impas_volume_kg).toBeCloseTo(421.6667, 3);
      expect(kl.impas_produktivitas_ton_ha).toBeCloseTo(0.84333, 4);
      expect(kl.rc_realisasi).toBe(0);
      // PR: 12 × 0,5 × 1.000 = 6.000 kg; × 5.500 = 33.000.000; biaya 2.530.000; laba 30.470.000; margin 0,92333;
      // R/C 13,0435; biaya pokok 421,667; impas 2.530.000 ÷ 5.500 ÷ 0,5 ÷ 1.000 = 0,92; bagian 0,4/0,6.
      const pr = modul.proyeksi;
      expect([pr.volume_kg, pr.penerimaan, pr.biaya_total, pr.laba]).toEqual([6000, 33_000_000, 2_530_000, 30_470_000]);
      expect(pr.margin).toBeCloseTo(0.92333, 4);
      expect(pr.rc).toBeCloseTo(13.0435, 3);
      expect(pr.biaya_pokok_per_kg).toBeCloseTo(421.6667, 3);
      expect(pr.impas_produktivitas_ton_ha).toBeCloseTo(0.92, 9);
      expect(pr.bagian_pengelola).toBeCloseTo(12_188_000, 3);
      expect(pr.bagian_pemodal).toBeCloseTo(18_282_000, 3);
      // PR-11: p × 0,5 × 1.000 × h − 2.530.000 untuk p ∈ {10, 12, 14}, h ∈ {5.000, 6.000}.
      expect(pr.sensitivitas).toEqual({
        produktivitas: [10, 12, 14],
        harga: [5000, 6000],
        laba: [
          [22_470_000, 27_470_000],
          [27_470_000, 33_470_000],
          [32_470_000, 39_470_000],
        ],
      });
      // DN-3 = rencana saprodi 2.350.000 − realisasi saprodi 500.000 = 1.850.000; DN-6 = DN-3 (yang lain 0).
      expect(hasil.inti.kebutuhan_dana.sisa_rencana_saprodi).toBe(1_850_000);
      expect(hasil.inti.kebutuhan_dana.perlu_disiapkan).toBe(1_850_000);

      // DTO: lahan tidak ikut tanpa angka; Pengelola tanpa sakelar lihat tidak mendapat kelayakan.
      const dl = simpan("lahan-P-susun", potongLahan(m, p, b, HARI));
      const a3 = dl.kelayakan!.unit.find((x) => x.unit_id === kb.id.A3)!;
      expect(a3).toMatchObject({ ikut: false, estimasi_hasil_kg: null });
      const dk = simpan("kelayakan-P", potongKelayakan(m, p, HARI))!;
      expect(dk.isi_kurang).toEqual([]);
      expect(dk.proyeksi!.laba).toBe(30_470_000);
      expect(potongKelayakan(m, penontonDari(kb.G), HARI)).toBeNull();
      simpan("kartu-A1-P", potongKartuLahan(m, p, b, HARI, kb.id.A1, kb.id.s1));
    },
    WAKTU,
  );

  it("hariIni 03-12: tujuh entri (r2 A2 di tepi bawah, r4 A2 03-26 75 takar HOK 1,5); Alfa butuh 155 kurang 127", async () => {
    const { modul } = await hitung(kb.P, "2027-03-12");
    // Jendela 03-12..03-26.
    expect(modul.jadwal.jadwal.map((e) => [e.timeline_id, e.unit_id, e.tanggal])).toEqual([
      [kb.id.r2, kb.id.A2, "2027-03-12"],
      [kb.id.r3, kb.id.A1, "2027-03-15"],
      [kb.id.r7, kb.id.A2, "2027-03-15"],
      [kb.id.r3, kb.id.A2, "2027-03-19"],
      [kb.id.r4, kb.id.A1, "2027-03-22"],
      [kb.id.r5, kb.id.A1, "2027-03-24"],
      [kb.id.r4, kb.id.A2, "2027-03-26"],
    ]);
    // r4 A2: 25 × 3 = 75 takar; HOK 0,5 × 3 = 1,5.
    expect(modul.jadwal.jadwal[6]).toMatchObject({ kebutuhan_bahan: 75, hok: 1.5 });
    // Alfa: 30 + 50 + 75 = 155; sisa 28 → kurang 127.
    expect(butuh(modul.jadwal.butuh_bahan, kb.id.alfa)).toMatchObject({ butuh: 155, kurang: 127 });
  });
});

describe("§8.3 templat dari kebun kosong ke musim kedua (cocok W-3)", () => {
  it(
    "Simpan sebagai templat → musim 2 berjalan, parameter disalin dulu → Pengelola Pakai templat: fase tanpa padanan; Pemodal salin timeline: Petik ditambah",
    async () => {
      const h1 = await kirim(kb.P, simpanSebagaiTemplat, { siklus_id: kb.id.s1, nama: "Templat Alfa" }, HARI, kunciBaru(kb));
      kb.id.templat = h1.id;
      await kirim(
        kb.P,
        simpanBarisTemplat,
        { templat_id: kb.id.templat, fase_nama: "Fase Tak Dikenal", hst: 30, kegiatan: "Cek daun", satuan_dosis: "pakai" },
        HARI,
        kunciBaru(kb),
      );
      kb.id.s2 = await buatInduk(kb, "kelola_musim", S.siklus, { nama: "Musim Uji 2", jenis: "produksi", tahun_usaha_id: kb.id.th, tanggung_biaya_bersama: true, urutan: 2 });
      await kirim(kb.P, bukaMusim, { siklus_id: kb.id.s2, tanggal_buka: HARI, jadikan_berjalan: "ya" }, HARI, kunciBaru(kb));
      await segarkan(kb);
      await kirim(kb.P, aturLahanMusim, { siklus_id: kb.id.s2, unit_ids: [kb.id.A1] }, HARI, kunciBaru(kb));
      for (const [nama, hst_mulai] of [
        ["Tunas", 0],
        ["Rimbun", 20],
        ["Kuncup", 40],
      ] as const) {
        await kirim(kb.P, tambahFase, { siklus_id: kb.id.s2, nama, hst_mulai }, HARI, kunciBaru(kb));
      }
      // Parameter musim 1 (56/63) disalin lebih dulu, jadi Pakai templat tidak mengisi parameter lagi.
      await kirim(kb.P, salinParameterTanam, { dari_siklus_id: kb.id.s1, ke_siklus_id: kb.id.s2 }, HARI, kunciBaru(kb));

      // Pengelola (tanpa atur_usaha): fase yang tidak ada di musim 2 tidak dibuat; barisnya tanpa fase.
      const h2 = await kirim(
        kb.G,
        terapkanTemplat,
        { siklus_id: kb.id.s2, templat_id: kb.id.templat, cara: "ganti", sidik_lama: await sidikTimeline(kb.G, kb.id.s2) },
        HARI,
        kunciBaru(kb),
      );
      const w = h2.peringatan.find((x) => x.kode === "W-TL-FASE-TANPA-PADANAN");
      expect(w).toBeTruthy();
      expect(JSON.stringify(w)).toContain("Petik");
      expect(JSON.stringify(w)).toContain("Fase Tak Dikenal");
      expect(kodePeringatan(h2)).not.toContain("W-TL-PARAMETER");
      const fase2 = new Map((await faseMusim(kb, kb.id.s2)).map((f) => [f.id, f.nama]));
      expect([...fase2.values()]).toEqual(["Tunas", "Rimbun", "Kuncup"]);
      // D-9 "urutan sumber" = urutan tampil sumber (`urutTampil`: HST kosong di akhir, lalu urutan): Simpan sebagai templat
      // dan Pakai templat membaca baris sumber dalam urutan itu, jadi r7 (HST 10) masuk sesudah r2 dan "Cek daun" (HST 30)
      // sebelum Petik (55). Urutan pembuatan hanya memutus seri HST yang sama.
      const baris2 = await timelineMusim(kb, kb.id.s2);
      expect(baris2.map((b) => [b.hst, b.kegiatan, b.fase_id ? fase2.get(b.fase_id) : null])).toEqual([
        [0, "Tanam bibit", "Tunas"],
        [7, "Siram Alfa", "Tunas"],
        [10, "Cek hama", null],
        [14, "Semprot Beta", "Tunas"],
        [21, "Sebar Alfa", "Rimbun"],
        [23, "Tabur Delta", "Rimbun"],
        [30, "Cek daun", null],
        [55, "Petik", null],
      ]);
      expect(baris2.find((b) => b.kegiatan === "Siram Alfa")!.bahan_id).toBe(kb.id.alfa);
      // Tanpa fase bertanda panen: PL-3 dari parameter musim 2 (56/63), bukan bawaan.
      let r = await hitung(kb.P, HARI);
      expect(r.modul.pantau.siklus_id).toBe(kb.id.s2);
      expect(pantauUnit(r.modul, kb.id.A1).umur_panen).toEqual({ awal: 56, akhir: 63 });
      expect(simpan("lahan-P-musim2", potongLahan(r.m, r.p, r.b, HARI)).pantau.find((x) => x.unit_id === kb.id.A1)!.umur_panen.bawaan).toBe(false);
      simpan("timeline-G-musim2", potongTimeline(r.m, penontonDari(kb.G), bolehTanamanKx(kb.G), HARI, kb.id.s2, { opsi: null, sidik: null, lahan: kb.id.A1 }));

      // Pemodal salin timeline musim 1 → 2 (ganti): fase Petik ditambah; baris Petik kembali berfase → PL-3 55/62.
      const h3 = await kirim(
        kb.P,
        salinTimeline,
        { dari_siklus_id: kb.id.s1, ke_siklus_id: kb.id.s2, cara: "ganti", sidik_lama: await sidikTimeline(kb.P, kb.id.s2) },
        HARI,
        kunciBaru(kb),
      );
      expect(kodePeringatan(h3)).toContain("W-TL-FASE-DITAMBAH");
      expect((await faseMusim(kb, kb.id.s2)).map((f) => f.nama)).toEqual(["Tunas", "Rimbun", "Kuncup", "Petik"]);
      r = await hitung(kb.P, HARI);
      expect(pantauUnit(r.modul, kb.id.A1).umur_panen).toEqual({ awal: 55, akhir: 62 });
    },
    WAKTU,
  );
});

describe("§8.3 tanpa parameter tanam (cocok W-3)", () => {
  let kt: KebunAgronomi;
  beforeAll(async () => {
    kt = await siapkanKebunAlfa({ parameter: false, rambutA2: "2027-04-10" });
  }, WAKTU);
  afterAll(() => kt?.u.tutup());

  it(
    "umur akhir dan hari rambut bawaan; panen.bawaan benar; kelayakan meminta produktivitas dan harga; PR disamarkan; sensitivitas bawaan",
    async () => {
      const { modul, m, p, b } = await hitung(kt.P, HARI);
      simpan("lahan-P-tanpa-parameter", potongLahan(m, p, b, HARI));
      // Tanpa parameter: awal dari baris Petik 55, akhir = 55 + (78 − 68) = 65 (selisih umur bawaan).
      // A1: 03-01 + 55 = 04-25, + 65 = 05-05.
      const A1 = pantauUnit(modul, kt.id.A1);
      expect(A1.umur_panen).toEqual({ awal: 55, akhir: 65 });
      expect(A1.panen).toMatchObject({ mulai: "2027-04-25", selesai: "2027-05-05", dari_rambut: false });
      // A2 dari rambut 04-10 dengan hari rambut bawaan 18/24: 04-28..05-04.
      expect(pantauUnit(modul, kt.id.A2).panen).toMatchObject({ mulai: "2027-04-28", selesai: "2027-05-04", dari_rambut: true });
      const dl = potongLahan(m, p, b, HARI);
      expect(dl.pantau.find((x) => x.unit_id === kt.id.A1)!.umur_panen).toMatchObject({ awal: 55, akhir: 65 });
      const d2 = dl.pantau.find((x) => x.unit_id === kt.id.A2)!;
      expect(d2.panen.bawaan).toBe(true);
      const dk = simpan("kelayakan-P-tanpa-parameter", potongKelayakan(m, p, HARI))!;
      expect(dk.isi_kurang).toEqual(["produktivitas", "harga_proyeksi", "harga_acuan"]);
      expect(dk.proyeksi!.laba).toBeNull();
      expect(dk.proyeksi!.volume_kg).toBeNull();
      expect(dk.sensitivitas!.bawaan).toBe(true);
    },
    WAKTU,
  );

  // Cocok W-3 meminta `umur_panen.bawaan` benar di sini: awal 55 dari baris Petik, tetapi akhir 65 memakai selisih umur
  // bawaan (78 − 68). `bawaanPanen` (src/modul/tanaman/tampil/lahan.ts) menandai bawaan bila salah satu parameter umur
  // kosong (slice D).
  it(
    "PL-3 DTO: umur_panen.bawaan benar bila akhir umur memakai selisih bawaan (cocok W-3)",
    async () => {
      const { m, p, b } = await hitung(kt.P, HARI);
      // Lahan dan angka 55/65 diperiksa di uji sebelumnya (`it` biasa); di sini hanya tanda bawaan.
      const umur = potongLahan(m, p, b, HARI).pantau.find((x) => x.unit_id === kt.id.A1)?.umur_panen;
      expect(umur?.bawaan).toBe(true);
    },
    WAKTU,
  );

  it(
    "L-31 Lengkapi data: butir parameter tanam kosong lewat potongLengkapi inti (kait modul, slice D)",
    async () => {
      const { hasil, p } = await hitung(kt.P, HARI);
      const l = potongLengkapi(p, hasil, {}, { batasContoh: 5, modul: kt.P.usaha.modul })!;
      const b = l.butir.find((x) => x.kode === "L-31");
      expect(b).toBeDefined();
      expect(b!.tingkat).toBe("lengkapi");
      expect(b!.contoh.some((c) => c.id === kt.id.s1 && c.href === `/k/${kt.P.usaha_id}/pengaturan/agronomi/parameter?musim=${kt.id.s1}`)).toBe(true);
      // Tanpa kode modul: hanya butir inti.
      expect(potongLengkapi(p, hasil, {}, { batasContoh: 5 })!.butir.some((x) => x.kode === "L-31")).toBe(false);
    },
    WAKTU,
  );
});

// Invarian nama dijalankan terakhir agar mencakup DTO semua kasus di atas (musim 1, musim 2, kebun tanpa parameter).
describe("§8.3 invarian DTO kebun kosong", () => {
  /**
   * Kata umum yang juga nama isi awal tetapi dipakai teks aplikasi sebagai istilah hitung. Kosong sejak slice D
   * menetralkan pesan Timeline "Patokan tenaga … belum diisi" (dulu menyebut "HOK", nama satuan isi awal).
   * Tahap 6 (slice D, langkah persiapan): "Kasbon Pengelola" = label peran kategori aplikasi `NAMA_PERAN_KATEGORI`
   * (kunci hitung `kasbon_pengelola`, kebetulan sama dengan nama kategori isi awal); "Tahun" = istilah aplikasi
   * "Tahun usaha" di judul langkah, kebetulan sama dengan pilihan isi awal. Keduanya bukan data isi awal.
   */
  // "HOK" adalah satuan inti aplikasi (parameter upah_per_hok, jatah kerja Hari ini), bukan nama milik isi awal.
  const KATA_UMUM = new Set<string>(["Kasbon Pengelola", "Tahun", "HOK"]);

  function daunTeks(x: unknown, out: string[] = []): string[] {
    if (typeof x === "string") out.push(x);
    else if (Array.isArray(x)) for (const y of x) daunTeks(y, out);
    else if (x && typeof x === "object") for (const y of Object.values(x)) daunTeks(y, out);
    return out;
  }
  const kataUtuh = (teks: string, kata: string) =>
    new RegExp(`(^|[^\\p{L}\\p{N}])${kata.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}\\p{N}]|$)`, "u").test(teks);

  it("nama pengguna muncul di DTO", () => {
    const semua = dtos.flatMap((d) => daunTeks(d.dto));
    for (const kata of ["Tunas", "Petik", "Siram Alfa", "Cek hama", "Pupuk Alfa", "takar", "jeriken", "orang-hari", "Garap tanah"]) {
      expect(
        semua.some((s) => kataUtuh(s, kata)),
        kata,
      ).toBe(true);
    }
  });

  it("tidak ada nama isi awal jagung manis (inti dan modul) di DTO mana pun", () => {
    const inti = isiAwalJagungManis.inti;
    const modul = isiAwalJagungManis.modul as typeof import("@/modul/tanaman/templat/jagung-manis-agronomi").isiAwalAgronomiJagungManis;
    const nama = new Set<string>(
      [
        ...inti.kategori.map((x) => x.nama),
        ...inti.sub_kategori.map((x) => x.nama),
        ...inti.satuan.map((x) => x.nama),
        ...inti.bahan.map((x) => x.nama),
        ...inti.jenis_kegiatan.map((x) => x.nama),
        ...Object.values(inti.pilihan).flat(),
        ...modul.jenis_kerja.map((x) => x.nama),
        ...modul.templat.flatMap((t) => [t.nama, t.komoditas, ...t.fase.map((f) => f.nama), ...t.baris.map((b) => b.kegiatan), ...t.baris.map((b) => b.bahan)]),
        ...modul.pustaka.map((x) => x.judul),
      ].filter((x): x is string => typeof x === "string" && x.trim().length > 0),
    );
    // Teks milik pengguna kebun ini dibuang dulu dari setiap daun (mis. kegiatan "Semprot Beta" memuat kata "Semprot",
    // yang juga nama jenis kerja isi awal); yang tersisa adalah teks aplikasi dan tidak boleh memuat nama isi awal.
    const teksPengguna = [
      ...TIMELINE_ALFA.map((b) => b.kegiatan),
      "Cek daun",
      "Fase Tak Dikenal",
      "Templat Alfa",
      "Pupuk Alfa",
      "Cairan Beta",
      "Serbuk Delta",
      "Garap tanah",
      "Siram tanaman",
      "Bahan Kebun",
      "Pupuk Kebun",
      "Upah Lapangan",
      "Musim Uji 1",
      "Musim Uji 2",
      "Kebun Alfa",
    ].sort((a, b) => b.length - a.length);
    const buangPengguna = (s: string) => teksPengguna.reduce((t, x) => t.split(x).join(" "), s);
    const temuan: string[] = [];
    for (const { nama: n, dto } of dtos) {
      for (const s of daunTeks(dto)) {
        const sisa = buangPengguna(s);
        for (const kata of nama) if (!KATA_UMUM.has(kata) && kataUtuh(sisa, kata)) temuan.push(`${n}: "${kata}" dalam "${s}"`);
      }
    }
    expect(temuan).toEqual([]);
    expect(dtos.length).toBeGreaterThan(10);
  });
});
