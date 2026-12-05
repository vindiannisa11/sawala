/**
 * Uji diferensial Laporan (rancangan Tahap 4 §8.5; catatan-akses §7B; keputusan kritik: bocor S-4).
 *
 * Setiap mutasi adalah suntingan langsung DataHitung (tambah/hapus `transaksi`, `tutup_buku`, `pembayaran_bagi_hasil`,
 * serta `status`/`tanggal_tutup` siklus, seperti `tutupBuku()` di `uji/hitung/bagi-hasil.test.ts`); tidak menunggu
 * perintah K. hariIni tetap sepanjang uji. Potret tiap penonton memuat DTO Dashboard, semua DTO Laporan, Kasbon pribadi
 * (beserta baris "Dipotong dari bagi hasil"), dan Hari ini; DTO dipecah per bagian bergerbang. Sesudah tiap mutasi,
 * DTO penonton hanya boleh berubah di daftar izinnya; kontrol positif: DTO Pemodal dan hasil mesin MEMANG berubah.
 *
 * Penonton: Operasional saja, T, L, N, dan N+L (kritik bocor S-4: pasiva N∧L hanya teruji lewat penonton kelima).
 * Bagian yang bergerbang "selalu" (KA-7, Kasbon pribadi, musim.status) boleh berubah bagi semua penonton.
 *
 * Mutasi: (a) BU Kas Pemodal sebelum transaksi pertama, (d) penjualan, (e) pos anggaran, (f) umur aset dan baris Kas
 * Pemodal tertaut aset, (g) tutup buku, (h) pembayaran (tambah, ubah, hapus), (i) batal tutup buku. Mutasi (b) dan (c)
 * Tahap 3 (transaksi sesudah hariIni, kasbon upah) tetap diuji `uji/tampil/dashboard.test.ts` dengan basis data;
 * skenario simulasi tidak punya kategori Tenaga Kerja.
 */
import { describe, it, expect } from "vitest";
import type * as A from "@/inti/akses";
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungInti,
  hitungIntiDariKonteks,
  susunTutupBuku,
  tulisAngkaTutupBuku,
  type DataHitung,
  type Id,
  type Tanggal,
} from "@/inti/hitung";
import { potongDashboard, type HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { DtoDashboard, Penonton, SakelarLihat } from "@/inti/tampil/dashboard/jenis";
import {
  potongBagiHasil,
  potongHargaJual,
  potongIndeksLaporan,
  potongLaba,
  potongLaporanAnggaran,
  potongLaporanKebutuhan,
  potongNeraca,
  potongTenagaKerja,
} from "@/inti/tampil/laporan";
import { potongKasbonDipotong, potongKasbonPribadi, type TransaksiKasbon } from "@/inti/tampil/kasbon";
import { potongHariIni } from "@/inti/tampil/hari-ini";
import {
  dataHitungSimulasi,
  pembayaranSimulasi,
  HARI_INI_LANGKAH,
  PEMBAYARAN_SIMULASI,
  TUTUP_SIMULASI,
  USAHA_SIMULASI,
} from "../bantu/simulasi-dua-musim";

const HARI: Tanggal = HARI_INI_LANGKAH.E1;

// ---------------------------------------------------------------------------
// Data dan mutasi (suntingan DataHitung murni)
// ---------------------------------------------------------------------------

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

/** Batal tutup buku: baris tutup_buku dihapus, siklus kembali terbuka (seperti perintah batal K). */
function batal(d: DataHitung, siklus_id: Id): DataHitung {
  return {
    ...d,
    siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "terbuka", tanggal_tutup: null } : s)),
    tutup_buku: d.tutup_buku.filter((t) => t.siklus_id !== siklus_id),
  };
}

/** Langkah dasar: s1 ditutup, s2 terbuka, semua entri sampai sebelum tutup s2. */
const dasar = (): DataHitung => tutup(dataHitungSimulasi("C"), "s1", TUTUP_SIMULASI.s1);

// ---------------------------------------------------------------------------
// Penonton dan potret
// ---------------------------------------------------------------------------

