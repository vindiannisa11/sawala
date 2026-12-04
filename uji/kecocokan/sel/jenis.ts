/**
 * Sisi mesin peta sel oracle (PETA_SEL), satu modul per keluarga. HANYA kode uji.
 *
 * Setiap uji kecocokan keluarga (uji/kecocokan/<berkas>.test.ts) memakai penyusun sel dari modul di folder ini, dan
 * uji/kecocokan/laporan.test.ts memakai semuanya sekaligus lewat adaptor seragam `PetaKeluarga`. Tidak ada nilai
 * kebun di sini: nilai acuan dibaca dari workbook saat uji berjalan.
 */
import type { HasilHitungInti, KonteksHitung } from "@/inti/hitung";
import type { HasilTanaman } from "@/modul/tanaman/hitung";
import type { DataAcuan, MentahWorkbook } from "../../excel/baca";
import type { SelAcuan } from "../../excel/acuan";
import type { NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";

/** Satu jalannya mesin penuh (inti lalu modul Tanaman) atas data workbook (asli atau andaian). */
export type JalanPenuh = {
  data: DataAcuan;
  k: KonteksHitung;
  inti: HasilHitungInti;
  tanaman: HasilTanaman;
  /** Nilai tersimpan Excel (beberapa sel teks disusun mengikuti rumusnya sendiri, misalnya SUBSTITUTE). */
  acuan: Map<string, SelAcuan>;
  mentah: MentahWorkbook;
};

/** Adaptor seragam: kode aturan yang dicakup satu keluarga dan nilai mesin untuk satu sel peta. */
export type PetaKeluarga = {
  keluarga: string;
  kode: readonly string[];
  /** Nilai mesin untuk sel itu; galat bila sel tidak dikenal (agar tidak ada sel terlewat diam-diam). */
  nilai: (j: JalanPenuh, s: SelPeta) => NilaiSel;
};

/** Adaptor dari penyusun berbentuk peta (kunci "Tab!Sel" → nilai) yang dihitung sekali per jalan. */
export function dariPeta(
  keluarga: string,
  kode: readonly string[],
  susun: (j: JalanPenuh) => Map<string, NilaiSel>,
): PetaKeluarga {
  const simpan = new WeakMap<JalanPenuh, Map<string, NilaiSel>>();
  return {
    keluarga,
    kode,
    nilai(j, s) {
      let m = simpan.get(j);
      if (!m) {
        m = susun(j);
        simpan.set(j, m);
      }
      const v = m.get(`${s.tab}!${s.sel}`);
      if (!v) throw new Error(`${keluarga}: mesin tidak memberi nilai untuk ${s.tab}!${s.sel}`);
      return v;
    },
  };
}
