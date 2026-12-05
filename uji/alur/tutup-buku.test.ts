/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji alur tutup buku dua musim lewat perintah nyata (rancangan Tahap 4 §8.2; kriteria selesai RANCANGAN §11 Tahap 4:
 * neraca seimbang sebelum dan sesudah pembayaran bagi hasil, dan simulasi dua musim sampai tutup buku menghasilkan
 * BH-1..BH-9 yang diharapkan).
 *
 * Skenario dan angka harapan dari fixture `uji/bantu/simulasi-dua-musim.ts` (sintetis, tanpa data kebun), yang juga
 * dipakai uji mesin `uji/hitung/simulasi-dua-musim.test.ts`. Di sini setiap entri melewati jalur Server Action tanpa
 * Next: FormData (isian + kunci_kirim, pengguna_draf, usaha_draf) → `periksaKiriman` → `uraiFormData` → perintah, dengan
 * `opsi.hariIni` disuntikkan per langkah (HARI_INI_LANGKAH). Angka dibaca dari `A.hitungUsaha(kx, {hariIni}).inti` dan
 * baris tersimpan, lalu dibandingkan dengan fixture.
 *
 * Langkah (§8.2, dengan perbaikan kritik):
 * 1. Buka s1 (jadikan berjalan), catat entri A, buka s2 (W-BUKA-TUMPANG, musim berjalan tetap s1), catat U2 dan J1 → A.
 * 2. Tutup s1 dengan `berjalan_baru` = s2 (kritik ux W-2): sidik pratinjau = sidik angka tersimpan (D-9); angka
 *    tersimpan, dicakup, riwayat; kirim ulang; "sudah ditutup"; Pengelola ditolak; kunci musim untuk semua peran,
 *    termasuk kegiatan menurut tanggal (D-17); penyunting umum tidak mengurai status/tanggal buka (kritik ux W-1).
 * 3. Batal s1 → BH, NR, LB sama dengan keadaan tepat sebelum tutup pada hariIni yang sama; kirim ulang kunci tutup
 *    sesudah batal tidak menutup lagi; tutup ulang → angka sama.
 * 4. Catat entri C (U4 bertanggal mundur diterima dan masuk LB-8 s2) → C.
 * 5. Penolakan tutup s2: P-5 (GalatData, bukan Error mentah), P-4 (penjualan tanpa harga, lalu dihapus), sidik basi
 *    (Biaya Umum bertanggal ≤ T dicatat sesudah pratinjau, lalu dihapus; kritik akuntansi S-7.3). Tutup s2 → D.
 * 6. Batal s2 → C tepat; tutup ulang → D tepat.
 * 7. P4 → E0; bayar B1 → E1 (kirim ulang tidak menulis lagi); bayar B2 → E2; penolakan bayar dan batal; hapus B2 → E1
 *    tepat (kritik akuntansi S-7.4).
 * 8. Keputusan 26 di kebun baru (basis data kedua): R1 −1.500.000 Kas Pemodal sebelum tutup s2, lalu musim ke-3.
 * 9. Ringkasan riwayat tutup buku, batal, buka musim, dan pembayaran (§4.5).
 *
 * Penjualan wajib berlahan di formulir; fixture tidak berlahan. Semua penjualan uji dicatat di lahan L2 (LB-1 per musim
 * tidak bergantung pada lahan).
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { formatRupiah } from "@/inti/angka";
import { bacaAngkaTutupBuku, type AngkaTutupBuku, type BagiHasilMusim, type HasilHitungInti, type HasilNeraca, type Tanggal } from "@/inti/hitung";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import type { OpsiCatat } from "@/inti/catat/bersama/hasil";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { catatBelanja, ubahBelanja, hapusBelanja } from "@/inti/catat/belanja/belanja";
import { kirimDana } from "@/inti/catat/dana/dana";
import { catatPenjualan, hapusPenjualan } from "@/inti/catat/penjualan/penjualan";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { bukaMusim } from "@/inti/catat/musim/musim";
import { PESAN_BAYAR_TIDAK_ADA } from "@/inti/catat/musim/teks";
import { tutupBukuMusim, batalkanTutupBuku } from "@/inti/catat/tutup/tutup";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import { sidikTutup } from "@/inti/catat/tutup/sidik";
import { catatPembayaranBagiHasil, hapusPembayaranBagiHasil } from "@/inti/catat/bagi-hasil/bayar";
import { PESAN_BATAL_BUKAN_TERAKHIR, PESAN_BAYAR_LUNAS, PESAN_SIDIK_BASI, TEKS_ALASAN_TUTUP } from "@/inti/tampil/laporan/nama";
import { pesanBatalAdaPembayaran } from "@/inti/tampil/laporan/teks";
import { rupiahBertanda, tanggalPendek } from "@/inti/tampil/teks-umum";
import { ringkasRiwayat } from "@/app/k/[usahaId]/pengaturan/riwayat/ringkas";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";
import {
  ASET_SIMULASI,
  HARAPAN_BAGI_HASIL,
  HARAPAN_BAYAR,
  HARAPAN_DICAKUP,
  HARAPAN_KEPUTUSAN_26,
  HARAPAN_LABA,
  HARAPAN_MUSIM_KETIGA,
  HARAPAN_NERACA,
  HARAPAN_RINGKAS_D,
  HARAPAN_SEMENTARA_A,
  HARI_INI_LANGKAH,
  KATEGORI_SIMULASI,
  KIRIMAN_SIMULASI,
  LAHAN_SIMULASI,
  MUSIM_KETIGA_SIMULASI,
  MUSIM_SIMULASI,
  PEMBAYARAN_SIMULASI,
  PENGATURAN_SIMULASI,
  PENGEMBALIAN_SIMULASI,
  PENJUALAN_KETIGA_SIMULASI,
  PENJUALAN_SIMULASI,
  PIUTANG_KETIGA_SIMULASI,
  TAHUN_SIMULASI,
  TRANSAKSI_SIMULASI,
  TUTUP_SIMULASI,
  type BarisSimulasi,
  type HarapanNeraca,
  type LangkahCatat,
  type PenjualanSimulasi,
} from "../bantu/simulasi-dua-musim";

vi.mock("server-only", () => ({}));
const { konfigDaftar, muatPilihan } = await import("@/app/k/[usahaId]/pengaturan/_editor/konfigurasi");
const { uraiIsian } = await import("@/app/k/[usahaId]/pengaturan/_editor/urai");

const WAKTU = 120_000;
const SIDIK_PALSU = "0000000000000000";
/** Lahan semua penjualan uji (lihat kepala berkas). */
const LAHAN_JUAL = "L2";
const H = HARI_INI_LANGKAH;

// ---------------------------------------------------------------------------
// Kebun uji dan jalur kiriman
// ---------------------------------------------------------------------------

type Isian = Record<string, string | null | undefined>;

type Kebun = {
  u: Awaited<ReturnType<typeof dbUji>>;
  k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  /** Konteks Pemodal dan Pengelola, dibuat ulang sesudah pengaturan simulasi ditulis. */
  P: A.Konteks;
  G: A.Konteks;
  /** Kode fixture (L1, th1, s1, T1, K1, J1, a1, sub:bu_saprodi, …) → id basis data. */
  id: Record<string, string>;
  /** Id basis data → kode fixture (untuk membaca transaksi_dicakup dan rincian LB-8). */
  kode: Map<string, string>;
  /** Isian Catat belanja tiap kode transaksi (diputar ulang sebagai ubahBelanja untuk uji kunci). */
  isian: Record<string, Isian>;
  nomor: number;
};

