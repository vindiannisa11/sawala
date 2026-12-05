/**
 * Perintah parameter tanam (rancangan Tahap 5 §4.1, D-7, D-10; catatan data §4.B; keputusan kritik bocor S-5,
 * cocok S-9).
 *
 * - Tindakan `atur_usaha` (hanya Pemodal), diperiksa di BARIS PERTAMA sebelum zod (bocor W-1 Tahap 4).
 * - `simpanParameterTanam` (kiriman `parameter_tanam`): upsert satu baris per musim produksi. Formulir lengkap: kolom
 *   kosong ditulis NULL (mesin lalu memakai bawaan ATURAN §13.1 pada aturan Sawala; layar memberi chip "bawaan").
 *   Daftar sensitivitas diurai dari teks "4; 6; 8", diperiksa dengan `SkemaDaftarAngka` yang sama dengan pemuat
 *   (`hitung/muat.ts`), lalu ditulis ulang sebagai JSON urut naik; kosong → NULL. Pemuat karena itu tidak pernah
 *   melempar galat atas tulisan perintah ini. Indeks unik penuh `parameter_tanam_siklus` menangkap simpan pertama yang
 *   berbalapan ("Data yang sama sudah ada").
 * - `salinParameterTanam` (kiriman `parameter_salin`): dari musim lain (semua kolom) atau templat (enam kolom agronomi;
 *   produktivitas, harga, dan daftar sensitivitas bukan data templat). Musim tujuan yang sudah punya parameter ditolak.
 *   Sumber yang tidak ditemukan di kebun ini → TidakDitemukan; sumber tanpa parameter → GalatData (bocor S-5), sebelum
 *   apa pun ditulis, sehingga kunci kiriman tidak terpakai. Musim sumber boleh sudah ditutup (membaca saja).
 * - Musim persiapan dan musim terkunci (D-7) ditolak untuk semua peran.
 * - Peringatan (tetap tersimpan): musim bukan musim berjalan; baris panen bertanggal di timeline mendahului umur panen
 *   awal (PL-3).
 */
import { eq } from "drizzle-orm";
import type { z } from "zod";
import * as A from "../../../inti/akses";
import { siklus } from "../../../inti/skema";
import type { HasilCatat, OpsiCatat, Peringatan } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod } from "../../../inti/catat/bersama/form";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { musimBerjalanKini } from "../../../inti/catat/musim/musim";
import { fase_tanam, parameter_tanam, templat_timeline, timeline } from "../skema";
import { SkemaDaftarAngka } from "../hitung/muat";
import { SkemaParameterTanam, SkemaSalinParameterTanam, type IsianParameterTanam, type IsianSalin } from "./skema";
import { PESAN_MUSIM_TIDAK_ADA, musimUntukTulis, syaratBermusim } from "./tanam";
import {
  PERINGATAN_PARAM_BUKAN_BERJALAN,
  PESAN_PARAMETER_SUDAH_ADA,
  PESAN_PERSIAPAN_PARAMETER,
  PESAN_SUMBER_TANPA_PARAMETER,
  PESAN_TEMPLAT_TANPA_PARAMETER,
  pesanDaftarTidakSah,
  peringatanParamPanenTimeline,
} from "./teks";

/** Jenis buku kiriman per perintah. */
export const JENIS_PARAMETER_TANAM = "parameter_tanam";
export const JENIS_PARAMETER_SALIN = "parameter_salin";

type BarisParameter = typeof parameter_tanam.$inferSelect;
type NilaiParameter = Omit<BarisParameter, "id" | "usaha_id" | "dibuat_pada" | "diubah_pada" | "dibuat_oleh" | "dihapus_pada">;

/** Enam kolom agronomi yang dibawa templat (RANCANGAN §5.6). */
const KOLOM_TEMPLAT = [
  "umur_panen_awal_hst",
  "umur_panen_akhir_hst",
  "hari_rambut_ke_panen_awal",
  "hari_rambut_ke_panen_akhir",
  "potensi_hasil_min_ton_ha",
  "potensi_hasil_maks_ton_ha",
] as const;

