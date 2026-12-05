/**
 * Lengkapi data (rancangan Tahap 3 §6, §7.2; keputusan kritik cocok S-10, ux W-3, W-4, S-10).
 *
 * Murni: satu DataHitung sintetis memicu L-1..L-30 sekaligus, dihitung `hitungInti` mode Sawala, lalu diproyeksikan.
 * Tiga ruas mesin yang sulit dibuat lewat data kecil (L-7 bila tidak muncul alami, L-8 sisa persiapan, L-12 saldo
 * piutang negatif) ditimpa langsung di salinan hasil: proyektor hanya membaca ruas itu.
 * Satu uji memakai basis data uji: banyaknya saringan SQL `belum_lengkap` = SR-10 `nilai` = |L-1 ∪ L-2 ∪ L-3 ∪ L-4|.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import {
  hitungInti,
  type AnggaranPosHitung,
  type DataHitung,
  type HasilHitungInti,
  type HutangHitung,
  type TransaksiHitung,
} from "@/inti/hitung";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { potongLengkapi, KODE_LENGKAPI_INFO } from "@/inti/tampil/dashboard/lengkapi";
import { potongDashboard, type HasilDashboard } from "@/inti/tampil/dashboard/potong";
import { JANGKAR_DASHBOARD } from "@/inti/tampil/dashboard/nama";
import type { BarisEntriMuat, DtoLengkapi, KodeButirLengkapi, KodeLengkapi, MasukanDashboard, Penonton } from "@/inti/tampil/dashboard/jenis";
import { daftarkanModul, type Modul } from "@/inti/kontrak/modul";
import { dataHitungUji, opsiUji, HARI_INI_ACUAN } from "../bantu/data-hitung";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const U = "/k/uji";
const PEMODAL: Penonton = {
  peran: "pemodal",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  usaha_id: "uji",
};
const SEMUA_SAKELAR = { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true };

function tx(o: Partial<TransaksiHitung> & { id: string }): TransaksiHitung {
  return {
    tanggal: "2026-11-20",
    no_bukti: `TR-${o.id}`,
    sub_kategori_id: "sSap",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: "s1",
    tahun_usaha_id: "th1",
    uraian: `Uraian ${o.id}`,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: 1000,
    status: "lunas",
    dibayar_ke: null,
    sumber_dana: "kas_pemodal",
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}

function hutang(o: Partial<HutangHitung> & { id: string }): HutangHitung {
  return {
    tanggal: "2026-11-01",
    pihak: `Pihak ${o.id}`,
    uraian: null,
    jumlah_awal: 100,
    jatuh_tempo: null,
    terkait: "lainnya",
    tahun_usaha_id: "th1",
    unit_id: null,
    transaksi_asal_id: null,
    ...o,
  };
}

function pos(o: Partial<AnggaranPosHitung> & { id: string }): AnggaranPosHitung {
  return {
    kelompok: null,
    uraian: `Pos ${o.id}`,
    satuan_id: null,
    harga_satuan: null,
    cara_kuantitas: "lumpsum",
    kebutuhan_per_1000: null,
    cara_pembulatan: "bulat_total",
    kuantitas_total: null,
    jumlah: null,
    sub_kategori_id: "sSap",
    siklus_id: "s1",
    urutan: 1,
    ...o,
  };
}

/** Data yang memicu setiap butir Lengkapi. */
function dataLengkap(): DataHitung {
  const dasar = dataHitungUji();
  return dataHitungUji({
    pengaturan: { ...dasar.pengaturan, siklus_berjalan_id: null, jatah_pribadi_per_minggu: null },
    unit: [
      { id: "u1", kode: "L1", nama: null, kepemilikan: null, ukuran: null, aktif: true, urutan: 1 },
      { id: "u2", kode: "L2", nama: null, kepemilikan: null, ukuran: 1000, aktif: false, urutan: 2 },
    ],
    siklus: [
      ...dasar.siklus,
      { ...dasar.siklus[0], id: "s2", nama: "Musim 2", tanggal_buka: null, urutan: 2 },
    ],
    kategori: [
      { id: "kSap", nama: "Saprodi", peran: "saprodi", urutan: 1, aktif: true },
      { id: "kSewa", nama: "Sewa", peran: "sewa", urutan: 2, aktif: true },
      { id: "kUmum", nama: "Operasional", peran: null, urutan: 3, aktif: true },
      { id: "kKas", nama: "Kasbon Pengelola", peran: "kasbon_pengelola", urutan: 4, aktif: true },
    ],
    sub_kategori: [
      { id: "sSap", kategori_id: "kSap", nama: "Pupuk", jenis: "biaya_usahatani", urutan: 1, aktif: true },
      { id: "sSewa", kategori_id: "kSewa", nama: "Sewa Lahan", jenis: "biaya_usahatani", urutan: 1, aktif: true },
      { id: "sUmum", kategori_id: "kUmum", nama: "Listrik", jenis: "biaya_umum", urutan: 1, aktif: true },
      { id: "sKas", kategori_id: "kKas", nama: "Pribadi", jenis: "piutang_pengelola", urutan: 1, aktif: true },
    ],
    satuan: [
      { id: "kg", nama: "kg", tanda_hok: false, urutan: 1, aktif: true },
      { id: "karung", nama: "karung", tanda_hok: false, urutan: 2, aktif: true },
    ],
    bahan: [
      { id: "b1", nama: "Urea", satuan_pakai_id: "kg", kemasan_beli_id: "karung", isi_per_kemasan: null, batas_menipis: null, stok_awal: 0, urutan: 1, aktif: true },
      { id: "b2", nama: "Kapur", satuan_pakai_id: "kg", kemasan_beli_id: "karung", isi_per_kemasan: null, batas_menipis: null, stok_awal: 0, urutan: 2, aktif: false },
    ],
    transaksi: [
      tx({ id: "t1", jumlah: null }),
      tx({ id: "t2", sub_kategori_id: null }),
      tx({ id: "t3", lingkup_unit: "belum" }),
      tx({ id: "t4", kuantitas: 2, satuan_id: null }),
      tx({ id: "t5", siklus_id: null }),
      tx({ id: "t6", sub_kategori_id: "sSewa", siklus_id: null, tahun_usaha_id: null }),
      tx({ id: "t7", sub_kategori_id: "sUmum", siklus_id: null, tanggal: "2026-11-25" }),
      tx({ id: "t8", bahan_id: "b1", satuan_beli: "kemasan", kuantitas: 1, satuan_id: "karung", jumlah: 100000 }),
      tx({ id: "t9", bahan_id: "b1", satuan_beli: null, kuantitas: 1, satuan_id: "kg", jumlah: 5000 }),
      tx({ id: "t10", status: "cicilan_hutang", hutang_id: "h1", jumlah: null }),
      tx({ id: "t11", status: "cicilan_hutang", hutang_id: "h2", jumlah: 300 }),
    ],
    dana_operasional: [{ id: "do1", tanggal: "2026-11-18", jumlah: 500000, uraian: null }],
    hutang: [
      hutang({ id: "h1" }),
      hutang({ id: "h2", jatuh_tempo: "2027-02-01" }),
      hutang({ id: "h3", terkait: "sewa", tahun_usaha_id: null, unit_id: null, jatuh_tempo: "2026-12-20", pihak: "Pemilik Lahan" }),
    ],
    aset: [{ id: "a1", nama: "Pompa", umur_tahun: null }],
    penjualan: [{ id: "p1", tanggal: "2026-11-28", unit_id: "u1", siklus_id: "s1", berat_kg: null, harga_per_kg: 5000, potongan_per_kg: 0 }],
    kegiatan: [
      { id: "g1", tanggal: "2026-11-27", unit_id: "u1", jenis_kegiatan_id: null, uraian: "Pupuk susulan", jumlah_pekerja: 1, pekerja_harian: true, porsi_hok: 1, status: "selesai", kondisi: null },
    ],
    pemakaian_bahan: [{ id: "pb1", kegiatan_id: "g1", bahan_id: "b1", jumlah: null }],
    anggaran_pos: [
      pos({ id: "pos1" }),
      pos({ id: "pos2", cara_kuantitas: "per_unit", harga_satuan: 1000, satuan_id: "kg", urutan: 2 }),
      pos({ id: "pos3", jumlah: 50000, urutan: 3 }),
    ],
    anggaran_pos_unit: [{ id: "pu1", pos_id: "pos2", unit_id: "u1", kuantitas: null }],
    masukan_modul: { keikutsertaan: null, unit_belum_mulai: ["u1"] },
  });
}

