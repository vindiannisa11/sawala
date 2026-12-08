/**
 * Pemuat server Pengaturan › Agronomi › Templat timeline (rancangan Tahap 5 §6.2; keputusan kritik ux S-7). Hanya
 * server; basis data disentuh hanya lewat `A.daftar` / `A.ambil` (baris kebun konteks; id kebun lain → null).
 *
 * `muatTemplat` milik P (`M/tampil/muat.ts`) hanya membawa baris untuk Pustaka (tanpa fase, parameter, keterangan,
 * `kode_asal`, dan id baris), jadi penyunting membentuk DTO-nya sendiri di sini. Diminta di serah-tl.md agar P
 * menyerapnya. Keluaran DTO datar: angka, teks, id kebun ini; tanpa rupiah.
 */
import "server-only";
import { asc, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { bahan as tabelBahan, satuan as tabelSatuan } from "@/inti/skema";
import { jenis_kerja, templat_fase, templat_timeline, templat_timeline_baris } from "@/modul/tanaman/skema";
import { bersihkanRujukanPustaka } from "@/modul/tanaman/tampil/pustaka";
import { urutTampil } from "../../../lahan/timeline/bantu";

export type TemplatRingkas = {
  id: string;
  nama: string;
  komoditas: string | null;
  keterangan: string | null;
  /** Dibuat dari isi awal (`kode_asal` terisi): chip "Bawaan". */
  bawaan: boolean;
  diarsipkan: boolean;
  banyak_baris: number;
  banyak_fase: number;
};

/** Semua templat kebun ini (termasuk arsip), urut nama. */
export async function muatDaftarTemplat(kx: A.Konteks): Promise<TemplatRingkas[]> {
  const [tp, fs, br] = await Promise.all([
    A.daftar(kx, templat_timeline, { urut: [asc(templat_timeline.nama)] }),
    A.daftar(kx, templat_fase),
    A.daftar(kx, templat_timeline_baris),
  ]);
  return tp.map((t) => ({
    id: t.id,
    nama: t.nama,
    komoditas: t.komoditas,
    keterangan: t.keterangan ? bersihkanRujukanPustaka(t.keterangan) : null,
    bawaan: !!t.kode_asal,
    diarsipkan: t.diarsipkan,
    banyak_baris: br.filter((r) => r.templat_id === t.id).length,
    banyak_fase: fs.filter((f) => f.templat_id === t.id).length,
  }));
}

export const KOLOM_PARAMETER_TEMPLAT = [
  "umur_panen_awal_hst",
  "umur_panen_akhir_hst",
  "hari_rambut_ke_panen_awal",
  "hari_rambut_ke_panen_akhir",
  "potensi_hasil_min_ton_ha",
  "potensi_hasil_maks_ton_ha",
] as const;
export type KolomParameterTemplat = (typeof KOLOM_PARAMETER_TEMPLAT)[number];

export type BarisTemplatDto = {
  id: string;
  urutan: number;
  hst: number | null;
  fase_nama: string | null;
  kegiatan: string;
  bahan: { id: string; nama: string } | null;
  dosis: number | null;
  satuan_dosis: "pakai" | "kemasan";
  /** Nama satuan dosis (satuan pakai atau kemasan bahan). */
  satuan: string | null;
  tangki: number | null;
  jenis_kerja: { id: string; nama: string } | null;
  cara_aplikasi: string | null;
  sumber: string | null;
};

export type FaseTemplatDto = { id: string; nama: string; hst_mulai: number | null; tanda_panen: boolean; tanda_rambut: boolean; urutan: number; dipakai: number };

export type DtoTemplat = {
  id: string;
  nama: string;
  komoditas: string | null;
  keterangan: string | null;
  bawaan: boolean;
  diarsipkan: boolean;
  parameter: Record<KolomParameterTemplat, number | null>;
  fase: FaseTemplatDto[];
  baris: BarisTemplatDto[];
  opsi: {
    bahan: { id: string; nama: string; kemasan: string | null; satuan: string | null; aktif: boolean }[];
    jenis_kerja: { id: string; nama: string; aktif: boolean }[];
  };
};

const baku = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");

/** Satu templat kebun ini lengkap untuk penyunting; null bila tidak ada (id kebun lain → null). */
export async function muatTemplatPenuh(kx: A.Konteks, id: string): Promise<DtoTemplat | null> {
  const t = await A.ambil(kx, templat_timeline, id);
  if (!t) return null;
  const [fs, br, bh, st, jk] = await Promise.all([
    A.daftar(kx, templat_fase, { saring: eq(templat_fase.templat_id, t.id), urut: [asc(templat_fase.urutan)] }),
    A.daftar(kx, templat_timeline_baris, { saring: eq(templat_timeline_baris.templat_id, t.id) }),
    A.daftar(kx, tabelBahan, { urut: [asc(tabelBahan.urutan)] }),
    A.daftar(kx, tabelSatuan),
    A.daftar(kx, jenis_kerja, { urut: [asc(jenis_kerja.urutan)] }),
  ]);
  const namaSatuan = new Map(st.map((s) => [s.id, s.nama]));
  const bahanPer = new Map(bh.map((b) => [b.id, b]));
  const jkPer = new Map(jk.map((j) => [j.id, j]));
  const baris: BarisTemplatDto[] = urutTampil(br.map((r) => ({ ...r, kegiatan: r.kegiatan ?? "" }))).map((r) => {
    const b = r.bahan_id ? bahanPer.get(r.bahan_id) : undefined;
    const j = r.jenis_kerja_id ? jkPer.get(r.jenis_kerja_id) : undefined;
    const satuanId = b ? (r.satuan_dosis === "kemasan" ? b.kemasan_beli_id : b.satuan_pakai_id) : null;
    return {
      id: r.id,
      urutan: r.urutan,
      hst: r.hst,
      fase_nama: r.fase_nama,
      kegiatan: r.kegiatan,
      bahan: b ? { id: b.id, nama: b.nama } : null,
      dosis: r.dosis_per_1000,
      satuan_dosis: r.satuan_dosis,
      satuan: satuanId ? (namaSatuan.get(satuanId) ?? null) : null,
      tangki: r.tangki_per_1000,
      jenis_kerja: j ? { id: j.id, nama: j.nama } : null,
      cara_aplikasi: r.cara_aplikasi,
      sumber: r.sumber,
    };
  });
  return {
    id: t.id,
    nama: t.nama,
    komoditas: t.komoditas,
    keterangan: t.keterangan ? bersihkanRujukanPustaka(t.keterangan) : null,
    bawaan: !!t.kode_asal,
    diarsipkan: t.diarsipkan,
    parameter: Object.fromEntries(KOLOM_PARAMETER_TEMPLAT.map((k) => [k, t[k] ?? null])) as Record<KolomParameterTemplat, number | null>,
    fase: fs.map((f) => ({
      id: f.id,
      nama: f.nama,
      hst_mulai: f.hst_mulai,
      tanda_panen: f.tanda_panen,
      tanda_rambut: f.tanda_rambut,
      urutan: f.urutan,
      dipakai: br.filter((r) => r.fase_nama && baku(r.fase_nama) === baku(f.nama)).length,
    })),
    baris,
    opsi: {
      bahan: bh.map((b) => ({
        id: b.id,
        nama: b.nama,
        kemasan: b.kemasan_beli_id ? (namaSatuan.get(b.kemasan_beli_id) ?? null) : null,
        satuan: namaSatuan.get(b.satuan_pakai_id) ?? null,
        aktif: b.aktif,
      })),
      jenis_kerja: jk.map((j) => ({ id: j.id, nama: j.nama, aktif: j.aktif })),
    },
  };
}