/** Semua kolom nilai parameter_tanam selain musim (salin dari musim lain, ubah). */
const KOLOM_NILAI = [
  ...KOLOM_TEMPLAT,
  "produktivitas_acuan_ton_ha",
  "harga_jual_acuan_per_kg",
  "harga_jual_proyeksi_per_kg",
  "sensitivitas_produktivitas",
  "sensitivitas_harga",
] as const satisfies readonly Exclude<keyof NilaiParameter, "siklus_id">[];

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/** Daftar sensitivitas → teks JSON yang pasti terbaca pemuat (aturan yang sama dengan `bacaDaftarSensitivitas`). */
function tulisDaftar(d: number[] | null, label: string): string | null {
  if (d === null) return null;
  const cek = SkemaDaftarAngka.safeParse(d);
  if (!cek.success) throw new A.GalatData(pesanDaftarTidakSah(label));
  return JSON.stringify(cek.data);
}

function nilaiDariIsian(n: IsianParameterTanam): NilaiParameter {
  return {
    siklus_id: n.siklus_id,
    umur_panen_awal_hst: n.umur_panen_awal_hst,
    umur_panen_akhir_hst: n.umur_panen_akhir_hst,
    hari_rambut_ke_panen_awal: n.hari_rambut_ke_panen_awal,
    hari_rambut_ke_panen_akhir: n.hari_rambut_ke_panen_akhir,
    potensi_hasil_min_ton_ha: n.potensi_hasil_min_ton_ha,
    potensi_hasil_maks_ton_ha: n.potensi_hasil_maks_ton_ha,
    produktivitas_acuan_ton_ha: n.produktivitas_acuan_ton_ha,
    harga_jual_acuan_per_kg: n.harga_jual_acuan_per_kg,
    harga_jual_proyeksi_per_kg: n.harga_jual_proyeksi_per_kg,
    sensitivitas_produktivitas: tulisDaftar(n.sensitivitas_produktivitas, "Daftar produktivitas"),
    sensitivitas_harga: tulisDaftar(n.sensitivitas_harga, "Daftar harga jual"),
  };
}

/** Peringatan parameter (catatan data §4.B), dibaca di dalam `tkx`. */
async function peringatanParameter(tkx: A.Konteks, siklus_id: string, umurAwal: number | null): Promise<Peringatan[]> {
  const out: Peringatan[] = [];
  if ((await musimBerjalanKini(tkx)) !== siklus_id) out.push({ kode: "W-PARAM-BUKAN-BERJALAN", pesan: PERINGATAN_PARAM_BUKAN_BERJALAN });
  if (umurAwal != null) {
    // PL-3 (aturan Sawala): baris timeline pertama menurut urutan yang fasenya bertanda panen dan HST-nya terisi.
    const panen = new Set(
      (await A.daftar(tkx, fase_tanam, { saring: eq(fase_tanam.siklus_id, siklus_id) })).filter((f) => f.tanda_panen).map((f) => f.id),
    );
    const baris = (await A.daftar(tkx, timeline, { saring: eq(timeline.siklus_id, siklus_id) }))
      .filter((t) => t.fase_id != null && panen.has(t.fase_id) && t.hst != null)
      .sort((a, b) => a.urutan - b.urutan || (a.dibuat_pada < b.dibuat_pada ? -1 : a.dibuat_pada > b.dibuat_pada ? 1 : 0))[0];
    if (baris && baris.hst !== umurAwal) out.push({ kode: "W-PARAM-PANEN-TIMELINE", pesan: peringatanParamPanenTimeline(baris.hst!) });
  }
  return out;
}

async function parameterMusim(tkx: A.Konteks, siklus_id: string): Promise<BarisParameter | null> {
  const [p] = await A.daftar(tkx, parameter_tanam, { saring: eq(parameter_tanam.siklus_id, siklus_id), batas: 1 });
  return p ?? null;
}

/**
 * Simpan parameter tanam satu musim (upsert). Isian: `siklus_id` + semua kolom parameter_tanam; kolom kosong = NULL.
 */
