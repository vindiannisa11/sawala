/**
 * Kriteria selesai Tahap 4, bagian mesin (rancang-tahap4 §8.1; catatan-simulasi §1; kritik akuntansi S-7, S-8):
 * simulasi dua musim sampai tutup buku (musim 1 rugi, musim 2 laba) menghasilkan BH-1..BH-9 yang diharapkan, dan
 * neraca seimbang sebelum dan sesudah pembayaran bagi hasil, dengan setiap pos tepat (neraca seimbang menurut
 * susunannya, neraca.ts, jadi "seimbang" saja tidak menguji apa-apa).
 *
 * DataHitung dibangun langsung dari fixture `uji/bantu/simulasi-dua-musim.ts`. Tiap langkah menambah entri lalu
 * menjalankan `hitungIntiDariKonteks`. Tutup buku = `susunTutupBuku` pada konteks yang sama → `tulisAngkaTutupBuku` /
 * `bacaAngkaTutupBuku` (bolak-balik) → baris `tutup_buku`, dan siklus `status: "ditutup"` + `tanggal_tutup` bertanggal
 * sama (celah G1). Batal = baris tutup_buku dibuang (pemuat hanya memuat yang berlaku) + siklus kembali terbuka dengan
 * tanggal_tutup kosong.
 *
 * Varian: keputusan 26 (saldo piutang negatif, D-6) termasuk musim ke-3; perlakuan rugi lain; porsi 0,1; gagal panen;
 * batal tutup buku (kebalikan tepat) dan batal sesudah pembayaran (mesin mengizinkan, perintah menolak, D-14).
 */
import { describe, it, expect } from "vitest";
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungIntiDariKonteks,
  susunTutupBuku,
  tulisAngkaTutupBuku,
  type AngkaTutupBuku,
  type BagiHasilMusim,
  type DataHitung,
  type HasilHitungInti,
  type HasilNeraca,
  type Id,
  type PengaturanHitung,
  type Tanggal,
} from "@/inti/hitung";
import { potongLengkapi } from "@/inti/tampil/dashboard/lengkapi";
import {
  HARAPAN_ASET,
  HARAPAN_BAGI_HASIL,
  HARAPAN_BATAL_SESUDAH_BAYAR,
  HARAPAN_BAYAR,
  HARAPAN_DICAKUP,
  HARAPAN_GAGAL_PANEN,
  HARAPAN_KEPUTUSAN_26,
  HARAPAN_LABA,
  HARAPAN_MUSIM_KETIGA,
  HARAPAN_NERACA,
  HARAPAN_PERLAKUAN,
  HARAPAN_PORSI_01,
  HARAPAN_RINGKAS_D,
  HARAPAN_SEMENTARA_A,
  HARI_INI_LANGKAH,
  KIRIMAN_SIMULASI,
  MUSIM_KETIGA_SIMULASI,
  PEMBAYARAN_SIMULASI,
  PENGATURAN_SIMULASI,
  PENGEMBALIAN_SIMULASI,
  PENJUALAN_KETIGA_SIMULASI,
  PENJUALAN_SIMULASI,
  PIUTANG_KETIGA_SIMULASI,
  TRANSAKSI_SIMULASI,
  TUTUP_SIMULASI,
  USAHA_SIMULASI,
  dataHitungSimulasi,
  kirimanSimulasi,
  musimSimulasi,
  pembayaranSimulasi,
  penjualanSimulasi,
  transaksiSimulasi,
  type HarapanNeraca,
  type LangkahCatat,
  type LangkahSimulasi,
} from "../bantu/simulasi-dua-musim";

// ---------------------------------------------------------------------------
// Penggerak simulasi
// ---------------------------------------------------------------------------

function hitung(d: DataHitung, hariIni: Tanggal, setia = false) {
  const k = buatKonteksHitung(d, { hariIni, setia });
  return { k, h: hitungIntiDariKonteks(k) };
}

type HasilTutup = { data: DataHitung; angka: AngkaTutupBuku; dicakup: Id[] };

/** Tutup buku pada konteks yang sama dengan pratinjaunya (hariIni = tanggal tutup), lewat bolak-balik simpanan. */
function tutup(d: DataHitung, siklus_id: Id, tanggal: Tanggal): HasilTutup {
  const { k, h } = hitung(d, tanggal);
  const r = susunTutupBuku(k, h, siklus_id, tanggal);
  if (!r.boleh) throw new Error(`Tutup buku ${siklus_id} ditolak: ${r.alasan}`);
  const angka = bacaAngkaTutupBuku(tulisAngkaTutupBuku(r.angka));
  return {
    data: {
      ...d,
      siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "ditutup", tanggal_tutup: tanggal } : s)),
      tutup_buku: [...d.tutup_buku, { id: `tb-${siklus_id}`, siklus_id, tanggal_tutup: tanggal, angka, transaksi_dicakup: r.transaksi_dicakup }],
    },
    angka,
    dicakup: [...r.transaksi_dicakup].sort(),
  };
}

