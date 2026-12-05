/**
 * Proyektor Laporan: bentuk DTO, matriks gerbang, kunci terlarang, bentuk href (rancangan Tahap 4 §8.5; keputusan
 * kritik: bocor W-2, S-3, S-4; akuntansi W-3; ux S-4).
 *
 * Data: skenario simulasi dua musim (`uji/bantu/simulasi-dua-musim.ts`, angka sintetis) sebagai DataHitung murni:
 * s1 dan s2 ditutup buku seperti aplikasi (susun → tulis JSON → baca), lalu satu pembayaran bagi hasil s2. Proyektor
 * murni dipanggil untuk penonton sintetis (Pemodal dan 8 kombinasi sakelar T/L/N); ruas yang 0 di data dasar (saldo
 * rugi, AG-8) ditimpa agar gerbang tidak lulus karena kosong.
 *
 * Bagian basis data (paling bawah) hanya untuk `muatLaporan`/`muatTutupBuku`: Pengelola mendapat {} (bocor S-3).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import { bolehLihat, SETELAN_CEPAT, type SakelarAkses, type Tampilan } from "@/inti/akses/izin";
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungInti,
  hitungIntiDariKonteks,
  jumlahDari,
  susunTutupBuku,
  tulisAngkaTutupBuku,
  type DataHitung,
  type Id,
  type Tanggal,
} from "@/inti/hitung";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton, SakelarLihat } from "@/inti/tampil/dashboard/jenis";
import type { Sakelar } from "@/inti/tampil/dashboard/gerbang";
import {
  bolehHalaman,
  bolehLaporan,
  daftarLaporan,
  GERBANG_HALAMAN,
  GERBANG_LAPORAN,
  hrefAnggaran,
  hrefAset,
  hrefLaporan,
  muatLaporan,
  muatTutupBuku,
  pesanBatalAdaPembayaran,
  potongBagiHasil,
  potongHargaJual,
  potongIndeksLaporan,
  potongLaba,
  potongLaporanAnggaran,
  potongLaporanKebutuhan,
  potongNeraca,
  potongTenagaKerja,
  potongTutupBuku,
  teksDipotongKasbon,
  URUTAN_LAPORAN,
  type ElemenLaporan,
  type HalamanLaporan,
  type MasukanLaporan,
} from "@/inti/tampil/laporan";
import {
  KUNCI_DTO_ANGGARAN,
  KUNCI_DTO_BAGI_HASIL,
  KUNCI_DTO_HARGA_JUAL,
  KUNCI_DTO_INDEKS,
  KUNCI_DTO_KEBUTUHAN,
  KUNCI_DTO_LABA,
  KUNCI_DTO_NERACA,
  KUNCI_DTO_TENAGA_KERJA,
  KUNCI_DTO_TUTUP_BUKU,
} from "@/inti/tampil/laporan/jenis";
import { TEKS_INDEKS_KELAYAKAN_KOSONG } from "@/inti/tampil/laporan/nama";
import { potongKasbonDipotong } from "@/inti/tampil/kasbon";
import { potongAset, type BarisTransaksiMuatAset, type MasukanAset } from "@/inti/tampil/laporan/aset";
import { KUNCI_DTO_ASET } from "@/inti/tampil/laporan/aset-jenis";
import { potongPosAnggaran } from "@/inti/tampil/laporan/anggaran-pos";
import { KUNCI_DTO_POS_ANGGARAN } from "@/inti/tampil/laporan/anggaran-pos-jenis";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { aksesBuku, TAB_BUKU, type TabBuku } from "@/app/k/[usahaId]/buku/akses";
import {
  dataHitungSimulasi,
  pembayaranSimulasi,
  HARI_INI_LANGKAH,
  PEMBAYARAN_SIMULASI,
  TUTUP_SIMULASI,
  USAHA_SIMULASI,
} from "../bantu/simulasi-dua-musim";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI: Tanggal = HARI_INI_LANGKAH.E1;
const DASAR = `/k/${USAHA_SIMULASI}`;

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

/** Menutup buku seperti aplikasi: susun, tulis JSON, baca kembali, simpan baris dan status 'ditutup'. */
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

const hitung = (data: DataHitung, hariIni = HARI): HasilDashboard => ({ data, inti: hitungInti(data, { hariIni, setia: false }), modul: null });

/** s1 dan s2 ditutup, satu pembayaran s2 (langkah E1). */
function dataE1(): DataHitung {
  const d = tutup(tutup(dataHitungSimulasi("C"), "s1", TUTUP_SIMULASI.s1), "s2", TUTUP_SIMULASI.s2);
  return { ...d, pembayaran_bagi_hasil: [pembayaranSimulasi(PEMBAYARAN_SIMULASI[0])] };
}

