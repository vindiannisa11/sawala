/**
 * Kriteria selesai Tahap 4 slice P (rancangan Tahap 4 §8.4; keputusan kritik: akuntansi W-1 langkah 7, S-10, S-11;
 * ux W-4): DTO Laporan memberi angka, status, dan teks yang sama dengan workbook Excel.
 *
 * (a) Paritas setia: bacaWorkbook → hitungInti { setia: true } → potong*(Pemodal). Daftar sel dibangun dari
 *     `uraiPeta(PETA_SEL…)` per keluarga (LB, BH, NR, AG-5..AG-9, TK-2..TK-11, DN, AK-3), lalu setiap sel dipetakan ke
 *     ruas DTO menurut tabel sel → ruas di `serah-f0.md`. Sel yang tidak dikenal pemeta MELEMPAR galat. Setiap
 *     keluarga menegaskan `beda = []` dan `cocok === N`; N statis di uji tersendiri.
 *     Dicoret: AG-10 dan AG-11 (Dashboard, diuji `dashboard.test.ts`), TK-12 dan TK-13 (sel Sorotan), keluarga aset
 *     (slice B).
 * (b) Aturan Sawala: andaianSawala → hitungInti { setia: false } → potong*; hanya angka yang sudah terbit di
 *     ATURAN-HITUNG §18 (atau jumlahnya), dibandingkan atas nilai DTO dengan toleransi (ux W-4).
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan (periksaAcuan/pastikanAcuan).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungInti, jumlahDari, label, LABEL_EXCEL, bulat, type DataHitung, type HasilHitungInti, type KonteksHitung } from "@/inti/hitung";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import {
  potongBagiHasil,
  potongHargaJual,
  potongIndeksLaporan,
  potongLaba,
  potongLaporanAnggaran,
  potongLaporanKebutuhan,
  potongNeraca,
  potongTenagaKerja,
  potongTutupBuku,
  pilihMusimTutup,
  teksIndeksTutup,
} from "@/inti/tampil/laporan";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import type {
  AngkaAnggaran,
  DtoBagiHasil,
  DtoHargaJual,
  DtoLaba,
  DtoLaporanAnggaran,
  DtoLaporanKebutuhan,
  DtoNeraca,
  DtoTenagaKerja,
} from "@/inti/tampil/laporan/jenis";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type MentahWorkbook } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan, type TabAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan, type SelPeta } from "../excel/peta-sel";
import { KOSONG, pecahAlamat, type NilaiSel } from "../excel/buku";
import { teksRumus } from "./sel/bagi-hasil";

const status = periksaAcuan();

const PEMODAL_UJI: Penonton = {
  peran: "pemodal",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  usaha_id: "uji",
};

const D: TabAcuan = "Dashboard";
const NS: TabAcuan = "Neraca & Stok Saprodi";
const AVR: TabAcuan = "Anggaran vs Realisasi";

const angka = (v: number | null | undefined): NilaiSel => (v == null ? KOSONG : { t: "angka", v });
const teks = (v: string): NilaiSel => (v === "" ? KOSONG : { t: "teks", v });
const tanggal = (v: string | null): NilaiSel => (v == null ? KOSONG : { t: "tanggal", v });

/** Sel peta untuk kode terpilih, satu kali per (tab, sel). */
function selPeta(kode: (k: string) => boolean, saring: (s: SelPeta) => boolean = () => true): SelPeta[] {
  const lihat = new Set<string>();
  return uraiPeta(PETA_SEL.filter((k) => kode(k.kode)))
    .filter(saring)
    .filter((s) => {
      const kunci = kunciSel(s.tab, s.sel);
      if (lihat.has(kunci)) return false;
      lihat.add(kunci);
      return true;
    });
}

/** Semua DTO yang dibandingkan, ditambah bahan bantu uji (urutan musim produksi, rumus acuan, label AvR). */
type Dto = {
  laba: DtoLaba;
  bh: DtoBagiHasil;
  neraca: DtoNeraca;
  ag: DtoLaporanAnggaran;
  tk: DtoTenagaKerja;
  dn: DtoLaporanKebutuhan;
  hj: DtoHargaJual;
};
type Bantu = { k: KonteksHitung; acuan: Map<string, SelAcuan>; mentah: MentahWorkbook };
type Pemeta = (s: SelPeta, dto: Dto, b: Bantu) => NilaiSel;

function tak(s: SelPeta): never {
  throw new Error(`Sel ${s.tab}!${s.sel} (${s.kode}) tidak dipetakan ke DTO Laporan`);
}