/** Batal tutup buku (D-14): baris tidak lagi dimuat, siklus terbuka lagi dengan tanggal_tutup kosong. */
function batal(d: DataHitung, siklus_id: Id): DataHitung {
  return {
    ...d,
    siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "terbuka", tanggal_tutup: null } : s)),
    tutup_buku: d.tutup_buku.filter((t) => t.siklus_id !== siklus_id),
  };
}

/** Menambah entri skenario yang dicatat pada langkah `langkah` (sesudah langkah sebelumnya). */
function catatLangkah(d: DataHitung, langkah: LangkahCatat): DataHitung {
  return {
    ...d,
    transaksi: [...d.transaksi, ...TRANSAKSI_SIMULASI.filter((b) => b.langkah === langkah).map(transaksiSimulasi)],
    dana_operasional: [...d.dana_operasional, ...KIRIMAN_SIMULASI.filter((x) => x.langkah === langkah).map(kirimanSimulasi)],
    penjualan: [...d.penjualan, ...PENJUALAN_SIMULASI.filter((x) => x.langkah === langkah).map(penjualanSimulasi)],
  };
}

function bayar(d: DataHitung, kode: "B1" | "B2"): DataHitung {
  const b = PEMBAYARAN_SIMULASI.find((x) => x.kode === kode)!;
  return { ...d, pembayaran_bagi_hasil: [...d.pembayaran_bagi_hasil, pembayaranSimulasi(b)] };
}

/**
 * Menjalankan skenario utama (atau varian pengaturan untuk seluruh jalannya). `pra_tutup_s1` dan `pra_tutup_s2` adalah
 * keadaan tepat sebelum tutup, dihitung pada hariIni = tanggal tutup (pembanding batal, §8.2 langkah 3).
 */
function jalankan(pengaturan: Partial<PengaturanHitung> = {}) {
  const data: Partial<Record<LangkahSimulasi, DataHitung>> = {};
  data.A = dataHitungSimulasi("A", pengaturan);
  const pra_tutup_s1 = hitung(data.A, TUTUP_SIMULASI.s1).h;
  const t1 = tutup(data.A, "s1", TUTUP_SIMULASI.s1);
  data.B = t1.data;
  data.C = catatLangkah(data.B, "C");
  const pra_tutup_s2 = hitung(data.C, TUTUP_SIMULASI.s2).h;
  const t2 = tutup(data.C, "s2", TUTUP_SIMULASI.s2);
  data.D = t2.data;
  data.E0 = catatLangkah(data.D, "E0");
  data.E1 = bayar(data.E0, "B1");
  data.E2 = bayar(data.E1, "B2");
  const d = data as Record<LangkahSimulasi, DataHitung>;
  const langkah = Object.fromEntries((Object.keys(d) as LangkahSimulasi[]).map((l) => [l, hitung(d[l], HARI_INI_LANGKAH[l]).h])) as Record<
    LangkahSimulasi,
    HasilHitungInti
  >;
  return { data: d, langkah, t1, t2, pra_tutup_s1, pra_tutup_s2 };
}

// ---------------------------------------------------------------------------
// Penegasan bersama
// ---------------------------------------------------------------------------

const musimBH = (h: HasilHitungInti, id: Id): BagiHasilMusim => {
  const m = h.bagi_hasil.musim.find((x) => x.siklus_id === id);
  if (!m) throw new Error(`Musim ${id} tidak ada di BH.`);
  return m;
};
const musimLB = (h: HasilHitungInti, id: Id) => {
  const m = h.laba.musim.find((x) => x.siklus_id === id);
  if (!m) throw new Error(`Musim ${id} tidak ada di LB.`);
  return m;
};

/** Setiap pos neraca tepat (termasuk pos nol, subtotal, selisih, status), dan persen_ekuitas diturunkan. */
function periksaNeraca(n: HasilNeraca, harapan: HarapanNeraca) {
  expect(n).toEqual({ ...harapan, persen_ekuitas: n.persen_ekuitas });
  expect(n.persen_ekuitas).toBe(harapan.total_aset === 0 ? null : harapan.ekuitas / harapan.total_aset);
}

