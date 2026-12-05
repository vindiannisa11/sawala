/**
 * Uji kunci dan gerbang DTO layar Modul Tanaman (rancangan Tahap 5 §5.3, §8.5; keputusan kritik bocor W-2, W-3, S-1,
 * S-8; cocok W-2, S-3, S-7, S-8, S-12; ux W-3, W-12, S-5).
 *
 * Data murni (`kebunKelayakan` + fase, jenis kerja, bahan, timeline buatan; angka sintetis). Penonton: Pemodal dan 8
 * kombinasi T/L/N Pengelola, masing-masing dengan dan tanpa `izin_ubah_timeline`. `BolehTanaman` diturunkan dari
 * `boleh()` inti (sama dengan `bolehTanamanKx`). Nilai dasar bagian bergerbang dibuat tidak nol/tidak kosong, sehingga
 * gerbang tidak lulus karena kosong.
 */
import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import fs from "node:fs";
import path from "node:path";
import { konfigDaftar } from "@/app/k/[usahaId]/pengaturan/_editor/konfigurasi";
import { tujuanSorotan } from "@/inti/tampil/dashboard/tujuan";
import { susunLangkahPersiapan } from "@/inti/tampil/persiapan";
import { NAMA_PERAN_KATEGORI } from "@/inti/tampil/teks-umum";
import { lengkapiTanaman } from "@/modul/tanaman/layar/lengkapi";
import { hrefAgronomi, hrefJadwal, hrefLahanJangkar, hrefTemplat } from "@/modul/tanaman/tampil/tujuan";
import { boleh, bolehLihat, type SakelarAkses, type Tampilan } from "@/inti/akses/izin";
import type { Penonton, SakelarLihat } from "@/inti/tampil/dashboard/jenis";
import { bolehSyarat, type Sakelar } from "@/inti/tampil/dashboard/gerbang";
import type { BahanHitung, SatuanHitung } from "@/inti/hitung";
import type { FaseTanamHitung, JenisKerjaHitung, TimelineHitung } from "@/modul/tanaman/hitung";
import { GERBANG_TANAMAN, bolehTanaman, type ElemenTanaman } from "@/modul/tanaman/tampil/gerbang";
import { potongLahan } from "@/modul/tanaman/tampil/lahan";
import { potongKartuLahan } from "@/modul/tanaman/tampil/kartu";
import { potongKelayakan, potongKartuProyeksi, ringkasKelayakan } from "@/modul/tanaman/tampil/kelayakan";
import { potongTimeline, susunOpsiTimeline, type TemplatSumber } from "@/modul/tanaman/tampil/timeline";
import { potongJadwal } from "@/modul/tanaman/tampil/jadwal";
import { potongPustaka, type SumberPustaka } from "@/modul/tanaman/tampil/pustaka";
import { kosongParameter, TEKS_HANYA_MUSIM_BERJALAN } from "@/modul/tanaman/tampil/teks";
import {
  KUNCI_DTO_JADWAL,
  KUNCI_DTO_KARTU_LAHAN,
  KUNCI_DTO_KELAYAKAN,
  KUNCI_DTO_LAHAN,
  KUNCI_DTO_PUSTAKA,
  KUNCI_DTO_TIMELINE,
  type BolehTanaman,
  type MasukanTanaman,
} from "@/modul/tanaman/tampil/jenis";
import { kebunKelayakan, jalankanKebun, type KebunUji } from "../bantu/data-kelayakan";
import { HARI_INI_ACUAN } from "../bantu/data-hitung";

const HARI = HARI_INI_ACUAN; // 2026-12-02; lahan A ditanam 2026-11-20 (HST 12)

// ---------------------------------------------------------------------------
// Data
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
    x.tanaman.tanam[0].catatan = "Catatan-Tanam";
    ubah?.(x);
  });
}

function masukan(x: KebunUji = kebun()): MasukanTanaman {
  const j = jalankanKebun(x);
  return { data: x.inti, inti: j.inti, modul: j.h, data_modul: x.tanaman, setia: false };
}

const M = masukan();

const sakelar = (t: boolean, l: boolean, n: boolean): SakelarLihat => ({ lihat_semua_transaksi: t, lihat_laba_bagi_hasil: l, lihat_neraca_anggaran: n });
const PEMODAL: Penonton = { peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: "u1" };
const KOMBINASI: [string, Penonton][] = [
  ["Pemodal", PEMODAL],
  ...[false, true].flatMap((t) =>
    [false, true].flatMap((l) =>
      [false, true].map((n): [string, Penonton] => [`Pengelola T=${+t} L=${+l} N=${+n}`, { peran: "pengelola", sakelar: sakelar(t, l, n), usaha_id: "u1" }]),
    ),
  ),
];
const OPERASIONAL = KOMBINASI[1][1];
const SEMUA_TERBUKA = KOMBINASI[8][1];

