/**
 * Sisi mesin sel oracle PL biaya per lahan: PL-9 … PL-19 dan kartu lahan PL-28 … PL-31 (dipakai
 * uji/kecocokan/biaya-unit.test.ts dan laporan.test.ts). Kartu lahan memakai lahan yang ditunjuk Analisis Lahan C123.
 */
import { expect } from "vitest";
import { kartuUnit, label, bulat, type HasilBiayaUnit, type KartuUnit, type KonteksHitung } from "@/inti/hitung";
import { kunciSel, type TabAcuan } from "../../excel/acuan";
import type { JalurMesin } from "../../excel/peta-sel";
import type { NilaiSel } from "../../excel/buku";
import { dariPeta, type PetaKeluarga } from "./jenis";

/** Sisi mesin untuk kode keluarga ini (pengganti `mesin: null` di peta-sel.ts). */
export const MESIN_PL: Record<string, JalurMesin> = {
  "PL-9": { modul: "inti", jalur: "biaya_unit.unit[].per_kategori, total_semua_kategori; biaya_unit.umum, belum_ditentukan" },
  "PL-10": { modul: "inti", jalur: "biaya_unit.unit[].per_1000" },
  "PL-11": { modul: "inti", jalur: "biaya_unit.unit[].bu_langsung_per_siklus, bu_langsung; biaya_unit.umum_rinci.bu_per_siklus, bu_umum" },
  "PL-12": { modul: "inti", jalur: "biaya_unit.unit[].bu_bersama" },
  "PL-13": { modul: "inti", jalur: "biaya_unit.unit[].bu_total, bu_per_1000, porsi_bu_kebun" },
  "PL-14": { modul: "inti", jalur: "biaya_unit.unit[].biaya_umum_langsung, biaya_umum_bersama; biaya_unit.umum_rinci.biaya_umum" },
  "PL-15": { modul: "inti", jalur: "biaya_unit.unit[].investasi_langsung; biaya_unit.umum_rinci.investasi" },
  "PL-16": { modul: "inti", jalur: "biaya_unit.unit[].rencana_bu; biaya_unit.rencana_bu_tanpa_rincian" },
  "PL-17": { modul: "inti", jalur: "biaya_unit.unit[].pos_belum_diketahui" },
  "PL-18": { modul: "inti", jalur: "biaya_unit.unit[].bu_total, selisih, persen, rencana_per_1000" },
  "PL-19": { modul: "inti", jalur: "biaya_unit.unit[].status (label LABEL_EXCEL)" },
  "PL-28": { modul: "inti", jalur: "kartuUnit(...).baris[].rencana, jumlah.rencana" },
  "PL-29": { modul: "inti", jalur: "kartuUnit(...).baris[].langsung, bersama, total; jumlah" },
  "PL-30": { modul: "inti", jalur: "kartuUnit(...).baris[].selisih, persen, status; jumlah.pos_belum_diketahui" },
  "PL-31": { modul: "inti", jalur: "kartuUnit(...).kontrol" },
};

const AL: TabAcuan = "Analisis Lahan";
const KOLOM_LAHAN = ["C", "D", "E", "F", "G", "H"] as const;

const KOSONG: NilaiSel = { t: "kosong" };
const angka = (x: number | null): NilaiSel => (x == null ? KOSONG : { t: "angka", v: x });
const teks = (x: string): NilaiSel => (x === "" ? KOSONG : { t: "teks", v: x });

