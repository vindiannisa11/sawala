/**
 * Sisi mesin sel oracle keluarga HT (dipakai uji/kecocokan/hutang.test.ts dan laporan.test.ts).
 *
 * Dashboard B10 HT-4, B11 keterangan KA-5 dari HT-5, B15 status SR-1 dari HT-5; Neraca D19, D22, D23 golongan HT-6;
 * D24 = lainnya + talangan; D9 (NR-1.3) dan D13 (NR-2.1) disusun dari transaksi berperan dan golongan HT-6.
 * Suku Σ LB-4 musim selesai di D9 bernilai 0 karena tidak ada musim selesai di workbook (diperiksa di hutang.test.ts).
 */
import { jumlahDari, label, selisihHari, type HasilHutang, type KonteksHitung, type StatusSorotan } from "@/inti/hitung";
import type { NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_HT = ["HT-4", "HT-5", "HT-6"];

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });

/** TEXT(tanggal, "dd/mm/yy"). */
function ddmmyy(t: string): string {
  const [y, m, d] = t.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

/** Dashboard B11: keterangan kartu Hutang tersisa (KA-5) dari HT-5. */
function keteranganHutang(h: HasilHutang): string {
  if (!h.jatuh_tempo_terdekat) {
    return h.hutang.some((r) => r.sisa > 0) ? "hutang tanpa tanggal jatuh tempo" : "tidak ada hutang tersisa";
  }
  return `terdekat jatuh tempo ${ddmmyy(h.jatuh_tempo_terdekat)}`;
}

/** Dashboard B15: status SR-1 dari HT-5 (ambang dari pengaturan). */
function statusSorotanHutang(k: KonteksHitung, h: HasilHutang): StatusSorotan {
  if (!h.jatuh_tempo_terdekat) return "ok";
  const hari = selisihHari(k.opsi.hariIni, h.jatuh_tempo_terdekat);
  const a = k.data.pengaturan.ambang_sorotan;
  return hari <= a.hutang_kritis_hari ? "kritis" : hari <= a.hutang_perhatian_hari ? "perhatian" : "ok";
}

/** Talangan Pengelola (Hutang M5 = maks(0, M3 − M2)), hanya untuk suku DO-3 sel D24. */
function talangan(k: KonteksHitung): number {
  const belanja = jumlahDari(
    k.ix.transaksi.filter((t) => t.sumber_dana === "dana_operasional"),
    (t) => t.nilai,
  );
  return Math.max(0, belanja - jumlahDari(k.data.dana_operasional, (d) => d.jumlah));
}

export function nilaiMesinHt(k: KonteksHitung, h: HasilHutang, s: SelPeta): NilaiSel {
  const g = h.sisa_per_golongan;
  const tx = k.ix.transaksi;
  if (s.tab === "Dashboard") {
    if (s.sel === "B10") return angka(h.total_sisa);
    if (s.sel === "B11") return teks(keteranganHutang(h));
    if (s.sel === "B15") return teks(label("status_sorotan", statusSorotanHutang(k, h), "excel"));
  }
  if (s.tab === "Neraca & Stok Saprodi") {
    switch (s.sel) {
      case "D22":
        return angka(g.tanah);
      case "D23":
        return angka(g.sewa);
      case "D19":
        return angka(g.lainnya);
      case "D24":
        return angka(g.lainnya + talangan(k));
      case "D9": {
        const sewaBu = jumlahDari(
          tx.filter((t) => t.jenis === "biaya_usahatani" && t.peran === "sewa"),
          (t) => t.nilai,
        );
        // − Σ LB-4 musim selesai: 0 (tidak ada musim selesai, diperiksa di uji).
        return angka(sewaBu + g.sewa);
      }
      case "D13": {
        const tanah = jumlahDari(
          tx.filter((t) => t.jenis === "investasi" && t.peran === "tanah"),
          (t) => t.nilai,
        );
        return angka(tanah + g.tanah);
      }
    }
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta HT.`);
}

export const PETA_HT: PetaKeluarga = { keluarga: "HT", kode: KODE_HT, nilai: (j, s) => nilaiMesinHt(j.k, j.inti.hutang, s) };
