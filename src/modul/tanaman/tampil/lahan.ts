/**
 * Proyektor halaman Lahan (rancangan Tahap 5 §5.1, §5.2, §6.2; keputusan kritik bocor W-2, W-3, S-1; cocok W-4, S-2,
 * S-3, S-8, S-12; ux S-5).
 *
 * - Murni: tidak menyentuh basis data. Masukan = `MasukanTanaman` (dibentuk sekali oleh `masukanTanaman` di muat.ts),
 *   penonton (tiga sakelar lihat), dan `BolehTanaman` (izin tindakan, terpisah; bocor W-3).
 * - Hanya medan bernama yang disalin; tidak ada subpohon `modul`/`inti`/`data`/`data_modul` atau `*_rinci`.
 * - Bagian bergerbang bernilai null beserta status, banyak, dan href turunannya (W-2 Tahap 3).
 * - Konteks hitung dibangun ulang SEKALI per panggilan (dengan `m.setia`, cocok W-4) untuk aturan yang dipanggil per
 *   musim atau per lahan; tidak ada jalan mesin penuh kedua.
 * - Pantau, fase, dan perkiraan panen hanya untuk musim berjalan; musim lain menampilkan tanggal tersimpan saja
 *   (cocok S-12). Musim persiapan tidak masuk pilihan (ux S-5).
 *
 * Fungsi bantu bersama proyektor lain (kartu, timeline, jadwal, kelayakan) juga ada di sini.
 */
import type {
  BahanHitung,
  DataHitung,
  Id,
  KonteksHitung,
  SiklusHitung,
  Tanggal,
  UnitHitung,
} from "../../../inti/hitung/jenis";
import { buatKonteksHitung } from "../../../inti/hitung/indeks";
import { label } from "../../../inti/hitung/label";
import { nol, selisihHari, tambahHari } from "../../../inti/hitung/bantu";
import { hrefBuku, dasarUsaha } from "../../../inti/tampil/dashboard/tujuan";
import { nadaAnggaran } from "../../../inti/tampil/dashboard/teks";
import { statusPilihan } from "../../../inti/tampil/laporan/laba";
import type { Penonton } from "../../../inti/tampil/dashboard/jenis";
import { LANGKAH_FASE, langkahRamp } from "../../../ui/grafik/skala";
import { DATA_TANAMAN_KOSONG } from "../hitung/jenis";
import type { DataTanaman, FaseTanamHitung, ParameterTanamHitung } from "../hitung/jenis";
import { parameterMusim, unitIkutMusim } from "../hitung/kelayakan";
import { bolehAksi, bolehTanaman } from "./gerbang";
import { hrefLahan } from "./tujuan";
import {
  KOLOM_BELUM,
  KOLOM_UMUM,
  TEKS_DASAR_KUMULATIF,
  TEKS_HANYA_MUSIM_BERJALAN,
  TEKS_LINI_MASA_KOSONG,
  kosongLahanIkut,
  kosongParameter,
  kosongTanpaLahan,
  kosongTanpaMusim,
  teksFase,
  teksPanen,
  type PeranTeks,
} from "./teks";
import type {
  BiayaLahanDto,
  BolehTanaman,
  DtoLahan,
  KelayakanLahanDto,
  Kode,
  LiniMasaDto,
  MasukanTanaman,
  PantauDto,
  PemakaianDto,
  PilihanMusim,
  RencanaLahanDto,
} from "./jenis";

type P = Pick<Penonton, "peran" | "sakelar" | "usaha_id">;

// ===========================================================================
// Bantu bersama (dipakai kartu.ts, timeline.ts, jadwal.ts, kelayakan.ts)
// ===========================================================================

/** Konteks hitung untuk aturan per musim/lahan; mode setia mengikuti masukan (cocok W-4). */
export function konteksTanaman(m: MasukanTanaman, hariIni: Tanggal): KonteksHitung {
  return buatKonteksHitung(m.data, { hariIni, setia: m.setia });
}