export async function simpanParameterTanam(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai<IsianParameterTanam>(SkemaParameterTanam, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_PARAMETER_TANAM);
  if (terdahulu) return { id: terdahulu.parameter_tanam ?? "", ids: terdahulu, ulang: true, peringatan: [] };
  const nilai = nilaiDariIsian(n);

  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_PARAMETER_TANAM, async (tkx) => {
    const { s, ctx } = await musimUntukTulis(tkx, n.siklus_id, PESAN_PERSIAPAN_PARAMETER);
    const lama = await parameterMusim(tkx, s.id);
    let id: string;
    if (lama) {
      id = lama.id;
      const berubah = (Object.keys(nilai) as (keyof NilaiParameter)[]).some((k) => lama[k] !== nilai[k]);
      if (berubah) {
        // Musim baris tidak pernah diubah (kunci pencarian saja).
        const isi: Record<string, unknown> = {};
        for (const k of KOLOM_NILAI) isi[k] = nilai[k];
        await A.ubah(tkx, "atur_usaha", parameter_tanam, id, isi, { syarat: syaratBermusim(ctx) });
      }
    } else {
      id = (await A.buat(tkx, "atur_usaha", parameter_tanam, nilai)).id;
    }
    peringatan = await peringatanParameter(tkx, s.id, nilai.umur_panen_awal_hst);
    return { parameter_tanam: id, siklus: s.id };
  });
  return { id: hasil.parameter_tanam, ids: hasil, ulang, peringatan: ulang ? [] : peringatan };
}

/**
 * Salin parameter tanam ke musim yang belum punya parameter. Isian `{dari_siklus_id | dari_templat_id, ke_siklus_id}`.
 */
export async function salinParameterTanam(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, "atur_usaha");
  const n = urai<IsianSalin>(SkemaSalinParameterTanam, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_PARAMETER_SALIN);
  if (terdahulu) return { id: terdahulu.parameter_tanam ?? "", ids: terdahulu, ulang: true, peringatan: [] };

  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_PARAMETER_SALIN, async (tkx) => {
    const { s } = await musimUntukTulis(tkx, n.ke_siklus_id, PESAN_PERSIAPAN_PARAMETER);
    if (await parameterMusim(tkx, s.id)) throw new A.GalatData(PESAN_PARAMETER_SUDAH_ADA);

    let nilai: NilaiParameter;
    if (n.dari_siklus_id) {
      const sumber = await A.ambil(tkx, siklus, n.dari_siklus_id);
      if (!sumber) throw new A.TidakDitemukan(PESAN_MUSIM_TIDAK_ADA);
      const p = await parameterMusim(tkx, sumber.id);
      if (!p) throw new A.GalatData(PESAN_SUMBER_TANPA_PARAMETER);
      const salin: Record<string, unknown> = { siklus_id: s.id };
      for (const k of KOLOM_NILAI) salin[k] = p[k];
      nilai = salin as NilaiParameter;
    } else {
      const t = await A.ambil(tkx, templat_timeline, n.dari_templat_id!);
      if (!t) throw new A.TidakDitemukan("Templat tidak ditemukan di kebun ini.");
      if (KOLOM_TEMPLAT.every((k) => t[k] == null)) throw new A.GalatData(PESAN_TEMPLAT_TANPA_PARAMETER);
      nilai = {
        siklus_id: s.id,
        umur_panen_awal_hst: t.umur_panen_awal_hst,
        umur_panen_akhir_hst: t.umur_panen_akhir_hst,
        hari_rambut_ke_panen_awal: t.hari_rambut_ke_panen_awal,
        hari_rambut_ke_panen_akhir: t.hari_rambut_ke_panen_akhir,
        potensi_hasil_min_ton_ha: t.potensi_hasil_min_ton_ha,
        potensi_hasil_maks_ton_ha: t.potensi_hasil_maks_ton_ha,
        produktivitas_acuan_ton_ha: null,
        harga_jual_acuan_per_kg: null,
        harga_jual_proyeksi_per_kg: null,
        sensitivitas_produktivitas: null,
        sensitivitas_harga: null,
      };
    }
    const id = (await A.buat(tkx, "atur_usaha", parameter_tanam, nilai)).id;
    peringatan = await peringatanParameter(tkx, s.id, nilai.umur_panen_awal_hst);
    return { parameter_tanam: id, siklus: s.id };
  });
  return { id: hasil.parameter_tanam, ids: hasil, ulang, peringatan: ulang ? [] : peringatan };
}
