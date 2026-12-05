/**
 * Kriteria selesai A sampai G Tahap 5 (rancangan §8.1; keputusan kritik cocok W-4, S-1, S-2, S-3): seluruh tab Analisis
 * Lahan workbook direproduksi dari DTO proyektor layar, bukan dari hasil mesin langsung.
 *
 * (a) Mode setia: bacaWorkbook → hitungIntiDariKonteks + hitungTanaman (setia: true) → `potongLahan` dan
 *     `potongKartuLahan(lahan C123)` untuk Pemodal, dengan `MasukanTanaman.setia = true` sehingga proyektor membangun
 *     ulang konteks dalam mode setia. SETIAP sel Analisis Lahan PETA_SEL dipetakan ke medan DTO; sel yang tidak
 *     terpetakan menggagalkan uji. Teks sel disusun di sini dengan adaptor Excel (`label(…,"excel")`,
 *     `labelTanaman(…,"excel")`, rumus teks kontrol Excel) dari KODE dan boolean DTO, bukan dari kalimat Sawala.
 *     Banyaknya sel cocok ditegaskan per bagian dan per kode (total 687), dan 0 beda.
 *     Tambahan W-4: G setia = G Sawala pada data workbook (pelindung, bukan pengganti).
 * (b) Aturan Sawala (`andaianSawala`): angka ATURAN 18.9 dan 18.11 dibaca dari DTO.
 * (c) DTO Kelayakan (Sawala dan setia): angka ATURAN 18.8/18.11.
 *
 * Tidak ada angka kebun di sini selain yang sudah diterbitkan di docs/ATURAN-HITUNG.md (18.8, 18.9, 18.11).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungIntiDariKonteks, label, bulat } from "@/inti/hitung";
import { hitungTanaman, labelTanaman } from "@/modul/tanaman/hitung";
import { potongLahan } from "@/modul/tanaman/tampil/lahan";
import { potongKartuLahan } from "@/modul/tanaman/tampil/kartu";
import { potongKelayakan } from "@/modul/tanaman/tampil/kelayakan";
import type { BolehTanaman, DtoKartuLahan, DtoLahan, MasukanTanaman, PantauDto } from "@/modul/tanaman/tampil/jenis";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type DataAcuan, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { uraiPeta, samaDenganAcuan, type SelPeta } from "../excel/peta-sel";
import type { NilaiSel } from "../excel/buku";

const status = periksaAcuan();
const AL = "Analisis Lahan" as const;
const KOLOM = ["C", "D", "E", "F", "G", "H"] as const;

const KOSONG: NilaiSel = { t: "kosong" };
const angka = (v: number | null | undefined): NilaiSel => (v == null ? KOSONG : { t: "angka", v });
/** Teks apa adanya (pantau: Excel menulis "" untuk fase tanpa nama). */
const teksMentah = (v: string): NilaiSel => ({ t: "teks", v });
/** Teks; kosong bila "" atau null (bagian B..G). */
const teks = (v: string | null | undefined): NilaiSel => (v == null || v === "" ? KOSONG : { t: "teks", v });
const tanggal = (v: string): NilaiSel => ({ t: "tanggal", v });

const BOLEH_SEMUA: BolehTanaman = { ubah_timeline: true, catat_tanam: true, kelola_musim: true, catat_kegiatan: true, atur_usaha: true };
const pemodal = (usaha_id: string): Penonton => ({
  peran: "pemodal",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  usaha_id,
});

/** Satu jalan mesin penuh atas data workbook, dibungkus sebagai masukan proyektor. */
function jalankan(data: DataAcuan, setia: boolean): MasukanTanaman {
  const k = buatKonteksHitung(data.inti, { hariIni: HARI_INI_WORKBOOK, setia });
  const inti = hitungIntiDariKonteks(k);
  const modul = hitungTanaman(data.tanaman, k, inti);
  return { data: data.inti, inti, modul, data_modul: data.tanaman, setia };
}

// ---------------------------------------------------------------------------
// Adaptor Excel: DTO → sel Analisis Lahan
// ---------------------------------------------------------------------------

/** AL C25: kode 'fase' = nama fase; 'panen' = nama fase panen, selain itu label Excel; kode lain = label Excel. */
function selFase(x: PantauDto): NilaiSel {
  if (x.fase.kode === "fase") return teksMentah(x.fase.nama ?? "");
  if (x.fase.kode === "panen") return teksMentah(x.fase.nama ?? labelTanaman("fase", "panen", "excel"));
  return teksMentah(labelTanaman("fase", x.fase.kode, "excel"));
}