export function dataTanaman(m: MasukanTanaman): DataTanaman {
  return m.data_modul ?? DATA_TANAMAN_KOSONG;
}

export function peranTeks(p: Pick<Penonton, "peran">): PeranTeks {
  return p.peran === "pemodal" ? "pemodal" : "pengelola";
}

/** Musim terkunci (D-7): berstatus ditutup atau punya tutup buku berlaku (sama dengan `musimTerkunci` inti). */
export function musimTerkunciData(data: Pick<DataHitung, "siklus" | "tutup_buku">, siklus_id: Id | null | undefined): boolean {
  if (!siklus_id) return false;
  return data.siklus.some((s) => s.id === siklus_id && s.status === "ditutup") || data.tutup_buku.some((t) => t.siklus_id === siklus_id);
}

/** Musim produksi milik kebun ini dengan id itu; null bila tidak dikenal atau musim persiapan (ux S-5). */
export function musimProduksi(k: KonteksHitung, id: Id | null | undefined): SiklusHitung | null {
  if (!id) return null;
  const s = k.ix.siklus.get(id);
  return s && s.jenis === "produksi" ? s : null;
}

/** Musim terpilih: `?musim=` bila musim produksi kebun ini, selain itu musim berjalan (bila produksi), selain itu null. */
export function pilihMusimTanaman(k: KonteksHitung, musimId: Id | null | undefined): SiklusHitung | null {
  return musimProduksi(k, musimId) ?? musimProduksi(k, k.data.pengaturan.siklus_berjalan_id);
}

/** Pemilih musim Lahan/Timeline: musim produksi saja, urutan siklus mesin (ux S-5). */
export function pilihanMusimTanaman(k: KonteksHitung, terpilih: Id | null, href: (id: Id) => string): PilihanMusim[] {
  return k.ix.siklus_urut
    .filter((s) => s.jenis === "produksi")
    .map((s) => {
      const ditutup = musimTerkunciData(k.data, s.id);
      return {
        id: s.id,
        nama: s.nama,
        status: statusPilihan(s, ditutup),
        tanggal_tutup: ditutup ? (k.ix.tutup_buku.get(s.id)?.tanggal_tutup ?? s.tanggal_tutup ?? null) : null,
        terpilih: s.id === terpilih,
        href: href(s.id),
      };
    });
}

/** Fase sebuah musim menurut urutan. */
export function faseMusim(d: DataTanaman, siklus_id: Id | null): FaseTanamHitung[] {
  if (!siklus_id) return [];
  return d.fase_tanam.filter((f) => f.siklus_id === siklus_id).sort((a, b) => a.urutan - b.urutan);
}

/**
 * Langkah ramp warna fase (rancangan §7.1; permintaan slice G): satu sumber kebenaran `langkahRamp(n, i)` dari
 * `src/ui/grafik/skala.ts`, n = banyak fase berwarna (bukan panen, HST mulai terisi) menurut urutan. Fase panen selalu
 * langkah terakhir (`LANGKAH_FASE`); fase label saja (HST mulai kosong): null.
 */
export function langkahFase(fase: readonly FaseTanamHitung[]): Map<Id, number | null> {
  const berwarna = fase.filter((f) => !f.tanda_panen && f.hst_mulai != null);
  const hasil = new Map<Id, number | null>(fase.map((f) => [f.id, f.tanda_panen ? LANGKAH_FASE : null]));
  berwarna.forEach((f, i) => hasil.set(f.id, langkahRamp(berwarna.length, i)));
  return hasil;
}

/** Baris tanam sebuah musim per lahan (baris pertama bila ganda). */
export function tanamMusim(d: DataTanaman, siklus_id: Id | null): Map<Id, DataTanaman["tanam"][number]> {
  const hasil = new Map<Id, DataTanaman["tanam"][number]>();
  if (!siklus_id) return hasil;
  for (const t of d.tanam) if (t.siklus_id === siklus_id && !hasil.has(t.unit_id)) hasil.set(t.unit_id, t);
  return hasil;
}

