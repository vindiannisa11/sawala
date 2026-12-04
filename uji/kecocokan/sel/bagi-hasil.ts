/**
 * Sisi mesin sel oracle keluarga BH (dipakai uji/kecocokan/bagi-hasil.test.ts dan laporan.test.ts).
 *
 * Baris 76 + i = musim produksi ke-i (ix.musim_produksi[i], dicari menurut siklus_id karena HasilBagiHasil.musim
 * Sawala diurutkan menurut tanggal tutup):
 * - B74 (BH): teks parameter dari pengaturan (porsi Pengelola dan Pemodal TEXT "0%", potong biaya umum, potong
 *   penyusutan, Pengelola ikut tanggung rugi = perlakuan dibagi_porsi), "Ya"/"Tidak" seperti Daftar H10:H12.
 * - B76:B78 (BH-3): nama musim.
 * - F, G, H, I, J = BH-1, BH-2, BH-3, BH-4, BH-5 bila musim ditutup; kosong bila belum (keputusan C5).
 * - K (BH-6): LABEL_EXCEL.keterangan_bagi_hasil.
 * - Baris 80: HasilBagiHasil.total_ditutup (F BH-1, G BH-2, H BH-3, I BH-4, J BH-5; kode BH-7 untuk I80:J80).
 * - I81 (BH-7): −setia_penyelesaian.piutang bila ada musim ditutup, selain itu kosong.
 * - I82 (BH-7): setia_penyelesaian.dibayarkan bila ada musim ditutup, selain itu kosong. J82: teks peringatan dari
 *   rumus Excel bila I82 < 0, selain itu kosong.
 */
import { bulat, label, type HasilBagiHasil, type KonteksHitung } from "@/inti/hitung";
import { kunciSel, type SelAcuan } from "../../excel/acuan";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_BH = ["BH", "BH-1", "BH-2", "BH-3", "BH-4", "BH-5", "BH-6", "BH-7"];
const BARIS_PERTAMA = 76;

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });

/** Teks string pertama dalam rumus Excel (misalnya J82: IF(N(I82)<0,"…","")). */
export function teksRumus(a: SelAcuan | undefined): string {
  const m = a ? /"([^"]+)"/.exec(a.rumus) : null;
  if (!m) throw new Error(`Rumus ${a?.sel ?? "?"} tidak memuat teks.`);
  return m[1];
}

export function nilaiMesinBh(k: KonteksHitung, h: HasilBagiHasil, s: SelPeta, acuan: Map<string, SelAcuan>): NilaiSel {
  if (s.tab !== "Dashboard") throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta BH.`);
  const p = k.data.pengaturan;
  if (s.sel === "B74") {
    const persen = (x: number) => `${bulat(x * 100)}%`;
    const yaTidak = (b: boolean) => (b ? "Ya" : "Tidak");
    return teks(
      `Porsi Pengelola ${persen(p.porsi_pengelola)} · Pemodal ${persen(1 - p.porsi_pengelola)} · dikurangi biaya umum: ${yaTidak(p.potong_biaya_umum)}` +
        ` · dikurangi penyusutan: ${yaTidak(p.potong_penyusutan)} · Pengelola ikut tanggung rugi: ${yaTidak(p.perlakuan_rugi === "dibagi_porsi")}`,
    );
  }
  const adaDitutup = h.musim.some((m) => m.ditutup);
  const sp = h.setia_penyelesaian;
  if (k.opsi.setia && !sp) throw new Error("setia_penyelesaian kosong di mode setia.");
  if (s.sel === "I81") return adaDitutup && sp ? angka(-sp.piutang) : KOSONG;
  if (s.sel === "I82") return adaDitutup && sp ? angka(sp.dibayarkan) : KOSONG;
  if (s.sel === "J82") return adaDitutup && sp && sp.dibayarkan < 0 ? teks(teksRumus(acuan.get(kunciSel("Dashboard", "J82")))) : KOSONG;
  const [, kolom, b] = /^([A-Z]+)(\d+)$/.exec(s.sel)!;
  const baris = Number(b);
  if (baris === 80) {
    const t = h.total_ditutup;
    const nilai: Record<string, number> = {
      F: t.bagian_biaya_umum,
      G: t.penyusutan,
      H: t.laba_musim,
      I: t.bagian_pengelola,
      J: t.bagian_pemodal,
    };
    if (kolom in nilai) return angka(nilai[kolom]);
  }
  const siklus = k.ix.musim_produksi[baris - BARIS_PERTAMA];
  const m = siklus ? h.musim.find((x) => x.siklus_id === siklus.id) : undefined;
  if (!siklus || !m) return KOSONG;
  switch (kolom) {
    case "B":
      return teks(siklus.nama);
    case "K":
      return teks(label("keterangan_bagi_hasil", m.keterangan, "excel"));
    case "F":
      return m.ditutup ? angka(m.bagian_biaya_umum) : KOSONG;
    case "G":
      return m.ditutup ? angka(m.penyusutan) : KOSONG;
    case "H":
      return m.ditutup ? angka(m.laba_musim) : KOSONG;
    case "I":
      return m.ditutup ? angka(m.bagian_pengelola) : KOSONG;
    case "J":
      return m.ditutup ? angka(m.bagian_pemodal) : KOSONG;
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta BH.`);
}

export const PETA_BH: PetaKeluarga = {
  keluarga: "BH",
  kode: KODE_BH,
  nilai: (j, s) => nilaiMesinBh(j.k, j.inti.bagi_hasil, s, j.acuan),
};
