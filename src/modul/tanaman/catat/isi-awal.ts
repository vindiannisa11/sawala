/**
 * Isi awal agronomi Modul Tanaman (rancangan Tahap 5 §4.2 `pasangIsiAwalAgronomi`, D-15, D-26; kritik bocor S-10).
 *
 * Satu penyalin (`salinAgronomi`) dipakai dua jalur, sehingga keduanya tidak pernah berbeda:
 * 1. Kait `Modul.salinIsiAwal` saat kebun dibuat dari isi awal (`buatUsaha`, transaksi yang sama, konteks Pemodal);
 * 2. Perintah `pasangIsiAwalAgronomi` untuk kebun yang sudah ada (Pengaturan › Agronomi › Templat timeline).
 *
 * Penyalin idempoten tanpa indeks unik: semua pemeriksaan "sudah ada, lewati" berjalan pada konteks yang diberikan.
 * Perintah memanggilnya di dalam `A.sekaliKirim` (pada `tkx`; tulisan bergiliran, `kirim.ts`), sehingga dua kiriman
 * dengan kunci berbeda (dua tab) tetap menghasilkan satu set:
 * - templat dilewati bila kebun sudah punya templat hidup dengan `kode_asal` yang sama (termasuk yang diarsipkan);
 *   templat isi awal bertanda `diarsipkan` disalin dalam keadaan diarsipkan (rancangan Tahap 6 D-32);
 * - jenis kerja dan pustaka dilewati bila nama/judulnya sudah ada (tanpa membedakan huruf besar, spasi dirapikan);
 *   jenis kerja yang sudah ada tetap dipakai baris templat.
 * Bahan dicocokkan dengan nama bahan kebun (data isi awal dengan data pengguna, tidak pernah nama di kode). Bahan yang
 * tidak ada: baris tetap dibuat tanpa bahan dan tanpa dosis (baris berdosis wajib berbahan), nama bahan dan dosis isi
 * awal ditulis di cara aplikasi, dan peringatan `W-ISI-AWAL-BAHAN` dikembalikan.
 *
 * Berkas ini tidak memuat satu pun nama bahan, fase, atau jenis kerja; semuanya datang dari `../templat/`.
 * Tidak mengimpor `../index.ts` (kait di `../layar/isi-awal.ts` diimpor oleh `../index.ts`): pilihan isi awal dicari
 * lewat daftar modul terdaftar (`ambilModul`).
 */
import { z } from "zod";
import * as A from "../../../inti/akses";
import { ambilModul } from "../../../inti/kontrak/modul";
import { bahan } from "../../../inti/skema";
import type { HasilCatat, OpsiCatat, Peringatan } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod, zTeksWajib } from "../../../inti/catat/bersama/form";
import { formatAngka } from "../../../inti/angka";
import { jenis_kerja, pustaka, templat_fase, templat_timeline, templat_timeline_baris } from "../skema";
import type { IsiAwalTanaman, TemplatIsiAwal } from "../templat/jenis";
import { namaSalinan } from "./teks-timeline";

const TINDAKAN: A.Tindakan = "atur_usaha";
/** Jenis kiriman perintah ini di buku kiriman_klien (Tahap 4 kritik bocor S-7: satu jenis per perintah). */
export const JENIS_ISI_AWAL_AGRONOMI = "isi_awal_agronomi";

export const SkemaIsiAwalAgronomi = z.object({ kode: zTeksWajib("Isi awal", 60) }).strict();
export type IsianIsiAwalAgronomi = z.infer<typeof SkemaIsiAwalAgronomi>;

export const PESAN_ISI_AWAL_TIDAK_DIKENAL = "Isi awal tidak dikenal untuk jenis usaha kebun ini.";
export const PESAN_ISI_AWAL_TANPA_AGRONOMI = "Isi awal ini tidak memuat templat, jenis kerja, atau pustaka.";

/** Peringatan bahan isi awal yang tidak ada di daftar bahan kebun (rancangan §4.2). */
export function peringatanBahanIsiAwal(nama: readonly string[]): string {
  return `Bahan berikut belum ada di daftar bahan: ${nama.join(", ")}. Baris tetap dibuat tanpa bahan.`;
}
export const PERINGATAN_ISI_AWAL_ADA = "Isi awal ini sudah terpasang di kebun ini. Tidak ada yang ditambahkan.";