/** Kunci kiriman 32 heks baru (deterministik per kebun). */
function kunciBaru(kb: Kebun): string {
  return (0x5e0000 + ++kb.nomor).toString(16).padStart(32, "0");
}

type Perintah<H> = (kx: A.Konteks, isian: unknown, opsi: OpsiCatat) => Promise<H>;

/**
 * Jalur Server Action tanpa Next (pola `jalankan()` di kebun-acuan): FormData → periksaKiriman → uraiFormData →
 * perintah. Nilai null/undefined tidak dikirim.
 */
async function kirim<H>(kx: A.Konteks, perintah: Perintah<H>, isian: Isian, hariIni: Tanggal, kunci: string): Promise<H> {
  const fd = new FormData();
  for (const [nama, nilai] of Object.entries(isian)) if (nilai != null) fd.append(nama, nilai);
  fd.append("kunci_kirim", kunci);
  fd.append("pengguna_draf", kx.pengguna.id);
  fd.append("usaha_draf", kx.usaha_id);
  const k = periksaKiriman(kx, kx.usaha_id, fd);
  return perintah(kx, uraiFormData(fd), { hariIni, kunci: k.kunci });
}

/** Rupiah seperti yang diketik di formulir ("Rp 1.200.000"). */
const rp = (n: number) => formatRupiah(n);

/** Kebun kosong + data induk skenario lewat lapisan akses; semua musim dibuat di awal berstatus rencana. */
async function siapkanKebun(): Promise<Kebun> {
  const u = await dbUji();
  const k = await siapkanKebunKosong(u.db);
  const kb: Kebun = { u, k, P: k.kxPemodal, G: k.kxPengelola, id: {}, kode: new Map(), isian: {}, nomor: 0 };
  const buat = async (tindakan: A.Tindakan, tabel: any, nilai: Record<string, unknown>) => ((await A.buat(kb.P, tindakan, tabel, nilai as never)) as { id: string }).id;

  for (const [i, l] of LAHAN_SIMULASI.entries()) {
    kb.id[l.id] = await buat("atur_usaha", S.unit, { kode: l.kode, kepemilikan: l.kepemilikan, ukuran: l.ukuran, urutan: i + 1 });
  }
  kb.id[TAHUN_SIMULASI.id] = await buat("atur_usaha", S.tahun_usaha, { nama: TAHUN_SIMULASI.nama, mulai: TAHUN_SIMULASI.mulai, akhir: TAHUN_SIMULASI.akhir });
  // LB-3/LB-4 membagi ke musim penanggung yang sudah ada saat tutup: p1, s1, s2 dibuat sekarang; s3 hanya di varian.
  for (const m of MUSIM_SIMULASI) {
    kb.id[m.id] = await buat("kelola_musim", S.siklus, {
      nama: m.nama,
      jenis: m.jenis,
      tahun_usaha_id: kb.id[TAHUN_SIMULASI.id],
      tanggung_biaya_bersama: m.jenis === "produksi",
      urutan: m.urutan,
    });
  }
  for (const [i, [jenis, x]] of Object.entries(KATEGORI_SIMULASI).entries()) {
    const kat = await buat("atur_usaha", S.kategori, { nama: x.kategori.nama, peran: x.kategori.peran, urutan: i + 1 });
    kb.id[`sub:${jenis}`] = await buat("atur_usaha", S.sub_kategori, { kategori_id: kat, nama: x.sub.nama, jenis: x.sub.jenis, urutan: i + 1 });
  }
  // Musim berjalan diisi lewat Buka musim (langkah 1), bukan dari fixture.
  const p = PENGATURAN_SIMULASI;
  await A.ubahPengaturanUsaha(kb.P, {
    upah_per_hok: p.upah_per_hok,
    porsi_pengelola: p.porsi_pengelola,
    potong_biaya_umum: p.potong_biaya_umum,
    potong_penyusutan: p.potong_penyusutan,
    perlakuan_rugi: p.perlakuan_rugi,
    jatah_pribadi_per_minggu: p.jatah_pribadi_per_minggu,
    siklus_per_tahun: p.siklus_per_tahun,
    masa_manfaat_persiapan_milik_tahun: p.masa_manfaat_persiapan_milik_tahun,
  });
  // Konteks menyimpan pengaturan saat dibuat: dibuat ulang agar porsi 0,4 dan lainnya terbaca.
  kb.P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  kb.G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
  return kb;
}

/** Isian Catat belanja satu baris fixture (sumber dana selalu dikirim: bawaan formulir adalah Dana Operasional). */
function isianBaris(kb: Kebun, b: BarisSimulasi): Isian {
  return {
    tanggal: b.tanggal,
    sub_kategori_id: kb.id[`sub:${b.jenis}`],
    jumlah: rp(b.jumlah),
    unit_id: b.unit_id ? kb.id[b.unit_id] : null,
    lingkup_unit: b.unit_id ? "unit" : "umum",
    siklus_id: b.siklus_id ? kb.id[b.siklus_id] : null,
    tahun_usaha_id: b.tahun_usaha_id ? kb.id[b.tahun_usaha_id] : null,
    sumber_dana: b.sumber_dana,
    status: "lunas",
  };
}

function isianJual(kb: Kebun, j: Pick<PenjualanSimulasi, "tanggal" | "siklus_id" | "berat_kg" | "harga_per_kg" | "potongan_per_kg">): Isian {
  return {
    tanggal: j.tanggal,
    unit_id: kb.id[LAHAN_JUAL],
    siklus_id: kb.id[j.siklus_id],
    berat_kg: String(j.berat_kg),
    harga_per_kg: rp(j.harga_per_kg),
    potongan_per_kg: rp(j.potongan_per_kg),
  };
}

/** Mencatat satu kode fixture (transaksi, kiriman dana, atau penjualan) lewat perintah formulirnya. */
async function catatKode(kb: Kebun, kode: string, hariIni: Tanggal) {
  const t = [...TRANSAKSI_SIMULASI, PIUTANG_KETIGA_SIMULASI].find((x) => x.kode === kode);
  if (t) {
    const isian = isianBaris(kb, t);
    const aset = ASET_SIMULASI.find((a) => a.id === t.aset_id);
    const tambahan: Isian = aset ? { "aset.pilihan": "baru", "aset.nama": aset.nama, "aset.umur_tahun": String(aset.umur_tahun) } : {};
    const kx = t.oleh === "pengelola" ? kb.G : kb.P;
    const h = await kirim(kx, catatBelanja, { ...isian, ...tambahan }, hariIni, kunciBaru(kb));
    kb.id[kode] = h.id;
    kb.kode.set(h.id, kode);
    kb.isian[kode] = isian;
    if (aset) kb.id[aset.id] = h.ids.aset;
    return h;
  }
  const x = KIRIMAN_SIMULASI.find((r) => r.kode === kode);
  if (x) {
    const h = await kirim(kb.P, kirimDana, { tanggal: x.tanggal, jumlah: rp(x.jumlah) }, hariIni, kunciBaru(kb));
    kb.id[kode] = h.id;
    return h;
  }
  const j = [...PENJUALAN_SIMULASI, PENJUALAN_KETIGA_SIMULASI].find((r) => r.kode === kode);
  if (j) {
    const h = await kirim(kb.P, catatPenjualan, isianJual(kb, j), hariIni, kunciBaru(kb));
    kb.id[kode] = h.id;
    return h;
  }
  throw new Error(`Kode ${kode} tidak ada di fixture.`);
}

