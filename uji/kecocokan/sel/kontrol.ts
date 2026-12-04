/**
 * Sisi mesin sel oracle keluarga KD (dipakai uji/kecocokan/kontrol.test.ts dan laporan.test.ts).
 * Dashboard G95:G104 = status KD-1..KD-10 (LABEL_EXCEL); AL C69 (KD-3) disusun dari selisih mesin mengikuti rumus Excel.
 */
import { bulat, label, type HasilHitungInti, type HasilKontrol, type KodeKontrol } from "@/inti/hitung";
import type { NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

export function kd(h: HasilKontrol, kode: KodeKontrol) {
  const r = h.kontrol.find((x) => x.kode === kode);
  if (!r) throw new Error(`${kode} tidak ada`);
  return r;
}

const teks = (v: string): NilaiSel => ({ t: "teks", v });
const statusTeks = (h: HasilHitungInti, kode: KodeKontrol): NilaiSel => teks(label("status_kontrol", kd(h.kontrol, kode).status, "excel"));

/** AL C69: IF(ABS(Σ per lahan − Σ transaksi) < 1; "OK"; "CEK: selisih Rp" & ROUND(Σ transaksi − Σ per lahan; 0) & ...). */
function teksKontrolLahan(h: HasilHitungInti): string {
  const r = kd(h.kontrol, "KD-3");
  if (r.status === "ok") return "OK";
  return `CEK: selisih Rp${bulat(r.selisih ?? 0)} (ada transaksi dengan Kategori di luar daftar)`;
}

export const MESIN_KD: Record<string, (h: HasilHitungInti) => NilaiSel> = {
  "Dashboard!G95": (h) => statusTeks(h, "KD-1"),
  "Dashboard!G96": (h) => statusTeks(h, "KD-2"),
  "Dashboard!G97": (h) => statusTeks(h, "KD-3"),
  "Analisis Lahan!C69": (h) => teks(teksKontrolLahan(h)), // KD-3
  "Dashboard!G98": (h) => statusTeks(h, "KD-4"),
  "Dashboard!G99": (h) => statusTeks(h, "KD-5"),
  "Dashboard!G100": (h) => statusTeks(h, "KD-6"),
  "Dashboard!G101": (h) => statusTeks(h, "KD-7"),
  "Dashboard!G102": (h) => statusTeks(h, "KD-8"),
  "Dashboard!G103": (h) => statusTeks(h, "KD-9"),
  "Dashboard!G104": (h) => statusTeks(h, "KD-10"),
};

export const PETA_KD: PetaKeluarga = {
  keluarga: "KD",
  kode: ["KD-1", "KD-2", "KD-3", "KD-4", "KD-5", "KD-6", "KD-7", "KD-8", "KD-9", "KD-10"],
  nilai(j, s) {
    const f = MESIN_KD[`${s.tab}!${s.sel}`];
    if (!f) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta KD.`);
    return f(j.inti);
  },
};
