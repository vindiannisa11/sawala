/**
 * Pembaca workbook Excel KHUSUS UJI (keputusan pemilik: Sawala tidak punya impor atau ekspor Excel).
 *
 * `bacaWorkbook(jalur)` membangun DataHitung (dan data Modul Tanaman) dari sel ISIAN workbook saja, menurut peta
 * workbook (scratchpad tahap1/peta-excel.md). Hasil rumus tidak pernah dipakai sebagai data; nilai tersimpan hanya
 * dipakai sebagai oracle (acuan.ts). Kode di src/ tidak pernah mengimpor berkas ini.
 *
 * Bentuk data = "Excel apa adanya", siap untuk mode setia:
 * - Nilai mentah: rupiah pecahan dipertahankan (19.999,5); `?` menjadi null; transaksi tidak membawa `jumlah`
 *   (kolom K berumus), sehingga TX-1 menghitung kuantitas × harga satuan.
 * - Lahan "Umum" menjadi lingkup_unit 'umum', "?" menjadi 'belum'. Musim "Umum" menjadi siklus_id null.
 * - Status Update Harian: hanya "Rencana" yang rencana; selain itu (termasuk kosong) selesai, seperti `<>"Rencana"`.
 * - Jenis kegiatan di luar daftar Daftar!AA ("Sumur") menjadi jenis_kegiatan_id null dan dicatat di `luar_daftar`.
 * - Pencocokan nama seperti MATCH/SUMIFS Excel: tanpa membedakan huruf besar-kecil (satuan "Kg" = "kg").
 * - Pengaturan dari Daftar!H8:H13: "Pengelola ikut menanggung rugi? = Tidak" menjadi `ditanggung_pemodal`.
 * - Umur panen 66 dan 78 HST (Analisis Lahan C10:C11). Musim "Musim selesai? = Ya" menjadi status 'ditutup' TANPA
 *   baris tutup_buku (mesin menghitung ulang seperti Excel).
 * - Satu tahun usaha (struktur wajib DataHitung); Excel tidak mengenal tahun usaha, sehingga transaksi dan hutang
 *   tidak ditautkan ke tahun usaha. Cicilan hutang tidak ditautkan ke hutang (Excel mencocokkan lewat teks).
 *   Penautan itu andaian aturan Sawala (andaian.ts).
 * - Baris tanam: satu per lahan aktif pada musim berjalan (Dashboard F63), tanggal dari Daftar N (atau kosong),
 *   karena Excel memakai satu tanggal tanam per lahan untuk musim berjalan.
 *
 * Id stabil: nomor bukti untuk transaksi ("TR-001"); "Tab!sel" atau "Tab!baris" untuk baris lain ("Daftar!J3",
 * "UH!9", "RA!14"). `mentah.asal` mencatat sel asal tiap id.
 */
import {
  AMBANG_BAWAAN,
  MASUKAN_MODUL_KOSONG,
  memuatTeksSetia,
  samaTeksSetia,
  type AnggaranPosHitung,
  type AnggaranPosUnitHitung,
  type AsetHitung,
  type BahanHitung,
  type CaraKuantitas,
  type CaraPembulatan,
  type DanaOperasionalHitung,
  type DataHitung,
  type HutangHitung,
  type Id,
  type JenisAkuntansi,
  type JenisKegiatanHitung,
  type KategoriHitung,
  type KegiatanHitung,
  type LingkupUnit,
  type PemakaianBahanHitung,
  type PenjualanHitung,
  type PeranKategori,
  type PerlakuanRugi,
  type SatuanBeli,
  type SatuanHitung,
  type SiklusHitung,
  type StatusTransaksi,
  type SubKategoriHitung,
  type TahunUsahaHitung,
  type Tanggal,
  type TerkaitHutang,
  type TransaksiHitung,
  type UnitHitung,
} from "@/inti/hitung";
import type {
  DataTanaman,
  FaseTanamHitung,
  JenisKerjaHitung,
  ParameterTanamHitung,
  TanamHitung,
  TimelineHitung,
} from "@/modul/tanaman/hitung/jenis";
import { masukanIntiTanaman } from "@/modul/tanaman/hitung";
import { muatBuku, lembar, nilaiSel, berumus, rumusSel, barisTerakhir, type Buku, type NilaiSel } from "./buku";

// ===========================================================================
// Bentuk keluaran
// ===========================================================================

/** Data hitung dari workbook: inti, Modul Tanaman, dan isian yang tidak ada di daftar Excel. */
export type DataAcuan = {
  inti: DataHitung;
  tanaman: DataTanaman;
  /** Isian yang tidak ditemukan di daftarnya. Mode setia membiarkan rujukannya kosong (Excel tidak menghitungnya). */
  luar_daftar: { kegiatan_jenis: { kegiatan_id: Id; teks: string }[] };
};

export type JenisPeringatan =
  | "tidak_di_daftar"
  | "kategori_tidak_cocok"
  | "nilai_tidak_sah"
  | "nomor_bukti_ganda"
  | "kuantitas_tidak_cocok"
  | "golongan_ganda";

export type Peringatan = { tab: string; sel: string; jenis: JenisPeringatan; teks: string };

/** Bantuan per tab dan catatan mentah pembacaan. */
export type MentahWorkbook = {
  jalur: string;
  /** Nilai sel apa adanya (sel berumus: nilai tersimpan). Hanya untuk pemeriksaan uji, bukan untuk data. */
  sel(tab: string, alamat: string): NilaiSel;
  /** Semua hal ganjil yang ditemui pembaca; uji memastikan isinya hanya yang sudah diketahui. */
  peringatan: Peringatan[];
  /** Sel berumus di kolom isian yang dibaca sebagai isian (misalnya Update Harian!M26 `=4/5`). */
  isian_berumus: string[];
  /** Baris yang diabaikan karena bukan data (misalnya Transaksi!A1018: tanggal tanpa nomor bukti). */
  diabaikan: string[];
  /** Sel asal tiap id. */
  asal: Record<Id, string>;
  /** Kategori yang diketik di kolom C Transaksi, per id transaksi (Excel merekap per kategori dari teks ini). */
  transaksi_kategori_teks: Record<Id, string | null>;
  /** Analisis Lahan!C123: lahan terpilih untuk kartu lahan (PL-28..31). */
  lahan_terpilih_kartu: Id | null;
};

