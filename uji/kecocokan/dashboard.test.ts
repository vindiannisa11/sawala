/**
 * Kriteria selesai Tahap 3 (rancangan Tahap 3 §7.1; keputusan kritik cocok W-1, W-2, S-10): DTO Dashboard
 * (`potongDashboard`) memberi status dan angka yang sama dengan Dashboard Excel.
 *
 * (a) Paritas setia: bacaWorkbook → hitungInti { setia: true } → potongDashboard(Pemodal). Daftar sel dibangun dari
 *     `uraiPeta(PETA_SEL…)` (tab Dashboard), sel dipetakan ke ruas DTO menurut kode (kartu, sorotan, kontrol, DN) atau
 *     `kategori_id` (anggaran), dan sel yang tidak dikenal pemeta MELEMPAR galat. Setiap keluarga menegaskan
 *     `beda = []` dan `cocok === N`.
 * (b) Aturan Sawala: andaianSawala → hitungInti { setia: false } → potongDashboard; hanya angka yang sudah terbit di
 *     ATURAN-HITUNG §18 yang ditulis di sini. Invarian Lengkapi hanya diuji di mode Sawala (cocok S-10).
 *
 * Kalimat Excel (baris 7/11, J15:J24) tetap diuji `uji/kecocokan/{kartu,sorotan}.test.ts` (D-2); di sini hanya B4.
 * Nilai acuan dibaca dari workbook saat uji berjalan.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { hitungInti, label, teksRingkasanSorotan, type DataHitung, type HasilHitungInti } from "@/inti/hitung";
import { potongDashboard } from "@/inti/tampil/dashboard/potong";
import { potongLengkapi } from "@/inti/tampil/dashboard/lengkapi";
import type { DtoDashboard, Penonton } from "@/inti/tampil/dashboard/jenis";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan, type SelPeta } from "../excel/peta-sel";
import { KOSONG, pecahAlamat, type NilaiSel } from "../excel/buku";

const status = periksaAcuan();

const PEMODAL_UJI: Penonton = {
  peran: "pemodal",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  usaha_id: "uji",
};

const angka = (v: number | null | undefined): NilaiSel => (v == null ? KOSONG : { t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });
const tanggal = (v: string): NilaiSel => ({ t: "tanggal", v });

function selDashboard(kode: (k: string) => boolean, saring: (s: SelPeta) => boolean = () => true): SelPeta[] {
  const lihat = new Set<string>();
  return uraiPeta(PETA_SEL.filter((k) => kode(k.kode)))
    .filter((s) => s.tab === "Dashboard" && saring(s))
    .filter((s) => {
      const kunci = kunciSel(s.tab, s.sel);
      if (lihat.has(kunci)) return false;
      lihat.add(kunci);
      return true;
    });
}

type Pemeta = (s: SelPeta, dto: DtoDashboard, d: DataHitung) => NilaiSel;

function tak(s: SelPeta): never {
  throw new Error(`Sel ${s.tab}!${s.sel} (${s.kode}) tidak dipetakan ke DTO`);
}

// ---------------------------------------------------------------------------
// Pemeta per keluarga
// ---------------------------------------------------------------------------

const petaKa: Pemeta = (s, dto) => {
  const k = dto.kartu.find((x) => x.kode === s.kode);
  return k ? angka(k.nilai) : tak(s);
};

const petaSr: Pemeta = (s, dto) => {
  if (s.sel === "B4") return teks(teksRingkasanSorotan(dto.ringkasan, "excel"));
  const sr = dto.sorotan.find((x) => x.kode === s.kode);
  if (!sr) return tak(s);
  const { kolom } = pecahAlamat(s.sel);
  if (kolom === "B") return teks(label("status_sorotan", sr.status, "excel"));
  if (kolom === "G") return sr.kode === "SR-8" && sr.nilai == null ? teks("-") : angka(sr.nilai);
  if (kolom === "I") {
    if (sr.kode === "SR-1" || sr.kode === "SR-8") return sr.pendukung == null ? teks("-") : tanggal(String(sr.pendukung));
    if (typeof sr.pendukung === "string") return tak(s);
    return angka(sr.pendukung);
  }
  return tak(s);
};

const petaKd: Pemeta = (s, dto) => {
  const k = dto.kontrol?.find((x) => x.kode === s.kode);
  return k ? teks(label("status_kontrol", k.status, "excel")) : tak(s);
};

const petaAk: Pemeta = (s, dto) => {
  const { kolom, baris } = pecahAlamat(s.sel);
  if (baris < 53 || baris > 60 || !dto.arus) return tak(s);
  const w = dto.arus.minggu[baris - 53];
  if (!w) return KOSONG;
  if (kolom === "B") return tanggal(w.minggu);
  if (kolom === "D") return angka(w.keluar);
  if (kolom === "E") return w.masuk == null ? tak(s) : angka(w.masuk);
  if (kolom === "F") return angka(w.kumulatif);
  return tak(s);
};

const petaAg11: Pemeta = (s, dto) => {
  const { kolom, baris } = pecahAlamat(s.sel);
  if (baris < 184 || baris > 191 || !dto.arus) return tak(s);
  const w = dto.arus.minggu[baris - 184];
  if (!w) return KOSONG;
  if (kolom === "B") return tanggal(w.minggu);
  if (kolom === "D") return angka(w.kumulatif);
  if (kolom === "F") return angka(dto.arus.total_rencana);
  if (kolom === "G") return angka(w.persen_rencana);
  return tak(s);
};

const petaDo10: Pemeta = (s, dto) => {
  const { kolom, baris } = pecahAlamat(s.sel);
  const dm = dto.dana_minggu;
  if (baris === 203) {
    if (kolom === "C") return angka(dm.total.kebun);
    if (kolom === "D") return angka(dm.total.pribadi);
    if (kolom === "E") return angka(dm.total.persen_pribadi);
    return tak(s);
  }
  if (baris < 195 || baris > 202) return tak(s);
  const w = dm.minggu[baris - 195];
  if (!w) return KOSONG;
  switch (kolom) {
    case "B":
      return tanggal(w.minggu);
    case "C":
      return angka(w.kebun);
    case "D":
      return angka(w.pribadi);
    case "E":
      return angka(w.persen_pribadi);
    case "F":
      return w.status == null ? KOSONG : teks(label("status_jatah", w.status, "excel"));
  }
  return tak(s);
};

const petaDn: Pemeta = (s, dto) => {
  const b = dto.kebutuhan?.baris.find((x) => x.kode === s.kode);
  return b ? angka(b.nilai) : tak(s);
};

/** Dashboard 28..36 = kategori menurut urutan Daftar; baris DTO dicari per `kategori_id` (bukan indeks larik DTO). */
const petaAg6: Pemeta = (s, dto, d) => {
  const ag = dto.anggaran;
  if (!ag) return tak(s);
  const { kolom, baris } = pecahAlamat(s.sel);
  if (baris === 37) {
    const bd = ag.belum_diklasifikasi;
    if (kolom === "D") return angka(bd.rencana);
    if (kolom === "E") return angka(bd.realisasi);
    if (kolom === "F") return angka(bd.rencana - bd.realisasi);
    if (kolom === "G") return bd.rencana === 0 ? KOSONG : angka(bd.realisasi / bd.rencana);
    return tak(s);
  }
  if (baris === 38) {
    if (kolom === "D") return angka(ag.total.rencana);
    if (kolom === "E") return angka(ag.total.realisasi);
    if (kolom === "F") return angka(ag.total.selisih);
    if (kolom === "G") return angka(ag.total.rasio);
    return tak(s);
  }
  const kategori = [...d.kategori].sort((a, b) => a.urutan - b.urutan)[baris - 28];
  const r = kategori ? ag.baris.find((x) => x.kategori_id === kategori.id) : undefined;
  if (!r) return tak(s);
  switch (kolom) {
    case "B":
      return teks(`${r.nama}${r.bertanda ? " *" : ""}`);
    case "D":
      return angka(r.rencana);
    case "E":
      return angka(r.realisasi);
    case "F":
      return angka(r.selisih);
    case "G":
      return angka(r.rasio);
  }
  return tak(s);
};