/**
 * Invarian tiap langkah: NR-6 seimbang (selisih 0), NR-4.4 = hutang_bagi_hasil BH, dan D-7
 * hutang_bagi_hasil = Σ sisa_dibayar musim ditutup − dibayar_tanpa_tutup.
 */
function periksaInvarian(h: HasilHitungInti) {
  expect(h.neraca.selisih).toBe(0);
  expect(h.neraca.status).toBe("seimbang");
  expect(h.neraca.hutang_bagi_hasil).toBe(h.bagi_hasil.hutang_bagi_hasil);
  const sisa = h.bagi_hasil.musim.filter((m) => m.ditutup).reduce((a, m) => a + (m.sisa_dibayar ?? 0), 0);
  expect(h.bagi_hasil.hutang_bagi_hasil).toBe(sisa - h.bagi_hasil.dibayar_tanpa_tutup);
}

/** Kode transaksi (= id di uji mesin) terurut. */
const urut = (ids: readonly Id[]) => [...ids].sort();

const LANGKAH: LangkahSimulasi[] = ["A", "B", "C", "D", "E0", "E1", "E2"];

// ---------------------------------------------------------------------------
// Skenario utama
// ---------------------------------------------------------------------------

describe("simulasi dua musim: skenario utama (porsi 0,4, rugi dibawa)", () => {
  const sim = jalankan();
  const { langkah: h } = sim;

  describe("neraca tiap langkah (kriteria B)", () => {
    it.each(LANGKAH)("langkah %s: setiap pos tepat, seimbang, NR-4.4 = hutang bagi hasil, invarian D-7", (l) => {
      periksaNeraca(h[l].neraca, HARAPAN_NERACA[l]);
      periksaInvarian(h[l]);
    });

    it("E0 → E1 → E2: total aset tetap, NR-5.1 naik tepat sebesar pembayaran, NR-4.4 turun sebesar yang sama", () => {
      const [e0, e1, e2] = [h.E0.neraca, h.E1.neraca, h.E2.neraca];
      expect(e1.total_aset).toBe(e0.total_aset);
      expect(e2.total_aset).toBe(e0.total_aset);
      expect(e1.modal_disetor - e0.modal_disetor).toBe(300_000);
      expect(e2.modal_disetor - e1.modal_disetor).toBe(264_000);
      expect(e0.hutang_bagi_hasil - e1.hutang_bagi_hasil).toBe(300_000);
      expect(e1.hutang_bagi_hasil - e2.hutang_bagi_hasil).toBe(264_000);
    });

    it("D: NR-1.4 260.000 = sisa persiapan L2 (lahan milik) 300.000 − 2 × LB-3 L2 20.000", () => {
      const rinci = [sim.t1, sim.t2].flatMap((t) => t.angka.laba.beban_persiapan_rinci.filter((r) => r.unit_id === "L2"));
      expect(rinci.map((r) => r.jumlah)).toEqual([20_000, 20_000]);
      expect(h.D.neraca.biaya_tanaman_dalam_proses).toBe(300_000 - 2 * 20_000);
    });

    it("langkah A sama pada hariIni 2027-01-10 dan 2027-01-15 (keadaan tepat sebelum tutup s1)", () => {
      expect(sim.pra_tutup_s1.neraca).toEqual(h.A.neraca);
      expect(sim.pra_tutup_s1.bagi_hasil).toEqual(h.A.bagi_hasil);
    });
  });

  describe("tutup s1 (2027-01-15): musim rugi", () => {
    it("angka tersimpan versi 2 dengan parameter saat tutup (D-8)", () => {
      expect(sim.t1.angka.versi).toBe(2);
      expect(sim.t1.angka.versi === 2 && sim.t1.angka.parameter).toEqual({
        porsi_pengelola: 0.4,
        potong_biaya_umum: true,
        potong_penyusutan: true,
        perlakuan_rugi: "dibawa",
        siklus_per_tahun: 3,
      });
    });

    it("LB-1..LB-5, LB-6, LB-8 tersimpan", () => {
      expect(sim.t1.angka.laba).toMatchObject(HARAPAN_LABA.s1);
    });

    it("BH-1..BH-8 dan BH-7 tersimpan", () => {
      expect(sim.t1.angka.bagi_hasil).toEqual(HARAPAN_BAGI_HASIL.s1);
    });

    it("BH-9 transaksi_dicakup = {T1, T2, T3, U0, U1, U2, P1, P2}", () => {
      expect(sim.t1.dicakup).toEqual(HARAPAN_DICAKUP.s1);
    });

    it("B: musim s1 dibaca dari tutup buku, dengan ruas D-7 (tanggal tutup, belum ada pembayaran)", () => {
      const lb = musimLB(h.B, "s1");
      expect(lb.ditutup).toBe(true);
      expect(lb.dari_tutup_buku).toBe(true);
      expect(musimBH(h.B, "s1")).toEqual({
        ...HARAPAN_BAGI_HASIL.s1,
        siklus_id: "s1",
        ditutup: true,
        dari_tutup_buku: true,
        tanggal_tutup: TUTUP_SIMULASI.s1,
        dibayar_tunai: 0,
        sisa_dibayar: 0,
      });
      expect(h.B.bagi_hasil.saldo_rugi_kini).toBe(2_970_000);
      const s2 = musimBH(h.B, "s2");
      expect([s2.ditutup, s2.tanggal_tutup, s2.dibayar_tunai, s2.sisa_dibayar, s2.piutang_dipotong]).toEqual([false, null, null, null, null]);
    });
  });

  describe("angka sementara sebelum tutup s1 (langkah A; kritik akuntansi S-7.1)", () => {
    it("rantai rugi berjalan melewati musim terbuka: s2 BH-3 −1.170.000, saldo awal 2.970.000, dasar −4.140.000", () => {
      const s2 = musimBH(h.A, "s2");
      expect(musimLB(h.A, "s2").laba_usahatani).toBe(HARAPAN_SEMENTARA_A.s2.laba_usahatani);
      expect(s2).toMatchObject({
        bagian_biaya_umum: HARAPAN_SEMENTARA_A.s2.bagian_biaya_umum,
        penyusutan: HARAPAN_SEMENTARA_A.s2.penyusutan,
        laba_musim: HARAPAN_SEMENTARA_A.s2.laba_musim,
        saldo_rugi_awal: HARAPAN_SEMENTARA_A.s2.saldo_rugi_awal,
        dasar_bagi: HARAPAN_SEMENTARA_A.s2.dasar_bagi,
        bagian_pengelola: 0,
        keterangan: "belum_ditutup",
        ditutup: false,
      });
      const s1 = musimBH(h.A, "s1");
      expect([s1.ditutup, s1.laba_musim, s1.saldo_rugi_akhir]).toEqual([false, -2_970_000, 2_970_000]);
    });

    it("saldo_rugi_kini tetap 0 selama belum ada musim ditutup", () => {
      expect(h.A.bagi_hasil.saldo_rugi_kini).toBe(HARAPAN_SEMENTARA_A.saldo_rugi_kini);
    });
  });

  describe("langkah C (s1 ditutup, s2 terbuka)", () => {
    it("s2 sementara: BH-3 7.380.000, BH-4 1.764.000, keterangan belum_ditutup, ruas piutang kosong", () => {
      expect(musimBH(h.C, "s2")).toMatchObject({
        ditutup: false,
        dari_tutup_buku: false,
        bagian_biaya_umum: 600_000,
        penyusutan: 350_000,
        laba_musim: 7_380_000,
        saldo_rugi_awal: 2_970_000,
        dasar_bagi: 4_410_000,
        bagian_pengelola: 1_764_000,
        bagian_pemodal: 2_646_000,
        keterangan: "belum_ditutup",
        saldo_piutang: null,
        piutang_dipotong: null,
        dibayarkan: null,
        saldo_piutang_sesudah: null,
        tanggal_tutup: null,
        dibayar_tunai: null,
        sisa_dibayar: null,
      });
      expect(musimBH(h.C, "s1").dari_tutup_buku).toBe(true);
    });

    it("U4 (tanggal mundur ke masa s1, dicatat sesudah s1 ditutup) masuk LB-8 s2", () => {
      const s2 = musimLB(h.C, "s2");
      expect(s2.biaya_umum_musim).toBe(HARAPAN_LABA.s2.biaya_umum_musim);
      expect(s2.biaya_umum_rinci.map((r) => r.transaksi_id).sort()).toEqual(["U2", "U3", "U4"]);
    });
  });

  describe("tutup s2 (2027-05-31): laba menutup rugi", () => {
    it("angka tersimpan versi 2, LB, BH-1..BH-8, BH-7", () => {
      expect(sim.t2.angka.versi).toBe(2);
      expect(sim.t2.angka.versi === 2 && sim.t2.angka.parameter.porsi_pengelola).toBe(0.4);
      expect(sim.t2.angka.laba).toMatchObject(HARAPAN_LABA.s2);
      expect(sim.t2.angka.bagi_hasil).toEqual(HARAPAN_BAGI_HASIL.s2);
    });

    it("BH-9 transaksi_dicakup = {T1, T2, T4, U2, U3, U4, P1, P2, P3} (P4 belum ada)", () => {
      expect(sim.t2.dicakup).toEqual(HARAPAN_DICAKUP.s2);
    });

    it("ringkasan BH sesudah tutup s2", () => {
      const bh = h.D.bagi_hasil;
      expect(bh.saldo_rugi_kini).toBe(HARAPAN_RINGKAS_D.saldo_rugi_kini);
      expect(bh.total_ditutup.bagian_pengelola).toBe(HARAPAN_RINGKAS_D.total_ditutup_bagian_pengelola);
      expect(bh.piutang_dipotong_total).toBe(HARAPAN_RINGKAS_D.piutang_dipotong_total);
      expect(bh.musim.map((m) => m.siklus_id)).toEqual(["s1", "s2"]);
      expect(h.E0.bagi_hasil.saldo_piutang_kini).toBe(HARAPAN_RINGKAS_D.saldo_piutang_kini_e0);
    });

    it("BH-1 = LB-8 tersimpan, dan Σ BH-1 + biaya umum lain = Σ Biaya Umum (tidak ada biaya umum tanpa musim)", () => {
      expect(sim.t1.angka.bagi_hasil.bagian_biaya_umum).toBe(sim.t1.angka.laba.biaya_umum_musim);
      expect(sim.t2.angka.bagi_hasil.bagian_biaya_umum).toBe(sim.t2.angka.laba.biaya_umum_musim);
      expect(h.D.laba.biaya_umum_total).toBe(1_600_000);
      expect(sim.t1.angka.laba.biaya_umum_musim + sim.t2.angka.laba.biaya_umum_musim).toBe(h.D.laba.biaya_umum_total);
      expect(h.D.laba.tak_terbebankan.biaya_umum_tanpa_tujuan).toEqual([]);
    });
  });

  describe("pembayaran bagi hasil (D-7)", () => {
    it.each(["D", "E0", "E1", "E2"] as const)("langkah %s: hutang bagi hasil, dibayar tunai dan sisa s2", (l) => {
      const s2 = musimBH(h[l], "s2");
      expect(h[l].bagi_hasil.hutang_bagi_hasil).toBe(HARAPAN_BAYAR[l].hutang_bagi_hasil);
      expect(s2.dibayar_tunai).toBe(HARAPAN_BAYAR[l].dibayar_tunai);
      expect(s2.sisa_dibayar).toBe(HARAPAN_BAYAR[l].sisa_dibayar);
      expect(s2.tanggal_tutup).toBe(TUTUP_SIMULASI.s2);
      expect(h[l].bagi_hasil.dibayar_tanpa_tutup).toBe(0);
      // s1 tidak punya bagian Pengelola: tidak ada yang dibayar.
      expect([musimBH(h[l], "s1").dibayar_tunai, musimBH(h[l], "s1").sisa_dibayar]).toEqual([0, 0]);
    });

    it("pembayaran tidak mengubah angka tersimpan", () => {
      expect(musimBH(h.E2, "s2")).toMatchObject(HARAPAN_BAGI_HASIL.s2);
    });
  });

  describe("AS: penyusutan (keputusan 22)", () => {
    it("AS-2 per aset dan AS-3 sebelum/sesudah A2", () => {
      const per = (hh: HasilHitungInti) => Object.fromEntries(hh.aset.aset.map((a) => [a.aset_id, a.penyusutan_per_musim]));
      expect(per(h.C)).toEqual(HARAPAN_ASET.penyusutan_per_musim);
      expect(h.A.aset.penyusutan_per_musim).toBe(HARAPAN_ASET.as3.A);
      expect(h.C.aset.penyusutan_per_musim).toBe(HARAPAN_ASET.as3.C);
    });

    it("AS-4 sesudah tutup s1 dan s2 = Σ BH-2 musim ditutup", () => {
      expect(h.B.aset.akumulasi).toBe(HARAPAN_ASET.as4.B);
      expect(h.D.aset.akumulasi).toBe(HARAPAN_ASET.as4.D);
      const bh2 = h.D.bagi_hasil.musim.filter((m) => m.ditutup).reduce((a, m) => a + m.penyusutan, 0);
      expect(bh2).toBe(h.D.aset.akumulasi);
      expect(h.D.bagi_hasil.total_ditutup.penyusutan).toBe(HARAPAN_ASET.as4.D);
    });

    it("pembanding mode setia atas data D: AS-4 = AS-3 × 2 musim selesai = 700.000", () => {
      expect(hitung(sim.data.D, HARI_INI_LANGKAH.D, true).h.aset.akumulasi).toBe(HARAPAN_ASET.as4_setia_d);
    });
  });
});