const nilaiBaris = (baris: { kode: string; nilai: number | null }[], kode: string, s: SelPeta): NilaiSel => {
  const b = baris.find((x) => x.kode === kode);
  return b ? angka(b.nilai) : tak(s);
};

// ---------------------------------------------------------------------------
// Pemeta per keluarga (tabel sel → ruas DTO, serah-f0.md)
// ---------------------------------------------------------------------------

const KOLOM_LB: Record<string, string> = { G: "LB-1", H: "LB-2", I: "LB-3", J: "LB-4", K: "LB-5" };

const petaLb: Pemeta = (s, { laba, bh }) => {
  if (s.tab !== D) return tak(s);
  const { kolom, baris } = pecahAlamat(s.sel);
  const t = laba.total;
  if (baris === 69) {
    const nilai: Record<string, number | null> = {
      G: t.penerimaan_bersih,
      H: t.bu_langsung,
      I: t.beban_persiapan,
      J: t.bagian_sewa,
      K: t.laba_usahatani,
      L: t.panen_kg,
      M: t.biaya_pokok_per_kg,
    };
    return kolom in nilai ? angka(nilai[kolom]) : tak(s);
  }
  if (s.sel === "K70") return angka(-t.biaya_umum);
  if (s.sel === "K71") return angka(t.laba_bersih_kebun);
  if (s.sel === "E80") return angka(bh.total_ditutup.laba_usahatani);
  if (kolom === "E" && baris >= 76 && baris <= 78) {
    const m = laba.semua[baris - 76];
    return m && m.ditutup ? nilaiBaris(m.baris, "LB-5", s) : KOSONG;
  }
  if (baris < 65 || baris > 67) return tak(s);
  const m = laba.semua[baris - 65];
  if (!m) return KOSONG;
  if (kolom === "B") return teks(m.nama);
  if (kolom in KOLOM_LB) return nilaiBaris(m.baris, KOLOM_LB[kolom], s);
  if (kolom === "L") return angka(m.panen_kg);
  if (kolom === "M") return angka(m.biaya_pokok_per_kg);
  return tak(s);
};