const petaDana: Pemeta = (s, dto) => {
  if (s.sel === "K58") return angka(dto.dana.laju_per_hari);
  if (s.sel === "K59") return angka(dto.dana.cukup_hari);
  if (s.sel === "K60") return angka(dto.dana.talangan);
  return tak(s);
};

const KELUARGA: { nama: string; sel: SelPeta[]; peta: Pemeta; n: number }[] = [
  { nama: "KA (angka kartu)", sel: selDashboard((k) => /^KA-\d$/.test(k), (s) => s.jenis === "angka"), peta: petaKa, n: 8 },
  {
    nama: "SR (status, nilai, pendukung, ringkasan)",
    sel: selDashboard((k) => /^SR(-\d+)?$/.test(k), (s) => s.sel === "B4" || /^[BGI]\d+$/.test(s.sel)),
    peta: petaSr,
    n: 31,
  },
  { nama: "KD (status kontrol)", sel: selDashboard((k) => /^KD-\d+$/.test(k)), peta: petaKd, n: 10 },
  { nama: "AK-1/AK-2 (arus kas mingguan)", sel: selDashboard((k) => k === "AK-1" || k === "AK-2"), peta: petaAk, n: 32 },
  { nama: "AG-11 (biaya kumulatif)", sel: selDashboard((k) => k === "AG-11"), peta: petaAg11, n: 32 },
  { nama: "DO-10 (dana operasional per minggu)", sel: selDashboard((k) => k === "DO-10"), peta: petaDo10, n: 43 },
  { nama: "DN (kebutuhan dana)", sel: selDashboard((k) => /^DN-\d$/.test(k)), peta: petaDn, n: 6 },
  { nama: "AG-6/AG-9 (rencana vs realisasi per kategori)", sel: selDashboard((k) => k === "AG-6" || k === "AG-9"), peta: petaAg6, n: 53 },
  {
    nama: "DO-7/DO-8/DO-3 (laju, cukup, talangan)",
    sel: selDashboard((k) => k === "DO-7" || k === "DO-8" || k === "DO-3", (s) => ["K58", "K59", "K60"].includes(s.sel)),
    peta: petaDana,
    n: 3,
  },
];