/** Nama templat isi awal sudah dipakai templat lain kebun ini (nama templat unik per kebun). */
export function peringatanNamaTemplatIsiAwal(asal: string, jadi: string): string {
  return `Templat bernama ${asal} sudah ada. Templat isi awal disimpan sebagai ${jadi}.`;
}

/** Nama yang belum dipakai: nama asal, lalu "{nama} (salinan)", lalu "{nama} (salinan 2)", dan seterusnya. */
export function namaTemplatUnik(nama: string, terpakai: ReadonlySet<string>): string {
  if (!terpakai.has(bakuNamaIsiAwal(nama))) return nama;
  for (let i = 1; ; i++) {
    const calon = i === 1 ? namaSalinan(nama) : `${nama} (salinan ${i})`;
    if (!terpakai.has(bakuNamaIsiAwal(calon))) return calon;
  }
}

/**
 * Catatan di cara aplikasi baris yang bahannya tidak ditemukan, agar pengguna tahu bahan dan dosis yang dimaksud. Dosis
 * dipindah ke catatan ini (kolom dosis dikosongkan), karena baris berdosis wajib berbahan (aturan baris timeline §4.2).
 */
function caraTanpaBahan(namaBahan: string, dosis: number | null, satuanUkuran: string, cara: string | null): string {
  const awal = dosis === null ? `Bahan isi awal: ${namaBahan}.` : `Bahan isi awal: ${namaBahan}, dosis ${formatAngka(dosis, 3)} per 1.000 ${satuanUkuran}.`;
  return cara ? `${awal} ${cara}` : awal;
}

const rapi = (s: string) => s.trim().replace(/\s+/g, " ");
/** Perbandingan nama baku (data dengan data): tanpa membedakan huruf besar, spasi dirapikan. */
export const bakuNamaIsiAwal = (s: string) => rapi(s).toLocaleLowerCase("id-ID");

/** Pemeriksa bentuk luar isi awal modul (`PilihanIsiAwal.modul` bertipe unknown di kontrak inti). */
export function apakahIsiAwalTanaman(x: unknown): x is IsiAwalTanaman {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return Array.isArray(o.jenis_kerja) && Array.isArray(o.templat) && Array.isArray(o.pustaka);
}

/** Pilihan isi awal milik modul `kodeModul` yang membawa isi agronomi (untuk layar: tombol "Tambahkan isi awal"). */
export function daftarIsiAwalAgronomi(kodeModul: string): { kode: string; nama: string; kode_asal: string[] }[] {
  const m = ambilModul(kodeModul);
  if (!m) return [];
  return m.isiAwal
    .filter((p) => apakahIsiAwalTanaman(p.modul))
    .map((p) => ({ kode: p.kode, nama: p.nama, kode_asal: (p.modul as IsiAwalTanaman).templat.map((t) => t.kode_asal) }));
}

/** Isi agronomi pilihan `kode` milik modul kebun ini, atau GalatData. */
function cariIsiAwal(kx: A.Konteks, kode: string): IsiAwalTanaman {
  const p = ambilModul(kx.usaha.modul)?.isiAwal.find((i) => i.kode === kode);
  if (!p) throw new A.GalatData(PESAN_ISI_AWAL_TIDAK_DIKENAL);
  if (!apakahIsiAwalTanaman(p.modul)) throw new A.GalatData(PESAN_ISI_AWAL_TANPA_AGRONOMI);
  return p.modul;
}

// ---------------------------------------------------------------------------
// Rencana (murni): apa yang akan dibuat dan bahan mana yang tidak cocok
// ---------------------------------------------------------------------------

export type KeadaanKebunIsiAwal = {
  bahan: readonly { id: string; nama: string; aktif: boolean }[];
  jenis_kerja: readonly { id: string; nama: string; urutan?: number }[];
  templat: readonly { kode_asal: string | null; nama: string }[];
  pustaka: readonly { judul: string }[];
};