const MASUKAN: MasukanDashboard = {
  dp_tanpa_hutang: { banyak: 4, contoh: [{ id: "dp1", no_bukti: "TR-DP1", tanggal: "2026-11-10" }] },
  aset_kosong: { banyak: 1, contoh: [{ id: "ak1", no_bukti: "TR-AK1", tanggal: "2026-11-11" }] },
};

let data: DataHitung;
let inti: HasilHitungInti;
let hasil: HasilDashboard;
let l: DtoLengkapi;

beforeAll(() => {
  data = dataLengkap();
  const asli = hitungInti(data, opsiUji());
  const tak = asli.laba.tak_terbebankan;
  inti = {
    ...asli,
    laba: {
      ...asli.laba,
      tak_terbebankan: {
        ...tak,
        // L-7: dipakai yang alami bila ada; bila tidak, ditimpa dengan t7.
        biaya_umum_tanpa_tujuan: tak.biaya_umum_tanpa_tujuan.length ? tak.biaya_umum_tanpa_tujuan : ["t7"],
        sisa_persiapan: [{ unit_id: "u1", siklus_persiapan_id: "s2", jumlah: 25000 }],
      },
    },
    bagi_hasil: { ...asli.bagi_hasil, saldo_piutang_kini: -5000 },
  };
  hasil = { data, inti, modul: null };
  l = potongLengkapi(PEMODAL, hasil, MASUKAN, { batasContoh: 100 })!;
});