/** Nama satuan dosis baris timeline: satuan pakai, atau kemasan beli bila dosis per kemasan. */
export function satuanDosis(k: KonteksHitung, bahan: BahanHitung | undefined, satuan_dosis: "pakai" | "kemasan"): string | null {
  if (!bahan) return null;
  const id = satuan_dosis === "kemasan" ? bahan.kemasan_beli_id : bahan.satuan_pakai_id;
  return id ? (k.ix.satuan.get(id)?.nama ?? null) : null;
}

export function kodeStatusAnggaran(s: Parameters<typeof nadaAnggaran>[0]): Kode<typeof s> {
  return { kode: s, label: label("status_anggaran", s), nada: nadaAnggaran(s) };
}

/** Parameter panen bawaan dipakai (D-10; hanya aturan Sawala). */
export function bawaanPanen(m: MasukanTanaman, d: DataTanaman, siklus_id: Id | null): { umur: boolean; rambut: boolean } {
  if (m.setia || !siklus_id) return { umur: false, rambut: false };
  const p: ParameterTanamHitung | null = parameterMusim(d, siklus_id);
  // PL-3 (`umurPanen`): awal = HST baris panen bila ada, selain itu parameter; akhir = awal + (akhir − awal) parameter.
  // Bila salah satu parameter umur kosong, bawaan D-10 ikut membentuk angka (awal, atau selisih akhir) → "bawaan"
  // (kritik cocok W-3: baris panen 55 + selisih bawaan → 55/65 bertanda bawaan).
  return {
    umur: p?.umur_panen_awal_hst == null || p?.umur_panen_akhir_hst == null,
    rambut: p?.hari_rambut_ke_panen_awal == null || p?.hari_rambut_ke_panen_akhir == null,
  };
}

/** Penonton mendapat bagian bergerbang N untuk musim berjalan (L-31, kelayakan, meter, impas). */
function adaParameterProyeksi(m: MasukanTanaman, d: DataTanaman, siklus_id: Id): boolean {
  const p = parameterMusim(d, siklus_id);
  return !!p && p.produktivitas_acuan_ton_ha != null && p.harga_jual_proyeksi_per_kg != null && m.modul != null;
}

// ===========================================================================
// Bagian DTO Lahan (dipakai juga Kartu lahan)
// ===========================================================================

export type KonteksLahan = {
  m: MasukanTanaman;
  p: P;
  b: BolehTanaman;
  hariIni: Tanggal;
  k: KonteksHitung;
  d: DataTanaman;
  dasar: string;
  musim: SiklusHitung | null;
  berjalan: boolean;
  terkunci: boolean;
  ikut: Set<Id>;
  tanam: Map<Id, DataTanaman["tanam"][number]>;
  fase: FaseTanamHitung[];
  langkah: Map<Id, number | null>;
};

export function konteksLahan(m: MasukanTanaman, p: P, b: BolehTanaman, hariIni: Tanggal, musimId: Id | null | undefined): KonteksLahan {
  const k = konteksTanaman(m, hariIni);
  const d = dataTanaman(m);
  const musim = pilihMusimTanaman(k, musimId);
  const id = musim?.id ?? null;
  const fase = faseMusim(d, id);
  return {
    m,
    p,
    b,
    hariIni,
    k,
    d,
    dasar: dasarUsaha(p.usaha_id),
    musim,
    berjalan: id != null && id === m.data.pengaturan.siklus_berjalan_id,
    terkunci: musimTerkunciData(m.data, id),
    ikut: new Set(unitIkutMusim(k, d, id)),
    tanam: tanamMusim(d, id),
    fase,
    langkah: langkahFase(fase),
  };
}