export type RencanaIsiAwal = {
  jenis_kerja_baru: string[];
  templat_baru: TemplatIsiAwal[];
  pustaka_baru: string[];
  /** Nama bahan isi awal (pada templat yang akan dibuat) yang tidak ada di daftar bahan kebun, urut kemunculan. */
  bahan_tak_cocok: string[];
  /** nama baku → id bahan kebun (bahan aktif didahulukan bila ada nama kembar). */
  peta_bahan: ReadonlyMap<string, string>;
};

/** Rencana penyalinan atas keadaan kebun. Murni; dipakai penyalin dan pratinjau layar. */
export function rencanaIsiAwal(isi: IsiAwalTanaman, ada: KeadaanKebunIsiAwal): RencanaIsiAwal {
  const peta_bahan = new Map<string, string>();
  for (const b of [...ada.bahan].sort((x, y) => Number(y.aktif) - Number(x.aktif))) {
    const k = bakuNamaIsiAwal(b.nama);
    if (!peta_bahan.has(k)) peta_bahan.set(k, b.id);
  }
  const jkAda = new Set(ada.jenis_kerja.map((j) => bakuNamaIsiAwal(j.nama)));
  const jenis_kerja_baru: string[] = [];
  for (const j of isi.jenis_kerja) {
    const k = bakuNamaIsiAwal(j.nama);
    if (jkAda.has(k)) continue;
    jkAda.add(k);
    jenis_kerja_baru.push(j.nama);
  }
  periksaKodeAsal(isi);
  const kodeAda = new Set(ada.templat.map((t) => t.kode_asal).filter((k): k is string => !!k));
  const templat_baru = isi.templat.filter((t) => !kodeAda.has(t.kode_asal));
  const pustakaAda = new Set(ada.pustaka.map((p) => bakuNamaIsiAwal(p.judul)));
  const pustaka_baru: string[] = [];
  for (const p of isi.pustaka) {
    const k = bakuNamaIsiAwal(p.judul);
    if (pustakaAda.has(k)) continue;
    pustakaAda.add(k);
    pustaka_baru.push(p.judul);
  }
  const tak = new Set<string>();
  for (const t of templat_baru) for (const r of t.baris) if (r.bahan && !peta_bahan.has(bakuNamaIsiAwal(r.bahan))) tak.add(r.bahan);
  return { jenis_kerja_baru, templat_baru, pustaka_baru, bahan_tak_cocok: [...tak], peta_bahan };
}

/**
 * `kode_asal` kembar di satu isi awal (rancangan Tahap 6 D-32): templat kedua tidak akan pernah tersalin dan tawaran
 * "Tambahkan isi awal" tidak bisa menilainya. Galat pemrograman, bukan galat pengguna.
 */
function periksaKodeAsal(isi: IsiAwalTanaman) {
  const kode = new Set<string>();
  for (const t of isi.templat) {
    if (kode.has(t.kode_asal)) throw new Error(`Isi awal rusak: kode asal ${t.kode_asal} dipakai lebih dari satu templat`);
    kode.add(t.kode_asal);
  }
}

/** Isi awal rusak (rujukan nama di dalam isi awal sendiri tidak cocok): galat pemrograman, bukan galat pengguna. */
function periksaRujukanTemplat(t: TemplatIsiAwal, jenisKerja: ReadonlySet<string>) {
  const fase = new Set(t.fase.map((f) => bakuNamaIsiAwal(f.nama)));
  for (const r of t.baris) {
    if (r.fase && !fase.has(bakuNamaIsiAwal(r.fase))) throw new Error(`Isi awal rusak: fase ${r.fase} tidak ada di templat ${t.nama}`);
    if (r.jenis_kerja && !jenisKerja.has(bakuNamaIsiAwal(r.jenis_kerja))) {
      throw new Error(`Isi awal rusak: jenis kerja ${r.jenis_kerja} tidak ada di isi awal`);
    }
  }
}

// ---------------------------------------------------------------------------
// Penyalin
// ---------------------------------------------------------------------------

export type HasilSalinAgronomi = {
  templat_id: string | null;
  banyak: { jenis_kerja: number; templat: number; fase: number; baris: number; pustaka: number };
  peringatan: Peringatan[];
};