/** `BolehTanaman` seperti `bolehTanamanKx`: dari `boleh()` inti. */
function bolehDari(p: Penonton, izinTimeline = false): BolehTanaman {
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
  {
    id: "tp1",
    nama: "Templat-1",
    keterangan: "Keterangan-Templat",
    ada_parameter: true,
    fase: [{ nama: "Fase-1" }, { nama: "Fase-Baru" }],
    baris: [
      { fase_nama: "Fase-1", bahan_id: "b1" },
      { fase_nama: "Fase-Baru", bahan_id: "b2" },
    ],
  },
];

function semua(m: MasukanTanaman, p: Penonton, b: BolehTanaman) {
  const opsi = susunOpsiTimeline(m, b, HARI, null, TEMPLAT);
  return {
    lahan: potongLahan(m, p, b, HARI, null),
    kartu: potongKartuLahan(m, p, b, HARI, "A", null)!,
    kelayakan: potongKelayakan(m, p, HARI),
    timeline: potongTimeline(m, p, b, HARI, null, { opsi, sidik: "0123456789abcdef" }),
    jadwal: potongJadwal(m, p, b, HARI),
  };
}

// ---------------------------------------------------------------------------
// Bantu sapuan
// ---------------------------------------------------------------------------

/** Jalur kunci yang ada (apa pun nilainya). */
function cariKunci(x: unknown, terlarang: readonly string[], jalur = "dto", keluar: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((v, i) => cariKunci(v, terlarang, `${jalur}[${i}]`, keluar));
  else if (x && typeof x === "object") {
    for (const [k, v] of Object.entries(x)) {
      if (terlarang.includes(k)) keluar.push(`${jalur}.${k}`);
      cariKunci(v, terlarang, `${jalur}.${k}`, keluar);
    }
  }
  return keluar;
}

/**
 * Bocor S-8: jalur kunci yang COCOK pola DAN bernilai (bukan null, bukan []). DTO "bagian bergerbang = null" sengaja
 * mempertahankan kuncinya; yang dilarang adalah nilainya.
 */
function cariKunciBernilai(x: unknown, pola: RegExp, jalur = "dto", keluar: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((v, i) => cariKunciBernilai(v, pola, `${jalur}[${i}]`, keluar));
  else if (x && typeof x === "object") {
    for (const [k, v] of Object.entries(x)) {
      const bernilai = v != null && !(Array.isArray(v) && v.length === 0);
      if (pola.test(k) && bernilai) keluar.push(`${jalur}.${k}`);
      cariKunciBernilai(v, pola, `${jalur}.${k}`, keluar);
    }
  }
  return keluar;
}

const POLA_UANG =
  /^(rencana|realisasi.*|perkiraan.*|beban_persiapan|bagian_sewa|bagian_persiapan|estimasi.*|impas|titik_impas|harga_.*|produktivitas.*|sensitivitas|bagian_pengelola|bagian_pemodal|balik_modal.*|rc_realisasi|kd3|kontrol_bu|biaya|kelayakan|meter|per_musim)$/;
const POLA_NL = /^(bagian|bagian_pengelola|bagian_pemodal|balik_modal.*|rc_realisasi|saldo_rugi_ditutup)$/;
const KUNCI_MESIN = ["modul", "inti", "data", "data_modul", "kelayakan_unit", "transaksi_id", "umum_rinci"];

const urut = (xs: readonly string[]) => [...xs].sort();

// ---------------------------------------------------------------------------
// Uji
// ---------------------------------------------------------------------------

describe("kunci DTO tingkat atas", () => {
  it.each([
    ["Pemodal", PEMODAL],
    ["Operasional saja", OPERASIONAL],
    ["Semua terbuka", SEMUA_TERBUKA],
  ] as const)("%s: kunci = KUNCI_DTO_*", (_n, p) => {
    const d = semua(M, p, bolehDari(p, true));
    expect(urut(Object.keys(d.lahan))).toEqual(urut(KUNCI_DTO_LAHAN));
    expect(urut(Object.keys(d.kartu))).toEqual(urut(KUNCI_DTO_KARTU_LAHAN));
    expect(urut(Object.keys(d.timeline))).toEqual(urut(KUNCI_DTO_TIMELINE));
    expect(urut(Object.keys(d.jadwal))).toEqual(urut(KUNCI_DTO_JADWAL));
    if (d.kelayakan) expect(urut(Object.keys(d.kelayakan))).toEqual(urut(KUNCI_DTO_KELAYAKAN));
    const pustaka = potongPustaka(p, { halaman: [], templat: [], bahan: [], satuan: [] });
    expect(urut(Object.keys(pustaka))).toEqual(urut(KUNCI_DTO_PUSTAKA));
  });
});