/** AL C28: Excel menulis "sedang panen" dan "lewat" dengan huruf kecil. */
function selHariMenuju(x: PantauDto): NilaiSel {
  switch (x.panen.status) {
    case "menuju_panen":
      return angka(x.panen.hari_menuju);
    case "sedang_panen":
      return teksMentah("sedang panen");
    case "lewat":
      return teksMentah("lewat");
    default:
      return KOSONG;
  }
}

const TEKS_KEPEMILIKAN = { milik: "Milik", sewa: "Sewa" } as const;

/** Peta sel dari DTO Lahan dan Kartu lahan (Pemodal). `unitSlot` = Daftar J2:J7 (unit.urutan, aktif): tata letak saja. */
function selDariDto(dto: DtoLahan, kartu: DtoKartuLahan, unitSlot: (slot: number) => string | undefined): Map<string, NilaiSel> {
  const m = new Map<string, NilaiSel>();
  const set = (sel: string, v: NilaiSel) => m.set(kunciSel(AL, sel), v);
  const kodeUnit = new Map(dto.pantau.map((x) => [x.unit_id, x.kode]));
  const stExcel = (s: { kode: Parameters<typeof label<"status_anggaran">>[1] }) => teks(label("status_anggaran", s.kode, "excel"));

  // A. Pantau (C19:H33, I21)
  KOLOM.forEach((c, i) => {
    const x = dto.pantau[i];
    for (let r = 19; r <= 33; r++) {
      if (!x) {
        set(`${c}${r}`, KOSONG);
        continue;
      }
      const v: NilaiSel = (() => {
        switch (r) {
          case 19:
            return teksMentah(x.kode);
          case 20:
            return x.kepemilikan ? teksMentah(TEKS_KEPEMILIKAN[x.kepemilikan]) : KOSONG;
          case 21:
            return angka(x.luas_m2);
          case 22:
            return angka(x.porsi_luas);
          case 23:
            return x.tanggal_tanam ? tanggal(x.tanggal_tanam) : teksMentah("?");
          case 24:
            return angka(x.hst);
          case 25:
            return selFase(x);
          case 26:
            return x.panen.mulai ? tanggal(x.panen.mulai) : KOSONG;
          case 27:
            return x.panen.selesai ? tanggal(x.panen.selesai) : KOSONG;
          case 28:
            return selHariMenuju(x);
          case 29:
            return x.kegiatan_terakhir ? tanggal(x.kegiatan_terakhir.tanggal) : teksMentah("-");
          case 30:
            return x.kegiatan_terakhir
              ? teksMentah(`${x.kegiatan_terakhir.uraian ?? ""}${x.kegiatan_terakhir.kondisi ? ` · ${x.kegiatan_terakhir.kondisi}` : ""}`)
              : teksMentah("-");
          case 31:
            return angka(x.orang_hok);
          case 32:
            return angka(x.orang_hok_per_1000);
          default:
            return angka(x.rencana_belum_selesai);
        }
      })();
      set(`${c}${r}`, v);
    }
  });
  set("I21", angka(dto.ringkas.luas_aktif_m2));

  // B. Pemakaian bahan (B36:I51): kolom = slot lahan; baris = bahan ke-1..15 (urutan DTO = data.bahan).
  const bahan = dto.pemakaian[0]?.baris ?? [];
  KOLOM.forEach((c, i) => {
    const id = unitSlot(i + 1);
    const p = id ? dto.pemakaian.find((x) => x.unit_id === id) : undefined;
    set(`${c}36`, teks(id ? kodeUnit.get(id) : null));
    for (let j = 0; j < 15; j++) set(`${c}${37 + j}`, bahan[j] && p ? angka(p.baris[j].jumlah) : KOSONG);
  });
  for (let j = 0; j < 15; j++) {
    set(`B${37 + j}`, teks(bahan[j]?.nama));
    set(`I${37 + j}`, teks(bahan[j]?.satuan));
  }

  // C, D, E: kolom lahan = biaya.kolom (biaya_unit.unit), lalu Umum (I) dan belum (J).
  const b = dto.biaya!;
  const r = dto.rencana!;
  const lahanKolom = b.kolom.flatMap((k, i) => (k.kunci === "umum" || k.kunci === "belum" ? [] : [i]));
  const iUmum = b.kolom.findIndex((k) => k.kunci === "umum");
  const iBelum = b.kolom.findIndex((k) => k.kunci === "belum");
  expect(lahanKolom.length, "banyaknya kolom lahan").toBeLessThanOrEqual(3);
  for (let rr = 19; rr <= 119; rr++) for (const c of KOLOM.slice(lahanKolom.length)) if (rr >= 57) set(`${c}${rr}`, KOSONG);
  lahanKolom.forEach((ki, i) => {
    const c = KOLOM[i];
    const kode = teks(b.kolom[ki].kode);
    set(`${c}57`, kode);
    b.per_kategori.forEach((kat, j) => set(`${c}${58 + j}`, angka(kat.nilai[ki])));
    set(`${c}67`, angka(b.jumlah[ki]));
    set(`${c}68`, angka(b.per_1000[ki]));
    set(`${c}73`, kode);
    b.bu_langsung_per_musim.forEach((x, j) => set(`${c}${74 + j}`, angka(x.nilai[ki])));
    set(`${c}79`, angka(b.bu_langsung[ki]));
    set(`${c}80`, angka(b.bu_bersama[ki]));
    set(`${c}81`, angka(b.bu_total[ki]));
    set(`${c}82`, angka(b.bu_per_1000[ki]));
    set(`${c}83`, angka(b.porsi_bu[ki]));
    set(`${c}84`, angka(b.biaya_umum_langsung[ki]));
    set(`${c}85`, angka(b.biaya_umum_bersama[ki]));
    set(`${c}86`, angka(b.investasi_langsung[ki]));
    const e = r.baris[i];
    expect(e.unit_id, "urutan E = urutan C/D").toBe(b.kolom[ki].kunci);
    set(`${c}91`, kode);
    set(`${c}92`, angka(e.rencana));
    set(`${c}93`, angka(e.pos_belum_diketahui));
    set(`${c}94`, angka(e.realisasi));
    set(`${c}95`, angka(e.selisih));
    set(`${c}96`, angka(e.persen));
    set(`${c}97`, stExcel(e.status));
    set(`${c}98`, angka(e.rencana_per_1000));
  });
  b.per_kategori.forEach((kat, j) => {
    set(`B${58 + j}`, teks(kat.nama));
    set(`K${58 + j}`, teks(kat.jenis ? label("jenis_akuntansi", kat.jenis.kode, "excel") : null));
    set(`I${58 + j}`, angka(kat.nilai[iUmum]));
    set(`J${58 + j}`, angka(kat.nilai[iBelum]));
  });
  set("I67", angka(b.jumlah[iUmum]));
  set("J67", angka(b.jumlah[iBelum]));
  const kd3 = b.kd3!;
  set("C69", teks(kd3.cocok ? "OK" : `CEK: selisih Rp${bulat(kd3.selisih)} (ada transaksi dengan Kategori di luar daftar)`));
  b.bu_langsung_per_musim.forEach((x, j) => {
    set(`B${74 + j}`, teks(`Langsung · ${x.nama}`));
    set(`I${74 + j}`, angka(x.nilai[iUmum]));
  });
  set("I79", angka(b.bu_langsung[iUmum]));
  const kb = b.kontrol_bu!;
  set("K81", teks(kb.cocok ? "Kontrol OK: jumlahnya sama dengan Biaya Usahatani di Dashboard" : `CEK: beda Rp${bulat(kb.selisih)} (ada transaksi berlahan ?)`));
  set("I84", angka(b.biaya_umum_langsung[iUmum]));
  set("I86", angka(b.investasi_langsung[iUmum]));
  set("I92", angka(r.tanpa_rincian));

  // F. Kelayakan per lahan (C104:H119) dan parameter (C8, C9, C15, C16).
  const f = dto.kelayakan!;
  set("C8", angka(f.parameter.harga_acuan));
  set("C9", angka(f.parameter.produktivitas_acuan));
  set("C15", angka(f.parameter.n_musim));
  set("C16", angka(f.parameter.harga_proyeksi));
  KOLOM.forEach((c, i) => {
    const u = f.unit[i];
    if (!u) {
      for (let rr = 104; rr <= 119; rr++) set(`${c}${rr}`, KOSONG);
      return;
    }
    const nilai: Record<number, number | null> = {
      105: u.rencana_musim,
      106: u.bagian_persiapan,
      107: u.bagian_sewa,
      108: u.rencana_biaya,
      109: u.pos_dilewati,
      110: u.realisasi_biaya,
      111: u.realisasi_per_rencana,
      112: u.estimasi_hasil_kg,
      113: u.impas.volume_kg,
      114: u.impas.produktivitas,
      115: u.impas.rasio_aman,
      116: u.estimasi.penerimaan,
      117: u.estimasi.laba,
      118: u.estimasi.biaya_pokok_per_kg,
      119: u.estimasi.rc,
    };
    set(`${c}104`, teksMentah(kodeUnit.get(u.unit_id) ?? ""));
    for (let rr = 105; rr <= 119; rr++) set(`${c}${rr}`, angka(nilai[rr]));
  });

  // G. Kartu lahan (B126:J139): semua baris kartuUnit.
  const g = kartu.kartu!;
  expect(g.baris.length, "baris kartu 126..138").toBe(13);
  g.baris.forEach((x, j) => {
    const rr = 126 + j;
    set(`B${rr}`, teks(x.nama));
    set(`C${rr}`, x.rencana == null ? teks("?") : angka(x.rencana));
    set(`D${rr}`, angka(x.langsung));
    set(`E${rr}`, angka(x.bersama));
    set(`F${rr}`, angka(x.total));
    set(`G${rr}`, angka(x.selisih));
    set(`H${rr}`, angka(x.persen));
    set(`I${rr}`, stExcel(x.status));
  });
  const j = g.jumlah;
  set("C139", angka(j.rencana));
  set("D139", angka(j.langsung));
  set("E139", angka(j.bersama));
  set("F139", angka(j.total));
  // Selisih dan persen baris Jumlah dibaca dari medan DTO (`grafik.total`, dihitung sekali di proyektor), bukan
  // dihitung ulang di uji, agar G139/H139 benar-benar menguji DTO.
  set("G139", angka(g.grafik.total.selisih));
  set("H139", angka(g.grafik.total.rasio));
  set("I139", teks(g.pos_belum_diketahui > 0 ? `${g.pos_belum_diketahui} pos ?` : ""));
  set("J139", teks(g.kontrol!.cocok ? "Kontrol OK" : "CEK: beda dengan bagian D"));
  return m;
}