// ---------------------------------------------------------------------------
// Batal tutup buku
// ---------------------------------------------------------------------------

describe("simulasi dua musim: batal tutup buku (§1.8; D-14)", () => {
  const sim = jalankan();

  it("batal s1 di B = keadaan sebelum tutup pada hariIni yang sama; data kembali identik", () => {
    const d = batal(sim.data.B, "s1");
    expect(d).toEqual(sim.data.A);
    const h = hitung(d, TUTUP_SIMULASI.s1).h;
    expect(h.bagi_hasil).toEqual(sim.pra_tutup_s1.bagi_hasil);
    expect(h.neraca).toEqual(sim.pra_tutup_s1.neraca);
    expect(h.laba).toEqual(sim.pra_tutup_s1.laba);
    periksaNeraca(h.neraca, HARAPAN_NERACA.A);
    expect(h.neraca.status).toBe("seimbang");
  });

  it("tutup ulang s1 pada tanggal yang sama memberi angka dan transaksi_dicakup yang sama", () => {
    const ulang = tutup(batal(sim.data.B, "s1"), "s1", TUTUP_SIMULASI.s1);
    expect(ulang.angka).toEqual(sim.t1.angka);
    expect(ulang.dicakup).toEqual(sim.t1.dicakup);
    expect(ulang.data).toEqual(sim.data.B);
  });

  it("batal s2 di D = C tepat; tutup ulang = D tepat", () => {
    const d = batal(sim.data.D, "s2");
    expect(d).toEqual(sim.data.C);
    const h = hitung(d, TUTUP_SIMULASI.s2).h;
    expect(h.bagi_hasil).toEqual(sim.langkah.C.bagi_hasil);
    expect(h.neraca).toEqual(sim.langkah.C.neraca);
    const ulang = tutup(d, "s2", TUTUP_SIMULASI.s2);
    expect(ulang.angka).toEqual(sim.t2.angka);
    expect(ulang.dicakup).toEqual(sim.t2.dicakup);
    const hd = hitung(ulang.data, HARI_INI_LANGKAH.D).h;
    expect(hd.bagi_hasil).toEqual(sim.langkah.D.bagi_hasil);
    periksaNeraca(hd.neraca, HARAPAN_NERACA.D);
  });

  it("batal s2 sesudah B1 + B2 (mesin mengizinkan): NR-4.4 negatif tetapi NR-6 tetap seimbang, maka perintah menolaknya", () => {
    const h = hitung(batal(sim.data.E2, "s2"), HARI_INI_LANGKAH.E2).h;
    expect(h.bagi_hasil.hutang_bagi_hasil).toBe(HARAPAN_BATAL_SESUDAH_BAYAR.hutang_bagi_hasil);
    expect(h.bagi_hasil.dibayar_tanpa_tutup).toBe(HARAPAN_BATAL_SESUDAH_BAYAR.dibayar_tanpa_tutup);
    expect(h.neraca.hutang_bagi_hasil).toBe(HARAPAN_BATAL_SESUDAH_BAYAR.hutang_bagi_hasil);
    expect(h.neraca.piutang_pengelola).toBe(HARAPAN_BATAL_SESUDAH_BAYAR.piutang_pengelola);
    expect(h.neraca.ekuitas).toBe(HARAPAN_BATAL_SESUDAH_BAYAR.ekuitas);
    // Kontrol neraca tidak menangkap keadaan ini (alasan D-14).
    periksaInvarian(h);
  });
});