const butir = (kode: KodeButirLengkapi) => l.butir.find((b) => b.kode === kode);

type Harap = { banyak: number; ids?: string[]; href?: Record<string, string | null>; semua?: string | null; catatan?: RegExp };

const HARAP: Record<KodeLengkapi, Harap> = {
  "L-1": { banyak: 2, ids: ["t1", "t10"], href: { t1: `${U}/catatan/belanja/t1`, t10: `${U}/buku/hutang/h1` }, semua: `${U}/buku/transaksi?cepat=belum_lengkap&dari=` },
  "L-2": { banyak: 1, ids: ["t2"], semua: `${U}/buku/transaksi?cepat=tanpa_sub&dari=` },
  "L-3": { banyak: 1, ids: ["t3"], semua: `${U}/buku/transaksi?lahan=belum&dari=` },
  "L-4": { banyak: 1, ids: ["t4"], href: { t4: `${U}/catatan/belanja/t4` }, semua: null },
  "L-5": { banyak: 1, ids: ["t5"] },
  "L-6": { banyak: 2, ids: ["t6", "h3"], href: { t6: `${U}/catatan/belanja/t6`, h3: `${U}/buku/hutang/h3` } },
  "L-7": { banyak: 1, ids: ["t7"], href: { t7: `${U}/pengaturan/musim` }, semua: `${U}/pengaturan/musim` },
  "L-8": { banyak: 1, href: { "persiapan:s2:u1": `${U}/pengaturan/musim` }, catatan: /tutup buku/ },
  "L-9": { banyak: 4, ids: ["dp1"], semua: `${U}/buku/transaksi?cepat=dp_tanpa_hutang&dari=` },
  "L-10": { banyak: 1, ids: ["ak1"], href: { ak1: `${U}/catatan/belanja/ak1` }, semua: `${U}/buku/aset#belum-terkait` },
  "L-11": { banyak: 1, ids: ["h2"], href: { h2: `${U}/buku/hutang/h2` } },
  "L-12": { banyak: 1, ids: [], semua: `${U}/buku/transaksi?kategori=kKas&dari=` },
  "L-13": { banyak: 1, ids: ["h1"] },
  "L-14": { banyak: 1, ids: ["h3"] },
  "L-15": { banyak: 1, ids: ["b1"], href: { b1: `${U}/pengaturan/daftar/bahan#baris-b1` } },
  "L-16": { banyak: 1, ids: ["b2"], href: { b2: `${U}/pengaturan/daftar/bahan?nonaktif=1#baris-b2` } },
  "L-17": { banyak: 1, ids: ["pb1"], href: { pb1: `${U}/catatan/kegiatan/g1` } },
  "L-18": { banyak: 1, ids: ["t9"] },
  "L-19": {
    banyak: 2,
    ids: ["pos1", "pos2"],
    href: { pos1: `${U}/pengaturan/anggaran?musim=s1#pos-pos1`, pos2: `${U}/pengaturan/anggaran?musim=s1#pos-pos2` },
    semua: `${U}/pengaturan/anggaran`,
    catatan: /^Diisi di Pengaturan › Anggaran$/,
  },
  "L-20": { banyak: 1, ids: ["pos2"], href: { pos2: `${U}/pengaturan/anggaran?musim=s1#pos-pos2` }, semua: `${U}/pengaturan/anggaran` },
  "L-21": { banyak: 1, ids: [], semua: `${U}/pengaturan/parameter` },
  "L-22": { banyak: 1, ids: [], semua: `${U}/pengaturan/parameter` },
  "L-23": { banyak: 1, ids: ["u1"], href: { u1: `${U}/pengaturan/lahan#baris-u1` } },
  "L-24": { banyak: 2, ids: ["u1", "u2"], href: { u2: `${U}/pengaturan/lahan?nonaktif=1#baris-u2` } },
  "L-25": { banyak: 1, ids: ["s2"], href: { s2: `${U}/pengaturan/musim` } },
  "L-26": { banyak: 1, ids: ["a1"], href: { a1: `${U}/buku/aset#aset-a1` }, semua: `${U}/buku/aset`, catatan: /Buku › Aset$/ },
  "L-27": { banyak: 1, ids: ["a1"], href: { a1: `${U}/buku/aset#aset-a1` }, semua: `${U}/buku/aset`, catatan: /Buku › Aset$/ },
  "L-28": { banyak: 1, ids: ["p1"], href: { p1: `${U}/catatan/penjualan/p1` } },
  "L-29": { banyak: 1, ids: ["g1"], href: { g1: `${U}/catatan/kegiatan/g1` } },
  // Tahap 5 §6.3 (slice D): halaman Lahan dengan jangkar per lahan.
  "L-30": { banyak: 1, ids: ["u1"], href: { u1: `${U}/lahan#lahan-u1` }, semua: `${U}/lahan`, catatan: /^Isi tanggal tanam di halaman Lahan$/ },
};