async function keadaanKebun(kx: A.Konteks): Promise<KeadaanKebunIsiAwal> {
  return {
    bahan: await A.daftar(kx, bahan),
    jenis_kerja: await A.daftar(kx, jenis_kerja),
    templat: await A.daftar(kx, templat_timeline),
    pustaka: await A.daftar(kx, pustaka),
  };
}

/**
 * Menyalin isi agronomi ke kebun konteks. Semua baca dan tulis memakai `kx` saja (di perintah: `tkx`). Menulis lewat
 * `A.buat(kx, "atur_usaha", …)`, sehingga riwayat tercatat dan peta tindakan tabel modul (D-6) berlaku.
 */
export async function salinAgronomi(kx: A.Konteks, isi: IsiAwalTanaman): Promise<HasilSalinAgronomi> {
  A.wajibBoleh(kx, TINDAKAN);
  const ada = await keadaanKebun(kx);
  const rencana = rencanaIsiAwal(isi, ada);
  const banyak = { jenis_kerja: 0, templat: 0, fase: 0, baris: 0, pustaka: 0 };

  // Jenis kerja: yang sudah ada dipakai ulang (menurut nama), yang belum dibuat di akhir urutan.
  const petaJk = new Map<string, string>();
  for (const j of ada.jenis_kerja) if (!petaJk.has(bakuNamaIsiAwal(j.nama))) petaJk.set(bakuNamaIsiAwal(j.nama), j.id);
  let urutanJk = Math.max(-1, ...ada.jenis_kerja.map((j) => j.urutan ?? 0)) + 1;
  const baruJk = new Set(rencana.jenis_kerja_baru.map(bakuNamaIsiAwal));
  for (const j of isi.jenis_kerja) {
    const k = bakuNamaIsiAwal(j.nama);
    if (!baruJk.has(k) || petaJk.has(k)) continue;
    const b = await A.buat(kx, TINDAKAN, jenis_kerja, {
      nama: rapi(j.nama),
      cara_hok: j.cara_hok,
      tangki_per_orang_per_hok: j.tangki_per_orang_per_hok,
      tangki_per_1000: j.tangki_per_1000,
      hok_per_1000: j.hok_per_1000,
      urutan: urutanJk++,
    });
    petaJk.set(k, b.id);
    banyak.jenis_kerja++;
  }
  const namaJkIsiAwal = new Set(isi.jenis_kerja.map((j) => bakuNamaIsiAwal(j.nama)));

  // Templat (+ fase, parameter, baris), hanya yang kode_asal-nya belum ada. Nama templat unik per kebun (aturan yang
  // sama dengan perintah templat, termasuk templat yang diarsipkan): bila sudah dipakai, nama turunan + peringatan.
  const satuanUkuran = ambilModul(kx.usaha.modul)?.istilah.satuan_ukuran ?? "";
  const namaTerpakai = new Set(ada.templat.map((t) => bakuNamaIsiAwal(t.nama)));
  const namaDiganti: { asal: string; jadi: string }[] = [];
  let templat_id: string | null = null;
  for (const t of rencana.templat_baru) {
    periksaRujukanTemplat(t, namaJkIsiAwal);
    const nama = namaTemplatUnik(rapi(t.nama), namaTerpakai);
    namaTerpakai.add(bakuNamaIsiAwal(nama));
    if (nama !== rapi(t.nama)) namaDiganti.push({ asal: rapi(t.nama), jadi: nama });
    const tpl = await A.buat(kx, TINDAKAN, templat_timeline, {
      nama,
      komoditas: t.komoditas,
      keterangan: t.keterangan,
      kode_asal: t.kode_asal,
      // Templat arsip (D-32): tersalin, tetapi tidak tampil di Pakai templat sampai dipulihkan pengguna.
      diarsipkan: !!t.diarsipkan,
      ...t.parameter,
    });
    templat_id ??= tpl.id;
    banyak.templat++;
    for (const [i, f] of t.fase.entries()) {
      await A.buat(kx, TINDAKAN, templat_fase, {
        templat_id: tpl.id,
        nama: f.nama,
        hst_mulai: f.hst_mulai,
        tanda_panen: !!f.tanda_panen,
        tanda_rambut: !!f.tanda_rambut,
        urutan: i,
      });
      banyak.fase++;
    }
    for (const [i, r] of t.baris.entries()) {
      const bahan_id = r.bahan ? (rencana.peta_bahan.get(bakuNamaIsiAwal(r.bahan)) ?? null) : null;
      const tanpaBahan = !!r.bahan && !bahan_id;
      await A.buat(kx, TINDAKAN, templat_timeline_baris, {
        templat_id: tpl.id,
        urutan: i,
        hst: r.hst,
        fase_nama: r.fase,
        kegiatan: r.kegiatan,
        bahan_id,
        dosis_per_1000: tanpaBahan ? null : r.dosis_per_1000,
        // Satuan kemasan hanya bermakna dengan bahan (TL-7); tanpa bahan kembali ke satuan pakai.
        satuan_dosis: bahan_id ? (r.satuan_dosis ?? "pakai") : "pakai",
        tangki_per_1000: null,
        jenis_kerja_id: r.jenis_kerja ? petaJk.get(bakuNamaIsiAwal(r.jenis_kerja))! : null,
        cara_aplikasi: tanpaBahan ? caraTanpaBahan(r.bahan!, r.dosis_per_1000, satuanUkuran, r.cara_aplikasi) : r.cara_aplikasi,
        sumber: r.sumber ?? null,
      });
      banyak.baris++;
    }
  }

  // Pustaka, dilewati menurut judul.
  const baruPustaka = new Set(rencana.pustaka_baru.map(bakuNamaIsiAwal));
  for (const p of isi.pustaka) {
    const k = bakuNamaIsiAwal(p.judul);
    if (!baruPustaka.has(k)) continue;
    baruPustaka.delete(k);
    await A.buat(kx, TINDAKAN, pustaka, { judul: p.judul, isi: p.isi, sumber: p.sumber });
    banyak.pustaka++;
  }

  const peringatan: Peringatan[] = [];
  if (rencana.bahan_tak_cocok.length) peringatan.push({ kode: "W-ISI-AWAL-BAHAN", pesan: peringatanBahanIsiAwal(rencana.bahan_tak_cocok) });
  for (const x of namaDiganti) peringatan.push({ kode: "W-ISI-AWAL-NAMA", pesan: peringatanNamaTemplatIsiAwal(x.asal, x.jadi) });
  if (banyak.jenis_kerja + banyak.templat + banyak.pustaka === 0) peringatan.push({ kode: "W-ISI-AWAL-ADA", pesan: PERINGATAN_ISI_AWAL_ADA });
  return { templat_id, banyak, peringatan };
}