export type HasilBaca = { data: DataAcuan; mentah: MentahWorkbook };

// ===========================================================================
// Tata letak workbook (peta-excel.md)
// ===========================================================================

const TAB = {
  daftar: "Daftar",
  transaksi: "Transaksi",
  uh: "Update Harian",
  hdo: "Hutang & Dana Operasional",
  pp: "Panen & Penjualan",
  ra: "Rencana Anggaran",
  tt: "Timeline Tanam",
  dash: "Dashboard",
  al: "Analisis Lahan",
  ns: "Neraca & Stok Saprodi",
} as const;

/** Batas rentang rumus Excel (peta-excel.md §8 #14): data di luar batas ini tidak dihitung Excel. */
const BATAS = { transaksi: 1006, uh: 1017, hdo: 200, pp: 1000, ra: 1003, tt: 59, daftar: 60 } as const;

/** Kolom kuantitas per lahan di Rencana Anggaran: F..K = lahan slot 1..6 (Daftar J2..J7). */
const KOLOM_LAHAN_RA = ["F", "G", "H", "I", "J", "K"] as const;

/** Peran kategori menurut nama kategori Excel (rumus Excel menulis nama ini langsung, ATURAN §0). */
const PERAN_MENURUT_NAMA: [string, PeranKategori][] = [
  ["Tanah", "tanah"],
  ["Tenaga Kerja", "tenaga_kerja"],
  ["Saprodi", "saprodi"],
  ["Alat", "alat"],
  ["Infrastruktur", "infrastruktur"],
  ["Sewa", "sewa"],
  ["Kasbon Pengelola", "kasbon_pengelola"],
];

const JENIS_MENURUT_TEKS: [string, JenisAkuntansi][] = [
  ["Investasi", "investasi"],
  ["Biaya Usahatani", "biaya_usahatani"],
  ["Biaya Umum", "biaya_umum"],
  ["Piutang Pengelola", "piutang_pengelola"],
];

const STATUS_MENURUT_TEKS: [string, StatusTransaksi][] = [
  ["Lunas", "lunas"],
  ["DP", "dp"],
  ["Kasbon", "kasbon"],
  ["Belum Bayar", "belum_bayar"],
  ["Cicilan Hutang", "cicilan_hutang"],
];

/** Nama fase dan jenis kerja tertulis di dalam rumus Excel (AL C25, TT R10); ambangnya isian di AL C12:C14. */
const NAMA_FASE = { awal: "Vegetatif awal", vegetatif: "Vegetatif", berbunga: "Berbunga", pengisian: "Pengisian biji", panen: "Panen" };