const sakelar = (t: boolean, l: boolean, n: boolean): SakelarLihat => ({ lihat_semua_transaksi: t, lihat_laba_bagi_hasil: l, lihat_neraca_anggaran: n });
type NamaPenonton = "operasional_saja" | "T" | "L" | "N" | "NL";
const PENONTON: Record<NamaPenonton | "pemodal", Penonton> = {
  pemodal: { peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: USAHA_SIMULASI },
  operasional_saja: { peran: "pengelola", sakelar: sakelar(false, false, false), usaha_id: USAHA_SIMULASI },
  T: { peran: "pengelola", sakelar: sakelar(true, false, false), usaha_id: USAHA_SIMULASI },
  L: { peran: "pengelola", sakelar: sakelar(false, true, false), usaha_id: USAHA_SIMULASI },
  N: { peran: "pengelola", sakelar: sakelar(false, false, true), usaha_id: USAHA_SIMULASI },
  NL: { peran: "pengelola", sakelar: sakelar(false, true, true), usaha_id: USAHA_SIMULASI },
};
const NAMA: NamaPenonton[] = ["operasional_saja", "T", "L", "N", "NL"];

/** Konteks tiruan (sama dengan stub `uji/tampil/dashboard.test.ts`): peran, sakelar, pengguna. */
function kxTiruan(p: Penonton): A.Konteks {
  return {
    peran: p.peran,
    usaha_id: p.usaha_id,
    usaha: { id: p.usaha_id, nama: "Kebun Simulasi", modul: "tanaman", lokasi: null },
    pengaturan: { ...p.sakelar, izin_catat_kas_pemodal: false, izin_catat_penjualan: false, izin_ubah_timeline: false },
    pengguna: { id: p.peran === "pemodal" ? "pengguna-pemodal" : "pengguna-pengelola" },
  } as unknown as A.Konteks;
}

/** Baris kasbon dari DataHitung: Kas Pemodal dibuat Pemodal, Dana Operasional dibuat Pengelola. */
function barisKasbon(d: DataHitung): TransaksiKasbon[] {
  return d.transaksi.map((t) => ({
    id: t.id,
    tanggal: t.tanggal,
    no_bukti: t.no_bukti,
    sub_kategori_id: t.sub_kategori_id,
    uraian: t.uraian,
    jumlah: t.jumlah,
    kuantitas: t.kuantitas,
    harga_satuan: t.harga_satuan,
    sumber_dana: t.sumber_dana,
    dibuat_oleh: t.sumber_dana === "kas_pemodal" ? "pengguna-pemodal" : "pengguna-pengelola",
    dibuat_pada: `${t.tanggal}T00:00:00.000Z`,
  })) as TransaksiKasbon[];
}

/** DTO Dashboard dipecah per elemen bergerbang (kartu/sorotan per kode, musim per ruas). */
function pecahDashboard(dto: DtoDashboard, m: Map<string, string>) {
  for (const [kk, v] of Object.entries(dto)) {
    if (kk === "kartu") for (const x of dto.kartu) m.set(`dashboard.kartu.${x.kode}`, JSON.stringify(x));
    else if (kk === "sorotan") for (const x of dto.sorotan) m.set(`dashboard.sorotan.${x.kode}`, JSON.stringify(x));
    else if (kk === "musim") {
      m.set("dashboard.musim.terbuka", JSON.stringify(dto.musim.terbuka));
      m.set("dashboard.musim.saldo_rugi_dibawa", JSON.stringify(dto.musim.saldo_rugi_dibawa));
    } else m.set(`dashboard.${kk}`, JSON.stringify(v));
  }
}

/** DTO laporan dipecah per ruas tingkat atas (`laporan.ruas`); null = satu bagian. */
function pecahObjek(awalan: string, dto: object | null, m: Map<string, string>) {
  if (dto == null) {
    m.set(awalan, "null");
    return;
  }
  for (const [kk, v] of Object.entries(dto)) m.set(`${awalan}.${kk}`, JSON.stringify(v));
}

type Potret = { inti: string; bagian: Record<NamaPenonton | "pemodal", Map<string, string>> };

function potret(d: DataHitung): Potret {
  const inti = hitungInti(d, { hariIni: HARI, setia: false });
  const hasil: HasilDashboard = { data: d, inti, modul: null };
  const kasbon = barisKasbon(d);
  const bagian = {} as Potret["bagian"];
  for (const [n, p] of Object.entries(PENONTON) as [NamaPenonton | "pemodal", Penonton][]) {
    const m = new Map<string, string>();
    pecahDashboard(potongDashboard(p, hasil, HARI, {}), m);
    pecahObjek("laba", potongLaba(p, hasil), m);
    pecahObjek("bagi_hasil", potongBagiHasil(p, hasil), m);
    pecahObjek("neraca", potongNeraca(p, hasil), m);
    pecahObjek("anggaran", potongLaporanAnggaran(p, hasil), m);
    pecahObjek("tenaga_kerja", potongTenagaKerja(p, hasil), m);
    pecahObjek("kebutuhan", potongLaporanKebutuhan(p, hasil, HARI), m);
    pecahObjek("harga_jual", potongHargaJual(p, hasil), m);
    for (const b of potongIndeksLaporan(p, hasil, HARI).kelompok.flatMap((g) => g.butir)) m.set(`indeks.${b.kode}`, JSON.stringify(b));
    const kx = kxTiruan(p);
    pecahObjek("kasbon", potongKasbonPribadi(kx, hasil as unknown as A.HasilHitungUsaha, kasbon, HARI), m);
    m.set("kasbon.dipotong", JSON.stringify(potongKasbonDipotong(hasil)));
    pecahObjek(
      "hari_ini",
      potongHariIni(kx, hasil as unknown as A.HasilHitungUsaha, HARI, { kegiatan: [], transaksi_sendiri: [], kasbon: [], sub_jatah: null }),
      m,
    );
    bagian[n] = m;
  }
  return { inti: JSON.stringify(inti), bagian };
}