/** Urutan pencatatan §8.2 per langkah fixture (buka s2 disisipkan sebelum U2 di langkah A). */
const CATAT_A_AWAL = ["T1", "T2", "U0", "K1", "A1", "T3", "U1", "P1", "P2"];
const CATAT_A_AKHIR = ["U2", "J1"];
const CATAT_C = ["U3", "U4", "K2", "T4", "A2", "P3", "J2"];
const CATAT_E0 = ["P4"];

function kodeLangkah(l: LangkahCatat): string[] {
  return [
    ...TRANSAKSI_SIMULASI.filter((b) => b.langkah === l).map((b) => b.kode),
    ...KIRIMAN_SIMULASI.filter((b) => b.langkah === l).map((b) => b.kode),
    ...PENJUALAN_SIMULASI.filter((b) => b.langkah === l).map((b) => b.kode),
  ].sort();
}

const buka = (kb: Kebun, sid: string, tanggal_buka: Tanggal, hariIni: Tanggal, jadikan?: "ya" | "tidak") =>
  kirim(kb.P, bukaMusim, { siklus_id: kb.id[sid], tanggal_buka, jadikan_berjalan: jadikan }, hariIni, kunciBaru(kb));

const pratinjau = async (kb: Kebun, sid: string, T: Tanggal, hariIni: Tanggal) =>
  pratinjauTutup({ data: await A.muatDataHitung(kb.P), hariIni, siklus_id: kb.id[sid], tanggal: T });

/** Isian tutup buku dengan sidik pratinjau terbaru (sidik palsu bila pratinjau tidak boleh). */
async function isianTutup(kb: Kebun, sid: string, T: Tanggal, hariIni: Tanggal, lain: Isian = {}): Promise<Isian> {
  const p = await pratinjau(kb, sid, T, hariIni);
  return { siklus_id: kb.id[sid], tanggal_tutup: T, sidik: p.sidik ?? SIDIK_PALSU, ...lain };
}

const hitung = async (kb: Kebun, hariIni: Tanggal): Promise<HasilHitungInti> => (await A.hitungUsaha(kb.P, { hariIni })).inti;
const ambilSiklus = (kb: Kebun, sid: string) => A.ambil(kb.P, S.siklus, kb.id[sid]);
const berjalanKini = async (kb: Kebun) => (await A.konteksUsaha(kb.u.db, kb.k.pemodal, kb.k.usaha)).pengaturan.siklus_berjalan_id;
const tutupBerlaku = async (kb: Kebun, sid: string) =>
  (await A.daftar(kb.P, S.tutup_buku)).filter((t) => t.siklus_id === kb.id[sid] && !t.dibatalkan_pada);

async function bacaTutup(kb: Kebun, id: string): Promise<{ baris: typeof S.tutup_buku.$inferSelect; angka: AngkaTutupBuku; dicakup: string[] }> {
  const baris = await A.ambil(kb.P, S.tutup_buku, id);
  if (!baris) throw new Error(`tutup_buku ${id} tidak ada`);
  return { baris, angka: bacaAngkaTutupBuku(baris.angka), dicakup: JSON.parse(baris.transaksi_dicakup) as string[] };
}

/** Id transaksi → kode fixture, terurut (id yang tidak dikenal tampil apa adanya agar selisihnya terbaca). */
const keKode = (kb: Kebun, ids: readonly string[]) => ids.map((x) => kb.kode.get(x) ?? x).sort();

const musimBH = (kb: Kebun, h: HasilHitungInti, sid: string): BagiHasilMusim => {
  const m = h.bagi_hasil.musim.find((x) => x.siklus_id === kb.id[sid]);
  if (!m) throw new Error(`Musim ${sid} tidak ada di BH.`);
  return m;
};

/** Setiap pos neraca tepat (pos nol, subtotal, selisih, status); persen_ekuitas diturunkan (pola uji mesin). */
function periksaNeraca(n: HasilNeraca, harapan: HarapanNeraca) {
  expect(n).toEqual({ ...harapan, persen_ekuitas: n.persen_ekuitas });
  expect(n.persen_ekuitas).toBe(harapan.total_aset === 0 ? null : harapan.ekuitas / harapan.total_aset);
}

/** NR-6 seimbang, NR-4.4 = hutang bagi hasil, dan invarian D-7 hutang = Σ sisa_dibayar − dibayar_tanpa_tutup. */
function periksaInvarian(h: HasilHitungInti) {
  expect(h.neraca.selisih).toBe(0);
  expect(h.neraca.status).toBe("seimbang");
  expect(h.neraca.hutang_bagi_hasil).toBe(h.bagi_hasil.hutang_bagi_hasil);
  const sisa = h.bagi_hasil.musim.filter((m) => m.ditutup).reduce((a, m) => a + (m.sisa_dibayar ?? 0), 0);
  expect(h.bagi_hasil.hutang_bagi_hasil).toBe(sisa - h.bagi_hasil.dibayar_tanpa_tutup);
}

async function galat(p: Promise<unknown>): Promise<Error> {
  return p.then(
    () => {
      throw new Error("diharapkan ditolak");
    },
    (e: unknown) => e as Error,
  );
}

// ---------------------------------------------------------------------------
// Alur utama
// ---------------------------------------------------------------------------

