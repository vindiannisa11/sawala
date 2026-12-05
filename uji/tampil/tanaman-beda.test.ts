/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji diferensial layar Modul Tanaman (rancangan Tahap 5 §8.5; catatan-akses §6.2; keputusan kritik bocor W-3, S-1).
 *
 * Mutasi (j)-(n), (p), (q) adalah suntingan murni `DataHitung`/`DataTanaman` atas kebun kecil `kebunKelayakan` (angka
 * sintetis). Potret tiap penonton memuat semua DTO Tanaman (Lahan, Kartu lahan setiap lahan, Kelayakan, Timeline, Jadwal,
 * kartu Proyeksi Dashboard) dan panel Hari ini modul, dipecah per ruas tingkat atas. Sesudah tiap mutasi, DTO penonton
 * hanya boleh berubah di daftar izinnya; kontrol positif: DTO Pemodal dan hasil mesin MEMANG berubah.
 *
 * Penonton: Operasional saja (tanpa dan dengan `izin_ubah_timeline`), T, L, N, N+L.
 *
 * (o) adalah jalan perintah sungguhan (basis data): Pengelola bersakelar `izin_ubah_timeline` mengubah dosis timeline
 * lewat `simpanBarisTimeline`; anggaran, perkiraan biaya, dan kebutuhan dana mesin tetap sama, juga bagi Pemodal
 * (D-14 sekali jalan; catatan-akses D-1).
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { boleh, type SakelarAkses } from "@/inti/akses/izin";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungIntiDariKonteks,
  susunTutupBuku,
  tulisAngkaTutupBuku,
  type BahanHitung,
  type DataHitung,
  type Id,
  type SatuanHitung,
  type Tanggal,
} from "@/inti/hitung";
import type { Penonton, SakelarLihat } from "@/inti/tampil/dashboard/jenis";
import type { FaseTanamHitung, JenisKerjaHitung, TimelineHitung } from "@/modul/tanaman/hitung";
import { masukanIntiTanaman } from "@/modul/tanaman/hitung";
import { panelHariIni } from "@/modul/tanaman/layar/hari-ini";
import { potongLahan } from "@/modul/tanaman/tampil/lahan";
import { potongKartuLahan } from "@/modul/tanaman/tampil/kartu";
import { potongKelayakan, potongKartuProyeksi } from "@/modul/tanaman/tampil/kelayakan";
import { potongTimeline, susunOpsiTimeline, type TemplatSumber } from "@/modul/tanaman/tampil/timeline";
import { potongJadwal } from "@/modul/tanaman/tampil/jadwal";
import type { BolehTanaman, MasukanTanaman } from "@/modul/tanaman/tampil/jenis";
import { simpanBarisTimeline } from "@/modul/tanaman/catat/timeline";
import * as T from "@/modul/tanaman/skema";
import { kebunKelayakan, jalankanKebun, trUji, diLahan, tanamUji, siklusUji, type KebunUji } from "../bantu/data-kelayakan";
import { HARI_INI_ACUAN } from "../bantu/data-hitung";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

vi.mock("server-only", () => ({}));

const HARI: Tanggal = HARI_INI_ACUAN; // 2026-12-02; lahan A ditanam 2026-11-20

// ---------------------------------------------------------------------------
// Data (angka sintetis)
// ---------------------------------------------------------------------------

