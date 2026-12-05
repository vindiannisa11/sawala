/**
 * Pemuat pratinjau Susun pos dari timeline untuk halaman (lembar Susun pos milik Timeline, `?susun=1`; keputusan kritik
 * ux W-9). Hanya server.
 *
 * - Hanya Pemodal (`atur_usaha`): penonton lain menerima null SEBELUM apa pun dibaca (pratinjau memuat rupiah dan uraian
 *   pos anggaran; tabel penanda bocor W-4).
 * - Pratinjau dihitung dari data yang sama dengan perintah (`masukanSusunDari`), lalu diberi sidik (`sidikSusun`) yang
 *   dikirim balik lembar sebagai `sidik`.
 * - Hasilnya DTO buatan modul (bentuk `PratinjauSusun` + sidik + pilihan sub kategori), bukan hasil mesin utuh.
 */
import "server-only";
import * as A from "../../../inti/akses";
import { muatAsalPos } from "../../../inti/catat/anggaran/anggaran";
import type { DataHitung, HasilHitungInti, Id } from "../../../inti/hitung/jenis";
import type { DataTanaman } from "../hitung/jenis";
import { pratinjauSusun, type MasukanSusun, type MetaPos, type PratinjauSusun } from "./susun-pratinjau";
import { sidikSusun } from "./susun-sidik";

/** DTO lembar Susun pos. `pilihan_sub`: sub kategori aktif, label "Kategori › Sub" (data kebun). */
export type DtoSusunPos = PratinjauSusun & { sidik: string; pilihan_sub: { id: Id; label: string }[] };

/** Asal dan bahan semua pos hidup (kolom yang tidak dimuat mesin; pemuat inti yang sama dengan Pengaturan › Anggaran). */
export async function muatMetaPos(kx: A.Konteks): Promise<MetaPos[]> {
  return muatAsalPos(kx);
}

/** Masukan pratinjau dari data hitung, data modul, dan meta pos. `anggaran` hanya untuk angka "sebelum". */
export function masukanSusunDari(
  data: DataHitung,
  data_modul: unknown,
  meta_pos: readonly MetaPos[],
  anggaran: HasilHitungInti["anggaran"] | null,
): MasukanSusun {
  return { data, data_modul: (data_modul as DataTanaman | null) ?? null, meta_pos, anggaran };
}

/** Pilihan sub kategori untuk pos Baru: aktif (dan kategorinya aktif), urutan daftar pilihan. */
function pilihanSub(data: DataHitung): DtoSusunPos["pilihan_sub"] {
  const out: DtoSusunPos["pilihan_sub"] = [];
  for (const kat of data.kategori) {
    if (!kat.aktif) continue;
    for (const sub of data.sub_kategori) if (sub.kategori_id === kat.id && sub.aktif) out.push({ id: sub.id, label: `${kat.nama} › ${sub.nama}` });
  }
  return out;
}

/**
 * Pratinjau Susun pos untuk musim `siklus_id`, atau null bila penonton bukan Pemodal. `hasil` = hasil `A.hitungUsaha`
 * yang sudah dimuat halaman (tidak dihitung ulang di sini).
 */
export async function muatPratinjauSusun(
  kx: A.Konteks,
  hasil: { data: DataHitung; inti: Pick<HasilHitungInti, "anggaran">; data_modul: unknown },
  siklus_id: Id,
): Promise<DtoSusunPos | null> {
  if (kx.peran !== "pemodal" || !A.bolehKx(kx, "atur_usaha")) return null;
  const meta = await muatMetaPos(kx);
  const p = pratinjauSusun(masukanSusunDari(hasil.data, hasil.data_modul, meta, hasil.inti.anggaran), siklus_id);
  return { ...p, sidik: sidikSusun(p), pilihan_sub: pilihanSub(hasil.data) };
}