/** Bagian A..G menurut label PETA_SEL; "Parameter" (C8, C9, C15, C16) termasuk F (cocok S-1). */
function bagian(s: SelPeta): string {
  const awal = s.label.split(" › ")[0];
  return awal === "Parameter" ? "F" : awal.charAt(0);
}

const HARAP_BAGIAN = { A: 91, B: 126, C: 111, D: 98, E: 49, F: 100, G: 112 };
const HARAP_KODE: Record<string, number> = {
  "PL-1": 25, "PL-2": 12, "PL-4": 6, "PL-5": 18, "PL-6": 12, "PL-7": 12, "PL-8": 6,
  "ST-5": 126,
  "PL-9": 104, "PL-10": 6, "KD-3": 1,
  "PL-11": 53, "PL-12": 6, "PL-13": 19, "PL-14": 13, "PL-15": 7,
  "PL-16": 13, "PL-17": 6, "PL-18": 24, "PL-19": 6,
  "PL-20": 12, "PL-21": 6, "PL-22": 7, "PL-23": 12, "PL-24": 12, "PL-25": 7, "PL-26": 19, "PL-27": 25,
  "PL-28": 27, "PL-29": 42, "PL-30": 42, "PL-31": 1,
};

const dekat = (a: number | null | undefined, b: number, tol: number, pesan = "") => {
  expect(a, pesan).not.toBeNull();
  expect(Math.abs((a as number) - b), `${pesan} ${a} ≈ ${b}`).toBeLessThanOrEqual(tol);
};