const SATUAN: SatuanHitung[] = [
  { id: "sat-kg", nama: "Sat-1", tanda_hok: false, urutan: 1, aktif: true },
  { id: "sat-sak", nama: "Sat-2", tanda_hok: false, urutan: 2, aktif: true },
];
const bahan = (id: string, o: Partial<BahanHitung> = {}): BahanHitung => ({
  id,
  nama: `Bahan-${id}`,
  satuan_pakai_id: "sat-kg",
  kemasan_beli_id: null,
  isi_per_kemasan: null,
  batas_menipis: null,
  stok_awal: 0,
  urutan: 1,
  aktif: true,
  ...o,
});
const fase = (id: string, nama: string, hst: number | null, urutan: number, o: Partial<FaseTanamHitung> = {}): FaseTanamHitung => ({
  id,
  siklus_id: "s1",
  nama,
  hst_mulai: hst,
  tanda_panen: false,
  tanda_rambut: false,
  urutan,
  ...o,
});
const JENIS_KERJA: JenisKerjaHitung[] = [
  { id: "j1", nama: "Kerja-1", cara_hok: "per_tangki", tangki_per_orang_per_hok: null, tangki_per_1000: 2, hok_per_1000: null, urutan: 1, aktif: true },
];
const baris = (id: string, urutan: number, hst: number | null, o: Partial<TimelineHitung> = {}): TimelineHitung => ({
  id,
  siklus_id: "s1",
  urutan,
  hst,
  fase_id: null,
  kegiatan: `Kegiatan-${id}`,
  bahan_id: null,
  dosis_per_1000: null,
  satuan_dosis: "pakai",
  tangki_per_1000: null,
  jenis_kerja_id: null,
  ...o,
});

/** Kebun dasar: dua lahan aktif ikut s1 (A bertanggal), fase, satu jenis kerja, empat baris timeline. */
function kebun(ubah?: (x: KebunUji) => void): KebunUji {
  return kebunKelayakan((x) => {
    x.inti.satuan = structuredClone(SATUAN);
    x.inti.bahan = [bahan("b1", { kemasan_beli_id: "sat-sak", isi_per_kemasan: 50 }), bahan("b2", { urutan: 2 })];
    x.tanaman.fase_tanam = [fase("f1", "Fase-1", 0, 1), fase("f2", "Fase-2", 10, 2), fase("fp", "Fase-P", null, 3, { tanda_panen: true })];
    x.tanaman.jenis_kerja = structuredClone(JENIS_KERJA);
    x.tanaman.timeline = [
      baris("r1", 1, 5, { fase_id: "f1", bahan_id: "b1", dosis_per_1000: 2 }),
      baris("r2", 2, 15, { fase_id: "f2", bahan_id: "b1", dosis_per_1000: 3, jenis_kerja_id: "j1" }),
      baris("r3", 3, 20, { fase_id: "f2", bahan_id: "b2" }),
      baris("r4", 4, 40, { fase_id: "f2" }),
    ];
    ubah?.(x);
  });
}

/** Hitung ulang masukan modul inti sesudah suntingan langsung `DataTanaman` (seperti `kebunKelayakan`). */
function segarkan(x: KebunUji): KebunUji {
  x.inti.masukan_modul = masukanIntiTanaman(x.tanaman, x.inti);
  return x;
}

/** Tutup buku sebuah musim (pola `laporan-beda.test.ts`): angka dari mesin, status ditutup. */
function tutup(d: DataHitung, siklus_id: Id, tanggal: Tanggal): DataHitung {
  const k = buatKonteksHitung(d, { hariIni: tanggal, setia: false });
  const r = susunTutupBuku(k, hitungIntiDariKonteks(k), siklus_id, tanggal);
  if (!r.boleh) throw new Error(`tutup buku ${siklus_id} ditolak: ${r.alasan}`);
  const angka = bacaAngkaTutupBuku(tulisAngkaTutupBuku(r.angka));
  return {
    ...d,
    siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "ditutup", tanggal_tutup: tanggal } : s)),
    tutup_buku: [...d.tutup_buku, { id: `tb-${siklus_id}`, siklus_id, tanggal_tutup: tanggal, angka, transaksi_dicakup: r.transaksi_dicakup }],
  };
}

// ---------------------------------------------------------------------------
// Penonton dan potret
// ---------------------------------------------------------------------------

