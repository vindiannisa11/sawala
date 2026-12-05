/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Pembangun kebun uji alur Tahap 5 "Agronomi" (rancangan Tahap 5 §8.2, §8.3; keputusan kritik §2). Dipakai
 * `uji/alur/agronomi-templat.test.ts` dan `uji/alur/kebun-kosong.test.ts`; slice D menambah ekspor uji jalan di sini.
 *
 * Semua langkah lewat PERINTAH nyata (C1, C2, I, dan perintah inti), kecuali data induk yang tidak punya perintah
 * lapangan (lahan, tahun, musim rencana, kategori) yang ditulis lewat `A.buat`, seperti uji alur Tahap 4. Jenis kerja
 * kebun kosong lewat jalur Tambah penyunting daftar umum (`tambahLewatPenyunting`, entri "jenis-kerja" slice AG).
 *
 * Ekspor walkthrough (rancangan Tahap 5 §8.9 langkah 1-2, slice D): `eksporAgronomi` menulis kebun §8.2 dan kebun
 * kosong §8.3 (tanggal digeser ke hari server) ke satu basis data di luar repo; dipanggil `uji/alur/agronomi-jalan.test.ts`
 * hanya bila SAWALA_ALUR_KELUAR diisi.
 *
 * Jalur kiriman (`kirim`): isian → FormData (nilai teks seperti formulir: angka desimal berkoma, rupiah "Rp 1.000",
 * centang "on", larik sebagai kunci berulang atau `nama.0.kolom`) + `kunci_kirim`/`pengguna_draf`/`usaha_draf` →
 * `periksaKiriman` → `uraiFormData` → tiga kolom kiriman dibuang (setara `pilihKolom` di Server Action; skema perintah
 * modul `.strict()`) → perintah dengan `{hariIni, kunci}`.
 *
 * `siapkanKebunKosong` memakai pengenal tetap, jadi setiap kebun memakai basis data `dbUji()` sendiri.
 *
 * Tahap 6 (slice S, rancangan Tahap 6 §8.1, §8.3): `idUsaha`/`peringatanUsaha` (bentuk hasil `buatUsaha` lama dan
 * baru), `catatKegiatanTertaut`, `abaikanJadwalPerintah`, `batalAbaikanJadwalPerintah` (perintah nyata, slice D),
 * `sisipAbaikanFixture` (hanya uji isolasi). Ekspor walkthrough Tahap 6 (§8.9, slice D): `eksporBersama`.
 */
import fs from "node:fs";
import path from "node:path";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { formatRupiah } from "@/inti/angka";
import type { Tanggal } from "@/inti/hitung";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import type { OpsiCatat, Peringatan } from "@/inti/catat/bersama/hasil";
import { bukaMusim } from "@/inti/catat/musim/musim";
import { catatBelanja } from "@/inti/catat/belanja/belanja";
import { kirimDana } from "@/inti/catat/dana/dana";
import { potongLaporanAnggaran } from "@/inti/tampil/laporan/anggaran";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { randomBytes } from "node:crypto";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { tambahDaftarLapangan } from "@/inti/catat/daftar/daftar";
import * as T from "@/modul/tanaman/skema";
import { aturLahanMusim, catatTanam } from "@/modul/tanaman/catat/tanam";
import { abaikanJadwal, batalAbaikanJadwal } from "@/modul/tanaman/catat/jadwal-abaikan";
import { salinParameterTanam, simpanParameterTanam } from "@/modul/tanaman/catat/parameter";
import { salinFase, tambahFase } from "@/modul/tanaman/catat/fase";
import { simpanBarisTimeline, terapkanTemplat } from "@/modul/tanaman/catat/timeline";
import { sidikTimeline } from "@/modul/tanaman/catat/sidik-timeline";
import { selisihHari, tambahHari } from "@/inti/hitung/bantu";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { muatDashboard, penontonDari, potongLengkapi } from "@/inti/tampil/dashboard";
import { potongIndeksLaporan } from "@/inti/tampil/laporan";
import { muatPratinjauSusun } from "@/modul/tanaman/catat/susun-muat";
import {
  bolehTanamanKx,
  masukanTanaman,
  potongLiniMasa,
  muatOpsiTimeline,
  muatPustaka,
  muatSidikTimeline,
  potongJadwal,
  potongKartuLahan,
  potongKartuProyeksi,
  potongKelayakan,
  potongLahan,
  potongPustaka,
  potongTimeline,
} from "@/modul/tanaman/tampil";
import { konfigDaftar, muatBaris, muatPilihan } from "@/app/k/[usahaId]/pengaturan/_editor/konfigurasi";
import { uraiIsian } from "@/app/k/[usahaId]/pengaturan/_editor/urai";
import { dbUji } from "./db";
import { siapkanKebunKosong } from "./kebun";
import { akunAcak, bagian, folderLuarRepo } from "./kebun-simulasi";

// ---------------------------------------------------------------------------------------------------------------
// Jalur kiriman
// ---------------------------------------------------------------------------------------------------------------

/** Nilai isian sebelum diubah menjadi teks formulir. */
export type NilaiIsian = string | number | boolean | null | undefined | NilaiIsian[] | { [k: string]: NilaiIsian };
export type IsianUji = Record<string, NilaiIsian>;

type Perintah<H> = (kx: A.Konteks, isian: unknown, opsi: OpsiCatat) => Promise<H>;

/** Angka seperti diketik di formulir Indonesia: koma desimal, tanpa pemisah ribuan. */
export const angka = (n: number) => String(n).replace(".", ",");
/** Rupiah seperti diketik di formulir ("Rp 1.200.000"). */
export const rp = (n: number) => formatRupiah(n);

function tambahKeFormData(fd: FormData, nama: string, v: NilaiIsian) {
  if (v === null || v === undefined || v === false) return;
  if (v === true) return fd.append(nama, "on");
  if (typeof v === "number") return fd.append(nama, angka(v));
  if (typeof v === "string") return fd.append(nama, v);
  if (Array.isArray(v)) {
    // Larik teks: kunci berulang (seperti centang berganda); larik objek: nama.i.kolom.
    if (v.every((x) => typeof x === "string")) for (const x of v) fd.append(nama, x as string);
    else v.forEach((x, i) => tambahKeFormData(fd, `${nama}.${i}`, x));
    return;
  }
  for (const [k, x] of Object.entries(v)) tambahKeFormData(fd, `${nama}.${k}`, x);
}

/** Jalur Server Action tanpa Next (lihat kepala berkas). */
export async function kirim<H>(kx: A.Konteks, perintah: Perintah<H>, isian: IsianUji, hariIni: Tanggal, kunci: string, foto: Blob[] = []): Promise<H> {
  const fd = new FormData();
  for (const [nama, nilai] of Object.entries(isian)) tambahKeFormData(fd, nama, nilai);
  // Foto seperti <input type=file name=foto> (slice D, ekspor walkthrough Tahap 6).
  for (const f of foto) fd.append("foto", f, "nota.jpg");
  fd.append("kunci_kirim", kunci);
  fd.append("pengguna_draf", kx.pengguna.id);
  fd.append("usaha_draf", kx.usaha_id);
  const k = periksaKiriman(kx, kx.usaha_id, fd);
  const urai = uraiFormData(fd);
  delete urai.kunci_kirim;
  delete urai.pengguna_draf;
  delete urai.usaha_draf;
  return perintah(kx, urai, { hariIni, kunci: k.kunci });
}

/** Kode peringatan sebuah hasil perintah. */
export const kodePeringatan = (h: { peringatan: Peringatan[] }) => h.peringatan.map((w) => w.kode);

// ---------------------------------------------------------------------------------------------------------------
// Kebun dasar
// ---------------------------------------------------------------------------------------------------------------

export type KebunAgronomi = {
  u: Awaited<ReturnType<typeof dbUji>>;
  k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  /** Konteks Pemodal dan Pengelola; dibuat ulang lewat `segarkan` sesudah pengaturan berubah. */
  P: A.Konteks;
  G: A.Konteks;
  /** Kode uji (L1, s1, urea, …) → id basis data. */
  id: Record<string, string>;
  /** Hasil langkah penyiapan yang peringatannya diperiksa uji. */
  langkah: Record<string, { id: string; peringatan: Peringatan[] }>;
  nomor: number;
  /** Banyak baris daftar tepat sesudah kebun dibuat (kebun kosong: semua 0); diisi `siapkanKebunAlfa`. */
  kosong_awal: Record<string, number>;
};

/** Kunci kiriman 32 heks baru (unik per kebun). */
export function kunciBaru(kb: KebunAgronomi): string {
  return (0xa9e000 + ++kb.nomor).toString(16).padStart(32, "0");
}