describe("alur tutup buku dua musim lewat perintah (§8.2)", () => {
  let kb: Kebun;
  /** Keadaan tepat sebelum tutup s1 dan s2, pada hariIni = tanggal tutup (pembanding batal). */
  let praS1: HasilHitungInti;
  let praS2: HasilHitungInti;
  const tb: Record<string, string> = {};
  const simpan: Record<string, { isian: Isian; kunci: string }> = {};

  beforeAll(async () => {
    kb = await siapkanKebun();
  }, WAKTU);
  afterAll(() => kb?.u.tutup());

  it("urutan catat uji = entri fixture per langkah", () => {
    expect([...CATAT_A_AWAL, ...CATAT_A_AKHIR].sort()).toEqual(kodeLangkah("A"));
    expect([...CATAT_C].sort()).toEqual(kodeLangkah("C"));
    expect([...CATAT_E0].sort()).toEqual(kodeLangkah("E0"));
  });

  it(
    "langkah 1: buka s1 (berjalan), catat, buka s2 (W-BUKA-TUMPANG, berjalan tetap s1), catat → neraca A",
    async () => {
      const b1 = await buka(kb, "s1", "2026-09-01", H.A, "ya");
      expect(b1).toMatchObject({ ulang: false, langkah: "buka", peringatan: [] });
      expect(await ambilSiklus(kb, "s1")).toMatchObject({ status: "terbuka", tanggal_buka: "2026-09-01" });
      expect(await berjalanKini(kb)).toBe(kb.id.s1);

      for (const kode of CATAT_A_AWAL) await catatKode(kb, kode, H.A);

      // Bawaan D-16 untuk s2: tidak (musim berjalan s1 masih terbuka).
      const b2 = await buka(kb, "s2", "2027-01-05", H.A);
      expect(b2.peringatan.map((p) => p.kode)).toContain("W-BUKA-TUMPANG");
      expect(await berjalanKini(kb)).toBe(kb.id.s1);

      for (const kode of CATAT_A_AKHIR) await catatKode(kb, kode, H.A);
      expect(Object.keys(kb.id)).toEqual(expect.arrayContaining(["a1", ...CATAT_A_AWAL, ...CATAT_A_AKHIR]));

      const h = await hitung(kb, H.A);
      periksaNeraca(h.neraca, HARAPAN_NERACA.A);
      periksaInvarian(h);
      // Angka sementara (kritik akuntansi S-7.1): rantai rugi melewati musim terbuka, saldo rugi kini tetap 0.
      expect(musimBH(kb, h, "s2")).toMatchObject({
        bagian_biaya_umum: HARAPAN_SEMENTARA_A.s2.bagian_biaya_umum,
        penyusutan: HARAPAN_SEMENTARA_A.s2.penyusutan,
        laba_musim: HARAPAN_SEMENTARA_A.s2.laba_musim,
        saldo_rugi_awal: HARAPAN_SEMENTARA_A.s2.saldo_rugi_awal,
        dasar_bagi: HARAPAN_SEMENTARA_A.s2.dasar_bagi,
        keterangan: "belum_ditutup",
      });
      expect(h.bagi_hasil.saldo_rugi_kini).toBe(HARAPAN_SEMENTARA_A.saldo_rugi_kini);
    },
    WAKTU,
  );

  it(
    "langkah 2: tutup s1 (berjalan_baru s2) → angka tersimpan = pratinjau (D-9), dicakup BH-9, neraca B",
    async () => {
      praS1 = await hitung(kb, TUTUP_SIMULASI.s1);
      const p = await pratinjau(kb, "s1", TUTUP_SIMULASI.s1, H.B);
      expect(p.boleh).toBe(true);
      expect(p.sidik).toMatch(/^[0-9a-f]{16}$/);
      const peng0 = (await A.riwayatUsaha(kb.P, { tabel: "pengaturan_usaha" })).length;

      const isian: Isian = { siklus_id: kb.id.s1, tanggal_tutup: TUTUP_SIMULASI.s1, sidik: p.sidik, berjalan_baru: kb.id.s2 };
      simpan.k1 = { isian, kunci: kunciBaru(kb) };
      const h = await kirim(kb.P, tutupBukuMusim, isian, H.B, simpan.k1.kunci);
      expect(h).toMatchObject({ ulang: false, musim: "Musim 1", tanggal_tutup: TUTUP_SIMULASI.s1, dibayarkan: 0 });
      tb.s1 = h.id;

      const t = await bacaTutup(kb, h.id);
      // D-9: sidik yang dilihat Pemodal = sidik angka yang benar-benar disimpan.
      expect(sidikTutup(t.angka, t.dicakup, TUTUP_SIMULASI.s1)).toBe(p.sidik);
      expect(t.angka).toEqual(p.hasil?.boleh ? p.hasil.angka : null);
      expect(t.angka.versi).toBe(2);
      expect(t.angka.versi === 2 && t.angka.parameter.porsi_pengelola).toBe(0.4);
      expect(t.angka.laba).toMatchObject(HARAPAN_LABA.s1);
      expect(t.angka.bagi_hasil).toEqual(HARAPAN_BAGI_HASIL.s1);
      expect(t.dicakup).toEqual([...t.dicakup].sort());
      expect(keKode(kb, t.dicakup)).toEqual(HARAPAN_DICAKUP.s1);
      expect(t.baris).toMatchObject({ siklus_id: kb.id.s1, tanggal_tutup: TUTUP_SIMULASI.s1, ditutup_oleh: kb.k.pemodal.id, dibatalkan_pada: null });
      expect(await A.riwayatUsaha(kb.P, { tabel: "tutup_buku" })).toHaveLength(1);

      expect(await ambilSiklus(kb, "s1")).toMatchObject({ status: "ditutup", tanggal_tutup: TUTUP_SIMULASI.s1 });
      // Kritik ux W-2: musim berjalan pindah ke s2 dalam kiriman yang sama, satu baris riwayat pengaturan.
      expect(await berjalanKini(kb)).toBe(kb.id.s2);
      expect(await A.riwayatUsaha(kb.P, { tabel: "pengaturan_usaha" })).toHaveLength(peng0 + 1);

      const hb = await hitung(kb, H.B);
      periksaNeraca(hb.neraca, HARAPAN_NERACA.B);
      periksaInvarian(hb);
      expect(musimBH(kb, hb, "s1")).toMatchObject({ ...HARAPAN_BAGI_HASIL.s1, ditutup: true, dari_tutup_buku: true, tanggal_tutup: TUTUP_SIMULASI.s1 });
    },
    WAKTU,
  );

  it(
    "langkah 2: kirim ulang → ulang tanpa baris kedua; kunci baru → 'sudah ditutup'; Pengelola → AksesDitolak",
    async () => {
      const ulang = await kirim(kb.P, tutupBukuMusim, simpan.k1.isian, H.B, simpan.k1.kunci);
      expect(ulang).toMatchObject({ id: tb.s1, ulang: true, musim: "Musim 1" });
      expect(await tutupBerlaku(kb, "s1")).toHaveLength(1);

      const e = await galat(kirim(kb.P, tutupBukuMusim, simpan.k1.isian, H.B, kunciBaru(kb)));
      expect(e).toBeInstanceOf(A.GalatData);
      expect(e.message).toBe(TEKS_ALASAN_TUTUP.sudah_ditutup);

      const g = await galat(kirim(kb.G, tutupBukuMusim, { ...simpan.k1.isian, siklus_id: kb.id.s2 }, H.B, kunciBaru(kb)));
      expect(g).toBeInstanceOf(A.AksesDitolak);
      expect(g.message).not.toMatch(/\d/);
      expect(await A.riwayatUsaha(kb.P, { tabel: "tutup_buku" })).toHaveLength(1);
    },
    WAKTU,
  );

  it(
    "langkah 2: kunci musim berlaku untuk semua peran (BU s1, penjualan s1, ubah U2/T1/T2/P1, kegiatan bertanggal, buka ulang)",
    async () => {
      const dataSebelum = JSON.stringify(await A.muatDataHitung(kb.P));
      const terkunci = async (p: Promise<unknown>) => {
        const e = await galat(p);
        expect(e).toBeInstanceOf(A.GalatData);
        expect(e.message).toBe(PESAN_TERKUNCI);
      };
      // BU baru bermusim s1 (Pemodal).
      await terkunci(kirim(kb.P, catatBelanja, { ...kb.isian.T3, tanggal: "2027-01-12" }, H.B, kunciBaru(kb)));
      // Penjualan baru musim s1.
      await terkunci(kirim(kb.P, catatPenjualan, isianJual(kb, { ...PENJUALAN_SIMULASI[0], tanggal: "2027-01-14" }), H.B, kunciBaru(kb)));
      // Baris yang dicakup: Biaya Umum U2, BU persiapan T1, sewa T2 (Pemodal), kasbon pribadi P1 (Pengelola, miliknya).
      for (const kode of ["U2", "T1", "T2"]) {
        await terkunci(kirim(kb.P, ubahBelanja, { ...kb.isian[kode], id: kb.id[kode], jumlah: rp(1_000) }, H.B, kunciBaru(kb)));
      }
      await terkunci(kirim(kb.G, ubahBelanja, { ...kb.isian.P1, id: kb.id.P1, jumlah: rp(1_000) }, H.B, kunciBaru(kb)));
      // D-17: kunci kegiatan menurut tanggal. 2027-01-10 ada di rentang s1 [2026-09-01, 2027-01-15], walau s2 terbuka.
      await terkunci(kirim(kb.G, catatKegiatan, { tanggal: "2027-01-10", status: "selesai", uraian: "Siram" }, H.B, kunciBaru(kb)));
      // Tanggal buka musim yang ditutup tidak bisa diubah lewat Buka musim.
      await terkunci(buka(kb, "s1", "2026-09-02", H.B));
      expect(JSON.stringify(await A.muatDataHitung(kb.P))).toBe(dataSebelum);
    },
    WAKTU,
  );

  it("langkah 2: penyunting umum Pengaturan › Musim tidak mengurai status dan tanggal buka (kritik ux W-1)", async () => {
    const kfg = konfigDaftar("musim")!;
    const fd = new FormData();
    fd.set("nama", "Musim 1");
    fd.set("jenis", "produksi");
    fd.set("tahun_usaha_id", kb.id.th1);
    fd.set("status", "terbuka");
    fd.set("tanggal_buka", "2026-09-02");
    fd.set("tanggal_tutup", "");
    const r = uraiIsian(kfg, await muatPilihan(kb.P, kfg), fd);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.nilai).not.toHaveProperty("status");
      expect(r.nilai).not.toHaveProperty("tanggal_buka");
      expect(r.nilai).not.toHaveProperty("tanggal_tutup");
    }
    expect(await ambilSiklus(kb, "s1")).toMatchObject({ status: "ditutup", tanggal_buka: "2026-09-01" });
  });

  it(
    "langkah 3: batal s1 → BH, NR, LB = keadaan sebelum tutup pada hariIni sama; kirim ulang; kunci tutup lama tidak menutup lagi; tutup ulang → angka sama",
    async () => {
      const isian = { tutup_buku_id: tb.s1 };
      const k2 = kunciBaru(kb);
      const h = await kirim(kb.P, batalkanTutupBuku, isian, H.B, k2);
      expect(h).toMatchObject({ id: tb.s1, ulang: false, musim: "Musim 1" });
      expect(await ambilSiklus(kb, "s1")).toMatchObject({ status: "terbuka", tanggal_tutup: null });
      const arsip = await bacaTutup(kb, tb.s1);
      expect(arsip.baris.dibatalkan_pada).not.toBeNull();
      expect(arsip.baris.dibatalkan_oleh).toBe(kb.k.pemodal.id);

      const hb = await hitung(kb, TUTUP_SIMULASI.s1);
      // Musim berjalan kini s2 (bukan s1 seperti saat praS1), jadi yang dibandingkan hanya BH, NR, dan LB.
      expect(hb.bagi_hasil).toEqual(praS1.bagi_hasil);
      expect(hb.neraca).toEqual(praS1.neraca);
      expect(hb.laba).toEqual(praS1.laba);
      periksaNeraca(hb.neraca, HARAPAN_NERACA.A);

      expect((await kirim(kb.P, batalkanTutupBuku, isian, H.B, k2)).ulang).toBe(true);
      // Kunci tutup k1 dikirim ulang sesudah batal: sekaliKirim memutar ulang hasil lama tanpa menjalankan kerja.
      const ulang = await kirim(kb.P, tutupBukuMusim, simpan.k1.isian, H.B, simpan.k1.kunci);
      expect(ulang).toMatchObject({ id: tb.s1, ulang: true });
      expect(await ambilSiklus(kb, "s1")).toMatchObject({ status: "terbuka", tanggal_tutup: null });
      expect(await tutupBerlaku(kb, "s1")).toHaveLength(0);

      // Tutup ulang (k3) pada tanggal yang sama: angka dan cakupan sama (dibandingkan isi, bukan id).
      const baru = await kirim(kb.P, tutupBukuMusim, await isianTutup(kb, "s1", TUTUP_SIMULASI.s1, H.B), H.B, kunciBaru(kb));
      expect(baru.ulang).toBe(false);
      expect(baru.id).not.toBe(tb.s1);
      const t1 = await bacaTutup(kb, tb.s1);
      const t3 = await bacaTutup(kb, baru.id);
      expect(t3.baris.angka).toBe(t1.baris.angka);
      expect(t3.dicakup).toEqual(t1.dicakup);
      tb.s1 = baru.id;
      expect(await berjalanKini(kb)).toBe(kb.id.s2);
      periksaNeraca((await hitung(kb, H.B)).neraca, HARAPAN_NERACA.B);
    },
    WAKTU,
  );

  it(
    "langkah 4: catat entri C (U4 bertanggal mundur diterima, masuk LB-8 s2) → neraca C, s2 sementara",
    async () => {
      for (const kode of CATAT_C) await catatKode(kb, kode, H.C);
      expect(kb.id.U4).toBeTruthy();

      const h = await hitung(kb, H.C);
      periksaNeraca(h.neraca, HARAPAN_NERACA.C);
      periksaInvarian(h);
      expect(musimBH(kb, h, "s2")).toMatchObject({
        ditutup: false,
        laba_musim: HARAPAN_BAGI_HASIL.s2.laba_musim,
        dasar_bagi: HARAPAN_BAGI_HASIL.s2.dasar_bagi,
        bagian_pengelola: HARAPAN_BAGI_HASIL.s2.bagian_pengelola,
        keterangan: "belum_ditutup",
        piutang_dipotong: null,
      });
      const lb = h.laba.musim.find((m) => m.siklus_id === kb.id.s2)!;
      expect(lb.biaya_umum_musim).toBe(HARAPAN_LABA.s2.biaya_umum_musim);
      expect(keKode(kb, lb.biaya_umum_rinci.map((r) => r.transaksi_id))).toEqual(["U2", "U3", "U4"]);
    },
    WAKTU,
  );

  it(
    "langkah 5: tutup s2 ditolak (P-5, P-4, sidik basi) tanpa tulisan; lalu tutup → angka tersimpan dan neraca D",
    async () => {
      // P-5: tanggal sebelum tutup terakhir → GalatData (bukan galat mentah susunTutupBuku).
      const p5 = await galat(kirim(kb.P, tutupBukuMusim, { siklus_id: kb.id.s2, tanggal_tutup: "2027-01-10", sidik: SIDIK_PALSU }, H.C, kunciBaru(kb)));
      expect(p5).toBeInstanceOf(A.GalatData);
      expect(p5.message).toMatch(/^Tanggal tutup tidak sah\./);

      // P-4: penjualan s2 tanpa harga; lalu dihapus.
      const jual = await kirim(kb.P, catatPenjualan, { ...isianJual(kb, PENJUALAN_SIMULASI[1]), tanggal: "2027-05-20", harga_per_kg: null, potongan_per_kg: null }, H.C, kunciBaru(kb));
      expect((await pratinjau(kb, "s2", TUTUP_SIMULASI.s2, H.D)).boleh).toBe(false);
      const p4 = await galat(kirim(kb.P, tutupBukuMusim, await isianTutup(kb, "s2", TUTUP_SIMULASI.s2, H.D), H.D, kunciBaru(kb)));
      expect(p4).toBeInstanceOf(A.GalatData);
      expect(p4.message).toMatch(/1 penjualan belum lengkap/);
      await hapusPenjualan(kb.P, jual.id, { kunci: kunciBaru(kb) });

      // Sidik basi (kritik akuntansi S-7.3): Biaya Umum bertanggal ≤ T dicatat sesudah pratinjau → ditolak; lalu dihapus.
      const lama = await pratinjau(kb, "s2", TUTUP_SIMULASI.s2, H.D);
      expect(lama.boleh).toBe(true);
      const bu = await kirim(kb.P, catatBelanja, { ...isianBaris(kb, { ...TRANSAKSI_SIMULASI.find((b) => b.kode === "U3")!, tanggal: "2027-05-20", sumber_dana: "kas_pemodal" }), jumlah: rp(100_000) }, H.D, kunciBaru(kb));
      expect((await pratinjau(kb, "s2", TUTUP_SIMULASI.s2, H.D)).sidik).not.toBe(lama.sidik);
      const k4 = kunciBaru(kb);
      const basi = await galat(kirim(kb.P, tutupBukuMusim, { siklus_id: kb.id.s2, tanggal_tutup: TUTUP_SIMULASI.s2, sidik: lama.sidik }, H.D, k4));
      expect(basi).toBeInstanceOf(A.GalatData);
      expect(basi.message).toBe(PESAN_SIDIK_BASI);
      await kirim(kb.P, hapusBelanja, { id: bu.id }, H.D, kunciBaru(kb));
      expect(await tutupBerlaku(kb, "s2")).toHaveLength(0);
      expect(await ambilSiklus(kb, "s2")).toMatchObject({ status: "terbuka", tanggal_tutup: null });

      // Data kembali seperti C: pratinjau ulang memberi sidik yang sama dengan pratinjau sebelum BU tambahan.
      const ulang = await pratinjau(kb, "s2", TUTUP_SIMULASI.s2, H.D);
      expect(ulang.sidik).toBe(lama.sidik);
      praS2 = await hitung(kb, TUTUP_SIMULASI.s2);
      periksaNeraca(praS2.neraca, HARAPAN_NERACA.C);

      // Kiriman yang gagal tidak meninggalkan buku kiriman (§8.6): kunci k4 yang ditolak tadi dipakai lagi untuk tutup.
      const h = await kirim(kb.P, tutupBukuMusim, { siklus_id: kb.id.s2, tanggal_tutup: TUTUP_SIMULASI.s2, sidik: ulang.sidik }, H.D, k4);
      expect(h).toMatchObject({ ulang: false, musim: "Musim 2", tanggal_tutup: TUTUP_SIMULASI.s2, dibayarkan: HARAPAN_BAGI_HASIL.s2.dibayarkan });
      tb.s2 = h.id;
      const t = await bacaTutup(kb, h.id);
      expect(sidikTutup(t.angka, t.dicakup, TUTUP_SIMULASI.s2)).toBe(ulang.sidik);
      expect(t.angka.versi === 2 && t.angka.parameter.porsi_pengelola).toBe(0.4);
      expect(t.angka.laba).toMatchObject(HARAPAN_LABA.s2);
      expect(t.angka.bagi_hasil).toEqual(HARAPAN_BAGI_HASIL.s2);
      expect(keKode(kb, t.dicakup)).toEqual(HARAPAN_DICAKUP.s2);

      const hd = await hitung(kb, H.D);
      periksaNeraca(hd.neraca, HARAPAN_NERACA.D);
      periksaInvarian(hd);
      expect(hd.neraca.hutang_bagi_hasil).toBe(564_000);
      expect(hd.bagi_hasil.saldo_rugi_kini).toBe(HARAPAN_RINGKAS_D.saldo_rugi_kini);
      expect(hd.bagi_hasil.total_ditutup.bagian_pengelola).toBe(HARAPAN_RINGKAS_D.total_ditutup_bagian_pengelola);
      expect(hd.bagi_hasil.piutang_dipotong_total).toBe(HARAPAN_RINGKAS_D.piutang_dipotong_total);
      expect(musimBH(kb, hd, "s2")).toMatchObject({ dibayar_tunai: HARAPAN_BAYAR.D.dibayar_tunai, sisa_dibayar: HARAPAN_BAYAR.D.sisa_dibayar });
    },
    WAKTU,
  );

  it(
    "langkah 6: batal s2 → C tepat; tutup ulang → D tepat",
    async () => {
      const h = await kirim(kb.P, batalkanTutupBuku, { tutup_buku_id: tb.s2 }, H.D, kunciBaru(kb));
      expect(h.ulang).toBe(false);
      const hc = await hitung(kb, H.D);
      expect(hc.bagi_hasil).toEqual(praS2.bagi_hasil);
      expect(hc.neraca).toEqual(praS2.neraca);
      periksaNeraca(hc.neraca, HARAPAN_NERACA.C);

      const lama = await bacaTutup(kb, tb.s2);
      const baru = await kirim(kb.P, tutupBukuMusim, await isianTutup(kb, "s2", TUTUP_SIMULASI.s2, H.D), H.D, kunciBaru(kb));
      const t = await bacaTutup(kb, baru.id);
      expect(t.baris.angka).toBe(lama.baris.angka);
      expect(t.dicakup).toEqual(lama.dicakup);
      tb.s2 = baru.id;
      const hd = await hitung(kb, H.D);
      periksaNeraca(hd.neraca, HARAPAN_NERACA.D);
      periksaInvarian(hd);
    },
    WAKTU,
  );

  it(
    "langkah 7: P4 → E0; bayar B1 → E1 (kirim ulang tidak menulis lagi); bayar B2 → E2",
    async () => {
      for (const kode of CATAT_E0) await catatKode(kb, kode, H.E0);
      const h0 = await hitung(kb, H.E0);
      periksaNeraca(h0.neraca, HARAPAN_NERACA.E0);
      periksaInvarian(h0);
      expect(h0.bagi_hasil.saldo_piutang_kini).toBe(HARAPAN_RINGKAS_D.saldo_piutang_kini_e0);

      const [b1, b2] = PEMBAYARAN_SIMULASI;
      const isianB1: Isian = { siklus_id: kb.id.s2, tanggal: b1.tanggal, jumlah_dibayar: rp(b1.jumlah_dibayar), catatan: "Tunai" };
      const k7 = kunciBaru(kb);
      const r1 = await kirim(kb.P, catatPembayaranBagiHasil, isianB1, H.E1, k7);
      expect(r1).toMatchObject({ ulang: false, jumlah_dibayar: b1.jumlah_dibayar });
      kb.id.B1 = r1.id;
      const h1 = await hitung(kb, H.E1);
      periksaNeraca(h1.neraca, HARAPAN_NERACA.E1);
      periksaInvarian(h1);
      expect(musimBH(kb, h1, "s2")).toMatchObject({ dibayar_tunai: HARAPAN_BAYAR.E1.dibayar_tunai, sisa_dibayar: HARAPAN_BAYAR.E1.sisa_dibayar });

      expect(await kirim(kb.P, catatPembayaranBagiHasil, isianB1, H.E1, k7)).toMatchObject({ id: r1.id, ulang: true });
      expect((await hitung(kb, H.E1)).neraca.modal_disetor).toBe(12_600_000);
      expect(await A.daftar(kb.P, S.pembayaran_bagi_hasil)).toHaveLength(1);

      const r2 = await kirim(kb.P, catatPembayaranBagiHasil, { siklus_id: kb.id.s2, tanggal: b2.tanggal, jumlah_dibayar: rp(b2.jumlah_dibayar) }, H.E2, kunciBaru(kb));
      kb.id.B2 = r2.id;
      const h2 = await hitung(kb, H.E2);
      periksaNeraca(h2.neraca, HARAPAN_NERACA.E2);
      periksaInvarian(h2);
      expect(h2.neraca.hutang_bagi_hasil).toBe(0);
      expect(h2.neraca.total_aset).toBe(1_910_000);
      expect(musimBH(kb, h2, "s2")).toMatchObject({ dibayar_tunai: HARAPAN_BAYAR.E2.dibayar_tunai, sisa_dibayar: 0 });
      // Pembayaran tidak mengubah angka tersimpan.
      expect(musimBH(kb, h2, "s2")).toMatchObject(HARAPAN_BAGI_HASIL.s2);
    },
    WAKTU,
  );

  it(
    "langkah 7: bayar lebih dan bayar musim tanpa bagian ditolak; batal s2 (ada pembayaran) dan batal s1 (bukan terakhir) ditolak",
    async () => {
      const sebelum = JSON.stringify([await A.daftar(kb.P, S.pembayaran_bagi_hasil), await A.daftar(kb.P, S.tutup_buku), await A.daftar(kb.P, S.siklus)]);
      const lunas = await galat(kirim(kb.P, catatPembayaranBagiHasil, { siklus_id: kb.id.s2, tanggal: H.E2, jumlah_dibayar: rp(1) }, H.E2, kunciBaru(kb)));
      expect(lunas).toBeInstanceOf(A.GalatData);
      expect(lunas.message).toBe(PESAN_BAYAR_LUNAS);
      const s1 = await galat(kirim(kb.P, catatPembayaranBagiHasil, { siklus_id: kb.id.s1, tanggal: H.E2, jumlah_dibayar: rp(1) }, H.E2, kunciBaru(kb)));
      expect(s1.message).toBe(PESAN_BAYAR_TIDAK_ADA);

      const batal2 = await galat(kirim(kb.P, batalkanTutupBuku, { tutup_buku_id: tb.s2 }, H.E2, kunciBaru(kb)));
      expect(batal2).toBeInstanceOf(A.GalatData);
      expect(batal2.message).toBe(pesanBatalAdaPembayaran(564_000));
      const batal1 = await galat(kirim(kb.P, batalkanTutupBuku, { tutup_buku_id: tb.s1 }, H.E2, kunciBaru(kb)));
      expect(batal1.message).toBe(PESAN_BATAL_BUKAN_TERAKHIR);
      expect(JSON.stringify([await A.daftar(kb.P, S.pembayaran_bagi_hasil), await A.daftar(kb.P, S.tutup_buku), await A.daftar(kb.P, S.siklus)])).toBe(sebelum);
    },
    WAKTU,
  );

  it(
    "langkah 7: hapus B2 → kolom E1 tepat (NR-4.4 264.000, NR-5.1 12.600.000, total aset 1.910.000)",
    async () => {
      const h = await kirim(kb.P, hapusPembayaranBagiHasil, { id: kb.id.B2 }, H.E2, kunciBaru(kb));
      expect(h.ulang).toBe(false);
      for (const hariIni of [H.E1, H.E2]) {
        const hx = await hitung(kb, hariIni);
        periksaNeraca(hx.neraca, HARAPAN_NERACA.E1);
        periksaInvarian(hx);
      }
    },
    WAKTU,
  );

  it("langkah 9: ringkasan riwayat tutup buku, batal, buka musim, dan pembayaran (§4.5)", async () => {
    const musim = new Map((await A.daftar(kb.P, S.siklus)).map((s) => [s.id, s.nama]));
    const namaMusim = (id: string) => musim.get(id);
    const namaPengguna = () => "Pemodal Uji";
    const teks = async (tabel: string) => (await A.riwayatUsaha(kb.P, { tabel })).map((r) => ringkasRiwayat(r, namaPengguna, namaMusim).join(" · "));

    const tutup = await teks("tutup_buku");
    // Nama musim simulasi sudah diawali "Musim": tidak ada kata ganda (temuan walkthrough W-1).
    const tutupS1 = `Musim 1 ditutup per ${tanggalPendek(TUTUP_SIMULASI.s1)} · bagian Pengelola ${rupiahBertanda(0)}`;
    const tutupS2 = `Musim 2 ditutup per ${tanggalPendek(TUTUP_SIMULASI.s2)} · bagian Pengelola ${rupiahBertanda(1_764_000)}`;
    expect(tutup.filter((t) => t === tutupS1)).toHaveLength(2);
    expect(tutup.filter((t) => t === tutupS2)).toHaveLength(2);
    expect(tutup.filter((t) => t === "Tutup buku Musim 1 dibatalkan")).toHaveLength(1);
    expect(tutup.filter((t) => t === "Tutup buku Musim 2 dibatalkan")).toHaveLength(1);
    expect(tutup).toHaveLength(6);

    const bayar = await teks("pembayaran_bagi_hasil");
    expect(bayar.sort()).toEqual(
      [
        `Bagi hasil Musim 2 dibayar ${formatRupiah(300_000)}`,
        `Bagi hasil Musim 2 dibayar ${formatRupiah(264_000)}`,
        `Pembayaran bagi hasil Musim 2 ${formatRupiah(264_000)} dihapus`,
      ].sort(),
    );

    const siklus = await teks("siklus");
    expect(siklus).toEqual(
      expect.arrayContaining([
        `Musim 1 dibuka ${tanggalPendek("2026-09-01")}`,
        `Musim 2 dibuka ${tanggalPendek("2027-01-05")}`,
        `Musim 1 ditutup per ${tanggalPendek(TUTUP_SIMULASI.s1)}`,
        "Musim 1 dibuka lagi (tutup buku dibatalkan)",
        `Musim 2 ditutup per ${tanggalPendek(TUTUP_SIMULASI.s2)}`,
        "Musim 2 dibuka lagi (tutup buku dibatalkan)",
      ]),
    );
    for (const t of [...tutup, ...siklus]) expect(t).not.toMatch(/Musim Musim/i);
    // Isi JSON angka dan transaksi_dicakup tidak pernah tampil mentah (B-6).
    for (const t of [...tutup, ...bayar, ...siklus]) expect(t).not.toMatch(/versi|dicakup|bagi_hasil|\{/);
  });
});

