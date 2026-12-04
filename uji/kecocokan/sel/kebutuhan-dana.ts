/** Sisi mesin sel oracle keluarga DN (dipakai uji/kecocokan/kebutuhan-dana.test.ts dan laporan.test.ts). */
import type { HasilKebutuhanDana } from "@/inti/hitung";
import type { PetaKeluarga } from "./jenis";

/** Sisi mesin per sel DN (Dashboard F128:F133). */
export const MESIN_DN: Record<string, (h: HasilKebutuhanDana) => number> = {
  "Dashboard!F128": (h) => h.hutang_30_hari, // DN-1
  "Dashboard!F129": (h) => h.sisa_rencana_tenaga_kerja, // DN-2
  "Dashboard!F130": (h) => h.sisa_rencana_saprodi, // DN-3
  "Dashboard!F131": (h) => h.operasional_30_hari, // DN-4
  "Dashboard!F132": (h) => h.dikurangi_sisa_dana, // DN-5
  "Dashboard!F133": (h) => h.perlu_disiapkan, // DN-6
};

export const PETA_DN: PetaKeluarga = {
  keluarga: "DN",
  kode: ["DN-1", "DN-2", "DN-3", "DN-4", "DN-5", "DN-6"],
  nilai(j, s) {
    const f = MESIN_DN[`${s.tab}!${s.sel}`];
    if (!f) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta DN.`);
    return { t: "angka", v: f(j.inti.kebutuhan_dana) };
  },
};