describe("nilai dasar bergerbang tidak kosong (gerbang tidak lulus karena kosong)", () => {
  it("Pemodal melihat setiap bagian uang terisi", () => {
    const d = semua(M, PEMODAL, bolehDari(PEMODAL));
    expect(d.lahan.biaya?.kd3).not.toBeNull();
    expect(d.lahan.biaya?.kontrol_bu).not.toBeNull();
    expect(d.lahan.kelayakan?.unit.length).toBeGreaterThan(0);
    expect(d.lahan.meter?.length).toBeGreaterThan(0);
    expect(d.kartu.kartu?.kontrol).not.toBeNull();
    expect(d.kartu.kartu?.baris.some((x) => x.href)).toBe(true);
    expect(d.kelayakan?.rc_realisasi).not.toBeNull();
    expect(d.kelayakan?.bagian?.pengelola).toBeGreaterThan(0);
    expect(d.kelayakan?.balik_modal).not.toBeNull();
    expect(d.kelayakan?.sensitivitas?.laba.length).toBeGreaterThan(0);
    expect(d.jadwal.belanja.some((x) => x.href_belanja)).toBe(true);
  });
});

describe("matriks gerbang §5.3 × izin_ubah_timeline (bocor W-2, W-3)", () => {
  for (const izin of [false, true]) {
    it.each(KOMBINASI)(`%s, izin_ubah_timeline=${izin}`, (_n, p) => {
      const pm = p.peran === "pemodal";
      const T = pm || p.sakelar.lihat_semua_transaksi;
      const L = pm || p.sakelar.lihat_laba_bagi_hasil;
      const N = pm || p.sakelar.lihat_neraca_anggaran;
      const b = bolehDari(p, izin);
      const d = semua(M, p, b);

      // N
      for (const x of [d.lahan.biaya, d.lahan.rencana, d.lahan.kelayakan, d.lahan.meter, d.lahan.impas, d.kartu.kartu, d.kartu.perkiraan, d.kartu.per_musim, d.kartu.kelayakan, d.kelayakan]) {
        expect(x != null).toBe(N);
      }
      // N∧L
      expect(d.kelayakan?.rc_realisasi != null).toBe(N && L);
      expect(d.kelayakan?.bagian != null).toBe(N && L);
      expect(d.kelayakan?.balik_modal != null).toBe(N && L);
      // Pemodal saja (bocor W-2): juga untuk N+L dan Semua terbuka.
      expect(d.lahan.biaya?.kd3 != null).toBe(pm);
      expect(d.lahan.biaya?.kontrol_bu != null).toBe(pm);
      expect(d.kartu.kartu?.kontrol != null).toBe(pm);
      expect(d.jadwal.belanja.every((x) => (x.href_belanja != null) === pm)).toBe(true);
      expect(potongKartuProyeksi(M, p, HARI) != null).toBe(pm);
      // T∧N: tautan Buku › Transaksi
      expect((d.kartu.kartu?.baris ?? []).every((x) => (x.href != null) === (T && N))).toBe(true);
      expect((d.kartu.per_musim ?? []).flatMap((x) => x.baris).every((x) => (x.href != null) === (T && N))).toBe(true);

      // Tindakan (bocor W-3)
      const ubah = pm || izin;
      expect(d.timeline.boleh.ubah).toBe(ubah);
      expect(d.timeline.opsi != null).toBe(ubah);
      expect(d.timeline.sidik != null).toBe(ubah);
      expect(d.timeline.boleh.templat_simpan).toBe(pm);
      expect(d.timeline.boleh.susun).toBe(pm);
      expect(d.timeline.boleh.fase).toBe(pm);
      expect(d.timeline.href.susun != null).toBe(pm);
      expect(d.timeline.href.fase != null).toBe(pm);
      expect(d.timeline.href.jenis_kerja != null).toBe(pm);
      expect(d.lahan.boleh.ikutkan).toBe(pm);
      expect(d.lahan.boleh.isi_tanam).toBe(true);
      expect(d.jadwal.hari.flatMap((h) => h.entri).every((e) => e.href_catat != null)).toBe(true);

      // Selalu: kontrol positif
      expect(d.lahan.pantau.length).toBe(2);
      expect(d.timeline.baris.length).toBe(4);
      expect(d.jadwal.hari.flatMap((h) => h.entri).length).toBeGreaterThan(0);

      // Sapuan kunci bernilai (bocor S-8)
      const selalu = { lahan: d.lahan, kartu_lahan: d.kartu, timeline: d.timeline, jadwal: d.jadwal };
      if (!N) expect(cariKunciBernilai({ ...selalu, kelayakan: d.kelayakan }, POLA_UANG)).toEqual([]);
      if (!(N && L)) expect(cariKunciBernilai({ ...selalu, kelayakan: d.kelayakan }, POLA_NL)).toEqual([]);
      expect(cariKunci({ ...selalu, kelayakan: d.kelayakan }, KUNCI_MESIN)).toEqual([]);
      // Timeline, jadwal, belanja tanpa rupiah untuk siapa pun (termasuk Pemodal).
      expect(cariKunciBernilai({ timeline: d.timeline, jadwal: d.jadwal }, POLA_UANG)).toEqual([]);
    });
  }

  it("Operasional saja tanpa izin: timeline tidak bisa diubah, opsi null, href Pengaturan null", () => {
    const b = bolehDari(OPERASIONAL, false);
    expect(susunOpsiTimeline(M, b, HARI, null, TEMPLAT)).toBeNull();
    const t = potongTimeline(M, OPERASIONAL, b, HARI, null, { opsi: susunOpsiTimeline(M, b, HARI, null, TEMPLAT), sidik: "0123456789abcdef" });
    expect(t.boleh.ubah).toBe(false);
    expect(t.opsi).toBeNull();
    expect(t.sidik).toBeNull();
    expect(t.href).toMatchObject({ susun: null, fase: null, jenis_kerja: null });
  });

  it("Operasional saja dengan izin: ubah dan opsi ada, templat_simpan/susun/fase tetap mati", () => {
    const b = bolehDari(OPERASIONAL, true);
    const t = potongTimeline(M, OPERASIONAL, b, HARI, null, { opsi: susunOpsiTimeline(M, b, HARI, null, TEMPLAT), sidik: "0123456789abcdef" });
    expect(t.boleh).toEqual({ ubah: true, templat_simpan: false, susun: false, fase: false });
    expect(t.opsi).not.toBeNull();
    // Pratinjau tanpa atur_usaha: fase tidak dibuat, baris kehilangan fase; parameter tetap.
    expect(t.opsi!.templat[0].pratinjau).toMatchObject({ baris: 2, fase_baru: [], fase_tanpa_padanan: ["Fase-Baru"], parameter: "tetap", keterangan: "Keterangan-Templat" });
  });

  it("pratinjau Pemodal: fase baru dibuat; parameter diisi hanya bila musim tujuan belum punya parameter", () => {
    const b = bolehDari(PEMODAL);
    expect(susunOpsiTimeline(M, b, HARI, null, TEMPLAT)!.templat[0].pratinjau).toMatchObject({ fase_baru: ["Fase-Baru"], fase_tanpa_padanan: [], parameter: "tetap" });
    const tanpaParam = masukan(kebun((x) => (x.tanaman.parameter_tanam = [])));
    expect(susunOpsiTimeline(tanpaParam, b, HARI, null, TEMPLAT)!.templat[0].pratinjau.parameter).toBe("diisi");
    const nonaktif = masukan(kebun((x) => (x.inti.bahan[1].aktif = false)));
    expect(susunOpsiTimeline(nonaktif, b, HARI, null, TEMPLAT)!.templat[0].pratinjau).toMatchObject({ bahan: ["Bahan-b1"], bahan_nonaktif: ["Bahan-b2"] });
  });

  it("pratinjau baris tanpa HST: dilewati hanya bila musim tujuan tidak (akan) punya fase panen (cermin tulisSalinan)", () => {
    const tpl: TemplatSumber[] = [
      {
        ...TEMPLAT[0],
        fase: [{ nama: "Fase-1" }, { nama: "Panen-T", tanda_panen: true }],
        baris: [
          { fase_nama: "Fase-1", bahan_id: "b1", hst: 5 },
          { fase_nama: "Panen-T", bahan_id: null, hst: null },
        ],
      },
    ];
    const tanpaPanen = masukan(kebun((x) => (x.tanaman.fase_tanam = x.tanaman.fase_tanam.filter((f) => !f.tanda_panen))));
    // Musim tujuan punya fase panen (nama lain): baris masuk ke fase itu.
    expect(susunOpsiTimeline(M, bolehDari(OPERASIONAL, true), HARI, null, tpl)!.templat[0].pratinjau.tanpa_hst_dilewati).toBe(0);
    // Tanpa fase panen, Pemodal: fase panen sumber dibuat, baris tetap ditulis.
    expect(susunOpsiTimeline(tanpaPanen, bolehDari(PEMODAL), HARI, null, tpl)!.templat[0].pratinjau.tanpa_hst_dilewati).toBe(0);
    // Tanpa fase panen, Pengelola (tanpa atur_usaha): fase tidak dibuat, baris dilewati.
    expect(susunOpsiTimeline(tanpaPanen, bolehDari(OPERASIONAL, true), HARI, null, tpl)!.templat[0].pratinjau.tanpa_hst_dilewati).toBe(1);
  });

  it("musim terkunci: ubah, susun, fase mati bagi Pemodal; simpan sebagai templat dan opsi tetap", () => {
    const tutup = masukan(
      kebun((x) => {
        x.inti.siklus = x.inti.siklus.map((s) => (s.id === "s1" ? { ...s, status: "ditutup", tanggal_tutup: "2026-12-01" } : s));
      }),
    );
    const b = bolehDari(PEMODAL);
    const t = potongTimeline(tutup, PEMODAL, b, HARI, "s1", { opsi: susunOpsiTimeline(tutup, b, HARI, "s1", TEMPLAT), sidik: "0123456789abcdef" });
    expect(t.musim?.terkunci).toBe(true);
    expect(t.boleh).toEqual({ ubah: false, templat_simpan: true, susun: false, fase: false });
    expect(t.sidik).toBeNull();
    expect(potongLahan(tutup, PEMODAL, b, HARI, "s1").boleh).toEqual({ ikutkan: false, isi_tanam: false });
    expect(potongKartuLahan(tutup, PEMODAL, b, HARI, "A", "s1")!.tanam_form).toBeNull();
  });
});