/** Konteks dibuat ulang (konteks menyimpan pengaturan dan musim berjalan saat dibuat). */
export async function segarkan(kb: KebunAgronomi) {
  kb.P = await A.konteksUsaha(kb.u.db, kb.k.pemodal, kb.k.usaha);
  kb.G = await A.konteksUsaha(kb.u.db, kb.k.pengelola, kb.k.usaha);
}

/**
 * Tempat kebun dibuat (ekspor walkthrough, slice D). Tanpa ini: basis data `dbUji()` baru (uji biasa).
 * - `db`: basis data yang sudah dibuka (berkas walkthrough); akun kebun pertama dibuat `siapkanKebunKosong`.
 * - `pendahulu`: kebun kedua di basis data yang sama, milik Pemodal yang sama, dengan Pengelola yang sama diundang
 *   lewat `terimaUndanganAkunAda` (pengenal `siapkanKebunKosong` tetap, jadi tidak bisa dibuat dua kali).
 * `tutup` kebun di basis data luar tidak menghapus apa pun; pemanggil yang menutup koneksinya.
 */
export type TempatKebun = { db: A.Db; pendahulu?: KebunAgronomi };

async function kebunBaru(opsi: { isi_awal: string | null; nama: string }, tempat?: TempatKebun): Promise<KebunAgronomi> {
  if (!tempat) {
    const u = await dbUji();
    const k = await siapkanKebunKosong(u.db, opsi);
    return { u, k, P: k.kxPemodal, G: k.kxPengelola, id: {}, langkah: {}, nomor: 0, kosong_awal: {} };
  }
  const u = { db: tempat.db, tutup: () => undefined };
  let k: KebunAgronomi["k"];
  if (tempat.pendahulu) {
    const { pemodal, pengelola, admin } = tempat.pendahulu.k;
    const usaha = idUsaha(await A.buatUsaha(tempat.db, pemodal, { nama: opsi.nama, modul: "tanaman", isi_awal: opsi.isi_awal }));
    const kxPemodal = await A.konteksUsaha(tempat.db, pemodal, usaha);
    const und = await A.buatUndanganAnggota(kxPemodal, { peran: "pengelola", nama_usulan: pengelola.nama });
    await A.terimaUndanganAkunAda(tempat.db, und.token, pengelola);
    const kxPengelola = await A.konteksUsaha(tempat.db, pengelola, usaha);
    k = { admin, pemodal, pengelola, usaha, kxPemodal, kxPengelola };
  } else {
    k = await siapkanKebunKosong(tempat.db, opsi);
  }
  return { u, k, P: k.kxPemodal, G: k.kxPengelola, id: {}, langkah: {}, nomor: 0, kosong_awal: {} };
}

/**
 * Id kebun dari hasil `A.buatUsaha`. Rancangan Tahap 6 §3.2 (slice AK): `buatUsaha` berubah dari id (teks) menjadi
 * `{usaha_id, peringatan}`; pembantu ini menerima kedua bentuk agar uji tetap jalan sebelum dan sesudah AK mendarat.
 */
export function idUsaha(r: unknown): string {
  if (typeof r === "string") return r;
  const id = (r as { usaha_id?: unknown } | null)?.usaha_id;
  if (typeof id !== "string") throw new Error("Hasil buatUsaha tidak dikenal.");
  return id;
}

