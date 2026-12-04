/**
 * Laporan kecocokan SELURUH mesin hitung (inti lalu modul Tanaman) dengan workbook acuan.
 *
 * 1. Mode setia: bacaWorkbook → hitungIntiDariKonteks → hitungTanaman sekali, dengan { hariIni: 2026-12-02,
 *    setia: true }; SETIAP sel PETA_SEL (gabungan semua keluarga, uji/kecocokan/sel) dibandingkan dengan nilai
 *    tersimpan Excel lewat samaDenganAcuan. Ringkasan cocok/total per keluarga dicetak; satu beda saja membuat gagal.
 *    Sel yang masuk dua kode (misalnya Neraca D9 di HT-6 dan NR-1.3) dihitung sekali per kode.
 * 2. Aturan Sawala: andaianSawala(data), setia: false, dibandingkan dengan sel workbook yang sama. Setiap sel yang
 *    berbeda harus dijelaskan oleh entri DIFF_YANG_DIJELASKAN (nomor ATURAN §19 atau andaian 18.11); beda yang tidak
 *    dijelaskan, dan entri yang tidak lagi berbeda, membuat uji gagal.
 * 3. Semua angka ATURAN 18.11 (ANGKA_18_11) dibandingkan dengan mesin (toleransi setengah digit terakhir).
 * 4. Laporan Markdown berbahasa Indonesia ditulis HANYA bila SAWALA_TULIS_LAPORAN berisi jalur di luar repo
 *    (uji/bantu/laporan-uji.ts), karena laporan memuat angka kebun.
 *
 * Tidak ada angka kebun di berkas ini selain angka yang sudah diterbitkan di ATURAN 18.11.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungIntiDariKonteks, type Id } from "@/inti/hitung";
import { hitungTanaman } from "@/modul/tanaman/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type DataAcuan, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, SEL_TANPA_ATURAN, SEL_DIKECUALIKAN, uraiPeta, samaDenganAcuan, type SelPeta } from "../excel/peta-sel";
import { uraiRentang, type NilaiSel } from "../excel/buku";
import { SEMUA_PETA, type JalanPenuh, type PetaKeluarga } from "./sel";
import { tulisLaporanUji } from "../bantu/laporan-uji";

const status = periksaAcuan();

// ---------------------------------------------------------------------------
// Peta kode → keluarga
// ---------------------------------------------------------------------------

const KELUARGA_KODE = new Map<string, PetaKeluarga>();
for (const p of SEMUA_PETA) for (const kode of p.kode) KELUARGA_KODE.set(kode, p);

function jalankan(baca: HasilBaca, data: DataAcuan, acuan: Map<string, SelAcuan>, setia: boolean): JalanPenuh {
  const k = buatKonteksHitung(data.inti, { hariIni: HARI_INI_WORKBOOK, setia });
  const inti = hitungIntiDariKonteks(k);
  const tanaman = hitungTanaman(data.tanaman, k, inti);
  return { data, k, inti, tanaman, acuan, mentah: baca.mentah };
}

type HasilSel = { s: SelPeta; keluarga: string; excel: NilaiSel; mesin: NilaiSel | null; galat: string | null; sama: boolean };

function bandingkanSemua(j: JalanPenuh, acuan: Map<string, SelAcuan>): HasilSel[] {
  return uraiPeta().map((s) => {
    const p = KELUARGA_KODE.get(s.kode);
    const excel = acuan.get(kunciSel(s.tab, s.sel))?.nilai ?? { t: "kosong" };
    if (!p) return { s, keluarga: "?", excel, mesin: null, galat: `kode ${s.kode} tanpa keluarga`, sama: false };
    try {
      const mesin = p.nilai(j, s);
      return { s, keluarga: p.keluarga, excel, mesin, galat: null, sama: samaDenganAcuan(excel, mesin, s) };
    } catch (e) {
      return { s, keluarga: p.keluarga, excel, mesin: null, galat: (e as Error).message, sama: false };
    }
  });
}

/**
 * Sel berbeda yang seharusnya dibandingkan, disusun langsung dari entri PETA_SEL (bukan lewat uraiPeta) dikurangi
 * SEL_TANPA_ATURAN dan SEL_DIKECUALIKAN. Satu sel yang masuk beberapa kode dihitung sekali.
 */
function selSeharusnyaDibandingkan(): Set<string> {
  const kunci = (tab: string, rentang: string) => uraiRentang(rentang).map((a) => kunciSel(tab, a));
  const keluar = new Set([
    ...SEL_TANPA_ATURAN.flatMap((e) => kunci(e.tab, e.rentang)),
    ...SEL_DIKECUALIKAN.flatMap((e) => kunci(e.tab, e.rentang)),
  ]);
  const hasil = new Set<string>();
  for (const kel of PETA_SEL) for (const e of kel.sel) for (const x of kunci(e.tab, e.rentang)) if (!keluar.has(x)) hasil.add(x);
  return hasil;
}

const selDibandingkan = (hasil: HasilSel[]): Set<string> => new Set(hasil.map((h) => kunciSel(h.s.tab, h.s.sel)));

const teksNilai = (n: NilaiSel | null): string => (n == null ? "-" : n.t === "kosong" ? "(kosong)" : n.t === "angka" ? String(n.v) : JSON.stringify(n.v));