describe("GERBANG_TANAMAN tidak pernah lebih longgar dari bolehLihat", () => {
  const tampilan: Record<Sakelar, Tampilan> = { T: "semua_transaksi", L: "laba_bagi_hasil", N: "neraca_anggaran" };
  it.each(KOMBINASI)("%s", (_n, p) => {
    for (const [kode, syarat] of Object.entries(GERBANG_TANAMAN) as [ElemenTanaman, (typeof GERBANG_TANAMAN)[ElemenTanaman]][]) {
      const lihat = (s: Sakelar) => bolehLihat(p.peran, p.sakelar, tampilan[s]);
      const harap =
        p.peran === "pemodal" ||
        (syarat === "selalu" ? true : syarat === "pemodal" ? false : "semua" in syarat ? syarat.semua.every(lihat) : syarat.salah_satu.some(lihat));
      expect(bolehTanaman(p, kode), kode).toBe(harap);
      expect(bolehSyarat(p, syarat), kode).toBe(harap);
      if (typeof syarat === "object" && JSON.stringify(syarat).includes('"N"') && !lihat("N")) expect(bolehTanaman(p, kode), kode).toBe(false);
    }
  });
});

describe("pesan L-31 mewarisi gerbang N (bocor S-1)", () => {
  const tanpa = masukan(kebun((x) => (x.tanaman.parameter_tanam[0].produktivitas_acuan_ton_ha = null)));
  it.each(KOMBINASI)("%s", (_n, p) => {
    const N = p.peran === "pemodal" || p.sakelar.lihat_neraca_anggaran;
    const peran = p.peran === "pemodal" ? "pemodal" : "pengelola";
    const pesan = potongLahan(tanpa, p, bolehDari(p), HARI, null).pesan;
    expect(pesan.includes(kosongParameter(peran)), "dengan parameter kosong").toBe(N);
    expect(potongLahan(M, p, bolehDari(p), HARI, null).pesan).not.toContain(kosongParameter(peran));
  });

  it("proyeksi tanpa produktivitas disamarkan (tanpa rugi semu)", () => {
    const d = potongKelayakan(tanpa, PEMODAL, HARI)!;
    expect(d.isi_kurang).toContain("produktivitas");
    expect(d.proyeksi).toMatchObject({ volume_kg: null, penerimaan: null, laba: null, margin: null, rc: null, biaya_pokok: null, impas_ton_ha: null });
    expect(d.proyeksi!.biaya_total).toBeGreaterThan(0);
    expect(d.bagian).toBeNull();
    expect(ringkasKelayakan(tanpa, PEMODAL, HARI)).toBe("Produktivitas belum diisi");
    expect(potongKartuProyeksi(tanpa, PEMODAL, HARI)).toMatchObject({ laba: null, isi_kurang: true });
  });
});

