/**
 * Sisi mesin sel oracle keluarga TX (dipakai uji/kecocokan/transaksi.test.ts dan laporan.test.ts).
 *
 * - TX-3 Dashboard E42..E45 = per_jenis investasi, biaya_usahatani, biaya_umum, piutang_pengelola.
 * - TX-5 B6, E47 = dana_tertanam.
 * - TX-6 F42..F45 = porsi_per_jenis (urutan sama), F46 = porsi_sisa_dana_operasional.
 */
import type { HasilTransaksi, JenisAkuntansi } from "@/inti/hitung";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { JalurMesin, SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

/** Sisi mesin PETA_SEL untuk kode TX (diisi di sini, bukan di peta-sel.ts). */
export const MESIN_TX: Record<string, JalurMesin> = {
  "TX-3": { modul: "inti", jalur: "transaksi.per_jenis" },
  "TX-5": { modul: "inti", jalur: "transaksi.dana_tertanam" },
  "TX-6": { modul: "inti", jalur: "transaksi.porsi_per_jenis, transaksi.porsi_sisa_dana_operasional" },
};
export const KODE_TX = Object.keys(MESIN_TX);

/** Baris 42..45 Dashboard "Ke Mana Uang Mengalir (per Jenis)". */
export const JENIS_BARIS: JenisAkuntansi[] = ["investasi", "biaya_usahatani", "biaya_umum", "piutang_pengelola"];

const angkaAtauKosong = (v: number | null): NilaiSel => (v == null ? KOSONG : { t: "angka", v });

export function nilaiMesinTx(h: HasilTransaksi, s: SelPeta): NilaiSel {
  if (s.tab === "Dashboard") {
    if (s.sel === "B6" || s.sel === "E47") return angkaAtauKosong(h.dana_tertanam);
    if (s.sel === "F46") return angkaAtauKosong(h.porsi_sisa_dana_operasional);
    const m = /^([EF])(4[2-5])$/.exec(s.sel);
    if (m) {
      const j = JENIS_BARIS[Number(m[2]) - 42];
      return angkaAtauKosong(m[1] === "E" ? h.per_jenis[j] : h.porsi_per_jenis[j]);
    }
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta TX.`);
}

export const PETA_TX: PetaKeluarga = { keluarga: "TX", kode: KODE_TX, nilai: (j, s) => nilaiMesinTx(j.inti.transaksi, s) };