// ---------------------------------------------------------------------------
// Beda aturan Sawala yang dijelaskan
// ---------------------------------------------------------------------------

/** Andaian 18.11 (uji/excel/andaian.ts) yang mengubah data masukan. */
type Andaian =
  | "tahun_usaha"
  | "masa_manfaat_milik"
  | "lahan_ikut_musim"
  | "pos_operasional_ke_musim"
  | "umur_panen_68"
  | "tanggal_buka_musim"
  | "cicilan_ke_hutang"
  | "hutang_sewa_ke_lahan"
  | "jenis_kegiatan_sumur";

type Alasan = { s19: number } | { andaian: Andaian };

type Penjelasan = {
  /** "Tab!A1" atau "Tab!A1:B9" (rentang). */
  rentang: string;
  alasan: Alasan[];
  catatan: string;
};

const D = "Dashboard";
const AL = "Analisis Lahan";
const AVR = "Anggaran vs Realisasi";

/**
 * Setiap sel yang berbeda antara Excel dan aturan Sawala (andaianSawala, setia: false) beserta sebabnya.
 * Diisi dari hasil pembandingan; setiap entri ditelusuri ke satu andaian 18.11 atau satu nomor ATURAN §19.
 */
const DIFF_YANG_DIJELASKAN: readonly Penjelasan[] = [
  // Jendela minggu: Excel selalu 8 minggu (sampai sesudah hari ini); Sawala sampai minggu hari ini.
  { rentang: `${D}!B57:B60`, alasan: [{ s19: 11 }], catatan: "AK-1: minggu sesudah hari ini tidak ditampilkan." },
  { rentang: `${D}!D57:F60`, alasan: [{ s19: 11 }], catatan: "AK-2: minggu sesudah hari ini tidak ditampilkan." },
  { rentang: `${D}!B188:B191`, alasan: [{ s19: 11 }], catatan: "AG-11: minggu sesudah hari ini tidak ditampilkan." },
  { rentang: `${D}!D188:D191`, alasan: [{ s19: 11 }], catatan: "AG-11: minggu sesudah hari ini tidak ditampilkan." },
  { rentang: `${D}!F188:G191`, alasan: [{ s19: 11 }], catatan: "AG-11: minggu sesudah hari ini tidak ditampilkan." },
  { rentang: `${D}!B199:D202`, alasan: [{ s19: 11 }], catatan: "DO-10: minggu sesudah hari ini tidak ditampilkan." },
  // Sorotan stok: semua bahan dipantau.
  { rentang: `${D}!G20`, alasan: [{ s19: 1 }], catatan: "SR-6 nilai: bahan disorot 2 (Roundup, Marshal 25DS isi kemasan belum diketahui); status tetap PERHATIAN." },
  { rentang: `${D}!I20`, alasan: [{ s19: 1 }], catatan: "SR-6 pendukung: bahan belum dibeli dihitung atas semua bahan, bukan 6 pertama." },
  { rentang: `${D}!J20`, alasan: [{ s19: 1 }], catatan: "SR-6 keterangan: Marshal 25DS ikut disebut." },
  // Rekap kegiatan: jenis Sumur masuk daftar.
  { rentang: `${D}!L128:L129`, alasan: [{ s19: 4 }, { andaian: "jenis_kegiatan_sumur" }], catatan: "TK-9: porsi per jenis atas 90,5, bukan 78,5." },
  { rentang: `${D}!K137`, alasan: [{ s19: 4 }, { andaian: "jenis_kegiatan_sumur" }], catatan: "TK-9: jumlah rekap 90,5." },
  // Laba per musim: beban persiapan per lahan.
  { rentang: `${D}!I65:I67`, alasan: [{ s19: 18 }, { andaian: "masa_manfaat_milik" }, { andaian: "tahun_usaha" }], catatan: "LB-3: 1.559.295,54 per musim, bukan 2.420.000." },
  { rentang: `${D}!I69`, alasan: [{ s19: 18 }, { andaian: "masa_manfaat_milik" }, { andaian: "tahun_usaha" }], catatan: "LB-3: jumlah tiga musim." },
  { rentang: `${D}!K65:K67`, alasan: [{ s19: 18 }], catatan: "LB-5: laba musim memakai LB-3 Sawala." },
  { rentang: `${D}!K69`, alasan: [{ s19: 18 }], catatan: "LB-7: jumlah laba musim." },
  { rentang: `${D}!K71`, alasan: [{ s19: 18 }], catatan: "LB-7: laba sesudah biaya umum." },
  // Anggaran per musim: pos Operasional dipindah ke Musim Hujan.
  { rentang: `${AVR}!B3:C3`, alasan: [{ andaian: "pos_operasional_ke_musim" }], catatan: "AG-5 Musim Hujan: 21 pos, 23.146.500." },
  { rentang: `${AVR}!E3:F3`, alasan: [{ andaian: "pos_operasional_ke_musim" }], catatan: "AG-5 Musim Hujan: sisa dan persen." },
  { rentang: `${AVR}!B6:C6`, alasan: [{ andaian: "pos_operasional_ke_musim" }], catatan: "AG-5 Umum: 6 pos, 9.100.000." },
  { rentang: `${AVR}!E6:F6`, alasan: [{ andaian: "pos_operasional_ke_musim" }], catatan: "AG-5 Umum: sisa dan persen." },
  // Kelayakan dan proyeksi: perkiraan biaya akhir = maks(rencana, realisasi); biaya umum musim.
  { rentang: `${D}!F87:F88`, alasan: [{ s19: 19 }, { s19: 18 }], catatan: "KL-2 23.099.157,54 dan KL-3." },
  { rentang: `${D}!F90:F91`, alasan: [{ s19: 19 }, { s19: 18 }], catatan: "KL-4, KL-5 atas KL-2 Sawala." },
  { rentang: `${D}!F114`, alasan: [{ s19: 19 }, { s19: 18 }], catatan: "PR-3 biaya usahatani = KL-2." },
  { rentang: `${D}!F115`, alasan: [{ s19: 15 }, { andaian: "pos_operasional_ke_musim" }], catatan: "PR-3 biaya umum musim 3.750.000, bukan 1.066.332,83." },
  { rentang: `${D}!F117:F124`, alasan: [{ s19: 19 }, { s19: 15 }, { s19: 18 }], catatan: "PR-4 sampai PR-10: proyeksi laba 27.006.042,46." },
  { rentang: `${D}!I108:M119`, alasan: [{ s19: 19 }, { s19: 15 }, { s19: 18 }], catatan: "PR-11: tabel kepekaan atas biaya Sawala." },
  { rentang: `${D}!H120`, alasan: [{ s19: 19 }, { s19: 15 }, { s19: 18 }], catatan: "PR-11: keterangan tabel kepekaan." },
  // Pantau lahan: umur panen 68 HST.
  { rentang: `${AL}!D26`, alasan: [{ s19: 21 }, { andaian: "umur_panen_68" }], catatan: "PL-5 L2: panen mulai 7 Februari 2027." },
  { rentang: `${AL}!D28`, alasan: [{ s19: 21 }, { andaian: "umur_panen_68" }], catatan: "PL-5 L2: 67 hari menuju panen." },
  // Kelayakan per lahan.
  { rentang: `${AL}!C110:C111`, alasan: [{ s19: 18 }, { andaian: "masa_manfaat_milik" }], catatan: "PL-24 L1 (milik): LB-3 per lahan, 871.619,19." },
  { rentang: `${AL}!C113:E115`, alasan: [{ s19: 19 }, { s19: 18 }], catatan: "PL-26 titik impas atas PL-32." },
  { rentang: `${AL}!C117:E119`, alasan: [{ s19: 19 }, { s19: 18 }], catatan: "PL-27 estimasi laba atas PL-32." },
];