describe("pemilih musim, lahan terpilih, musim lain", () => {
  it("musim persiapan tidak ada di pilihan Lahan dan Timeline; ?musim= persiapan jatuh ke musim berjalan (ux S-5)", () => {
    const b = bolehDari(PEMODAL);
    const l = potongLahan(M, PEMODAL, b, HARI, "p1");
    const t = potongTimeline(M, PEMODAL, b, HARI, "p1");
    expect(l.pilihan.map((x) => x.id)).toEqual(["s1", "s2"]);
    expect(t.pilihan.map((x) => x.id)).toEqual(["s1", "s2"]);
    expect(l.musim?.id).toBe("s1");
    expect(t.musim?.id).toBe("s1");
    expect(potongLahan(M, PEMODAL, b, HARI, "asing").musim?.id).toBe("s1");
  });

  it("lahan terpilih Timeline (ux W-12): bawaan lahan bertanggal pertama; ?lahan= dihormati; id asing diabaikan", () => {
    const b = bolehDari(PEMODAL);
    expect(potongTimeline(M, PEMODAL, b, HARI).lahan_terpilih).toBe("A");
    const pilihB = potongTimeline(M, PEMODAL, b, HARI, null, { lahan: "B" });
    expect(pilihB.lahan_terpilih).toBe("B");
    expect(pilihB.baris.every((x) => !x.lewat && !x.berikutnya)).toBe(true);
    expect(potongTimeline(M, PEMODAL, b, HARI, null, { lahan: "C" }).lahan_terpilih).toBe("A");
    const a = potongTimeline(M, PEMODAL, b, HARI);
    expect(a.baris.map((x) => [x.id, x.lewat, x.berikutnya])).toEqual([
      ["r1", true, false],
      ["r2", false, true],
      ["r3", false, false],
      ["r4", false, false],
    ]);
    expect(a.kartu.berikutnya).toMatchObject({ tanggal: "2026-12-05", hst: 15 });
    expect(a.kartu.umur).toMatchObject({ kode: "A", hst: 12, tanam: "2026-11-20" });
    expect(a.pita.hari_ini).toBe(12);
  });

  it("musim selain musim berjalan: hanya tanggal tersimpan + kalimat musim berjalan (cocok S-12)", () => {
    const x = kebun((k) => k.tanaman.tanam.push({ id: "t-s2", siklus_id: "s2", unit_id: "B", tanggal_tanam: "2027-03-01", tanggal_keluar_rambut: null }));
    const m = masukan(x);
    const l = potongLahan(m, PEMODAL, bolehDari(PEMODAL), HARI, "s2");
    expect(l.musim).toMatchObject({ id: "s2", berjalan: false, hari_ke: null });
    expect(l.pesan).toContain(TEKS_HANYA_MUSIM_BERJALAN);
    const b = l.pantau.find((p) => p.unit_id === "B")!;
    expect(b).toMatchObject({ ikut: true, tanggal_tanam: "2027-03-01", hst: null });
    expect(b.panen.teks).toBe(TEKS_HANYA_MUSIM_BERJALAN);
    expect(l.kelayakan).toBeNull();
    expect(l.pantau.find((p) => p.unit_id === "A")!.ikut).toBe(false);
  });
});

