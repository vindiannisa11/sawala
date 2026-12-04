/**
 * Sisi mesin sel oracle keluarga ST (dipakai uji/kecocokan/stok.test.ts dan laporan.test.ts).
 *
 * - Neraca & Stok Saprodi baris 59..64 = kartu stok, bahan ke-1..6 (bahanKartuStok, ATURAN 19 no. 1):
 *   B nama bahan, C nama satuan pakai, D ST-1, E ST-2, F ST-3, G label Excel ST-4.
 * - Dashboard F167..F180 = ST-3 bahan ke-1..14 (daftar belanja memuat semua bahan; di luar daftar: kosong).
 * - Analisis Lahan kolom C..H = slot lahan 1..6 (Daftar J2:J7, unit.urutan); kolom kosong bila slot tanpa lahan
 *   atau lahan tidak aktif (luas kosong). Baris 36 kode lahan; baris 37..51 = bahan ke-1..15: B nama, I satuan
 *   pakai, C..H ST-5 (0 bila tidak ada pemakaian; kosong bila bahan atau lahan tidak ada).
 */
import { label, type HasilStok, type KonteksHitung } from "@/inti/hitung";
import { bahanKartuStok } from "@/inti/hitung/stok";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_ST = ["ST-1", "ST-2", "ST-3", "ST-4", "ST-5"];

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string | null | undefined): NilaiSel => (v == null || v === "" ? KOSONG : { t: "teks", v });

function pisahSel(sel: string): { kolom: string; baris: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(sel);
  if (!m) throw new Error(`Alamat sel tidak sah: ${sel}`);
  return { kolom: m[1], baris: Number(m[2]) };
}

/** Nilai mesin untuk satu sel peta ST. */
export function nilaiMesinSt(k: KonteksHitung, h: HasilStok, s: SelPeta): NilaiSel {
  const { kolom, baris } = pisahSel(s.sel);
  const namaSatuan = (id: string) => k.ix.satuan.get(id)?.nama;
  const bahanKe = (i: number) => k.data.bahan[i];
  const stokKe = (i: number) => h.bahan[i];

  if (s.tab === "Neraca & Stok Saprodi") {
    const kartu = bahanKartuStok(k, h);
    const st = kartu[baris - 59];
    if (!st) return KOSONG;
    const b = k.ix.bahan.get(st.bahan_id)!;
    switch (kolom) {
      case "B":
        return teks(b.nama);
      case "C":
        return teks(namaSatuan(b.satuan_pakai_id));
      case "D":
        return angka(st.dibeli);
      case "E":
        return angka(st.dipakai);
      case "F":
        return angka(st.sisa);
      case "G":
        return teks(label("status_stok", st.status, "excel"));
    }
  }

  if (s.tab === "Dashboard" && kolom === "F") {
    const st = stokKe(baris - 167);
    return st ? angka(st.sisa) : KOSONG;
  }

  if (s.tab === "Analisis Lahan") {
    const KOLOM_LAHAN = "CDEFGH";
    const slot = KOLOM_LAHAN.indexOf(kolom) + 1;
    const lahan = slot > 0 ? k.data.unit.find((u) => u.urutan === slot && u.aktif) : undefined;
    if (baris === 36) return teks(lahan?.kode);
    const b = bahanKe(baris - 37);
    if (!b) return KOSONG;
    if (kolom === "B") return teks(b.nama);
    if (kolom === "I") return teks(namaSatuan(b.satuan_pakai_id));
    if (!lahan) return KOSONG;
    const x = h.pemakaian_per_unit.find((p) => p.unit_id === lahan.id && p.bahan_id === b.id);
    return angka(x?.jumlah ?? 0);
  }

  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta ST.`);
}

export const PETA_ST: PetaKeluarga = { keluarga: "ST", kode: KODE_ST, nilai: (j, s) => nilaiMesinSt(j.k, j.inti.stok, s) };
