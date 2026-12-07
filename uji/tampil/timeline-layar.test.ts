/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji layar Timeline dan penyunting templat slice TL (rancangan Tahap 5 §6.2, §9 Fase 3 TL; keputusan kritik ux W-1,
 * W-2, W-3, W-9, W-12, S-1, S-7, S-10; cocok S-11c). Halaman dirender dengan `hitungKini` / `konteksKini` tiruan di atas
 * kebun basis data uji sungguhan (nama dan angka sintetis, bukan isi awal dan bukan angka kebun):
 *
 * - dua lahan dengan tanggal tanam berbeda (L1 2026-11-20, L2 2026-11-25), hariIni 2026-12-05;
 * - Musim Satu (berjalan, terbuka): fase Tunas 0 / Rimbun 20 / Petik (panen), lima baris (dua di HST 3);
 * - Musim Nol (ditutup bukunya, satu baris), Musim Dua (rencana, kosong);
 * - satu templat dari Musim Satu (keterangan penanda; tiga baris tanpa bahan).
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: any; hariIni: string } = { kx: null, hariIni: "2026-12-05" };
const TIDAK_ADA = new Error("NEXT_NOT_FOUND_UJI");
vi.mock("@/app/_server/hitung", async () => {
  const A = await import("@/inti/akses");
  return { hitungKini: async () => ({ kx: keadaan.kx, hariIni: keadaan.hariIni, hasil: await A.hitungUsaha(keadaan.kx, { hariIni: keadaan.hariIni }) }) };
});
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw TIDAK_ADA;
  },
  usePathname: () => "/k/u1/lahan/timeline",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));
const { stub } = vi.hoisted(() => ({ stub: async () => null }));
vi.mock("@/app/k/[usahaId]/lahan/timeline/aksi", () => ({
  aksiSimpanBaris: stub,
  aksiHapusBaris: stub,
  aksiGeserHst: stub,
  aksiUrutkanBaris: stub,
  aksiTerapkanTemplat: stub,
  aksiSalinTimeline: stub,
  aksiSimpanSebagaiTemplat: stub,
  aksiSusunAnggaran: stub,
}));
vi.mock("@/app/k/[usahaId]/pengaturan/agronomi/templat/aksi", () => ({
  aksiSimpanTemplat: stub,
  aksiArsipTemplat: stub,
  aksiHapusTemplat: stub,
  aksiGandakanTemplat: stub,
  aksiSimpanBarisTemplat: stub,
  aksiHapusBarisTemplat: stub,
  aksiSimpanFaseTemplat: stub,
  aksiHapusFaseTemplat: stub,
  aksiPasangIsiAwal: stub,
}));

import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { tulisAngkaTutupBuku } from "@/inti/hitung";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { simpanBarisTimeline } from "@/modul/tanaman/catat/timeline";
import { simpanSebagaiTemplat } from "@/modul/tanaman/catat/templat";
import type { BarisTimelineDto, DtoTimeline } from "@/modul/tanaman/tampil/jenis";
import { bolehTanamanKx, masukanTanaman, potongTimeline } from "@/modul/tanaman/tampil";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";
import HalamanTimeline from "@/app/k/[usahaId]/lahan/timeline/page";
import HalamanTemplat from "@/app/k/[usahaId]/pengaturan/agronomi/templat/page";
import HalamanUbahTemplat from "@/app/k/[usahaId]/pengaturan/agronomi/templat/[id]/page";
import { LembarGeser } from "@/app/k/[usahaId]/lahan/timeline/lembar-geser";
import {
  hitungSusun,
  judulGanti,
  judulKelompok,
  kalimatPratinjau,
  kelompokHst,
  kelompokTampil,
  urutTampilEfektif,
  labelSusun,
  posisiDalamKelompok,
  posisiTampil,
  pratinjauGeser,
  sebelumSusun,
  sesudahSusun,
  teksHapusSusun,
  teksTambahGanda,
  urutTampil,
  type IsianSusun,
} from "@/app/k/[usahaId]/lahan/timeline/bantu";
import type { BarisSusun, PosSusunAda } from "@/modul/tanaman/catat/susun-pratinjau";

