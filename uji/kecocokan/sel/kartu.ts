/**
 * Sisi mesin sel oracle keluarga KA (dipakai uji/kecocokan/kartu.test.ts dan laporan.test.ts).
 * Kalimat keterangan kartu (baris 7 dan 11) disusun dari angka mesin, mengikuti rumus Excel; kalimat tetap Excel
 * (B7, K7, H11) ditulis apa adanya.
 */
import { bulat, LABEL_EXCEL, type HasilHitungInti } from "@/inti/hitung";
import type { NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

/** Angka dirangkai ke teks oleh Excel (format General, id-ID). */
export function teksUmumExcel(x: number): string {
  return String(Number(x.toPrecision(15))).replace(".", ",");
}

/** TEXT(x; "0%"). */
export const persenTeks = (x: number): string => `${bulat(x * 100)}%`;

/** TEXT(tanggal; "dd/mm/yy"). */
function ddmmyy(t: string): string {
  const [y, m, d] = t.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

/** Dashboard E7 (KA-2): "ekuitas " & TEXT(ekuitas ÷ total aset; "0%") & " · " & Neraca E34. */
function teksNilaiAset(h: HasilHitungInti): string {
  const p = h.kartu.nilai_aset.persen_ekuitas;
  if (p == null) throw new Error("E7: total aset 0 memberi #DIV/0! di Excel; peta KA perlu diperluas.");
  const n = h.neraca;
  const kontrol =
    n.status === "seimbang"
      ? LABEL_EXCEL.status_neraca.seimbang
      : `${LABEL_EXCEL.status_neraca.selisih} ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(n.selisih)}`;
  return `ekuitas ${persenTeks(p)} · ${kontrol}`;
}

/** Dashboard H7 (KA-3): IFERROR(TEXT(BU ÷ rencana; "0%"); "-") & " dari rencana biaya usahatani". */
function teksBiayaUsahatani(h: HasilHitungInti): string {
  const p = h.kartu.biaya_usahatani.persen_dari_rencana;
  return `${p == null ? "-" : persenTeks(p)} dari rencana biaya usahatani`;
}

/** Dashboard B11 (KA-5). */
function teksHutang(h: HasilHitungInti): string {
  const k = h.kartu.hutang_tersisa;
  if (k.jatuh_tempo_terdekat) return `terdekat jatuh tempo ${ddmmyy(k.jatuh_tempo_terdekat)}`;
  return k.banyak_tanpa_jatuh_tempo > 0 ? "hutang tanpa tanggal jatuh tempo" : "tidak ada hutang tersisa";
}

/** Dashboard E11 (KA-6): talangan, atau "cukup ±" & ROUND(Σ sisa kiriman ÷ laju; 0) & " hari" ("-" bila laju 0). */
export function teksSisaDana(h: HasilHitungInti): string {
  const k = h.kartu.sisa_dana_operasional;
  if (k.talangan > 0) return "talangan Pengelola, segera kirim dana";
  return `cukup ±${h.dana.laju_per_hari === 0 ? "-" : bulat(k.cukup_hari)} hari`;
}

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });

export const MESIN_KA: Record<string, (h: HasilHitungInti) => NilaiSel> = {
  "Dashboard!B6": (h) => angka(h.kartu.dana_tertanam.nilai), // KA-1
  "Dashboard!B7": () => teks("seluruh uang Pemodal yang sudah keluar"),
  "Dashboard!E6": (h) => angka(h.kartu.nilai_aset.nilai), // KA-2
  "Dashboard!E7": (h) => teks(teksNilaiAset(h)),
  "Dashboard!H6": (h) => angka(h.kartu.biaya_usahatani.nilai), // KA-3
  "Dashboard!H7": (h) => teks(teksBiayaUsahatani(h)),
  "Dashboard!K6": (h) => angka(h.kartu.biaya_umum.nilai), // KA-4
  "Dashboard!K7": () => teks("langsung menjadi beban (rugi)"),
  "Dashboard!B10": (h) => angka(h.kartu.hutang_tersisa.nilai), // KA-5
  "Dashboard!B11": (h) => teks(teksHutang(h)),
  "Dashboard!E10": (h) => angka(h.kartu.sisa_dana_operasional.nilai), // KA-6
  "Dashboard!E11": (h) => teks(teksSisaDana(h)),
  "Dashboard!H10": (h) => angka(h.kartu.piutang_pengelola.nilai), // KA-7
  "Dashboard!H11": () => teks("dipotong saat bagi hasil"),
  "Dashboard!K10": (h) => angka(h.kartu.upah_belum_dicatat.nilai), // KA-8
  "Dashboard!K11": (h) => teks(`${teksUmumExcel(h.kartu.upah_belum_dicatat.orang_hok)} orang-HOK kerja tanpa transaksi upah`),
};

export const PETA_KA: PetaKeluarga = {
  keluarga: "KA",
  kode: ["KA-1", "KA-2", "KA-3", "KA-4", "KA-5", "KA-6", "KA-7", "KA-8"],
  nilai(j, s) {
    const f = MESIN_KA[`${s.tab}!${s.sel}`];
    if (!f) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta KA.`);
    return f(j.inti);
  },
};