/** Masukan muat Pemodal (nama penutup dan catatan pembayaran). */
const MASUKAN_PEMODAL: MasukanLaporan = {
  nama: { "pengguna-pemodal": "Pemodal Simulasi" },
  tutup: [
    { id: "tb-s1", siklus_id: "s1", ditutup_oleh: "pengguna-pemodal" },
    { id: "tb-s2", siklus_id: "s2", ditutup_oleh: "pengguna-lama" },
  ],
  pembayaran_catatan: { B1: "Transfer bank" },
};

// ---------------------------------------------------------------------------
// Penonton
// ---------------------------------------------------------------------------

const sakelar = (t: boolean, l: boolean, n: boolean): SakelarLihat => ({ lihat_semua_transaksi: t, lihat_laba_bagi_hasil: l, lihat_neraca_anggaran: n });
const pemodal = (): Penonton => ({ peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: USAHA_SIMULASI });
const pengelola = (t: boolean, l: boolean, n: boolean): Penonton => ({ peran: "pengelola", sakelar: sakelar(t, l, n), usaha_id: USAHA_SIMULASI });

const KOMBINASI: [string, Penonton][] = [
  ["Pemodal", pemodal()],
  ...[false, true].flatMap((t) =>
    [false, true].flatMap((l) => [false, true].map((n): [string, Penonton] => [`Pengelola T=${+t} L=${+l} N=${+n}`, pengelola(t, l, n)])),
  ),
];

/** Konteks tiruan untuk `aksesBuku` (hanya peran dan sakelar yang dibaca). */
function kxTiruan(p: Penonton): A.Konteks {
  return {
    peran: p.peran,
    usaha_id: p.usaha_id,
    pengaturan: { ...p.sakelar, izin_catat_kas_pemodal: false, izin_catat_penjualan: false, izin_ubah_timeline: false },
    pengguna: { id: "pengguna-tiruan" },
  } as unknown as A.Konteks;
}

// ---------------------------------------------------------------------------
// Bantu
// ---------------------------------------------------------------------------

function cariKunci(x: unknown, terlarang: (k: string) => boolean, jalur = "dto", keluar: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((v, i) => cariKunci(v, terlarang, `${jalur}[${i}]`, keluar));
  else if (x && typeof x === "object") {
    for (const [kk, v] of Object.entries(x)) {
      if (terlarang(kk)) keluar.push(`${jalur}.${kk}`);
      cariKunci(v, terlarang, `${jalur}.${kk}`, keluar);
    }
  }
  return keluar;
}

function kumpulkanHref(x: unknown, keluar: string[] = []): string[] {
  if (Array.isArray(x)) for (const v of x) kumpulkanHref(v, keluar);
  else if (x && typeof x === "object") {
    for (const [kk, v] of Object.entries(x)) {
      if (kk.startsWith("href") && typeof v === "string") keluar.push(v);
      else kumpulkanHref(v, keluar);
    }
  }
  return keluar;
}

/**
 * Masukan `muatAset` tiruan (slice D): transaksi tertaut per aset seperti `A.daftarTransaksiTerlihat` — semua baris
 * untuk Pemodal dan T, hanya baris dana operasional tanpa T; catatan dan panel belum terkait hanya Pemodal.
 */
function masukanAset(p: Penonton, hasil: HasilDashboard): MasukanAset {
  const pm = p.peran === "pemodal";
  const T = pm || p.sakelar.lihat_semua_transaksi;
  const baris = (t: DataHitung["transaksi"][number]): BarisTransaksiMuatAset => ({
    id: t.id,
    no_bukti: `TR-${t.id}`,
    tanggal: t.tanggal,
    uraian: null,
    sub_kategori_id: t.sub_kategori_id,
    jumlah: t.jumlah,
    kuantitas: t.kuantitas,
    harga_satuan: t.harga_satuan,
    milik_sendiri: false,
  });
  const terlihat = hasil.data.transaksi.filter((t) => T || t.sumber_dana === "dana_operasional");
  const transaksi = Object.fromEntries(hasil.data.aset.map((a) => [a.id, terlihat.filter((t) => t.aset_id === a.id).map(baris)]));
  return pm ? { transaksi, catatan: Object.fromEntries(hasil.data.aset.map((a) => [a.id, null])), belum_terkait: [] } : { transaksi };
}

