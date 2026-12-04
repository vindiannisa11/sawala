/**
 * Sisi mesin sel oracle keluarga AS (dipakai uji/kecocokan/aset.test.ts dan laporan.test.ts).
 *
 * Baris 39 + i = aset ke-i (urutan data.aset):
 * - Neraca D39:D42 = AS-1 nilai_perolehan; D43 = Σ AS-1.
 * - Neraca F39:F42 = pembagi AS-2: umur_tahun × siklus_per_tahun (umur dalam musim).
 * - Neraca G39:G42 = AS-2 penyusutan_per_musim (null → 0, seperti IFERROR Excel); G43 = AS-3.
 * - Neraca D37 = musim_selesai; G44 = AS-4 akumulasi.
 */
import { jumlahDari, type HasilAset, type KonteksHitung } from "@/inti/hitung";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_AS = ["AS-1", "AS-2", "AS-3", "AS-4"];
const BARIS_ASET_PERTAMA = 39;

const angka = (v: number): NilaiSel => ({ t: "angka", v });

export function nilaiMesinAs(k: KonteksHitung, h: HasilAset, s: SelPeta): NilaiSel {
  if (s.tab !== "Neraca & Stok Saprodi") throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta AS.`);
  const m = /^([A-Z]+)(\d+)$/.exec(s.sel)!;
  const kolom = m[1];
  const baris = Number(m[2]);
  if (s.sel === "D37") return angka(h.musim_selesai);
  if (s.sel === "D43") return angka(jumlahDari(h.aset, (a) => a.nilai_perolehan));
  if (s.sel === "G43") return angka(h.penyusutan_per_musim);
  if (s.sel === "G44") return angka(h.akumulasi);
  const a = h.aset[baris - BARIS_ASET_PERTAMA];
  if (!a) return KOSONG;
  switch (kolom) {
    case "D":
      return angka(a.nilai_perolehan);
    case "F":
      return a.umur_tahun == null ? KOSONG : angka(a.umur_tahun * k.data.pengaturan.siklus_per_tahun);
    case "G":
      return angka(a.penyusutan_per_musim ?? 0);
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta AS.`);
}

export const PETA_AS: PetaKeluarga = { keluarga: "AS", kode: KODE_AS, nilai: (j, s) => nilaiMesinAs(j.k, j.inti.aset, s) };