/** Menyusun nilai sel Analisis Lahan (bagian C, D, E, G) dari hasil mesin, menurut tata letak workbook. */
export function selMesinPlBiaya(k: KonteksHitung, h: HasilBiayaUnit, kartu: KartuUnit): Map<string, NilaiSel> {
  const { data, ix } = k;
  const m = new Map<string, NilaiSel>();
  const set = (sel: string, v: NilaiSel) => m.set(kunciSel(AL, sel), v);
  const namaSiklus = new Map(data.siklus.map((s) => [s.id, s.nama]));
  const namaSub = new Map(data.sub_kategori.map((s) => [s.id, s.nama]));
  const st = (x: { status: HasilBiayaUnit["unit"][number]["status"] }) => teks(label("status_anggaran", x.status, "excel"));

  // Kolom lahan ke-4 sampai ke-6 tidak ada: Excel menampilkan kosong di baris 19..119.
  for (let r = 19; r <= 119; r++) for (const c of ["F", "G", "H"]) set(`${c}${r}`, KOSONG);

  expect(h.unit.length, "banyaknya lahan").toBeLessThanOrEqual(3);
  h.unit.forEach((u, i) => {
    const c = KOLOM_LAHAN[i];
    const kode = teks(ix.unit.get(u.unit_id)!.kode);
    // PL-9
    set(`${c}57`, kode);
    data.kategori.forEach((kat, j) => set(`${c}${58 + j}`, angka(u.per_kategori[kat.id])));
    set(`${c}67`, angka(u.total_semua_kategori));
    // PL-10
    set(`${c}68`, angka(u.per_1000));
    // PL-11
    set(`${c}73`, kode);
    u.bu_langsung_per_siklus.forEach((x, j) => set(`${c}${74 + j}`, angka(x.jumlah)));
    set(`${c}79`, angka(u.bu_langsung));
    // PL-12, PL-13, PL-14, PL-15
    set(`${c}80`, angka(u.bu_bersama));
    set(`${c}81`, angka(u.bu_total));
    set(`${c}82`, angka(u.bu_per_1000));
    set(`${c}83`, angka(u.porsi_bu_kebun));
    set(`${c}84`, angka(u.biaya_umum_langsung));
    set(`${c}85`, angka(u.biaya_umum_bersama));
    set(`${c}86`, angka(u.investasi_langsung));
    // PL-16, PL-17, PL-18, PL-19
    set(`${c}91`, kode);
    set(`${c}92`, angka(u.rencana_bu));
    set(`${c}93`, angka(u.pos_belum_diketahui));
    set(`${c}94`, angka(u.bu_total));
    set(`${c}95`, angka(u.selisih));
    set(`${c}96`, angka(u.persen));
    set(`${c}97`, st(u));
    set(`${c}98`, angka(u.rencana_per_1000));
  });

  // PL-9: judul baris (nama kategori), jenis biaya (jenis sub kategorinya), kolom Umum dan belum ditentukan.
  expect(data.kategori.length, "sembilan kategori di baris 58..66").toBe(9);
  data.kategori.forEach((kat, j) => {
    const r = 58 + j;
    set(`B${r}`, teks(kat.nama));
    const jenis = new Set(data.sub_kategori.filter((s) => s.kategori_id === kat.id).map((s) => s.jenis));
    expect(jenis.size, `jenis kategori ${kat.nama}`).toBe(1);
    set(`K${r}`, teks(label("jenis_akuntansi", [...jenis][0], "excel")));
    set(`I${r}`, angka(h.umum.per_kategori[kat.id]));
    set(`J${r}`, angka(h.belum_ditentukan.per_kategori[kat.id]));
  });
  set("I67", angka(h.umum.total));
  set("J67", angka(h.belum_ditentukan.total));

  // PL-11: baris per siklus (urutan siklus, lalu Umum) dan kolom Umum.
  expect(h.umum_rinci.bu_per_siklus.length, "baris 74..78").toBe(5);
  h.umum_rinci.bu_per_siklus.forEach((x, j) => {
    set(`B${74 + j}`, teks(`Langsung · ${x.siklus_id == null ? "Umum" : namaSiklus.get(x.siklus_id)}`));
    set(`I${74 + j}`, angka(x.jumlah));
  });
  set("I79", angka(h.bu_umum));

  // PL-13 K81: Σ PL-13 dibanding biaya usahatani kebun (TX-3).
  const buKebun = ix.transaksi.reduce((a, t) => a + (t.jenis === "biaya_usahatani" ? t.nilai : 0), 0);
  const beda = h.unit.reduce((a, u) => a + u.bu_total, 0) - buKebun;
  set(
    "K81",
    teks(Math.abs(beda) < 1 ? "Kontrol OK: jumlahnya sama dengan Biaya Usahatani di Dashboard" : `CEK: beda Rp${bulat(beda)} (ada transaksi berlahan ?)`),
  );
  // PL-14, PL-15, PL-16 kolom Umum
  set("I84", angka(h.umum_rinci.biaya_umum));
  set("I86", angka(h.umum_rinci.investasi));
  set("I92", angka(h.rencana_bu_tanpa_rincian));

  // Kartu lahan (PL-28 sampai PL-31), baris 126..138, jumlah 139.
  expect(kartu.baris.length, "baris kartu 126..138").toBe(13);
  kartu.baris.forEach((b, j) => {
    const r = 126 + j;
    set(`B${r}`, teks(namaSub.get(b.sub_kategori_id) ?? ""));
    set(`C${r}`, b.rencana == null ? teks("?") : angka(b.rencana));
    set(`D${r}`, angka(b.langsung));
    set(`E${r}`, angka(b.bersama));
    set(`F${r}`, angka(b.total));
    set(`G${r}`, angka(b.selisih));
    set(`H${r}`, angka(b.persen));
    set(`I${r}`, st(b));
  });
  const j = kartu.jumlah;
  set("C139", angka(j.rencana));
  set("D139", angka(j.langsung));
  set("E139", angka(j.bersama));
  set("F139", angka(j.total));
  set("G139", angka(j.rencana - j.total));
  set("H139", angka(j.rencana > 0 ? j.total / j.rencana : null));
  set("I139", teks(j.pos_belum_diketahui > 0 ? `${j.pos_belum_diketahui} pos ?` : ""));
  set("J139", teks(kartu.kontrol === "ok" ? "Kontrol OK" : "CEK: beda dengan bagian D"));
  return m;
}

export const PETA_PL_BIAYA: PetaKeluarga = dariPeta("PL biaya", Object.keys(MESIN_PL), (j) => {
  const terpilih = j.mentah.lahan_terpilih_kartu;
  if (!terpilih) throw new Error("Analisis Lahan!C123 tidak menunjuk lahan.");
  const kartu = kartuUnit(j.k, { anggaran: j.inti.anggaran, biaya_unit: j.inti.biaya_unit }, terpilih);
  return selMesinPlBiaya(j.k, j.inti.biaya_unit, kartu);
});