// ---------------------------------------------------------------------------
// Langkah 8: keputusan 26 di kebun baru
// ---------------------------------------------------------------------------

describe("alur keputusan 26: saldo piutang negatif saat tutup (§8.2 langkah 8; ATURAN 19 no. 27)", () => {
  let kb: Kebun;
  let t2: { angka: AngkaTutupBuku; dicakup: string[] };

  beforeAll(async () => {
    // Basis data kedua: siapkanKebunKosong memakai pengenal tetap, dan langkah 1-7 tetap bersih.
    kb = await siapkanKebun();
    await buka(kb, "s1", "2026-09-01", H.A, "ya");
    for (const kode of CATAT_A_AWAL) await catatKode(kb, kode, H.A);
    await buka(kb, "s2", "2027-01-05", H.A);
    for (const kode of CATAT_A_AKHIR) await catatKode(kb, kode, H.A);
    await kirim(kb.P, tutupBukuMusim, await isianTutup(kb, "s1", TUTUP_SIMULASI.s1, H.B, { berjalan_baru: kb.id.s2 }), H.B, kunciBaru(kb));
    for (const kode of CATAT_C) await catatKode(kb, kode, H.C);
    // R1: formulir tidak bisa membuat jumlah negatif (periksaTransaksi), jadi lewat A.buat (tidak ada CHECK di skema).
    const r = PENGEMBALIAN_SIMULASI;
    const r1 = (await A.buat(kb.P, "atur_usaha", S.transaksi, {
      no_bukti: "UJI-R1",
      tanggal: r.tanggal,
      sub_kategori_id: kb.id[`sub:${r.jenis}`],
      lingkup_unit: "umum",
      sumber_dana: r.sumber_dana,
      jumlah: r.jumlah,
    })) as { id: string };
    kb.kode.set(r1.id, r.kode);
    const h = await kirim(kb.P, tutupBukuMusim, await isianTutup(kb, "s2", TUTUP_SIMULASI.s2, H.D), H.D, kunciBaru(kb));
    t2 = await bacaTutup(kb, h.id);
  }, WAKTU);
  afterAll(() => kb?.u.tutup());

  it("R1 bersumber Kas Pemodal dan ikut dicakup tutup s2", () => {
    expect(PENGEMBALIAN_SIMULASI.sumber_dana).toBe("kas_pemodal");
    expect(keKode(kb, t2.dicakup)).toEqual([...HARAPAN_DICAKUP.s2, "R1"].sort());
  });

  it("saldo −300.000 tidak dipotong: dipotong 0, dibayarkan 1.764.000, sesudah −300.000", async () => {
    expect(t2.angka.bagi_hasil).toEqual({ ...HARAPAN_BAGI_HASIL.s2, ...HARAPAN_KEPUTUSAN_26.s2 });
    expect(t2.angka.bagi_hasil.dibayarkan).not.toBe(HARAPAN_KEPUTUSAN_26.lama.dibayarkan);
    const h = await hitung(kb, H.D);
    expect(h.bagi_hasil.saldo_piutang_kini).toBe(HARAPAN_KEPUTUSAN_26.saldo_piutang_kini);
  });

  it("neraca: NR-1.2 −300.000, NR-4.4 1.764.000, total aset 1.610.000, ekuitas −154.000, NR-5.1 10.800.000, seimbang", async () => {
    const h = await hitung(kb, H.D);
    periksaNeraca(h.neraca, HARAPAN_KEPUTUSAN_26.neraca);
    periksaInvarian(h);
  });

  it(
    "musim ke-3 (dibuat sesudah s2 ditutup): saldo −300.000 + kasbon P5 → dipotong 200.000, dibayarkan 852.000; neraca",
    async () => {
      const m = MUSIM_KETIGA_SIMULASI;
      kb.id[m.id] = ((await A.buat(kb.P, "kelola_musim", S.siklus, {
        nama: m.nama,
        jenis: m.jenis,
        tahun_usaha_id: kb.id[TAHUN_SIMULASI.id],
        tanggung_biaya_bersama: true,
        urutan: m.urutan,
      })) as { id: string }).id;
      // Musim berjalan (s2) sudah ditutup: bawaan D-16 menjadikan s3 musim berjalan.
      await buka(kb, "s3", m.tanggal_buka, m.tanggal_buka);
      expect(await berjalanKini(kb)).toBe(kb.id.s3);
      await catatKode(kb, PIUTANG_KETIGA_SIMULASI.kode, PIUTANG_KETIGA_SIMULASI.tanggal);
      await catatKode(kb, PENJUALAN_KETIGA_SIMULASI.kode, PENJUALAN_KETIGA_SIMULASI.tanggal);
      const h = await kirim(kb.P, tutupBukuMusim, await isianTutup(kb, "s3", TUTUP_SIMULASI.s3, TUTUP_SIMULASI.s3), TUTUP_SIMULASI.s3, kunciBaru(kb));
      const t3 = await bacaTutup(kb, h.id);
      expect(t3.angka.laba).toMatchObject(HARAPAN_MUSIM_KETIGA.laba);
      expect(t3.angka.bagi_hasil).toEqual(HARAPAN_MUSIM_KETIGA.bagi_hasil);

      const h3 = await hitung(kb, TUTUP_SIMULASI.s3);
      const s2 = musimBH(kb, h3, "s2");
      const s3 = musimBH(kb, h3, "s3");
      expect([s2.piutang_dipotong, s2.dibayarkan]).toEqual([0, 1_764_000]);
      expect([s3.piutang_dipotong, s3.dibayarkan]).toEqual([200_000, 852_000]);
      expect(h3.bagi_hasil.saldo_piutang_kini).toBe(0);
      periksaNeraca(h3.neraca, HARAPAN_MUSIM_KETIGA.neraca);
      periksaInvarian(h3);
      expect(h3.aset.akumulasi).toBe(HARAPAN_MUSIM_KETIGA.as4);
    },
    WAKTU,
  );
});