describe("isi DTO (cocok S-3, S-7, S-8, W-2; bocor W-2)", () => {
  it("pemakaian memuat setiap bahan (0 bila tidak dipakai), urutan data.bahan", () => {
    const l = potongLahan(M, OPERASIONAL, bolehDari(OPERASIONAL), HARI, null);
    expect(l.pemakaian.map((p) => p.baris.map((x) => [x.bahan_id, x.jumlah]))).toEqual([
      [["b1", 0], ["b2", 0]],
      [["b1", 0], ["b2", 0]],
    ]);
  });

  it("daftar belanja dan kebutuhan musim memuat baris yang hanya belum diketahui; kemasan_saran bulat ke atas", () => {
    const j = potongJadwal(M, OPERASIONAL, bolehDari(OPERASIONAL), HARI);
    const b1 = j.belanja.find((x) => x.bahan_id === "b1")!;
    // b1: HST 15 di lahan A (4.000 m²) × dosis 3 = 12 dalam jendela; isi kemasan 50 → 1 kemasan.
    expect(b1).toMatchObject({ butuh: 12, kurang: 12, kemasan_saran: "1 Sat-2", href_belanja: null });
    const t = potongTimeline(M, OPERASIONAL, bolehDari(OPERASIONAL), HARI);
    const b2 = t.kebutuhan_musim.find((x) => x.bahan_id === "b2")!;
    expect(b2).toMatchObject({ butuh: 0, kurang: 0, kemasan_saran: null });
    expect(b2.belum_diketahui).toBeGreaterThan(0);
  });

  it("kolom rambut Lembar Tanam hanya bila ada fase bertanda rambut atau tanggal rambut terisi", () => {
    const b = bolehDari(OPERASIONAL);
    expect(potongKartuLahan(M, OPERASIONAL, b, HARI, "A")!.tanam_form?.tampil_rambut).toBe(false);
    const rambut = masukan(kebun((x) => (x.tanaman.fase_tanam[1].tanda_rambut = true)));
    expect(potongKartuLahan(rambut, OPERASIONAL, b, HARI, "A")!.tanam_form?.tampil_rambut).toBe(true);
    const tercatat = masukan(kebun((x) => (x.tanaman.tanam[0].tanggal_keluar_rambut = "2026-11-30")));
    expect(potongKartuLahan(tercatat, OPERASIONAL, b, HARI, "A")!.tanam_form?.tampil_rambut).toBe(true);
    expect(potongKartuLahan(M, OPERASIONAL, b, HARI, "asing")).toBeNull();
  });

  it("panen.bawaan menandai hari rambut bawaan (D-10)", () => {
    const x = masukan(
      kebun((k) => {
        k.tanaman.tanam[0].tanggal_keluar_rambut = "2026-11-30";
        k.tanaman.parameter_tanam[0].hari_rambut_ke_panen_awal = null;
      }),
    );
    const a = potongLahan(x, PEMODAL, bolehDari(PEMODAL), HARI, null).pantau.find((p) => p.unit_id === "A")!;
    expect(a.panen.dari_rambut).toBe(true);
    expect(a.panen.bawaan).toBe(true);
    expect(potongLahan(M, PEMODAL, bolehDari(PEMODAL), HARI, null).pantau.find((p) => p.unit_id === "A")!.panen.bawaan).toBe(false);
  });

  it("lahan tidak ikut disamarkan di kelayakan per lahan (D-11)", () => {
    const x = masukan(kebun((k) => (k.tanaman.tanam = k.tanaman.tanam.filter((t) => t.unit_id !== "B"))));
    const u = potongLahan(x, PEMODAL, bolehDari(PEMODAL), HARI, null).kelayakan!.unit.find((y) => y.unit_id === "B")!;
    expect(u).toMatchObject({ ikut: false, rencana_musim: null, realisasi_biaya: null, estimasi_hasil_kg: null, perkiraan_akhir: null });
  });
});