describe("workbook acuan (Analisis Lahan lewat DTO)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("(a) Analisis Lahan A sampai G dari DTO, mode setia", () => {
  let acuan: Map<string, SelAcuan>;
  let baca: HasilBaca;
  let m: MasukanTanaman;
  let dto: DtoLahan;
  let kartu: DtoKartuLahan;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    baca = await bacaWorkbook(status.jalur);
    m = jalankan(baca.data, true);
    const p = pemodal(baca.data.inti.usaha_id);
    dto = potongLahan(m, p, BOLEH_SEMUA, HARI_INI_WORKBOOK, null);
    const terpilih = baca.mentah.lahan_terpilih_kartu;
    if (!terpilih) throw new Error("Analisis Lahan!C123 tidak menunjuk lahan.");
    kartu = potongKartuLahan(m, p, BOLEH_SEMUA, HARI_INI_WORKBOOK, terpilih, null)!;
  }, 120_000);

  it("setiap sel Analisis Lahan terpetakan ke DTO dan sama dengan Excel: 687 sel, per bagian dan per kode", () => {
    const unitSlot = (slot: number) => baca.data.inti.unit.find((u) => u.urutan === slot && u.aktif)?.id;
    const mesin = selDariDto(dto, kartu, unitSlot);
    const sel = uraiPeta().filter((x) => x.tab === AL);
    const beda: string[] = [];
    const cocok: SelPeta[] = [];
    for (const x of sel) {
      const a = acuan.get(kunciSel(x.tab, x.sel))!.nilai;
      const b = mesin.get(kunciSel(x.tab, x.sel));
      if (!b) beda.push(`${x.kode} ${x.sel}: tidak terpetakan ke DTO (Excel ${JSON.stringify(a)})`);
      else if (!samaDenganAcuan(a, b, x)) beda.push(`${x.kode} ${x.sel}: Excel ${JSON.stringify(a)}, DTO ${JSON.stringify(b)}`);
      else cocok.push(x);
    }
    expect(beda).toEqual([]);
    const perBagian: Record<string, number> = {};
    const perKode: Record<string, number> = {};
    for (const x of cocok) {
      perBagian[bagian(x)] = (perBagian[bagian(x)] ?? 0) + 1;
      perKode[x.kode] = (perKode[x.kode] ?? 0) + 1;
    }
    expect(perBagian).toEqual(HARAP_BAGIAN);
    expect(perKode).toEqual(HARAP_KODE);
    expect(cocok.length).toBe(687);
  });

  it("proyektor memakai mode setia dari masukan (cocok W-4): G setia sama dengan G Sawala pada data workbook", () => {
    const p = pemodal(baca.data.inti.usaha_id);
    const sawala = jalankan(baca.data, false);
    const kSawala = potongKartuLahan(sawala, p, BOLEH_SEMUA, HARI_INI_WORKBOOK, baca.mentah.lahan_terpilih_kartu!, null)!;
    expect(kSawala.kartu).toEqual(kartu.kartu);
  });

  it("DTO tidak memuat subpohon mesin", () => {
    const json = JSON.stringify({ dto, kartu });
    for (const k of ['"modul"', '"inti"', '"data_modul"', '"kelayakan_unit"', '"transaksi_id"', '"umum_rinci"']) expect(json).not.toContain(k);
  });
});