function beda(a: Map<string, string>, b: Map<string, string>): string[] {
  const semua = new Set([...a.keys(), ...b.keys()]);
  return [...semua].filter((x) => a.get(x) !== b.get(x)).sort();
}

/** Izin berupa nama bagian persis atau awalan berakhiran ".*". */
const cocokIzin = (izin: readonly string[], bagian: string) => izin.some((i) => (i.endsWith(".*") ? bagian.startsWith(i.slice(0, -1)) : i === bagian));

function periksa(nama: string, a: Potret, b: Potret, izin: Record<NamaPenonton, readonly string[]>) {
  expect(b.inti, `${nama}: kontrol positif mesin`).not.toBe(a.inti);
  expect(beda(a.bagian.pemodal, b.bagian.pemodal).length, `${nama}: kontrol positif Pemodal`).toBeGreaterThan(0);
  const bocor: Record<string, string[]> = {};
  for (const n of NAMA) {
    const lebih = beda(a.bagian[n], b.bagian[n]).filter((x) => !cocokIzin(izin[n], x));
    if (lebih.length) bocor[n] = lebih;
  }
  expect(bocor, nama).toEqual({});
}

function sama(nama: string, a: Potret, b: Potret) {
  expect(b.inti, `${nama}: mesin kembali`).toBe(a.inti);
  for (const n of ["pemodal", ...NAMA] as (NamaPenonton | "pemodal")[]) expect(beda(a.bagian[n], b.bagian[n]), `${nama}: ${n}`).toEqual([]);
}

// ---------------------------------------------------------------------------
// Daftar izin
// ---------------------------------------------------------------------------

/**
 * Bagian bergerbang "selalu" yang ikut bergeser saat musim ditutup: KA-7 dan Kasbon pribadi (saldo piutang dan baris
 * "Dipotong dari bagi hasil", D-5; B-1 diterima), serta status musim (musim terbuka di Dashboard).
 */
const SELALU_TUTUP = ["dashboard.kartu.KA-7", "dashboard.musim.terbuka", "kasbon.piutang", "kasbon.dipotong"];

/** L: laba per musim, bagi hasil, saldo rugi dibawa (Dashboard), baris indeks Laba dan Bagi hasil. */
const IZIN_L_TUTUP = ["laba.*", "bagi_hasil.*", "dashboard.musim.saldo_rugi_dibawa", "indeks.laba", "indeks.bagi_hasil"];
/** N: sisi aset neraca dan statusnya, KA-2 nilai, baris indeks Neraca (B-12 diterima: biaya pokok musim dari aset). */
const IZIN_N_TUTUP = ["neraca.aset", "neraca.total_aset", "neraca.porsi_total", "neraca.status", "dashboard.kartu.KA-2", "indeks.neraca"];
/** N∧L: pasiva, selisih, total pasiva (D-4). */
const IZIN_NL = ["neraca.pasiva", "neraca.total_pasiva", "neraca.selisih"];

/** (g) tutup buku: kritik bocor S-4. */
const IZIN_G: Record<NamaPenonton, readonly string[]> = {
  operasional_saja: SELALU_TUTUP,
  T: SELALU_TUTUP,
  L: [...SELALU_TUTUP, ...IZIN_L_TUTUP],
  N: [...SELALU_TUTUP, ...IZIN_N_TUTUP],
  NL: [...SELALU_TUTUP, ...IZIN_L_TUTUP, ...IZIN_N_TUTUP, ...IZIN_NL],
};

