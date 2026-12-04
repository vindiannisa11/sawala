/**
 * Sisi mesin sel oracle keluarga AG (dipakai uji/kecocokan/anggaran.test.ts dan laporan.test.ts).
 *
 * Tata letak workbook (peta-excel.md §3): AvR 2..6 per musim, 7 Total; AvR 12..53 kategori lalu sub kategorinya,
 * 54 Belum diklasifikasi, 55 Total; Dashboard 28..36 per kategori, 37 Belum diklasifikasi, 38 Total; H28:M32 AG-8;
 * H7 AG-10; B184:G191 AG-11. Label baris AvR A:B diketik (bukan rumus) dan dibaca lewat `labelAvr` untuk memastikan
 * baris mesin jatuh di baris Excel yang sama.
 */
import { expect } from "vitest";
import { label, bulat, type DataHitung, type HasilAnggaran, type Id } from "@/inti/hitung";
import { kunciSel, type TabAcuan } from "../../excel/acuan";
import type { JalurMesin } from "../../excel/peta-sel";
import type { NilaiSel } from "../../excel/buku";
import { dariPeta, type PetaKeluarga } from "./jenis";

/** Sisi mesin untuk kode keluarga ini (pengganti `mesin: null` di peta-sel.ts). */
export const MESIN_AG: Record<string, JalurMesin> = {
  "AG-5": { modul: "inti", jalur: "anggaran.per_musim, anggaran.total" },
  "AG-6": { modul: "inti", jalur: "anggaran.per_kategori, anggaran.per_sub_kategori, anggaran.belum_diklasifikasi, anggaran.total" },
  "AG-7": { modul: "inti", jalur: "anggaran.*.status (label LABEL_EXCEL)" },
  "AG-8": { modul: "inti", jalur: "anggaran.paling_melebihi" },
  "AG-9": { modul: "inti", jalur: "anggaran.belum_diklasifikasi" },
  "AG-10": { modul: "inti", jalur: "anggaran.persen_bu_dari_rencana" },
  "AG-11": { modul: "inti", jalur: "anggaran.kumulatif_mingguan, anggaran.total_rencana" },
};

const D: TabAcuan = "Dashboard";
const AVR: TabAcuan = "Anggaran vs Realisasi";

const KOSONG: NilaiSel = { t: "kosong" };
const angka = (x: number | null): NilaiSel => (x == null ? KOSONG : { t: "angka", v: x });
const teks = (x: string): NilaiSel => (x === "" ? KOSONG : { t: "teks", v: x });
const tanggal = (x: string): NilaiSel => ({ t: "tanggal", v: x });

/** Excel TEXT(x; "0%"). */
export const persenTeks = (x: number): string => `${bulat(x * 100)}%`;

