/**
 * Label kode hitung Modul Tanaman, dengan bentuk yang sama seperti src/inti/hitung/label.ts.
 * PL-4: kode 'fase' memakai nama fase dari data, bukan label tetap.
 */
import type { GayaLabel } from "../../../inti/hitung/label";
import type { KodeFase, StatusPanen } from "./jenis";

export type KodeLabelTanaman = { fase: Exclude<KodeFase, "fase">; status_panen: StatusPanen };
export type PetaLabelTanaman = { [K in keyof KodeLabelTanaman]: Record<KodeLabelTanaman[K], string> };

export const LABEL_SAWALA_TANAMAN: PetaLabelTanaman = {
  fase: {
    belum_ada_tanggal_tanam: "Belum ada tanggal tanam",
    belum_tanam: "Belum tanam",
    lewat_masa_panen: "Lewat masa panen",
    panen: "Panen",
  },
  status_panen: { belum_diketahui: "-", menuju_panen: "Menuju panen", sedang_panen: "Sedang panen", lewat: "Lewat" },
};

/** Excel AL C25 memakai kata yang sama; 'panen' diambil dari nama fase bertanda panen bila ada. */
export const LABEL_EXCEL_TANAMAN: PetaLabelTanaman = LABEL_SAWALA_TANAMAN;

export function labelTanaman<K extends keyof KodeLabelTanaman>(kelompok: K, kode: KodeLabelTanaman[K], gaya: GayaLabel = "sawala"): string {
  const peta = (gaya === "excel" ? LABEL_EXCEL_TANAMAN : LABEL_SAWALA_TANAMAN)[kelompok] as Record<KodeLabelTanaman[K], string>;
  return peta[kode];
}