describe("bentuk href", () => {
  it("Lahan, Kartu, Buku (dari=), Jadwal, Timeline, Pengaturan › Agronomi, Kelayakan", () => {
    const d = semua(M, PEMODAL, bolehDari(PEMODAL));
    expect(d.lahan.pantau[0].href_kartu).toBe("/k/u1/lahan/A?musim=s1");
    expect(d.lahan.pilihan[0].href).toBe("/k/u1/lahan?musim=s1");
    for (const x of d.kartu.kartu!.baris) expect(x.href).toMatch(/^\/k\/u1\/buku\/transaksi\?(.*&)?lahan=A&.*dari=/);
    expect(d.timeline.href.fase).toBe("/k/u1/pengaturan/agronomi/fase?musim=s1");
    expect(d.timeline.href.jenis_kerja).toBe("/k/u1/pengaturan/agronomi/jenis-kerja");
    expect(d.timeline.href.susun).toBe("/k/u1/lahan/timeline?musim=s1&susun=1");
    expect(d.timeline.pilihan[1].href).toBe("/k/u1/lahan/timeline?musim=s2");
    const e = d.jadwal.hari.flatMap((h) => h.entri)[0];
    expect(e.href_catat).toBe(`/k/u1/catatan/kegiatan?dari=jadwal&baris=${e.timeline_id}&lahan=${e.unit_id}&tanggal=2026-12-05`);
    expect(d.jadwal.href_timeline).toBe("/k/u1/lahan/timeline?musim=s1");
    expect(d.jadwal.belanja[0].href_belanja).toBe("/k/u1/catatan/belanja?bahan=b1");
    expect(d.kelayakan!.href_ubah).toBe("/k/u1/pengaturan/agronomi/parameter?musim=s1");
    expect(potongKartuProyeksi(M, PEMODAL, HARI)!.href).toBe("/k/u1/laporan/kelayakan");
    const sumber: SumberPustaka = { halaman: [{ id: "h1", judul: "J", isi: "x ".repeat(200), sumber: null }], templat: [], bahan: [], satuan: [] };
    const p = potongPustaka(PEMODAL, sumber);
    expect(p.halaman[0].href).toBe("/k/u1/pustaka/h1");
    expect(p.halaman[0].cuplikan.length).toBeLessThanOrEqual(161);
    expect(p.href_ubah).toBe("/k/u1/pengaturan/agronomi/pustaka");
    expect(potongPustaka(OPERASIONAL, sumber).href_ubah).toBeNull();
  });

  it("setiap href menunjuk page.tsx yang ada (proyektor Tanaman, Lengkapi L-30..33, SR-7)", () => {
    const b = bolehDari(PEMODAL, true);
    const href = new Set<string>();
    kumpulHref(semua(M, PEMODAL, b), href);
    kumpulHref(semua(M, OPERASIONAL, bolehDari(OPERASIONAL, true)), href);
    kumpulHref(potongKartuProyeksi(M, PEMODAL, HARI), href);
    kumpulHref(potongPustaka(PEMODAL, { halaman: [{ id: "h1", judul: "J", isi: "x", sumber: null }], templat: [], bahan: [], satuan: [] }), href);
    // Butir Lengkapi modul: parameter tanpa harga (L-31), jenis kerja tanpa patokan (L-32), dosis kemasan tanpa isi (L-33).
    const kurang = masukan(
      kebun((x) => {
        x.tanaman.parameter_tanam[0].harga_jual_proyeksi_per_kg = null;
        x.tanaman.timeline[2].satuan_dosis = "kemasan";
        x.tanaman.timeline[2].dosis_per_1000 = 1;
      }),
    );
    const butir = lengkapiTanaman({ hasil: kurang.modul, data_modul: kurang.data_modul, data: kurang.data, inti: kurang.inti }, "/k/u1");
    expect(butir.map((x) => x.kode).sort()).toEqual(["L-31", "L-32", "L-33"]);
    kumpulHref(butir, href);
    // L-30 (inti) dan SR-7 menuju halaman Lahan.
    href.add(hrefLahanJangkar("/k/u1", "A"));
    for (const m of [{ lahan_aktif: 0 }, { lahan_aktif: 2 }, { musim_berjalan_ada: true, lahan_aktif: 2 }]) href.add(tujuanSorotan("/k/u1", "SR-7", m)!);
    href.add(hrefJadwal("/k/u1"));
    for (const h of ["parameter", "fase", "templat", "pustaka", "jenis-kerja"] as const) href.add(hrefAgronomi("/k/u1", h));
    href.add(hrefTemplat("/k/u1", "t1"));

    expect(href.size).toBeGreaterThan(15);
    const tanpaHalaman = [...href].filter((h) => !halamanAda(h));
    expect(tanpaHalaman).toEqual([]);
    // Penjaga pencocok: segmen dinamis [daftar] hanya menerima kode daftar sungguhan (jenis kerja ada di Agronomi).
    expect(halamanAda("/k/u1/pengaturan/daftar/jenis-kerja")).toBe(false);
    expect(halamanAda("/k/u1/pengaturan/daftar/bahan#baris-b1")).toBe(true);
    expect(halamanAda("/k/u1/lahan/tidak/ada")).toBe(false);
  });

  it("href baru Tahap 6 menunjuk page.tsx yang ada (S-10; slice D)", () => {
    const href = new Set<string>();
    const d = semua(M, PEMODAL, bolehDari(PEMODAL, true));
    for (const t of d.jadwal.terlewat) href.add(t.href_catat ?? hrefJadwal("/k/u1"));
    if (d.jadwal.href_anggaran) href.add(d.jadwal.href_anggaran);
    // Jangkar Terlewat, chip "Lihat catatan" (kegiatan tertaut), atur harga di Anggaran, kartu sub × musim Anggaran.
    href.add(`${hrefJadwal("/k/u1")}#terlewat`);
    href.add("/k/u1/catatan/kegiatan/g1");
    href.add("/k/u1/pengaturan/anggaran");
    href.add("/k/u1/laporan/anggaran?musim=s1");
    // Langkah persiapan (D-10) termasuk langkah modul Templat timeline (href relatif + dasar).
    const langkah = susunLangkahPersiapan(
      {
        musim: [],
        lahan: [],
        kategori: [],
        jumlah_tahun_usaha: 0,
        jumlah_bahan: 0,
        parameter_diperiksa: false,
        ada_kiriman_dana: false,
        jumlah_pengelola: 0,
        modul: [{ kode: "templat", judul: "Templat timeline", ket: "", selesai: false, href: hrefAgronomi("", "templat"), opsional: true }],
      },
      "/k/u1",
      NAMA_PERAN_KATEGORI,
    );
    for (const l of langkah) href.add(l.href);
    const tanpaHalaman = [...href].filter((h) => !halamanAda(h));
    expect(tanpaHalaman).toEqual([]);
    expect(href.size).toBeGreaterThanOrEqual(10);
    // Halaman admin di luar kebun.
    expect(fs.existsSync(path.join(process.cwd(), "src", "app", "admin", "akun", "page.tsx"))).toBe(true);
  });
});