describe("potongLengkapi: satu kasus per kode", () => {
  it.each(Object.entries(HARAP) as [KodeLengkapi, Harap][])("%s", (kode, h) => {
    const b = butir(kode);
    expect(b, kode).toBeDefined();
    expect(b!.banyak).toBe(h.banyak);
    expect(b!.tingkat).toBe(KODE_LENGKAPI_INFO.includes(kode) ? "info" : "lengkapi");
    expect(b!.judul.length).toBeGreaterThan(0);
    if (h.ids) expect(b!.contoh.map((c) => c.id)).toEqual(h.ids);
    for (const [id, href] of Object.entries(h.href ?? {})) expect(b!.contoh.find((c) => c.id === id)?.href, `${kode} ${id}`).toBe(href);
    if (h.semua !== undefined) expect(b!.href_semua).toBe(h.semua);
    if (h.catatan) expect(b!.catatan ?? "").toMatch(h.catatan);
    for (const c of b!.contoh) {
      expect(c.label.length, `${kode} ${c.id} label`).toBeGreaterThan(0);
      expect(c.alasan.length, `${kode} ${c.id} alasan`).toBeGreaterThan(0);
    }
  });

  it("label transaksi = no_bukti · tanggal · uraian; L-11 menyebut kelebihan bayar", () => {
    expect(butir("L-2")!.contoh[0].label).toBe("TR-t2 · 20 Nov 2026 · Uraian t2");
    expect(butir("L-11")!.contoh[0].alasan).toMatch(/^kelebihan bayar /);
  });

  it("urutan: tingkat lengkapi dulu, lalu nomor kode (L-10 sesudah L-9); butir kosong tidak dikirim", () => {
    const kode = l.butir.map((b) => b.kode);
    const info_ = (k: KodeButirLengkapi) => (KODE_LENGKAPI_INFO as readonly string[]).includes(k);
    const lengkapi = kode.filter((k) => !info_(k));
    const info = kode.filter(info_);
    expect(kode).toEqual([...lengkapi, ...info]);
    const nomor = (k: string) => Number(k.slice(2));
    expect(lengkapi.map(nomor)).toEqual([...lengkapi.map(nomor)].sort((a, b) => a - b));
    expect(info).toEqual(["L-10", "L-13", "L-16", "L-20"]);
    expect(l.butir.every((b) => b.banyak > 0)).toBe(true);
    // Kebun tanpa masalah: tidak ada butir sama sekali.
    const bersih = dataHitungUji();
    const kosong = potongLengkapi(PEMODAL, { data: bersih, inti: hitungInti(bersih, opsiUji()), modul: null }, {}, { batasContoh: 3 })!;
    expect(kosong.butir).toEqual([]);
    expect(kosong.banyak_lengkapi).toBe(0);
  });

  it("banyak_lengkapi dan banyak_info = Σ banyak per tingkat", () => {
    const jumlah = (t: string) => l.butir.filter((b) => b.tingkat === t).reduce((x, b) => x + b.banyak, 0);
    expect(l.banyak_lengkapi).toBe(jumlah("lengkapi"));
    expect(l.banyak_info).toBe(jumlah("info"));
    expect(l.banyak_info).toBe(1 + 1 + 1 + 1);
  });

  it("batasContoh hanya membatasi contoh, banyak tetap penuh", () => {
    for (const batas of [0, 1, 3]) {
      const x = potongLengkapi(PEMODAL, hasil, MASUKAN, { batasContoh: batas })!;
      expect(x.butir.map((b) => b.kode)).toEqual(l.butir.map((b) => b.kode));
      for (const b of x.butir) {
        expect(b.contoh.length).toBeLessThanOrEqual(batas);
        expect(b.banyak).toBe(butir(b.kode)!.banyak);
      }
    }
    // Di dashboard: tiga contoh per butir.
    const dto = potongDashboard(PEMODAL, hasil, HARI_INI_ACUAN, MASUKAN);
    expect(dto.lengkapi!.butir.every((b) => b.contoh.length <= 3)).toBe(true);
    expect(dto.lengkapi!.butir.find((b) => b.kode === "L-24")!.contoh.length).toBe(2);
  });

  it("Pengelola mendapat null, apa pun sakelarnya", () => {
    for (const sakelar of [SEMUA_SAKELAR, PEMODAL.sakelar]) {
      const p: Penonton = { peran: "pengelola", sakelar, usaha_id: "uji" };
      expect(potongLengkapi(p, hasil, MASUKAN, { batasContoh: 3 })).toBeNull();
      expect(potongDashboard(p, hasil, HARI_INI_ACUAN, MASUKAN).lengkapi).toBeNull();
    }
  });
});