let urut = 0x9100;
const kunci = () => (++urut).toString(16).padStart(32, "0");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  const b = async (izin: A.Tindakan, tabel: any, nilai: any) => ((await A.buat(P, izin, tabel, nilai)) as any).id as string;
  id.kg = await b("atur_usaha", S.satuan, { nama: "kg" });
  id.sak = await b("atur_usaha", S.satuan, { nama: "sak" });
  id.alfa = await b("atur_usaha", S.bahan, { nama: "Alfa", satuan_pakai_id: id.kg, kemasan_beli_id: id.sak, isi_per_kemasan: 50, urutan: 1 });
  id.beta = await b("atur_usaha", S.bahan, { nama: "Beta", satuan_pakai_id: id.kg, urutan: 2 });
  id.jk = await b("atur_usaha", T.jenis_kerja, { nama: "Garap", cara_hok: "per_luas" });
  id.L1 = await b("atur_usaha", S.unit, { kode: "L1", ukuran: 1000 });
  id.L2 = await b("atur_usaha", S.unit, { kode: "L2", ukuran: 2000 });
  id.th = await b("atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.persiapan = await b("atur_usaha", S.siklus, { nama: "Persiapan", tahun_usaha_id: id.th, jenis: "persiapan", status: "terbuka", urutan: 0 });
  id.m0 = await b("atur_usaha", S.siklus, { nama: "Musim Nol", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", urutan: 1 });
  id.m1 = await b("atur_usaha", S.siklus, { nama: "Musim Satu", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-11-15", urutan: 2 });
  id.m2 = await b("atur_usaha", S.siklus, { nama: "Musim Dua", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan: 3 });
  await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.m1, izin_ubah_timeline: true } as any);
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);

  id.fTunas = await b("atur_usaha", T.fase_tanam, { siklus_id: id.m1, nama: "Tunas", hst_mulai: 0, urutan: 1 });
  id.fRimbun = await b("atur_usaha", T.fase_tanam, { siklus_id: id.m1, nama: "Rimbun", hst_mulai: 20, urutan: 2 });
  id.fPetik = await b("atur_usaha", T.fase_tanam, { siklus_id: id.m1, nama: "Petik", tanda_panen: true, urutan: 3 });
  await b("atur_usaha", T.parameter_tanam, { siklus_id: id.m1, umur_panen_awal_hst: 50, umur_panen_akhir_hst: 60 });
  await b("kelola_musim", T.tanam, { siklus_id: id.m1, unit_id: id.L1, tanggal_tanam: "2026-11-20" });
  id.tanamL2 = await b("kelola_musim", T.tanam, { siklus_id: id.m1, unit_id: id.L2, tanggal_tanam: "2026-11-25" });

  const baris = async (o: Record<string, unknown>) => (await simpanBarisTimeline(P, { siklus_id: id.m1, ...o }, { kunci: kunci() })).id;
  id.r1 = await baris({ hst: "3", kegiatan: "Siram Beta", fase_id: id.fTunas, bahan_id: id.beta, dosis_per_1000: "2" });
  id.r2 = await baris({ hst: "3", kegiatan: "Cek daun", fase_id: id.fTunas });
  id.r3 = await baris({ hst: "15", kegiatan: "Pupuk Alfa", fase_id: id.fTunas, bahan_id: id.alfa, dosis_per_1000: "5", jenis_kerja_id: id.jk });
  id.r4 = await baris({ hst: "25", kegiatan: "Rapikan", fase_id: id.fRimbun });
  id.r5 = await baris({ hst: "", kegiatan: "Petik buah", fase_id: id.fPetik });
  await simpanSebagaiTemplat(P, { siklus_id: id.m1, nama: "Templat Satu", keterangan: "Catatan-QZ-TL" }, { kunci: kunci() });

  await simpanBarisTimeline(P, { siklus_id: id.m0, hst: "5", kegiatan: "Baris lama" }, { kunci: kunci() });
  await b("atur_usaha", S.tutup_buku, { siklus_id: id.m0, tanggal_tutup: "2026-12-01", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
});
afterAll(() => u?.tutup());

type Cari = Record<string, string>;
async function timeline(kx: A.Konteks, cari: Cari = {}): Promise<string> {
  keadaan.kx = kx;
  return renderToStaticMarkup(await HalamanTimeline({ params: Promise.resolve({ usahaId: kx.usaha_id }), searchParams: Promise.resolve(cari) }));
}
const tanpaIzin = (kx: A.Konteks): A.Konteks => ({ ...kx, pengaturan: { ...kx.pengaturan, izin_ubah_timeline: false } });

describe("halaman Timeline", () => {
  it("Pemodal: urutan bagian, kepala, tab, kartu, pita, daftar HP + tabel laptop 10 kolom, aside", async () => {
    const html = await timeline(P);
    expect(html).toContain("Timeline tanam");
    expect(html).toContain("Budidaya · Rencana kegiatan");
    expect(html).toMatch(/<a(?=[^>]*aria-current="page")[^>]*href="\/k\/[^"]+\/lahan\/timeline\?musim=[^"]+"[^>]*>Timeline<\/a>/);
    const urutan = ["Kegiatan berikutnya", "Umur tanaman L1", "Fase tanaman", "Baris timeline", "Kebutuhan bahan musim ini", "Fase dan umur panen", "Jenis kerja dan patokan tenaga", "Catatan templat di Pustaka"];
    const pos = urutan.map((t) => html.indexOf(t));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    // Tabel laptop: 10 kolom (D-13 judul TL-2).
    for (const kolom of ["Dosis/1.000 m²", "Jenis kerja", "Tanggal L1", "Kebutuhan seluruh lahan aktif", "HOK"]) expect(html).toContain(kolom);
    expect(html).toContain("lg:hidden");
    expect(html).toContain("hidden overflow-x-auto");
    // Kelompok HST HP menyebut lahan terpilih (ux W-12); baris tanpa HST di kelompok terakhir.
    expect(html).toContain("3 HST · 23 Nov 2026 (L1)");
    // Temuan walkthrough W-2: baris panen tanpa HST (mode Sawala) dikelompokkan menurut HST dari umur panen (50) dengan
    // tanggal mulai panen lahan terpilih, sesudah kelompok 25 HST; bukan "HST belum diketahui".
    expect(html).toContain("50 HST · 9 Jan 2027 (L1) · dari umur panen");
    expect(html.indexOf("50 HST · 9 Jan 2027 (L1)")).toBeGreaterThan(html.indexOf("25 HST"));
    expect(html).not.toContain("HST belum diketahui");
    // Tulis: tambah, Aksi lain, lembar baris dengan Simpan dan tambah lagi (ux S-10), susun (Pemodal).
    expect(html).toContain("+ Tambah baris");
    expect(html).toContain("Aksi lain");
    expect(html).toContain("Simpan dan tambah lagi");
    expect(html).toContain("Susun pos anggaran dari timeline");
    expect(html).toContain("susun=1");
    // Naik/Turun laptop hanya di kelompok ≥ 2 baris (HST 3): dua pasang tombol.
    expect(html.match(/aria-label="Naikkan /g)?.length).toBe(2);
    expect(html).not.toMatch(/segera/i);
    expect(html).not.toContain("Rp");
  });

  it("pemilih lahan mengikat kepala kelompok, kolom tanggal, dan kartu (ux W-12)", async () => {
    const html = await timeline(P, { lahan: id.L2 });
    expect(html).toContain("Tanggal untuk:");
    expect(html).toMatch(new RegExp(`href="[^"]*lahan=${id.L1}"`));
    expect(html).toContain("3 HST · 28 Nov 2026 (L2)");
    expect(html).toContain("Tanggal L2");
    expect(html).toContain("Umur tanaman L2");
    expect(html).not.toContain("(L1)</");
  });

  it("Pakai templat: pratinjau sebelum konfirmasi memuat keterangan templat dan baris tanpa bahan (S-1, cocok S-11c)", async () => {
    const html = await timeline(P);
    expect(html).toContain("Pakai templat");
    expect(html).toContain("Templat Satu");
    expect(html).toContain("Catatan-QZ-TL");
    expect(html).toContain("3 baris tanpa bahan; tidak masuk daftar belanja dan susun pos.");
    expect(html).toContain("Timeline Musim Satu sudah punya 5 baris.");
    expect(html).toContain("Ganti 5 baris dengan 5 baris ini");
  });

  it("Pengelola tanpa izin: baca saja; dengan izin: tambah dan Pakai templat, tanpa Simpan sebagai templat, susun, atau Rp", async () => {
    const baca = await timeline(tanpaIzin(G));
    expect(baca).toContain("Baris timeline");
    expect(baca).not.toContain("+ Tambah baris");
    expect(baca).not.toContain('aria-label="Ubah ');
    expect(baca).not.toContain("Pakai templat");
    expect(baca).not.toContain("Rp");
    const izin = await timeline(G);
    expect(izin).toContain("+ Tambah baris");
    expect(izin).toContain("Pakai templat");
    expect(izin).not.toContain("Simpan sebagai templat");
    expect(izin).not.toContain("Susun pos anggaran dari timeline");
    expect(izin).not.toContain("Rp");
  });

  it("musim ditutup bukunya: PESAN_TERKUNCI, tanpa tombol tulis", async () => {
    const html = await timeline(P, { musim: id.m0 });
    expect(html).toContain(PESAN_TERKUNCI);
    expect(html).toContain("Baris lama");
    expect(html).not.toContain("+ Tambah baris");
    expect(html).not.toContain('aria-label="Ubah ');
    expect(html).not.toContain("susun=1");
  });

  it("musim tanpa baris: kartu kosong dengan Pakai templat, Salin dari musim lain, Tambah baris pertama", async () => {
    const html = await timeline(P, { musim: id.m2 });
    expect(html).toContain("Timeline Musim Dua masih kosong");
    expect(html.indexOf("Timeline Musim Dua masih kosong")).toBeLessThan(html.indexOf("Kegiatan berikutnya"));
    expect(html).toContain("+ Tambah baris pertama");
    // Pintasan Salin menyebut musim sumber terbaru, dan lembarnya membuka musim itu terpilih dengan pratinjaunya.
    expect(html).toContain("Salin dari Musim Satu");
    expect(html).toMatch(/<input type="radio"(?=[^>]*checked="")[^>]*value="[^"]+"\/><span[^>]*><span[^>]*>Musim Satu</);
    expect(html).toContain("Tanggal kegiatan muncul setelah tanggal tanam diisi.");
  });

  it("?susun=1: lembar Susun pos hanya untuk Pemodal, dengan kelompok dan jumlah sebelum → sesudah", async () => {
    const html = await timeline(P, { susun: "1" });
    expect(html).toContain("Susun pos anggaran dari timeline · Musim Satu");
    expect(html).toContain("Baru (2)");
    expect(html).toContain("Anggaran musim:");
    expect(html).toContain('name="pilihan.0.bahan_id"');
    expect(html).toContain('name="sidik"');
    // Kotak pilih di dalam label baris kepala (target sentuh ≥ 44 px, temuan tinjauan).
    expect(html).toMatch(/<label class="[^"]*min-h-11[^"]*"><input type="checkbox"[^>]*name="pilihan\.0\.pilih"/);
    const g = await timeline(G, { susun: "1" });
    expect(g).not.toContain("Susun pos anggaran dari timeline ·");
    expect(g).not.toContain("Anggaran musim:");
  });

  it("W-2 proyektor: hst_efektif baris panen tanpa HST = HST efektif lahan terpilih, cadangan umur panen awal; setia → null", async () => {
    const hasil = await A.hitungUsaha(P, { hariIni: "2026-12-05" });
    const m = masukanTanaman(hasil);
    const b = bolehTanamanKx(P);
    const p = penontonDari(P);
    const panen = (d: DtoTimeline) => d.baris.find((x) => x.id === id.r5)!;
    const biasa = (d: DtoTimeline) => d.baris.find((x) => x.id === id.r4)!;
    const d1 = potongTimeline(m, p, b, "2026-12-05");
    expect(panen(d1)).toMatchObject({ hst: null, hst_efektif: 50, hst_dari_umur: true });
    expect(panen(d1).tanggal[id.L1]).toBe("2027-01-09");
    expect(biasa(d1)).toMatchObject({ hst: 25, hst_efektif: 25, hst_dari_umur: false });
    // Lahan terpilih tanpa tanggal mulai panen (hst_efektif null pada TL-1) → umur panen awal.
    const tanpa = structuredClone(m);
    for (const x of tanpa.modul!.jadwal.baris) x.tanggal = x.tanggal.map((t) => (t.unit_id === id.L2 ? { unit_id: t.unit_id, tanggal: null, hst_efektif: null } : t));
    expect(panen(potongTimeline(tanpa, p, b, "2026-12-05", null, { lahan: id.L2 }))).toMatchObject({ hst_efektif: 50, hst_dari_umur: true });
    // Mode setia: baris panen tanpa HST tetap tanpa HST (Excel).
    expect(panen(potongTimeline({ ...m, setia: true }, p, b, "2026-12-05"))).toMatchObject({ hst_efektif: null, hst_dari_umur: false });
  });

  it("W-2: lahan terpilih L2 → kepala kelompok panen memakai tanggal mulai panen L2; tabel laptop menandai HST dari umur panen", async () => {
    const html = await timeline(P, { lahan: id.L2 });
    expect(html).toContain("50 HST · 14 Jan 2027 (L2) · dari umur panen");
    // Tabel laptop: HST 50 dengan keterangan, bukan "-".
    expect(html).toMatch(/<td class="num px-3 py-2 text-right font-bold">50<span[^>]*>dari umur panen<\/span><\/td>/);
  });

  it("W-2 tinjauan: tanggal keluar rambut tercatat → HST efektif dari rambut, ditandai 'dari keluar rambut' (bukan 'dari umur panen')", async () => {
    // L2 tanam 2026-11-25, rambut 2027-01-05 + hari rambut ke panen awal bawaan 18 → mulai 2027-01-23 = 59 HST.
    await A.ubah(P, "kelola_musim", T.tanam, id.tanamL2, { tanggal_keluar_rambut: "2027-01-05" } as any);
    try {
      const hasil = await A.hitungUsaha(P, { hariIni: "2026-12-05" });
      const m = masukanTanaman(hasil);
      const b = bolehTanamanKx(P);
      const p = penontonDari(P);
      const panen = (d: DtoTimeline) => d.baris.find((x) => x.id === id.r5)!;
      expect(panen(potongTimeline(m, p, b, "2026-12-05", null, { lahan: id.L2 }))).toMatchObject({
        hst_efektif: 59,
        hst_dari_umur: true,
        hst_dari_rambut: true,
      });
      // L1 tanpa rambut: tetap dari umur panen.
      expect(panen(potongTimeline(m, p, b, "2026-12-05", null, { lahan: id.L1 }))).toMatchObject({
        hst_efektif: 50,
        hst_dari_umur: true,
        hst_dari_rambut: false,
      });
      // Mode setia: tidak ada HST efektif, tidak ada sumber.
      expect(panen(potongTimeline({ ...m, setia: true }, p, b, "2026-12-05", null, { lahan: id.L2 }))).toMatchObject({
        hst_dari_umur: false,
        hst_dari_rambut: false,
      });
      const html = await timeline(P, { lahan: id.L2 });
      expect(html).toContain("59 HST · 23 Jan 2027 (L2) · dari keluar rambut");
      expect(html).not.toContain("59 HST · 23 Jan 2027 (L2) · dari umur panen");
      expect(html).toMatch(/<td class="num px-3 py-2 text-right font-bold">59<span[^>]*>dari keluar rambut<\/span><\/td>/);
      expect(await timeline(P, { lahan: id.L1 })).toContain("50 HST · 9 Jan 2027 (L1) · dari umur panen");
    } finally {
      await A.ubah(P, "kelola_musim", T.tanam, id.tanamL2, { tanggal_keluar_rambut: null } as any);
    }
  });

  it("S-2: kartu Kegiatan berikutnya menyebut lahan yang belum bertanggal; tanpa tautan bila semua bertanggal", async () => {
    // Semua lahan ikut Musim Satu bertanggal tanam → tanpa tautan.
    expect(await timeline(P)).not.toContain("Isi tanggal tanam");
    // Lahan L3 ikut Musim Satu (baris tanam tanpa tanggal) → tautan menyebut L3; dibuang lagi sesudahnya.
    const L3 = ((await A.buat(P, "atur_usaha", S.unit, { kode: "L3", ukuran: 500 } as any)) as any).id as string;
    const tanamL3 = ((await A.buat(P, "kelola_musim", T.tanam, { siklus_id: id.m1, unit_id: L3 } as any)) as any).id as string;
    try {
      const html = await timeline(P, { lahan: id.L2 });
      expect(html).toContain("Isi tanggal tanam L3 ›");
      expect(html).not.toContain("Isi tanggal tanam L1");
    } finally {
      await A.hapus(P, "kelola_musim", T.tanam, tanamL3);
      await A.hapus(P, "atur_usaha", S.unit, L3);
    }
    expect(await timeline(P)).not.toContain("Isi tanggal tanam");
  });

  it("404: musim tidak dikenal, musim persiapan, modul lain", async () => {
    await expect(timeline(P, { musim: "tidak-ada" })).rejects.toBe(TIDAK_ADA);
    await expect(timeline(P, { musim: id.persiapan })).rejects.toBe(TIDAK_ADA);
    await expect(timeline({ ...P, usaha: { ...P.usaha, modul: "" } } as A.Konteks)).rejects.toBe(TIDAK_ADA);
  });
});

describe("pembantu layar (urutan D-9, kelompok HST, Naik/Turun, geser, pratinjau)", () => {
  const bt = (o: Partial<BarisTimelineDto>): BarisTimelineDto =>
    ({
      id: "x",
      urutan: 1,
      hst: 0,
      hst_efektif: null,
      hst_dari_umur: false,
      hst_dari_rambut: false,
      fase: null,
      kegiatan: "K",
      bahan: null,
      dosis: null,
      satuan: null,
      satuan_dosis: "pakai",
      tangki: null,
      jenis_kerja: null,
      cara_aplikasi: null,
      tanggal: {},
      kebutuhan_seluruh: null,
      tangki_total: null,
      hok_per_1000: null,
      hok_total: null,
      hok_belum: false,
      lewat: false,
      berikutnya: false,
      peringatan: [],
      ...o,
    }) as BarisTimelineDto;
  const fase: DtoTimeline["fase"] = [
    { id: "fa", nama: "Awal", hst_mulai: 0, tanda_panen: false, tanda_rambut: false, langkah: 1 },
    { id: "fb", nama: "Akhir", hst_mulai: 20, tanda_panen: false, tanda_rambut: false, langkah: 2 },
    { id: "fp", nama: "Panen", hst_mulai: null, tanda_panen: true, tanda_rambut: false, langkah: 3 },
  ];

  it("urutTampil: HST kosong paling akhir, lalu urutan, lalu id; kelompok dan posisi Naik/Turun", () => {
    const xs = urutTampil([bt({ id: "c", hst: null, urutan: 1 }), bt({ id: "b", hst: 3, urutan: 5 }), bt({ id: "a", hst: 3, urutan: 2 }), bt({ id: "d", hst: 1, urutan: 9 })]);
    expect(xs.map((x) => x.id)).toEqual(["d", "a", "b", "c"]);
    expect(kelompokHst(xs).map((g) => [g.hst, g.baris.length])).toEqual([
      [1, 1],
      [3, 2],
      [null, 1],
    ]);
    expect(posisiDalamKelompok(xs, "a")).toEqual({ banyak: 2, naik: false, turun: true });
    expect(posisiDalamKelompok(xs, "b")).toEqual({ banyak: 2, naik: true, turun: false });
    expect(posisiDalamKelompok(xs, "d")).toEqual({ banyak: 1, naik: false, turun: false });
  });

  it("W-2: urutan dan kelompok TAMPIL menurut HST efektif; Naik/Turun tetap D-9; judul 'dari umur panen'", () => {
    const xs = urutTampil([
      bt({ id: "p", hst: null, hst_efektif: 50, hst_dari_umur: true, urutan: 2 }),
      bt({ id: "n", hst: null, hst_efektif: null, urutan: 1 }),
      bt({ id: "a", hst: 60, hst_efektif: 60, urutan: 3 }),
      bt({ id: "b", hst: 50, hst_efektif: 50, urutan: 4 }),
      bt({ id: "c", hst: 3, hst_efektif: 3, urutan: 5 }),
    ]);
    const t = urutTampilEfektif(xs);
    expect(t.map((x) => x.id)).toEqual(["c", "b", "p", "a", "n"]);
    // Baris dari umur panen tidak digabung dengan baris ber-HST 50 (perintah memperlakukannya sebagai HST kosong).
    expect(kelompokTampil(t).map((g) => [g.hst, g.dari_umur, g.baris.map((x) => x.id).join("")])).toEqual([
      [3, false, "c"],
      [50, false, "b"],
      [50, true, "p"],
      [60, false, "a"],
      [null, false, "n"],
    ]);
    // Posisi Naik/Turun dari urutan D-9 (n lalu p di kelompok HST kosong), tidak dari urutan tampil.
    expect(posisiDalamKelompok(xs, "n")).toEqual({ banyak: 2, naik: false, turun: true });
    expect(posisiDalamKelompok(xs, "p")).toEqual({ banyak: 2, naik: true, turun: false });
    // Layar: tukar n ↔ p tidak terlihat (kelompok tampil berbeda) → tanpa Naik/Turun; kelompok ber-HST tetap.
    expect(posisiTampil(xs, "n")).toEqual({ banyak: 1, naik: false, turun: false });
    expect(posisiTampil(xs, "p")).toEqual({ banyak: 1, naik: false, turun: false });
    const dua = urutTampil([bt({ id: "a", hst: 3, urutan: 1 }), bt({ id: "b", hst: 3, urutan: 2 })]);
    expect(posisiTampil(dua, "a")).toEqual(posisiDalamKelompok(dua, "a"));
    expect(posisiTampil(dua, "b")).toEqual(posisiDalamKelompok(dua, "b"));
    const umur = { singkat: "HST", belum: "HST belum diketahui" };
    expect(judulKelompok(50, "2027-02-07", "L2", umur, true)).toBe("50 HST · 7 Feb 2027 (L2) · dari umur panen");
    expect(judulKelompok(50, null, "L2", umur, true)).toBe("50 HST · dari umur panen");
    expect(judulKelompok(null, null, null, umur, true)).toBe("HST belum diketahui");
    // Temuan tinjauan W-2: sumber keluar rambut.
    expect(judulKelompok(73, "2027-02-12", "L1", umur, true, true)).toBe("73 HST · 12 Feb 2027 (L1) · dari keluar rambut");
    const r = kelompokTampil([bt({ id: "r", hst: null, hst_efektif: 73, hst_dari_umur: true, hst_dari_rambut: true })]);
    expect(r.map((g) => [g.hst, g.dari_umur, g.dari_rambut])).toEqual([[73, true, true]]);
  });

  it("pratinjauGeser: tanggal lahan terpilih, batas HST, pindah fase, baris tanpa HST dilewati (ux W-1)", () => {
    const xs = [
      bt({ id: "a", hst: 18, kegiatan: "Satu", fase: { id: "fa", nama: "Awal", langkah: 1 }, tanggal: { L: "2026-12-10" } }),
      bt({ id: "b", hst: null, kegiatan: "Dua" }),
      bt({ id: "c", hst: -88, kegiatan: "Tiga" }),
    ];
    const p = pratinjauGeser(xs, 3, "L", fase, { min: -90, maks: 3650 });
    expect(p.baris[0]).toMatchObject({ hst_lama: 18, hst_baru: 21, tgl_lama: "2026-12-10", tgl_baru: "2026-12-13" });
    expect(p.tanpa_hst).toBe(1);
    expect(p.pindah_fase).toEqual([{ kegiatan: "Satu", lama: "Awal", baru: "Akhir" }]);
    expect(p.keluar).toEqual([]);
    expect(pratinjauGeser(xs, -3, "L", fase, { min: -90, maks: 3650 }).keluar.map((g) => g.kegiatan)).toEqual(["Tiga"]);
  });

  it("lembar Geser: bilah 'Geser {n} baris', penghitung bawaan +1, pratinjau 3 baris + 'dan {k} lainnya'", () => {
    const xs = [1, 2, 3, 4, 5].map((i) => bt({ id: `g${i}`, hst: i, kegiatan: `Baris ${i}`, tanggal: { L: `2026-12-0${i}` } }));
    const html = renderToStaticMarkup(
      h(LembarGeser, {
        dipilih: xs,
        musimId: "m",
        lahan: { unit_id: "L", kode: "L9" },
        fase,
        umur: { singkat: "HST", belum: "HST belum diketahui" },
        diAtasNav: true,
        aksi: stub,
        usahaId: "u",
        penggunaId: "p",
        onSelesai: () => {},
        onBatal: () => {},
      }),
    );
    expect(html).toContain("Geser 5 baris");
    expect(html).toContain('value="1"');
    expect(html).toContain("HST 1 → 2 · 1 Des 2026 → 2 Des 2026 (L9)");
    expect(html).toContain("dan 2 lainnya");
    expect(html.match(/name="ids"/g)?.length).toBe(5);
    expect(html).toContain("bottom-[calc(4rem+env(safe-area-inset-bottom))]");
  });

  it("lembar Susun: tautan memakai harga dan jumlah pos yang ditautkan; label menyebut penghapusan (temuan tinjauan)", () => {
    const dasar: BarisSusun = {
      kelompok: "baru", bahan_id: "b1", bahan: "Bahan Satu", per_1000: 7, satuan_dosis: "pakai", satuan_id: "kg", satuan: "kg",
      per_lahan: [], kuantitas_total: 120, pos: null, saran: { sub_kategori_id: "s1", harga_satuan: 12_000, uraian: "Bahan Satu", kelompok: null },
      jumlah_sebelum: 0, jumlah_sesudah: 1_440_000, alasan: null, kandidat_tautkan: ["p1"],
    };
    const pos: PosSusunAda = {
      id: "p1", uraian: "Pos Isian", kelompok: null, sub_kategori_id: "s1", sub_kategori: null, cara_kuantitas: "total", satuan_id: "kg", satuan: "kg",
      harga_satuan: 2_000, per_lahan: [], jumlah: 500_000,
    };
    const x: IsianSusun = { pilih: true, sub: "s1", harga: "12.000", simpan: false, tautkan: "" };
    // Tanpa tautan: harga ketikan × kuantitas, sebelum 0.
    expect([sebelumSusun(dasar, x, null), sesudahSusun(dasar, x, null)]).toEqual([0, 1_440_000]);
    // Dengan tautan: harga pos itu (bukan ketikan) × kuantitas, sebelum = jumlah pos itu.
    const xt = { ...x, tautkan: "p1" };
    expect([sebelumSusun(dasar, xt, pos), sesudahSusun(dasar, xt, pos)]).toEqual([500_000, 240_000]);
    // Pos yang ditautkan belum punya harga: harga isian dipakai (sama dengan perintah).
    expect(sesudahSusun(dasar, xt, { ...pos, harga_satuan: null })).toBe(1_440_000);

    const tidakLagi: BarisSusun = { ...dasar, kelompok: "tidak_lagi", jumlah_sebelum: 300_000, jumlah_sesudah: 0, kandidat_tautkan: [] };
    const hanyaHapus = hitungSusun([tidakLagi], [{ ...x, pilih: false }]);
    expect(hanyaHapus).toEqual({ baru: 0, perbarui: 0, hapus: 1 });
    expect(labelSusun(hanyaHapus)).toBe("Hapus 1 pos");
    expect(teksHapusSusun(1)).toContain("1 pos dihapus dari anggaran");
    expect(hitungSusun([tidakLagi], [{ ...x, simpan: true }])).toEqual({ baru: 0, perbarui: 0, hapus: 0 });
    const campur = hitungSusun([dasar, dasar, tidakLagi], [x, xt, x]);
    expect(campur).toEqual({ baru: 1, perbarui: 1, hapus: 1 });
    expect(labelSusun(campur)).toBe("Buat 1 pos, perbarui 1 pos dan hapus 1 pos");
    expect(labelSusun({ baru: 2, perbarui: 0, hapus: 0 })).toBe("Buat 2 pos");
  });

  it("teks konfirmasi Ganti / Tambah dan pratinjau (ux W-3)", () => {
    expect(judulGanti(16, "Musim Satu", 18, "Templat Satu")).toBe('Ganti 16 baris timeline Musim Satu dengan 18 baris dari "Templat Satu"?');
    expect(teksTambahGanda("Templat Satu", 4)).toContain("kegiatan yang sama bisa tercatat dua kali");
    const k = kalimatPratinjau(
      { baris: 4, bahan: ["Alfa"], bahan_nonaktif: ["Gamma"], fase_baru: [], fase_tanpa_padanan: ["Rimbun"], tanpa_hst_dilewati: 1, parameter: "tetap", keterangan: null },
      1,
    );
    expect(k).toContain("1 baris tanpa HST tidak disalin karena musim ini tidak punya fase panen.");
    expect(k).toContain("4 baris, 2 bahan.");
    expect(k).toContain("1 bahan nonaktif: Gamma.");
    expect(k).toContain("1 baris tanpa bahan; tidak masuk daftar belanja dan susun pos.");
    expect(k.some((x) => x.includes("Rimbun"))).toBe(true);
  });
});

describe("Pengaturan › Agronomi › Templat timeline", () => {
  async function daftar(kx: A.Konteks): Promise<string> {
    keadaan.kx = kx;
    return renderToStaticMarkup((await HalamanTemplat({ params: Promise.resolve({ usahaId: kx.usaha_id }) })) ?? h("div"));
  }
  async function ubah(kx: A.Konteks, tid: string): Promise<string> {
    keadaan.kx = kx;
    return renderToStaticMarkup((await HalamanUbahTemplat({ params: Promise.resolve({ usahaId: kx.usaha_id, id: tid }) })) ?? h("div"));
  }

  it("daftar: kartu templat, Templat baru, Gandakan, Arsipkan, Hapus, tombol isi awal dengan bahan tak cocok (ux S-7)", async () => {
    const html = await daftar(P);
    expect(html).toContain("Templat timeline");
    expect(html).toContain("Templat Satu");
    expect(html).toContain("5 baris");
    expect(html).toContain("Templat baru (kosong)");
    expect(html).toContain("Gandakan");
    expect(html).toContain("Arsipkan");
    expect(html).toContain("Hapus templat");
    expect(html).toContain("Tambahkan isi awal ");
    expect(html).toContain("bahan tidak ada di daftar bahan kebun ini");
    expect(html).not.toContain("Bawaan");
  });

  it("Pengelola: halaman kosong (Pemodal saja)", async () => {
    expect(await daftar(G)).toBe("<div></div>");
  });

  it("penyunting: baris (tanpa kolom tanggal/kebutuhan), fase, parameter; id asing → 404", async () => {
    const [t] = await A.daftar(P, T.templat_timeline);
    const html = await ubah(P, t.id);
    expect(html).toContain("Baris templat (5)");
    expect(html).toContain("Pupuk Alfa");
    expect(html).toContain("Fase templat");
    expect(html).toContain("Rimbun");
    expect(html).toContain("Templat dan parameter");
    expect(html).toContain('name="umur_panen_awal_hst"');
    expect(html).toContain('name="fase_nama"');
    expect(html).toContain('name="sumber"');
    expect(html).not.toContain("Kebutuhan seluruh lahan aktif");
    await expect(ubah(P, "tidak-ada")).rejects.toBe(TIDAK_ADA);
  });
});