function selDijelaskan(): Map<string, Penjelasan> {
  const m = new Map<string, Penjelasan>();
  for (const p of DIFF_YANG_DIJELASKAN) {
    const [tab, rentang] = p.rentang.split("!");
    for (const sel of uraiRentang(rentang)) {
      const kunci = kunciSel(tab, sel);
      if (m.has(kunci)) throw new Error(`DIFF_YANG_DIJELASKAN: ${kunci} disebut dua kali.`);
      m.set(kunci, p);
    }
  }
  return m;
}

const teksAlasan = (a: Alasan[]): string =>
  a.map((x) => ("s19" in x ? `§19 no. ${x.s19}` : `andaian 18.11: ${x.andaian}`)).join("; ");

// ---------------------------------------------------------------------------
// Angka ATURAN 18.11
// ---------------------------------------------------------------------------

type Angka1811 = {
  kode: string;
  uraian: string;
  dok: number | string;
  /** Toleransi mutlak: setengah digit terakhir yang ditampilkan dokumen (0 untuk teks dan tanggal). */
  tol: number;
  /** true: kolom "Mode setia (Excel)" 18.11, diperiksa pada jalan setia; selain itu pada jalan aturan Sawala. */
  setia?: boolean;
  ambil: (j: JalanPenuh, unit: (kode: string) => Id) => number | string | null;
};

const T0 = 0.5;
const T1 = 0.05;
const T2 = 0.005;
const T3 = 0.0005;
const T4 = 0.00005;

function musimKe(j: JalanPenuh, i: number) {
  const s = j.k.ix.musim_produksi[i];
  const m = j.inti.laba.musim.find((x) => x.siklus_id === s.id);
  const b = j.inti.bagi_hasil.musim.find((x) => x.siklus_id === s.id);
  if (!m || !b) throw new Error(`musim produksi ke-${i + 1} tidak ada di hasil`);
  return { laba: m, bh: b };
}

function pembagi(j: JalanPenuh, unitId: Id) {
  const p = j.inti.laba.pembagi_persiapan.find((x) => x.unit_id === unitId);
  if (!p) throw new Error("pembagi persiapan lahan tidak ada");
  return p;
}

function rrMusim(j: JalanPenuh, unitId: Id) {
  const s = j.data.inti.pengaturan.siklus_berjalan_id;
  return j.inti.biaya_unit.rencana_realisasi_musim.filter((b) => b.siklus_id === s && b.unit_id === unitId);
}