/** Semua DTO laporan satu penonton (termasuk Buku › Aset dan Pengaturan › Anggaran, slice D). */
function semuaDto(p: Penonton, hasil: HasilDashboard, m: MasukanLaporan = {}) {
  return {
    aset: potongAset(p, hasil, masukanAset(p, hasil)),
    pos_anggaran: potongPosAnggaran(p, hasil),
    laba: potongLaba(p, hasil),
    bagi_hasil: potongBagiHasil(p, hasil, m),
    neraca: potongNeraca(p, hasil),
    anggaran: potongLaporanAnggaran(p, hasil),
    tenaga_kerja: potongTenagaKerja(p, hasil),
    kebutuhan: potongLaporanKebutuhan(p, hasil, HARI),
    harga_jual: potongHargaJual(p, hasil),
    tutup_s2: potongTutupBuku(p, hasil, HARI, { ...m, musim: "s2" }),
    tutup: potongTutupBuku(p, hasil, HARI, m),
    indeks: potongIndeksLaporan(p, hasil, HARI),
  };
}

let hasil: HasilDashboard;
beforeAll(() => {
  const asli = hitung(dataE1());
  // Ruas yang 0 di data dasar ditimpa (saldo rugi, AG-8), agar gerbangnya benar-benar teruji.
  const ag = asli.inti.anggaran;
  hasil = {
    ...asli,
    inti: {
      ...asli.inti,
      bagi_hasil: { ...asli.inti.bagi_hasil, saldo_rugi_kini: 5000 },
      anggaran: {
        ...ag,
        paling_melebihi: [{ sub_kategori_id: "sub-bu", kategori_id: "k-saprodi", rencana: 100, realisasi: 300, lebih: 200 }],
      },
    },
  };
  // Sanity: data dasar memang punya angka yang digerbang.
  expect(asli.inti.bagi_hasil.hutang_bagi_hasil).toBeGreaterThan(0);
  expect(asli.inti.bagi_hasil.musim.find((x) => x.siklus_id === "s2")?.piutang_dipotong).toBeGreaterThan(0);
  expect(asli.data.pembayaran_bagi_hasil.length).toBe(1);
});

// ---------------------------------------------------------------------------
// 1. Kunci DTO
// ---------------------------------------------------------------------------