const sakelar = (t: boolean, l: boolean, n: boolean): SakelarLihat => ({ lihat_semua_transaksi: t, lihat_laba_bagi_hasil: l, lihat_neraca_anggaran: n });
type NamaPenonton = "operasional_saja" | "operasional_izin" | "T" | "L" | "N" | "NL";
const PENONTON: Record<NamaPenonton | "pemodal", { p: Penonton; izin: boolean }> = {
  pemodal: { p: { peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: "u1" }, izin: false },
  operasional_saja: { p: { peran: "pengelola", sakelar: sakelar(false, false, false), usaha_id: "u1" }, izin: false },
  operasional_izin: { p: { peran: "pengelola", sakelar: sakelar(false, false, false), usaha_id: "u1" }, izin: true },
  T: { p: { peran: "pengelola", sakelar: sakelar(true, false, false), usaha_id: "u1" }, izin: false },
  L: { p: { peran: "pengelola", sakelar: sakelar(false, true, false), usaha_id: "u1" }, izin: false },
  N: { p: { peran: "pengelola", sakelar: sakelar(false, false, true), usaha_id: "u1" }, izin: false },
  NL: { p: { peran: "pengelola", sakelar: sakelar(false, true, true), usaha_id: "u1" }, izin: false },
};
const NAMA: NamaPenonton[] = ["operasional_saja", "operasional_izin", "T", "L", "N", "NL"];

/** `BolehTanaman` seperti `bolehTanamanKx`: dari `boleh()` inti. */
function bolehDari(p: Penonton, izinTimeline: boolean): BolehTanaman {
  const s: SakelarAkses = { izin_catat_kas_pemodal: false, izin_catat_penjualan: false, izin_ubah_timeline: izinTimeline, ...p.sakelar };
  return {
    ubah_timeline: boleh(p.peran, s, "ubah_timeline"),
    catat_tanam: boleh(p.peran, s, "catat_tanam"),
    kelola_musim: boleh(p.peran, s, "kelola_musim"),
    catat_kegiatan: boleh(p.peran, s, "catat_kegiatan"),
    atur_usaha: boleh(p.peran, s, "atur_usaha"),
  };
}

const TEMPLAT: TemplatSumber[] = [
  { id: "tp1", nama: "Templat-1", keterangan: null, ada_parameter: true, fase: [{ nama: "Fase-1" }], baris: [{ fase_nama: "Fase-1", bahan_id: "b1" }] },
];

function pecah(awalan: string, dto: object | null, m: Map<string, string>) {
  if (dto == null) {
    m.set(awalan, "null");
    return;
  }
  for (const [kk, v] of Object.entries(dto)) m.set(`${awalan}.${kk}`, JSON.stringify(v));
}

type Potret = { mesin: string; bagian: Record<NamaPenonton | "pemodal", Map<string, string>> };

function potret(x: KebunUji): Potret {
  const j = jalankanKebun(x);
  const m: MasukanTanaman = { data: x.inti, inti: j.inti, modul: j.h, data_modul: x.tanaman, setia: false };
  const panel = panelHariIni({ hasil: j.h, data_modul: x.tanaman, data: x.inti } as any, HARI);
  const bagian = {} as Potret["bagian"];
  for (const [n, { p, izin }] of Object.entries(PENONTON) as [NamaPenonton | "pemodal", { p: Penonton; izin: boolean }][]) {
    const b = bolehDari(p, izin);
    const mm = new Map<string, string>();
    pecah("lahan", potongLahan(m, p, b, HARI, null), mm);
    for (const u of x.inti.unit) pecah(`kartu.${u.id}`, potongKartuLahan(m, p, b, HARI, u.id, null), mm);
    pecah("kelayakan", potongKelayakan(m, p, HARI), mm);
    const opsi = susunOpsiTimeline(m, b, HARI, null, TEMPLAT);
    pecah("timeline", potongTimeline(m, p, b, HARI, null, { opsi, sidik: "0123456789abcdef" }), mm);
    pecah("jadwal", potongJadwal(m, p, b, HARI), mm);
    mm.set("dashboard.proyeksi", JSON.stringify(potongKartuProyeksi(m, p, HARI)));
    mm.set("hari_ini.panel", JSON.stringify(panel));
    bagian[n] = mm;
  }
  return { mesin: JSON.stringify({ inti: j.inti, modul: j.h }), bagian };
}