const pb = (j: JalanPenuh, unitId: Id) => {
  const u = j.inti.perkiraan_biaya.unit.find((x) => x.unit_id === unitId);
  if (!u) throw new Error("lahan tidak ada di PL-32");
  return u;
};
const ku = (j: JalanPenuh, unitId: Id) => {
  const u = j.tanaman.kelayakan_unit.unit.find((x) => x.unit_id === unitId);
  if (!u) throw new Error("lahan tidak ada di kelayakan per lahan");
  return u;
};
const pantau = (j: JalanPenuh, unitId: Id) => {
  const u = j.tanaman.pantau.unit.find((x) => x.unit_id === unitId);
  if (!u) throw new Error("lahan tidak ada di pantau");
  return u;
};
const sens = (j: JalanPenuh, prod: number, harga: number) => {
  const s = j.tanaman.proyeksi.sensitivitas;
  return s.laba[s.produktivitas.indexOf(prod)]?.[s.harga.indexOf(harga)] ?? null;
};

const ANGKA_18_11: Angka1811[] = [
  // Beban persiapan (LB-3) per lahan
  ...(
    [
      ["L1", 3_227_641.71, 15, 215_176.11],
      ["L2", 1_964_790.98, 3, 654_930.33],
      ["L3", 2_067_567.31, 3, 689_189.1],
    ] as const
  ).flatMap(([l, dasar, bagi, per]): Angka1811[] => [
    { kode: "LB-3", uraian: `${l} dasar`, dok: dasar, tol: T2, ambil: (j, u) => pembagi(j, u(l)).dasar },
    { kode: "LB-3", uraian: `${l} pembagi`, dok: bagi, tol: 0, ambil: (j, u) => pembagi(j, u(l)).pembagi },
    {
      kode: "LB-3",
      uraian: `${l} per musim (Musim Hujan)`,
      dok: per,
      tol: T2,
      ambil: (j, u) => musimKe(j, 0).laba.beban_persiapan_rinci.filter((r) => r.unit_id === u(l)).reduce((a, r) => a + r.jumlah, 0),
    },
  ]),
  // Laba per musim
  ...(
    [
      [0, 5_962_002, -9_021_297.54, 3_198_998.5, -12_560_296.04],
      [1, 0, -3_059_295.54, 0, -3_399_295.54],
      [2, 0, -3_059_295.54, 0, -3_399_295.54],
    ] as const
  ).flatMap(([i, bu, lb5, lb8, bh3]): Angka1811[] => {
    const nama = `musim produksi ke-${i + 1}`;
    return [
      { kode: "LB-2", uraian: `${nama} BU langsung`, dok: bu, tol: T0, ambil: (j) => musimKe(j, i).laba.bu_langsung },
      { kode: "LB-3", uraian: `${nama} beban persiapan`, dok: 1_559_295.54, tol: T2, ambil: (j) => musimKe(j, i).laba.beban_persiapan },
      { kode: "LB-4", uraian: `${nama} bagian sewa`, dok: 1_500_000, tol: T0, ambil: (j) => musimKe(j, i).laba.bagian_sewa },
      { kode: "LB-5", uraian: `${nama} laba usahatani`, dok: lb5, tol: T2, ambil: (j) => musimKe(j, i).laba.laba_usahatani },
      { kode: "LB-8", uraian: `${nama} biaya umum musim`, dok: lb8, tol: T1, ambil: (j) => musimKe(j, i).laba.biaya_umum_musim },
      { kode: "BH-2", uraian: `${nama} penyusutan`, dok: 340_000, tol: T0, ambil: (j) => musimKe(j, i).bh.penyusutan },
      { kode: "BH-3", uraian: `${nama} laba musim`, dok: bh3, tol: T2, ambil: (j) => musimKe(j, i).bh.laba_musim },
    ];
  }),
  // Per lahan, Musim Hujan 2026/27
  ...(
    [
      ["L1", 6_145_170, 656_443.08, 6_145_170, 215_176.11, 0, 6_360_346.11, 1_272.07, 10_110_053.89],
      ["L2", 7_619_550, 4_449_498.46, 7_749_552, 654_930.33, 1_166_666.67, 9_571_148.99, 1_914.23, 11_692_851.01],
      ["L3", 6_145_140, 856_060.46, 6_145_140, 689_189.1, 333_333.33, 7_167_662.44, 1_433.53, 9_293_137.56],
    ] as const
  ).flatMap(([l, pl20, real, maks, lb3, lb4, pl32, impas, laba]): Angka1811[] => [
    { kode: "PL-20", uraian: `${l} rencana biaya musim`, dok: pl20, tol: T0, ambil: (j, u) => ku(j, u(l)).rencana_musim },
    {
      kode: "PL-33",
      uraian: `${l} realisasi BU musim (langsung + bersama)`,
      dok: real,
      tol: T2,
      ambil: (j, u) => rrMusim(j, u(l)).reduce((a, x) => a + x.realisasi, 0),
    },
    { kode: "PL-32", uraian: `${l} Σ maks(rencana, realisasi)`, dok: maks, tol: T0, ambil: (j, u) => pb(j, u(l)).bu_perkiraan },
    { kode: "LB-3", uraian: `${l} beban persiapan (PL-32)`, dok: lb3, tol: T2, ambil: (j, u) => pb(j, u(l)).beban_persiapan },
    { kode: "LB-4", uraian: `${l} bagian sewa (PL-32)`, dok: lb4, tol: T2, ambil: (j, u) => pb(j, u(l)).bagian_sewa },
    { kode: "PL-32", uraian: `${l} perkiraan biaya akhir musim`, dok: pl32, tol: T2, ambil: (j, u) => pb(j, u(l)).perkiraan_biaya_akhir },
    { kode: "PL-26", uraian: `${l} titik impas (kg)`, dok: impas, tol: T2, ambil: (j, u) => ku(j, u(l)).titik_impas.volume_kg },
    { kode: "PL-27", uraian: `${l} estimasi laba usahatani`, dok: laba, tol: T2, ambil: (j, u) => ku(j, u(l)).estimasi.laba },
  ]),
  // Kelayakan dan proyeksi
  { kode: "KL-2", uraian: "perkiraan biaya musim", dok: 23_099_157.54, tol: T2, ambil: (j) => j.tanaman.kelayakan.perkiraan_biaya },
  { kode: "KL-3", uraian: "perkiraan biaya per hektar", dok: 13_639_086.88, tol: T2, ambil: (j) => j.tanaman.kelayakan.biaya_per_ha },
  { kode: "KL-4", uraian: "titik impas volume (kg)", dok: 4_619.83, tol: T2, ambil: (j) => j.tanaman.kelayakan.impas_volume_kg },
  { kode: "KL-5", uraian: "titik impas produktivitas (ton/ha)", dok: 2.728, tol: T3, ambil: (j) => j.tanaman.kelayakan.impas_produktivitas_ton_ha },
  { kode: "PR-3", uraian: "perkiraan biaya umum musim", dok: 3_750_000, tol: T0, ambil: (j) => j.tanaman.proyeksi.biaya_umum_musim },
  { kode: "PR-3", uraian: "biaya total", dok: 27_189_157.54, tol: T2, ambil: (j) => j.tanaman.proyeksi.biaya_total },
  { kode: "PR-4", uraian: "proyeksi laba", dok: 27_006_042.46, tol: T2, ambil: (j) => j.tanaman.proyeksi.laba },
  { kode: "PR-5", uraian: "margin", dok: 0.4983, tol: T4, ambil: (j) => j.tanaman.proyeksi.margin },
  { kode: "PR-6", uraian: "R/C", dok: 1.993, tol: T3, ambil: (j) => j.tanaman.proyeksi.rc },
  { kode: "PR-7", uraian: "biaya pokok per kg", dok: 2_006.76, tol: T2, ambil: (j) => j.tanaman.proyeksi.biaya_pokok_per_kg },
  { kode: "PR-8", uraian: "titik impas produktivitas (ton/ha)", dok: 4.014, tol: T3, ambil: (j) => j.tanaman.proyeksi.impas_produktivitas_ton_ha },
  { kode: "PR-9", uraian: "bagian Pengelola", dok: 13_503_021.23, tol: T2, ambil: (j) => j.tanaman.proyeksi.bagian_pengelola },
  { kode: "PR-10", uraian: "balik modal investasi (musim)", dok: 2.133, tol: T3, ambil: (j) => j.tanaman.proyeksi.balik_modal_musim },
  { kode: "PR-11", uraian: "sensitivitas 4 ton/ha × 3.000", dok: -6_865_957.54, tol: T2, ambil: (j) => sens(j, 4, 3000) },
  { kode: "PR-11", uraian: "sensitivitas 25 ton/ha × 7.000", dok: 269_190_842.46, tol: T2, ambil: (j) => sens(j, 25, 7000) },
  // Umur panen 68 sampai 78 HST (PL-5), L2
  { kode: "PL-5", uraian: "L2 perkiraan panen mulai", dok: "2027-02-07", tol: 0, ambil: (j, u) => pantau(j, u("L2")).panen.mulai },
  { kode: "PL-5", uraian: "L2 perkiraan panen selesai", dok: "2027-02-17", tol: 0, ambil: (j, u) => pantau(j, u("L2")).panen.selesai },
  { kode: "PL-5", uraian: "L2 hari menuju panen", dok: 67, tol: 0, ambil: (j, u) => pantau(j, u("L2")).panen.hari_menuju },
  // Jumlah tabel LB-3 dan prosa L2 Penanaman
  { kode: "LB-3", uraian: "Σ dasar tiga lahan", dok: 7_260_000, tol: T2, ambil: (j) => j.inti.laba.pembagi_persiapan.reduce((a, p) => a + p.dasar, 0) },
  { kode: "PL-33", uraian: "L2 Penanaman realisasi", dok: 830_002, tol: T0, ambil: (j, u) => penanaman(j, u("L2")).realisasi },
  { kode: "PL-33", uraian: "L2 Penanaman rencana", dok: 700_000, tol: T0, ambil: (j, u) => penanaman(j, u("L2")).rencana },
  // Angka yang ditambahkan Tahap 1 (berbeda dari 18.1 sampai 18.10)
  { kode: "LB-3", uraian: "jumlah tiga musim (Dash I69)", dok: 4_677_886.63, tol: T2, ambil: (j) => j.inti.laba.total.beban_persiapan },
  { kode: "LB-7", uraian: "Σ laba usahatani (Dash K69)", dok: -15_139_888.63, tol: T2, ambil: (j) => j.inti.laba.total.laba_usahatani },
  { kode: "LB-7", uraian: "laba bersih kebun (Dash K71)", dok: -18_338_887.13, tol: T2, ambil: (j) => j.inti.laba.laba_bersih_kebun },
  { kode: "PL-24", uraian: "L1 realisasi biaya musim", dok: 871_619.19, tol: T2, ambil: (j, u) => ku(j, u("L1")).realisasi_biaya },
  { kode: "PL-24", uraian: "L1 realisasi terhadap rencana", dok: 0.1418, tol: T4, ambil: (j, u) => ku(j, u("L1")).realisasi_per_rencana },
  ...(
    [
      ["Musim Hujan", 21, 23_146_500, 0.2576],
      ["Umum", 6, 9_100_000, 3.797],
    ] as const
  ).flatMap(([m, pos, rencana, persen]): Angka1811[] => [
    { kode: "AG-5", uraian: `${m} banyaknya pos`, dok: pos, tol: 0, ambil: (j) => ag5(j, m).banyak_pos },
    { kode: "AG-5", uraian: `${m} rencana`, dok: rencana, tol: T0, ambil: (j) => ag5(j, m).rencana },
    { kode: "AG-5", uraian: `${m} persen terpakai`, dok: persen, tol: T4, ambil: (j) => ag5(j, m).persen },
  ]),
  // Kolom "Mode setia (Excel)" tabel kelayakan dan proyeksi
  ...(
    [
      ["KL-2", "perkiraan biaya musim", 21_440_500, T0, (j: JalanPenuh) => j.tanaman.kelayakan.perkiraan_biaya],
      ["KL-3", "perkiraan biaya per hektar", 12_659_718.94, T2, (j: JalanPenuh) => j.tanaman.kelayakan.biaya_per_ha],
      ["KL-4", "titik impas volume (kg)", 4_288.1, T1, (j: JalanPenuh) => j.tanaman.kelayakan.impas_volume_kg],
      ["KL-5", "titik impas produktivitas (ton/ha)", 2.532, T3, (j: JalanPenuh) => j.tanaman.kelayakan.impas_produktivitas_ton_ha],
      ["PR-3", "perkiraan biaya umum musim", 1_066_332.83, T2, (j: JalanPenuh) => j.tanaman.proyeksi.biaya_umum_musim],
      ["PR-3", "biaya total", 22_846_832.83, T2, (j: JalanPenuh) => j.tanaman.proyeksi.biaya_total],
      ["PR-4", "proyeksi laba", 31_348_367.17, T2, (j: JalanPenuh) => j.tanaman.proyeksi.laba],
      ["PR-5", "margin", 0.5784, T4, (j: JalanPenuh) => j.tanaman.proyeksi.margin],
      ["PR-6", "R/C", 2.372, T3, (j: JalanPenuh) => j.tanaman.proyeksi.rc],
      ["PR-7", "biaya pokok per kg", 1_686.26, T2, (j: JalanPenuh) => j.tanaman.proyeksi.biaya_pokok_per_kg],
      ["PR-8", "titik impas produktivitas (ton/ha)", 3.373, T3, (j: JalanPenuh) => j.tanaman.proyeksi.impas_produktivitas_ton_ha],
      ["PR-9", "bagian Pengelola", 15_674_183.58, T2, (j: JalanPenuh) => j.tanaman.proyeksi.bagian_pengelola],
      ["PR-10", "balik modal investasi (musim)", 1.837, T3, (j: JalanPenuh) => j.tanaman.proyeksi.balik_modal_musim],
      ["PR-11", "sensitivitas 4 ton/ha × 3.000", -2_523_632.83, T2, (j: JalanPenuh) => sens(j, 4, 3000)],
      ["PR-11", "sensitivitas 25 ton/ha × 7.000", 273_533_167.17, T2, (j: JalanPenuh) => sens(j, 25, 7000)],
    ] as const
  ).map(([kode, uraian, dok, tol, ambil]): Angka1811 => ({ kode, uraian: `${uraian} (mode setia)`, dok, tol, setia: true, ambil })),
];