describe.skipIf(!status.ada)("(b) Analisis Lahan menurut aturan Sawala (ATURAN 18.9, 18.11) dari DTO", () => {
  let data: DataAcuan;
  let dto: DtoLahan;
  let kartu: Record<string, DtoKartuLahan>;
  beforeAll(async () => {
    data = andaianSawala((await bacaWorkbook(status.jalur)).data);
    const m = jalankan(data, false);
    const p = pemodal(data.inti.usaha_id);
    dto = potongLahan(m, p, BOLEH_SEMUA, HARI_INI_WORKBOOK, null);
    kartu = Object.fromEntries(
      data.inti.unit.filter((u) => u.aktif).map((u) => [u.kode, potongKartuLahan(m, p, BOLEH_SEMUA, HARI_INI_WORKBOOK, u.id, null)!]),
    );
  }, 120_000);

  const idDari = (kode: string) => data.inti.unit.find((u) => u.kode === kode)!.id;
  const kolom = (kode: string) => dto.biaya!.kolom.findIndex((k) => k.kunci === idDari(kode));
  const rencana = (kode: string) => dto.rencana!.baris.find((x) => x.unit_id === idDari(kode))!;
  const layak = (kode: string) => dto.kelayakan!.unit.find((x) => x.unit_id === idDari(kode))!;
  const pantau = (kode: string) => dto.pantau.find((x) => x.kode === kode)!;

  it("18.9: PL-13 L2, PL-16, PL-19 (kode status)", () => {
    dekat(dto.biaya!.bu_total[kolom("L2")], 9_914_289.44, 0.005, "PL-13 L2");
    dekat(rencana("L1").rencana, 8_645_170, 0.5, "PL-16 L1");
    dekat(rencana("L2").rencana, 11_119_550, 0.5, "PL-16 L2");
    dekat(rencana("L3").rencana, 7_145_140, 0.5, "PL-16 L3");
    expect(["L1", "L2", "L3"].map((x) => label("status_anggaran", rencana(x).status.kode, "excel"))).toEqual(["Dalam rencana", "Rencana ?", "Rencana ?"]);
  });

  it("18.11: PL-20, PL-24 L1, PL-32, PL-26, PL-27 per lahan", () => {
    const harap: Record<string, [number, number, number, number]> = {
      L1: [6_145_170, 6_360_346.11, 1_272.07, 10_110_053.89],
      L2: [7_619_550, 9_571_148.99, 1_914.23, 11_692_851.01],
      L3: [6_145_140, 7_167_662.44, 1_433.53, 9_293_137.56],
    };
    for (const [kode, [pl20, pl32, pl26, pl27]] of Object.entries(harap)) {
      const u = layak(kode);
      expect(u.ikut, kode).toBe(true);
      dekat(u.rencana_musim, pl20, 0.5, `${kode} PL-20`);
      dekat(u.perkiraan_akhir, pl32, 0.005, `${kode} PL-32`);
      dekat(u.impas.volume_kg, pl26, 0.005, `${kode} PL-26`);
      dekat(u.estimasi.laba, pl27, 0.005, `${kode} PL-27`);
      dekat(kartu[kode].perkiraan!.perkiraan_biaya_akhir, pl32, 0.005, `${kode} kartu PL-32`);
      dekat(dto.meter!.find((x) => x.kode === kode)!.perkiraan, pl32, 0.005, `${kode} meter`);
    }
    dekat(layak("L1").realisasi_biaya, 871_619.19, 0.015, "PL-24 L1");
    dekat(layak("L1").realisasi_per_rencana, 0.1418, 0.00005, "PL-24 L1 %");
  });

  it("18.11: pantau L2 panen 2027-02-07..2027-02-17, 67 hari lagi; L1/L3 belum ada tanggal tanam; PL-8 L3 = 2", () => {
    const l2 = pantau("L2");
    expect([l2.panen.mulai, l2.panen.selesai, l2.panen.hari_menuju, l2.panen.status]).toEqual(["2027-02-07", "2027-02-17", 67, "menuju_panen"]);
    expect(pantau("L1").fase.kode).toBe("belum_ada_tanggal_tanam");
    expect(pantau("L3").fase.kode).toBe("belum_ada_tanggal_tanam");
    expect(pantau("L3").rencana_belum_selesai).toBe(2);
    expect(dto.musim?.berjalan).toBe(true);
  });

  it("18.9/18.11: kartu L2 (Σ = PL-13, 1 pos belum diketahui, kontrol cocok); PL-31 untuk setiap lahan", () => {
    const g = kartu.L2.kartu!;
    dekat(g.jumlah.total, 9_914_289.44, 0.005, "kartu L2");
    expect(g.pos_belum_diketahui).toBe(1);
    expect(g.kontrol?.cocok).toBe(true);
    for (const [kode, k] of Object.entries(kartu)) {
      dekat(k.kartu!.jumlah.total, dto.biaya!.bu_total[kolom(kode)] as number, 0.01, `PL-31 ${kode}`);
      expect(k.kartu!.kontrol?.cocok, kode).toBe(true);
    }
  });

  it("18.11: angka uang Lahan dan Kelayakan tidak pernah ada di DTO Pengelola Operasional saja (rancangan §8.5)", () => {
    const m = jalankan(data, false);
    const op: Penonton = { ...pemodal(data.inti.usaha_id), peran: "pengelola" };
    const bolehOp: BolehTanaman = { ubah_timeline: true, catat_tanam: true, kelola_musim: false, catat_kegiatan: true, atur_usaha: false };
    const json = JSON.stringify({
      lahan: potongLahan(m, op, bolehOp, HARI_INI_WORKBOOK, null),
      kartu: data.inti.unit.filter((u) => u.aktif).map((u) => potongKartuLahan(m, op, bolehOp, HARI_INI_WORKBOOK, u.id, null)),
      kelayakan: potongKelayakan(m, op, HARI_INI_WORKBOOK),
    });
    // Nilai persis dari DTO Pemodal (PL-13 L2 9.914.289,44; PL-32 L2 9.571.148,99; PL-26 L2 1.914,23; PR-4 27.006.042,46).
    const pr4 = potongKelayakan(m, pemodal(data.inti.usaha_id), HARI_INI_WORKBOOK)!.proyeksi!.laba!;
    const angka = [dto.biaya!.bu_total[kolom("L2")] as number, layak("L2").perkiraan_akhir!, layak("L2").impas.volume_kg!, pr4];
    dekat(angka[0], 9_914_289.44, 0.005, "PL-13 L2");
    dekat(angka[3], 27_006_042.46, 0.005, "PR-4");
    const ada = (s: string, v: number) => new RegExp(`(?<![0-9.])${String(v).replace(".", "\\.")}(?![0-9])`).test(s);
    for (const v of angka) {
      expect(ada(JSON.stringify({ dto, kartu }), v) || ada(JSON.stringify(potongKelayakan(m, pemodal(data.inti.usaha_id), HARI_INI_WORKBOOK)), v), `kontrol positif ${v}`).toBe(true);
      expect(ada(json, v), `Operasional saja ${v}`).toBe(false);
    }
  });

  it("18.11: PL-33 musim berjalan per lahan (realisasi dan Σ maks)", () => {
    const s = data.inti.pengaturan.siklus_berjalan_id;
    const harap: Record<string, [number, number]> = { L1: [656_443.08, 6_145_170], L2: [4_449_498.46, 7_749_552], L3: [856_060.46, 6_145_140] };
    for (const [kode, [realisasi, maks]] of Object.entries(harap)) {
      const mm = kartu[kode].per_musim!.find((x) => x.siklus_id === s)!;
      dekat(mm.total.realisasi, realisasi, 0.005, `${kode} PL-33 realisasi`);
      dekat(kartu[kode].perkiraan!.bu_perkiraan, maks, 0.5, `${kode} Σ maks`);
    }
  });
});