/** PL-1 sampai PL-8 satu lahan (musim berjalan dari mesin; musim lain hanya tanggal tersimpan, cocok S-12). */
export function pantauLahan(c: KonteksLahan, u: UnitHitung): PantauDto {
  const { m, k, d, dasar, musim, berjalan, terkunci } = c;
  const s = musim?.id ?? null;
  const t = c.tanam.get(u.id);
  const ikut = c.ikut.has(u.id);
  const pu = berjalan ? m.modul?.pantau.unit.find((x) => x.unit_id === u.id) : undefined;
  const tanggal_tanam = t?.tanggal_tanam ?? null;
  const tanggal_keluar_rambut = t?.tanggal_keluar_rambut ?? null;
  const bawaan = bawaanPanen(m, d, s);
  const fasePer = new Map(c.fase.map((f) => [f.id, f]));
  const faseRambut = c.fase.find((f) => f.tanda_rambut === true);

  let fase: PantauDto["fase"];
  let panen: PantauDto["panen"];
  if (pu) {
    const f = pu.fase.fase_id ? fasePer.get(pu.fase.fase_id) : undefined;
    fase = { kode: pu.fase.kode, fase_id: pu.fase.fase_id, nama: f?.nama ?? null, langkah: f ? (c.langkah.get(f.id) ?? null) : null };
    panen = { ...pu.panen, bawaan: pu.panen.dari_rambut && bawaan.rambut, teks: teksPanen(pu.panen) };
  } else {
    fase = { kode: tanggal_tanam ? "fase" : "belum_ada_tanggal_tanam", fase_id: null, nama: null, langkah: null };
    const kosong = { mulai: null, selesai: null, hari_menuju: null, status: "belum_diketahui" as const, dari_rambut: false };
    panen = { ...kosong, bawaan: false, teks: berjalan ? teksPanen(kosong) : TEKS_HANYA_MUSIM_BERJALAN };
  }
  const kg = pu?.kegiatan_terakhir ? m.data.kegiatan.find((x) => x.id === pu.kegiatan_terakhir?.kegiatan_id) : undefined;
  const rencana = pu?.rencana_belum_selesai ?? 0;
  const bisaRambut =
    pu != null &&
    ikut &&
    tanggal_tanam != null &&
    tanggal_keluar_rambut == null &&
    faseRambut?.hst_mulai != null &&
    pu.hst != null &&
    pu.hst >= faseRambut.hst_mulai &&
    pu.panen.status !== "lewat";
  return {
    unit_id: u.id,
    kode: u.kode,
    luas_m2: u.ukuran,
    kepemilikan: u.kepemilikan,
    porsi_luas: pu?.porsi_luas ?? k.ix.porsi_luas.get(u.id) ?? null,
    ikut,
    tanggal_tanam,
    tanggal_keluar_rambut,
    varietas: t?.varietas ?? null,
    catatan: t?.catatan ?? null,
    hst: pu?.hst ?? null,
    umur_panen: pu ? { awal: pu.umur_panen.awal, akhir: pu.umur_panen.akhir, bawaan: bawaan.umur } : { awal: null, akhir: null, bawaan: false },
    fase,
    panen,
    kegiatan_terakhir:
      pu?.kegiatan_terakhir != null
        ? {
            tanggal: pu.kegiatan_terakhir.tanggal,
            uraian: kg?.uraian ?? null,
            kondisi: kg?.kondisi ?? null,
            href: hrefBuku(dasar, "kegiatan", { lahan: u.id, dari: pu.kegiatan_terakhir.tanggal, sampai: pu.kegiatan_terakhir.tanggal }),
          }
        : null,
    orang_hok: pu?.orang_hok ?? 0,
    orang_hok_per_1000: pu?.orang_hok_per_1000 ?? null,
    rencana_belum_selesai: rencana,
    href_rencana: rencana > 0 ? hrefBuku(dasar, "kegiatan", { lahan: u.id, status: "rencana", dari: "" }) : null,
    tombol_rambut: bisaRambut && bolehAksi(c.b, "lahan.tombol_rambut", terkunci),
    boleh_isi_tanam: musim != null && ikut && bolehAksi(c.b, "lahan.isi_tanam", terkunci),
    href_kartu: hrefLahan(dasar, s, u.id),
  };
}