/** Angka 18.11 yang bukan keluaran mesin (rincian prosa atau kolom masukan); dicantumkan di laporan. */
const ANGKA_18_11_BUKAN_MESIN = [
  "LB-3 per lahan: kolom \"BU persiapan langsung\" dan \"Bagian dari Umum\" (mesin hanya memberi dasar per lahan; jumlah dasar diperiksa)",
  "PR-3: rincian 3.750.000 = rencana tujuh pos Operasional 3.206.000 + kelebihan Perlengkapan Pondok 20.000 + Konsumsi 24.000 + Kerugian 500.000",
  "L2 Penanaman: kenaikan 130.002 (selisih dua angka yang diperiksa)",
];

function penanaman(j: JalanPenuh, unitId: Id) {
  const sub = j.data.inti.sub_kategori.find((s) => s.nama === "Penanaman");
  if (!sub) throw new Error("sub kategori Penanaman tidak ada di data uji");
  const rows = rrMusim(j, unitId).filter((x) => x.sub_kategori_id === sub.id);
  return { rencana: rows.reduce((a, x) => a + x.rencana, 0), realisasi: rows.reduce((a, x) => a + x.realisasi, 0) };
}

function ag5(j: JalanPenuh, musim: "Musim Hujan" | "Umum") {
  const s = musim === "Umum" ? null : j.data.inti.siklus.find((x) => x.nama.startsWith(musim));
  if (s === undefined) throw new Error(`musim ${musim} tidak ada di data uji`);
  const b = j.inti.anggaran.per_musim.find((x) => x.siklus_id === (s?.id ?? null));
  if (!b) throw new Error(`AG-5 ${musim} tidak ada di hasil`);
  return b;
}

