/**
 * Uji alat paritas Excel (HANYA kode uji): pembaca workbook (uji/excel/baca.ts), andaian 18.11 (andaian.ts),
 * nilai acuan (acuan.ts), dan peta sel oracle (peta-sel.ts).
 *
 * Workbook acuan tidak ada di repo. Lihat uji/excel/lokasi.ts dan README (bagian Uji):
 * - SAWALA_EXCEL_ACUAN: jalur workbook.
 * - SAWALA_LEWATI_ACUAN=1: lewati uji yang butuh workbook bila berkasnya tidak ada.
 *
 * Angka yang diperiksa di sini hanya jumlah baris dan beberapa total pembanding (ATURAN-HITUNG 18), untuk
 * memastikan pembaca membaca isian dengan benar; nilai oracle tidak pernah disalin ke repo.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect, beforeAll } from "vitest";
import { nilaiTransaksi, orangHok, type DataHitung } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan } from "./excel/lokasi";
import {
  bacaWorkbook,
  andaianSawala,
  andaianTahunUsaha,
  andaianUmurPanen,
  andaianPosOperasionalKeMusimBerjalan,
  tambahJenisKegiatanLuarDaftar,
  tautkanCicilanHutang,
  tautkanHutangSewaLahan,
  TAHUN_USAHA_ACUAN,
  type HasilBaca,
} from "./excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "./excel/acuan";
import { uraiRentang } from "./excel/buku";
import { PETA_SEL, SEL_TANPA_ATURAN, SEL_DIKECUALIKAN, uraiPeta, jenisNilai, samaDenganAcuan } from "./excel/peta-sel";

const status = periksaAcuan();

describe("workbook acuan", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

// ---------------------------------------------------------------------------
// Peta sel: pemeriksaan yang tidak butuh workbook
// ---------------------------------------------------------------------------

function kunciEntri(tab: string, rentang: string): string[] {
  return uraiRentang(rentang).map((a) => kunciSel(tab, a));
}

describe("peta sel oracle (statis)", () => {
  it("kode unik, tidak ada sel ganda dalam satu kode, dan kode ada di ATURAN-HITUNG", () => {
    const aturan = readFileSync(new URL("../docs/ATURAN-HITUNG.md", import.meta.url), "utf8");
    const kodeAturan = new Set([...aturan.matchAll(/^\| ((?:[A-Z]{2})-[\d.]+) \|/gm)].map((m) => m[1]));
    const KELUARGA = new Set(["SR", "BH"]);
    const kodeDilihat = new Set<string>();
    for (const kel of PETA_SEL) {
      expect(kodeDilihat.has(kel.kode), `kode ${kel.kode} ganda`).toBe(false);
      kodeDilihat.add(kel.kode);
      expect(KELUARGA.has(kel.kode) || kodeAturan.has(kel.kode), `kode ${kel.kode} tidak ada di ATURAN-HITUNG`).toBe(true);
      expect(kel.sel.length).toBeGreaterThan(0);
      const sel = kel.sel.flatMap((e) => kunciEntri(e.tab, e.rentang));
      expect(new Set(sel).size, `sel ganda di ${kel.kode}`).toBe(sel.length);
    }
  });

  it("sel terpetakan, sel tanpa aturan, dan sel dikecualikan tidak saling tumpang tindih", () => {
    const dipetakan = new Set(uraiPeta().map((x) => kunciSel(x.tab, x.sel)));
    const tanpa = SEL_TANPA_ATURAN.flatMap((e) => kunciEntri(e.tab, e.rentang));
    const kecuali = SEL_DIKECUALIKAN.flatMap((e) => kunciEntri(e.tab, e.rentang));
    expect(new Set(tanpa).size).toBe(tanpa.length);
    expect(new Set(kecuali).size).toBe(kecuali.length);
    for (const k of tanpa) expect(dipetakan.has(k), `${k} terpetakan dan tanpa aturan`).toBe(false);
    for (const k of kecuali) expect(dipetakan.has(k) || tanpa.includes(k), `${k} dikecualikan dan dipetakan`).toBe(false);
  });

  it("label tidak memuat angka kebun (tanpa bilangan 4 digit atau lebih)", () => {
    for (const kel of PETA_SEL) for (const e of kel.sel) expect(e.label, `${kel.kode} ${e.rentang}`).not.toMatch(/\d{4,}/);
    for (const e of SEL_TANPA_ATURAN) expect(e.label).not.toMatch(/\d{4,}/);
  });

  it("perbandingan: angka bertoleransi 0,01; jenis lain sama persis", () => {
    const sel = { toleransi: 0.01 };
    expect(samaDenganAcuan({ t: "angka", v: 1 }, { t: "angka", v: 1.009 }, sel)).toBe(true);
    expect(samaDenganAcuan({ t: "angka", v: 1 }, { t: "angka", v: 1.02 }, sel)).toBe(false);
    expect(samaDenganAcuan({ t: "teks", v: "OK" }, { t: "teks", v: "OK" }, { toleransi: null })).toBe(true);
    expect(samaDenganAcuan({ t: "teks", v: "OK" }, { t: "kosong" }, { toleransi: null })).toBe(false);
    expect(samaDenganAcuan({ t: "kosong" }, { t: "kosong" }, { toleransi: null })).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Pemeriksaan yang butuh workbook
// ---------------------------------------------------------------------------

describe.skipIf(!status.ada)("nilai acuan dan kelengkapan peta (workbook)", () => {
  let acuan: Map<string, SelAcuan>;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
  });

  it("empat tab memuat 1810 sel berumus tanpa galat", () => {
    expect(acuan.size).toBe(1810);
    const galat = [...acuan.values()].filter((s) => s.nilai.t === "galat").map((s) => kunciSel(s.tab, s.sel));
    expect(galat).toEqual([]);
  });

  it("setiap sel berumus terpetakan, tanpa aturan, atau dikecualikan; dan sebaliknya", () => {
    const semua = new Set([
      ...uraiPeta().map((x) => kunciSel(x.tab, x.sel)),
      ...SEL_TANPA_ATURAN.flatMap((e) => kunciEntri(e.tab, e.rentang)),
      ...SEL_DIKECUALIKAN.flatMap((e) => kunciEntri(e.tab, e.rentang)),
    ]);
    const tidakDipetakan = [...acuan.keys()].filter((k) => !semua.has(k));
    const bukanRumus = [...semua].filter((k) => !acuan.has(k));
    expect(tidakDipetakan).toEqual([]);
    expect(bukanRumus).toEqual([]);
  });

  it("jenis yang diharapkan peta sama dengan jenis nilai tersimpan", () => {
    const beda: string[] = [];
    const periksa = (tab: string, sel: string, jenis: string, kode: string) => {
      const n = acuan.get(kunciSel(tab, sel))!.nilai;
      if (jenisNilai(n) !== jenis) beda.push(`${kode} ${tab}!${sel}: peta ${jenis}, workbook ${n.t}`);
    };
    for (const x of uraiPeta()) periksa(x.tab, x.sel, x.jenis, x.kode);
    for (const e of SEL_TANPA_ATURAN) for (const a of uraiRentang(e.rentang)) periksa(e.tab, a, e.jenis, "tanpa aturan");
    expect(beda).toEqual([]);
  });
});

describe.skipIf(!status.ada)("pembaca workbook (setia)", () => {
  let h: HasilBaca;
  let i: DataHitung;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
    i = h.data.inti;
  });

  it("jumlah baris tiap tabel", () => {
    const jumlah = (o: object) =>
      Object.fromEntries(Object.entries(o).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).length]));
    expect(jumlah(i)).toMatchObject({
      unit: 6,
      tahun_usaha: 1,
      siklus: 4,
      kategori: 9,
      sub_kategori: 33,
      satuan: 20,
      bahan: 13,
      jenis_kegiatan: 9,
      transaksi: 121,
      dana_operasional: 5,
      hutang: 2,
      aset: 4,
      penjualan: 0,
      kegiatan: 43,
      pemakaian_bahan: 8,
      anggaran_pos: 32,
      anggaran_pos_unit: 5,
    });
    expect(jumlah(h.data.tanaman)).toEqual({ tanam: 3, parameter_tanam: 1, fase_tanam: 5, jenis_kerja: 3, timeline: 0 });
    expect(i.tahun_usaha).toEqual([TAHUN_USAHA_ACUAN]);
  });

  it("lahan aktif dan luasnya", () => {
    const aktif = i.unit.filter((u) => u.aktif).map((u) => [u.kode, u.kepemilikan, u.ukuran]);
    expect(aktif).toEqual([
      ["L1", "milik", 5147],
      ["L2", "sewa", 6645],
      ["L3", "sewa", 5144],
    ]);
  });

  it("total transaksi apa adanya dan dana operasional diterima", () => {
    const total = i.transaksi.reduce((s, t) => s + (nilaiTransaksi(t) ?? 0), 0);
    expect(total).toBeCloseTo(50925000.5, 6);
    expect(i.dana_operasional.reduce((s, d) => s + d.jumlah, 0)).toBe(3_000_000);
  });

  it("peringatan hanya empat kegiatan Sumur (di luar daftar jenis kegiatan)", () => {
    expect(h.mentah.peringatan.map((p) => [p.tab, p.sel, p.jenis])).toEqual([
      ["Update Harian", "F9", "tidak_di_daftar"],
      ["Update Harian", "F11", "tidak_di_daftar"],
      ["Update Harian", "F14", "tidak_di_daftar"],
      ["Update Harian", "F23", "tidak_di_daftar"],
    ]);
    expect(h.data.luar_daftar.kegiatan_jenis.map((x) => x.kegiatan_id)).toEqual(["UH!9", "UH!11", "UH!14", "UH!23"]);
    for (const id of ["UH!9", "UH!11", "UH!14", "UH!23"]) expect(i.kegiatan.find((k) => k.id === id)?.jenis_kegiatan_id).toBeNull();
  });

  it("isian berumus dan baris yang diabaikan", () => {
    expect(h.mentah.isian_berumus).toEqual(["Update Harian!M26"]);
    expect(i.kegiatan.find((k) => k.id === "UH!26")?.porsi_hok).toBeCloseTo(0.8, 10);
    expect(h.mentah.diabaikan).toEqual(["Transaksi!1018"]);
  });

  it("Orang-HOK selesai: 78,5 per jenis (setia, Sumur tidak terekap) dan 90,5 seluruhnya", () => {
    const selesai = i.kegiatan.filter((k) => k.status === "selesai");
    const perJenis = selesai.filter((k) => k.jenis_kegiatan_id).reduce((s, k) => s + (orangHok(k) ?? 0), 0);
    const semua = selesai.reduce((s, k) => s + (orangHok(k) ?? 0), 0);
    expect(perJenis).toBeCloseTo(78.5, 10);
    expect(semua).toBeCloseTo(90.5, 10);
  });

  it("pembelian bahan memakai satuan pakai atau kemasan bahan (tanpa membedakan huruf besar)", () => {
    const beli = i.transaksi.filter((t) => t.bahan_id);
    expect(beli.length).toBe(12);
    for (const t of beli) expect(t.satuan_beli, t.id).not.toBeNull();
  });

  it("musim berjalan dan lahan kartu", () => {
    expect(i.pengaturan.siklus_berjalan_id).toBe("Daftar!D3");
    expect(i.siklus.map((s) => s.status)).toEqual(["terbuka", "terbuka", "rencana", "rencana"]);
    expect(h.mentah.lahan_terpilih_kartu).toBe("Daftar!J3");
  });

  it("tanpa andaian: transaksi belum bertahun usaha dan cicilan belum menunjuk hutang", () => {
    expect(i.transaksi.some((t) => t.tahun_usaha_id || t.hutang_id)).toBe(false);
  });
});

describe.skipIf(!status.ada)("andaian aturan Sawala (ATURAN 18.11)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  });

  it("fungsi andaian murni: data asal tidak berubah", () => {
    const sebelum = JSON.stringify(h.data);
    andaianSawala(h.data);
    andaianTahunUsaha(h.data);
    andaianUmurPanen(h.data);
    expect(JSON.stringify(h.data)).toBe(sebelum);
  });

  it("tahun usaha memuat semua siklus; transaksi dan hutang sewa ditautkan", () => {
    const d = andaianTahunUsaha(h.data).inti;
    expect(d.tahun_usaha.map((t) => [t.mulai, t.akhir])).toEqual([["2026-12-01", "2027-11-30"]]);
    expect(d.siklus.every((s) => s.tahun_usaha_id === TAHUN_USAHA_ACUAN.id)).toBe(true);
    expect(d.transaksi.filter((t) => t.tahun_usaha_id).map((t) => t.id)).toEqual(["TR-016", "TR-063", "TR-121"]);
    expect(d.hutang.filter((x) => x.tahun_usaha_id).map((x) => x.id)).toEqual(["HDO!6"]);
  });

  it("tujuh pos Operasional berpindah dari Umum ke musim berjalan", () => {
    const asal = h.data.inti.anggaran_pos;
    const hasil = andaianPosOperasionalKeMusimBerjalan(h.data).inti.anggaran_pos;
    const pindah = hasil.filter((p, n) => p.siklus_id !== asal[n].siklus_id);
    expect(pindah.length).toBe(7);
    expect(pindah.every((p) => p.siklus_id === "Daftar!D3")).toBe(true);
  });

  it("cicilan hutang dan hutang sewa ditautkan", () => {
    const d = tautkanHutangSewaLahan(tautkanCicilanHutang(h.data)).inti;
    expect(d.transaksi.filter((t) => t.hutang_id).map((t) => [t.id, t.hutang_id])).toEqual([
      ["TR-019", "HDO!2"],
      ["TR-120", "HDO!2"],
      ["TR-121", "HDO!6"],
    ]);
    expect(d.hutang.find((x) => x.id === "HDO!6")?.unit_id).toBe("Daftar!J4");
  });

  it("Sumur masuk daftar jenis kegiatan: rekap per jenis menjadi 90,5", () => {
    const d = tambahJenisKegiatanLuarDaftar(h.data).inti;
    expect(d.jenis_kegiatan.length).toBe(10);
    expect(d.kegiatan.filter((k) => !k.jenis_kegiatan_id)).toEqual([]);
    const perJenis = d.kegiatan
      .filter((k) => k.status === "selesai" && k.jenis_kegiatan_id)
      .reduce((s, k) => s + (orangHok(k) ?? 0), 0);
    expect(perJenis).toBeCloseTo(90.5, 10);
  });

  it("andaianSawala: umur panen 68 sampai 78, tanggal buka, masa manfaat, dan semua lahan ikut musim berjalan", () => {
    const d = andaianSawala(h.data);
    const p = d.tanaman.parameter_tanam.find((x) => x.siklus_id === "Daftar!D3");
    expect([p?.umur_panen_awal_hst, p?.umur_panen_akhir_hst]).toEqual([68, 78]);
    const s = d.inti.siklus.find((x) => x.id === "Daftar!D3");
    expect([s?.tanggal_buka, s?.status]).toEqual(["2026-11-14", "terbuka"]);
    expect(d.inti.pengaturan.masa_manfaat_persiapan_milik_tahun).toBe(5);
    const aktif = d.inti.unit.filter((u) => u.aktif).map((u) => u.id);
    const ikut = d.tanaman.tanam.filter((t) => t.siklus_id === "Daftar!D3").map((t) => t.unit_id);
    expect(new Set(ikut)).toEqual(new Set(aktif));
    expect(d.luar_daftar.kegiatan_jenis).toEqual([]);
  });
});