/** Menyusun nilai sel laporan dari hasil mesin, menurut tata letak workbook. */
export function selMesinAg(data: DataHitung, h: HasilAnggaran, labelAvr: (sel: string) => string | null): Map<string, NilaiSel> {
  const m = new Map<string, NilaiSel>();
  const set = (tab: TabAcuan, sel: string, v: NilaiSel) => m.set(kunciSel(tab, sel), v);
  const namaSiklus = new Map(data.siklus.map((s) => [s.id, s.nama]));
  const namaKategori = new Map(data.kategori.map((k) => [k.id, k.nama]));
  const namaSub = new Map(data.sub_kategori.map((s) => [s.id, s.nama]));
  const st = (b: { status: HasilAnggaran["total"]["status"] }) => teks(label("status_anggaran", b.status, "excel"));

  const baris = (tab: TabAcuan, r: number, kol: string, b: HasilAnggaran["total"]) => {
    const [c, d, e, f, g, hh] = kol.split("");
    set(tab, `${c}${r}`, angka(b.rencana));
    set(tab, `${d}${r}`, angka(b.realisasi));
    set(tab, `${e}${r}`, angka(b.selisih));
    set(tab, `${f}${r}`, angka(b.persen));
    if (g) set(tab, `${g}${r}`, st(b));
    if (hh) set(tab, `${hh}${r}`, angka(b.pos_belum_diketahui));
  };

  // AG-5 (AvR 2..7)
  h.per_musim.forEach((b, i) => {
    const r = 2 + i;
    set(AVR, `A${r}`, teks(b.siklus_id == null ? "Umum" : (namaSiklus.get(b.siklus_id) ?? "")));
    set(AVR, `B${r}`, teks(`${b.banyak_pos} pos di Rencana Anggaran`));
    baris(AVR, r, "CDEFGH", b);
  });
  baris(AVR, 2 + h.per_musim.length, "CDEFGH", h.total);

  // AG-6, AG-7 (AvR 12..55)
  let r = 12;
  const subPerKat = new Map<Id, HasilAnggaran["per_sub_kategori"]>();
  for (const s of h.per_sub_kategori) subPerKat.set(s.kategori_id, [...(subPerKat.get(s.kategori_id) ?? []), s]);
  for (const k of h.per_kategori) {
    // Label diketik di AvR A:B (bukan rumus): memastikan baris mesin jatuh di baris Excel yang sama.
    expect(labelAvr(`B${r}`), `AvR B${r}`).toBe(`Total ${namaKategori.get(k.kategori_id)}`);
    baris(AVR, r++, "CDEFGH", k);
    for (const s of subPerKat.get(k.kategori_id) ?? []) {
      expect(labelAvr(`B${r}`), `AvR B${r}`).toBe(namaSub.get(s.sub_kategori_id));
      baris(AVR, r++, "CDEFGH", s);
    }
  }
  expect(r, "baris Belum diklasifikasi").toBe(54);
  // AG-9 (AvR 54; H54 diketik 0, bukan rumus)
  const bd = h.belum_diklasifikasi;
  set(AVR, "C54", angka(bd.rencana));
  set(AVR, "D54", angka(bd.realisasi));
  set(AVR, "E54", angka(bd.selisih));
  set(AVR, "F54", angka(bd.persen));
  set(AVR, "G54", teks(label("status_belum_diklasifikasi", bd.status, "excel")));
  baris(AVR, 55, "CDEFGH", h.total);

  // AG-6 Dashboard 28..38
  expect(h.per_kategori.length).toBe(9);
  h.per_kategori.forEach((k, i) => {
    const rr = 28 + i;
    set(D, `B${rr}`, teks(`${namaKategori.get(k.kategori_id)}${k.pos_belum_diketahui > 0 ? " *" : ""}`));
    baris(D, rr, "DEFG", k);
  });
  set(D, "D37", angka(bd.rencana));
  set(D, "E37", angka(bd.realisasi));
  set(D, "F37", angka(bd.selisih));
  set(D, "G37", angka(bd.persen));
  baris(D, 38, "DEFG", h.total);

  // AG-8 Dashboard H28:M32
  for (let i = 0; i < 5; i++) {
    const rr = 28 + i;
    const x = h.paling_melebihi[i];
    if (!x) {
      set(D, `H${rr}`, i === 0 ? teks("Tidak ada yang melebihi rencana") : KOSONG);
      for (const c of "KLM") set(D, `${c}${rr}`, KOSONG);
      continue;
    }
    const kat = namaKategori.get(x.kategori_id) ?? "";
    const sub = namaSub.get(x.sub_kategori_id) ?? "";
    set(D, `H${rr}`, teks(kat === sub || kat === "Lainnya" ? sub : `${sub} (${kat})`));
    set(D, `K${rr}`, angka(x.rencana));
    set(D, `L${rr}`, angka(x.realisasi));
    set(D, `M${rr}`, angka(x.lebih));
  }

  // AG-10 Dashboard H7
  const p = h.persen_bu_dari_rencana;
  set(D, "H7", teks(`${p == null ? "-" : persenTeks(p)} dari rencana biaya usahatani`));

  // AG-11 Dashboard B184:G191 (baris di luar minggu mesin kosong, seperti AK dan DO-10)
  for (let rr = 184; rr <= 191; rr++) for (const c of ["B", "D", "F", "G"]) set(D, `${c}${rr}`, { t: "kosong" });
  h.kumulatif_mingguan.forEach((w, i) => {
    const rr = 184 + i;
    set(D, `B${rr}`, tanggal(w.minggu));
    set(D, `D${rr}`, angka(w.kumulatif));
    set(D, `F${rr}`, angka(h.total_rencana));
    set(D, `G${rr}`, angka(w.persen));
  });
  return m;
}

export const PETA_AG: PetaKeluarga = dariPeta("AG", Object.keys(MESIN_AG), (j) => {
  const labelAvr = (sel: string) => {
    const n = j.mentah.sel(AVR, sel);
    return n.t === "teks" ? n.v : null;
  };
  return selMesinAg(j.data.inti, j.inti.anggaran, labelAvr);
});