/** ST-5 satu lahan: setiap bahan data.bahan (urutan data), 0 bila tidak dipakai (cocok S-3). */
export function pemakaianLahan(c: Pick<KonteksLahan, "m" | "k">, unit_id: Id): PemakaianDto {
  const per = new Map<Id, number>();
  for (const x of c.m.inti.stok.pemakaian_per_unit) if (x.unit_id === unit_id) per.set(x.bahan_id, nol(per.get(x.bahan_id)) + x.jumlah);
  return {
    unit_id,
    baris: c.m.data.bahan.map((b) => ({
      bahan_id: b.id,
      nama: b.nama,
      jumlah: per.get(b.id) ?? 0,
      satuan: c.k.ix.satuan.get(b.satuan_pakai_id)?.nama ?? null,
    })),
  };
}

/** C + D (gerbang N; KD-3 dan kontrol BU Pemodal, bocor W-2). Kolom = biaya_unit.unit + Umum + belum. */
export function biayaLahan(c: KonteksLahan): BiayaLahanDto | null {
  const { m, p, k } = c;
  if (!bolehTanaman(p, "lahan.biaya")) return null;
  const h = m.inti.biaya_unit;
  const kontrol = bolehTanaman(p, "lahan.biaya.kontrol");
  const kolom: BiayaLahanDto["kolom"] = [
    ...h.unit.map((u) => ({ kunci: u.unit_id, kode: k.ix.unit.get(u.unit_id)?.kode ?? "" })),
    { kunci: "umum" as const, kode: KOLOM_UMUM },
    { kunci: "belum" as const, kode: KOLOM_BELUM },
  ];
  const lahan = <T,>(f: (u: (typeof h.unit)[number]) => T, umum: T | null = null, belum: T | null = null): (T | null)[] => [
    ...h.unit.map(f),
    umum,
    belum,
  ];
  const namaSiklus = new Map(m.data.siklus.map((s) => [s.id, s.nama]));
  const kd3 = m.inti.kontrol.kontrol.find((x) => x.kode === "KD-3");
  const buKebun = k.ix.transaksi.reduce((a, t) => a + (t.jenis === "biaya_usahatani" ? t.nilai : 0), 0);
  const selisihBu = h.unit.reduce((a, u) => a + u.bu_total, 0) - buKebun;
  return {
    kolom,
    per_kategori: m.data.kategori.map((kat) => {
      const jenis = new Set(m.data.sub_kategori.filter((s) => s.kategori_id === kat.id).map((s) => s.jenis));
      const j = jenis.size === 1 ? [...jenis][0] : null;
      return {
        kategori_id: kat.id,
        nama: kat.nama,
        jenis: j ? { kode: j, label: label("jenis_akuntansi", j), nada: "netral" as const } : null,
        nilai: lahan((u) => u.per_kategori[kat.id] ?? null, h.umum.per_kategori[kat.id] ?? null, h.belum_ditentukan.per_kategori[kat.id] ?? null),
      };
    }),
    jumlah: lahan((u) => u.total_semua_kategori, h.umum.total, h.belum_ditentukan.total),
    per_1000: lahan((u) => u.per_1000),
    kd3: kontrol && kd3 ? { cocok: kd3.status === "ok", selisih: kd3.selisih ?? 0 } : null,
    bu_langsung_per_musim: h.umum_rinci.bu_per_siklus.map((x) => ({
      siklus_id: x.siklus_id,
      nama: x.siklus_id == null ? KOLOM_UMUM : (namaSiklus.get(x.siklus_id) ?? ""),
      nilai: lahan((u) => u.bu_langsung_per_siklus.find((y) => y.siklus_id === x.siklus_id)?.jumlah ?? null, x.jumlah),
    })),
    bu_langsung: lahan((u) => u.bu_langsung, h.bu_umum),
    bu_bersama: lahan((u) => u.bu_bersama),
    bu_total: lahan((u) => u.bu_total),
    bu_per_1000: lahan((u) => u.bu_per_1000),
    porsi_bu: lahan((u) => u.porsi_bu_kebun),
    kontrol_bu: kontrol ? { cocok: Math.abs(selisihBu) < 1, selisih: selisihBu } : null,
    biaya_umum_langsung: lahan((u) => u.biaya_umum_langsung, h.umum_rinci.biaya_umum),
    biaya_umum_bersama: lahan((u) => u.biaya_umum_bersama),
    investasi_langsung: lahan((u) => u.investasi_langsung, h.umum_rinci.investasi),
    dasar: TEKS_DASAR_KUMULATIF,
  };
}