const petaBh: Pemeta = (s, { bh }, { k, acuan }) => {
  if (s.tab !== D) return tak(s);
  if (s.sel === "B74") {
    const p = bh.parameter;
    const persen = (x: number) => `${bulat(x * 100)}%`;
    const yaTidak = (b: boolean) => (b ? "Ya" : "Tidak");
    return teks(
      `Porsi Pengelola ${persen(p.porsi_pengelola)} · Pemodal ${persen(1 - p.porsi_pengelola)} · dikurangi biaya umum: ${yaTidak(p.potong_biaya_umum)}` +
        ` · dikurangi penyusutan: ${yaTidak(p.potong_penyusutan)} · Pengelola ikut tanggung rugi: ${yaTidak(p.perlakuan_rugi === "dibagi_porsi")}`,
    );
  }
  const py = bh.penyelesaian;
  if (s.sel === "I81") return py ? angka(-py.piutang_dipotong) : KOSONG;
  if (s.sel === "I82") return py ? angka(py.dibayarkan) : KOSONG;
  if (s.sel === "J82") return py && py.dibayarkan < 0 ? teks(teksRumus(acuan.get(kunciSel(D, "J82")))) : KOSONG;
  const { kolom, baris } = pecahAlamat(s.sel);
  if (baris === 80) {
    const t = bh.total_ditutup;
    const nilai: Record<string, number> = {
      F: t.bagian_biaya_umum,
      G: t.penyusutan,
      H: t.laba_musim,
      I: t.bagian_pengelola,
      J: t.bagian_pemodal,
    };
    return kolom in nilai ? angka(nilai[kolom]) : tak(s);
  }
  if (baris < 76 || baris > 78) return tak(s);
  const siklus = k.ix.musim_produksi[baris - 76];
  const m = siklus ? bh.musim.find((x) => x.siklus_id === siklus.id) : undefined;
  if (!m) return KOSONG;
  switch (kolom) {
    case "B":
      return teks(m.nama);
    case "K":
      return teks(label("keterangan_bagi_hasil", m.status.kode as never, "excel"));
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
  return tak(s);
};

const SEL_NR: Record<string, [kelompok: "lancar" | "tetap" | "lain" | "kewajiban" | "ekuitas", kode: string]> = {
  D7: ["lancar", "NR-1.1"],
  D8: ["lancar", "NR-1.2"],
  D9: ["lancar", "NR-1.3"],
  D10: ["lancar", "NR-1.4"],
  D13: ["tetap", "NR-2.1"],
  D14: ["tetap", "NR-2.2"],
  D15: ["tetap", "NR-2.3"],
  D16: ["tetap", "NR-2.4"],
  D17: ["tetap", "NR-2.5"],
  D19: ["lain", "NR-3"],
  D22: ["kewajiban", "NR-4.1"],
  D23: ["kewajiban", "NR-4.2"],
  D24: ["kewajiban", "NR-4.3"],
  D27: ["ekuitas", "NR-5.1"],
  D28: ["ekuitas", "NR-5.2"],
  D29: ["ekuitas", "NR-5.3"],
  D30: ["ekuitas", "NR-5.4"],
  D31: ["ekuitas", "NR-5.5"],
};

/** Excel E34: "SEIMBANG", atau "SELISIH " & TEXT(selisih; "#,##0") (tampilan id-ID). */
function teksKontrolDto(n: DtoNeraca): string {
  if (n.status.kode === "seimbang") return LABEL_EXCEL.status_neraca.seimbang;
  const t = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(n.selisih ?? NaN);
  return `${LABEL_EXCEL.status_neraca.selisih} ${t}`;
}

const petaNr: Pemeta = (s, { neraca: n }) => {
  if (s.tab !== NS) return tak(s);
  const aset = (k: string) => n.aset.find((x) => x.kelompok === k)!;
  const pasiva = (k: string) => n.pasiva?.find((x) => x.kelompok === k);
  // Excel IFERROR(x/E20; 0): porsi null (total aset 0) = 0.
  const porsi = (x: number | null) => angka(x ?? 0);
  const pos = SEL_NR[s.sel];
  if (pos) {
    const [kel, kode] = pos;
    const g = kel === "lancar" || kel === "tetap" || kel === "lain" ? aset(kel) : pasiva(kel);
    return g ? nilaiBaris(g.baris, kode, s) : tak(s);
  }
  switch (s.sel) {
    case "E11":
      return angka(aset("lancar").subtotal);
    case "F11":
      return porsi(aset("lancar").porsi_subtotal);
    case "E18":
      return angka(aset("tetap").subtotal);
    case "F18":
      return porsi(aset("tetap").porsi_subtotal);
    case "E19":
      return angka(aset("lain").subtotal);
    case "F19":
      return porsi(aset("lain").porsi_subtotal);
    case "E20":
      return angka(n.total_aset);
    case "F20":
      return porsi(n.porsi_total);
    case "E25":
      return angka(pasiva("kewajiban")?.subtotal ?? tak(s));
    case "E32":
      return angka(pasiva("ekuitas")?.subtotal ?? tak(s));
    case "E33":
      return angka(n.total_pasiva ?? tak(s));
    case "E34":
      return teks(teksKontrolDto(n));
  }
  return tak(s);
};

/** Baris AvR (kolom C..H) dari satu AngkaAnggaran; `tanpaRasio` untuk Belum diklasifikasi. */
function selAvr(kolom: string, a: Pick<AngkaAnggaran, "rencana" | "realisasi" | "selisih" | "rasio" | "status" | "pos_belum_diketahui">, s: SelPeta): NilaiSel {
  switch (kolom) {
    case "C":
      return angka(a.rencana);
    case "D":
      return angka(a.realisasi);
    case "E":
      return angka(a.selisih);
    case "F":
      return angka(a.rasio);
    case "G":
      return teks(label("status_anggaran", a.status.kode as never, "excel"));
    case "H":
      return angka(a.pos_belum_diketahui);
  }
  return tak(s);
}

/** AvR baris 12..53 → (kategori | sub) menurut urutan DTO, dengan label baris diketik di AvR B diperiksa. */
function barisAvr(ag: DtoLaporanAnggaran, mentah: MentahWorkbook): Map<number, { label: string; a: AngkaAnggaran }> {
  const out = new Map<number, { label: string; a: AngkaAnggaran }>();
  let r = 12;
  for (const k of ag.per_sub) {
    out.set(r++, { label: `Total ${k.kategori}`, a: k });
    for (const b of k.baris) out.set(r++, { label: b.nama, a: b });
  }
  expect(r, "baris Belum diklasifikasi").toBe(54);
  for (const [rr, x] of out) {
    const n = mentah.sel(AVR, `B${rr}`);
    expect(n.t === "teks" ? n.v : null, `AvR B${rr}`).toBe(x.label);
  }
  return out;
}

const petaAg: Pemeta = (s, { ag }, { k, mentah }) => {
  const { kolom, baris } = pecahAlamat(s.sel);
  if (s.tab === AVR) {
    if (baris >= 2 && baris <= 6) {
      const m = ag.per_musim[baris - 2];
      if (!m) return KOSONG;
      if (kolom === "A") return teks(m.nama);
      if (kolom === "B") return teks(`${m.banyak_pos} pos di Rencana Anggaran`);
      return selAvr(kolom, m, s);
    }
    if (baris === 7) return selAvr(kolom, ag.per_musim_total, s);
    if (baris >= 12 && baris <= 53) {
      const x = barisAvr(ag, mentah).get(baris);
      return x ? selAvr(kolom, x.a, s) : tak(s);
    }
    if (baris === 54) {
      const bd = ag.belum_diklasifikasi ?? tak(s);
      if (kolom === "C") return angka(bd.rencana);
      if (kolom === "D") return angka(bd.realisasi);
      if (kolom === "E") return angka(bd.selisih);
      if (kolom === "F") return KOSONG; // tanpa rasio
      if (kolom === "G") return teks(label("status_belum_diklasifikasi", bd.status.kode as never, "excel"));
      return tak(s);
    }
    if (baris === 55) return selAvr(kolom, ag.ringkas, s);
    return tak(s);
  }
  if (s.tab !== D) return tak(s);
  // AG-8 Dashboard H28:M32
  if (baris >= 28 && baris <= 32 && "HKLM".includes(kolom)) {
    const x = ag.paling_melebihi[baris - 28];
    if (!x) return kolom === "H" && baris === 28 ? teks("Tidak ada yang melebihi rencana") : KOSONG;
    if (kolom === "H") return teks(x.kategori === x.nama || x.kategori === "Lainnya" ? x.nama : `${x.nama} (${x.kategori})`);
    if (kolom === "K") return angka(x.rencana);
    if (kolom === "L") return angka(x.realisasi);
    return angka(x.lebih);
  }
  // AG-6/AG-9 Dashboard 28..38 dari G.kategori (= dashboard potongAnggaran) dan G.belum_diklasifikasi.
  if (baris === 37) {
    const bd = ag.belum_diklasifikasi ?? tak(s);
    if (kolom === "D") return angka(bd.rencana);
    if (kolom === "E") return angka(bd.realisasi);
    if (kolom === "F") return angka(bd.selisih);
    if (kolom === "G") return KOSONG;
    return tak(s);
  }
  const g = ag.kategori;
  if (baris === 38) {
    if (kolom === "D") return angka(g.total.rencana);
    if (kolom === "E") return angka(g.total.realisasi);
    if (kolom === "F") return angka(g.total.selisih);
    if (kolom === "G") return angka(g.total.rasio);
    return tak(s);
  }
  const kategori = [...k.data.kategori].sort((a, b) => a.urutan - b.urutan)[baris - 28];
  const r = kategori ? g.baris.find((x) => x.kategori_id === kategori.id) : undefined;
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

const petaTk: Pemeta = (s, { tk }) => {
  const g = tk.kegiatan;
  if (s.tab === NS) {
    const u = tk.upah ?? tak(s);
    switch (s.sel) {
      case "D49":
        return tanggal(g.awal);
      case "D50":
        return angka(g.orang_hok);
      case "D51":
        return angka(g.harian);
      case "D52":
        return angka(u.hok_dalam);
      case "D53":
        return angka(u.hok_sebelum);
      case "D54":
        return angka(u.belum_dibayar);
      case "D55":
        return angka(u.perkiraan);
    }
    return tak(s);
  }
  if (s.tab !== D) return tak(s);
  const { kolom, baris } = pecahAlamat(s.sel);
  if (baris >= 128 && baris <= 136) {
    const b = g.per_jenis[baris - 128];
    if (!b) return KOSONG;
    if (kolom === "H") return teks(b.nama);
    if (kolom === "K") return angka(b.orang_hok);
    if (kolom === "L") return angka(b.porsi ?? 0); // Excel IFERROR → 0
    return tak(s);
  }
  if (s.sel === "K137") return angka(g.total_per_jenis);
  if (s.sel === "K138") return angka(tk.upah?.per_orang_hok ?? 0); // Excel IFERROR → 0
  if (s.sel === "K139") return angka(g.olah_per_1000 ?? 0); // Excel IFERROR → 0
  return tak(s);
};

const petaDn: Pemeta = (s, { dn }) => {
  if (s.tab !== D) return tak(s);
  return nilaiBaris(dn.grafik.baris, s.kode, s);
};

/** Catatan Excel di bawah Riwayat Harga Jual (Dash H198). */
const CATATAN_TANPA_PENJUALAN = "Belum ada penjualan. Tabel terisi otomatis dari tab Panen & Penjualan.";

/** Nama musim diringkas seperti rumus Excel (teks SUBSTITUTE dibaca dari rumus sel itu sendiri). */
function ringkasNamaMusim(nama: string, rumus: string): string {
  const m = /SUBSTITUTE\(SUBSTITUTE\([^,]+,"([^"]*)",""\),"([^"]*)",""\)/.exec(rumus);
  if (!m) throw new Error(`Rumus nama musim tidak dikenali: ${rumus}`);
  return nama.split(m[1]).join("").split(m[2]).join("");
}

const petaAk3: Pemeta = (s, { hj }, { acuan }) => {
  if (s.tab !== D) return tak(s);
  if (s.sel === "H198") return hj.belum_ada_penjualan ? teks(CATATAN_TANPA_PENJUALAN) : KOSONG;
  const { kolom, baris } = pecahAlamat(s.sel);
  if (baris < 195 || baris > 197) return tak(s);
  const r = hj.musim[baris - 195];
  if (!r) return KOSONG;
  // Tampilan rupiah Excel J:M belum dipetakan (workbook belum punya penjualan): nilai bukan null → galat jelas.
  const harga = (v: number | null) => (v == null ? teks("-") : tak(s));
  switch (kolom) {
    case "H":
      return teks(ringkasNamaMusim(r.nama, acuan.get(kunciSel(s.tab, s.sel))?.rumus ?? ""));
    case "I":
      return angka(r.berat_kg);
    case "J":
      return harga(r.rata_rata);
    case "K":
      return harga(r.tertinggi);
    case "L":
      return harga(r.terendah);
    case "M":
      return harga(r.bersih_per_kg);
  }
  return tak(s);
};

const KELUARGA: { nama: string; sel: SelPeta[]; peta: Pemeta; n: number }[] = [
  { nama: "LB-1..LB-7 (laba per musim)", sel: selPeta((k) => /^LB-\d$/.test(k)), peta: petaLb, n: 37 },
  { nama: "BH, BH-1..BH-7 (bagi hasil)", sel: selPeta((k) => /^BH(-\d)?$/.test(k)), peta: petaBh, n: 30 },
  { nama: "NR (neraca)", sel: selPeta((k) => /^NR-\d(\.\d)?$/.test(k)), peta: petaNr, n: 30 },
  { nama: "AG-5..AG-9 (anggaran vs realisasi)", sel: selPeta((k) => /^AG-[5-9]$/.test(k)), peta: petaAg, n: 382 },
  { nama: "TK-2..TK-11 (tenaga kerja)", sel: selPeta((k) => /^TK-(\d|1[01])$/.test(k) && k !== "TK-1"), peta: petaTk, n: 37 },
  { nama: "DN-1..DN-6 (kebutuhan dana)", sel: selPeta((k) => /^DN-\d$/.test(k)), peta: petaDn, n: 6 },
  { nama: "AK-3 (riwayat harga jual)", sel: selPeta((k) => k === "AK-3"), peta: petaAk3, n: 19 },
];

function semuaDto(p: Penonton, hasil: HasilDashboard, hariIni: string): Dto {
  return {
    laba: potongLaba(p, hasil)!,
    bh: potongBagiHasil(p, hasil)!,
    neraca: potongNeraca(p, hasil)!,
    ag: potongLaporanAnggaran(p, hasil)!,
    tk: potongTenagaKerja(p, hasil)!,
    dn: potongLaporanKebutuhan(p, hasil, hariIni)!,
    hj: potongHargaJual(p, hasil)!,
  };
}

describe("workbook acuan (Laporan DTO)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("peta sel Laporan DTO (statis)", () => {
  it.each(KELUARGA.map((k) => [k.nama, k] as const))("%s: banyaknya sel sama dengan N", (_n, k) => {
    expect(k.sel.length).toBe(k.n);
  });

  it("peta sel oracle tidak menyusut (akuntansi S-10: laporan.test.ts tetap 1759 pembandingan)", () => {
    expect(uraiPeta().length).toBeGreaterThanOrEqual(1759);
  });
});

describe.skipIf(!status.ada)("(a) paritas setia: potong*(Pemodal) Laporan = workbook Excel", () => {
  let dto: Dto;
  let bantu: Bantu;
  beforeAll(async () => {
    const acuan = await bacaAcuan(status.jalur);
    const baca = await bacaWorkbook(status.jalur);
    const data = baca.data.inti;
    const opsi = { hariIni: HARI_INI_WORKBOOK, setia: true };
    const h = hitungInti(data, opsi);
    dto = semuaDto(PEMODAL_UJI, { data, inti: h, modul: null }, HARI_INI_WORKBOOK);
    bantu = { k: buatKonteksHitung(data, opsi), acuan, mentah: baca.mentah };
  });

  it.each(KELUARGA.map((k) => [k.nama, k] as const))("%s", (_n, k) => {
    const beda: string[] = [];
    let cocok = 0;
    for (const s of k.sel) {
      const a = bantu.acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = k.peta(s, dto, bantu);
      if (samaDenganAcuan(a.nilai, m, s)) cocok++;
      else beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, DTO ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBe(k.n);
  });

  it("G.kategori sama dengan per_sub (satu sumber dengan Dashboard)", () => {
    expect(dto.ag.kategori.baris.map((b) => b.nama)).toEqual(dto.ag.per_sub.map((k) => k.kategori));
  });
});

describe.skipIf(!status.ada)("(b) aturan Sawala: DTO Laporan sesuai ATURAN-HITUNG §18", () => {
  let data: DataHitung;
  let h: HasilHitungInti;
  let hasil: HasilDashboard;
  let dto: Dto;
  beforeAll(async () => {
    // Dibaca ulang: andaianSawala tidak boleh memengaruhi data bagian (a).
    const baca = await bacaWorkbook(status.jalur);
    data = andaianSawala(baca.data).inti;
    h = hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: false });
    hasil = { data, inti: h, modul: null };
    dto = semuaDto(PEMODAL_UJI, hasil, HARI_INI_WORKBOOK);
  });

  const dekat = (a: number | null | undefined, b: number, tol = 0.01) => {
    expect(a).not.toBeNull();
    expect(a).not.toBeUndefined();
    expect(Math.abs((a as number) - b)).toBeLessThanOrEqual(tol);
  };
  const nilai = (baris: { kode: string; nilai: number | null }[], kode: string) => baris.find((b) => b.kode === kode)?.nilai;

  it("18.5: neraca seimbang, total aset 48.318.003,5 = ekuitas; aset lancar dan tetap", () => {
    const n = dto.neraca;
    expect(n.status.kode).toBe("seimbang");
    dekat(n.total_aset, 48_318_003.5);
    dekat(n.total_pasiva, 48_318_003.5);
    const g = (k: string) => n.aset.find((x) => x.kelompok === k)!;
    dekat(nilai(g("lancar").baris, "NR-1.1"), 592_001.5);
    dekat(nilai(g("lancar").baris, "NR-1.2"), 1_204_000);
    dekat(nilai(g("lancar").baris, "NR-1.3"), 4_500_000);
    dekat(nilai(g("lancar").baris, "NR-1.4"), 13_222_002);
    dekat(g("lancar").subtotal, 19_518_003.5);
    dekat(g("tetap").subtotal, 28_800_000);
    const e = n.pasiva!.find((x) => x.kelompok === "ekuitas")!;
    dekat(nilai(e.baris, "NR-5.1"), 51_517_002);
    dekat(nilai(e.baris, "NR-5.5"), -3_198_998.5);
    dekat(n.pasiva!.find((x) => x.kelompok === "kewajiban")!.subtotal, 0);
  });

  it("18.11: laba per musim (LB-3, LB-5, LB-8, BH-2, BH-3) dan LB-7", () => {
    const l = dto.laba;
    expect(l.semua.length).toBe(3);
    const [hujan, k1, k2] = l.semua;
    expect(hujan.nama.startsWith("Musim Hujan 2026/27")).toBe(true);
    for (const m of l.semua) dekat(nilai(m.baris, "LB-3"), 1_559_295.54);
    dekat(nilai(hujan.baris, "LB-5"), -9_021_297.54);
    dekat(nilai(hujan.baris, "BH-1"), 3_198_998.5);
    dekat(nilai(hujan.baris, "BH-2"), 340_000);
    dekat(nilai(hujan.baris, "BH-3"), -12_560_296.04);
    for (const m of [k1, k2]) {
      dekat(nilai(m.baris, "LB-5"), -3_059_295.54);
      dekat(nilai(m.baris, "BH-1"), 0);
      dekat(nilai(m.baris, "BH-3"), -3_399_295.54);
    }
    dekat(l.total.laba_bersih_kebun, -18_338_887.13);
    dekat(l.total.laba_usahatani, -15_139_888.63);
    expect(l.total.biaya_pokok_per_kg).toBeNull();
    expect(l.semua.every((m) => m.biaya_pokok_per_kg === null && !m.ditutup)).toBe(true);
  });

  it("akuntansi S-11: Σ LB-8 semua musim + biaya umum belum bermusim = Σ Biaya Umum (KA-4)", () => {
    const l = dto.laba;
    const lb8 = jumlahDari(l.semua, (m) => nilai(m.baris, "BH-1") ?? 0);
    dekat(lb8 + l.total.biaya_umum_belum_bermusim, l.total.biaya_umum);
    dekat(l.total.biaya_umum, 3_198_998.5);
    dekat(l.total.biaya_umum_belum_bermusim, 0);
  });

  it("bagi hasil: belum ada musim ditutup → penyelesaian null, BH-4/BH-5/BH-7 null, kalimat kosong Pemodal", () => {
    const b = dto.bh;
    expect(b.penyelesaian).toBeNull();
    expect(b.kosong).not.toBeNull();
    expect(b.musim.every((m) => !m.ditutup && m.bagian_pengelola === null && m.sisa === null && m.lunas === null)).toBe(true);
    expect(b.musim.map((m) => m.status.kode)).toEqual(["belum_ditutup", "belum_ditutup", "belum_ditutup"]);
    expect(b.bayar).toEqual({ boleh: false, pilihan: [] });
    dekat(b.musim.find((m) => m.nama.startsWith("Musim Hujan"))!.laba_musim, -12_560_296.04);
  });

  it("18.7 dan 18.11: anggaran ringkas, per musim (andaian pos Operasional), pos belum diketahui", () => {
    const g = dto.ag;
    dekat(g.ringkas.rencana, 54_746_500);
    dekat(g.ringkas.realisasi, 50_925_000.5);
    dekat(g.ringkas.selisih, 3_821_499.5);
    dekat(g.ringkas.rasio, 0.9302, 0.0001);
    expect(g.ringkas.pos_belum_diketahui).toBe(1);
    const musim = (awal: string) => g.per_musim.find((m) => m.nama.startsWith(awal))!;
    expect(musim("Musim Hujan 2026/27").banyak_pos).toBe(21);
    dekat(musim("Musim Hujan 2026/27").rencana, 23_146_500);
    expect(musim("Umum").banyak_pos).toBe(6);
    dekat(musim("Umum").rencana, 9_100_000);
    expect(g.per_musim.find((m) => m.siklus_id == null)?.nama).toBe("Umum");
    dekat(jumlahDari(g.per_musim, (m) => m.rencana), g.per_musim_total.rencana);
    const kategori = (n: string) => g.per_sub.find((k) => k.kategori === n)!;
    dekat(kategori("Tanah").rencana, 22_500_000);
    expect(kategori("Tanah").status.kode).toBe("melebihi");
    expect(kategori("Tenaga Kerja").bertanda).toBe(true);
    expect(g.per_sub.filter((k) => k.bertanda).map((k) => k.kategori)).toEqual(["Tenaga Kerja"]);
    expect(g.href_ubah).not.toBeNull();
  });

  it("18.6: tenaga kerja (kegiatan, upah, kasbon upah)", () => {
    const t = dto.tk;
    dekat(t.kegiatan.orang_hok, 90.5);
    dekat(t.kegiatan.harian, 70.5);
    expect(t.kegiatan.hari_kerja).toBe(17);
    // ATURAN §19 no. 4: di aturan Sawala rekap per jenis selalu sama dengan TK-3 (90,5; setia 78,5).
    dekat(t.kegiatan.total_per_jenis, 90.5);
    const jenis = (n: string) => t.kegiatan.per_jenis.find((j) => j.nama === n)?.orang_hok;
    dekat(jenis("Olah lahan"), 67.5);
    dekat(jenis("Tanam"), 8);
    dekat(jenis("Semprot"), 3);
    dekat(t.kegiatan.olah_per_1000, 3.986, 0.0005);
    dekat(t.upah!.per_orang_hok, 105_390.1);
    dekat(t.upah!.hok_dalam, 74.5);
    dekat(t.upah!.hok_sebelum, 0);
    dekat(t.upah!.belum_dibayar, 0);
    expect(t.kasbon).toMatchObject({ banyak: 1, tertua: "2026-12-01" });
    dekat(t.kasbon!.total, 800_000);
  });

  it("18.8: kebutuhan dana DN-1..DN-6; Σ hutang_30 = DN-1 (akuntansi W-3)", () => {
    const k = dto.dn;
    const harap = [0, 4_169_998, 9_248_500, 4_013_330.83, -592_001.5, 16_839_827.33];
    expect(k.grafik.baris.map((b) => b.kode)).toEqual(["DN-1", "DN-2", "DN-3", "DN-4", "DN-5", "DN-6"]);
    k.grafik.baris.forEach((b, i) => dekat(b.nilai, harap[i]));
    dekat(jumlahDari(k.hutang_30, (x) => x.sisa), nilai(k.grafik.baris, "DN-1") ?? NaN);
    dekat(jumlahDari(k.sisa_tk, (x) => x.nilai), 4_169_998);
    dekat(jumlahDari(k.sisa_saprodi, (x) => x.nilai), 9_248_500);
    expect(k.boleh_kirim).toBe(true);
  });

  it("riwayat harga jual: tiga musim tanpa penjualan, nilai null, catatan belum ada penjualan", () => {
    const j = dto.hj;
    expect(j.musim.length).toBe(3);
    expect(j.musim.every((m) => m.berat_kg === 0 && m.rata_rata === null && m.tertinggi === null && m.terendah === null && m.bersih_per_kg === null)).toBe(true);
    expect(j.belum_ada_penjualan).toBe(true);
  });

  it("indeks: kalimat neraca 'Total aset Rp 48.318.004 · seimbang' (ux W-4) dan baris tutup buku", () => {
    const ix = potongIndeksLaporan(PEMODAL_UJI, hasil, HARI_INI_WORKBOOK);
    const butir = ix.kelompok.flatMap((g) => g.butir);
    expect(butir.find((b) => b.kode === "neraca")?.ringkas).toBe("Total aset Rp 48.318.004 · seimbang");
    // Butir wajib yang gagal dihitung dengan periksaTutup murni pada T = hariIni (sama dengan pratinjau di bawah).
    const id = pilihMusimTutup(hasil, null)!;
    const pr = pratinjauTutup({ data, hariIni: HARI_INI_WORKBOOK, siklus_id: id, tanggal: HARI_INI_WORKBOOK });
    const gagal = pr.periksa.filter((b) => b.tingkat === "wajib" && !b.lulus).length;
    expect(butir.find((b) => b.kode === "tutup_buku")?.ringkas).toBe(
      teksIndeksTutup({ ada_terbuka: true, musim: data.siklus.find((s) => s.id === id)!.nama, menghalangi: gagal }),
    );
    expect(butir.find((b) => b.kode === "harga_jual")?.ringkas).toBeTruthy();
  });

  it("tutup buku: musim terbuka paling awal terpilih; tanpa pratinjau tidak ada formulir", () => {
    const t = potongTutupBuku(PEMODAL_UJI, hasil, HARI_INI_WORKBOOK)!;
    expect(t.mode).toBe("terbuka");
    expect(t.musim?.nama.startsWith("Musim Hujan 2026/27")).toBe(true);
    expect(t.periksa).toEqual([]);
    expect(t.formulir).toBeNull();
    expect(t.konfirmasi).toBeNull();
    expect(t.boleh_tutup).toBe(false);
    dekat(t.bagi_hasil?.laba_musim, -12_560_296.04);
    expect(t.bagi_hasil?.bagian_pengelola).toBeNull();
  });

  it("tutup buku dengan pratinjau: butir periksa berurutan; angka dari pratinjau bila boleh, hidup bila tidak", () => {
    const id = pilihMusimTutup(hasil, null)!;
    const pratinjau = pratinjauTutup({ data, hariIni: HARI_INI_WORKBOOK, siklus_id: id, tanggal: HARI_INI_WORKBOOK });
    const t = potongTutupBuku(PEMODAL_UJI, hasil, HARI_INI_WORKBOOK, { musim: id, tanggal: HARI_INI_WORKBOOK, pratinjau })!;
    expect(t.periksa.length).toBeGreaterThan(0);
    // Urutan: wajib gagal, saran gagal, wajib lulus, info; saran lulus dibuang.
    const peringkat = (b: (typeof t.periksa)[number]) =>
      b.tingkat === "wajib" && !b.lulus ? 0 : b.tingkat === "saran" && !b.lulus ? 1 : b.tingkat === "wajib" ? 2 : 3;
    const urut = t.periksa.map(peringkat);
    expect(urut).toEqual([...urut].sort((a, b) => a - b));
    expect(t.periksa.some((b) => b.tingkat === "saran" && b.lulus)).toBe(false);
    expect(t.periksa.every((b) => b.lulus || b.href === null || b.href.startsWith("/k/uji/"))).toBe(true);
    expect(t.boleh_tutup).toBe(pratinjau.boleh);
    if (pratinjau.boleh) {
      expect(t.formulir?.sidik).toBe(pratinjau.sidik);
      expect(t.konfirmasi).not.toBeNull();
    } else {
      expect(t.konfirmasi).toBeNull();
      dekat(t.bagi_hasil?.laba_musim, -12_560_296.04);
    }
  });
});