describe("invarian Lengkapi (mode Sawala; cocok S-10)", () => {
  const sr = (k: string) => inti.sorotan.sorotan.find((s) => s.kode === k)!;

  it("SR-10 nilai = |L-1 ∪ L-2 ∪ L-3 ∪ L-4| (unik per transaksi)", () => {
    const ids = new Set((["L-1", "L-2", "L-3", "L-4"] as const).flatMap((k) => butir(k)?.contoh.map((c) => c.id) ?? []));
    expect(ids.size).toBe(sr("SR-10").nilai);
    expect(new Set(sr("SR-10").rincian)).toEqual(ids);
    expect(ids.size).toBe(5);
  });

  it("SR-7 nilai = |L-30|; SR-5 pos_belum_diketahui = |L-19|", () => {
    expect(butir("L-30")!.banyak).toBe(sr("SR-7").nilai);
    expect(butir("L-19")!.banyak).toBe(sr("SR-5").hitungan.pos_belum_diketahui);
  });
});

describe("sasaran ketuk (ux S-10, D-25)", () => {
  const akar = join(process.cwd(), "src", "app", "k", "[usahaId]");
  const rute: string[] = [];
  const jelajah = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) jelajah(p);
      else if (n === "page.tsx") rute.push("/" + relative(akar, d).split(sep).filter(Boolean).join("/"));
    }
  };
  const cocokRute = (jalur: string) => {
    const seg = jalur.split("/").filter(Boolean);
    return rute.some((r) => {
      const rs = r.split("/").filter(Boolean);
      return rs.length === seg.length && rs.every((x, i) => (/^\[.+\]$/.test(x) ? true : x === seg[i]));
    });
  };
  const kumpulkanHref = (x: unknown, keluar: string[] = []): string[] => {
    if (Array.isArray(x)) for (const v of x) kumpulkanHref(v, keluar);
    else if (x && typeof x === "object") {
      for (const [k, v] of Object.entries(x)) {
        if ((k === "href" || k === "href_semua") && typeof v === "string") keluar.push(v);
        else kumpulkanHref(v, keluar);
      }
    }
    return keluar;
  };

  it("setiap href DTO (Lengkapi dan seluruh dashboard) menuju page.tsx nyata, memuat dari= untuk Buku, tanpa /lengkapi", () => {
    jelajah(akar);
    expect(rute.length).toBeGreaterThan(10);
    const entri: BarisEntriMuat = {
      id: "t2",
      no_bukti: "TR-t2",
      tanggal: "2026-11-20",
      uraian: null,
      dibayar_ke: null,
      jumlah: 1000,
      kuantitas: null,
      harga_satuan: null,
      sub_kategori_id: null,
      lingkup_unit: "umum",
      satuan_id: null,
      sumber_dana: "kas_pemodal",
      diperiksa_pada: null,
      nama_pembuat: "Pengelola Uji",
    };
    const dto = potongDashboard(PEMODAL, hasil, HARI_INI_ACUAN, { ...MASUKAN, entri: { baris: [entri], banyak: 1, total: 1000 } });
    const semua = [...kumpulkanHref(dto), ...kumpulkanHref(l)];
    expect(semua.length).toBeGreaterThan(40);
    for (const h of semua) {
      expect(h, h).not.toMatch(/\/lengkapi(\b|$)/);
      if (h.startsWith("#")) {
        expect(JANGKAR_DASHBOARD as readonly string[], h).toContain(h.slice(1));
        continue;
      }
      expect(h.startsWith(`${U}/`), h).toBe(true);
      if (/\/buku\/(transaksi|kegiatan)/.test(h)) expect(h, h).toMatch(/[?&]dari=/);
      const jalur = h.slice(U.length).split(/[?#]/)[0];
      expect(cocokRute(jalur), `rute ${jalur}`).toBe(true);
      // Jangkar yang dikenal: baris Pengaturan, pos anggaran (Tahap 4), kartu aset dan panel belum terkait (Tahap 4).
      const jangkar = h.split("#")[1];
      // Tahap 5: kartu lahan di halaman Lahan (`lahan-{id}`, L-30).
      if (jangkar != null) expect(jangkar, h).toMatch(/^(baris-|pos-|aset-|belum-terkait$|lahan-)/);
    }
    // KD dalam keadaan CEK dan SR-7 tanpa musim berjalan ikut tercakup.
    expect(dto.kontrol!.some((k) => k.status === "cek" && k.href != null)).toBe(true);
    expect(dto.sorotan.find((s) => s.kode === "SR-1")!.href).toBe(`${U}/buku/hutang/h3`);
  });
});

