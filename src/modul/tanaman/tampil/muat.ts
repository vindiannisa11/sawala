/**
 * Pemuat server layar Modul Tanaman (rancangan Tahap 5 §5.1; keputusan kritik bocor W-3, cocok W-4, ux W-3).
 *
 * - Hanya server. Basis data disentuh HANYA lewat `A.*` (milik kebun konteks); id dari kueri dicari di data konteks.
 * - `masukanTanaman(hasil)` membentuk `MasukanTanaman` sekali per permintaan (setia selalu false di aplikasi).
 * - `bolehTanamanKx(kx)` membentuk `BolehTanaman` (izin tindakan) dari `A.bolehKx`; diteruskan eksplisit ke proyektor.
 * - `muatOpsiTimeline` mengembalikan null tanpa `ubah_timeline`; sidik timeline hanya bila boleh mengubah.
 */
import "server-only";
import { asc, eq } from "drizzle-orm";
import * as A from "../../../inti/akses";
import { bahan as tabelBahan, satuan as tabelSatuan } from "../../../inti/skema";
import type { Id, Tanggal } from "../../../inti/hitung/jenis";
import type { DataTanaman, HasilTanaman } from "../hitung/jenis";
import { pustaka, templat_fase, templat_timeline, templat_timeline_baris } from "../skema";
import { sidikTimeline } from "../catat/sidik-timeline";
import { bolehAksi } from "./gerbang";
import { konteksTanaman, musimTerkunciData, pilihMusimTanaman } from "./lahan";
import { susunOpsiTimeline, type TemplatSumber } from "./timeline";
import type { SumberPustaka } from "./pustaka";
import type { BolehTanaman, DtoTimeline, MasukanTanaman } from "./jenis";

/** Masukan proyektor dari hasil hitung usaha (sekali per permintaan; tidak pernah dikirim ke klien). */
export function masukanTanaman(hasil: A.HasilHitungUsaha): MasukanTanaman {
  return {
    data: hasil.data,
    inti: hasil.inti,
    modul: (hasil.modul as HasilTanaman | null | undefined) ?? null,
    data_modul: (hasil.data_modul as DataTanaman | null | undefined) ?? null,
    setia: false,
  };
}

/** Izin tindakan penonton (bocor W-3). */
export function bolehTanamanKx(kx: A.Konteks): BolehTanaman {
  return {
    ubah_timeline: A.bolehKx(kx, "ubah_timeline"),
    catat_tanam: A.bolehKx(kx, "catat_tanam"),
    kelola_musim: A.bolehKx(kx, "kelola_musim"),
    catat_kegiatan: A.bolehKx(kx, "catat_kegiatan"),
    atur_usaha: A.bolehKx(kx, "atur_usaha"),
  };
}

/** Templat (belum diarsipkan) kebun konteks beserta fase dan barisnya. */
async function muatTemplatSemua(kx: A.Konteks, termasukArsip: boolean) {
  const [tp, fs, br] = await Promise.all([
    A.daftar(kx, templat_timeline, { urut: [asc(templat_timeline.nama)] }),
    A.daftar(kx, templat_fase, { urut: [asc(templat_fase.urutan)] }),
    A.daftar(kx, templat_timeline_baris, { urut: [asc(templat_timeline_baris.urutan)] }),
  ]);
  return tp
    .filter((t) => termasukArsip || !t.diarsipkan)
    .map((t) => ({
      t,
      fase: fs.filter((f) => f.templat_id === t.id),
      baris: br.filter((r) => r.templat_id === t.id),
    }));
}

/**
 * Opsi Pakai templat / Salin untuk musim terpilih, dengan pratinjau per penonton (ux W-3). null tanpa `ubah_timeline`
 * atau tanpa musim. Izin dibaca dari `kx` di dalam pemuat (bocor W-3), sebelum basis data dibaca; tidak bergantung
 * pada `BolehTanaman` yang diberikan pemanggil.
 */