function beda(a: Map<string, string>, b: Map<string, string>): string[] {
  const semua = new Set([...a.keys(), ...b.keys()]);
  return [...semua].filter((x) => a.get(x) !== b.get(x)).sort();
}

/** Izin berupa nama bagian persis, awalan berakhiran ".*", atau pola kartu "kartu.*.<ruas>". */
function cocokIzin(izin: readonly string[], bagian: string): boolean {
  return izin.some((i) => {
    if (i.startsWith("kartu.*.")) return /^kartu\.[^.]+\./.test(bagian) && bagian.replace(/^kartu\.[^.]+\./, "") === i.slice("kartu.*.".length);
    return i.endsWith(".*") ? bagian.startsWith(i.slice(0, -1)) : i === bagian;
  });
}

function periksa(nama: string, a: Potret, b: Potret, izin: Record<NamaPenonton, readonly string[]>, opsi: { mesin?: boolean } = {}) {
  if (opsi.mesin !== false) expect(b.mesin, `${nama}: kontrol positif mesin`).not.toBe(a.mesin);
  expect(beda(a.bagian.pemodal, b.bagian.pemodal).length, `${nama}: kontrol positif Pemodal`).toBeGreaterThan(0);
  const bocor: Record<string, string[]> = {};
  for (const n of NAMA) {
    const lebih = beda(a.bagian[n], b.bagian[n]).filter((x) => !cocokIzin(izin[n], x));
    if (lebih.length) bocor[n] = lebih;
  }
  expect(bocor, nama).toEqual({});
}

// ---------------------------------------------------------------------------
// Daftar izin
// ---------------------------------------------------------------------------

/** Bagian uang N: Lahan C/D/E/F, meter, impas, kartu G/PL-32/PL-33/F, Kelayakan KL dan PR, sensitivitas. */
const UANG_N = [
  "lahan.biaya",
  "lahan.rencana",
  "lahan.kelayakan",
  "lahan.meter",
  "lahan.impas",
  "kartu.*.kartu",
  "kartu.*.perkiraan",
  "kartu.*.per_musim",
  "kartu.*.kelayakan",
  "kelayakan.kelayakan",
  "kelayakan.proyeksi",
  "kelayakan.sensitivitas",
  /** Status masukan proyeksi (parameter.proyeksi, N). */
  "kelayakan.isi_kurang",
];
/** Bagian N∧L. */
const UANG_NL = ["kelayakan.rc_realisasi", "kelayakan.bagian", "kelayakan.balik_modal"];

const izinUang = (selalu: readonly string[] = []): Record<NamaPenonton, readonly string[]> => ({
  operasional_saja: selalu,
  operasional_izin: selalu,
  T: selalu,
  L: selalu,
  N: [...selalu, ...UANG_N],
  NL: [...selalu, ...UANG_N, ...UANG_NL],
});

// ---------------------------------------------------------------------------
// Uji
// ---------------------------------------------------------------------------