type Hasil1811 = { a: Angka1811; mesin: number | string | null; galat: string | null; ok: boolean };

function periksa1811(jSawala: JalanPenuh, jSetia: JalanPenuh): Hasil1811[] {
  return ANGKA_18_11.map((a) => {
    const j = a.setia ? jSetia : jSawala;
    const unit = (kode: string): Id => {
      const u = j.data.inti.unit.find((x) => x.kode === kode);
      if (!u) throw new Error(`lahan ${kode} tidak ada`);
      return u.id;
    };
    try {
      const mesin = a.ambil(j, unit);
      const ok =
        typeof a.dok === "number" ? typeof mesin === "number" && Math.abs(mesin - a.dok) <= a.tol : mesin === a.dok;
      return { a, mesin, galat: null, ok };
    } catch (e) {
      return { a, mesin: null, galat: (e as Error).message, ok: false };
    }
  });
}

// ---------------------------------------------------------------------------
// Laporan Markdown
// ---------------------------------------------------------------------------

const rp = (x: number | string | null) =>
  x == null ? "-" : typeof x === "string" ? x : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(x);

function ringkasPerKeluarga(hasil: HasilSel[]): { keluarga: string; cocok: number; total: number }[] {
  const urut = SEMUA_PETA.map((p) => p.keluarga);
  const m = new Map<string, { cocok: number; total: number }>();
  for (const h of hasil) {
    const r = m.get(h.keluarga) ?? { cocok: 0, total: 0 };
    r.total++;
    if (h.sama) r.cocok++;
    m.set(h.keluarga, r);
  }
  return [...m.entries()].sort((a, b) => urut.indexOf(a[0]) - urut.indexOf(b[0])).map(([keluarga, r]) => ({ keluarga, ...r }));
}