/** Peringatan dari hasil `A.buatUsaha` bentuk baru; null bila masih bentuk lama (id teks, sebelum slice AK). */
export function peringatanUsaha(r: unknown): unknown[] | null {
  if (typeof r === "string") return null;
  const w = (r as { peringatan?: unknown } | null)?.peringatan;
  return Array.isArray(w) ? w : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Tahap 6: kaitan kegiatan ke jadwal dan "Tidak dikerjakan" (rancangan Tahap 6 D-27, §3.4; slice S)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Catat kegiatan (perintah `catatKegiatan`, jalur kiriman) yang tertaut ke satu baris timeline (`rujukan_modul`,
 * D-27; kait `rujukanKegiatan.periksa` memvalidasi). Mengembalikan id kegiatan. Slice D: pengganti `A.ubah` dihapus;
 * kaitan yang tidak tersimpan lewat perintah adalah galat uji.
 */
export async function catatKegiatanTertaut(
  kb: KebunAgronomi,
  kx: A.Konteks,
  isian: IsianUji,
  rujukan: string,
  hariIni: Tanggal,
): Promise<string> {
  const h = await kirim(kx, catatKegiatan, { ...isian, rujukan_modul: rujukan }, hariIni, kunciBaru(kb));
  const baris = await A.ambil(kx, S.kegiatan, h.id);
  if (baris?.rujukan_modul !== rujukan) throw new Error("catatKegiatan tidak menyimpan rujukan_modul.");
  return h.id;
}

/**
 * "Tidak dikerjakan" (D-27) lewat perintah nyata `abaikanJadwal` (jalur kiriman, kunci baru). Mengembalikan id baris.
 * `kunci` boleh diberikan untuk uji idempotensi.
 */
export async function abaikanJadwalPerintah(
  kb: KebunAgronomi,
  kx: A.Konteks,
  isian: { siklus_id: string; timeline_id: string; unit_id: string; alasan?: string | null },
  hariIni: Tanggal,
  kunci: string = kunciBaru(kb),
): Promise<{ id: string; ulang: boolean }> {
  const h = await kirim(kx, abaikanJadwal, { alasan: "", ...isian }, hariIni, kunci);
  return { id: h.id, ulang: h.ulang };
}

/** Batalkan "Tidak dikerjakan" lewat perintah nyata `batalAbaikanJadwal`. */
export async function batalAbaikanJadwalPerintah(kb: KebunAgronomi, kx: A.Konteks, id: string, hariIni: Tanggal, kunci: string = kunciBaru(kb)): Promise<{ ulang: boolean }> {
  const h = await kirim(kx, batalAbaikanJadwal, { id }, hariIni, kunci);
  return { ulang: h.ulang };
}

/**
 * Sisipan FIXTURE `jadwal_abaikan` lewat `A.buat` (tindakan `catat_kegiatan`), hanya untuk uji isolasi yang memakai id
 * `isiSemuaTabel` (lahannya belum tentu ikut musim, jadi perintah `abaikanJadwal` menolak). Alur memakai
 * `abaikanJadwalPerintah`.
 */
export async function sisipAbaikanFixture(
  kx: A.Konteks,
  isian: { siklus_id: string; timeline_id: string; unit_id: string; alasan?: string | null },
): Promise<string> {
  const r = (await A.buat(kx, "catat_kegiatan", T.jadwal_abaikan, { alasan: null, ...isian } as never)) as { id: string };
  return r.id;
}

/** Daftar yang harus kosong pada kebun tanpa isi awal (inti dan modul tanaman). */
const DAFTAR_KOSONG: Record<string, any> = {
  kategori: S.kategori,
  sub_kategori: S.sub_kategori,
  satuan: S.satuan,
  bahan: S.bahan,
  jenis_kegiatan: S.jenis_kegiatan,
  jenis_kerja: T.jenis_kerja,
  templat_timeline: T.templat_timeline,
  templat_timeline_baris: T.templat_timeline_baris,
  templat_fase: T.templat_fase,
  pustaka: T.pustaka,
  fase_tanam: T.fase_tanam,
  timeline: T.timeline,
  parameter_tanam: T.parameter_tanam,
};

/** `A.buat` oleh Pemodal (data induk tanpa perintah lapangan); mengembalikan id. */
export async function buatInduk(kb: KebunAgronomi, tindakan: A.Tindakan, tabel: any, nilai: Record<string, unknown>): Promise<string> {
  return ((await A.buat(kb.P, tindakan, tabel, nilai as never)) as { id: string }).id;
}

/** Baris timeline hidup satu musim, urut menurut `urutan`. */
export async function timelineMusim(kb: KebunAgronomi, siklus_id: string) {
  return kb.u.db
    .select()
    .from(T.timeline)
    .where(and(eq(T.timeline.usaha_id, kb.P.usaha_id), eq(T.timeline.siklus_id, siklus_id), isNull(T.timeline.dihapus_pada)))
    .orderBy(asc(T.timeline.urutan));
}

/** Fase hidup satu musim, urut menurut `urutan`. */
export async function faseMusim(kb: KebunAgronomi, siklus_id: string) {
  return kb.u.db
    .select()
    .from(T.fase_tanam)
    .where(and(eq(T.fase_tanam.usaha_id, kb.P.usaha_id), eq(T.fase_tanam.siklus_id, siklus_id), isNull(T.fase_tanam.dihapus_pada)))
    .orderBy(asc(T.fase_tanam.urutan));
}

/**
 * Tambah baris lewat penyunting daftar umum (`pengaturan/_editor`), sama dengan jalur "Tambah" `aksiSimpanBaris`
 * tanpa sesi Next: konfigurasi dari registri, isian formulir diurai `uraiIsian`, kunci kiriman `periksaKiriman`,
 * pemeriksaan unik, lalu `A.buat` "atur_usaha" di dalam `sekaliKirim` berjenis `atur:{kode}`. Mengembalikan id.
 */
export async function tambahLewatPenyunting(kb: KebunAgronomi, kode: string, isian: IsianUji): Promise<string> {
  const k = konfigDaftar(kode);
  if (!k) throw new Error(`Daftar "${kode}" tidak dikenal.`);
  const fd = new FormData();
  for (const [nama, nilai] of Object.entries(isian)) tambahKeFormData(fd, nama, nilai);
  fd.append("kunci_kirim", kunciBaru(kb));
  fd.append("pengguna_draf", kb.P.pengguna.id);
  fd.append("usaha_draf", kb.P.usaha_id);
  const { kunci } = periksaKiriman(kb.P, kb.P.usaha_id, fd);
  const urai = uraiIsian(k, await muatPilihan(kb.P, k), fd);
  if (!urai.ok) throw new A.GalatData(urai.galat);
  const r = await A.sekaliKirim(kb.P, kunci, `atur:${k.kode}`, async (tkx) => {
    if (k.unik) {
      const { kolom, pesan } = k.unik;
      const rata = (v: unknown) => String(v ?? "").trim().toLocaleLowerCase("id");
      if ((await muatBaris(tkx, k)).some((b) => rata(b[kolom]) === rata(urai.nilai[kolom]))) throw new A.GalatData(pesan);
    }
    const b = await A.buat(tkx, "atur_usaha", k.tabel, { ...urai.nilai, ...k.nilaiTetap } as never);
    return { id: String(b.id) };
  });
  return r.hasil.id;
}

/** Banyak baris hidup satu tabel milik kebun. */
export async function banyakBaris(kb: KebunAgronomi, tabel: any): Promise<number> {
  return (await A.daftar(kb.P, tabel)).length;
}

// ---------------------------------------------------------------------------------------------------------------
// §8.2 Kebun templat (isi awal jagung manis → Pakai templat → jadwal dan daftar belanja)
// ---------------------------------------------------------------------------------------------------------------

/** Tanggal skenario §8.2. */
export const TANGGAL_TEMPLAT = {
  buka: "2026-11-14",
  belanja: "2026-11-20",
  tanam_L2: "2026-12-01",
} as const;

/**
 * Lahan §8.2: luas 18.9 di ATURAN (L1 5.147 milik, L2 6.645 sewa, L3 5.144 sewa; luas total 16.936 m²). Tahun usaha
 * 2026-12-01..2027-11-30; musim "Musim Hujan" produksi, dibuka 2026-11-14 (sebelum tahun usaha → W-BUKA-TAHUN).
 */
export const LAHAN_TEMPLAT = [
  { kode: "L1", ukuran: 5147, kepemilikan: "milik" },
  { kode: "L2", ukuran: 6645, kepemilikan: "sewa" },
  { kode: "L3", ukuran: 5144, kepemilikan: "sewa" },
] as const;

/**
 * Kebun §8.2 (rancangan Tahap 5 §8.2, keputusan kritik §2 "Akibat bagi angka §8.2"):
 * 1. Kebun baru dengan isi awal jagung manis (kait modul menyalin jenis kerja, templat, fase templat, baris, pustaka).
 * 2. Lahan, tahun, musim (rencana) lewat `A.buat`; `bukaMusim` 2026-11-14 dijadikan berjalan.
 * 3. Pemodal: `aturLahanMusim` {L1, L2, L3}; `salinParameterTanam` dan `salinFase` dari templat; `terapkanTemplat`
 *    (ganti, sidik timeline kosong).
 * 4. Pengelola (`catat_tanam`): `catatTanam` L2 2026-12-01.
 * 5. Pemodal: `catatBelanja` 2026-11-20 Kas Pemodal, Urea 6 Karung × 150.000 = 900.000 (sintetis), Umum, musim s1.
 */
export async function siapkanKebunTemplat(tempat?: TempatKebun): Promise<KebunAgronomi> {
  const kb = await kebunBaru({ isi_awal: "jagung_manis", nama: "Kebun Templat" }, tempat);
  const { id } = kb;

  // Data isi awal yang dirujuk skenario (dicari menurut nama di kebun uji; nama milik isi awal, bukan kode aplikasi).
  const cari = async (tabel: any, nama: string) => {
    const r = (await A.daftar(kb.P, tabel)).find((x: any) => x.nama === nama) as { id: string } | undefined;
    if (!r) throw new Error(`Isi awal "${nama}" tidak ditemukan.`);
    return r.id;
  };
  id.subPupuk = await cari(S.sub_kategori, "Pupuk & Pembenah Tanah");
  id.urea = await cari(S.bahan, "Urea");
  id.npk = await cari(S.bahan, "NPK 16-16-16");
  id.kcl = await cari(S.bahan, "KCl");
  id.sp36 = await cari(S.bahan, "SP-36");
  id.kandang = await cari(S.bahan, "Pupuk Kandang");
  id.marshal = await cari(S.bahan, "Marshal 25DS");
  const templat = (await A.daftar(kb.P, T.templat_timeline)).find((t) => t.kode_asal === "jagung_manis");
  if (!templat) throw new Error("Templat isi awal tidak ditemukan.");
  id.templat = templat.id;

  for (const [i, l] of LAHAN_TEMPLAT.entries()) {
    id[l.kode] = await buatInduk(kb, "atur_usaha", S.unit, { kode: l.kode, ukuran: l.ukuran, kepemilikan: l.kepemilikan, urutan: i + 1 });
  }
  id.th = await buatInduk(kb, "atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.s1 = await buatInduk(kb, "kelola_musim", S.siklus, { nama: "Musim Hujan", jenis: "produksi", tahun_usaha_id: id.th, tanggung_biaya_bersama: true, urutan: 1 });

  const H = TANGGAL_TEMPLAT;
  kb.langkah.buka = await kirim(kb.P, bukaMusim, { siklus_id: id.s1, tanggal_buka: H.buka, jadikan_berjalan: "ya" }, H.buka, kunciBaru(kb));
  await segarkan(kb);
  kb.langkah.ikut = await kirim(kb.P, aturLahanMusim, { siklus_id: id.s1, unit_ids: [id.L1, id.L2, id.L3] }, H.buka, kunciBaru(kb));
  kb.langkah.parameter = await kirim(kb.P, salinParameterTanam, { dari_templat_id: id.templat, ke_siklus_id: id.s1 }, H.buka, kunciBaru(kb));
  kb.langkah.fase = await kirim(kb.P, salinFase, { dari_templat_id: id.templat, ke_siklus_id: id.s1 }, H.buka, kunciBaru(kb));
  kb.langkah.templat = await kirim(
    kb.P,
    terapkanTemplat,
    { siklus_id: id.s1, templat_id: id.templat, cara: "ganti", sidik_lama: await sidikTimeline(kb.P, id.s1) },
    H.buka,
    kunciBaru(kb),
  );
  kb.langkah.belanja = await kirim(
    kb.P,
    catatBelanja,
    {
      tanggal: H.belanja,
      sub_kategori_id: id.subPupuk,
      bahan_id: id.urea,
      satuan_beli: "kemasan",
      kuantitas: 6,
      harga_satuan: rp(150_000),
      jumlah: rp(900_000),
      lingkup_unit: "umum",
      siklus_id: id.s1,
      status: "lunas",
      sumber_dana: "kas_pemodal",
    },
    H.belanja,
    kunciBaru(kb),
  );
  kb.langkah.tanam = await kirim(kb.G, catatTanam, { siklus_id: id.s1, unit_id: id.L2, tanggal_tanam: H.tanam_L2 }, H.tanam_L2, kunciBaru(kb));
  return kb;
}

// ---------------------------------------------------------------------------------------------------------------
// §8.3 Kebun kosong "Kebun Alfa" (catatan-kosong §3; semua nama rekaan, tidak ada di isi awal jagung manis)
// ---------------------------------------------------------------------------------------------------------------

/** Tanggal skenario §8.3. */
export const TANGGAL_ALFA = {
  buka: "2027-02-20",
  E1: "2027-02-25",
  tanam_A1: "2027-03-01",
  E2: "2027-03-02",
  tanam_A2: "2027-03-05",
  E4: "2027-03-08",
  E6: "2027-03-09",
  hariIni: "2027-03-10",
} as const;

/** Lahan §8.3 (semua milik, aktif); luas total 6.500 m². */
export const LAHAN_ALFA = [
  { kode: "A1", ukuran: 2000 },
  { kode: "A2", ukuran: 3000 },
  { kode: "A3", ukuran: 1500 },
] as const;

/**
 * Timeline §8.3 (catatan-kosong §3.1), dibuat berurutan r1..r7 (r7 HST 10 sengaja di luar urutan HST, D-9).
 * `fase`/`bahan`/`kerja` = kode uji.
 */
export const TIMELINE_ALFA = [
  { r: "r1", hst: 0, fase: "Tunas", kegiatan: "Tanam bibit", bahan: null, dosis: null, satuan_dosis: "pakai", tangki: null, kerja: "Tugal" },
  { r: "r2", hst: 7, fase: "Tunas", kegiatan: "Siram Alfa", bahan: "alfa", dosis: 10, satuan_dosis: "pakai", tangki: null, kerja: "Siram" },
  { r: "r3", hst: 14, fase: "Tunas", kegiatan: "Semprot Beta", bahan: "beta", dosis: 0.5, satuan_dosis: "kemasan", tangki: 6, kerja: "Siram" },
  { r: "r4", hst: 21, fase: "Rimbun", kegiatan: "Sebar Alfa", bahan: "alfa", dosis: 25, satuan_dosis: "pakai", tangki: null, kerja: "Sebar" },
  { r: "r5", hst: 23, fase: "Rimbun", kegiatan: "Tabur Delta", bahan: "delta", dosis: 2, satuan_dosis: "kemasan", tangki: null, kerja: "Sebar" },
  { r: "r6", hst: 55, fase: "Petik", kegiatan: "Petik", bahan: null, dosis: null, satuan_dosis: "pakai", tangki: null, kerja: null },
  { r: "r7", hst: 10, fase: null, kegiatan: "Cek hama", bahan: null, dosis: null, satuan_dosis: "pakai", tangki: null, kerja: "Lihat" },
] as const;

export type OpsiKebunAlfa = {
  /** Tulis parameter tanam musim 1 (56/63, rambut kosong, 12 t/ha, acuan 6.000, proyeksi 5.500, [10,12,14] × [5000,6000]). */
  parameter: boolean;
  /** Tanggal keluar rambut A2 (describe "tanpa parameter tanam": 2027-04-10). */
  rambutA2?: Tanggal;
  /** Catat entri E1..E5 (bawaan ya). */
  entri?: boolean;
  /**
   * Geser semua tanggal skenario (dan batas tahun usaha) sekian hari (bawaan 0). Ekspor walkthrough memakai
   * `selisihHari(TANGGAL_ALFA.hariIni, tanggalWib())` agar keadaan "hariIni" skenario jatuh pada hari server dev.
   * `rambutA2` tidak ikut digeser (pemanggil yang menggeser).
   */
  geser?: number;
  /** Basis data dan kebun pendahulu (ekspor walkthrough); lihat `TempatKebun`. */
  tempat?: TempatKebun;
};

/** `TANGGAL_ALFA` digeser `n` hari. */
export function tanggalAlfa(n = 0): Record<keyof typeof TANGGAL_ALFA, Tanggal> {
  return Object.fromEntries(Object.entries(TANGGAL_ALFA).map(([k, t]) => [k, tambahHari(t, n)])) as Record<keyof typeof TANGGAL_ALFA, Tanggal>;
}

/**
 * Kebun Alfa §8.3 sampai sebelum E7 (susun dicatat oleh uji):
 * - pengaturan porsi 0,4, upah 90.000, rugi dibawa; lahan A1 2.000, A2 3.000, A3 1.500 (milik);
 * - tahun "2027", "Musim Uji 1" produksi dibuka 2027-02-20 dan dijadikan berjalan (`bukaMusim`);
 * - kategori "Bahan Kebun"/"Pupuk Kebun" (saprodi), "Pekerja"/"Upah Lapangan" (tenaga kerja);
 * - satuan takar, karung, gelas, sendok, kaleng (`A.buat`), "jeriken" oleh Pengelola dan "orang-hari" (tanda HOK) oleh
 *   Pemodal lewat `tambahDaftarLapangan`;
 * - bahan Pupuk Alfa (takar/karung isi 40, batas 30), Cairan Beta (gelas/jeriken isi 20, batas 10, stok awal 15; lewat
 *   `tambahDaftarLapangan` Pemodal), Serbuk Delta (sendok/kaleng, isi KOSONG);
 * - jenis kegiatan "Garap tanah" (tanda olah lahan), "Siram tanaman";
 * - fase lewat `tambahFase`: Tunas 0, Rimbun 20, Kuncup 40, Petik (panen, HST kosong);
 * - jenis kerja [AG: `A.buat`]: Tugal per luas tanpa patokan, Siram per tangki (8 tangki/orang/HOK, 4 tangki/1.000 m²),
 *   Sebar per luas 0,5, Lihat tidak dihitung;
 * - parameter lewat `simpanParameterTanam` (opsi);
 * - `aturLahanMusim` {A1, A2} (A3 tidak ikut), `catatTanam` A1 2027-03-01, A2 2027-03-05 (Pengelola);
 * - timeline r1..r7 lewat `simpanBarisTimeline` (Pemodal);
 * - entri E1..E5 (catatan-kosong §3.1) lewat `catatKegiatan` (Pengelola) dan `catatBelanja` (Pemodal, Kas Pemodal).
 */
export async function siapkanKebunAlfa(opsi: OpsiKebunAlfa): Promise<KebunAgronomi> {
  const kb = await kebunBaru({ isi_awal: null, nama: "Kebun Alfa" }, opsi.tempat);
  const { id } = kb;
  const g = opsi.geser ?? 0;
  const H = tanggalAlfa(g);
  for (const [nama, tabel] of Object.entries(DAFTAR_KOSONG)) kb.kosong_awal[nama] = await banyakBaris(kb, tabel);

  await A.ubahPengaturanUsaha(kb.P, { porsi_pengelola: 0.4, upah_per_hok: 90_000, perlakuan_rugi: "dibawa" } as any);
  await segarkan(kb);
  for (const [i, l] of LAHAN_ALFA.entries()) id[l.kode] = await buatInduk(kb, "atur_usaha", S.unit, { kode: l.kode, ukuran: l.ukuran, kepemilikan: "milik", urutan: i + 1 });
  id.th = await buatInduk(kb, "atur_usaha", S.tahun_usaha, { nama: "2027", mulai: tambahHari("2027-01-01", g), akhir: tambahHari("2027-12-31", g) });
  id.s1 = await buatInduk(kb, "kelola_musim", S.siklus, { nama: "Musim Uji 1", jenis: "produksi", tahun_usaha_id: id.th, tanggung_biaya_bersama: true, urutan: 1 });
  kb.langkah.buka = await kirim(kb.P, bukaMusim, { siklus_id: id.s1, tanggal_buka: H.buka, jadikan_berjalan: "ya" }, H.buka, kunciBaru(kb));
  await segarkan(kb);

  id.katBahan = await buatInduk(kb, "atur_usaha", S.kategori, { nama: "Bahan Kebun", peran: "saprodi", urutan: 1 });
  id.subPupuk = await buatInduk(kb, "atur_usaha", S.sub_kategori, { nama: "Pupuk Kebun", kategori_id: id.katBahan, jenis: "biaya_usahatani", urutan: 1 });
  id.katPekerja = await buatInduk(kb, "atur_usaha", S.kategori, { nama: "Pekerja", peran: "tenaga_kerja", urutan: 2 });
  id.subUpah = await buatInduk(kb, "atur_usaha", S.sub_kategori, { nama: "Upah Lapangan", kategori_id: id.katPekerja, jenis: "biaya_usahatani", urutan: 2 });

  for (const [i, nama] of ["takar", "karung", "gelas", "sendok", "kaleng"].entries()) id[nama] = await buatInduk(kb, "atur_usaha", S.satuan, { nama, urutan: i + 1 });
  kb.langkah.jeriken = await kirim(kb.G, tambahDaftarLapangan, { jenis: "satuan", nama: "jeriken" }, H.buka, kunciBaru(kb));
  id.jeriken = kb.langkah.jeriken.id;
  kb.langkah.orang_hari = await kirim(kb.P, tambahDaftarLapangan, { jenis: "satuan", nama: "orang-hari", tanda_hok: true }, H.buka, kunciBaru(kb));
  id.orang_hari = kb.langkah.orang_hari.id;

  id.alfa = await buatInduk(kb, "atur_usaha", S.bahan, { nama: "Pupuk Alfa", satuan_pakai_id: id.takar, kemasan_beli_id: id.karung, isi_per_kemasan: 40, batas_menipis: 30, stok_awal: 0, urutan: 1 });
  kb.langkah.beta = await kirim(
    kb.P,
    tambahDaftarLapangan,
    { jenis: "bahan", nama: "Cairan Beta", satuan_pakai_id: id.gelas, kemasan_beli_id: id.jeriken, isi_per_kemasan: 20, batas_menipis: 10, stok_awal: 15 },
    H.buka,
    kunciBaru(kb),
  );
  id.beta = kb.langkah.beta.id;
  id.delta = await buatInduk(kb, "atur_usaha", S.bahan, { nama: "Serbuk Delta", satuan_pakai_id: id.sendok, kemasan_beli_id: id.kaleng, isi_per_kemasan: null, batas_menipis: null, stok_awal: 0, urutan: 3 });

  id.garap = await buatInduk(kb, "atur_usaha", S.jenis_kegiatan, { nama: "Garap tanah", tanda_olah_lahan: true, sub_kategori_upah_id: id.subUpah, urutan: 1 });
  id.siram = await buatInduk(kb, "atur_usaha", S.jenis_kegiatan, { nama: "Siram tanaman", sub_kategori_upah_id: id.subUpah, urutan: 2 });

  // Fase (C1).
  for (const f of [
    { nama: "Tunas", hst_mulai: 0, tanda_panen: false },
    { nama: "Rimbun", hst_mulai: 20, tanda_panen: false },
    { nama: "Kuncup", hst_mulai: 40, tanda_panen: false },
    { nama: "Petik", hst_mulai: null, tanda_panen: true },
  ]) {
    const h = await kirim(kb.P, tambahFase, { siklus_id: id.s1, ...f }, H.buka, kunciBaru(kb));
    id[`fase:${f.nama}`] = h.id;
    kb.langkah[`fase:${f.nama}`] = h;
  }

  // Jenis kerja lewat entri penyunting umum "jenis-kerja" (slice AG): isian formulir → `uraiIsian` → Tambah.
  const jk = [
    { nama: "Tugal", cara_hok: "per_luas", hok_per_1000: null, tangki_per_orang_per_hok: null, tangki_per_1000: null },
    { nama: "Siram", cara_hok: "per_tangki", hok_per_1000: null, tangki_per_orang_per_hok: 8, tangki_per_1000: 4 },
    { nama: "Sebar", cara_hok: "per_luas", hok_per_1000: 0.5, tangki_per_orang_per_hok: null, tangki_per_1000: null },
    { nama: "Lihat", cara_hok: "tidak_dihitung", hok_per_1000: null, tangki_per_orang_per_hok: null, tangki_per_1000: null },
  ];
  for (const [i, j] of jk.entries()) id[`kerja:${j.nama}`] = await tambahLewatPenyunting(kb, "jenis-kerja", { ...j, urutan: i + 1, aktif: true });

  if (opsi.parameter) {
    kb.langkah.parameter = await kirim(
      kb.P,
      simpanParameterTanam,
      {
        siklus_id: id.s1,
        umur_panen_awal_hst: 56,
        umur_panen_akhir_hst: 63,
        produktivitas_acuan_ton_ha: 12,
        harga_jual_acuan_per_kg: rp(6000),
        harga_jual_proyeksi_per_kg: rp(5500),
        sensitivitas_produktivitas: "10; 12; 14",
        sensitivitas_harga: "5000; 6000",
      },
      H.buka,
      kunciBaru(kb),
    );
  }

  kb.langkah.ikut = await kirim(kb.P, aturLahanMusim, { siklus_id: id.s1, unit_ids: [id.A1, id.A2] }, H.buka, kunciBaru(kb));
  kb.langkah.tanam_A1 = await kirim(kb.G, catatTanam, { siklus_id: id.s1, unit_id: id.A1, tanggal_tanam: H.tanam_A1 }, H.tanam_A1, kunciBaru(kb));
  kb.langkah.tanam_A2 = await kirim(
    kb.G,
    catatTanam,
    { siklus_id: id.s1, unit_id: id.A2, tanggal_tanam: H.tanam_A2, ...(opsi.rambutA2 ? { tanggal_keluar_rambut: opsi.rambutA2 } : {}) },
    H.tanam_A2,
    kunciBaru(kb),
  );

  for (const b of TIMELINE_ALFA) {
    const h = await kirim(
      kb.P,
      simpanBarisTimeline,
      {
        siklus_id: id.s1,
        hst: b.hst,
        fase_id: b.fase ? id[`fase:${b.fase}`] : null,
        kegiatan: b.kegiatan,
        bahan_id: b.bahan ? id[b.bahan] : null,
        dosis_per_1000: b.dosis,
        satuan_dosis: b.satuan_dosis,
        tangki_per_1000: b.tangki,
        jenis_kerja_id: b.kerja ? id[`kerja:${b.kerja}`] : null,
      },
      H.buka,
      kunciBaru(kb),
    );
    id[b.r] = h.id;
    kb.langkah[b.r] = h;
  }

  if (opsi.entri !== false) await catatEntriAlfa(kb, H);
  return kb;
}

/** Entri E1..E5 (catatan-kosong §3.1). */
async function catatEntriAlfa(kb: KebunAgronomi, H: Record<keyof typeof TANGGAL_ALFA, Tanggal>) {
  const { id } = kb;
  // E1: Pengelola, A2, Garap tanah, 3 pekerja harian, selesai.
  kb.langkah.E1 = await kirim(
    kb.G,
    catatKegiatan,
    { tanggal: H.E1, unit_id: id.A2, jenis_kegiatan_id: id.garap, jumlah_pekerja: 3, pekerja_harian: true, status: "selesai" },
    H.E1,
    kunciBaru(kb),
  );
  // E2: Pemodal, Pupuk Kebun, Umum, s1, Pupuk Alfa 1 karung (kemasan) × 400.000.
  kb.langkah.E2 = await kirim(
    kb.P,
    catatBelanja,
    {
      tanggal: H.E2, sub_kategori_id: id.subPupuk, bahan_id: id.alfa, satuan_beli: "kemasan", kuantitas: 1, harga_satuan: rp(400_000), jumlah: rp(400_000),
      lingkup_unit: "umum", siklus_id: id.s1, status: "lunas", sumber_dana: "kas_pemodal",
    },
    H.E2,
    kunciBaru(kb),
  );
  // E3: Serbuk Delta 2 kaleng (kemasan, isi kosong → W-KEMASAN) × 50.000.
  kb.langkah.E3 = await kirim(
    kb.P,
    catatBelanja,
    {
      tanggal: H.E2, sub_kategori_id: id.subPupuk, bahan_id: id.delta, satuan_beli: "kemasan", kuantitas: 2, harga_satuan: rp(50_000), jumlah: rp(100_000),
      lingkup_unit: "umum", siklus_id: id.s1, status: "lunas", sumber_dana: "kas_pemodal",
    },
    H.E2,
    kunciBaru(kb),
  );
  // E4: Pengelola, A1, Siram tanaman, 2 pekerja harian porsi 1, selesai, Pupuk Alfa 12.
  kb.langkah.E4 = await kirim(
    kb.G,
    catatKegiatan,
    {
      tanggal: H.E4, unit_id: id.A1, jenis_kegiatan_id: id.siram, jumlah_pekerja: 2, pekerja_harian: true, porsi_hok: 1, status: "selesai",
      bahan: [{ bahan_id: id.alfa, jumlah: 12 }],
    },
    H.E4,
    kunciBaru(kb),
  );
  // E5: Pemodal, Upah Lapangan, lahan A1, s1, 2 orang-hari × 90.000.
  kb.langkah.E5 = await kirim(
    kb.P,
    catatBelanja,
    {
      tanggal: H.E4, sub_kategori_id: id.subUpah, satuan_id: id.orang_hari, kuantitas: 2, harga_satuan: rp(90_000), jumlah: rp(180_000),
      lingkup_unit: "unit", unit_id: id.A1, siklus_id: id.s1, status: "lunas", sumber_dana: "kas_pemodal",
    },
    H.E4,
    kunciBaru(kb),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Ekspor walkthrough (rancangan Tahap 5 §8.9 langkah 1-2, slice D)
// ---------------------------------------------------------------------------------------------------------------

/** DTO layar satu kebun bagi satu penonton pada `hariIni` (musim berjalan; kartu setiap lahan). */
async function layarKebun(kx: A.Konteks, hariIni: Tanggal, judul: string): Promise<string[]> {
  const hasil = await A.hitungUsaha(kx, { hariIni });
  const m = masukanTanaman(hasil);
  const p = penontonDari(kx);
  const b = bolehTanamanKx(kx);
  const opsi = await muatOpsiTimeline(kx, m, hariIni, null);
  const sidik = await muatSidikTimeline(kx, m, hariIni, null);
  const lahan = potongLahan(m, p, b, hariIni, null);
  const keluar = [
    ...bagian(`${judul} › Lahan`, lahan),
    ...hasil.data.unit.flatMap((u) => bagian(`${judul} › Kartu lahan ${u.kode}`, potongKartuLahan(m, p, b, hariIni, u.id, null))),
    ...bagian(`${judul} › Timeline`, potongTimeline(m, p, b, hariIni, null, { opsi, sidik })),
    ...bagian(`${judul} › Jadwal`, potongJadwal(m, p, b, hariIni)),
    ...bagian(`${judul} › Laporan › Kelayakan`, potongKelayakan(m, p, hariIni)),
    ...bagian(`${judul} › Dashboard › kartu Proyeksi`, potongKartuProyeksi(m, p, hariIni)),
    ...bagian(`${judul} › Pustaka`, potongPustaka(p, await muatPustaka(kx))),
    ...bagian(`${judul} › Hari ini`, potongHariIni(kx, hasil, hariIni, await muatHariIni(kx, hariIni))),
  ];
  if (kx.peran === "pemodal") {
    const l = potongLengkapi(p, hasil, await muatDashboard(kx, hariIni), { batasContoh: 5, modul: kx.usaha.modul });
    keluar.push(...bagian(`${judul} › Lengkapi data (kode dan banyak)`, l?.butir.map((x) => ({ kode: x.kode, banyak: x.banyak })) ?? null));
    keluar.push(...bagian(`${judul} › Laporan (indeks)`, potongIndeksLaporan(p, hasil, hariIni, kx.usaha.modul)));
    const musim = lahan.musim?.id;
    if (musim) keluar.push(...bagian(`${judul} › Timeline › lembar Susun pos (pratinjau, belum disimpan)`, await muatPratinjauSusun(kx, hasil, musim)));
  }
  return keluar;
}

const PERIKSA_AGRONOMI = [
  "## Daftar periksa (rancangan Tahap 5 §8.9 langkah 3)",
  "",
  "Preset HP (375×812), sebagai Pemodal, di kedua kebun (pilih kebun dari daftar kebun):",
  "- [ ] Lahan: kartu tiap lahan, Isi tanggal tanam, Ikutkan (Kebun Alfa: A3 belum ikut).",
  "- [ ] Kartu lahan; Timeline: Pakai templat (konfirmasi), Tambah baris, Geser, lembar Susun pos.",
  "- [ ] Jadwal: Catat mendarat di Catat kegiatan dengan isian terisi.",
  "- [ ] Pustaka; Laporan › Kelayakan (tabel 5 kolom tanpa gulir mendatar); halaman Pengaturan › Agronomi.",
  "- [ ] Pengaturan › Musim: Buka musim langkah 2; Hari ini: keluar rambut.",
  "",
  "Lalu preset desktop; lalu masuk sebagai Pengelola dengan setiap setelan cepat dan izin ubah timeline nyala/mati.",
  "Bandingkan angka layar dengan tabel di bawah; catat gesekan; kembalikan preset ke desktop.",
  "",
];

/**
 * Menulis `agronomi-<hariIni>.db` (Kebun Templat §8.2 dan Kebun Alfa §8.3, satu Pemodal dan satu Pengelola), folder
 * `berkas`, `agronomi-<hariIni>.md` (angka DTO yang diharapkan pada hariIni, tanpa sandi) dan `akun-agronomi.md`
 * (sandi acak) ke `folder` di luar repo. Kebun Alfa digeser agar "hariIni" skenario (2027-03-10) jatuh pada hariIni;
 * susun pos (E7) tidak dicatat: itu langkah walkthrough.
 */
export async function eksporAgronomi(folder: string, hariIni: Tanggal): Promise<string[]> {
  const tujuan = folderLuarRepo(folder);
  const berkasDb = path.join(tujuan, `agronomi-${hariIni}.db`);
  for (const akhiran of ["", "-wal", "-shm"]) fs.rmSync(berkasDb + akhiran, { force: true });
  const folderBerkas = path.join(tujuan, "berkas");
  fs.mkdirSync(folderBerkas, { recursive: true });
  const berkasAkun = path.join(tujuan, "akun-agronomi.md");
  const geser = selisihHari(TANGGAL_ALFA.hariIni, hariIni);
  const H = tanggalAlfa(geser);

  const { client, db } = await A.bukaDb("file:" + berkasDb.split(path.sep).join("/"));
  let isi: string[];
  let akun: { peran: string; pengenal: string; sandi: string }[];
  try {
    const templat = await siapkanKebunTemplat({ db });
    const alfa = await siapkanKebunAlfa({ parameter: true, geser, tempat: { db, pendahulu: templat } });
    const [n] = await db.select({ n: sql<number>`count(*)` }).from(S.usaha);
    if (Number(n.n) !== 2) throw new Error(`Basis data walkthrough berisi ${n.n} kebun, bukan 2.`);
    akun = await akunAcak(db, templat);
    await segarkan(templat);
    await segarkan(alfa);
    isi = [
      "# Kebun Templat (§8.2)",
      "",
      ...(await layarKebun(templat.P, hariIni, "Kebun Templat · Pemodal")),
      ...(await layarKebun(templat.G, hariIni, "Kebun Templat · Pengelola (setelan bawaan)")),
      "# Kebun Alfa (§8.3, digeser)",
      "",
      ...(await layarKebun(alfa.P, hariIni, "Kebun Alfa · Pemodal")),
      ...(await layarKebun(alfa.G, hariIni, "Kebun Alfa · Pengelola (setelan bawaan)")),
    ];
  } finally {
    // Pindahkan isi WAL ke berkas utama agar basis data walkthrough berdiri sendiri.
    await client.execute("PRAGMA wal_checkpoint(TRUNCATE)").catch(() => undefined);
    client.close();
  }

  const md = [
    `# Walkthrough Agronomi (Tahap 5), hariIni ${hariIni} (dibuat uji/alur/agronomi-jalan.test.ts)`,
    "",
    "Dua kebun sintetis dalam satu basis data, satu Pemodal dan satu Pengelola untuk keduanya:",
    `- Kebun Templat (rancangan §8.2): isi awal jagung manis, musim dibuka ${TANGGAL_TEMPLAT.buka}, L2 ditanam ${TANGGAL_TEMPLAT.tanam_L2}.`,
    "  Tanggal tidak digeser; angka §8.2 dihitung untuk 2026-12-02, jadi HST, jendela Jadwal, dan belanja di bawah",
    `  memakai hariIni ${hariIni} (bandingkan dengan tabel ini, bukan §8.2).`,
    `- Kebun Alfa (rancangan §8.3, tanpa isi awal): semua tanggal digeser ${geser} hari agar 2027-03-10 jatuh pada ${hariIni}:`,
    `  buka ${H.buka}, tanam A1 ${H.tanam_A1}, A2 ${H.tanam_A2}, entri E1 ${H.E1} … E5 ${H.E4}. Angka relatif HST §8.3`,
    "  (7 entri jadwal, belanja Alfa 80/28/52, PL-3 55, PL-5 46 hari) seharusnya sama; susun pos (E7) BELUM dicatat,",
    "  jadi rencana per lahan/PR-4 §8.3 baru berlaku sesudah Susun pos disimpan di walkthrough (pratinjau ada di bawah).",
    "",
    `- Basis data: \`${berkasDb}\`.`,
    `- Folder berkas (SAWALA_BERKAS_DIR): \`${folderBerkas}\`.`,
    `- Akun uji: \`${berkasAkun}\` (Pemodal dan Pengelola; sandi acak, jangan disalin).`,
    "- Server: konfigurasi `sawala-agronomi` di `.claude/launch.json` (port 3105). Koordinator menghapusnya sebelum commit.",
    `- Angka dihitung untuk hariIni = ${hariIni}. Bila walkthrough dijalankan pada hari lain, ekspor ulang:`,
    "  `SAWALA_ALUR_KELUAR=<folder ini> npx vitest run uji/alur/agronomi-jalan.test.ts`, lalu sesuaikan nama berkas di launch.json.",
    "",
    ...PERIKSA_AGRONOMI,
    ...isi,
  ].join("\n");
  const berkasMd = path.join(tujuan, `agronomi-${hariIni}.md`);
  fs.writeFileSync(berkasMd, md, "utf8");
  fs.writeFileSync(
    berkasAkun,
    ["# Akun uji walkthrough Agronomi (sandi acak; jangan disalin ke repo)", "", "| Akun | Pengenal | Sandi uji |", "|---|---|---|", ...akun.map((a) => `| ${a.peran} | ${a.pengenal} | ${a.sandi} |`), ""].join("\n"),
    "utf8",
  );
  return [berkasDb, berkasMd, berkasAkun];
}

// ---------------------------------------------------------------------------------------------------------------
// Ekspor walkthrough Tahap 6 "Siap dipakai bersama" (rancangan Tahap 6 §8.9 langkah 1; keputusan kritik §3; slice D)
// ---------------------------------------------------------------------------------------------------------------

/** Satu sandi uji acak (tidak pernah dicetak; hanya ditulis ke berkas akun di luar repo). */
const sandiAcak = () => `uji-${randomBytes(12).toString("base64url")}`;

/** Foto nota sintetis (JPEG minimal, magic bytes sah). */
const FOTO_NOTA = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);

/** Ringkasan seed walkthrough untuk pemanggil uji (tanpa sandi). */
export type HasilEksporBersama = {
  berkas: string[];
  terlewat_awal: number;
  terlewat_akhir: number;
  foto: string;
  usaha: number;
};

const PERIKSA_BERSAMA = [
  "## Daftar periksa (rancangan Tahap 6 §8.9 langkah 3; keputusan kritik W-6)",
  "",
  "Server: `sawala-bersama` (`npm run start:produksi -- -p 3106`, build D dengan SAWALA_URL=http://localhost:3106).",
  "Preset HP (375×812), lalu desktop:",
  "- [ ] Admin: /admin ringkasan situs, Undangan belum dipakai (Ganti tautan, Cabut), Cadangan terakhir; /admin/akun.",
  "- [ ] Pemodal Tiga: buka tautan undangan terbuka di berkas akun, daftar, kartu \"Akun siap\", buat kebun, langkah persiapan",
  "      sampai semua hijau, undang Pengelola.",
  "- [ ] Pengelola Dua (Kebun Dua): Hari ini menampilkan spanduk \"Pemodal masih menyiapkan kebun\" DI ATAS formulir;",
  "      sesudah Pemodal Dua membuat lahan dan membuka musim, spanduk hilang; catat satu hari.",
  "- [ ] Kebun Templat · Jadwal: Terlewat (#terlewat), Tidak dikerjakan + Batalkan, Catat dari Terlewat mendarat terisi,",
  "      chip Sudah dicatat/Direncanakan, rupiah belanja hanya untuk penonton N (ganti setelan cepat Pengelola).",
  "- [ ] Dashboard Pemodal: kartu Lini masa musim; Laporan › Anggaran kartu Per sub kategori dengan pemilih musim.",
  "- [ ] Cetak: jalankan `simulasi-cetak.js` (folder ini) di Laba, Bagi hasil, Kelayakan (1.030 px), Jadwal, Stok.",
  "- [ ] Konsol: NOL galat CSP di semua halaman di atas, juga satu URL acak (404) dan /sehat.",
  "- [ ] Foto nota belanja Pengelola (Buku › Transaksi) terbuka.",
  "",
];

/**
 * Menulis `bersama-<hariIni>.db`, folder `berkas` (foto nota), `bersama-<hariIni>.md` (angka harapan, tanpa sandi)
 * dan `akun-bersama.md` (admin, Pemodal, Pemodal Dua, Pengelola, Pengelola Dua dengan sandi acak, plus satu tautan
 * undangan Pemodal baru yang masih terbuka) ke `folder` di luar repo.
 *
 * Isi (hariIni = hari server, `tanggalWib()`):
 * - Kebun Templat (§8.2 Tahap 5) siap pakai: parameter diperiksa, dana operasional dikirim, susun pos (Urea 3.000/kg);
 *   Pengelola mencatat belanja NPK dari dana operasional DENGAN foto nota. Terlewat pada hariIni: pasangan pertama
 *   ditandai Tidak dikerjakan, yang kedua dicatat (tertaut), sisanya dibiarkan untuk walkthrough; entri jadwal pertama
 *   di jendela mendapat kegiatan rencana tertaut (chip Direncanakan).
 * - Pemodal Dua (dari undangan admin) dengan "Kebun Dua" kosong (langkah persiapan 1) dan Pengelola Dua.
 */
export async function eksporBersama(folder: string, hariIni: Tanggal): Promise<HasilEksporBersama> {
  const tujuan = folderLuarRepo(folder);
  const berkasDb = path.join(tujuan, `bersama-${hariIni}.db`);
  for (const akhiran of ["", "-wal", "-shm"]) fs.rmSync(berkasDb + akhiran, { force: true });
  const folderBerkas = path.join(tujuan, "berkas");
  fs.rmSync(folderBerkas, { recursive: true, force: true });
  fs.mkdirSync(folderBerkas, { recursive: true });
  const berkasAkun = path.join(tujuan, "akun-bersama.md");
  const berkasMd = path.join(tujuan, `bersama-${hariIni}.md`);
  const berkasLama = process.env.SAWALA_BERKAS_DIR;
  process.env.SAWALA_BERKAS_DIR = folderBerkas;

  const { client, db } = await A.bukaDb("file:" + berkasDb.split(path.sep).join("/"));
  const akun: { peran: string; pengenal: string; sandi: string }[] = [];
  let tautanTerbuka = "";
  let isi: string[] = [];
  let terlewat_awal = 0;
  let terlewat_akhir = 0;
  let foto = "";
  let usaha = 0;
  try {
    const kb = await siapkanKebunTemplat({ db });
    const { id } = kb;
    const admin = kb.k.admin;

    // Kebun Templat siap pakai (kartu persiapan tertutup): dana operasional, parameter diperiksa.
    await kirim(kb.P, kirimDana, { tanggal: TANGGAL_TEMPLAT.buka, jumlah: rp(2_000_000), uraian: "Kiriman awal musim" }, TANGGAL_TEMPLAT.buka, kunciBaru(kb));
    const g = kb.P.pengaturan;
    await A.ubahPengaturanUsaha(
      kb.P,
      {
        upah_per_hok: g.upah_per_hok,
        porsi_pengelola: g.porsi_pengelola,
        potong_biaya_umum: g.potong_biaya_umum,
        potong_penyusutan: g.potong_penyusutan,
        perlakuan_rugi: g.perlakuan_rugi,
        jatah_pribadi_per_minggu: g.jatah_pribadi_per_minggu,
        siklus_per_tahun: g.siklus_per_tahun,
        masa_manfaat_persiapan_milik_tahun: g.masa_manfaat_persiapan_milik_tahun,
        siklus_berjalan_id: g.siklus_berjalan_id,
      },
      { parameterDiperiksa: true },
    );
    await segarkan(kb);

    // Susun pos dari timeline (Urea 3.000/kg; lainnya tanpa harga) → belanja rupiah untuk N dan kartu sub × musim.
    const pra = (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni }), id.s1))!;
    const pilih = (k: string, o: Record<string, NilaiIsian> = {}) => ({ bahan_id: id[k], pilih: true, sub_kategori_id: id.subPupuk, ...o });
    await kirim(
      kb.P,
      susunAnggaranDariTimeline,
      { siklus_id: id.s1, sidik: pra.sidik, pilihan: [pilih("urea", { harga_satuan: rp(3000) }), pilih("npk"), pilih("sp36"), pilih("kcl"), pilih("kandang")] },
      hariIni,
      kunciBaru(kb),
    );

    // Pengelola: belanja NPK 25 kg × 12.000 dari dana operasional, dengan foto nota (dibuka di latihan pulih).
    const kemarin = tambahHari(hariIni, -1);
    const belanja = await kirim(
      kb.G,
      catatBelanja,
      {
        tanggal: kemarin,
        sub_kategori_id: id.subPupuk,
        bahan_id: id.npk,
        satuan_beli: "pakai",
        kuantitas: 25,
        harga_satuan: rp(12_000),
        jumlah: rp(300_000),
        lingkup_unit: "umum",
        siklus_id: id.s1,
        status: "lunas",
        sumber_dana: "dana_operasional",
        dibayar_ke: "Toko Tani Contoh",
      },
      kemarin,
      kunciBaru(kb),
      [new Blob([FOTO_NOTA], { type: "image/jpeg" })],
    );
    const [lamp] = await db.select({ berkas: S.lampiran.berkas }).from(S.lampiran).where(eq(S.lampiran.usaha_id, kb.k.usaha));
    if (!lamp) throw new Error(`Foto nota belanja ${belanja.id} tidak tersimpan.`);
    foto = path.join(folderBerkas, ...lamp.berkas.split("/"));
    if (!fs.existsSync(foto)) throw new Error("Berkas foto nota tidak ada di folder berkas walkthrough.");

    // Terlewat dan chip pada hariIni server.
    const j0 = (await A.hitungUsaha(kb.P, { hariIni })).modul as { jadwal: { terlewat: { timeline_id: string; unit_id: string; tanggal: string }[]; jadwal: { timeline_id: string; unit_id: string; tanggal: string }[] } };
    terlewat_awal = j0.jadwal.terlewat.length;
    const [t1, t2] = j0.jadwal.terlewat;
    if (t1) await abaikanJadwalPerintah(kb, kb.G, { siklus_id: id.s1, timeline_id: t1.timeline_id, unit_id: t1.unit_id, alasan: "Hujan" }, hariIni);
    if (t2) await catatKegiatanTertaut(kb, kb.G, { tanggal: t2.tanggal, unit_id: t2.unit_id, status: "selesai", uraian: "Dikerjakan, dicatat terlambat" }, t2.timeline_id, hariIni);
    const e1 = j0.jadwal.jadwal[0];
    if (e1) await catatKegiatanTertaut(kb, kb.G, { tanggal: e1.tanggal, unit_id: e1.unit_id, status: "rencana" }, e1.timeline_id, hariIni);
    terlewat_akhir = ((await A.hitungUsaha(kb.P, { hariIni })).modul as typeof j0).jadwal.terlewat.length;

    // Pemodal Dua lewat undangan admin, Kebun Dua kosong (langkah 1), Pengelola Dua.
    const und2 = await A.buatUndanganPemodalBaru(db, admin, "Pemodal Dua");
    const sandiP2 = sandiAcak();
    const sesiP2 = await A.terimaUndanganAkunBaru(db, und2.token, { nama: "Pemodal Dua", pengenal: "pemodal.dua@contoh.test", sandi: sandiP2 });
    const P2 = (await A.penggunaDariToken(db, sesiP2.token))!;
    const dua = await A.buatUsahaLengkap(db, P2, { nama: "Kebun Dua", modul: "tanaman", isi_awal: null });
    const kxP2 = await A.konteksUsaha(db, P2, dua.usaha_id);
    const undG2 = await A.buatUndanganAnggota(kxP2, { peran: "pengelola", nama_usulan: "Pengelola Dua" });
    const sandiG2 = sandiAcak();
    const sesiG2 = await A.terimaUndanganAkunBaru(db, undG2.token, { nama: "Pengelola Dua", pengenal: "pengelola.dua@contoh.test", sandi: sandiG2 });
    const G2 = (await A.penggunaDariToken(db, sesiG2.token))!;
    const kxG2 = await A.konteksUsaha(db, G2, dua.usaha_id);
    await A.keluar(db, sesiP2.token);
    await A.keluar(db, sesiG2.token);

    // Sandi acak semua akun (admin lewat tautan atur ulang CLI, seperti "admin lupa sandi").
    const sandiAdmin = sandiAcak();
    await A.aturUlangSandi(db, (await A.buatTautanAturUlangAdmin(db, null, admin.id)).token, sandiAdmin);
    akun.push({ peran: "Admin situs", pengenal: admin.pengenal_masuk, sandi: sandiAdmin });
    akun.push(...(await akunAcak(db, kb)).map((a) => ({ ...a, peran: `${a.peran} (Kebun Templat)` })));
    akun.push({ peran: "Pemodal Dua (Kebun Dua)", pengenal: P2.pengenal_masuk, sandi: sandiP2 });
    akun.push({ peran: "Pengelola Dua (Kebun Dua)", pengenal: G2.pengenal_masuk, sandi: sandiG2 });

    // Tautan undangan Pemodal baru yang masih terbuka (langkah walkthrough "Pemodal Tiga mendaftar").
    const und3 = await A.buatUndanganPemodalBaru(db, admin, "Pemodal Tiga");
    tautanTerbuka = `http://localhost:3106/undangan/${und3.token}`;

    const [n] = await db.select({ n: sql<number>`count(*)` }).from(S.usaha);
    usaha = Number(n.n);
    if (usaha !== 2) throw new Error(`Basis data walkthrough berisi ${usaha} kebun, bukan 2.`);

    await segarkan(kb);
    const pengelolaOps = { ...kb.G, pengaturan: { ...kb.G.pengaturan, lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false } };
    const hasilP = await A.hitungUsaha(kb.P, { hariIni });
    const mP = masukanTanaman(hasilP);
    const mOps = masukanTanaman(await A.hitungUsaha(pengelolaOps, { hariIni }));
    isi = [
      "# Kebun Templat (siap pakai)",
      "",
      `Terlewat pada ${hariIni}: ${terlewat_awal} pasangan sebelum seed; sesudah 1 ditandai Tidak dikerjakan dan 1 dicatat: ${terlewat_akhir}.`,
      "Hari ini tidak ada entri jadwal (HST tidak jatuh pada baris timeline), jadi baris Perlu perhatian TL-KURANG-HARI-INI",
      "tidak muncul hari ini; itu diuji di uji/alur/agronomi-tunda.test.ts (2026-12-16).",
      "",
      ...bagian("Kebun Templat · Pemodal › Jadwal", potongJadwal(mP, penontonDari(kb.P), bolehTanamanKx(kb.P), hariIni)),
      ...bagian("Kebun Templat · Pengelola Operasional saja › Jadwal (rupiah null)", potongJadwal(mOps, penontonDari(pengelolaOps), bolehTanamanKx(pengelolaOps), hariIni)),
      ...bagian("Kebun Templat · Pemodal › Dashboard › Lini masa", potongLiniMasa(mP, penontonDari(kb.P), bolehTanamanKx(kb.P), hariIni)),
      ...bagian("Kebun Templat · Pemodal › Laporan › Anggaran (Musim Hujan)", potongLaporanAnggaran(penontonDari(kb.P), hasilP, { musim: id.s1 })),
      ...bagian("Kebun Templat · Pengelola › Hari ini", potongHariIni(kb.G, await A.hitungUsaha(kb.G, { hariIni }), hariIni, await muatHariIni(kb.G, hariIni))),
      "# Kebun Dua (kosong, langkah persiapan 1)",
      "",
      ...bagian("Kebun Dua · Pengelola Dua › Hari ini (kebun_siap)", { kebun_siap: (await potongHariIni(kxG2, await A.hitungUsaha(kxG2, { hariIni }), hariIni, await muatHariIni(kxG2, hariIni))).kebun_siap }),
      ...bagian("Kebun Dua · Pemodal Dua › Peringatan isi awal saat dibuat", dua.peringatan),
    ];
  } finally {
    await client.execute("PRAGMA wal_checkpoint(TRUNCATE)").catch(() => undefined);
    client.close();
    if (berkasLama === undefined) delete process.env.SAWALA_BERKAS_DIR;
    else process.env.SAWALA_BERKAS_DIR = berkasLama;
  }

  const md = [
    `# Walkthrough Tahap 6 "Siap dipakai bersama", hariIni ${hariIni} (dibuat uji/alur/bersama-jalan.test.ts)`,
    "",
    `- Basis data: \`${berkasDb}\`.`,
    `- Folder berkas (SAWALA_BERKAS_DIR): \`${folderBerkas}\` (satu foto nota).`,
    `- Akun uji dan tautan undangan terbuka: \`${berkasAkun}\` (sandi acak; jangan disalin ke repo).`,
    "- Angka dihitung untuk hariIni di atas. Hari lain: ekspor ulang dengan",
    "  `SAWALA_ALUR_KELUAR=<folder ini> npx vitest run uji/alur/bersama-jalan.test.ts` lalu sesuaikan launch.json.",
    "",
    ...PERIKSA_BERSAMA,
    ...isi,
  ].join("\n");
  fs.writeFileSync(berkasMd, md, "utf8");
  fs.writeFileSync(
    berkasAkun,
    [
      "# Akun uji walkthrough Tahap 6 (sandi acak; jangan disalin ke repo)",
      "",
      "| Akun | Pengenal | Sandi uji |",
      "|---|---|---|",
      ...akun.map((a) => `| ${a.peran} | ${a.pengenal} | ${a.sandi} |`),
      "",
      "Tautan undangan Pemodal baru yang masih terbuka (Pemodal Tiga, berlaku 7 hari, sekali pakai):",
      "",
      tautanTerbuka,
      "",
    ].join("\n"),
    "utf8",
  );
  return { berkas: [berkasDb, berkasMd, berkasAkun], terlewat_awal, terlewat_akhir, foto, usaha };
}