// ---------------------------------------------------------------------------
// Pratinjau (layar Templat timeline, Pemodal) dan perintah
// ---------------------------------------------------------------------------

export type PratinjauIsiAwalAgronomi = {
  kode: string;
  sudah_terpasang: boolean;
  jenis_kerja_baru: number;
  templat_baru: number;
  baris_baru: number;
  pustaka_baru: number;
  bahan_tak_cocok: string[];
};

/**
 * Pratinjau "Tambahkan isi awal" (kritik ux S-7): apa yang akan ditambahkan dan bahan mana yang tidak cocok. Hanya
 * untuk pelaku yang boleh mengatur usaha; selain itu null. Kode yang tidak dikenal → null.
 */
export async function pratinjauIsiAwalAgronomi(kx: A.Konteks, kode: string): Promise<PratinjauIsiAwalAgronomi | null> {
  if (!A.bolehKx(kx, TINDAKAN)) return null;
  const p = ambilModul(kx.usaha.modul)?.isiAwal.find((i) => i.kode === kode);
  if (!p || !apakahIsiAwalTanaman(p.modul)) return null;
  return pratinjauIsiAwalDari(kx, kode, p.modul);
}

/**
 * Pratinjau atas isi agronomi yang sudah ditemukan (dipakai `pratinjauIsiAwalAgronomi`; uji memakainya dengan isi awal
 * khusus uji, tanpa mengubah daftar modul). Hanya untuk pelaku yang boleh mengatur usaha; selain itu null.
 *
 * `sudah_terpasang` hanya menurut `kode_asal` templat (rancangan Tahap 6 D-32 dengan kritik ux S-4): tawaran "Tambahkan
 * isi awal" muncul selama ada templat isi awal yang `kode_asal`-nya belum ada di kebun (termasuk templat arsip). Judul
 * pustaka TIDAK ikut menentukan, karena pustaka tidak punya kode asal: Pemodal yang mengganti judul atau menghapus
 * halaman bawaan tidak boleh terus ditawari. Pustaka yang judulnya belum ada tetap ikut ditambahkan saat tawaran dipakai.
 */