type BedaSawala = { kunci: string; kode: string[]; excel: NilaiSel; mesin: string; penjelasan: Penjelasan | undefined };

function susunLaporan(setia: HasilSel[], beda: BedaSawala[], a1811: Hasil1811[]): string {
  const b: string[] = [];
  const ringkas = ringkasPerKeluarga(setia);
  const total = ringkas.reduce((a, r) => ({ cocok: a.cocok + r.cocok, total: a.total + r.total }), { cocok: 0, total: 0 });
  b.push("# Laporan uji mesin hitung Sawala (Tahap 1)", "");
  b.push(`Workbook acuan dibaca saat uji berjalan; hariIni = ${HARI_INI_WORKBOOK}. Berkas ini memuat angka kebun: jangan dimasukkan ke repo.`, "");
  b.push("## 1. Mode setia: kecocokan dengan Excel per keluarga", "");
  b.push(
    `Satu baris per (kode aturan, sel). Sel yang masuk dua kode dihitung dua kali: ${setia.length} perbandingan atas ${selDibandingkan(setia).size} sel berbeda.`,
    "",
  );
  b.push("| Keluarga | Cocok | Total |", "|---|---:|---:|");
  for (const r of ringkas) b.push(`| ${r.keluarga} | ${r.cocok} | ${r.total} |`);
  b.push(`| **Jumlah** | **${total.cocok}** | **${total.total}** |`, "");
  const tidak = setia.filter((h) => !h.sama);
  if (tidak.length) {
    b.push("Sel yang TIDAK cocok:", "");
    for (const h of tidak) b.push(`- ${h.s.kode} ${h.s.tab}!${h.s.sel}: Excel ${teksNilai(h.excel)}, mesin ${h.galat ?? teksNilai(h.mesin)}`);
    b.push("");
  }
  b.push("## 2. Aturan Sawala (andaian 18.11, setia: false): sel yang berbeda dari Excel", "");
  b.push(`${beda.length} sel berbeda; ${beda.filter((x) => x.penjelasan).length} dijelaskan.`, "");
  b.push("| Sel | Kode | Excel | Sawala | Sebab | Catatan |", "|---|---|---|---|---|---|");
  for (const x of beda) {
    const p = x.penjelasan;
    b.push(`| ${x.kunci} | ${x.kode.join(", ")} | ${teksNilai(x.excel)} | ${x.mesin} | ${p ? teksAlasan(p.alasan) : "**TIDAK DIJELASKAN**"} | ${p?.catatan ?? ""} |`);
  }
  b.push("", "## 3. Angka ATURAN 18.11: dokumen dibanding mesin", "");
  b.push("| Kode | Angka | Dokumen | Mesin | Cocok? |", "|---|---|---:|---:|---|");
  for (const r of a1811) b.push(`| ${r.a.kode} | ${r.a.uraian} | ${rp(r.a.dok)} | ${r.galat ?? rp(r.mesin)} | ${r.ok ? "ya" : "**TIDAK**"} |`);
  b.push("", "Angka 18.11 yang bukan keluaran mesin (tidak dibandingkan):", "");
  for (const x of ANGKA_18_11_BUKAN_MESIN) b.push(`- ${x}`);
  b.push("");
  return b.join("\n");
}

// ---------------------------------------------------------------------------
// Uji
// ---------------------------------------------------------------------------