describe("diferensial DTO Tanaman per penonton (catatan-akses §6.2)", () => {
  const dasar = potret(kebun());

  it("(j) Kas Pemodal biaya usahatani di lahan B, sub tanpa bahan: hanya bagian uang N (dan N∧L) yang berubah", () => {
    const sesudah = potret(kebun((x) => x.inti.transaksi.push(trUji("tJ", { sub_kategori_id: "sTk", ...diLahan("B"), siklus_id: "s1", jumlah: 876_543 }))));
    periksa("(j)", dasar, sesudah, izinUang());
    // Operasional saja: urutan dan isi daftar lahan tidak bergeser (akses D-6).
    expect(sesudah.bagian.operasional_saja.get("lahan.pantau")).toBe(dasar.bagian.operasional_saja.get("lahan.pantau"));
  });

  it("(k) harga pos anggaran: bagian uang N berubah; timeline, jadwal, dan belanja tidak berubah bagi siapa pun", () => {
    const sesudah = potret(kebun((x) => (x.inti.anggaran_pos = x.inti.anggaran_pos.map((p) => (p.id === "pTk" ? { ...p, harga_satuan: 54_321 } : p)))));
    periksa("(k)", dasar, sesudah, izinUang());
    for (const n of ["pemodal", ...NAMA] as const) {
      for (const k of [...dasar.bagian[n].keys()].filter((x) => x.startsWith("timeline.") || x.startsWith("jadwal."))) {
        expect(sesudah.bagian[n].get(k), `${n} ${k}`).toBe(dasar.bagian[n].get(k));
      }
    }
  });

  it("(l) produktivitas acuan dan harga jual proyeksi diisi: hanya N (proyeksi, kelayakan per lahan, pesan L-31)", () => {
    const awal = potret(
      kebun((x) => {
        x.tanaman.parameter_tanam[0].produktivitas_acuan_ton_ha = null;
        x.tanaman.parameter_tanam[0].harga_jual_proyeksi_per_kg = null;
      }),
    );
    const sesudah = potret(
      kebun((x) => {
        x.tanaman.parameter_tanam[0].produktivitas_acuan_ton_ha = 13.579;
        x.tanaman.parameter_tanam[0].harga_jual_proyeksi_per_kg = 7351;
      }),
    );
    // Pesan L-31 mewarisi gerbang N (bocor S-1): berubah hanya bagi N; tetap bagi Operasional saja.
    periksa("(l)", awal, sesudah, { ...izinUang(), N: [...UANG_N, "lahan.pesan"], NL: [...UANG_N, ...UANG_NL, "lahan.pesan"] });
    expect(sesudah.bagian.operasional_saja.get("lahan.pesan")).toBe(awal.bagian.operasional_saja.get("lahan.pesan"));
    expect(sesudah.bagian.N.get("lahan.pesan")).not.toBe(awal.bagian.N.get("lahan.pesan"));
  });

  it("(m) tutup buku musim lalu yang rugi (saldo rugi dibawa): bagian dan balik modal hanya N∧L; N saja tetap null", () => {
    const denganS0 = (x: KebunUji) => {
      x.inti.siklus.push(siklusUji("s0", "produksi", -1, { tanggal_buka: "2026-09-01" }));
      x.inti.transaksi.push(trUji("tRugi", { sub_kategori_id: "sTk", ...diLahan("A"), siklus_id: "s0", jumlah: 500_000 }));
      // Penjualan kecil (syarat tutup buku) di bawah biaya: musim s0 rugi.
      x.inti.penjualan.push({ id: "pj0", tanggal: "2026-11-10", unit_id: "A", siklus_id: "s0", berat_kg: 10, harga_per_kg: 1000, potongan_per_kg: 0 });
    };
    const xa = kebun(denganS0);
    const xb = kebun(denganS0);
    xb.inti = tutup(xb.inti, "s0", "2026-11-15");
    const awal = potret(xa);
    const sesudah = potret(segarkan(xb));
    // Status musim di pemilih (selalu) ikut berubah bagi semua penonton.
    const pilihan = ["lahan.pilihan", "timeline.pilihan"];
    periksa("(m)", awal, sesudah, izinUang(pilihan));
    expect(sesudah.bagian.NL.get("kelayakan.bagian")).not.toBe(awal.bagian.NL.get("kelayakan.bagian"));
    for (const k of ["kelayakan.bagian", "kelayakan.balik_modal", "kelayakan.rc_realisasi"]) {
      expect(awal.bagian.N.get(k), `N ${k}`).toBe("null");
      expect(sesudah.bagian.N.get(k), `N ${k}`).toBe("null");
    }
    expect(JSON.parse(sesudah.bagian.N.get("kelayakan.proyeksi")!).saldo_rugi_ditutup).toBeNull();
    expect(JSON.parse(sesudah.bagian.NL.get("kelayakan.proyeksi")!).saldo_rugi_ditutup).toBeGreaterThan(0);
  });

  it("(n) penjualan musim berjalan: hanya N∧L (KL-6); N saja tidak melihat perubahan", () => {
    const sesudah = potret(
      kebun((x) => x.inti.penjualan.push({ id: "pj1", tanggal: "2026-12-01", unit_id: "A", siklus_id: "s1", berat_kg: 100, harga_per_kg: 5000, potongan_per_kg: 0 })),
    );
    periksa("(n)", dasar, sesudah, { ...izinUang(), N: [], NL: UANG_NL });
    expect(sesudah.bagian.NL.get("kelayakan.rc_realisasi")).not.toBe(dasar.bagian.NL.get("kelayakan.rc_realisasi"));
  });

  it("(p) tanggal tanam lahan B: pantau, lini masa, timeline, jadwal, Hari ini; uang tidak berubah", () => {
    const sesudah = potret(segarkan(kebun((x) => (x.tanaman.tanam[1].tanggal_tanam = "2026-11-25"))));
    const selalu = ["lahan.pantau", "lahan.lini_masa", "lahan.ringkas", "timeline.*", "jadwal.*", "kartu.B.pantau", "kartu.B.tanam_form", "hari_ini.panel"];
    // KL-1 luas ditanam ada di blok Kelayakan (N); angka rupiahnya tetap (diperiksa di bawah).
    periksa("(p)", dasar, sesudah, { ...izinUang(selalu), N: [...selalu, "kelayakan.kelayakan"], NL: [...selalu, "kelayakan.kelayakan"] }, { mesin: true });
    const kl = (p: Potret) => JSON.parse(p.bagian.pemodal.get("kelayakan.kelayakan")!);
    expect(kl(sesudah).perkiraan_biaya).toBe(kl(dasar).perkiraan_biaya);
    for (const k of ["lahan.biaya", "lahan.rencana", "kelayakan.proyeksi"]) expect(sesudah.bagian.pemodal.get(k), k).toBe(dasar.bagian.pemodal.get(k));
  });

  it("(q) lahan B diikutkan ke musim: N melihat uang per lahan; Operasional saja hanya pantau, timeline, jadwal", () => {
    const tanpaB = kebun((x) => (x.tanaman.tanam = x.tanaman.tanam.filter((t) => t.unit_id !== "B")));
    const denganB = kebun((x) => (x.tanaman.tanam = [x.tanaman.tanam[0], tanamUji("s1", "B")]));
    const awal = potret(tanpaB);
    const sesudah = potret(denganB);
    const selalu = [
      "lahan.pantau",
      "lahan.belum_ikut",
      "lahan.ringkas",
      "lahan.lini_masa",
      "timeline.*",
      "jadwal.*",
      "kartu.B.pantau",
      "kartu.B.tanam_form",
      // Temuan walkthrough S-3: panel Hari ini menyebut lahan ikut yang belum bertanggal tanam (kode lahan, tanpa uang).
      "hari_ini.panel",
    ];
    periksa("(q)", awal, sesudah, izinUang(selalu));
    expect(beda(awal.bagian.N, sesudah.bagian.N).some((x) => UANG_N.some((u) => cocokIzin([u], x)))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// (o) Perintah: Pengelola bersakelar mengubah dosis timeline (D-14 sekali jalan)
// ---------------------------------------------------------------------------

describe("(o) dosis timeline diubah Pengelola: anggaran, perkiraan biaya, kebutuhan dana tetap (catatan-akses D-1)", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  let P: A.Konteks;
  let G: A.Konteks;
  const id: Record<string, string> = {};
  const kunci = () => crypto.randomBytes(16).toString("hex");

  beforeAll(async () => {
    u = await dbUji();
    const k = await siapkanKebunKosong(u.db);
    P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
    const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
    id.kat = await b(S.kategori, { nama: "Kat-1", peran: "saprodi" });
    id.sub = await b(S.sub_kategori, { nama: "Sub-1", kategori_id: id.kat, jenis: "biaya_usahatani" });
    id.kg = await b(S.satuan, { nama: "Sat-1" });
    id.bahan = await b(S.bahan, { nama: "Bahan-1", satuan_pakai_id: id.kg });
    id.unit = await b(S.unit, { kode: "L1", ukuran: 2000 });
    id.tahun = await b(S.tahun_usaha, { nama: "T-1", mulai: "2026-09-01", akhir: "2027-08-31" });
    id.musim = await b(S.siklus, { nama: "M-1", tahun_usaha_id: id.tahun, status: "terbuka", tanggal_buka: "2026-09-01" });
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.musim, izin_ubah_timeline: true } as any);
    P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
    G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
    await A.buat(P, "kelola_musim", T.tanam, { siklus_id: id.musim, unit_id: id.unit, tanggal_tanam: "2026-11-20" } as any);
    id.baris = (await A.buat(P, "atur_usaha", T.timeline, { siklus_id: id.musim, hst: 15, kegiatan: "Kegiatan-1", bahan_id: id.bahan, dosis_per_1000: 3, urutan: 1 } as any)).id;
    // Pos saprodi untuk bahan itu (rencana N) dengan kebutuhan per 1.000 m².
    await A.buat(P, "atur_usaha", S.anggaran_pos, {
      uraian: "Pos-1",
      cara_kuantitas: "per_ukuran",
      kebutuhan_per_1000: 3,
      harga_satuan: 1000,
      siklus_id: id.musim,
      sub_kategori_id: id.sub,
      satuan_id: id.kg,
    } as any);
  });
  afterAll(() => u?.tutup());

  it("Pengelola dengan izin_ubah_timeline mengubah dosis; angka mesin uang sama sebelum dan sesudah, juga bagi Pemodal", async () => {
    expect(A.bolehKx(G, "ubah_timeline")).toBe(true);
    const sebelum = await A.hitungUsaha(P, { hariIni: HARI });
    const r = await simpanBarisTimeline(
      G,
      { id: id.baris, siklus_id: id.musim, hst: "15", kegiatan: "Kegiatan-1", bahan_id: id.bahan, dosis_per_1000: "9", satuan_dosis: "pakai" },
      { kunci: kunci() },
    );
    expect(r).toMatchObject({ id: id.baris, ulang: false });
    expect((await A.ambil(P, T.timeline, id.baris))?.dosis_per_1000).toBe(9);
    const sesudah = await A.hitungUsaha(P, { hariIni: HARI });
    // Kontrol positif: timeline dan jadwal memang berubah.
    expect(JSON.stringify((sesudah.modul as any).jadwal)).not.toBe(JSON.stringify((sebelum.modul as any).jadwal));
    expect(sesudah.inti.anggaran).toEqual(sebelum.inti.anggaran);
    expect(sesudah.inti.perkiraan_biaya).toEqual(sebelum.inti.perkiraan_biaya);
    expect(sesudah.inti.kebutuhan_dana).toEqual(sebelum.inti.kebutuhan_dana);
    expect((sesudah.modul as any).kelayakan).toEqual((sebelum.modul as any).kelayakan);
    expect((sesudah.modul as any).proyeksi).toEqual((sebelum.modul as any).proyeksi);
  });
});