export async function pratinjauIsiAwalDari(kx: A.Konteks, kode: string, isi: IsiAwalTanaman): Promise<PratinjauIsiAwalAgronomi | null> {
  if (!A.bolehKx(kx, TINDAKAN)) return null;
  const r = rencanaIsiAwal(isi, await keadaanKebun(kx));
  return {
    kode,
    sudah_terpasang: r.templat_baru.length === 0,
    jenis_kerja_baru: r.jenis_kerja_baru.length,
    templat_baru: r.templat_baru.length,
    baris_baru: r.templat_baru.reduce((n, t) => n + t.baris.length, 0),
    pustaka_baru: r.pustaka_baru.length,
    bahan_tak_cocok: r.bahan_tak_cocok,
  };
}

export type HasilIsiAwalAgronomi = HasilCatat & { banyak: HasilSalinAgronomi["banyak"] };

function hasilDari(ids: A.IdKiriman, ulang: boolean, peringatan: Peringatan[]): HasilIsiAwalAgronomi {
  const angka = (k: string) => Number(ids[k] ?? 0) || 0;
  return {
    id: ids.templat ?? "",
    ids: ids.templat ? { templat: ids.templat } : {},
    ulang,
    peringatan,
    banyak: { jenis_kerja: angka("n_jenis_kerja"), templat: angka("n_templat"), fase: angka("n_fase"), baris: angka("n_baris"), pustaka: angka("n_pustaka") },
  };
}

/**
 * Tambahkan isi awal agronomi ke kebun yang sudah ada. Isian `{kode}` = kode pilihan isi awal modul kebun ini
 * (misalnya kode isi awal yang dipakai saat kebun dibuat). Hanya Pemodal (`atur_usaha`). Idempoten: kiriman ulang dengan
 * kunci yang sama mengembalikan hasil pertama (`ulang: true`); kiriman baru sesudah terpasang tidak menulis apa pun dan
 * mengembalikan peringatan `W-ISI-AWAL-ADA`.
 */
export async function pasangIsiAwalAgronomi(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilIsiAwalAgronomi> {
  A.wajibBoleh(kx, TINDAKAN);
  const cek = SkemaIsiAwalAgronomi.safeParse(isian);
  if (!cek.success) throw new A.GalatData(pesanGalatZod(cek.error));
  const n = cek.data;
  if (opsi.kunci !== undefined) {
    const ada = await A.hasilKiriman(kx, opsi.kunci);
    if (ada) {
      if (ada.jenis !== JENIS_ISI_AWAL_AGRONOMI) throw new A.GalatData("Kunci kiriman ini sudah dipakai untuk catatan lain. Muat ulang formulir.");
      return hasilDari(ada.hasil, true, []);
    }
  }
  const isi = cariIsiAwal(kx, n.kode);
  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_ISI_AWAL_AGRONOMI, async (tkx) => {
    // Semua pemeriksaan lewati di dalam tulisan (kritik bocor S-10).
    const r = await salinAgronomi(tkx, isi);
    peringatan = r.peringatan;
    return {
      templat: r.templat_id ?? "",
      n_jenis_kerja: String(r.banyak.jenis_kerja),
      n_templat: String(r.banyak.templat),
      n_fase: String(r.banyak.fase),
      n_baris: String(r.banyak.baris),
      n_pustaka: String(r.banyak.pustaka),
    };
  });
  return hasilDari(hasil, ulang, ulang ? [] : peringatan);
}
