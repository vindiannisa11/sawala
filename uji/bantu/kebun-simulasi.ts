/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Kebun walkthrough Laporan dan tutup buku (rancangan Tahap 4 §8.7 langkah 1-2; keputusan kritik ux S-11, milik slice D).
 *
 * Skenario simulasi dua musim (`simulasi-dua-musim.ts`, sintetis, tanpa angka kebun) dicatat lewat perintah nyata
 * sampai langkah E0 (s1 dan s2 ditutup, P4 tercatat, belum ada pembayaran bagi hasil), sama seperti
 * `uji/alur/tutup-buku.test.ts`. Bedanya:
 *
 * - **Semua tanggal digeser mundur satu tahun** (`geserTanggal`). Server dev memakai hariIni = `tanggalWib()` (tanggal
 *   sungguhan, tanpa penimpa), sedangkan tanggal fixture (2026-09-01 … 2027-06-20) ada di masa depan. Rentang yang
 *   digeser (2025-09-01 … 2026-08-31) dan rentang asal sama-sama tanpa 29 Februari, sehingga banyak hari dan bulan
 *   setiap selang tetap sama dan angka E0 tetap persis (`HARAPAN_NERACA.E0` diperiksa pada hariIni E0 yang digeser).
 * - Sesudah pemeriksaan itu, kebun ditambah bahan walkthrough yang tidak mengubah angka musim ditutup: tahun usaha
 *   berikutnya yang mencakup hari ini, Musim 3 berstatus rencana (untuk Buka musim lalu Tutup buku), pos anggaran
 *   Musim 3 dan Umum (salah satunya belum lengkap → Lengkapi L-19, satu kuantitas lahan kosong → L-20), aset tanpa
 *   transaksi dan tanpa umur (L-26, L-27), satu transaksi alat tanpa aset (L-10, panel #belum-terkait), dan beberapa
 *   kegiatan (Laporan › Tenaga kerja; tanpa pekerja harian
 *   sehingga tidak ada perkiraan upah).
 *
 * `eksporLaporan` (dipanggil `uji/alur/laporan-jalan.test.ts` bila SAWALA_ALUR_KELUAR diisi) menulis basis data,
 * folder berkas, dan berkas angka harapan (dari DTO Pemodal pada hariIni yang sama dengan server dev) ke folder di luar
 * repo. Sandi uji acak hanya ditulis ke berkas akun terpisah di folder itu.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import "@/modul";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { Tanggal } from "@/inti/hitung";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import type { OpsiCatat } from "@/inti/catat/bersama/hasil";
import { catatBelanja } from "@/inti/catat/belanja/belanja";
import { kirimDana } from "@/inti/catat/dana/dana";
import { catatPenjualan } from "@/inti/catat/penjualan/penjualan";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { bukaMusim } from "@/inti/catat/musim/musim";
import { tutupBukuMusim } from "@/inti/catat/tutup/tutup";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import { simpanPosAnggaran } from "@/inti/catat/anggaran/anggaran";
import { buatAset } from "@/inti/catat/aset/aset";
import { penontonDari, potongLengkapi, muatDashboard } from "@/inti/tampil/dashboard";
import {
  muatLaporan,
  muatTutupBuku,
  potongBagiHasil,
  potongHargaJual,
  potongIndeksLaporan,
  potongLaba,
  potongLaporanAnggaran,
  potongLaporanKebutuhan,
  potongNeraca,
  potongTenagaKerja,
  potongTutupBuku,
} from "@/inti/tampil/laporan";
import { potongPosAnggaran } from "@/inti/tampil/laporan/anggaran-pos";
import { potongAset } from "@/inti/tampil/laporan/aset";
import { siapkanKebunKosong } from "./kebun";
import {
  ASET_SIMULASI,
  HARAPAN_NERACA,
  HARI_INI_LANGKAH,
  KATEGORI_SIMULASI,
  KIRIMAN_SIMULASI,
  LAHAN_SIMULASI,
  MUSIM_KETIGA_SIMULASI,
  MUSIM_SIMULASI,
  PENGATURAN_SIMULASI,
  PENJUALAN_SIMULASI,
  TAHUN_SIMULASI,
  TRANSAKSI_SIMULASI,
  TUTUP_SIMULASI,
  type BarisSimulasi,
  type PenjualanSimulasi,
} from "./simulasi-dua-musim";

// ---------------------------------------------------------------------------
// Pergeseran tanggal
// ---------------------------------------------------------------------------

/** Tanggal fixture digeser mundur satu tahun (lihat kepala berkas). Menolak 29 Februari (tidak ada di fixture). */
export function geserTanggal(t: Tanggal): Tanggal {
  if (t.slice(5) === "02-29") throw new Error(`Tanggal ${t} tidak bisa digeser satu tahun.`);
  return `${Number(t.slice(0, 4)) - 1}${t.slice(4)}`;
}

const g = geserTanggal;
/** hariIni E0 yang digeser: titik pemeriksaan `HARAPAN_NERACA.E0`. */
export const HARI_E0_JALAN = g(HARI_INI_LANGKAH.E0);

/** Tahun usaha kedua (sesudah th1 yang digeser), mencakup hari walkthrough Desember 2026. */
export const TAHUN_KEDUA_JALAN = { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" } as const;

/** Tanggal kegiatan tambahan (sesudah s2 ditutup, sebelum hari walkthrough). */
const KEGIATAN_JALAN = [
  { tanggal: "2026-11-02", lahan: "L1", jenis: "olah", pekerja: "4" },
  { tanggal: "2026-11-03", lahan: "L2", jenis: "olah", pekerja: "3" },
  { tanggal: "2026-11-10", lahan: "L1", jenis: "semprot", pekerja: "2" },
  { tanggal: "2026-11-12", lahan: null, jenis: null, pekerja: "1" },
] as const;

/** Transaksi alat tanpa aset (sesudah s2 ditutup): bahan panel #belum-terkait dan Lengkapi L-10. */
const TRANSAKSI_ALAT_JALAN = { tanggal: "2026-10-15", jumlah: 250_000, uraian: "Gerobak dorong" } as const;

// ---------------------------------------------------------------------------
// Kebun dan jalur kiriman (pola `uji/alur/tutup-buku.test.ts`)
// ---------------------------------------------------------------------------

type Isian = Record<string, string | null | undefined>;

export type KebunSimulasi = {
  k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  P: A.Konteks;
  G: A.Konteks;
  /** Kode fixture (L1, th1, s1, T1, a1, sub:…, th2, s3, kg, …) → id basis data. */
  id: Record<string, string>;
  nomor: number;
};

function kunciBaru(kb: KebunSimulasi): string {
  return (0x7a0000 + ++kb.nomor).toString(16).padStart(32, "0");
}

type Perintah<H> = (kx: A.Konteks, isian: unknown, opsi: OpsiCatat) => Promise<H>;

/** FormData → periksaKiriman → uraiFormData → perintah (jalur Server Action tanpa Next). */
async function kirim<H>(kb: KebunSimulasi, kx: A.Konteks, perintah: Perintah<H>, isian: Isian, hariIni: Tanggal): Promise<H> {
  const fd = new FormData();
  for (const [nama, nilai] of Object.entries(isian)) if (nilai != null) fd.append(nama, nilai);
  fd.append("kunci_kirim", kunciBaru(kb));
  fd.append("pengguna_draf", kx.pengguna.id);
  fd.append("usaha_draf", kx.usaha_id);
  const k = periksaKiriman(kx, kx.usaha_id, fd);
  return perintah(kx, uraiFormData(fd), { hariIni, kunci: k.kunci });
}

const rp = (n: number) => formatRupiah(n);
/** Lahan semua penjualan (formulir mewajibkan lahan; LB-1 per musim tidak bergantung pada lahan). */
const LAHAN_JUAL = "L2";

async function siapkan(db: A.Db): Promise<KebunSimulasi> {
  const k = await siapkanKebunKosong(db, { nama: "Kebun Simulasi Laporan" });
  const kb: KebunSimulasi = { k, P: k.kxPemodal, G: k.kxPengelola, id: {}, nomor: 0 };
  const buat = async (tindakan: A.Tindakan, tabel: any, nilai: Record<string, unknown>) => ((await A.buat(kb.P, tindakan, tabel, nilai as never)) as { id: string }).id;

  for (const [i, l] of LAHAN_SIMULASI.entries()) {
    kb.id[l.id] = await buat("atur_usaha", S.unit, { kode: l.kode, kepemilikan: l.kepemilikan, ukuran: l.ukuran, urutan: i + 1 });
  }
  kb.id[TAHUN_SIMULASI.id] = await buat("atur_usaha", S.tahun_usaha, { nama: "2025/26", mulai: g(TAHUN_SIMULASI.mulai), akhir: g(TAHUN_SIMULASI.akhir) });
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
  kb.P = await A.konteksUsaha(db, k.pemodal, k.usaha);
  kb.G = await A.konteksUsaha(db, k.pengelola, k.usaha);
  return kb;
}

function isianBaris(kb: KebunSimulasi, b: BarisSimulasi): Isian {
  return {
    tanggal: g(b.tanggal),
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

function isianJual(kb: KebunSimulasi, j: PenjualanSimulasi): Isian {
  return {
    tanggal: g(j.tanggal),
    unit_id: kb.id[LAHAN_JUAL],
    siklus_id: kb.id[j.siklus_id],
    berat_kg: String(j.berat_kg),
    harga_per_kg: rp(j.harga_per_kg),
    potongan_per_kg: rp(j.potongan_per_kg),
  };
}

async function catatKode(kb: KebunSimulasi, kode: string, hariIni: Tanggal): Promise<void> {
  const t = TRANSAKSI_SIMULASI.find((x) => x.kode === kode);
  if (t) {
    const aset = ASET_SIMULASI.find((a) => a.id === t.aset_id);
    const tambahan: Isian = aset ? { "aset.pilihan": "baru", "aset.nama": aset.nama, "aset.umur_tahun": String(aset.umur_tahun) } : {};
    const h = await kirim(kb, t.oleh === "pengelola" ? kb.G : kb.P, catatBelanja, { ...isianBaris(kb, t), ...tambahan }, hariIni);
    kb.id[kode] = h.id;
    if (aset) kb.id[aset.id] = h.ids.aset;
    return;
  }
  const x = KIRIMAN_SIMULASI.find((r) => r.kode === kode);
  if (x) {
    kb.id[kode] = (await kirim(kb, kb.P, kirimDana, { tanggal: g(x.tanggal), jumlah: rp(x.jumlah) }, hariIni)).id;
    return;
  }
  const j = PENJUALAN_SIMULASI.find((r) => r.kode === kode);
  if (j) {
    kb.id[kode] = (await kirim(kb, kb.P, catatPenjualan, isianJual(kb, j), hariIni)).id;
    return;
  }
  throw new Error(`Kode ${kode} tidak ada di fixture.`);
}

/** Urutan catat sama dengan uji alur tutup buku (§8.2). */
const CATAT_A_AWAL = ["T1", "T2", "U0", "K1", "A1", "T3", "U1", "P1", "P2"];
const CATAT_A_AKHIR = ["U2", "J1"];
const CATAT_C = ["U3", "U4", "K2", "T4", "A2", "P3", "J2"];
const CATAT_E0 = ["P4"];

const bukaKode = (kb: KebunSimulasi, sid: string, tanggal: Tanggal, hariIni: Tanggal, jadikan?: "ya" | "tidak") =>
  kirim(kb, kb.P, bukaMusim, { siklus_id: kb.id[sid], tanggal_buka: tanggal, jadikan_berjalan: jadikan }, hariIni);

async function tutupKode(kb: KebunSimulasi, sid: string, T: Tanggal, hariIni: Tanggal, lain: Isian = {}): Promise<void> {
  const p = await pratinjauTutup({ data: await A.muatDataHitung(kb.P), hariIni, siklus_id: kb.id[sid], tanggal: T });
  if (!p.sidik) throw new Error(`Tutup ${sid} tidak boleh pada ${T}.`);
  await kirim(kb, kb.P, tutupBukuMusim, { siklus_id: kb.id[sid], tanggal_tutup: T, sidik: p.sidik, ...lain }, hariIni);
}

/** Neraca E0 harus tepat (pos demi pos; persen ekuitas diturunkan) — bukti bahwa pergeseran tanggal tidak mengubah angka. */
function periksaE0(n: Record<string, unknown>): void {
  const harapan = HARAPAN_NERACA.E0 as unknown as Record<string, unknown>;
  const beda = Object.keys(harapan).filter((kunci) => kunci !== "persen_ekuitas" && n[kunci] !== harapan[kunci]);
  if (beda.length) throw new Error(`Neraca E0 kebun walkthrough berbeda dari fixture pada: ${beda.join(", ")}.`);
}

/**
 * Menyemai kebun walkthrough ke basis data `db` (kosong, sudah bermigrasi). `hariIni` = hari walkthrough (server dev),
 * dipakai untuk bahan tambahan sesudah E0. Mengembalikan kebun beserta peta id.
 */
export async function semaiKebunSimulasi(db: A.Db, hariIni: Tanggal): Promise<KebunSimulasi> {
  if (hariIni < TAHUN_KEDUA_JALAN.mulai || hariIni > TAHUN_KEDUA_JALAN.akhir) {
    throw new Error(`hariIni ${hariIni} di luar tahun usaha kedua walkthrough (${TAHUN_KEDUA_JALAN.mulai} … ${TAHUN_KEDUA_JALAN.akhir}).`);
  }
  const kb = await siapkan(db);
  const H = { A: g(HARI_INI_LANGKAH.A), B: g(HARI_INI_LANGKAH.B), C: g(HARI_INI_LANGKAH.C), D: g(HARI_INI_LANGKAH.D), E0: HARI_E0_JALAN };
  const musim = (id: string) => MUSIM_SIMULASI.find((m) => m.id === id)!.tanggal_buka!;

  // Langkah A-E0 (§8.2) dengan tanggal digeser.
  await bukaKode(kb, "s1", g(musim("s1")), H.A, "ya");
  for (const kode of CATAT_A_AWAL) await catatKode(kb, kode, H.A);
  await bukaKode(kb, "s2", g(musim("s2")), H.A);
  for (const kode of CATAT_A_AKHIR) await catatKode(kb, kode, H.A);
  await tutupKode(kb, "s1", g(TUTUP_SIMULASI.s1), H.B, { berjalan_baru: kb.id.s2 });
  for (const kode of CATAT_C) await catatKode(kb, kode, H.C);
  await tutupKode(kb, "s2", g(TUTUP_SIMULASI.s2), H.D);
  for (const kode of CATAT_E0) await catatKode(kb, kode, H.E0);
  periksaE0((await A.hitungUsaha(kb.P, { hariIni: H.E0 })).inti.neraca as unknown as Record<string, unknown>);

  // Bahan walkthrough tambahan (tidak menyentuh musim ditutup).
  const buat = async (tindakan: A.Tindakan, tabel: any, nilai: Record<string, unknown>) => ((await A.buat(kb.P, tindakan, tabel, nilai as never)) as { id: string }).id;
  kb.id.th2 = await buat("atur_usaha", S.tahun_usaha, { ...TAHUN_KEDUA_JALAN });
  const m3 = MUSIM_KETIGA_SIMULASI;
  kb.id[m3.id] = await buat("kelola_musim", S.siklus, { nama: m3.nama, jenis: m3.jenis, tahun_usaha_id: kb.id.th2, tanggung_biaya_bersama: true, urutan: m3.urutan });
  kb.id.kg = await buat("atur_usaha", S.satuan, { nama: "kg" });
  kb.id.liter = await buat("atur_usaha", S.satuan, { nama: "liter" });

  const lahan = (isi: Record<string, string | null>) =>
    Object.fromEntries(
      LAHAN_SIMULASI.flatMap((l, i) => [
        [`lahan.${i}.unit_id`, kb.id[l.id]],
        [`lahan.${i}.berlaku`, l.id in isi ? "on" : null],
        [`lahan.${i}.kuantitas`, isi[l.id] ?? null],
      ]),
    ) as Isian;
  const pos = (isian: Isian) => kirim(kb, kb.P, simpanPosAnggaran, isian, hariIni);
  const saprodi = kb.id["sub:bu_saprodi"];
  // Per ukuran lahan, lengkap.
  await pos({ uraian: "Pupuk dasar", kelompok: "Pemupukan", sub_kategori_id: saprodi, siklus_id: kb.id.s3, cara_kuantitas: "per_ukuran", satuan_id: kb.id.kg, harga_satuan: rp(3_000), kebutuhan_per_1000: "50", ...lahan({ L1: null, L2: null }) });
  // Per lahan, satu kuantitas belum diketahui (L-20).
  await pos({ uraian: "Pestisida", kelompok: "Perlindungan", sub_kategori_id: saprodi, siklus_id: kb.id.s3, cara_kuantitas: "per_unit", satuan_id: kb.id.liter, harga_satuan: rp(80_000), ...lahan({ L1: "2", L2: "" }) });
  // Total tanpa harga satuan (L-19).
  await pos({ uraian: "Bibit", kelompok: "Tanam", sub_kategori_id: saprodi, siklus_id: kb.id.s3, cara_kuantitas: "total", satuan_id: kb.id.kg, kuantitas_total: "10" });
  // Umum, jumlah langsung.
  await pos({ uraian: "Administrasi", sub_kategori_id: kb.id["sub:biaya_umum"], cara_kuantitas: "lumpsum", jumlah: rp(300_000) });

  // Aset tanpa transaksi dan tanpa umur (L-26, L-27).
  // Skema aset ketat (aksi memilih ruasnya sendiri), jadi perintah dipanggil langsung dengan isian terpilih.
  kb.id.a3 = (await buatAset(kb.P, { nama: "Terpal", catatan: "Belum dibeli", transaksi_ids: [] }, { hariIni, kunci: kunciBaru(kb) })).id;

  // Transaksi alat tanpa aset (Lengkapi L-10, panel #belum-terkait), Umum tanpa musim sehingga tidak terkunci.
  kb.id.T_alat = (
    await kirim(
      kb,
      kb.P,
      catatBelanja,
      {
        tanggal: TRANSAKSI_ALAT_JALAN.tanggal,
        sub_kategori_id: kb.id["sub:alat"],
        jumlah: rp(TRANSAKSI_ALAT_JALAN.jumlah),
        lingkup_unit: "umum",
        sumber_dana: "kas_pemodal",
        status: "lunas",
        uraian: TRANSAKSI_ALAT_JALAN.uraian,
        "aset.pilihan": "bukan",
      },
      hariIni,
    )
  ).id;

  // Kegiatan (Laporan › Tenaga kerja), dicatat Pengelola, tanpa pekerja harian.
  kb.id.jk_olah = await buat("atur_usaha", S.jenis_kegiatan, { nama: "Olah lahan", tanda_olah_lahan: true, urutan: 1 });
  kb.id.jk_semprot = await buat("atur_usaha", S.jenis_kegiatan, { nama: "Penyemprotan", urutan: 2 });
  for (const x of KEGIATAN_JALAN) {
    await kirim(
      kb,
      kb.G,
      catatKegiatan,
      {
        tanggal: x.tanggal,
        unit_id: x.lahan ? kb.id[x.lahan] : null,
        jenis_kegiatan_id: x.jenis ? kb.id[`jk_${x.jenis}`] : null,
        jumlah_pekerja: x.pekerja,
        porsi_hok: "1",
        status: "selesai",
      },
      hariIni,
    );
  }
  kb.P = await A.konteksUsaha(db, kb.k.pemodal, kb.k.usaha);
  kb.G = await A.konteksUsaha(db, kb.k.pengelola, kb.k.usaha);
  return kb;
}

// ---------------------------------------------------------------------------
// Ekspor walkthrough (§8.7 langkah 1-2)
// ---------------------------------------------------------------------------

/** Folder ekspor: harus di luar repo (salinan pola `kebun-acuan.ts`). Dibuat bila belum ada. */
/** Folder tujuan ekspor walkthrough; menolak folder di dalam repo (dipakai juga `eksporAgronomi`). */
export function folderLuarRepo(folder: string): string {
  const repo = path.resolve(import.meta.dirname, "..", "..");
  const tujuan = path.resolve(folder);
  const relatif = path.relative(repo, tujuan);
  const diLuar = relatif === ".." || relatif.startsWith(".." + path.sep) || path.isAbsolute(relatif);
  if (!diLuar) throw new Error(`SAWALA_ALUR_KELUAR tidak boleh di dalam repo (${tujuan}).`);
  fs.mkdirSync(tujuan, { recursive: true });
  return tujuan;
}

/** Sandi acak untuk Pemodal dan Pengelola (lewat tautan atur ulang admin, seperti alur nyata). */
export async function akunAcak(db: A.Db, kb: Pick<KebunSimulasi, "k">): Promise<{ peran: string; pengenal: string; sandi: string }[]> {
  const akun: { peran: string; pengenal: string; sandi: string }[] = [];
  for (const [peran, p] of [
    ["Pemodal", kb.k.pemodal],
    ["Pengelola", kb.k.pengelola],
  ] as const) {
    const sandi = `uji-${randomBytes(9).toString("base64url")}`;
    const { token } = await A.buatTautanAturUlangAdmin(db, kb.k.admin, p.id);
    await A.aturUlangSandi(db, token, sandi);
    akun.push({ peran, pengenal: p.pengenal_masuk, sandi });
  }
  return akun;
}

/** Ruas yang tidak berisi angka bermakna bagi pembaca (id, href, kunci teknis). */
const RUAS_LEWATI = /(^|\.)(id|href\w*|anchor|kunci|sidik|tutup_buku_id)$|_id$|_ids$/;

/** Daun angka (dan teks pendek bernilai status) dari DTO, sebagai baris tabel `| jalur | nilai |`. */
function datar(x: unknown, jalur: string, keluar: string[]): string[] {
  if (x == null || RUAS_LEWATI.test(jalur)) return keluar;
  if (typeof x === "number") keluar.push(`| ${jalur} | ${Number.isInteger(x) ? formatAngka(x, 0) : formatAngka(x, 2)} |`);
  else if (typeof x === "boolean") keluar.push(`| ${jalur} | ${x ? "ya" : "tidak"} |`);
  else if (typeof x === "string") {
    if (x.length <= 80) keluar.push(`| ${jalur} | ${x.replace(/\|/g, "\\|")} |`);
  } else if (Array.isArray(x)) x.forEach((v, i) => datar(v, `${jalur}[${i}]`, keluar));
  else if (typeof x === "object") for (const [k, v] of Object.entries(x)) datar(v, jalur ? `${jalur}.${k}` : k, keluar);
  return keluar;
}

/** Satu bagian berkas angka harapan: judul lalu tabel daun DTO (dipakai juga `eksporAgronomi`). */
export function bagian(judul: string, dto: unknown): string[] {
  if (dto == null) return [`## ${judul}`, "", "(tertutup / null)", ""];
  return [`## ${judul}`, "", "| Ruas | Nilai |", "|---|---|", ...datar(dto, "", []), ""];
}

const PERIKSA = [
  "## Daftar periksa (rancangan Tahap 4 §8.7 langkah 3-5)",
  "",
  "Preset HP (375×812):",
  "- [ ] Laporan (indeks) → setiap laporan: urutan bagian menurut §6.3, tidak ada gulir mendatar.",
  "- [ ] Urutan berikut penting (Musim 2 harus tetap tutup buku terakhir saat batal diuji):",
  "  1. Bagi hasil: lembar Catat pembayaran untuk Musim 2 (belum dibayar).",
  "  2. Tutup buku Musim 2 (`?musim=`): Batalkan tutup buku ditolak karena ada pembayaran.",
  "  3. Pengaturan › Musim: Buka musim pada baris Musim 3 (rencana) dengan tanggal buka beberapa minggu ke belakang.",
  "  4. Catat › Penjualan untuk Musim 3 (atau Tandai gagal panen): tanpa itu P-3 menahan tutup buku.",
  "  5. Tutup buku Musim 3: pratinjau, ganti tanggal, konfirmasi, tampilan ditutup (pesan berhasil `?selesai=1`).",
  "- [ ] Buku › Aset: panel #belum-terkait berisi satu transaksi alat (Kas Pemodal, Umum); tautkan ke Terpal, lalu lepas.",
  "- [ ] Pengaturan › Anggaran: tambah pos, cara per_unit, hapus lahan lalu tambahkan lagi.",
  "- [ ] Dashboard › Lengkapi data: tautan L-19 dan L-26 mendarat di jangkar `#pos-…` / `#aset-…`.",
  "",
  "Preset desktop: ulangi; lalu masuk sebagai Pengelola dengan setiap setelan cepat (Operasional saja, Semua terbuka)",
  "dan periksa baris Lainnya › Laporan serta kartu laporan tertutup.",
  "",
  "Terakhir: bandingkan angka layar dengan tabel di bawah, catat gesekan, kembalikan preset ke desktop.",
  "",
];

/**
 * Menulis `laporan-<hariIni>.db`, folder `berkas`, `laporan-<hariIni>.md` (angka DTO Pemodal yang diharapkan, tanpa
 * sandi) dan `akun-laporan.md` (akun uji dengan sandi acak) ke `folder` di luar repo. Angka dihitung untuk hariIni yang
 * sama dengan server dev; bila walkthrough berjalan di hari lain, ekspor ulang.
 */
export async function eksporLaporan(folder: string, hariIni: Tanggal): Promise<string[]> {
  const tujuan = folderLuarRepo(folder);
  const berkasDb = path.join(tujuan, `laporan-${hariIni}.db`);
  for (const akhiran of ["", "-wal", "-shm"]) fs.rmSync(berkasDb + akhiran, { force: true });
  const folderBerkas = path.join(tujuan, "berkas");
  fs.mkdirSync(folderBerkas, { recursive: true });
  const berkasAkun = path.join(tujuan, "akun-laporan.md");

  const { client, db } = await A.bukaDb("file:" + berkasDb.split(path.sep).join("/"));
  let isi: string[];
  let akun: { peran: string; pengenal: string; sandi: string }[];
  try {
    const kb = await semaiKebunSimulasi(db, hariIni);
    akun = await akunAcak(db, kb);
    const P = kb.P;
    const p = penontonDari(P);
    const hasil = await A.hitungUsaha(P, { hariIni });
    const m = await muatLaporan(P);
    const { muatAset } = await import("@/inti/tampil/laporan/aset-muat");
    const tutup = [];
    for (const sid of ["s1", "s2"]) {
      const mt = await muatTutupBuku(P, hasil, hariIni, { musim: kb.id[sid] });
      tutup.push(...bagian(`Tutup buku ${sid}`, potongTutupBuku(p, hasil, hariIni, { ...m, ...mt })));
    }
    const lengkapi = potongLengkapi(p, hasil, await muatDashboard(P, hariIni), { batasContoh: 5 });
    isi = [
      ...bagian("Indeks laporan", potongIndeksLaporan(p, hasil, hariIni)),
      ...bagian("Laba (semua musim)", potongLaba(p, hasil, { musim: null })),
      ...bagian("Laba Musim 1", potongLaba(p, hasil, { musim: kb.id.s1 })),
      ...bagian("Laba Musim 2", potongLaba(p, hasil, { musim: kb.id.s2 })),
      ...bagian("Bagi hasil", potongBagiHasil(p, hasil, m)),
      ...tutup,
      ...bagian("Neraca", potongNeraca(p, hasil)),
      ...bagian("Anggaran vs realisasi", potongLaporanAnggaran(p, hasil)),
      ...bagian("Tenaga kerja", potongTenagaKerja(p, hasil)),
      ...bagian("Kebutuhan dana", potongLaporanKebutuhan(p, hasil, hariIni)),
      ...bagian("Harga jual", potongHargaJual(p, hasil)),
      ...bagian("Pengaturan › Anggaran (pos)", potongPosAnggaran(p, hasil)),
      ...bagian("Buku › Aset", potongAset(p, hasil, await muatAset(P))),
      ...bagian("Lengkapi data (kode dan banyak)", lengkapi?.butir.map((b) => ({ kode: b.kode, banyak: b.banyak })) ?? null),
    ];
  } finally {
    // Pindahkan isi WAL ke berkas utama agar basis data walkthrough berdiri sendiri.
    await client.execute("PRAGMA wal_checkpoint(TRUNCATE)").catch(() => undefined);
    client.close();
  }

  const md = [
    `# Walkthrough Laporan dan tutup buku, hariIni ${hariIni} (dibuat uji/alur/laporan-jalan.test.ts)`,
    "",
    "Skenario sintetis simulasi dua musim (tanpa angka kebun), tanggal digeser mundur satu tahun; keadaan E0",
    `(Musim 1 dan Musim 2 ditutup, belum ada pembayaran bagi hasil) ditambah Musim 3 rencana, pos anggaran, aset Terpal, dan kegiatan.`,
    "",
    `- Basis data: \`${berkasDb}\`.`,
    `- Folder berkas (SAWALA_BERKAS_DIR): \`${folderBerkas}\`.`,
    `- Akun uji: \`${berkasAkun}\` (Pemodal dan Pengelola; sandi acak, jangan disalin).`,
    "- Server: konfigurasi `sawala-laporan` di `.claude/launch.json` (port 3103). Koordinator menghapusnya sebelum commit.",
    `- Angka dihitung untuk hariIni = ${hariIni}. Bila walkthrough dijalankan pada hari lain, ekspor ulang:`,
    "  `SAWALA_ALUR_KELUAR=<folder ini> npx vitest run uji/alur/laporan-jalan.test.ts`, lalu sesuaikan nama berkas di launch.json.",
    "",
    ...PERIKSA,
    ...isi,
  ].join("\n");
  const berkasMd = path.join(tujuan, `laporan-${hariIni}.md`);
  fs.writeFileSync(berkasMd, md, "utf8");
  fs.writeFileSync(
    berkasAkun,
    ["# Akun uji walkthrough Laporan (sandi acak; jangan disalin ke repo)", "", "| Akun | Pengenal | Sandi uji |", "|---|---|---|", ...akun.map((a) => `| ${a.peran} | ${a.pengenal} | ${a.sandi} |`), ""].join("\n"),
    "utf8",
  );
  return [berkasDb, berkasMd, berkasAkun];
}