/** E (gerbang N). */
export function rencanaLahan(c: KonteksLahan): RencanaLahanDto {
  if (!bolehTanaman(c.p, "lahan.rencana")) return null;
  const h = c.m.inti.biaya_unit;
  return {
    baris: h.unit.map((u) => ({
      unit_id: u.unit_id,
      rencana: u.rencana_bu,
      pos_belum_diketahui: u.pos_belum_diketahui,
      realisasi: u.bu_total,
      selisih: u.selisih,
      persen: u.persen,
      rencana_per_1000: u.rencana_per_1000,
      status: kodeStatusAnggaran(u.status),
    })),
    tanpa_rincian: h.rencana_bu_tanpa_rincian,
  };
}

/** F (gerbang N; musim berjalan saja; D-11: lahan tidak ikut disamarkan). */
export function kelayakanLahan(c: KonteksLahan): KelayakanLahanDto | null {
  const { m, p, k, d, musim } = c;
  if (!bolehTanaman(p, "lahan.kelayakan") || !c.berjalan || !musim || !m.modul) return null;
  const pr = m.modul.proyeksi;
  const param = parameterMusim(d, musim.id);
  const pb = m.inti.perkiraan_biaya.siklus_id === musim.id ? m.inti.perkiraan_biaya : null;
  return {
    siklus_id: musim.id,
    parameter: {
      produktivitas_acuan: pr.produktivitas_ton_ha,
      harga_acuan: param?.harga_jual_acuan_per_kg ?? null,
      harga_proyeksi: pr.harga_jual_per_kg,
      n_musim: k.ix.n,
      bawaan: param == null,
    },
    unit: m.modul.kelayakan_unit.unit.map((x) => {
      const ikut = c.ikut.has(x.unit_id);
      const perkiraan = pb?.unit.find((y) => y.unit_id === x.unit_id)?.perkiraan_biaya_akhir ?? null;
      if (!ikut) {
        return {
          unit_id: x.unit_id,
          ikut: false,
          rencana_musim: null,
          bagian_persiapan: null,
          bagian_sewa: null,
          rencana_biaya: null,
          pos_dilewati: 0,
          realisasi_biaya: null,
          realisasi_per_rencana: null,
          estimasi_hasil_kg: null,
          impas: { volume_kg: null, produktivitas: null, rasio_aman: null },
          estimasi: { penerimaan: null, laba: null, biaya_pokok_per_kg: null, rc: null },
          perkiraan_akhir: null,
        };
      }
      return {
        unit_id: x.unit_id,
        ikut: true,
        rencana_musim: x.rencana_musim,
        bagian_persiapan: x.bagian_rencana_persiapan,
        bagian_sewa: x.bagian_sewa,
        rencana_biaya: x.rencana_biaya,
        pos_dilewati: x.pos_dilewati,
        realisasi_biaya: x.realisasi_biaya,
        realisasi_per_rencana: x.realisasi_per_rencana,
        estimasi_hasil_kg: x.estimasi_hasil_kg,
        impas: { volume_kg: x.titik_impas.volume_kg, produktivitas: x.titik_impas.produktivitas_ton_ha, rasio_aman: x.titik_impas.rasio_aman },
        estimasi: { ...x.estimasi },
        perkiraan_akhir: perkiraan,
      };
    }),
  };
}