// ---------------------------------------------------------------------------
// Varian keputusan 26
// ---------------------------------------------------------------------------

describe("simulasi dua musim: keputusan 26, saldo piutang negatif (D-6; ATURAN 19 no. 27)", () => {
  const sim = jalankan();
  // R1 −1.500.000 (Kas Pemodal) sebelum s2 ditutup.
  const dC = { ...sim.data.C, transaksi: [...sim.data.C.transaksi, transaksiSimulasi(PENGEMBALIAN_SIMULASI)] };
  const t2 = tutup(dC, "s2", TUTUP_SIMULASI.s2);
  const h = hitung(t2.data, TUTUP_SIMULASI.s2).h;

  it("R1 bersumber Kas Pemodal (kritik akuntansi S-7.2)", () => {
    expect(PENGEMBALIAN_SIMULASI.sumber_dana).toBe("kas_pemodal");
  });

  it("saldo −300.000 tidak dipotong: dipotong 0, dibayarkan = BH-4 1.764.000, sesudah −300.000", () => {
    expect(t2.angka.bagi_hasil).toEqual({ ...HARAPAN_BAGI_HASIL.s2, ...HARAPAN_KEPUTUSAN_26.s2 });
    expect(t2.angka.bagi_hasil.piutang_dipotong).not.toBe(HARAPAN_KEPUTUSAN_26.lama.piutang_dipotong);
    expect(h.bagi_hasil.saldo_piutang_kini).toBe(HARAPAN_KEPUTUSAN_26.saldo_piutang_kini);
  });

  it("neraca: NR-1.2 −300.000, NR-4.4 1.764.000, total aset 1.610.000, ekuitas −154.000, NR-5.1 10.800.000, seimbang", () => {
    periksaNeraca(h.neraca, HARAPAN_KEPUTUSAN_26.neraca);
    periksaInvarian(h);
  });

  it("Lengkapi data L-12 (saldo piutang Pengelola negatif) tampil bagi Pemodal", () => {
    const pemodal = {
      peran: "pemodal" as const,
      sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
      usaha_id: USAHA_SIMULASI,
    };
    const l = potongLengkapi(pemodal, { data: t2.data, inti: h, modul: null }, {}, { batasContoh: 10 });
    expect(l?.butir.map((b) => b.kode)).toContain("L-12");
    // Kontrol: tanpa R1 butir itu tidak ada.
    const tanpa = potongLengkapi(pemodal, { data: sim.data.D, inti: sim.langkah.D, modul: null }, {}, { batasContoh: 10 });
    expect(tanpa?.butir.map((b) => b.kode)).not.toContain("L-12");
  });

  describe("musim ke-3 (kritik akuntansi S-8.3): saldo −300.000 + kasbon baru", () => {
    // s3 baru dibuat sesudah s2 ditutup (pembagi LB-3/LB-4 s1 dan s2 tidak berubah).
    const d3: DataHitung = {
      ...t2.data,
      siklus: [...t2.data.siklus, musimSimulasi(MUSIM_KETIGA_SIMULASI)],
      transaksi: [...t2.data.transaksi, transaksiSimulasi(PIUTANG_KETIGA_SIMULASI)],
      penjualan: [...t2.data.penjualan, penjualanSimulasi(PENJUALAN_KETIGA_SIMULASI)],
    };
    const t3 = tutup(d3, "s3", TUTUP_SIMULASI.s3);
    const h3 = hitung(t3.data, TUTUP_SIMULASI.s3).h;

    it("LB dan BH-1..BH-8 s3, BH-7: saldo 200.000 dipotong penuh, dibayarkan 852.000", () => {
      expect(t3.angka.laba).toMatchObject(HARAPAN_MUSIM_KETIGA.laba);
      expect(t3.angka.bagi_hasil).toEqual(HARAPAN_MUSIM_KETIGA.bagi_hasil);
    });

    it("dipotong dan dibayarkan per musim (neraca sama di aturan lama dan baru, jadi ini yang membuktikan D-6)", () => {
      const s2 = musimBH(h3, "s2");
      const s3 = musimBH(h3, "s3");
      expect([s2.piutang_dipotong, s2.dibayarkan]).toEqual([0, 1_764_000]);
      expect([s3.piutang_dipotong, s3.dibayarkan]).toEqual([200_000, 852_000]);
      expect(s2.dibayarkan).not.toBe(HARAPAN_MUSIM_KETIGA.lama.s2_dibayarkan);
      expect(s3.dibayarkan).not.toBe(HARAPAN_MUSIM_KETIGA.lama.s3_dibayarkan);
      expect(h3.bagi_hasil.saldo_piutang_kini).toBe(0);
    });

    it("neraca sesudah s3 ditutup: AS-4 900.000 = Σ BH-2, total aset 1.040.000, NR-4.4 2.616.000, seimbang", () => {
      periksaNeraca(h3.neraca, HARAPAN_MUSIM_KETIGA.neraca);
      periksaInvarian(h3);
      expect(h3.aset.akumulasi).toBe(HARAPAN_MUSIM_KETIGA.as4);
      expect(h3.bagi_hasil.total_ditutup.penyusutan).toBe(HARAPAN_MUSIM_KETIGA.as4);
    });
  });
});