/** (h) pembayaran bagi hasil: L bagi hasil (kini, musim, pembayaran) dan indeksnya; N ∅; T ∅; Operasional saja ∅. */
const IZIN_H: Record<NamaPenonton, readonly string[]> = {
  operasional_saja: [],
  T: [],
  L: ["bagi_hasil.kini", "bagi_hasil.musim", "bagi_hasil.pembayaran", "indeks.bagi_hasil"],
  N: [],
  // KA-2 "ekuitas %" = N∧L (B-2).
  NL: ["bagi_hasil.kini", "bagi_hasil.musim", "bagi_hasil.pembayaran", "indeks.bagi_hasil", ...IZIN_NL, "dashboard.kartu.KA-2"],
};

/** (f) aset: N aset neraca, KA-1/KA-2; L bagi hasil (BH-2) dan baris BH-2 di laba per musim. */
const IZIN_F: Record<NamaPenonton, readonly string[]> = {
  operasional_saja: [],
  T: [],
  L: ["bagi_hasil.*", "laba.semua", "indeks.bagi_hasil", "indeks.laba"],
  N: ["neraca.aset", "neraca.total_aset", "neraca.porsi_total", "neraca.status", "dashboard.kartu.KA-1", "dashboard.kartu.KA-2", "indeks.neraca"],
  NL: [
    "bagi_hasil.*",
    "laba.semua",
    "indeks.bagi_hasil",
    "indeks.laba",
    "neraca.aset",
    "neraca.total_aset",
    "neraca.porsi_total",
    "neraca.status",
    "dashboard.kartu.KA-1",
    "dashboard.kartu.KA-2",
    "indeks.neraca",
    ...IZIN_NL,
  ],
};

