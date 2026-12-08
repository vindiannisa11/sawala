/**
 * Pembentuk DTO halaman Pengaturan › Agronomi (rancangan Tahap 5 §6.2, §9 Phase 3 AG). Murni: masukan datang dari
 * `masukanTanaman(hasil)` (sekali hitung per permintaan) dan baris yang dimuat halaman lewat `A.*`; keluaran hanya
 * bagian `./jenis.ts` yang boleh sampai ke komponen klien.
 *
 * - Musim: hanya musim produksi (persiapan tidak punya parameter atau fase; ux S-5). `?musim=` yang bukan musim
 *   produksi kebun ini ditandai `asing` (halaman memanggil `notFound()`, akses §7); tanpa `?musim=` dipakai musim
 *   berjalan, lalu musim produksi pertama yang belum ditutup.
 * - Parameter: nilai isian diambil dari BARIS MENTAH `parameter_tanam`, bukan dari `data_modul` (yang sudah mengganti
 *   daftar sensitivitas kosong dengan bawaan), agar simpan tanpa perubahan menulis nilai yang sama dan "kosong =
 *   bawaan" tetap kosong. Angka ditulis apa adanya tanpa pembulatan (koma desimal); daftar dipisah "; " (koma adalah
 *   tanda desimal, skema C1 memecah pada titik koma).
 * - Petunjuk bawaan (D-10) dibaca dari konstanta mesin, tidak ditulis ulang di sini.
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import { formatAngka } from "@/inti/angka";
import type { PilihanMusim } from "@/inti/tampil/laporan/jenis";
import type { MasukanTanaman } from "@/modul/tanaman/tampil/jenis";
import { bawaanPanen, dataTanaman, faseMusim, konteksTanaman, musimProduksi, musimTerkunciData, pilihanMusimTanaman } from "@/modul/tanaman/tampil/lahan";
import { hrefAgronomi } from "@/modul/tanaman/tampil/tujuan";
import { bersihkanRujukanPustaka, bersihkanSumberPustaka } from "@/modul/tanaman/tampil/pustaka";
import { teksKosongDipakai } from "@/modul/tanaman/tampil/teks";
import { umurPanen } from "@/modul/tanaman/hitung/pantau";
import { PARAMETER_PANEN_BAWAAN, SENSITIVITAS_HARGA_BAWAAN, SENSITIVITAS_PRODUKTIVITAS_BAWAAN } from "@/modul/tanaman/hitung/jenis";
import {
  KOLOM_PARAMETER,
  type DtoFase,
  type DtoParameter,
  type DtoPustakaAtur,
  type FaseDto,
  type HalamanPustakaDto,
  type KolomParameter,
  type MusimAgronomi,
  type SalinDto,
  type SumberSalin,
} from "./jenis";

type Id = string;

/** Halaman Agronomi yang memakai pemilih musim. */
export type HalamanBermusim = "parameter" | "fase";

/** Satuan hari untuk parameter rambut ke panen (bukan istilah umur modul). */
const SATUAN_HARI = "hari";

// ---------------------------------------------------------------------------
// Musim
// ---------------------------------------------------------------------------

export type PilihanMusimAgronomi = { musim: MusimAgronomi | null; pilihan: PilihanMusim[]; asing: boolean };

/** Musim produksi yang diatur dan pemilihnya (tautan ke halaman yang sama dengan `?musim=`). */
export function pilihMusimAgronomi(m: MasukanTanaman, hariIni: Tanggal, q: string | null, halaman: HalamanBermusim, dasar: string): PilihanMusimAgronomi {
  const k = konteksTanaman(m, hariIni);
  const asing = q != null && musimProduksi(k, q) == null;
  const produksi = k.ix.siklus_urut.filter((s) => s.jenis === "produksi");
  const s =
    musimProduksi(k, q) ??
    musimProduksi(k, m.data.pengaturan.siklus_berjalan_id) ??
    produksi.find((x) => !musimTerkunciData(m.data, x.id)) ??
    produksi[0] ??
    null;
  const pilihan = pilihanMusimTanaman(k, s?.id ?? null, (id) => hrefAgronomi(dasar, halaman, { musim: id }));
  return {
    musim: s ? { id: s.id, nama: s.nama, terkunci: musimTerkunciData(m.data, s.id), berjalan: s.id === m.data.pengaturan.siklus_berjalan_id } : null,
    pilihan,
    asing,
  };
}