/** Lini masa musim (sumbu tanggal; satu lajur per lahan ikut; ruas hanya musim berjalan, cocok S-12). */
function liniMasa(c: KonteksLahan, pantau: PantauDto[]): LiniMasaDto {
  const lajur: LiniMasaDto["lajur"] = pantau
    .filter((x) => x.ikut)
    .map((x) => {
      const ruas: LiniMasaDto["lajur"][number]["ruas"] = [];
      if (c.berjalan && x.tanggal_tanam) {
        const tt = x.tanggal_tanam;
        const biasa = c.fase.filter((f) => !f.tanda_panen && f.hst_mulai != null).sort((a, b) => (a.hst_mulai ?? 0) - (b.hst_mulai ?? 0));
        // `akhir` = ujung ruas (= awal ruas berikutnya), bukan hari terakhir inklusif (permintaan slice G): tanpa celah.
        const akhirBiasa = x.panen.mulai ?? (x.umur_panen.akhir != null ? tambahHari(tt, x.umur_panen.akhir) : null);
        biasa.forEach((f, i) => {
          const awal = tambahHari(tt, f.hst_mulai ?? 0);
          const berikut = biasa[i + 1];
          const akhir = berikut ? tambahHari(tt, berikut.hst_mulai ?? 0) : (akhirBiasa ?? awal);
          if (akhir > awal) ruas.push({ fase_id: f.id, nama: f.nama, awal, akhir, langkah: c.langkah.get(f.id) ?? null, panen: false });
        });
        const fp = c.fase.find((f) => f.tanda_panen);
        if (fp && x.panen.mulai) {
          ruas.push({ fase_id: fp.id, nama: fp.nama, awal: x.panen.mulai, akhir: x.panen.selesai ?? x.panen.mulai, langkah: c.langkah.get(fp.id) ?? LANGKAH_FASE, panen: true });
        }
      }
      return {
        unit_id: x.unit_id,
        kode: x.kode,
        tanggal_tanam: x.tanggal_tanam,
        ruas,
        panen_mulai: x.panen.mulai,
        panen_selesai: x.panen.selesai,
        fase_kini: c.berjalan ? teksFase(x.fase.kode, x.fase.nama) : null,
        hst: x.hst,
      };
    });
  const tanggal: Tanggal[] = [];
  for (const l of lajur) {
    if (l.tanggal_tanam) tanggal.push(l.tanggal_tanam);
    for (const r of l.ruas) tanggal.push(r.awal, r.akhir);
  }
  if (tanggal.length === 0) return { sumbu: null, hari_ini: c.hariIni, lajur, kosong: TEKS_LINI_MASA_KOSONG };
  tanggal.push(c.hariIni);
  tanggal.sort();
  const awal = tanggal[0];
  const akhir = tanggal[tanggal.length - 1];
  const rentang = Math.max(1, selisihHari(awal, akhir));
  const tanda = [0, 1, 2, 3].map((i) => tambahHari(awal, Math.round((rentang * i) / 3)));
  return { sumbu: { awal, akhir, tanda }, hari_ini: c.hariIni, lajur, kosong: null };
}

// ===========================================================================
// Proyektor halaman
// ===========================================================================

/**
 * Lini masa musim berjalan untuk kartu dashboard (rancangan Tahap 6 D-25, §4.2): PERSIS `potongLahan(...).lini_masa`
 * musim berjalan (pembangun yang sama, bukan salinan). null bila kebun tidak punya musim berjalan atau lini masa belum
 * punya sumbu (belum ada tanggal tanam). Data pantau saja (selalu), tanpa rupiah.
 */
export function potongLiniMasa(m: MasukanTanaman, p: P, b: BolehTanaman, hariIni: Tanggal): LiniMasaDto | null {
  const c = konteksLahan(m, p, b, hariIni, null);
  if (!c.musim || !c.berjalan) return null;
  const l = liniMasa(
    c,
    c.k.ix.unit_aktif.map((u) => pantauLahan(c, u)),
  );
  return l.sumbu ? l : null;
}

/**
 * DtoLahan untuk musim `musimId` (bawaan: musim berjalan). Id musim yang tidak dikenal atau musim persiapan jatuh ke
 * musim berjalan; halaman memanggil `notFound()` lebih dulu bila `?musim=` tidak ada di `hasil.data.siklus`.
 */