describe("uji diferensial Laporan (bocor S-4; mutasi DataHitung langsung)", () => {
  it("(g) tutup buku musim laba → (i) batal: kembali sama persis dengan sebelum (g)", () => {
    const a = potret(dasar());
    const g = tutup(dasar(), "s2", TUTUP_SIMULASI.s2);
    const b = potret(g);
    periksa("(g) tutup", a, b, IZIN_G);
    // Yang "selalu" memang berubah (kalau tidak, izin di atas tidak teruji).
    for (const n of NAMA) expect(beda(a.bagian[n], b.bagian[n]), n).toEqual(expect.arrayContaining(["kasbon.dipotong", "kasbon.piutang", "dashboard.kartu.KA-7"]));
    // Operasional saja dan T: TIDAK ada bagian lain yang berubah.
    expect(beda(a.bagian.operasional_saja, b.bagian.operasional_saja)).toEqual([...SELALU_TUTUP].sort());
    expect(beda(a.bagian.T, b.bagian.T)).toEqual([...SELALU_TUTUP].sort());
    const c = potret(batal(g, "s2"));
    sama("(i) batal", a, c);
  });

  it("(h) pembayaran bagi hasil, lalu pembayaran dihapus", () => {
    const g = tutup(dasar(), "s2", TUTUP_SIMULASI.s2);
    const a = potret(g);
    const bayar = { ...g, pembayaran_bagi_hasil: [pembayaranSimulasi(PEMBAYARAN_SIMULASI[0])] };
    const b = potret(bayar);
    periksa("(h) bayar", a, b, IZIN_H);
    for (const n of ["operasional_saja", "T", "N"] as const) expect(beda(a.bagian[n], b.bagian[n]), n).toEqual([]);
    const ubah = potret({ ...g, pembayaran_bagi_hasil: [{ ...pembayaranSimulasi(PEMBAYARAN_SIMULASI[0]), jumlah_dibayar: 400_000 }] });
    periksa("(h) ubah jumlah", b, ubah, IZIN_H);
    sama("(h) hapus", a, potret(g));
  });

  it("(f) umur aset diubah", () => {
    const a = potret(dasar());
    const b = potret({ ...dasar(), aset: dasar().aset.map((x) => (x.id === "a1" ? { ...x, umur_tahun: 4 } : x)) });
    periksa("(f) umur aset", a, b, IZIN_F);
  });

  it("(f) baris Kas Pemodal tertaut aset", () => {
    const d = dasar();
    const a = potret(d);
    const alat = d.transaksi.find((t) => t.id === "A1")!;
    const b = potret({ ...d, transaksi: [...d.transaksi, { ...alat, id: "A9", no_bukti: "A9", tanggal: "2027-03-01", jumlah: 300_000, sumber_dana: "kas_pemodal" }] });
    // Baris Kas Pemodal juga terbaca T (Dashboard: KA-1, KA-3/KA-4/KA-8, sorotan T, arus, dana_minggu) seperti mutasi (a) Tahap 3.
    const IZIN_T = ["dashboard.kartu.KA-1", "dashboard.kartu.KA-3", "dashboard.kartu.KA-4", "dashboard.kartu.KA-8", "dashboard.sorotan.SR-3", "dashboard.sorotan.SR-4", "dashboard.ringkasan", "dashboard.arus", "dashboard.dana_minggu"];
    const IZIN_N_ANGGARAN = ["anggaran.*", "kebutuhan.*", "dashboard.anggaran", "dashboard.kebutuhan", "dashboard.sorotan.SR-5", "dashboard.sorotan.SR-9", "indeks.anggaran", "indeks.kebutuhan_dana", "dashboard.ringkasan"];
    periksa("(f) Kas Pemodal aset", a, b, {
      operasional_saja: [],
      T: IZIN_T,
      L: IZIN_F.L,
      N: [...IZIN_F.N, ...IZIN_N_ANGGARAN],
      NL: [...IZIN_F.NL, ...IZIN_N_ANGGARAN],
    });
  });

  it("(a) biaya usahatani Kas Pemodal sebelum transaksi pertama; (d) penjualan musim terbuka", () => {
    const d = dasar();
    const bu = d.transaksi.find((t) => t.id === "T4")!;
    const a = potret(d);
    const b = potret({ ...d, transaksi: [...d.transaksi, { ...bu, id: "T9", no_bukti: "T9", tanggal: "2026-08-01", jumlah: 250_000, sumber_dana: "kas_pemodal" }] });
    const IZIN_T = ["dashboard.kartu.KA-1", "dashboard.kartu.KA-3", "dashboard.kartu.KA-4", "dashboard.kartu.KA-8", "dashboard.sorotan.SR-3", "dashboard.sorotan.SR-4", "dashboard.ringkasan", "dashboard.arus", "dashboard.dana_minggu"];
    const IZIN_N = ["dashboard.kartu.KA-1", "dashboard.kartu.KA-2", "dashboard.sorotan.SR-5", "dashboard.sorotan.SR-9", "dashboard.anggaran", "dashboard.kebutuhan", "dashboard.ringkasan", "anggaran.*", "kebutuhan.*", "neraca.aset", "neraca.total_aset", "neraca.porsi_total", "neraca.status", "indeks.neraca", "indeks.anggaran", "indeks.kebutuhan_dana"];
    const IZIN_L = ["laba.*", "bagi_hasil.*", "indeks.laba", "indeks.bagi_hasil", "dashboard.kartu.KA-4", "dashboard.musim.saldo_rugi_dibawa"];
    periksa("(a) BU Kas Pemodal", a, b, { operasional_saja: [], T: IZIN_T, L: IZIN_L, N: IZIN_N, NL: [...IZIN_L, ...IZIN_N, ...IZIN_NL] });

    const jual = potret({ ...d, penjualan: [...d.penjualan, { id: "J9", tanggal: "2027-04-01", unit_id: null, siklus_id: "s2", berat_kg: 500, harga_per_kg: 2000, potongan_per_kg: 0 }] });
    const IZIN_L_JUAL = [...IZIN_L, "harga_jual.*", "indeks.harga_jual", "dashboard.arus"];
    periksa("(d) penjualan", a, jual, {
      operasional_saja: [],
      // Penjualan bukan transaksi: T tidak melihat angkanya; sumbu arus kas tetap (masuk = L).
      T: [],
      L: IZIN_L_JUAL,
      N: [],
      NL: [...IZIN_L_JUAL, ...IZIN_NL],
    });
  });

  it("(e) pos anggaran musim terbuka: hanya N", () => {
    const d = dasar();
    const a = potret(d);
    const pos = {
      id: "pos9",
      kelompok: null,
      uraian: "Pupuk susulan",
      satuan_id: null,
      harga_satuan: null,
      cara_kuantitas: "lumpsum" as const,
      kebutuhan_per_1000: null,
      cara_pembulatan: "bulat_total" as const,
      kuantitas_total: null,
      jumlah: 900_000,
      sub_kategori_id: "sub-bu",
      siklus_id: "s2",
      urutan: 1,
    };
    const b = potret({ ...d, anggaran_pos: [...d.anggaran_pos, pos] });
    const IZIN_N = ["dashboard.kartu.KA-3", "dashboard.sorotan.SR-5", "dashboard.sorotan.SR-9", "dashboard.anggaran", "dashboard.kebutuhan", "dashboard.ringkasan", "anggaran.*", "kebutuhan.*", "indeks.anggaran", "indeks.kebutuhan_dana"];
    periksa("(e) pos anggaran", a, b, { operasional_saja: [], T: [], L: [], N: IZIN_N, NL: IZIN_N });
  });
});
