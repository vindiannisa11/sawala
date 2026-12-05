/**
 * Pemuat server tambahan layar Timeline (keputusan kritik cocok S-11c): banyaknya baris tanpa bahan per templat dan per
 * musim sumber, untuk kalimat pratinjau "{k} baris tanpa bahan" di lembar Pakai templat / Salin. `PratinjauSalinDto`
 * (milik P) belum membawa angka ini; diminta di serah-tl.md agar pindah ke proyektor.
 *
 * Hanya server. Basis data disentuh hanya lewat `A.daftar` (baris kebun konteks); hanya dipanggil bila opsi Pakai
 * templat ada (penonton ber-`ubah_timeline`). Keluaran: angka per id yang sudah ada di DTO opsi.
 */
import "server-only";
import * as A from "@/inti/akses";
import type { DtoTimeline, MasukanTanaman } from "@/modul/tanaman/tampil/jenis";
import { templat_timeline_baris } from "@/modul/tanaman/skema";

export type TanpaBahan = { templat: Record<string, number>; musim: Record<string, number> };

export async function muatTanpaBahan(kx: A.Konteks, m: MasukanTanaman, opsi: DtoTimeline["opsi"]): Promise<TanpaBahan> {
  const hasil: TanpaBahan = { templat: {}, musim: {} };
  if (!opsi) return hasil;
  const idTemplat = new Set(opsi.templat.map((t) => t.id));
  if (idTemplat.size) {
    for (const r of await A.daftar(kx, templat_timeline_baris)) {
      if (!idTemplat.has(r.templat_id) || r.bahan_id != null) continue;
      hasil.templat[r.templat_id] = (hasil.templat[r.templat_id] ?? 0) + 1;
    }
  }
  const idMusim = new Set(opsi.musim_sumber.map((s) => s.id));
  for (const t of m.data_modul?.timeline ?? []) {
    if (!idMusim.has(t.siklus_id) || t.bahan_id != null) continue;
    hasil.musim[t.siklus_id] = (hasil.musim[t.siklus_id] ?? 0) + 1;
  }
  return hasil;
}