describe("workbook acuan (laporan)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel gabungan (statis)", () => {
  it("setiap kode PETA_SEL punya tepat satu keluarga, dan setiap kode keluarga ada di PETA_SEL", () => {
    const kodePeta = new Set(PETA_SEL.map((k) => k.kode));
    const semua = SEMUA_PETA.flatMap((p) => p.kode);
    expect(semua.length, "kode ganda antar keluarga").toBe(new Set(semua).size);
    expect([...kodePeta].filter((k) => !KELUARGA_KODE.has(k)), "kode tanpa keluarga").toEqual([]);
    expect(semua.filter((k) => !kodePeta.has(k)), "kode keluarga tanpa sel").toEqual([]);
  });
});

describe.skipIf(!status.ada)("laporan kecocokan seluruh mesin", () => {
  let setia: HasilSel[];
  let sawala: HasilSel[];
  let beda: BedaSawala[];
  let a1811: Hasil1811[];

  beforeAll(async () => {
    const acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    const jSetia = jalankan(baca, baca.data, acuan, true);
    setia = bandingkanSemua(jSetia, acuan);
    const jSawala = jalankan(baca, andaianSawala(baca.data), acuan, false);
    sawala = bandingkanSemua(jSawala, acuan);
    a1811 = periksa1811(jSawala, jSetia);
    const dijelaskan = selDijelaskan();
    const perSel = new Map<string, HasilSel[]>();
    for (const h of sawala) {
      const kunci = kunciSel(h.s.tab, h.s.sel);
      perSel.set(kunci, [...(perSel.get(kunci) ?? []), h]);
    }
    beda = [...perSel.entries()]
      .filter(([, hs]) => hs.some((h) => !h.sama))
      .map(([kunci, hs]) => ({
        kunci,
        kode: hs.filter((h) => !h.sama).map((h) => h.s.kode),
        excel: hs[0].excel,
        mesin: [...new Set(hs.filter((h) => !h.sama).map((h) => h.galat ?? teksNilai(h.mesin)))].join(" / "),
        penjelasan: dijelaskan.get(kunci),
      }));
  }, 300_000);

  it("mode setia: setiap sel PETA_SEL (semua keluarga) sama dengan nilai tersimpan Excel", () => {
    const ringkas = ringkasPerKeluarga(setia);
    console.log(
      "Kecocokan mode setia per keluarga:\n" +
        ringkas.map((r) => `  ${r.keluarga.padEnd(13)} ${String(r.cocok).padStart(4)} / ${r.total}`).join("\n") +
        `\n  ${"JUMLAH".padEnd(13)} ${String(ringkas.reduce((a, r) => a + r.cocok, 0)).padStart(4)} / ${setia.length} perbandingan, ` +
        `${selDibandingkan(setia).size} sel berbeda`,
    );
    const tidak = setia.filter((h) => !h.sama).map((h) => `${h.s.kode} ${h.s.tab}!${h.s.sel}: Excel ${teksNilai(h.excel)}, mesin ${h.galat ?? teksNilai(h.mesin)}`);
    expect(tidak).toEqual([]);
    expect(setia.length).toBe(uraiPeta().length);
  });

  it("mode setia: himpunan sel berbeda yang dibandingkan = sel PETA_SEL di luar SEL_TANPA_ATURAN dan SEL_DIKECUALIKAN", () => {
    const dibandingkan = selDibandingkan(setia);
    const seharusnya = selSeharusnyaDibandingkan();
    expect([...seharusnya].filter((x) => !dibandingkan.has(x)), "sel peta yang tidak dibandingkan").toEqual([]);
    expect([...dibandingkan].filter((x) => !seharusnya.has(x)), "sel dibandingkan di luar peta").toEqual([]);
    expect(dibandingkan.size).toBe(seharusnya.size);
  });

  it("aturan Sawala: setiap sel yang berbeda dari Excel dijelaskan (§19 atau andaian 18.11)", () => {
    console.log(`Aturan Sawala: ${beda.length} sel berbeda dari Excel, semuanya harus dijelaskan.`);
    const tak = beda.filter((x) => !x.penjelasan).map((x) => `${x.kunci} [${x.kode.join(",")}]: Excel ${teksNilai(x.excel)}, Sawala ${x.mesin}`);
    expect(tak).toEqual([]);
  });

  it("aturan Sawala: tidak ada sel di DIFF_YANG_DIJELASKAN yang ternyata sama dengan Excel (peta tidak usang)", () => {
    const berbeda = new Set(beda.map((x) => x.kunci));
    const usang = [...selDijelaskan().keys()].filter((k) => !berbeda.has(k));
    expect(usang).toEqual([]);
  });

  it("ATURAN 18.11: setiap angka dokumen sama dengan mesin (toleransi setengah digit terakhir)", () => {
    const salah = a1811.filter((r) => !r.ok).map((r) => `${r.a.kode} ${r.a.uraian}: dokumen ${r.a.dok}, mesin ${r.galat ?? r.mesin}`);
    expect(salah).toEqual([]);
    expect(a1811.length).toBe(ANGKA_18_11.length);
  });

  it("laporan Markdown ditulis hanya bila SAWALA_TULIS_LAPORAN diatur (di luar repo)", () => {
    const isi = susunLaporan(setia, beda, a1811);
    expect(isi).toContain("## 3. Angka ATURAN 18.11");
    const jalur = tulisLaporanUji(isi);
    if (jalur) console.log(`Laporan uji ditulis ke ${jalur}`);
  });
});