describe.skipIf(!status.ada)("(c) DTO Kelayakan dan proyeksi (ATURAN 18.8, 18.11)", () => {
  it("Sawala: KL-2, PR-3, PR-4, PR-8, PR-9, PR-10, sudut PR-11", async () => {
    const data = andaianSawala((await bacaWorkbook(status.jalur)).data);
    const dto = potongKelayakan(jalankan(data, false), pemodal(data.inti.usaha_id), HARI_INI_WORKBOOK)!;
    expect(dto.kosong).toBeNull();
    expect(dto.isi_kurang).toEqual([]);
    dekat(dto.kelayakan!.perkiraan_biaya, 23_099_157.54, 0.005, "KL-2");
    dekat(dto.proyeksi!.biaya_total, 27_189_157.54, 0.005, "PR-3");
    dekat(dto.proyeksi!.laba, 27_006_042.46, 0.005, "PR-4");
    dekat(dto.proyeksi!.impas_ton_ha, 4.014, 0.0005, "PR-8");
    dekat(dto.bagian!.pengelola, 13_503_021.23, 0.005, "PR-9");
    dekat(dto.balik_modal, 2.133, 0.0005, "PR-10");
    const laba = dto.sensitivitas!.laba;
    dekat(laba[0][0], -6_865_957.54, 0.005, "PR-11 sudut kiri atas");
    dekat(laba[laba.length - 1][laba[0].length - 1], 269_190_842.46, 0.005, "PR-11 sudut kanan bawah");
  });

  it("setia: PR-4 dan sudut PR-11", async () => {
    const baca = await bacaWorkbook(status.jalur);
    const dto = potongKelayakan(jalankan(baca.data, true), pemodal(baca.data.inti.usaha_id), HARI_INI_WORKBOOK)!;
    dekat(dto.proyeksi!.laba, 31_348_367.17, 0.005, "PR-4 setia");
    const laba = dto.sensitivitas!.laba;
    dekat(laba[0][0], -2_523_632.83, 0.005, "PR-11 setia kiri atas");
    dekat(laba[laba.length - 1][laba[0].length - 1], 273_533_167.17, 0.005, "PR-11 setia kanan bawah");
  });
});

