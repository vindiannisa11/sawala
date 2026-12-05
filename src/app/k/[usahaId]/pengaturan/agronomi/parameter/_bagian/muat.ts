/**
 * Pemuatan server halaman Pengaturan › Agronomi (hanya server). Halaman memeriksa peran + `atur_usaha` SENDIRI sebelum
 * memuat apa pun (Tahap 4 bocor W-3: layout tidak melindungi anak); kebun bermodul lain → 404.
 *
 * Baris yang dimuat di sini (templat, baris mentah parameter, pustaka) dipotong menjadi bagian DTO oleh `dto.ts`
 * sebelum sampai ke komponen klien.
 */
import "server-only";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { ambilModul } from "@/inti/kontrak/modul";
import { parameter_tanam, pustaka, templat_fase, templat_timeline } from "@/modul/tanaman/skema";
import { konteksKini } from "@/app/_server/sesi";
import type { BarisParameterMentah, TemplatFaseSumber, TemplatParameterSumber } from "./dto";
import { KOLOM_PARAMETER } from "./jenis";

/** Konteks bila penonton Pemodal yang boleh mengatur usaha; null bila tidak (halaman merender kosong). */
export async function gerbangAgronomi(usahaId: string): Promise<A.Konteks | null> {
  const kx = await konteksKini(usahaId);
  if (kx.peran !== "pemodal" || !A.bolehKx(kx, "atur_usaha")) return null;
  if (kx.usaha.modul !== "tanaman") notFound();
  return kx;
}

/** Istilah umur singkat modul (mis. "HST"), dari kait layar modul; tidak tertanam. */
export function satuanUmur(kx: A.Konteks): string {
  return ambilModul(kx.usaha.modul ?? "")?.layar?.istilahUmur?.singkat ?? "";
}

/** `?musim=` / `?id=` satu nilai. */
export function satu(v: string | string[] | undefined): string | null {
  const s = (Array.isArray(v) ? v[0] : v)?.trim();
  return s ? s : null;
}

/** Baris mentah parameter_tanam musim itu (daftar sensitivitas masih teks JSON), atau null. */
export async function muatParameterMentah(kx: A.Konteks, siklusId: string): Promise<BarisParameterMentah | null> {
  const [r] = await A.daftar(kx, parameter_tanam, { saring: eq(parameter_tanam.siklus_id, siklusId), batas: 1 });
  if (!r) return null;
  const hasil = {} as Record<string, unknown>;
  for (const k of KOLOM_PARAMETER) hasil[k] = r[k] ?? null;
  return hasil as BarisParameterMentah;
}

/** Templat yang belum diarsipkan, dengan parameter agronominya (sumber Salin parameter). */
export async function muatTemplatParameter(kx: A.Konteks): Promise<TemplatParameterSumber[]> {
  const rows = await A.daftar(kx, templat_timeline, { saring: eq(templat_timeline.diarsipkan, false), urut: [asc(templat_timeline.nama)] });
  return rows.map((t) => ({
    id: t.id,
    nama: t.nama,
    umur_awal: t.umur_panen_awal_hst,
    umur_akhir: t.umur_panen_akhir_hst,
    ada: [t.umur_panen_awal_hst, t.umur_panen_akhir_hst, t.hari_rambut_ke_panen_awal, t.hari_rambut_ke_panen_akhir, t.potensi_hasil_min_ton_ha, t.potensi_hasil_maks_ton_ha].some(
      (v) => v != null,
    ),
  }));
}

/** Templat yang belum diarsipkan beserta banyak fasenya (sumber Salin fase). */
export async function muatTemplatFase(kx: A.Konteks): Promise<TemplatFaseSumber[]> {
  const [rows, fase] = await Promise.all([
    A.daftar(kx, templat_timeline, { saring: eq(templat_timeline.diarsipkan, false), urut: [asc(templat_timeline.nama)] }),
    A.daftar(kx, templat_fase),
  ]);
  const banyak = new Map<string, number>();
  for (const f of fase) banyak.set(f.templat_id, (banyak.get(f.templat_id) ?? 0) + 1);
  return rows.map((t) => ({ id: t.id, nama: t.nama, banyak_fase: banyak.get(t.id) ?? 0 }));
}

/** Semua halaman pustaka kebun. */
export async function muatPustakaAtur(kx: A.Konteks) {
  const rows = await A.daftar(kx, pustaka, { urut: [asc(pustaka.judul)] });
  return rows.map((h) => ({ id: h.id, judul: h.judul, isi: h.isi, sumber: h.sumber }));
}