export async function muatOpsiTimeline(kx: A.Konteks, m: MasukanTanaman, hariIni: Tanggal, musimId?: Id | null): Promise<DtoTimeline["opsi"]> {
  const b = bolehTanamanKx(kx);
  if (!bolehAksi(b, "timeline.opsi")) return null;
  const semua = await muatTemplatSemua(kx, false);
  const templat: TemplatSumber[] = semua.map(({ t, fase, baris }) => ({
    id: t.id,
    nama: t.nama,
    keterangan: t.keterangan,
    ada_parameter: [
      t.umur_panen_awal_hst,
      t.umur_panen_akhir_hst,
      t.hari_rambut_ke_panen_awal,
      t.hari_rambut_ke_panen_akhir,
      t.potensi_hasil_min_ton_ha,
      t.potensi_hasil_maks_ton_ha,
    ].some((x) => x != null),
    fase: fase.map((f) => ({ nama: f.nama, tanda_panen: f.tanda_panen })),
    baris: baris.map((r) => ({ fase_nama: r.fase_nama, bahan_id: r.bahan_id, hst: r.hst })),
  }));
  return susunOpsiTimeline(m, b, hariIni, musimId, templat);
}

/**
 * Sidik timeline musim terpilih (ux W-3); null bila penonton tidak boleh mengubah timeline musim itu (izin dari `kx`,
 * bocor W-3).
 */
export async function muatSidikTimeline(kx: A.Konteks, m: MasukanTanaman, hariIni: Tanggal, musimId?: Id | null): Promise<string | null> {
  const musim = pilihMusimTanaman(konteksTanaman(m, hariIni), musimId);
  if (!musim || !bolehAksi(bolehTanamanKx(kx), "timeline.ubah", musimTerkunciData(m.data, musim.id))) return null;
  return sidikTimeline(kx, musim.id);
}

/** Pustaka dan templat (baca) kebun konteks. */
export async function muatPustaka(kx: A.Konteks): Promise<SumberPustaka> {
  const [halaman, templat, bahan, satuan] = await Promise.all([
    A.daftar(kx, pustaka, { urut: [asc(pustaka.judul)] }),
    muatTemplatSemua(kx, false),
    A.daftar(kx, tabelBahan),
    A.daftar(kx, tabelSatuan),
  ]);
  return {
    halaman: halaman.map((h) => ({ id: h.id, judul: h.judul, isi: h.isi, sumber: h.sumber })),
    templat: templat.map(({ t, baris }) => ({
      id: t.id,
      nama: t.nama,
      komoditas: t.komoditas,
      diarsipkan: t.diarsipkan,
      baris: baris.map((r) => ({
        urutan: r.urutan,
        hst: r.hst,
        fase_nama: r.fase_nama,
        kegiatan: r.kegiatan,
        bahan_id: r.bahan_id,
        dosis_per_1000: r.dosis_per_1000,
        satuan_dosis: r.satuan_dosis,
      })),
    })),
    bahan: bahan.map((x) => ({ id: x.id, nama: x.nama, satuan_pakai_id: x.satuan_pakai_id, kemasan_beli_id: x.kemasan_beli_id })),
    satuan: satuan.map((x) => ({ id: x.id, nama: x.nama })),
  };
}

/** Satu halaman pustaka kebun konteks; null bila tidak ada (id kebun lain → null). */
export async function muatHalamanPustaka(kx: A.Konteks, id: Id): Promise<SumberPustaka["halaman"][number] | null> {
  const h = await A.ambil(kx, pustaka, id);
  return h ? { id: h.id, judul: h.judul, isi: h.isi, sumber: h.sumber } : null;
}

/** Satu templat (baca) kebun konteks beserta barisnya; null bila tidak ada (id kebun lain → null). */
export async function muatTemplat(kx: A.Konteks, id: Id): Promise<SumberPustaka["templat"][number] | null> {
  const t = await A.ambil(kx, templat_timeline, id);
  if (!t) return null;
  const baris = await A.daftar(kx, templat_timeline_baris, { saring: eq(templat_timeline_baris.templat_id, t.id), urut: [asc(templat_timeline_baris.urutan)] });
  return {
    id: t.id,
    nama: t.nama,
    komoditas: t.komoditas,
    diarsipkan: t.diarsipkan,
    baris: baris.map((r) => ({
      urutan: r.urutan,
      hst: r.hst,
      fase_nama: r.fase_nama,
      kegiatan: r.kegiatan,
      bahan_id: r.bahan_id,
      dosis_per_1000: r.dosis_per_1000,
      satuan_dosis: r.satuan_dosis,
    })),
  };
}