const ID_TAHUN_USAHA = "TU-2026-2027";
export const TAHUN_USAHA_ACUAN: TahunUsahaHitung = { id: ID_TAHUN_USAHA, nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" };

// ===========================================================================
// Bantu nilai
// ===========================================================================

function teks(n: NilaiSel): string | null {
  if (n.t === "teks") return n.v.trim() === "" ? null : n.v;
  if (n.t === "angka") return String(n.v);
  return null;
}

function angka(n: NilaiSel): number | null {
  return n.t === "angka" ? n.v : null;
}

function adaIsi(n: NilaiSel): boolean {
  return n.t !== "kosong" && !(n.t === "teks" && n.v.trim() === "");
}

function tandaTanya(n: NilaiSel): boolean {
  return n.t === "teks" && n.v.trim() === "?";
}

/** Serial tanggal Excel (sistem 1900) menjadi 'YYYY-MM-DD'. */
function dariSerial(serial: number): Tanggal {
  return new Date(Math.round((serial - 25569) * 86400000)).toISOString().slice(0, 10);
}

function tanggal(n: NilaiSel): Tanggal | null {
  if (n.t === "tanggal") return n.v;
  if (n.t === "angka") return dariSerial(n.v);
  return null;
}

function cariNama<T>(xs: readonly T[], nama: string | null, ambil: (x: T) => string): T | undefined {
  if (nama == null) return undefined;
  return xs.find((x) => samaTeksSetia(ambil(x), nama));
}

function cariPasangan<T>(pasangan: readonly [string, T][], nama: string | null): T | undefined {
  if (nama == null) return undefined;
  return pasangan.find(([n]) => samaTeksSetia(n, nama))?.[1];
}

// ===========================================================================
// Pembaca
// ===========================================================================

class Pembaca {
  readonly peringatan: Peringatan[] = [];
  readonly isian_berumus = new Set<string>();
  readonly diabaikan: string[] = [];
  readonly asal: Record<Id, string> = {};

  constructor(private readonly buku: Buku) {}

  sel(tab: string, alamat: string): NilaiSel {
    return nilaiSel(lembar(this.buku, tab), alamat);
  }

  /** Sel isian: sel berumus di kolom isian dibaca sebagai isian (hasilnya), dan dicatat. */
  isian(tab: string, alamat: string): NilaiSel {
    const ws = lembar(this.buku, tab);
    if (berumus(ws, alamat)) this.isian_berumus.add(`${tab}!${alamat}`);
    return nilaiSel(ws, alamat);
  }

  /** Sel diketik (bukan rumus). Kolom campuran Rencana Anggaran membedakan isian dari rumus lewat ini. */
  diketik(tab: string, alamat: string): NilaiSel | null {
    const ws = lembar(this.buku, tab);
    return berumus(ws, alamat) ? null : nilaiSel(ws, alamat);
  }

  berumus(tab: string, alamat: string): boolean {
    return berumus(lembar(this.buku, tab), alamat);
  }

  rumus(tab: string, alamat: string): string | null {
    return rumusSel(lembar(this.buku, tab), alamat);
  }

  barisAkhir(tab: string, batas: number): number {
    return Math.min(batas, barisTerakhir(lembar(this.buku, tab)));
  }

  catat(tab: string, sel: string, jenis: JenisPeringatan, t: string): void {
    this.peringatan.push({ tab, sel, jenis, teks: t });
  }

  asalId(id: Id, asal: string): Id {
    this.asal[id] = asal;
    return id;
  }
}

/** Satuan: Excel tidak punya daftar satuan; daftar dibangun dari teks yang dipakai, tanpa membedakan huruf. */
class DaftarSatuan {
  readonly isi: SatuanHitung[] = [];
  id(nama: string | null): Id | null {
    if (nama == null) return null;
    const ada = this.isi.find((s) => samaTeksSetia(s.nama, nama));
    if (ada) return ada.id;
    const id = `satuan:${nama.trim().toLocaleLowerCase("id-ID")}`;
    this.isi.push({ id, nama: nama.trim(), tanda_hok: samaTeksSetia(nama, "HOK"), urutan: this.isi.length + 1, aktif: true });
    return id;
  }
}

/** Membaca workbook acuan menjadi DataAcuan (lihat keterangan berkas). */
export async function bacaWorkbook(jalur: string): Promise<HasilBaca> {
  const buku = await muatBuku(jalur);
  const p = new Pembaca(buku);
  const satuan = new DaftarSatuan();

  // ---- Daftar --------------------------------------------------------------
  const D = TAB.daftar;
  const barisIsi = (kolom: string, dari = 2): number[] => {
    const hasil: number[] = [];
    for (let r = dari; r <= BATAS.daftar; r++) if (adaIsi(p.sel(D, `${kolom}${r}`))) hasil.push(r);
    return hasil;
  };

  const kategori: KategoriHitung[] = barisIsi("B").map((r, i) => {
    const nama = teks(p.isian(D, `B${r}`))!;
    return { id: p.asalId(`Daftar!B${r}`, `Daftar!B${r}`), nama, peran: cariPasangan(PERAN_MENURUT_NAMA, nama) ?? null, urutan: i + 1, aktif: true };
  });

  const sub_kategori: SubKategoriHitung[] = [];
  for (const r of barisIsi("P")) {
    const nama = teks(p.isian(D, `P${r}`))!;
    const indukTeks = teks(p.isian(D, `Q${r}`));
    const jenisTeks = teks(p.isian(D, `R${r}`));
    const induk = cariNama(kategori, indukTeks, (k) => k.nama);
    const jenis = cariPasangan(JENIS_MENURUT_TEKS, jenisTeks);
    if (!induk || !jenis) {
      p.catat(D, `P${r}`, "tidak_di_daftar", `Sub kategori "${nama}": induk "${indukTeks}" atau jenis "${jenisTeks}" tidak dikenal`);
      continue;
    }
    sub_kategori.push({ id: p.asalId(`Daftar!P${r}`, `Daftar!P${r}`), kategori_id: induk.id, nama, jenis, urutan: sub_kategori.length + 1, aktif: true });
  }

  const bahan: BahanHitung[] = [];
  for (const r of barisIsi("T")) {
    const nama = teks(p.isian(D, `T${r}`))!;
    const pakai = satuan.id(teks(p.isian(D, `U${r}`)));
    if (!pakai) {
      p.catat(D, `U${r}`, "nilai_tidak_sah", `Bahan "${nama}" tanpa satuan pakai`);
      continue;
    }
    const isi = p.isian(D, `W${r}`);
    if (adaIsi(isi) && !tandaTanya(isi) && angka(isi) == null) p.catat(D, `W${r}`, "nilai_tidak_sah", `Isi per kemasan "${teks(isi)}"`);
    bahan.push({
      id: p.asalId(`Daftar!T${r}`, `Daftar!T${r}`),
      nama,
      satuan_pakai_id: pakai,
      kemasan_beli_id: satuan.id(teks(p.isian(D, `V${r}`))),
      isi_per_kemasan: angka(isi),
      batas_menipis: angka(p.isian(D, `X${r}`)),
      stok_awal: angka(p.isian(D, `Y${r}`)) ?? 0,
      urutan: bahan.length + 1,
      aktif: true,
    });
  }

  // TK-11 mode Excel: jenis kegiatan pertama dalam daftar adalah olah lahan (Dashboard K139 = K128).
  const jenis_kegiatan: JenisKegiatanHitung[] = barisIsi("AA").map((r, i) => ({
    id: p.asalId(`Daftar!AA${r}`, `Daftar!AA${r}`),
    nama: teks(p.isian(D, `AA${r}`))!,
    tanda_olah_lahan: i === 0,
    urutan: i + 1,
    aktif: true,
  }));

  // Lahan: Daftar J2:J7 (enam slot tetap). Aktif = luas berupa angka (COUNT(L2:L7)).
  const unit: UnitHitung[] = [];
  const tanggalTanam = new Map<Id, { tanggal: Tanggal | null; sel: string }>();
  for (let r = 2; r <= 7; r++) {
    const kode = teks(p.isian(D, `J${r}`));
    if (!kode) continue;
    const id = p.asalId(`Daftar!J${r}`, `Daftar!J${r}`);
    const kepTeks = teks(p.isian(D, `K${r}`));
    const kepemilikan = samaTeksSetia(kepTeks, "Milik") ? "milik" : samaTeksSetia(kepTeks, "Sewa") ? "sewa" : null;
    if (kepTeks && !kepemilikan) p.catat(D, `K${r}`, "nilai_tidak_sah", `Status lahan "${kepTeks}"`);
    const luas = angka(p.isian(D, `L${r}`));
    unit.push({ id, kode, nama: null, kepemilikan, ukuran: luas, aktif: luas != null, urutan: r - 1 });
    const n = p.isian(D, `N${r}`);
    if (adaIsi(n) && !tandaTanya(n) && tanggal(n) == null) p.catat(D, `N${r}`, "nilai_tidak_sah", `Tanggal tanam "${teks(n)}"`);
    tanggalTanam.set(id, { tanggal: tanggal(n), sel: `N${r}` });
  }
  const slotLahan = new Map<number, UnitHitung>(unit.map((u) => [u.urutan, u]));

  // Musim: Daftar D. Produksi = yang dirujuk Dashboard B65:B68 (=Daftar!$D$n); flag di E (selesai) dan F (tanggung).
  const musimBerjalanTeks = teks(p.isian(TAB.dash, "F63"));
  const flagMusim = new Map<number, { selesai: boolean; tanggung: boolean }>();
  for (let r = 65; r <= 68; r++) {
    const m = /^Daftar!\$?D\$?(\d+)$/i.exec(p.rumus(TAB.dash, `B${r}`) ?? "");
    if (!m) continue;
    flagMusim.set(Number(m[1]), {
      selesai: samaTeksSetia(teks(p.isian(TAB.dash, `E${r}`)), "Ya"),
      tanggung: samaTeksSetia(teks(p.isian(TAB.dash, `F${r}`)), "Ya"),
    });
  }
  const siklus: SiklusHitung[] = [];
  for (const r of barisIsi("D")) {
    const nama = teks(p.isian(D, `D${r}`))!;
    if (samaTeksSetia(nama, "Umum")) continue;
    const f = flagMusim.get(r);
    const berjalan = samaTeksSetia(nama, musimBerjalanTeks);
    siklus.push({
      id: p.asalId(`Daftar!D${r}`, `Daftar!D${r}`),
      nama,
      komoditas: null,
      jenis: f ? "produksi" : "persiapan",
      tahun_usaha_id: ID_TAHUN_USAHA,
      tanggung_biaya_bersama: f?.tanggung ?? false,
      status: f?.selesai ? "ditutup" : f && !berjalan ? "rencana" : "terbuka",
      tanggal_buka: null,
      tanggal_tutup: null,
      gagal_panen: false,
      urutan: siklus.length + 1,
    });
  }
  const siklusBerjalan = cariNama(siklus, musimBerjalanTeks, (s) => s.nama) ?? null;
  if (musimBerjalanTeks && !siklusBerjalan) p.catat(TAB.dash, "F63", "tidak_di_daftar", `Musim berjalan "${musimBerjalanTeks}"`);

  const H = (r: number) => p.isian(D, `H${r}`);
  const perlakuan_rugi: PerlakuanRugi = samaTeksSetia(teks(H(12)), "Ya") ? "dibagi_porsi" : "ditanggung_pemodal";
  const pengaturan: DataHitung["pengaturan"] = {
    upah_per_hok: angka(H(8)) ?? 0,
    porsi_pengelola: angka(H(9)) ?? 0,
    potong_biaya_umum: samaTeksSetia(teks(H(10)), "Ya"),
    potong_penyusutan: samaTeksSetia(teks(H(11)), "Ya"),
    perlakuan_rugi,
    jatah_pribadi_per_minggu: angka(H(13)),
    // Excel: umur aset dalam musim = umur tahun × 3 (NS F39:F42).
    siklus_per_tahun: 3,
    // Tidak ada di Excel; nilai bawaan skema (andaianMasaManfaatMilik menegaskannya).
    masa_manfaat_persiapan_milik_tahun: 5,
    siklus_berjalan_id: siklusBerjalan?.id ?? null,
    ambang_sorotan: { ...AMBANG_BAWAAN },
  };

  // Rujukan teks yang dipakai banyak tab.
  const lingkupLahan = (tab: string, alamat: string, n: NilaiSel): { lingkup_unit: LingkupUnit; unit_id: Id | null } => {
    const t = teks(n);
    if (t == null) throw new Error(`${tab}!${alamat}: lahan kosong tidak bisa dinyatakan (Excel tidak menghitungnya di kolom mana pun).`);
    if (samaTeksSetia(t, "Umum")) return { lingkup_unit: "umum", unit_id: null };
    if (t.trim() === "?") return { lingkup_unit: "belum", unit_id: null };
    const u = cariNama(unit, t, (x) => x.kode);
    if (!u) {
      p.catat(tab, alamat, "tidak_di_daftar", `Lahan "${t}"`);
      return { lingkup_unit: "belum", unit_id: null };
    }
    return { lingkup_unit: "unit", unit_id: u.id };
  };
  const siklusDari = (tab: string, alamat: string, n: NilaiSel): Id | null => {
    const t = teks(n);
    if (t == null || samaTeksSetia(t, "Umum")) return null;
    const s = cariNama(siklus, t, (x) => x.nama);
    if (!s) p.catat(tab, alamat, "tidak_di_daftar", `Musim "${t}"`);
    return s?.id ?? null;
  };
  const unitDari = (tab: string, alamat: string, n: NilaiSel): Id | null => {
    const t = teks(n);
    if (t == null || samaTeksSetia(t, "Umum") || t.trim() === "?") return null;
    const u = cariNama(unit, t, (x) => x.kode);
    if (!u) p.catat(tab, alamat, "tidak_di_daftar", `Lahan "${t}"`);
    return u?.id ?? null;
  };
  const bahanDari = (tab: string, alamat: string, n: NilaiSel): BahanHitung | null => {
    const t = teks(n);
    if (t == null) return null;
    const b = cariNama(bahan, t, (x) => x.nama);
    if (!b) p.catat(tab, alamat, "tidak_di_daftar", `Bahan "${t}"`);
    return b ?? null;
  };
  const satuanBeliDari = (b: BahanHitung, satuanTeks: string | null): SatuanBeli | null => {
    if (satuanTeks == null) return null;
    const pakai = satuan.isi.find((s) => s.id === b.satuan_pakai_id);
    const kemasan = satuan.isi.find((s) => s.id === b.kemasan_beli_id);
    if (pakai && samaTeksSetia(pakai.nama, satuanTeks)) return "pakai";
    if (kemasan && samaTeksSetia(kemasan.nama, satuanTeks)) return "kemasan";
    return null;
  };

  // ---- Neraca: aset tetap (B39 dst.: No. Bukti, nama, umur) ----------------
  const aset: AsetHitung[] = [];
  const asetMenurutBukti = new Map<string, Id>();
  for (let r = 39; r <= 60; r++) {
    const bukti = teks(p.isian(TAB.ns, `B${r}`));
    if (!bukti) break;
    const id = p.asalId(`NS!B${r}`, `${TAB.ns}!B${r}`);
    aset.push({ id, nama: teks(p.isian(TAB.ns, `C${r}`)) ?? bukti, umur_tahun: angka(p.isian(TAB.ns, `E${r}`)) });
    for (const b of bukti.split(",").map((x) => x.trim()).filter(Boolean)) asetMenurutBukti.set(b.toUpperCase(), id);
  }

  // ---- Transaksi -------------------------------------------------------------
  const T = TAB.transaksi;
  const transaksi: TransaksiHitung[] = [];
  const transaksi_kategori_teks: Record<Id, string | null> = {};
  const buktiTerpakai = new Set<string>();
  for (let r = 2; r <= p.barisAkhir(T, Math.max(BATAS.transaksi, 2000)); r++) {
    const bukti = teks(p.isian(T, `B${r}`));
    if (!bukti) {
      if (["A", "C", "D", "E", "F", "G", "I", "J"].some((k) => adaIsi(p.sel(T, `${k}${r}`)))) p.diabaikan.push(`${T}!${r}`);
      continue;
    }
    if (r > BATAS.transaksi) {
      p.diabaikan.push(`${T}!${r}`);
      continue;
    }
    let id = bukti;
    if (buktiTerpakai.has(bukti.toUpperCase())) {
      p.catat(T, `B${r}`, "nomor_bukti_ganda", bukti);
      id = `${bukti}#${r}`;
    }
    buktiTerpakai.add(bukti.toUpperCase());
    p.asalId(id, `${T}!${r}`);

    const tgl = tanggal(p.isian(T, `A${r}`));
    if (!tgl) throw new Error(`${T}!A${r}: tanggal transaksi ${bukti} kosong atau tidak sah.`);
    const subTeks = teks(p.isian(T, `D${r}`));
    const sub = cariNama(sub_kategori, subTeks, (s) => s.nama);
    if (subTeks && !sub) p.catat(T, `D${r}`, "tidak_di_daftar", `Sub kategori "${subTeks}"`);
    const katTeks = teks(p.isian(T, `C${r}`));
    transaksi_kategori_teks[id] = katTeks;
    if (sub) {
      const induk = kategori.find((k) => k.id === sub.kategori_id);
      if (!samaTeksSetia(induk?.nama, katTeks)) {
        p.catat(T, `C${r}`, "kategori_tidak_cocok", `Kategori "${katTeks}" untuk sub kategori "${sub.nama}"`);
      }
    }
    const statusTeks = teks(p.isian(T, `L${r}`));
    const status = cariPasangan(STATUS_MENURUT_TEKS, statusTeks);
    if (!status) p.catat(T, `L${r}`, "tidak_di_daftar", `Status "${statusTeks}"`);
    const sumberTeks = teks(p.isian(T, `P${r}`));
    const sumber_dana = samaTeksSetia(sumberTeks, "Dana Operasional Pengelola") ? "dana_operasional" : "kas_pemodal";
    if (sumberTeks && sumber_dana === "kas_pemodal" && !samaTeksSetia(sumberTeks, "Kas")) {
      p.catat(T, `P${r}`, "tidak_di_daftar", `Sumber dana "${sumberTeks}"`);
    }
    const satuanTeks = teks(p.isian(T, `H${r}`));
    const b = bahanDari(T, `O${r}`, p.isian(T, `O${r}`));
    const satuan_beli = b ? satuanBeliDari(b, satuanTeks) : null;
    if (b && !satuan_beli) p.catat(T, `H${r}`, "tidak_di_daftar", `Satuan "${satuanTeks}" bukan satuan pakai/kemasan ${b.nama}`);
    // Kolom K berumus (=I×J); hanya nilai yang DIKETIK di K yang menjadi jumlah.
    const k = p.diketik(T, `K${r}`);
    const asetId = asetMenurutBukti.get(bukti.toUpperCase()) ?? null;
    if (asetId) asetMenurutBukti.delete(bukti.toUpperCase());
    transaksi.push({
      id,
      tanggal: tgl,
      no_bukti: bukti,
      sub_kategori_id: sub?.id ?? null,
      ...lingkupLahan(T, `E${r}`, p.isian(T, `E${r}`)),
      siklus_id: siklusDari(T, `F${r}`, p.isian(T, `F${r}`)),
      tahun_usaha_id: null,
      uraian: teks(p.isian(T, `G${r}`)),
      satuan_id: satuan.id(satuanTeks),
      kuantitas: angka(p.isian(T, `I${r}`)),
      harga_satuan: angka(p.isian(T, `J${r}`)),
      jumlah: k ? angka(k) : null,
      status: status ?? "lunas",
      dibayar_ke: teks(p.isian(T, `M${r}`)),
      sumber_dana,
      bahan_id: b?.id ?? null,
      satuan_beli,
      hutang_id: null,
      aset_id: asetId,
    });
  }
  for (const sisa of asetMenurutBukti.keys()) p.catat(TAB.ns, "B39", "tidak_di_daftar", `No. Bukti aset "${sisa}" tidak ada di Transaksi`);

  // ---- Hutang & Dana Operasional ---------------------------------------------
  const HD = TAB.hdo;
  const hutang: HutangHitung[] = [];
  const dana_operasional: DanaOperasionalHitung[] = [];
  for (let r = 2; r <= p.barisAkhir(HD, BATAS.hdo); r++) {
    const jenis = teks(p.isian(HD, `B${r}`));
    if (!jenis) continue;
    const tgl = tanggal(p.isian(HD, `A${r}`));
    if (!tgl) throw new Error(`${HD}!A${r}: tanggal kosong atau tidak sah.`);
    const jumlahN = p.isian(HD, `E${r}`);
    if (angka(jumlahN) == null) p.catat(HD, `E${r}`, "nilai_tidak_sah", `Jumlah "${teks(jumlahN)}"`);
    const uraian = teks(p.isian(HD, `D${r}`));
    const id = p.asalId(`HDO!${r}`, `${HD}!${r}`);
    if (samaTeksSetia(jenis, "Hutang")) {
      // HT-6 Excel: "*pembayaran tanah*" → tanah (NS D22), "*sewa*" → sewa (NS D23), selain itu lainnya.
      const tanah = memuatTeksSetia(uraian, "pembayaran tanah");
      const sewa = memuatTeksSetia(uraian, "sewa");
      if (tanah && sewa) p.catat(HD, `D${r}`, "golongan_ganda", `Uraian "${uraian}" cocok dengan tanah dan sewa`);
      const terkait: TerkaitHutang = tanah ? "tanah" : sewa ? "sewa" : "lainnya";
      hutang.push({
        id,
        tanggal: tgl,
        pihak: teks(p.isian(HD, `C${r}`)) ?? "",
        uraian,
        jumlah_awal: angka(jumlahN) ?? 0,
        jatuh_tempo: tanggal(p.isian(HD, `H${r}`)),
        terkait,
        tahun_usaha_id: null,
        unit_id: null,
        transaksi_asal_id: null,
      });
    } else if (samaTeksSetia(jenis, "Dana Operasional")) {
      dana_operasional.push({ id, tanggal: tgl, jumlah: angka(jumlahN) ?? 0, uraian });
    } else {
      p.catat(HD, `B${r}`, "tidak_di_daftar", `Jenis "${jenis}"`);
    }
  }

  // ---- Update Harian -----------------------------------------------------------
  const U = TAB.uh;
  const kegiatan: KegiatanHitung[] = [];
  const pemakaian_bahan: PemakaianBahanHitung[] = [];
  const luarDaftarJenis: { kegiatan_id: Id; teks: string }[] = [];
  for (let r = 3; r <= p.barisAkhir(U, BATAS.uh); r++) {
    if (!["A", "C", "E", "F", "G", "H", "I"].some((k) => adaIsi(p.sel(U, `${k}${r}`)))) continue;
    const tgl = tanggal(p.isian(U, `A${r}`));
    if (!tgl) throw new Error(`${U}!A${r}: tanggal kosong atau tidak sah.`);
    const id = p.asalId(`UH!${r}`, `${U}!${r}`);
    const jenisTeks = teks(p.isian(U, `F${r}`));
    const jenis = cariNama(jenis_kegiatan, jenisTeks, (j) => j.nama);
    if (jenisTeks && !jenis) {
      p.catat(U, `F${r}`, "tidak_di_daftar", `Jenis kegiatan "${jenisTeks}"`);
      luarDaftarJenis.push({ kegiatan_id: id, teks: jenisTeks });
    }
    kegiatan.push({
      id,
      tanggal: tgl,
      unit_id: unitDari(U, `C${r}`, p.isian(U, `C${r}`)),
      jenis_kegiatan_id: jenis?.id ?? null,
      uraian: teks(p.isian(U, `G${r}`)),
      jumlah_pekerja: angka(p.isian(U, `E${r}`)),
      pekerja_harian: samaTeksSetia(teks(p.isian(U, `L${r}`)), "Ya"),
      porsi_hok: angka(p.isian(U, `M${r}`)),
      // Excel menghitung semua baris dengan Status <> "Rencana" (termasuk kosong) sebagai selesai.
      status: samaTeksSetia(teks(p.isian(U, `O${r}`)), "Rencana") ? "rencana" : "selesai",
      kondisi: teks(p.isian(U, `K${r}`)),
    });
    const b = bahanDari(U, `H${r}`, p.isian(U, `H${r}`));
    if (b) pemakaian_bahan.push({ id: p.asalId(`UH!${r}:bahan`, `${U}!H${r}`), kegiatan_id: id, bahan_id: b.id, jumlah: angka(p.isian(U, `I${r}`)) });
  }

  // ---- Panen & Penjualan (header baris 2) -------------------------------------
  const PP = TAB.pp;
  const penjualan: PenjualanHitung[] = [];
  for (let r = 3; r <= p.barisAkhir(PP, BATAS.pp); r++) {
    if (!["A", "B", "C", "E", "F", "H"].some((k) => adaIsi(p.sel(PP, `${k}${r}`)))) continue;
    const tgl = tanggal(p.isian(PP, `A${r}`));
    if (!tgl) throw new Error(`${PP}!A${r}: tanggal kosong atau tidak sah.`);
    penjualan.push({
      id: p.asalId(`PP!${r}`, `${PP}!${r}`),
      tanggal: tgl,
      unit_id: unitDari(PP, `B${r}`, p.isian(PP, `B${r}`)),
      siklus_id: siklusDari(PP, `C${r}`, p.isian(PP, `C${r}`)),
      berat_kg: angka(p.isian(PP, `E${r}`)),
      harga_per_kg: angka(p.isian(PP, `F${r}`)),
      potongan_per_kg: angka(p.isian(PP, `H${r}`)) ?? 0,
    });
  }

  // ---- Rencana Anggaran (header baris 6; pos = baris ber-Sub Kategori) ---------
  const RA = TAB.ra;
  const anggaran_pos: AnggaranPosHitung[] = [];
  const anggaran_pos_unit: AnggaranPosUnitHitung[] = [];
  let kelompok: string | null = null;
  let subKelompok: string | null = null;
  for (let r = 7; r <= p.barisAkhir(RA, BATAS.ra); r++) {
    const no = teks(p.isian(RA, `A${r}`));
    const uraian = teks(p.isian(RA, `B${r}`));
    if (no && /^[IVXLC]+$/.test(no.trim())) {
      kelompok = uraian;
      subKelompok = null;
    } else if (no && /^[a-z]$/.test(no.trim())) {
      subKelompok = uraian;
    }
    const subTeks = teks(p.isian(RA, `O${r}`));
    if (!subTeks) continue;
    const id = p.asalId(`RA!${r}`, `${RA}!${r}`);
    const sub = cariNama(sub_kategori, subTeks, (s) => s.nama);
    if (!sub) p.catat(RA, `O${r}`, "tidak_di_daftar", `Sub kategori "${subTeks}"`);

    // Cara kuantitas dari bentuk baris: isian per lahan (F:K diketik) > per ukuran (rumus F:K memakai E) >
    // total (L diketik) > lumpsum (M diketik).
    const kolomLahan = KOLOM_LAHAN_RA.map((k, i) => ({ k, unit: slotLahan.get(i + 1), alamat: `${k}${r}` }));
    const diketikLahan = kolomLahan.filter((c) => {
      const v = p.diketik(RA, c.alamat);
      return v != null && adaIsi(v);
    });
    const rumusLahan = kolomLahan.filter((c) => p.berumus(RA, c.alamat));
    const kebutuhan = p.isian(RA, `E${r}`);
    const lDiketik = p.diketik(RA, `L${r}`);
    const mDiketik = p.diketik(RA, `M${r}`);
    let cara: CaraKuantitas;
    let cara_pembulatan: CaraPembulatan = "atas_per_unit";
    let kuantitas_total: number | null = null;
    let jumlah: number | null = null;
    if (diketikLahan.length > 0) {
      cara = "per_unit";
      let total = 0;
      for (const c of diketikLahan) {
        if (!c.unit) {
          p.catat(RA, c.alamat, "tidak_di_daftar", "Kuantitas untuk slot lahan yang tidak ada");
          continue;
        }
        const v = p.diketik(RA, c.alamat)!;
        if (!tandaTanya(v) && angka(v) == null) p.catat(RA, c.alamat, "nilai_tidak_sah", `Kuantitas "${teks(v)}"`);
        anggaran_pos_unit.push({ id: p.asalId(`RA!${c.alamat}`, `${RA}!${c.alamat}`), pos_id: id, unit_id: c.unit.id, kuantitas: angka(v) });
        total += angka(v) ?? 0;
      }
      if (lDiketik && adaIsi(lDiketik) && angka(lDiketik) !== total) {
        p.catat(RA, `L${r}`, "kuantitas_tidak_cocok", `Kuantitas total diketik ${teks(lDiketik)} ≠ Σ per lahan ${total}`);
      }
    } else if (adaIsi(kebutuhan) || rumusLahan.length > 0) {
      cara = "per_ukuran";
      const contoh = rumusLahan.map((c) => p.rumus(RA, c.alamat) ?? "").find((f) => f !== "");
      if (contoh && !/ROUNDUP/i.test(contoh)) cara_pembulatan = "bulat_total";
    } else if (lDiketik && adaIsi(lDiketik)) {
      cara = "total";
      kuantitas_total = angka(lDiketik);
    } else if (mDiketik && adaIsi(mDiketik)) {
      cara = "lumpsum";
      jumlah = angka(mDiketik);
    } else {
      cara = "total";
      p.catat(RA, `L${r}`, "nilai_tidak_sah", `Pos "${uraian}" tanpa kuantitas`);
    }
    anggaran_pos.push({
      id,
      kelompok: kelompok && subKelompok ? `${kelompok} / ${subKelompok}` : kelompok,
      uraian: uraian ?? subTeks,
      satuan_id: satuan.id(teks(p.isian(RA, `C${r}`))),
      harga_satuan: angka(p.isian(RA, `D${r}`)),
      cara_kuantitas: cara,
      kebutuhan_per_1000: cara === "per_ukuran" ? angka(kebutuhan) : null,
      cara_pembulatan,
      kuantitas_total,
      jumlah,
      sub_kategori_id: sub?.id ?? null,
      siklus_id: siklusDari(RA, `P${r}`, p.isian(RA, `P${r}`)),
      urutan: anggaran_pos.length + 1,
    });
  }

  // ---- Modul Tanaman ---------------------------------------------------------
  const AL = TAB.al;
  const TT = TAB.tt;
  const tanaman: DataTanaman = { tanam: [], parameter_tanam: [], fase_tanam: [], jenis_kerja: [], timeline: [] };
  if (siklusBerjalan) {
    const s = siklusBerjalan.id;
    tanaman.tanam = unit
      .filter((u) => u.aktif)
      .map(
        (u): TanamHitung => ({
          id: p.asalId(`Daftar!${tanggalTanam.get(u.id)!.sel}`, `Daftar!${tanggalTanam.get(u.id)!.sel}`),
          siklus_id: s,
          unit_id: u.id,
          tanggal_tanam: tanggalTanam.get(u.id)!.tanggal,
          tanggal_keluar_rambut: null,
        }),
      );
    const daftarAngka = (alamat: string[]): number[] => alamat.map((a) => angka(p.isian(TAB.dash, a))).filter((x): x is number => x != null);
    const param: ParameterTanamHitung = {
      id: p.asalId("AL!C10", `${AL}!C10`),
      siklus_id: s,
      umur_panen_awal_hst: angka(p.isian(AL, "C10")),
      umur_panen_akhir_hst: angka(p.isian(AL, "C11")),
      hari_rambut_ke_panen_awal: null,
      hari_rambut_ke_panen_akhir: null,
      potensi_hasil_min_ton_ha: null,
      potensi_hasil_maks_ton_ha: null,
      produktivitas_acuan_ton_ha: angka(p.isian(TAB.dash, "F110")),
      harga_jual_acuan_per_kg: angka(p.isian(TAB.dash, "F89")),
      harga_jual_proyeksi_per_kg: angka(p.isian(TAB.dash, "F112")),
      sensitivitas_produktivitas: daftarAngka(Array.from({ length: 12 }, (_, i) => `H${108 + i}`)),
      sensitivitas_harga: daftarAngka(["I", "J", "K", "L", "M"].map((k) => `${k}107`)),
    };
    tanaman.parameter_tanam = [param];
    const fase = (id: string, nama: string, hst: number | null, panen: boolean, urutan: number, asal: string): FaseTanamHitung => ({
      id: p.asalId(id, asal),
      siklus_id: s,
      nama,
      hst_mulai: hst,
      tanda_panen: panen,
      urutan,
    });
    tanaman.fase_tanam = [
      fase("AL!fase-awal", NAMA_FASE.awal, 0, false, 1, `${AL}!C25 (literal)`),
      fase("AL!C12", NAMA_FASE.vegetatif, angka(p.isian(AL, "C12")), false, 2, `${AL}!C12`),
      fase("AL!C13", NAMA_FASE.berbunga, angka(p.isian(AL, "C13")), false, 3, `${AL}!C13`),
      fase("AL!C14", NAMA_FASE.pengisian, angka(p.isian(AL, "C14")), false, 4, `${AL}!C14`),
      fase("AL!fase-panen", NAMA_FASE.panen, null, true, 5, `${AL}!C25 (literal)`),
    ];
    // Patokan tenaga kerja Timeline U4:U7 (`?` = belum diketahui).
    const jk = (id: string, nama: string, cara: JenisKerjaHitung["cara_hok"], urutan: number, o: Partial<JenisKerjaHitung>): JenisKerjaHitung => ({
      id: p.asalId(id, `${TT}!${id.slice(3)}`),
      nama,
      cara_hok: cara,
      tangki_per_orang_per_hok: null,
      tangki_per_1000: null,
      hok_per_1000: null,
      urutan,
      aktif: true,
      ...o,
    });
    tanaman.jenis_kerja = [
      jk("TT!U4", "Kocor", "per_tangki", 1, { tangki_per_orang_per_hok: angka(p.isian(TT, "U4")) }),
      jk("TT!U5", "Semprot", "per_tangki", 2, { tangki_per_orang_per_hok: angka(p.isian(TT, "U5")), tangki_per_1000: angka(p.isian(TT, "U6")) }),
      jk("TT!U7", "Tabur", "per_luas", 3, { hok_per_1000: angka(p.isian(TT, "U7")) }),
    ];
    // Baris timeline 10..59: kolom A hanya penomoran; baris dianggap terisi bila ada isian lain.
    for (let r = 10; r <= BATAS.tt; r++) {
      if (!["B", "I", "J", "K", "L", "N", "Q"].some((k) => adaIsi(p.sel(TT, `${k}${r}`)))) continue;
      const faseTeks = teks(p.isian(TT, `I${r}`));
      const f = cariNama(tanaman.fase_tanam, faseTeks, (x) => x.nama);
      if (faseTeks && !f) p.catat(TT, `I${r}`, "tidak_di_daftar", `Fase "${faseTeks}"`);
      const b = bahanDari(TT, `K${r}`, p.isian(TT, `K${r}`));
      const satuanTeks = teks(p.isian(TT, `M${r}`));
      let satuan_dosis: SatuanBeli = "pakai";
      if (b && satuanTeks) {
        const sb = satuanBeliDari(b, satuanTeks);
        if (sb) satuan_dosis = sb;
        else p.catat(TT, `M${r}`, "tidak_di_daftar", `Satuan dosis "${satuanTeks}"`);
      }
      const kerjaTeks = teks(p.isian(TT, `Q${r}`));
      const kerja = cariNama(tanaman.jenis_kerja, kerjaTeks, (x) => x.nama);
      if (kerjaTeks && !kerja) p.catat(TT, `Q${r}`, "tidak_di_daftar", `Jenis kerja "${kerjaTeks}"`);
      const baris: TimelineHitung = {
        id: p.asalId(`TT!${r}`, `${TT}!${r}`),
        siklus_id: s,
        urutan: r - 9,
        hst: angka(p.isian(TT, `B${r}`)),
        fase_id: f?.id ?? null,
        kegiatan: teks(p.isian(TT, `J${r}`)),
        bahan_id: b?.id ?? null,
        dosis_per_1000: angka(p.isian(TT, `L${r}`)),
        satuan_dosis,
        tangki_per_1000: angka(p.isian(TT, `N${r}`)),
        jenis_kerja_id: kerja?.id ?? null,
      };
      tanaman.timeline.push(baris);
    }
  }

  const lahanKartu = unitDari(AL, "C123", p.isian(AL, "C123"));

  const inti: DataHitung = {
    usaha_id: "kebun-gantar-excel",
    pengaturan,
    unit,
    tahun_usaha: [{ ...TAHUN_USAHA_ACUAN }],
    siklus,
    kategori,
    sub_kategori,
    satuan: satuan.isi,
    bahan,
    jenis_kegiatan,
    transaksi,
    dana_operasional,
    hutang,
    aset,
    penjualan,
    kegiatan,
    pemakaian_bahan,
    anggaran_pos,
    anggaran_pos_unit,
    tutup_buku: [],
    pembayaran_bagi_hasil: [],
    masukan_modul: MASUKAN_MODUL_KOSONG,
  };
  inti.masukan_modul = masukanIntiTanaman(tanaman, inti);

  const mentah: MentahWorkbook = {
    jalur,
    sel: (tab, alamat) => p.sel(tab, alamat),
    peringatan: p.peringatan,
    isian_berumus: [...p.isian_berumus],
    diabaikan: p.diabaikan,
    asal: p.asal,
    transaksi_kategori_teks,
    lahan_terpilih_kartu: lahanKartu,
  };
  return { data: { inti, tanaman, luar_daftar: { kegiatan_jenis: luarDaftarJenis } }, mentah };
}

export * from "./andaian";