describe("bentuk DTO", () => {
  it("kunci DTO = KUNCI_DTO_* untuk Pemodal, Operasional saja, dan Semua terbuka", () => {
    const kunci = {
      aset: KUNCI_DTO_ASET,
      pos_anggaran: KUNCI_DTO_POS_ANGGARAN,
      laba: KUNCI_DTO_LABA,
      bagi_hasil: KUNCI_DTO_BAGI_HASIL,
      neraca: KUNCI_DTO_NERACA,
      anggaran: KUNCI_DTO_ANGGARAN,
      tenaga_kerja: KUNCI_DTO_TENAGA_KERJA,
      kebutuhan: KUNCI_DTO_KEBUTUHAN,
      harga_jual: KUNCI_DTO_HARGA_JUAL,
      tutup_s2: KUNCI_DTO_TUTUP_BUKU,
      tutup: KUNCI_DTO_TUTUP_BUKU,
      indeks: KUNCI_DTO_INDEKS,
    } as const;
    const s = (x: { lihat_semua_transaksi: boolean; lihat_laba_bagi_hasil: boolean; lihat_neraca_anggaran: boolean }) =>
      pengelola(x.lihat_semua_transaksi, x.lihat_laba_bagi_hasil, x.lihat_neraca_anggaran);
    let diperiksa = 0;
    for (const p of [pemodal(), s(SETELAN_CEPAT.operasional_saja), s(SETELAN_CEPAT.semua_terbuka)]) {
      const dto = semuaDto(p, hasil, p.peran === "pemodal" ? MASUKAN_PEMODAL : {});
      for (const [nama, d] of Object.entries(dto) as [keyof typeof kunci, object | null][]) {
        if (d == null) continue;
        expect(Object.keys(d), `${p.peran} ${nama}`).toEqual([...kunci[nama]]);
        diperiksa++;
      }
    }
    // Pemodal 12 DTO, Semua terbuka 9 (tanpa tutup buku dan pos anggaran), Operasional saja hanya indeks.
    expect(diperiksa).toBe(12 + 9 + 1);
  });

  it("kunci terlarang: tidak ada subpohon mentah (B-6)", () => {
    const TERLARANG_PENGELOLA = new Set(["rincian", "data", "inti", "modul", "angka", "transaksi_dicakup", "transaksi_id", "setia_penyelesaian"]);
    const TERLARANG_PEMODAL = new Set(["data", "inti", "modul", "angka"]);
    for (const [nama, p] of KOMBINASI) {
      const pm = p.peran === "pemodal";
      const dto = semuaDto(p, hasil, pm ? MASUKAN_PEMODAL : {});
      const kasbon = potongKasbonDipotong(hasil);
      const terlarang = pm ? (k: string) => TERLARANG_PEMODAL.has(k) : (k: string) => TERLARANG_PENGELOLA.has(k) || k.endsWith("_rinci");
      expect(cariKunci({ ...dto, kasbon }, terlarang), nama).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Matriks gerbang
// ---------------------------------------------------------------------------

describe("matriks gerbang §5.3 (Pemodal + 8 kombinasi; bagian tergerbang null, href mewarisi gerbang tujuan)", () => {
  it("SETELAN_CEPAT dan setiap sakelar sendiri tercakup", () => {
    const ada = KOMBINASI.map(([, p]) => JSON.stringify(p.sakelar));
    for (const s of Object.values(SETELAN_CEPAT)) expect(ada).toContain(JSON.stringify(sakelar(s.lihat_semua_transaksi, s.lihat_laba_bagi_hasil, s.lihat_neraca_anggaran)));
  });

  it.each(KOMBINASI)("%s", (_nama, p) => {
    const pm = p.peran === "pemodal";
    const T = pm || p.sakelar.lihat_semua_transaksi;
    const L = pm || p.sakelar.lihat_laba_bagi_hasil;
    const N = pm || p.sakelar.lihat_neraca_anggaran;
    const dto = semuaDto(p, hasil, MASUKAN_PEMODAL);

    // Laba (L): penjualan belum lengkap Pemodal saja; tautan biaya umum ke Buku › Transaksi hanya T∧L.
    expect(dto.laba != null).toBe(L);
    if (dto.laba) {
      expect(dto.laba.semua.every((m) => (m.penjualan_belum_lengkap == null) === !pm)).toBe(true);
      expect(dto.laba.biaya_umum_per_sub.length).toBeGreaterThan(0);
      expect(dto.laba.biaya_umum_per_sub.every((x) => (x.href != null) === T)).toBe(true);
      expect(dto.laba.href_tutup).toBeNull(); // musim terpilih (s1) sudah ditutup
    }

    // Bagi hasil (L): pembayaran L, catatan dan lembar bayar Pemodal saja.
    expect(dto.bagi_hasil != null).toBe(L);
    if (dto.bagi_hasil) {
      expect(dto.bagi_hasil.pembayaran.length).toBe(1);
      expect(dto.bagi_hasil.pembayaran[0].catatan).toBe(pm ? "Transfer bank" : null);
      expect(dto.bagi_hasil.bayar != null).toBe(pm);
      expect(dto.bagi_hasil.kini.saldo_rugi).toBe(5000);
      expect(dto.bagi_hasil.penyelesaian).not.toBeNull();
    }

    // Neraca: aset N; pasiva, selisih, total pasiva N∧L (D-4).
    expect(dto.neraca != null).toBe(N);
    if (dto.neraca) {
      expect(dto.neraca.pasiva != null).toBe(L);
      expect(dto.neraca.total_pasiva != null).toBe(L);
      expect(dto.neraca.selisih != null).toBe(L);
      expect(dto.neraca.aset.length).toBe(3);
    }

    // Anggaran (N): tautan Buku T∧N; Ubah anggaran Pemodal.
    expect(dto.anggaran != null).toBe(N);
    if (dto.anggaran) {
      expect(dto.anggaran.paling_melebihi.length).toBe(1);
      expect(dto.anggaran.paling_melebihi.every((x) => (x.href != null) === T)).toBe(true);
      expect(dto.anggaran.per_sub.flatMap((k) => k.baris).every((x) => (x.href != null) === T)).toBe(true);
      expect(dto.anggaran.href_ubah != null).toBe(pm);
    }

    // Kebutuhan dana (N): kirim dana Pemodal.
    expect(dto.kebutuhan != null).toBe(N);
    if (dto.kebutuhan) expect(dto.kebutuhan.boleh_kirim).toBe(pm);

    // Tenaga kerja: halaman T (D-3); upah dan kasbon upah T.
    expect(dto.tenaga_kerja != null).toBe(T);
    if (dto.tenaga_kerja) {
      expect(dto.tenaga_kerja.upah).not.toBeNull();
      expect(dto.tenaga_kerja.kasbon).not.toBeNull();
    }

    // Harga jual (L): tautan Buku › Penjualan L.
    expect(dto.harga_jual != null).toBe(L);
    if (dto.harga_jual) expect(dto.harga_jual.musim.every((m) => m.href != null)).toBe(true);

    // Tutup buku: Pemodal saja (bocor S-3).
    expect(dto.tutup != null).toBe(pm);
    expect(dto.tutup_s2 != null).toBe(pm);
    if (dto.tutup_s2?.ditutup) expect(dto.tutup_s2.ditutup.banyak_entri).toBeGreaterThan(0);

    // Buku › Aset (N): catatan, panel belum terkait, ubah Pemodal; banyak baris tersembunyi T (slice B, kritik bocor S-2).
    expect(dto.aset != null).toBe(N);
    if (dto.aset) {
      expect(dto.aset.boleh_ubah).toBe(pm);
      expect(dto.aset.belum_terkait != null).toBe(pm);
      expect(dto.aset.baris.length).toBe(2);
      expect(dto.aset.baris.every((b) => (b.transaksi_lain != null) === T)).toBe(true);
      expect(dto.aset.baris.every((b) => (b.catatan == null) || pm)).toBe(true);
    }
    // Pengaturan › Anggaran: Pemodal saja (slice A, kritik bocor W-3/W-4).
    expect(dto.pos_anggaran != null).toBe(pm);

    // Penanda tambahan slice D: pembayaran membawa musimnya (gerbang baris = L); TK-9 tanpa jenis bertanda.
    if (dto.bagi_hasil) expect(dto.bagi_hasil.pembayaran[0].siklus_id).toBe(PEMBAYARAN_SIMULASI[0].siklus_id);
    if (dto.tenaga_kerja) {
      expect(dto.tenaga_kerja.kegiatan.per_jenis.every((b) => typeof b.tanpa_jenis === "boolean")).toBe(true);
      expect(dto.tenaga_kerja.kegiatan.per_lahan.every((b) => typeof b.tanpa_lahan === "boolean")).toBe(true);
    }

    // Indeks: halaman terbuka saja, kosong bila tidak ada laporan.
    const harapIndeks = daftarLaporan(p).length === 0 ? [] : URUTAN_LAPORAN.filter((k) => bolehHalaman(p, k));
    expect(dto.indeks.kelompok.flatMap((g) => g.butir.map((b) => b.kode))).toEqual(harapIndeks);
    const neraca = dto.indeks.kelompok.flatMap((g) => g.butir).find((b) => b.kode === "neraca");
    if (neraca && !L) expect(neraca.ringkas).not.toMatch(/selisih Rp/);
  });

  it("N saja: neraca tanpa pasiva; L saja: laba dan bagi hasil tanpa *_rinci dan tanpa tautan Buku › Transaksi", () => {
    const n = semuaDto(pengelola(false, false, true), hasil);
    expect(n.neraca?.pasiva).toBeNull();
    expect(n.neraca?.selisih).toBeNull();
    expect(n.laba).toBeNull();
    expect(n.bagi_hasil).toBeNull();
    const l = semuaDto(pengelola(false, true, false), hasil);
    expect(l.neraca).toBeNull();
    expect(l.laba).not.toBeNull();
    expect(cariKunci(l, (k) => k.endsWith("_rinci"))).toEqual([]);
    expect(kumpulkanHref(l).filter((h) => /\/buku\/transaksi/.test(h))).toEqual([]);
  });

  it("Kasbon pribadi: baris 'Dipotong dari bagi hasil' selalu ada, satu per musim ditutup yang memotong (D-5)", () => {
    const rows = potongKasbonDipotong(hasil);
    const s2 = hasil.inti.bagi_hasil.musim.find((x) => x.siklus_id === "s2")!;
    const nama = hasil.data.siklus.find((s) => s.id === "s2")!.nama;
    expect(rows).toEqual([{ siklus_id: "s2", nama, tanggal: TUTUP_SIMULASI.s2, teks: teksDipotongKasbon(nama, s2.piutang_dipotong), nilai: s2.piutang_dipotong }]);
    expect(rows[0].teks).toMatch(/^Dipotong dari bagi hasil .+ · −Rp /);
    expect(bolehLaporan(pengelola(false, false, false), "kasbon.dipotong")).toBe(true);
  });

  it("potongTutupBuku null untuk setiap Pengelola, juga dengan semua sakelar dan masukan Pemodal", () => {
    for (const [, p] of KOMBINASI.filter(([, x]) => x.peran === "pengelola")) {
      expect(potongTutupBuku(p, hasil, HARI, { ...MASUKAN_PEMODAL, musim: "s2" })).toBeNull();
      expect(potongTutupBuku(p, hasil, HARI)).toBeNull();
    }
  });

  it("daftarLaporan: Operasional saja []; T; L; N (kelayakan ikut N sejak Tahap 5 D-25)", () => {
    expect(daftarLaporan(pengelola(false, false, false))).toEqual([]);
    expect(daftarLaporan(pengelola(true, false, false))).toEqual(["tenaga_kerja"]);
    expect(daftarLaporan(pengelola(false, true, false))).toEqual(["laba", "bagi_hasil", "harga_jual"]);
    expect(daftarLaporan(pengelola(false, false, true))).toEqual(["neraca", "anggaran", "kebutuhan_dana", "kelayakan"]);
    expect(daftarLaporan(pengelola(false, true, false))).not.toContain("kelayakan");
    expect(daftarLaporan(pemodal())).toEqual(URUTAN_LAPORAN.filter((k) => k !== "stok"));
  });

  it("indeks: baris kelayakan bertaut ke /laporan/kelayakan tanpa tanda; kalimat netral tanpa kait modul (D-25)", () => {
    for (const [, p] of KOMBINASI) {
      const butir = potongIndeksLaporan(p, hasil, HARI).kelompok.flatMap((g) => g.butir);
      const k = butir.find((b) => b.kode === "kelayakan");
      expect(k != null, JSON.stringify(p.sakelar)).toBe(bolehHalaman(p, "kelayakan") && daftarLaporan(p).length > 0);
      if (k) {
        expect(k.href).toBe(`${DASAR}/laporan/kelayakan`);
        expect(k.tanda).toBeNull();
        expect(k.ringkas).toBe(TEKS_INDEKS_KELAYAKAN_KOSONG);
      }
      expect(butir.every((b) => b.tanda == null)).toBe(true);
    }
  });

  it("GERBANG_LAPORAN dan GERBANG_HALAMAN setara dengan bolehLihat (izin.ts) untuk setiap sakelar, peran, dan elemen", () => {
    const tampilan: Record<Sakelar, Tampilan> = { T: "semua_transaksi", L: "laba_bagi_hasil", N: "neraca_anggaran" };
    for (const [, p] of KOMBINASI) {
      const penuh: SakelarAkses = { izin_catat_kas_pemodal: false, izin_catat_penjualan: false, izin_ubah_timeline: false, ...p.sakelar };
      const lihat = (s: Sakelar) => bolehLihat(p.peran, penuh, tampilan[s]);
      const harap = (syarat: (typeof GERBANG_LAPORAN)[ElemenLaporan]) =>
        p.peran === "pemodal" ||
        (syarat === "selalu" ? true : syarat === "pemodal" ? false : "semua" in syarat ? syarat.semua.every(lihat) : syarat.salah_satu.some(lihat));
      for (const [kode, syarat] of Object.entries(GERBANG_LAPORAN) as [ElemenLaporan, (typeof GERBANG_LAPORAN)[ElemenLaporan]][]) {
        expect(bolehLaporan(p, kode), kode).toBe(harap(syarat));
      }
      for (const [kode, syarat] of Object.entries(GERBANG_HALAMAN) as [HalamanLaporan, (typeof GERBANG_HALAMAN)[HalamanLaporan]][]) {
        expect(bolehHalaman(p, kode), kode).toBe(harap(syarat));
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 3. Bentuk href (B-9)
// ---------------------------------------------------------------------------

describe("bentuk href (B-9, kritik ux S-4)", () => {
  it("Buku: dari= dan tab yang dibuka aksesBuku; laporan, aset, anggaran: bentuk hrefLaporan/hrefAset/hrefAnggaran", () => {
    const jalurLaporan = new Map(URUTAN_LAPORAN.flatMap((k) => (hrefLaporan(DASAR, k) ? [[hrefLaporan(DASAR, k)!, k] as const] : [])));
    const jalurAset = hrefAset(DASAR);
    const jalurAnggaran = hrefAnggaran(DASAR);
    let banyak = 0;
    for (const [nama, p] of KOMBINASI) {
      const pm = p.peran === "pemodal";
      const akses = aksesBuku(kxTiruan(p));
      const dto = semuaDto(p, hasil, pm ? MASUKAN_PEMODAL : {});
      for (const h of kumpulkanHref(dto)) {
        banyak++;
        expect(h.startsWith(`${DASAR}/`), `${nama}: ${h}`).toBe(true);
        const jalur = h.split(/[?#]/)[0];
        const buku = /^\/k\/[^/]+\/buku\/([^/?#]+)/.exec(h);
        if (buku) {
          const tab = buku[1] as TabBuku;
          expect(TAB_BUKU as readonly string[], h).toContain(tab);
          expect(akses[tab], `${nama}: tab ${tab} tertutup tetapi ditautkan (${h})`).not.toBeNull();
          if (tab === "transaksi" || tab === "kegiatan") expect(h, h).toMatch(/[?&]dari=/);
          if (tab === "aset") expect(jalur).toBe(jalurAset);
        } else if (jalur.startsWith(`${DASAR}/laporan`)) {
          const kode = jalurLaporan.get(jalur);
          expect(kode, `${nama}: ${h}`).toBeDefined();
          // B-9: tautan ke laporan yang halamannya tertutup bagi penonton ini tidak pernah dikirim.
          expect(bolehHalaman(p, kode!), `${nama}: ${h}`).toBe(true);
        } else if (jalur.startsWith(`${DASAR}/pengaturan/anggaran`)) {
          expect(jalur).toBe(jalurAnggaran);
          expect(pm).toBe(true);
        } else if (jalur.startsWith(`${DASAR}/pengaturan/musim`)) {
          expect(pm, `${nama}: ${h}`).toBe(true);
        } else if (jalur === `${DASAR}/stok` || jalur.startsWith(`${DASAR}/lainnya/`)) {
          // Stok (selalu), Kasbon pribadi (selalu): halaman yang sudah ada.
        } else if (/^\/k\/[^/]+\/catatan\/belanja\/[^/]+$/.test(jalur)) {
          // Buku › Aset: baris milik penonton sendiri tanpa T membuka Catatan miliknya (kritik bocor S-2).
        } else {
          throw new Error(`${nama}: href tak dikenal ${h}`);
        }
      }
    }
    expect(banyak).toBeGreaterThan(50);
  });

  it("setiap href Laporan, Buku › Aset, dan Pengaturan › Anggaran menuju page.tsx nyata (S-10; slice D)", () => {
    const akar = join(process.cwd(), "src", "app", "k", "[usahaId]");
    const rute: string[] = [];
    const jelajah = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) jelajah(p);
        else if (n === "page.tsx") rute.push("/" + relative(akar, d).split(sep).filter(Boolean).join("/"));
      }
    };
    jelajah(akar);
    const cocokRute = (jalur: string) => {
      const seg = jalur.split("/").filter(Boolean);
      return rute.some((r) => {
        const rs = r.split("/").filter(Boolean);
        return rs.length === seg.length && rs.every((x, i) => (/^\[.+\]$/.test(x) ? true : x === seg[i]));
      });
    };
    // Semua pembangun href Tahap 4 (termasuk yang belum muncul di data uji) dan setiap href DTO semua penonton.
    const semua = new Set<string>([
      ...URUTAN_LAPORAN.flatMap((k) => (hrefLaporan(DASAR, k) ? [hrefLaporan(DASAR, k)!] : [])),
      hrefAset(DASAR),
      hrefAset(DASAR, "a1"),
      hrefAnggaran(DASAR),
      hrefAnggaran(DASAR, { musim: "umum", pos: "p1" }),
    ]);
    for (const [, p] of KOMBINASI) for (const h of kumpulkanHref(semuaDto(p, hasil, p.peran === "pemodal" ? MASUKAN_PEMODAL : {}))) semua.add(h);
    expect(semua.size).toBeGreaterThan(20);
    for (const h of semua) {
      expect(h.startsWith(`${DASAR}/`), h).toBe(true);
      const jalur = h.slice(DASAR.length).split(/[?#]/)[0];
      expect(cocokRute(jalur), `rute ${jalur} (${h})`).toBe(true);
    }
    // Setiap halaman laporan yang punya segmen memang ada (kelayakan sejak Tahap 5: `laporan/kelayakan/page.tsx`).
    expect(hrefLaporan(DASAR, "kelayakan")).toBe(`${DASAR}/laporan/kelayakan`);
    for (const k of URUTAN_LAPORAN) {
      const h = hrefLaporan(DASAR, k);
      if (h) expect(cocokRute(h.slice(DASAR.length).split(/[?#]/)[0]), k).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. Tutup buku musim ditutup; hutang 30 hari; laba href_tutup
// ---------------------------------------------------------------------------

describe("isi DTO yang bercabang", () => {
  it("tutup buku s2: penutup lama 'Mantan anggota', batal ditolak karena ada pembayaran, tautan bayar sisa", () => {
    const t = potongTutupBuku(pemodal(), hasil, HARI, { ...MASUKAN_PEMODAL, musim: "s2" })!;
    expect(t.mode).toBe("ditutup");
    expect(t.ditutup?.oleh).toBe("Mantan anggota");
    expect(t.ditutup?.boleh_batal).toBe(false);
    expect(t.ditutup?.alasan_tidak_batal).toBe(pesanBatalAdaPembayaran(PEMBAYARAN_SIMULASI[0].jumlah_dibayar));
    expect(t.ditutup?.href_bayar).toBe(hrefLaporan(DASAR, "bagi_hasil", { bayar: "s2" }));
    const t1 = potongTutupBuku(pemodal(), hasil, HARI, { ...MASUKAN_PEMODAL, musim: "s1" })!;
    expect(t1.ditutup?.oleh).toBe("Pemodal Simulasi");
    expect(t1.ditutup?.boleh_batal).toBe(false); // bukan tutup buku terakhir
    // Tanpa musim terbuka: musim yang ditutup paling akhir terpilih bawaan (temuan walkthrough W-3), bukan mode kosong.
    const bawaan = potongTutupBuku(pemodal(), hasil, HARI, MASUKAN_PEMODAL)!;
    expect(bawaan.mode).toBe("ditutup");
    expect(bawaan.musim?.id).toBe("s2");
  });

  it("laba: href_tutup hanya Pemodal dan hanya untuk musim terbuka", () => {
    const awal = hitung(dataHitungSimulasi("A"), HARI_INI_LANGKAH.A);
    expect(potongLaba(pemodal(), awal, { musim: "s1" })?.href_tutup).toBe(hrefLaporan(DASAR, "tutup_buku", { musim: "s1" }));
    expect(potongLaba(pengelola(true, true, true), awal, { musim: "s1" })?.href_tutup).toBeNull();
    expect(potongLaba(pemodal(), hasil, { musim: "s2" })?.href_tutup).toBeNull();
  });

  it("hutang_30: hanya sisa > 0 dan jatuh tempo ≤ hariIni + 30; Σ = DN-1, termasuk hutang kelebihan bayar (akuntansi W-3)", () => {
    const d0 = dataE1();
    const hutang = (id: string, jumlah_awal: number, jatuh_tempo: Tanggal | null) => ({
      id,
      tanggal: "2027-05-01",
      pihak: `Pihak ${id}`,
      uraian: null,
      jumlah_awal,
      jatuh_tempo,
      terkait: "lainnya" as const,
      tahun_usaha_id: null,
      unit_id: null,
      transaksi_asal_id: null,
    });
    const cicil = (id: string, hutang_id: string, jumlah: number) => ({
      ...d0.transaksi[0],
      id,
      no_bukti: id,
      tanggal: "2027-05-20",
      status: "cicilan_hutang" as const,
      hutang_id,
      jumlah,
      aset_id: null,
    });
    const d: DataHitung = {
      ...d0,
      hutang: [hutang("H1", 1_000_000, "2027-06-20"), hutang("H2", 500_000, "2027-06-15"), hutang("H3", 400_000, "2027-05-30"), hutang("H4", 700_000, "2027-08-01"), hutang("H5", 300_000, null)],
      transaksi: [...d0.transaksi, cicil("C1", "H2", 650_000), cicil("C2", "H3", 100_000)],
    };
    const h = hitung(d);
    const k = potongLaporanKebutuhan(pemodal(), h, HARI)!;
    // H1 (dalam 30 hari), H3 (lewat jatuh tempo, sisa 300.000); H2 kelebihan bayar, H4 > 30 hari, H5 tanpa jatuh tempo.
    expect(k.hutang_30.map((x) => x.pihak)).toEqual(["Pihak H3", "Pihak H1"]);
    expect(k.hutang_30.map((x) => x.sisa)).toEqual([300_000, 1_000_000]);
    const dn1 = k.grafik.baris.find((b) => b.kode === "DN-1")!.nilai;
    expect(jumlahDari(k.hutang_30, (x) => x.sisa)).toBeCloseTo(dn1, 6);
    expect(k.hutang_30.every((x) => x.href.startsWith(`${DASAR}/buku/hutang/`))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 5. muatLaporan / muatTutupBuku: Pengelola {} (bocor S-3)
// ---------------------------------------------------------------------------

describe("muatLaporan dan muatTutupBuku (basis data uji)", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  beforeAll(async () => {
    u = await dbUji();
    k = await siapkanKebunKosong(u.db);
  });
  afterAll(() => u?.tutup());

  it("Pengelola mendapat {} (tidak ada kueri nama, tutup buku, atau catatan pembayaran)", async () => {
    expect(await muatLaporan(k.kxPengelola)).toEqual({});
    const h = await A.hitungUsaha(k.kxPengelola, { hariIni: HARI });
    expect(await muatTutupBuku(k.kxPengelola, h, HARI, { musim: "apa-saja" })).toEqual({});
  });

  it("Pemodal mendapat nama anggota (nama saja), tutup buku berlaku, catatan pembayaran", async () => {
    const m = await muatLaporan(k.kxPemodal);
    expect(Object.keys(m).sort()).toEqual(["nama", "pembayaran_catatan", "tutup"]);
    expect(Object.values(m.nama ?? {}).sort()).toEqual(["Pemodal Uji", "Pengelola Uji"]);
    expect(m.tutup).toEqual([]);
    expect(m.pembayaran_catatan).toEqual({});
    const h = await A.hitungUsaha(k.kxPemodal, { hariIni: HARI });
    // Kebun kosong: tidak ada musim produksi, jadi tidak ada pratinjau.
    expect(await muatTutupBuku(k.kxPemodal, h, HARI, {})).toEqual({});
  });
});