// ---------------------------------------------------------------------------
// Varian pengaturan
// ---------------------------------------------------------------------------

describe("simulasi dua musim: perlakuan rugi lain (§1.7)", () => {
  it.each(["ditanggung_pemodal", "dibagi_porsi"] as const)("%s", (perlakuan_rugi) => {
    const sim = jalankan({ perlakuan_rugi });
    const harapan = HARAPAN_PERLAKUAN[perlakuan_rugi];
    expect(sim.t1.angka.bagi_hasil).toMatchObject(harapan.s1);
    expect(sim.t2.angka.bagi_hasil).toMatchObject(harapan.s2);
    expect(sim.t1.angka.versi === 2 && sim.t1.angka.parameter.perlakuan_rugi).toBe(perlakuan_rugi);
    expect(sim.langkah.D.bagi_hasil.hutang_bagi_hasil).toBe(harapan.hutang_bagi_hasil_d);
    expect(sim.langkah.D.bagi_hasil.saldo_rugi_kini).toBe(0);
    for (const l of LANGKAH) periksaInvarian(sim.langkah[l]);
    // LB tidak bergantung pada perlakuan rugi.
    expect(sim.t2.angka.laba).toMatchObject(HARAPAN_LABA.s2);
  });
});

describe("simulasi dua musim: porsi Pengelola 0,1 (kritik akuntansi S-8.1, cabang BH-4 < saldo piutang)", () => {
  const sim = jalankan({ porsi_pengelola: 0.1 });

  it("s2: BH-4 441.000 dipotong seluruhnya dari saldo 1.200.000, dibayarkan 0, sisa piutang 759.000", () => {
    expect(sim.t2.angka.bagi_hasil).toMatchObject(HARAPAN_PORSI_01.s2);
  });

  it("neraca D: NR-1.2 759.000, NR-4.4 0, NR-5.6 −441.000, total aset 2.669.000, seimbang", () => {
    periksaNeraca(sim.langkah.D.neraca, HARAPAN_PORSI_01.neraca_d);
    periksaInvarian(sim.langkah.D);
    // Tidak ada sisa yang bisa dibayar (perintah bayar menolak, D-15).
    expect(musimBH(sim.langkah.D, "s2").sisa_dibayar).toBe(0);
  });
});

