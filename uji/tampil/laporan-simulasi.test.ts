/**
 * Paritas DTO Laporan untuk musim yang SUDAH DITUTUP terhadap angka simulasi dua musim §8.1 (rancang-tahap4 §8.1;
 * temuan tinjauan "angka Laporan musim ditutup tidak pernah dibandingkan"). Uji mesin
 * (`uji/hitung/simulasi-dua-musim.test.ts`) membuktikan `hasil.inti`; berkas ini membuktikan bahwa proyektor
 * (`potongLaba`, `potongBagiHasil`, `potongNeraca`, `potongTutupBuku`) meneruskan angka itu tanpa salah pilih ruas,
 * termasuk logika proyektor sendiri: `penyelesaian`, `sisa`/`lunas`, `kini`, dan pilihan lembar bayar.
 *
 * Setiap keluarga menghitung banyaknya ruas yang dibandingkan dan menegaskan N tetap, supaya penyusutan cakupan
 * ketahuan (seperti bagian (a) `uji/kecocokan/laporan-pembukuan.test.ts`).
 *
 * Bagian akhir: temuan tinjauan lain yang murni proyektor (lembar bayar sisa 0,5..0,99; tautan biaya umum per sub;
 * kotak centang musim berjalan; musim rencana).
 */
import { describe, it, expect } from "vitest";
import type { DataHitung, HasilNeraca } from "@/inti/hitung";
import { label } from "@/inti/hitung/label";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { potongBagiHasil } from "@/inti/tampil/laporan/bagi-hasil";
import { potongLaba } from "@/inti/tampil/laporan/laba";
import { potongNeraca } from "@/inti/tampil/laporan/neraca";
import { potongTutupBuku } from "@/inti/tampil/laporan/tutup-buku";
import { potongIndeksLaporan } from "@/inti/tampil/laporan/indeks";
import { teksIndeksTutup } from "@/inti/tampil/laporan/teks";
import { hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import type { DtoNeraca, MusimBagiHasil, MusimLaba } from "@/inti/tampil/laporan/jenis";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import {
  HARAPAN_BAGI_HASIL,
  HARAPAN_BAYAR,
  HARAPAN_KEPUTUSAN_26,
  HARAPAN_LABA,
  HARAPAN_NERACA,
  HARI_INI_LANGKAH,
  MUSIM_KETIGA_SIMULASI,
  PENGEMBALIAN_SIMULASI,
  TUTUP_SIMULASI,
  USAHA_SIMULASI,
  musimSimulasi,
  transaksiSimulasi,
  type HarapanNeraca,
  type LangkahSimulasi,
} from "../bantu/simulasi-dua-musim";
import { dataLangkahSimulasi, hasilDashboardSimulasi, hasilLangkahSimulasi, tutupSimulasi } from "../bantu/simulasi-jalan";

const DASAR = `/k/${USAHA_SIMULASI}`;
const PEMODAL: Penonton = {
  peran: "pemodal",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  usaha_id: USAHA_SIMULASI,
};

const DATA = dataLangkahSimulasi();
/** Langkah sesudah tutup s1 (s1 ditutup) dan sesudah tutup s2 (s1 dan s2 ditutup). */
const SESUDAH_S1: LangkahSimulasi[] = ["B", "C", "D", "E0", "E1", "E2"];
const SESUDAH_S2 = ["D", "E0", "E1", "E2"] as const;

/** Pembanding yang menghitung ruas yang cocok (satu `expect` per ruas, dengan label). */
function pembanding() {
  let cocok = 0;
  return {
    sama(label: string, aktual: unknown, harapan: unknown) {
      expect(aktual, label).toEqual(harapan);
      cocok++;
    },
    get cocok() {
      return cocok;
    },
  };
}

const musimLaba = (h: HasilDashboard, id: string): MusimLaba => {
  const m = potongLaba(PEMODAL, h)!.semua.find((x) => x.siklus_id === id);
  if (!m) throw new Error(`musim ${id} tidak ada di DTO laba`);
  return m;
};
const musimBh = (h: HasilDashboard, id: string): MusimBagiHasil => {
  const m = potongBagiHasil(PEMODAL, h)!.musim.find((x) => x.siklus_id === id);
  if (!m) throw new Error(`musim ${id} tidak ada di DTO bagi hasil`);
  return m;
};
const nilaiBaris = (m: MusimLaba, kode: string) => m.baris.find((b) => b.kode === kode)?.nilai;

/** Oracle kode NR → ruas neraca (ditulis ulang di sini, tidak mengimpor peta proyektor). */
const NR: Record<string, keyof HasilNeraca> = {
  "NR-1.1": "kas_dana_operasional",
  "NR-1.2": "piutang_pengelola",
  "NR-1.3": "sewa_dibayar_di_muka",
  "NR-1.4": "biaya_tanaman_dalam_proses",
  "NR-2.1": "tanah",
  "NR-2.2": "alat",
  "NR-2.3": "infrastruktur",
  "NR-2.4": "investasi_lainnya",
  "NR-2.5": "akumulasi_penyusutan",
  "NR-3": "aset_lain_dari_hutang",
  "NR-4.1": "hutang_tanah",
  "NR-4.2": "hutang_sewa",
  "NR-4.3": "hutang_lainnya",
  "NR-4.4": "hutang_bagi_hasil",
  "NR-5.1": "modal_disetor",
  "NR-5.2": "penerimaan_panen",
  "NR-5.3": "panen_diserahkan",
  "NR-5.4": "biaya_pokok_musim_selesai",
  "NR-5.5": "beban_umum_dan_penyusutan",
  "NR-5.6": "bagian_laba_pengelola",
};

/** Seluruh DTO neraca Pemodal = harapan: 20 baris, 5 subtotal, total aset, total pasiva, selisih, status (29 ruas). */
function bandingNeraca(p: ReturnType<typeof pembanding>, l: string, n: DtoNeraca, harapan: HarapanNeraca) {
  for (const k of [...n.aset, ...(n.pasiva ?? [])]) {
    for (const b of k.baris) p.sama(`${l} ${b.kode}`, b.nilai, harapan[NR[b.kode] as keyof HarapanNeraca]);
  }
  p.sama(`${l} NR-1`, n.aset[0].subtotal, harapan.aset_lancar);
  p.sama(`${l} NR-2`, n.aset[1].subtotal, harapan.aset_tetap);
  p.sama(`${l} NR-3 subtotal`, n.aset[2].subtotal, harapan.aset_lain_dari_hutang);
  p.sama(`${l} NR-4`, n.pasiva![0].subtotal, harapan.kewajiban);
  p.sama(`${l} NR-5`, n.pasiva![1].subtotal, harapan.ekuitas);
  p.sama(`${l} total aset`, n.total_aset, harapan.total_aset);
  p.sama(`${l} total pasiva`, n.total_pasiva, harapan.kewajiban + harapan.ekuitas);
  p.sama(`${l} selisih`, n.selisih, harapan.selisih);
  p.sama(`${l} status`, n.status.kode, harapan.status);
}

// ---------------------------------------------------------------------------
// Paritas musim ditutup
// ---------------------------------------------------------------------------

describe("paritas DTO Laporan musim ditutup = simulasi §8.1 (Pemodal)", () => {
  it("Laba: LB-1..LB-5, BH-1..BH-3, panen, status setiap musim ditutup di setiap langkah sesudah tutupnya", () => {
    const p = pembanding();
    for (const [id, langkah] of [
      ["s1", SESUDAH_S1],
      ["s2", SESUDAH_S2],
    ] as const) {
      const lb = HARAPAN_LABA[id];
      const bh = HARAPAN_BAGI_HASIL[id];
      for (const l of langkah) {
        const m = musimLaba(hasilLangkahSimulasi(DATA, l), id);
        const t = `${l} ${id}`;
        p.sama(`${t} ditutup`, [m.ditutup, m.dari_tutup_buku], [true, true]);
        p.sama(`${t} LB-1`, nilaiBaris(m, "LB-1"), lb.penerimaan_bersih);
        p.sama(`${t} LB-2`, nilaiBaris(m, "LB-2"), lb.bu_langsung);
        p.sama(`${t} LB-3`, nilaiBaris(m, "LB-3"), lb.beban_persiapan);
        p.sama(`${t} LB-4`, nilaiBaris(m, "LB-4"), lb.bagian_sewa);
        p.sama(`${t} LB-5`, nilaiBaris(m, "LB-5"), lb.laba_usahatani);
        p.sama(`${t} BH-1`, nilaiBaris(m, "BH-1"), bh.bagian_biaya_umum);
        p.sama(`${t} BH-2`, nilaiBaris(m, "BH-2"), bh.penyusutan);
        p.sama(`${t} BH-3`, nilaiBaris(m, "BH-3"), bh.laba_musim);
        p.sama(`${t} panen`, m.panen_kg, lb.panen_kg);
        p.sama(`${t} status`, m.status.kode, bh.keterangan);
      }
    }
    // (6 langkah s1 + 4 langkah s2) × 11 ruas.
    expect(p.cocok).toBe(110);
  });

  it("Bagi hasil per musim: BH-1..BH-8, BH-7, D-7 (dibayar tunai, sisa, lunas)", () => {
    const p = pembanding();
    const banding = (l: LangkahSimulasi, id: "s1" | "s2", tunai: number, sisa: number) => {
      const m = musimBh(hasilLangkahSimulasi(DATA, l), id);
      const bh = HARAPAN_BAGI_HASIL[id];
      const t = `${l} ${id}`;
      p.sama(`${t} ditutup`, [m.ditutup, m.tanggal_tutup], [true, TUTUP_SIMULASI[id]]);
      p.sama(`${t} LB-5`, m.laba_usahatani, HARAPAN_LABA[id].laba_usahatani);
      p.sama(`${t} BH-1`, m.bagian_biaya_umum, bh.bagian_biaya_umum);
      p.sama(`${t} BH-2`, m.penyusutan, bh.penyusutan);
      p.sama(`${t} BH-3`, m.laba_musim, bh.laba_musim);
      p.sama(`${t} saldo rugi awal`, m.saldo_rugi_awal, bh.saldo_rugi_awal);
      p.sama(`${t} BH-8 dasar`, m.dasar_bagi, bh.dasar_bagi);
      p.sama(`${t} saldo rugi akhir`, m.saldo_rugi_akhir, bh.saldo_rugi_akhir);
      p.sama(`${t} BH-4`, m.bagian_pengelola, bh.bagian_pengelola);
      p.sama(`${t} BH-5`, m.bagian_pemodal, bh.bagian_pemodal);
      p.sama(`${t} BH-6`, m.status.kode, bh.keterangan);
      p.sama(`${t} BH-7 dipotong`, m.piutang_dipotong, bh.piutang_dipotong);
      p.sama(`${t} BH-7 dibayarkan`, m.dibayarkan, bh.dibayarkan);
      p.sama(`${t} D-7 tunai`, m.dibayar_tunai, tunai);
      p.sama(`${t} D-7 sisa`, m.sisa, sisa);
      p.sama(`${t} lunas`, m.lunas, Math.abs(sisa) < 1);
      p.sama(`${t} parameter`, m.parameter, { porsi_pengelola: 0.4, perlakuan_rugi_label: label("perlakuan_rugi", "dibawa") });
    };
    // s1 rugi: dibayarkan 0, tanpa pembayaran → sisa 0, lunas.
    for (const l of SESUDAH_S1) banding(l, "s1", 0, 0);
    for (const l of SESUDAH_S2) banding(l, "s2", HARAPAN_BAYAR[l].dibayar_tunai, HARAPAN_BAYAR[l].sisa_dibayar);
    expect(p.cocok).toBe((6 + 4) * 17);
  });

  it("Bagi hasil ringkas: kini, total musim ditutup, penyelesaian BH-7, lembar bayar", () => {
    const p = pembanding();
    for (const l of SESUDAH_S1) {
      const dto = potongBagiHasil(PEMODAL, hasilLangkahSimulasi(DATA, l))!;
      const ditutup = l === "B" || l === "C" ? (["s1"] as const) : (["s1", "s2"] as const);
      const jumlah = (f: (id: "s1" | "s2") => number) => ditutup.reduce((a, id) => a + f(id), 0);
      const n = HARAPAN_NERACA[l];
      p.sama(`${l} kini.hutang = NR-4.4`, dto.kini.hutang_bagi_hasil, n.hutang_bagi_hasil);
      p.sama(`${l} kini.saldo_piutang = NR-1.2`, dto.kini.saldo_piutang, n.piutang_pengelola);
      p.sama(`${l} kini.saldo_rugi`, dto.kini.saldo_rugi, HARAPAN_BAGI_HASIL[ditutup.at(-1)!].saldo_rugi_akhir);
      p.sama(`${l} total LB-5`, dto.total_ditutup.laba_usahatani, jumlah((id) => HARAPAN_LABA[id].laba_usahatani));
      p.sama(`${l} total BH-1`, dto.total_ditutup.bagian_biaya_umum, jumlah((id) => HARAPAN_BAGI_HASIL[id].bagian_biaya_umum));
      p.sama(`${l} total BH-2`, dto.total_ditutup.penyusutan, jumlah((id) => HARAPAN_BAGI_HASIL[id].penyusutan));
      p.sama(`${l} total BH-3`, dto.total_ditutup.laba_musim, jumlah((id) => HARAPAN_BAGI_HASIL[id].laba_musim));
      p.sama(`${l} total BH-4`, dto.total_ditutup.bagian_pengelola, jumlah((id) => HARAPAN_BAGI_HASIL[id].bagian_pengelola));
      p.sama(`${l} total BH-5`, dto.total_ditutup.bagian_pemodal, jumlah((id) => HARAPAN_BAGI_HASIL[id].bagian_pemodal));
      p.sama(`${l} penyelesaian`, dto.penyelesaian, {
        piutang_dipotong: jumlah((id) => HARAPAN_BAGI_HASIL[id].piutang_dipotong),
        dibayarkan: jumlah((id) => HARAPAN_BAGI_HASIL[id].dibayarkan),
        bagian_pemodal: jumlah((id) => HARAPAN_BAGI_HASIL[id].bagian_pemodal),
      });
      // Lembar bayar: s2 selama sisanya ≥ 1 (D, E0, E1), tidak ada musim lain (s1 sisa 0).
      const sisaS2 = ditutup.length === 2 ? HARAPAN_BAYAR[l as (typeof SESUDAH_S2)[number]].sisa_dibayar : 0;
      p.sama(
        `${l} bayar`,
        dto.bayar,
        sisaS2 >= 1
          ? { boleh: true, pilihan: [{ siklus_id: "s2", nama: "Musim 2", sisa_bulat: sisaS2, tanggal_min: TUTUP_SIMULASI.s2 }] }
          : { boleh: false, pilihan: [] },
      );
      p.sama(`${l} kosong`, dto.kosong, null);
    }
    expect(p.cocok).toBe(6 * 12);
    // Angka simulasi yang tertulis (bukan hanya jumlah dari harapan): penyelesaian D 1.200.000 / 564.000.
    expect(potongBagiHasil(PEMODAL, hasilLangkahSimulasi(DATA, "D"))!.penyelesaian).toMatchObject({ piutang_dipotong: 1_200_000, dibayarkan: 564_000 });
  });

  it("Neraca: setiap baris, subtotal, total, selisih, status di setiap langkah", () => {
    const p = pembanding();
    const LANGKAH: LangkahSimulasi[] = ["A", "B", "C", "D", "E0", "E1", "E2"];
    for (const l of LANGKAH) bandingNeraca(p, l, potongNeraca(PEMODAL, hasilLangkahSimulasi(DATA, l))!, HARAPAN_NERACA[l]);
    expect(p.cocok).toBe(7 * 29);
  });

  it("Tutup buku mode ditutup: laba dan bagi hasil = angka tersimpan, tautan bayar hanya selama sisa ≥ 1", () => {
    const p = pembanding();
    for (const l of SESUDAH_S2) {
      const h = hasilLangkahSimulasi(DATA, l);
      const t = potongTutupBuku(PEMODAL, h, HARI_INI_LANGKAH[l], { musim: "s2" })!;
      p.sama(`${l} mode`, t.mode, "ditutup");
      p.sama(`${l} bagi hasil = laporan`, t.bagi_hasil, musimBh(h, "s2"));
      p.sama(`${l} laba = laporan`, t.laba, musimLaba(h, "s2"));
      p.sama(`${l} tanggal`, t.ditutup?.tanggal, TUTUP_SIMULASI.s2);
      p.sama(`${l} href_bayar`, t.ditutup?.href_bayar, HARAPAN_BAYAR[l].sisa_dibayar >= 1 ? hrefLaporan(DASAR, "bagi_hasil", { bayar: "s2" }) : null);
      p.sama(`${l} BH-7 dibayarkan`, t.bagi_hasil?.dibayarkan, 564_000);
    }
    expect(p.cocok).toBe(4 * 6);
  });

  it("keputusan 26 (saldo piutang −300.000 saat tutup s2): BH-7, D-7, kini, dan neraca", () => {
    const p = pembanding();
    const dC = { ...DATA.C, transaksi: [...DATA.C.transaksi, transaksiSimulasi(PENGEMBALIAN_SIMULASI)] };
    const h = hasilDashboardSimulasi(tutupSimulasi(dC, "s2", TUTUP_SIMULASI.s2), TUTUP_SIMULASI.s2);
    const k26 = HARAPAN_KEPUTUSAN_26;
    const m = musimBh(h, "s2");
    p.sama("BH-4", m.bagian_pengelola, HARAPAN_BAGI_HASIL.s2.bagian_pengelola);
    p.sama("BH-7 dipotong", m.piutang_dipotong, k26.s2.piutang_dipotong);
    p.sama("BH-7 dibayarkan", m.dibayarkan, k26.s2.dibayarkan);
    p.sama("D-7 sisa", m.sisa, k26.s2.dibayarkan);
    p.sama("lunas", m.lunas, false);
    const dto = potongBagiHasil(PEMODAL, h)!;
    p.sama("kini.saldo_piutang", dto.kini.saldo_piutang, k26.saldo_piutang_kini);
    p.sama("kini.hutang", dto.kini.hutang_bagi_hasil, k26.neraca.hutang_bagi_hasil);
    p.sama("penyelesaian", dto.penyelesaian, { piutang_dipotong: 0, dibayarkan: k26.s2.dibayarkan, bagian_pemodal: HARAPAN_BAGI_HASIL.s2.bagian_pemodal });
    bandingNeraca(p, "k26", potongNeraca(PEMODAL, h)!, k26.neraca);
    expect(p.cocok).toBe(8 + 29);
  });
});

// ---------------------------------------------------------------------------
// Temuan tinjauan (proyektor)
// ---------------------------------------------------------------------------

describe("lembar bayar dan tautan bayar memakai sisa mentah ≥ 1 (sama dengan perintah bayar, D-15)", () => {
  /** E1 (sisa s2 264.000) ditambah satu pembayaran sehingga sisa s2 = `sisa`. */
  const dengan = (sisa: number): HasilDashboard => {
    const d: DataHitung = {
      ...DATA.E1,
      pembayaran_bagi_hasil: [...DATA.E1.pembayaran_bagi_hasil, { id: "B9", tanggal: "2027-06-15", siklus_id: "s2", jumlah_dibayar: 264_000 - sisa }],
    };
    return hasilDashboardSimulasi(d, HARI_INI_LANGKAH.E2);
  };

  it.each([0.5, 0.6, 0.99])("sisa %s: lunas, tidak ditawarkan di lembar bayar, tanpa tautan bayar", (sisa) => {
    const h = dengan(sisa);
    const bh = potongBagiHasil(PEMODAL, h)!;
    const s2 = bh.musim.find((x) => x.siklus_id === "s2")!;
    expect(s2.sisa).toBeCloseTo(sisa, 6);
    expect(s2.lunas).toBe(true);
    expect(bh.bayar).toEqual({ boleh: false, pilihan: [] });
    expect(potongTutupBuku(PEMODAL, h, HARI_INI_LANGKAH.E2, { musim: "s2" })!.ditutup?.href_bayar).toBeNull();
  });

  it("sisa tepat 1: masih bisa dibayar Rp 1", () => {
    const h = dengan(1);
    expect(potongBagiHasil(PEMODAL, h)!.bayar?.pilihan).toEqual([{ siklus_id: "s2", nama: "Musim 2", sisa_bulat: 1, tanggal_min: TUTUP_SIMULASI.s2 }]);
    expect(potongTutupBuku(PEMODAL, h, HARI_INI_LANGKAH.E2, { musim: "s2" })!.ditutup?.href_bayar).toBe(hrefLaporan(DASAR, "bagi_hasil", { bayar: "s2" }));
  });
});

describe("Laba: tautan biaya umum per sub memakai rentang tanggal transaksi penyumbang", () => {
  it("s2 (U2 dibagi dengan s1, U4 bertanggal mundur, U3): dari = tanggal tertua, sampai = tanggal termuda", () => {
    const dto = potongLaba(PEMODAL, hasilLangkahSimulasi(DATA, "E1"), { musim: "s2" })!;
    expect(dto.biaya_umum_per_sub).toHaveLength(1);
    const b = dto.biaya_umum_per_sub[0];
    expect(b.jumlah).toBe(HARAPAN_BAGI_HASIL.s2.bagian_biaya_umum);
    const q = new URL(b.href!, "http://x").searchParams;
    expect(q.get("jenis")).toBe("biaya_umum");
    expect(q.get("dari")).toBe("2026-12-20");
    expect(q.get("sampai")).toBe("2027-01-20");
  });

  it("s1: rentang U0..U2", () => {
    const b = potongLaba(PEMODAL, hasilLangkahSimulasi(DATA, "E1"), { musim: "s1" })!.biaya_umum_per_sub[0];
    const q = new URL(b.href!, "http://x").searchParams;
    expect([q.get("dari"), q.get("sampai")]).toEqual(["2026-08-20", "2027-01-10"]);
  });
});

describe("Tutup buku: kotak centang musim berjalan memakai predikat server (bolehJadiBerjalan)", () => {
  const formulir = (d: DataHitung) => {
    const hari = HARI_INI_LANGKAH.A;
    const pratinjau = pratinjauTutup({ data: d, hariIni: hari, siklus_id: "s1", tanggal: hari, belum_diperiksa: [] });
    return potongTutupBuku(PEMODAL, hasilDashboardSimulasi(d, hari), hari, { musim: "s1", tanggal: hari, pratinjau })!.formulir;
  };

  it("s2 terbuka dengan tanggal buka: ditawarkan", () => {
    expect(formulir(DATA.A)?.berjalan_baru).toEqual({ id: "s2", nama: "Musim 2" });
  });

  it("s2 berstatus terbuka tanpa tanggal buka (data Tahap 0–3): tidak ditawarkan", () => {
    const d: DataHitung = { ...DATA.A, siklus: DATA.A.siklus.map((s) => (s.id === "s2" ? { ...s, status: "terbuka", tanggal_buka: null } : s)) };
    const f = formulir(d);
    expect(f).not.toBeNull();
    expect(f?.berjalan_baru).toBeNull();
  });
});

describe("Tutup buku: musim rencana", () => {
  it("mode rencana tanpa formulir, angka, atau tombol gagal panen", () => {
    const s3 = musimSimulasi({ ...MUSIM_KETIGA_SIMULASI, tanggal_buka: null });
    const d: DataHitung = { ...DATA.D, siklus: [...DATA.D.siklus, s3] };
    const dto = potongTutupBuku(PEMODAL, hasilDashboardSimulasi(d, HARI_INI_LANGKAH.E0), HARI_INI_LANGKAH.E0, { musim: "s3" })!;
    expect(dto.mode).toBe("rencana");
    expect(dto.musim).toEqual({ id: "s3", nama: "Musim 3", tanggal_buka: null });
    expect(dto.pilihan.find((x) => x.id === "s3")).toMatchObject({ status: "rencana", terpilih: true });
    expect(dto).toMatchObject({ periksa: [], boleh_tutup: false, laba: null, bagi_hasil: null, formulir: null, gagal_panen: null, konfirmasi: null, ditutup: null });
  });
});

describe("Indeks Laporan: ubin Tutup buku sesudah semua musim produksi ditutup (tinjauan poles 2)", () => {
  const ubinTutup = (d: DataHitung, hari: string) =>
    potongIndeksLaporan(PEMODAL, hasilDashboardSimulasi(d, hari), hari)
      .kelompok.flatMap((g) => g.butir)
      .find((b) => b.kode === "tutup_buku")!;

  it("s1 dan s2 ditutup: \"Belum ada musim terbuka\", bukan butir yang menghalangi musim yang sudah ditutup", () => {
    const hari = HARI_INI_LANGKAH.E2;
    const h = hasilDashboardSimulasi(DATA.E2, hari);
    expect(h.inti.laba.musim.filter((m) => !m.ditutup && DATA.E2.siklus.find((s) => s.id === m.siklus_id)?.status === "terbuka")).toEqual([]);
    // Halaman tutup buku tetap membuka musim yang ditutup paling akhir (W-3).
    expect(potongTutupBuku(PEMODAL, h, hari)!.mode).toBe("ditutup");
    expect(ubinTutup(DATA.E2, hari).ringkas).toBe(teksIndeksTutup({ ada_terbuka: false, musim: null, menghalangi: 0 }));
  });

  it("musim terbuka masih ada (sesudah tutup s1): ubin menilai musim terbuka itu", () => {
    const hari = HARI_INI_LANGKAH.C;
    expect(ubinTutup(DATA.C, hari).ringkas).not.toBe(teksIndeksTutup({ ada_terbuka: false, musim: null, menghalangi: 0 }));
  });
});