export function potongLahan(m: MasukanTanaman, p: P, b: BolehTanaman, hariIni: Tanggal, musimId?: Id | null): DtoLahan {
  const c = konteksLahan(m, p, b, hariIni, musimId);
  const { k, musim, d } = c;
  const peran = peranTeks(p);
  const s = musim?.id ?? null;
  const pantau = k.ix.unit_aktif.map((u) => pantauLahan(c, u));

  const pesan: string[] = [];
  if (k.ix.unit_aktif.length === 0) pesan.push(kosongTanpaLahan(peran));
  if (!musim) pesan.push(kosongTanpaMusim(peran));
  else {
    if (k.ix.unit_aktif.length > 0 && c.ikut.size === 0) pesan.push(kosongLahanIkut(musim.nama, peran));
    if (!c.berjalan) pesan.push(TEKS_HANYA_MUSIM_BERJALAN);
    // L-31 mewarisi gerbang N (bocor S-1): status parameter proyeksi hanya untuk penonton parameter.proyeksi.
    if (c.berjalan && bolehTanaman(p, "parameter.proyeksi") && !adaParameterProyeksi(m, d, musim.id)) pesan.push(kosongParameter(peran));
  }

  const kelayakan = kelayakanLahan(c);
  const ikutKelayakan = kelayakan?.unit.filter((x) => x.ikut) ?? [];
  const kode = new Map(k.ix.unit_aktif.map((u) => [u.id, u.kode]));
  const kodeDari = (id: Id) => kode.get(id) ?? k.ix.unit.get(id)?.kode ?? "";

  return {
    pilihan: pilihanMusimTanaman(k, s, (id) => hrefLahan(c.dasar, id)),
    musim: musim
      ? {
          id: musim.id,
          nama: musim.nama,
          hari_ke: c.berjalan && musim.tanggal_buka && hariIni >= musim.tanggal_buka ? selisihHari(musim.tanggal_buka, hariIni) + 1 : null,
          berjalan: c.berjalan,
        }
      : null,
    ringkas: {
      banyak_ikut: c.ikut.size,
      luas_musim_m2: [...c.ikut].reduce((a, id) => a + nol(k.ix.unit.get(id)?.ukuran), 0),
      luas_ditanam_m2: [...c.ikut].reduce((a, id) => a + (c.tanam.get(id)?.tanggal_tanam ? nol(k.ix.unit.get(id)?.ukuran) : 0), 0),
      luas_aktif_m2: k.ix.luas_total,
    },
    pantau,
    belum_ikut: musim ? pantau.filter((x) => !x.ikut).map((x) => ({ unit_id: x.unit_id, kode: x.kode })) : [],
    pemakaian: k.ix.unit_aktif.map((u) => pemakaianLahan(c, u.id)),
    lini_masa: liniMasa(c, pantau),
    meter:
      kelayakan && bolehTanaman(p, "lahan.meter")
        ? ikutKelayakan.map((x) => ({ unit_id: x.unit_id, kode: kodeDari(x.unit_id), keluar: nol(x.realisasi_biaya), perkiraan: nol(x.perkiraan_akhir) }))
        : null,
    impas:
      kelayakan && bolehTanaman(p, "lahan.impas")
        ? ikutKelayakan.map((x) => ({
            unit_id: x.unit_id,
            kode: kodeDari(x.unit_id),
            estimasi_kg: x.estimasi_hasil_kg,
            impas_kg: x.impas.volume_kg,
            rasio: x.impas.rasio_aman,
          }))
        : null,
    biaya: biayaLahan(c),
    rencana: rencanaLahan(c),
    kelayakan,
    boleh: {
      ikutkan: musim != null && bolehAksi(b, "lahan.ikutkan", c.terkunci),
      isi_tanam: musim != null && bolehAksi(b, "lahan.isi_tanam", c.terkunci),
    },
    pesan,
  };
}