describe("workbook acuan (Dashboard DTO)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel Dashboard DTO (statis)", () => {
  it.each(KELUARGA.map((k) => [k.nama, k] as const))("%s: banyaknya sel sama dengan N", (_n, k) => {
    expect(k.sel.length).toBe(k.n);
  });
});

describe.skipIf(!status.ada)("(a) paritas setia: potongDashboard(Pemodal) = Dashboard Excel", () => {
  let acuan: Map<string, SelAcuan>;
  let data: DataHitung;
  let h: HasilHitungInti;
  let dto: DtoDashboard;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    data = baca.data.inti;
    h = hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: true });
    dto = potongDashboard(PEMODAL_UJI, { data, inti: h, modul: null }, HARI_INI_WORKBOOK, {});
  });

  it.each(KELUARGA.map((k) => [k.nama, k] as const))("%s", (_n, k) => {
    const beda: string[] = [];
    let cocok = 0;
    for (const s of k.sel) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = k.peta(s, dto, data);
      if (samaDenganAcuan(a.nilai, m, s)) cocok++;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, DTO ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBe(k.n);
  });

  it("mode setia memberi tepat 8 minggu arus kas dan DO-10 (D-3: larik penuh, tanpa jendela)", () => {
    expect(dto.arus?.minggu.length).toBe(8);
    expect(dto.dana_minggu.minggu.length).toBe(8);
  });
});