describe("kembaran SQL `belum_lengkap` (basis data uji)", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  beforeAll(async () => {
    u = await dbUji();
  });
  afterAll(() => u?.tutup());

  it("daftarTransaksiTerlihat({ belum_lengkap }).banyak = SR-10 nilai = |L-1 ∪ L-2 ∪ L-3 ∪ L-4| (Pemodal)", async () => {
    const k = await siapkanKebunKosong(u.db);
    const P = k.kxPemodal;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as { id: string }).id;
    const kat = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
    const sub = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: kat, jenis: "biaya_usahatani" });
    const kg = await b(S.satuan, { nama: "kg" });
    const th = await b(S.tahun_usaha, { nama: "2026", mulai: "2026-01-01", akhir: "2026-12-31" });
    const musim = await b(S.siklus, { nama: "MT1", tahun_usaha_id: th, status: "terbuka", tanggal_buka: "2026-09-01" });
    const t = (n: number, isi: Record<string, unknown>) =>
      A.buat(P, "catat_kas_pemodal", S.transaksi, {
        tanggal: "2026-11-20",
        no_bukti: `TR-SQL-${n}`,
        sumber_dana: "kas_pemodal",
        status: "lunas",
        sub_kategori_id: sub,
        lingkup_unit: "umum",
        siklus_id: musim,
        jumlah: 1000,
        ...isi,
      } as never);
    await t(1, { jumlah: null });
    await t(2, { jumlah: null, kuantitas: 2, harga_satuan: 500, satuan_id: kg }); // diketahui lewat TX-1: lengkap
    await t(3, { sub_kategori_id: null });
    await t(4, { lingkup_unit: "belum" });
    await t(5, { kuantitas: 3 }); // tanpa satuan
    await t(6, { jumlah: null, sub_kategori_id: null }); // dua alasan, satu baris
    await t(7, {}); // lengkap
    const hari = "2026-12-03";
    const hasilDb = await A.hitungUsaha(P, { hariIni: hari });
    const sql = await A.daftarTransaksiTerlihat(P, { belum_lengkap: true, per_halaman: 500 });
    const sr10 = hasilDb.inti.sorotan.sorotan.find((s) => s.kode === "SR-10")!;
    const lk = potongLengkapi({ ...PEMODAL, usaha_id: k.usaha }, hasilDb, {}, { batasContoh: 100 })!;
    const ids = new Set(lk.butir.filter((x) => ["L-1", "L-2", "L-3", "L-4"].includes(x.kode)).flatMap((x) => x.contoh.map((c) => c.id)));
    expect(sql.banyak).toBe(5);
    expect(sr10.nilai).toBe(sql.banyak);
    expect(ids.size).toBe(sql.banyak);
    expect(new Set(sql.baris.map((x) => x.id))).toEqual(ids);
  });
});