// ---------------------------------------------------------------------------
// Kritik akuntansi W-2: tutup dengan T < hariIni, alat dan Biaya Umum bertanggal (T, hariIni]
// ---------------------------------------------------------------------------

describe("alur tutup dengan T sebelum hari ini: angka tersimpan dipotong T, bukan angka hidup (kritik akuntansi W-2)", () => {
  const HARI = "2027-01-25";
  let kb: Kebun;

  beforeAll(async () => {
    kb = await siapkanKebun();
    await buka(kb, "s1", "2026-09-01", H.A, "ya");
    for (const kode of CATAT_A_AWAL) await catatKode(kb, kode, H.A);
    await buka(kb, "s2", "2027-01-05", H.A);
    for (const kode of CATAT_A_AKHIR) await catatKode(kb, kode, H.A);
    // Sesudah T (2027-01-15), sebelum hari ini: Biaya Umum dan alat beraset baru, keduanya Kas Pemodal.
    const u3 = TRANSAKSI_SIMULASI.find((b) => b.kode === "U3")!;
    await kirim(kb.P, catatBelanja, { ...isianBaris(kb, { ...u3, tanggal: "2027-01-18", sumber_dana: "kas_pemodal" }), jumlah: rp(120_000) }, HARI, kunciBaru(kb));
    const a2 = TRANSAKSI_SIMULASI.find((b) => b.kode === "A2")!;
    const alat = await kirim(
      kb.P,
      catatBelanja,
      { ...isianBaris(kb, { ...a2, tanggal: "2027-01-20", sumber_dana: "kas_pemodal" }), "aset.pilihan": "baru", "aset.nama": "Mesin uji", "aset.umur_tahun": "1" },
      HARI,
      kunciBaru(kb),
    );
    expect(alat.ids.aset).toBeTruthy();
  }, WAKTU);
  afterAll(() => kb?.u.tutup());

  it(
    "pratinjau = angka tersimpan (sidik sama) = kolom s1 fixture, sedangkan BH-2 dan LB-8 hidup lebih besar",
    async () => {
      const hidup = await hitung(kb, HARI);
      const bhHidup = musimBH(kb, hidup, "s1");
      const lbHidup = hidup.laba.musim.find((m) => m.siklus_id === kb.id.s1)!;
      // Pembanding: angka hidup musim terbuka memuat alat dan Biaya Umum sesudah T.
      expect(bhHidup.penyusutan).toBeGreaterThan(HARAPAN_BAGI_HASIL.s1.penyusutan);
      expect(lbHidup.biaya_umum_musim).toBeGreaterThan(HARAPAN_LABA.s1.biaya_umum_musim);

      const p = await pratinjau(kb, "s1", TUTUP_SIMULASI.s1, HARI);
      expect(p.boleh).toBe(true);
      const h = await kirim(kb.P, tutupBukuMusim, { siklus_id: kb.id.s1, tanggal_tutup: TUTUP_SIMULASI.s1, sidik: p.sidik }, HARI, kunciBaru(kb));
      const t = await bacaTutup(kb, h.id);
      expect(t.angka).toEqual(p.hasil?.boleh ? p.hasil.angka : null);
      expect(sidikTutup(t.angka, t.dicakup, TUTUP_SIMULASI.s1)).toBe(p.sidik);
      expect(t.angka.laba).toMatchObject(HARAPAN_LABA.s1);
      expect(t.angka.bagi_hasil).toEqual(HARAPAN_BAGI_HASIL.s1);
      expect(t.angka.bagi_hasil.penyusutan).not.toBe(bhHidup.penyusutan);
      expect(keKode(kb, t.dicakup)).toEqual(HARAPAN_DICAKUP.s1);
    },
    WAKTU,
  );
});