/** Urutan musim produksi (untuk memilih "musim lalu"). */
function urutanProduksi(m: MasukanTanaman, hariIni: Tanggal): Id[] {
  return konteksTanaman(m, hariIni)
    .ix.siklus_urut.filter((s) => s.jenis === "produksi")
    .map((s) => s.id);
}

/**
 * Pilihan salin: musim lain yang berisi (musim produksi terdekat SEBELUM musim tujuan menjadi bawaan, lalu yang
 * sesudahnya) dan templat yang berisi. null bila tidak ada sumber.
 */
function susunSalin(urut: Id[], tujuan: Id, musim: SumberSalin[], musimId: Id[], templat: SumberSalin[]): SalinDto {
  const sumber = [...musim, ...templat];
  if (!sumber.length) return null;
  const posisi = urut.indexOf(tujuan);
  const sebelum = musimId
    .map((id, i) => ({ id, i, p: urut.indexOf(id) }))
    .filter((x) => x.p >= 0 && x.p < posisi)
    .sort((a, b) => b.p - a.p)[0];
  return { sumber, bawaan: sebelum ? musim[sebelum.i].nilai : sumber[0].nilai };
}

// ---------------------------------------------------------------------------
// Parameter tanam
// ---------------------------------------------------------------------------

/** Baris mentah `parameter_tanam` (daftar sensitivitas masih teks JSON atau NULL). */
export type BarisParameterMentah = {
  [K in KolomParameter]: K extends "sensitivitas_produktivitas" | "sensitivitas_harga" ? string | null : number | null;
};

/** Templat yang membawa parameter agronomi (sumber Salin). */
export type TemplatParameterSumber = { id: Id; nama: string; umur_awal: number | null; umur_akhir: number | null; ada: boolean };

/** Angka tersimpan sebagai teks isian, tanpa pembulatan; koma desimal. null → "". */
export function teksAngkaIsian(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? "" : String(n).replace(".", ",");
}

/** Daftar JSON tersimpan → "4; 6; 8". Teks yang bukan daftar angka dikembalikan apa adanya (agar terlihat dan diperbaiki). */
export function teksDaftarIsian(json: string | null): string {
  if (json == null || json.trim() === "") return "";
  try {
    const d: unknown = JSON.parse(json);
    if (Array.isArray(d) && d.every((x) => typeof x === "number" && Number.isFinite(x))) return d.map((x) => teksAngkaIsian(x)).join("; ");
  } catch {
    // jatuh ke teks mentah
  }
  return json;
}

function teksDaftarBawaan(d: readonly number[]): string {
  return `Kosong: dipakai ${d.map((x) => formatAngka(x)).join("; ")}`;
}

function rentangUmur(awal: number | null, akhir: number | null, satuan: string): string | null {
  if (awal == null) return null;
  return akhir != null && akhir !== awal ? `umur panen ${formatAngka(awal, 0)}–${formatAngka(akhir, 0)} ${satuan}` : `umur panen ${formatAngka(awal, 0)} ${satuan}`;
}

export function dtoParameter(
  m: MasukanTanaman,
  hariIni: Tanggal,
  pm: PilihanMusimAgronomi,
  baris: BarisParameterMentah | null,
  templat: readonly TemplatParameterSumber[],
  satuanUmur: string,
): DtoParameter {
  const nilai = {} as Record<KolomParameter, string>;
  for (const k of KOLOM_PARAMETER) {
    const v = baris?.[k] ?? null;
    nilai[k] = k === "sensitivitas_produktivitas" || k === "sensitivitas_harga" ? teksDaftarIsian(v as string | null) : teksAngkaIsian(v as number | null);
  }
  const petunjuk: Record<KolomParameter, string | null> = {
    umur_panen_awal_hst: teksKosongDipakai(PARAMETER_PANEN_BAWAAN.umur_panen_awal_hst, satuanUmur),
    umur_panen_akhir_hst: teksKosongDipakai(PARAMETER_PANEN_BAWAAN.umur_panen_akhir_hst, satuanUmur),
    hari_rambut_ke_panen_awal: teksKosongDipakai(PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_awal, SATUAN_HARI),
    hari_rambut_ke_panen_akhir: teksKosongDipakai(PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_akhir, SATUAN_HARI),
    potensi_hasil_min_ton_ha: null,
    potensi_hasil_maks_ton_ha: null,
    produktivitas_acuan_ton_ha: null,
    harga_jual_acuan_per_kg: null,
    harga_jual_proyeksi_per_kg: null,
    sensitivitas_produktivitas: teksDaftarBawaan(SENSITIVITAS_PRODUKTIVITAS_BAWAAN),
    sensitivitas_harga: teksDaftarBawaan(SENSITIVITAS_HARGA_BAWAAN),
  };

  const musim = pm.musim;
  let salin: SalinDto = null;
  if (musim && !baris && !musim.terkunci) {
    const d = dataTanaman(m);
    const urut = urutanProduksi(m, hariIni);
    const namaMusim = new Map(m.data.siklus.map((s) => [s.id, s.nama]));
    const sumberMusim = d.parameter_tanam.filter((p) => p.siklus_id !== musim.id && urut.includes(p.siklus_id));
    salin = susunSalin(
      urut,
      musim.id,
      sumberMusim.map((p) => ({
        nilai: `musim:${p.siklus_id}`,
        label: namaMusim.get(p.siklus_id) ?? p.siklus_id,
        keterangan: rentangUmur(p.umur_panen_awal_hst, p.umur_panen_akhir_hst, satuanUmur),
      })),
      sumberMusim.map((p) => p.siklus_id),
      templat
        .filter((t) => t.ada)
        .map((t) => ({ nilai: `templat:${t.id}`, label: t.nama, keterangan: ["Templat", rentangUmur(t.umur_awal, t.umur_akhir, satuanUmur)].filter(Boolean).join(", ") })),
    );
  }
  return { pilihan: pm.pilihan, musim, ada_baris: baris != null, nilai, petunjuk, satuan_umur: satuanUmur, salin };
}