describe.skipIf(!status.ada)("(b) aturan Sawala: potongDashboard sesuai ATURAN-HITUNG §18", () => {
  let data: DataHitung;
  let h: HasilHitungInti;
  let dto: DtoDashboard;
  beforeAll(async () => {
    // Dibaca ulang: andaianSawala tidak boleh memengaruhi data bagian (a).
    const baca = await bacaWorkbook(status.jalur);
    data = andaianSawala(baca.data).inti;
    h = hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: false });
    dto = potongDashboard(PEMODAL_UJI, { data, inti: h, modul: null }, HARI_INI_WORKBOOK, {});
  });

  const dekat = (a: number | null | undefined, b: number, tol = 0.01) => {
    expect(a).not.toBeNull();
    expect(Math.abs((a as number) - b)).toBeLessThanOrEqual(tol);
  };
  const kartu = (k: string) => dto.kartu.find((x) => x.kode === k)!;
  const sorotan = (k: string) => dto.sorotan.find((x) => x.kode === k)!;

  it("18.1: nilai KA-1..KA-8 dan keterangannya", () => {
    const nilai: Record<string, number> = {
      "KA-1": 51_517_002,
      "KA-2": 48_318_003.5,
      "KA-3": 17_722_002,
      "KA-4": 3_198_998.5,
      "KA-5": 0,
      "KA-6": 592_001.5,
      "KA-7": 1_204_000,
      "KA-8": 0,
    };
    expect(dto.kartu.map((k) => k.kode)).toEqual(Object.keys(nilai));
    for (const [k, v] of Object.entries(nilai)) dekat(kartu(k).nilai, v);
    expect(kartu("KA-2").keterangan).toBe("ekuitas 100% · neraca seimbang");
    expect(kartu("KA-3").keterangan).toBe("73% dari rencana biaya usahatani");
    expect(kartu("KA-6").keterangan).toBe("cukup ±4 hari");
    expect(kartu("KA-5").keterangan).toBe("tidak ada hutang tersisa");
  });

  it("18.2: DO-10 per minggu (dicari menurut tanggal), total, laju, cukup, jatah minggu ini", () => {
    const minggu = (t: string) => {
      const w = dto.dana_minggu.minggu.find((x) => x.minggu === t);
      expect(w, t).toBeDefined();
      return w!;
    };
    const harap: [string, number, number, string][] = [
      ["2026-11-16", 375_500, 267_000, "Dalam jatah"],
      ["2026-11-23", 549_499.5, 759_000, "Melebihi jatah"],
      ["2026-11-30", 278_999, 178_000, "Dalam jatah"],
    ];
    for (const [t, kebun, pribadi, st] of harap) {
      const w = minggu(t);
      dekat(w.kebun, kebun);
      dekat(w.pribadi, pribadi);
      expect(w.status_label).toBe(st);
    }
    dekat(dto.dana_minggu.total.kebun, 1_203_998.5);
    dekat(dto.dana_minggu.total.pribadi, 1_204_000);
    dekat(dto.dana.laju_per_hari, 133_777.69);
    dekat(dto.dana.cukup_hari, 4.43, 0.005);
    expect(sorotan("SR-2").keterangan).toContain("cukup ±4 hari");
    expect(sorotan("SR-2").keterangan).toContain("80%");
    dekat(dto.ubin.jatah.pribadi, 178_000);
    expect(dto.ubin.jatah.status_label).toBe("Dalam jatah");
    expect(dto.dana_minggu.minggu.map((w) => w.minggu)).toEqual(dto.arus?.minggu.map((w) => w.minggu));
  });

  it("18.3: arus kas 4 minggu, keluar dan kumulatif, persen rencana, minggu berjalan", () => {
    const arus = dto.arus!;
    expect(arus.minggu.length).toBe(4);
    const keluar = [14_000_000, 15_107_500, 13_630_499.5, 8_187_001];
    const kumulatif = [14_000_000, 29_107_500, 42_737_999.5, 50_925_000.5];
    arus.minggu.forEach((w, i) => {
      dekat(w.keluar, keluar[i]);
      dekat(w.kumulatif, kumulatif[i]);
      expect(w.masuk).toBe(0);
    });
    dekat(arus.minggu[3].persen_rencana, 0.9302, 0.0001);
    dekat(arus.total_rencana, 54_746_500);
    expect(arus.ada_masuk).toBe(false);
    expect(arus.minggu.map((w) => w.berjalan)).toEqual([false, false, false, true]);
    expect(arus.minggu[3].minggu).toBe("2026-11-30");
  });

  it("18.7: anggaran per kategori (status, bertanda) dan total", () => {
    const ag = dto.anggaran!;
    dekat(ag.total.rencana, 54_746_500);
    dekat(ag.total.realisasi, 50_925_000.5);
    dekat(ag.total.rasio, 0.9302, 0.0001);
    const harap: [string, number, number, string][] = [
      ["Tanah", 22_500_000, 23_500_000, "melebihi"],
      ["Tenaga Kerja", 5_000_000, 7_430_002, "rencana_belum_lengkap"],
      ["Saprodi", 14_940_500, 5_792_000, "dalam_rencana"],
      ["Alat", 3_100_000, 3_700_000, "melebihi"],
      ["Infrastruktur", 1_500_000, 1_600_000, "melebihi"],
      ["Sewa", 4_500_000, 4_500_000, "sesuai"],
      ["Operasional", 3_206_000, 2_698_998.5, "dalam_rencana"],
      ["Kerugian", 0, 500_000, "tidak_dianggarkan"],
      ["Kasbon Pengelola", 0, 1_204_000, "piutang"],
    ];
    expect(ag.baris.map((b) => b.nama)).toEqual(harap.map((x) => x[0]));
    for (const [nama, rencana, realisasi, st] of harap) {
      const b = ag.baris.find((x) => x.nama === nama)!;
      dekat(b.rencana, rencana);
      dekat(b.realisasi, realisasi);
      expect(b.status, nama).toBe(st);
      expect(b.status_label).toBe(label("status_anggaran", b.status));
    }
    expect(ag.baris.filter((b) => b.bertanda).map((b) => b.nama)).toEqual(["Tenaga Kerja"]);
    expect(ag.pos_belum_diketahui).toBe(1);
    expect(dto.arus?.rencana_belum_lengkap).toBe(true);
  });

  it("18.8: kebutuhan dana DN-1..DN-6 (bertanda apa adanya)", () => {
    const harap = [0, 4_169_998, 9_248_500, 4_013_330.83, -592_001.5, 16_839_827.33];
    expect(dto.kebutuhan?.baris.map((b) => b.kode)).toEqual(["DN-1", "DN-2", "DN-3", "DN-4", "DN-5", "DN-6"]);
    dto.kebutuhan!.baris.forEach((b, i) => dekat(b.nilai, harap[i]));
    dekat(dto.kebutuhan!.perlu, 16_839_827.33);
  });

  it("18.10: status sorotan, ringkasan, kalimat SR-5/SR-6/SR-7, sepuluh kontrol OK", () => {
    const harap = ["ok", "perhatian", "ok", "perhatian", "perhatian", "perhatian", "perhatian", "ok", "perhatian", "ok"];
    harap.forEach((st, i) => expect(sorotan(`SR-${i + 1}`).status, `SR-${i + 1}`).toBe(st));
    expect(dto.sorotan.length).toBe(10);
    expect(dto.ringkasan).toEqual({ kritis: 0, perhatian: 6, teks: "6 hal perlu perhatian" });
    expect(sorotan("SR-5").keterangan).toBe("2 sub kategori melebihi rencana · 5 tidak dianggarkan · 1 pos rencana belum lengkap");
    expect(sorotan("SR-6").keterangan).toContain("Roundup");
    expect(sorotan("SR-6").keterangan).toContain("Marshal 25DS");
    expect(sorotan("SR-7").keterangan.startsWith("L1, L3")).toBe(true);
    // Urutan tampil (cocok S-8): PERHATIAN dulu, lalu OK; dalam satu status menurut nomor.
    expect(dto.sorotan.map((s) => s.kode)).toEqual(["SR-2", "SR-4", "SR-5", "SR-6", "SR-7", "SR-9", "SR-1", "SR-3", "SR-8", "SR-10"]);
    expect(dto.kontrol?.length).toBe(10);
    expect(dto.kontrol?.every((k) => k.status === "ok" && k.keterangan == null && k.href == null)).toBe(true);
  });

  it("musim terbuka hanya musim produksi; saldo rugi 0 tidak ditampilkan", () => {
    // Siklus persiapan yang juga "terbuka" tidak ikut (D-13); nama musim dibaca dari workbook.
    expect(dto.musim.terbuka.length).toBe(1);
    expect(dto.musim.terbuka[0].nama.startsWith("Musim Hujan 2026/27")).toBe(true);
    expect(data.siklus.filter((s) => s.status === "terbuka").length).toBeGreaterThanOrEqual(1);
    expect(dto.musim.saldo_rugi_dibawa).toBeNull();
  });

  it("Lengkapi: L-19 = 1, L-30 = 2, dan empat invarian (cocok S-10: hanya mode Sawala)", () => {
    const hasil = { data, inti: h, modul: null };
    const semua = potongLengkapi(PEMODAL_UJI, hasil, {}, { batasContoh: 10_000 })!;
    const butir = (k: string) => semua.butir.find((b) => b.kode === k);
    expect(butir("L-19")?.banyak).toBe(1);
    expect(butir("L-30")?.banyak).toBe(2);
    const sr = (k: string) => h.sorotan.sorotan.find((s) => s.kode === k)!;
    // SR-10 nilai = |L-1 ∪ L-2 ∪ L-3 ∪ L-4| (unik per transaksi). Pada workbook keduanya 0 (SR-10 OK, ATURAN 18.10):
    // prasyarat ini ditegaskan agar sifat vakumnya tampak; invarian pada data tidak kosong diuji di bawah.
    const ids = idsBelumLengkap(semua);
    expect(sr("SR-10").nilai).toBe(0);
    expect(ids.size).toBe(0);
    expect(ids.size).toBe(sr("SR-10").nilai);
    // Silang dengan pembanding terpisah: rincian SR-10 dari mesin hitung, bukan predikat yang sama dengan lengkapi.ts.
    expect(new Set(sr("SR-10").rincian)).toEqual(ids);
    expect(butir("L-30")?.banyak ?? 0).toBe(sr("SR-7").nilai);
    expect(butir("L-19")?.banyak ?? 0).toBe(sr("SR-5").hitungan.pos_belum_diketahui);
    // Di dashboard contoh dibatasi 3, banyak tetap penuh.
    for (const b of dto.lengkapi!.butir) {
      expect(b.contoh.length).toBeLessThanOrEqual(3);
      expect(b.banyak).toBe(butir(b.kode)!.banyak);
    }
  });

  it("Lengkapi: SR-10 = |L-1..L-4| = rincian pada salinan workbook yang dimutasi (dua transaksi belum lengkap)", () => {
    const ubah = structuredClone(data);
    // SR-10 = 0 pada workbook, jadi setiap transaksi lengkap. Satu transaksi dibuat tanpa sub kategori; satu lagi yang
    // sudah berkuantitas dibuat tanpa satuan (kuantitas dan harga tidak disentuh, jadi TX-1 tidak berubah).
    const tanpaSatuan = ubah.transaksi.find((t) => t.kuantitas != null && t.satuan_id != null)!;
    const tanpaSub = ubah.transaksi.find((t) => t !== tanpaSatuan && t.sub_kategori_id != null)!;
    expect(tanpaSatuan).toBeDefined();
    expect(tanpaSub).toBeDefined();
    tanpaSub.sub_kategori_id = null;
    tanpaSatuan.satuan_id = null;
    const hu = hitungInti(ubah, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const lu = potongLengkapi(PEMODAL_UJI, { data: ubah, inti: hu, modul: null }, {}, { batasContoh: 10_000 })!;
    const sr10 = hu.sorotan.sorotan.find((s) => s.kode === "SR-10")!;
    const ids = idsBelumLengkap(lu);
    expect(sr10.nilai).toBe(2);
    expect(ids.size).toBe(2);
    expect(ids).toEqual(new Set([tanpaSub.id, tanpaSatuan.id]));
    expect(new Set(sr10.rincian)).toEqual(ids);
  });
});

/** Gabungan id contoh L-1..L-4 (unik per transaksi). */
function idsBelumLengkap(l: NonNullable<ReturnType<typeof potongLengkapi>>): Set<string> {
  return new Set(["L-1", "L-2", "L-3", "L-4"].flatMap((k) => l.butir.find((b) => b.kode === k)?.contoh.map((c) => c.id) ?? []));
}
