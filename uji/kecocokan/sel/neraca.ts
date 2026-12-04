/**
 * Sisi mesin sel oracle keluarga NR (dipakai uji/kecocokan/neraca.test.ts dan laporan.test.ts), tab Neraca & Stok
 * Saprodi:
 * - D7..D10 = NR-1.1..NR-1.4; E11 = NR-1; D13..D17 = NR-2.1..NR-2.5; E18 = NR-2; D19 dan E19 = NR-3; E20 = total aset.
 * - D22..D24 = NR-4.1..NR-4.3; E25 = NR-4; D27..D31 = NR-5.1..NR-5.5; E32 = NR-5; E33 = NR-4 + NR-5.
 * - F11, F18, F19, F20 = porsi terhadap total aset: Excel IFERROR(E/E20; 0), dihitung di sini (tidak ada ruasnya).
 * - E34 = NR-6: teks tampilan "SEIMBANG", atau "SELISIH " & TEXT(selisih; "#,##0").
 */
import { LABEL_EXCEL, type HasilNeraca } from "@/inti/hitung";
import type { NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_NR = [
  "NR-1",
  "NR-1.1",
  "NR-1.2",
  "NR-1.3",
  "NR-1.4",
  "NR-2",
  "NR-2.1",
  "NR-2.2",
  "NR-2.3",
  "NR-2.4",
  "NR-2.5",
  "NR-3",
  "NR-4",
  "NR-4.1",
  "NR-4.2",
  "NR-4.3",
  "NR-5",
  "NR-5.1",
  "NR-5.2",
  "NR-5.3",
  "NR-5.4",
  "NR-5.5",
  "NR-6",
];

const angka = (v: number): NilaiSel => ({ t: "angka", v });
/** Excel IFERROR(x / E20; 0). */
const porsi = (x: number, n: HasilNeraca): NilaiSel => angka(n.total_aset === 0 ? 0 : x / n.total_aset);

/** Excel E34: IF(ABS(E20-E33)<1;"SEIMBANG";"SELISIH "&TEXT(E20-E33;"#,##0")), tampilan id-ID. */
export function teksKontrolNeraca(n: HasilNeraca): string {
  if (n.status === "seimbang") return LABEL_EXCEL.status_neraca.seimbang;
  const angkaTeks = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(n.selisih);
  return `${LABEL_EXCEL.status_neraca.selisih} ${angkaTeks}`;
}

export function nilaiMesinNr(n: HasilNeraca, s: SelPeta): NilaiSel {
  if (s.tab !== "Neraca & Stok Saprodi") throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta NR.`);
  switch (s.sel) {
    case "D7":
      return angka(n.kas_dana_operasional);
    case "D8":
      return angka(n.piutang_pengelola);
    case "D9":
      return angka(n.sewa_dibayar_di_muka);
    case "D10":
      return angka(n.biaya_tanaman_dalam_proses);
    case "E11":
      return angka(n.aset_lancar);
    case "F11":
      return porsi(n.aset_lancar, n);
    case "D13":
      return angka(n.tanah);
    case "D14":
      return angka(n.alat);
    case "D15":
      return angka(n.infrastruktur);
    case "D16":
      return angka(n.investasi_lainnya);
    case "D17":
      return angka(n.akumulasi_penyusutan);
    case "E18":
      return angka(n.aset_tetap);
    case "F18":
      return porsi(n.aset_tetap, n);
    case "D19":
    case "E19":
      return angka(n.aset_lain_dari_hutang);
    case "F19":
      return porsi(n.aset_lain_dari_hutang, n);
    case "E20":
      return angka(n.total_aset);
    case "F20":
      return porsi(n.total_aset, n);
    case "D22":
      return angka(n.hutang_tanah);
    case "D23":
      return angka(n.hutang_sewa);
    case "D24":
      return angka(n.hutang_lainnya);
    case "E25":
      return angka(n.kewajiban);
    case "D27":
      return angka(n.modal_disetor);
    case "D28":
      return angka(n.penerimaan_panen);
    case "D29":
      return angka(n.panen_diserahkan);
    case "D30":
      return angka(n.biaya_pokok_musim_selesai);
    case "D31":
      return angka(n.beban_umum_dan_penyusutan);
    case "E32":
      return angka(n.ekuitas);
    case "E33":
      return angka(n.kewajiban + n.ekuitas);
    case "E34":
      return { t: "teks", v: teksKontrolNeraca(n) };
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta NR.`);
}

export const PETA_NR: PetaKeluarga = { keluarga: "NR", kode: KODE_NR, nilai: (j, s) => nilaiMesinNr(j.inti.neraca, s) };