describe("butir Lengkapi milik modul (rancangan Tahap 5 §5.4, slice D)", () => {
  const KODE = "uji_lengkapi_modul";
  const contoh = (i: number) => ({ id: `m${i}`, label: `Contoh ${i}`, alasan: "alasan modul", href: `${U}/lahan` });
  beforeAll(() => {
    daftarkanModul({
      kode: KODE,
      nama: "Modul uji",
      istilah: {} as Modul["istilah"],
      tabel: [],
      isiAwal: [],
      daftarPilihan: [],
      layar: {
        atributKegiatan: [],
        tanggalTanamPerUnit: () => ({}),
        panelHariIni: () => null,
        lengkapi: (m, dasar) => {
          expect(dasar).toBe(U);
          expect(m.data_modul).toEqual({ penanda: 1 });
          return [
            { kode: "L-32", tingkat: "lengkapi", judul: "Judul modul 32", banyak: 5, contoh: [1, 2, 3, 4, 5].map(contoh), href_semua: null, catatan: null },
            { kode: "L-31", tingkat: "info", judul: "Judul modul 31", banyak: 1, contoh: [contoh(9)], href_semua: null, catatan: "c" },
            { kode: "bukan-kode", tingkat: "lengkapi", judul: "dilewati", banyak: 1, contoh: [], href_semua: null, catatan: null },
          ];
        },
      },
    });
    daftarkanModul({
      kode: `${KODE}_gagal`,
      nama: "Modul gagal",
      istilah: {} as Modul["istilah"],
      tabel: [],
      isiAwal: [],
      daftarPilihan: [],
      layar: {
        atributKegiatan: [],
        tanggalTanamPerUnit: () => ({}),
        panelHariIni: () => null,
        lengkapi: () => {
          throw new Error("rusak");
        },
      },
    });
  });

  it("ditambahkan sesudah butir inti, judul/tingkat dari modul, contoh dipotong batasContoh; kode asing dilewati", () => {
    const x = potongLengkapi(PEMODAL, { ...hasil, data_modul: { penanda: 1 } }, MASUKAN, { batasContoh: 3, modul: KODE })!;
    const b32 = x.butir.find((b) => b.kode === "L-32")!;
    expect(b32).toMatchObject({ judul: "Judul modul 32", tingkat: "lengkapi", banyak: 5 });
    expect(b32.contoh.map((c) => c.id)).toEqual(["m1", "m2", "m3"]);
    const lengkapi = x.butir.filter((b) => b.tingkat === "lengkapi").map((b) => b.kode);
    expect(lengkapi.indexOf("L-32")).toBe(lengkapi.indexOf("L-30") + 1);
    expect(x.butir.find((b) => b.kode === "L-31")!.tingkat).toBe("info");
    expect(x.butir.some((b) => (b.kode as string) === "bukan-kode")).toBe(false);
    expect(x.banyak_lengkapi).toBe(l.banyak_lengkapi + 5);
    expect(x.banyak_info).toBe(l.banyak_info + 1);
  });

  it("tanpa opsi modul, atau kait melempar: hanya butir inti", () => {
    expect(potongLengkapi(PEMODAL, hasil, MASUKAN, { batasContoh: 100 })).toEqual(l);
    expect(potongLengkapi(PEMODAL, hasil, MASUKAN, { batasContoh: 100, modul: `${KODE}_gagal` })).toEqual(l);
  });
});