// ---------------------------------------------------------------------------
// Fase
// ---------------------------------------------------------------------------

/** Templat yang membawa fase (sumber Salin). */
export type TemplatFaseSumber = { id: Id; nama: string; banyak_fase: number };

export function dtoFase(m: MasukanTanaman, hariIni: Tanggal, pm: PilihanMusimAgronomi, templat: readonly TemplatFaseSumber[], satuanUmur: string): DtoFase {
  const d = dataTanaman(m);
  const musim = pm.musim;
  const s = musim?.id ?? null;
  const fase: FaseDto[] = faseMusim(d, s).map((f) => ({
    id: f.id,
    nama: f.nama,
    hst_mulai: f.hst_mulai,
    tanda_panen: f.tanda_panen,
    tanda_rambut: f.tanda_rambut === true,
    dipakai: d.timeline.filter((t) => t.fase_id === f.id).length,
  }));
  const umur = umurPanen(d, s, m.setia);

  let salin: SalinDto = null;
  if (musim && fase.length === 0 && !musim.terkunci) {
    const urut = urutanProduksi(m, hariIni);
    const banyak = new Map<Id, number>();
    for (const f of d.fase_tanam) if (f.siklus_id !== musim.id && urut.includes(f.siklus_id)) banyak.set(f.siklus_id, (banyak.get(f.siklus_id) ?? 0) + 1);
    const musimId = urut.filter((id) => banyak.has(id));
    const namaMusim = new Map(m.data.siklus.map((x) => [x.id, x.nama]));
    salin = susunSalin(
      urut,
      musim.id,
      musimId.map((id) => ({ nilai: `musim:${id}`, label: namaMusim.get(id) ?? id, keterangan: `${formatAngka(banyak.get(id) ?? 0, 0)} fase` })),
      musimId,
      templat
        .filter((t) => t.banyak_fase > 0)
        .map((t) => ({ nilai: `templat:${t.id}`, label: t.nama, keterangan: `Templat, ${formatAngka(t.banyak_fase, 0)} fase` })),
    );
  }
  return {
    pilihan: pm.pilihan,
    musim,
    fase,
    umur: { awal: umur.awal, akhir: umur.akhir, bawaan: bawaanPanen(m, d, s).umur },
    satuan_umur: satuanUmur,
    salin,
  };
}

// ---------------------------------------------------------------------------
// Pustaka
// ---------------------------------------------------------------------------

export function dtoPustakaAtur(
  halaman: readonly { id: Id; judul: string; isi: string; sumber: string | null }[],
  cuplikan: (isi: string) => string,
  bukaId: Id | null,
): DtoPustakaAtur {
  const daftar: HalamanPustakaDto[] = [...halaman]
    .sort((a, b) => a.judul.localeCompare(b.judul, "id"))
    .map((h) => ({ id: h.id, judul: h.judul, isi: bersihkanRujukanPustaka(h.isi), sumber: bersihkanSumberPustaka(h.sumber), cuplikan: cuplikan(h.isi) }));
  return { halaman: daftar, buka_id: bukaId && daftar.some((h) => h.id === bukaId) ? bukaId : null };
}