describe("simulasi dua musim: gagal panen (kritik akuntansi S-8.2)", () => {
  const tanpaPanen = (gagal_panen: boolean): DataHitung => {
    const d = dataHitungSimulasi("A");
    return {
      ...d,
      siklus: d.siklus.map((s) => (s.id === "s1" ? { ...s, gagal_panen } : s)),
      penjualan: d.penjualan.filter((p) => p.siklus_id !== "s1"),
    };
  };

  it("tanpa penjualan dan tanpa tanda gagal panen: tutup buku ditolak (belum_ada_penjualan)", () => {
    const { k, h } = hitung(tanpaPanen(false), TUTUP_SIMULASI.s1);
    expect(susunTutupBuku(k, h, "s1", TUTUP_SIMULASI.s1)).toEqual({ boleh: false, alasan: "belum_ada_penjualan" });
  });

  it("ditandai gagal panen: LB-1 0, LB-5 −3.770.000, BH-3 −4.970.000 dibawa, dicakup sama dengan s1 utama", () => {
    const t = tutup(tanpaPanen(true), "s1", TUTUP_SIMULASI.s1);
    const g = HARAPAN_GAGAL_PANEN.s1;
    expect(t.angka.laba).toMatchObject({ penerimaan_bersih: g.penerimaan_bersih, laba_usahatani: g.laba_usahatani, panen_kg: 0 });
    expect(t.angka.bagi_hasil).toMatchObject({ laba_musim: g.laba_musim, saldo_rugi_akhir: g.saldo_rugi_akhir, keterangan: g.keterangan });
    expect(t.dicakup).toEqual(HARAPAN_DICAKUP.s1);
    const h = hitung(t.data, TUTUP_SIMULASI.s1).h;
    expect(h.bagi_hasil.saldo_rugi_kini).toBe(g.saldo_rugi_akhir);
    periksaInvarian(h);
  });
});

describe("fixture simulasi", () => {
  it("transaksi_dicakup hanya memuat kode transaksi skenario", () => {
    const kode = new Set(TRANSAKSI_SIMULASI.map((b) => b.kode));
    for (const k of [...HARAPAN_DICAKUP.s1, ...HARAPAN_DICAKUP.s2]) expect(kode.has(k)).toBe(true);
    expect(urut(HARAPAN_DICAKUP.s1)).toEqual(HARAPAN_DICAKUP.s1);
  });

  it("pengaturan bawaan sesuai §1.1", () => {
    expect(PENGATURAN_SIMULASI).toMatchObject({
      porsi_pengelola: 0.4,
      potong_biaya_umum: true,
      potong_penyusutan: true,
      perlakuan_rugi: "dibawa",
      siklus_per_tahun: 3,
      masa_manfaat_persiapan_milik_tahun: 5,
    });
  });
});