/** Semua nilai string di bawah kunci `href`/`href_*` (rekursif). */
function kumpulHref(x: unknown, keluar: Set<string>): void {
  if (Array.isArray(x)) x.forEach((v) => kumpulHref(v, keluar));
  else if (x && typeof x === "object") {
    for (const [k, v] of Object.entries(x)) {
      if ((k === "href" || k.startsWith("href_")) && typeof v === "string") keluar.add(v);
      else kumpulHref(v, keluar);
    }
  }
}

/**
 * Jalur `/k/u1/...` (tanpa kueri dan jangkar) dipetakan ke `src/app/k/[usahaId]/...`: segmen statis lebih dulu, lalu
 * satu segmen dinamis `[x]`; `[daftar]` hanya untuk kode daftar berkelompok "daftar" (halaman menolak sisanya).
 */
function halamanAda(href: string): boolean {
  const jalur = href.split(/[?#]/)[0];
  if (!jalur.startsWith("/k/u1")) return false;
  let dir = path.join(process.cwd(), "src", "app", "k", "[usahaId]");
  for (const seg of jalur.slice("/k/u1".length).split("/").filter(Boolean)) {
    const statis = path.join(dir, decodeURIComponent(seg));
    if (fs.existsSync(statis) && fs.statSync(statis).isDirectory()) {
      dir = statis;
      continue;
    }
    const dinamis = fs.readdirSync(dir).filter((n) => /^\[[^.]+\]$/.test(n) && fs.statSync(path.join(dir, n)).isDirectory());
    if (dinamis.length !== 1) return false;
    if (dinamis[0] === "[daftar]" && konfigDaftar(decodeURIComponent(seg))?.kelompok !== "daftar") return false;
    dir = path.join(dir, dinamis[0]);
  }
  return fs.existsSync(path.join(dir, "page.tsx"));
}
