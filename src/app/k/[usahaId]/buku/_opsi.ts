/**
 * Pemuat pilihan lembar Buku (lahan, tahun usaha, musim, sub kategori). Hanya baris aktif dari data kebun (alur C8);
 * baris nonaktif yang sedang dipakai nilai lama ditambah dengan label "(nonaktif)".
 */
import "server-only";
import { asc } from "drizzle-orm";
import * as A from "@/inti/akses";
import { unit, tahun_usaha, siklus, kategori, sub_kategori } from "@/inti/skema";
import { label } from "@/inti/hitung/label";
import { SUMBER_DANA, TERKAIT_HUTANG } from "@/inti/skema/pembukuan";

export type Opsi = { id: string; label: string };

function tambahNonaktif(opsi: Opsi[], semua: { id: string; label: string; aktif: boolean }[], pakai: (string | null | undefined)[]): Opsi[] {
  const ada = new Set(opsi.map((o) => o.id));
  const tambahan = semua.filter((s) => !s.aktif && pakai.includes(s.id) && !ada.has(s.id)).map((s) => ({ id: s.id, label: `${s.label} (nonaktif)` }));
  return [...opsi, ...tambahan];
}

export async function opsiLahan(kx: A.Konteks, pakai: (string | null | undefined)[] = []): Promise<Opsi[]> {
  const semua = (await A.daftar(kx, unit, { urut: [asc(unit.urutan), asc(unit.kode)] })).map((u) => ({
    id: u.id,
    label: u.nama ? `${u.kode} · ${u.nama}` : u.kode,
    aktif: u.aktif,
  }));
  return tambahNonaktif(
    semua.filter((s) => s.aktif).map(({ id, label }) => ({ id, label })),
    semua,
    pakai,
  );
}

export async function opsiTahunUsaha(kx: A.Konteks): Promise<Opsi[]> {
  return (await A.daftar(kx, tahun_usaha, { urut: [asc(tahun_usaha.mulai)] })).map((t) => ({ id: t.id, label: t.nama }));
}

/** Musim yang belum ditutup (status ≠ ditutup), ditambah musim nilai lama bila ada. */
export async function opsiMusim(kx: A.Konteks, pakai: (string | null | undefined)[] = []): Promise<Opsi[]> {
  const semua = await A.daftar(kx, siklus, { urut: [asc(siklus.urutan), asc(siklus.dibuat_pada)] });
  return semua.filter((s) => s.status !== "ditutup" || pakai.includes(s.id)).map((s) => ({ id: s.id, label: s.status === "ditutup" ? `${s.nama} (ditutup)` : s.nama }));
}

/** Sub kategori aktif berlabel "Kategori › Sub", urut kategori lalu sub. */
export async function opsiSubKategori(kx: A.Konteks, pakai: (string | null | undefined)[] = []): Promise<Opsi[]> {
  const [kat, sub] = await Promise.all([
    A.daftar(kx, kategori, { urut: [asc(kategori.urutan), asc(kategori.dibuat_pada)] }),
    A.daftar(kx, sub_kategori, { urut: [asc(sub_kategori.urutan), asc(sub_kategori.dibuat_pada)] }),
  ]);
  const urutKat = new Map(kat.map((k, i) => [k.id, i]));
  const namaKat = new Map(kat.map((k) => [k.id, k]));
  const semua = [...sub]
    .sort((a, b) => (urutKat.get(a.kategori_id) ?? 0) - (urutKat.get(b.kategori_id) ?? 0))
    .map((s) => ({
      id: s.id,
      label: `${namaKat.get(s.kategori_id)?.nama ?? "?"} › ${s.nama}`,
      aktif: s.aktif && (namaKat.get(s.kategori_id)?.aktif ?? false),
    }));
  return tambahNonaktif(
    semua.filter((s) => s.aktif).map(({ id, label }) => ({ id, label })),
    semua,
    pakai,
  );
}

/** Golongan hutang (enum skema `terkait`) dengan label HT-6. */
export function opsiGolongan(): Opsi[] {
  return TERKAIT_HUTANG.map((g) => ({ id: g, label: label("golongan_hutang", g) }));
}

/** Sumber dana (enum skema) dengan label. */
export function opsiSumberDana(): Opsi[] {
  return SUMBER_DANA.map((s) => ({ id: s, label: label("sumber_dana", s) }));
}
