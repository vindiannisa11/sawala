/**
 * Uji satuan keluarga NR (ATURAN §9): NR-1.1 sampai NR-6, cabang Sawala dan mode setia.
 *
 * Ketergantungan dibangun dengan fungsi keluarga yang sebenarnya (DO, TX, HT, AS, LB). BH (bagi hasil) diberikan
 * sebagai masukan buatan (bagiHasilUji), karena NR hanya membaca empat angkanya: Σ BH-4 musim ditutup, Σ piutang
 * dipotong, Σ dibayar tunai (dan hutang_bagi_hasil, yang tidak dipakai NR karena isinya sama).
 *
 * Kasus (catatan ATURAN §9 dan rancang-hitung §7): neraca seimbang dengan musim ditutup (angka tutup buku), piutang
 * dipotong, pembayaran tunai (sebelum dan sesudah bayar), BH-4 negatif, golongan hutang (tanah, sewa, lainnya;
 * setia dari teks Uraian), talangan, nilai kosong, transaksi tanpa jenis (NR-6 SELISIH), total aset 0.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungAset,
  hitungBagiHasil,
  hitungDana,
  hitungHutang,
  hitungLaba,
  hitungIntiDariKonteks,
  hitungNeraca,
  hitungTransaksi,
  susunTutupBuku,
  type AngkaLabaMusim,
  type DataHitung,
  type HasilBagiHasil,
  type HasilHitungInti,
  type HasilNeraca,
  type HutangHitung,
  type PenjualanHitung,
  type SiklusHitung,
  type TransaksiHitung,
  type TutupBukuHitung,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

// ---------------------------------------------------------------------------
// Pembangun data
// ---------------------------------------------------------------------------

let nomor = 0;
function tx(o: Partial<TransaksiHitung>): TransaksiHitung {
  nomor++;
  return {
    id: `t${nomor}`,
    tanggal: "2026-10-01",
    no_bukti: `B${nomor}`,
    sub_kategori_id: "sub-bu",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: null,
    tahun_usaha_id: null,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: 0,
    status: "lunas",
    dibayar_ke: null,
    sumber_dana: "kas_pemodal",
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}

function musim(o: Partial<SiklusHitung> & { id: string; urutan: number }): SiklusHitung {
  return {
    nama: `Musim ${o.id}`,
    komoditas: null,
    jenis: "produksi",
    tahun_usaha_id: "th1",
    tanggung_biaya_bersama: true,
    status: "terbuka",
    tanggal_buka: "2026-09-01",
    tanggal_tutup: null,
    gagal_panen: false,
    ...o,
  };
}

function hutang(o: Partial<HutangHitung> & { id: string; jumlah_awal: number; terkait: HutangHitung["terkait"] }): HutangHitung {
  return {
    tanggal: "2026-09-15",
    pihak: `Pihak ${o.id}`,
    uraian: null,
    jatuh_tempo: null,
    tahun_usaha_id: "th1",
    unit_id: null,
    transaksi_asal_id: null,
    ...o,
  };
}

function jual(o: Partial<PenjualanHitung> & { id: string }): PenjualanHitung {
  return { tanggal: "2027-01-10", unit_id: null, siklus_id: "s1", berat_kg: null, harga_per_kg: null, potongan_per_kg: 0, ...o };
}

function tutup(
  siklus_id: string,
  laba: Partial<AngkaLabaMusim>,
  transaksi_dicakup: string[] = [],
  tanggal_tutup = "2027-01-31",
): TutupBukuHitung {
  return {
    id: `tb-${siklus_id}`,
    siklus_id,
    tanggal_tutup,
    angka: { ...ANGKA_TUTUP_BUKU_NOL, laba: { ...ANGKA_TUTUP_BUKU_NOL.laba, ...laba } },
    transaksi_dicakup,
  };
}

/** Kebun uji: kategori dengan nama netral; pembeda hanya peran (ATURAN §0). Satu musim produksi s1, persiapan p1. */
function kebun(o: Partial<DataHitung> = {}): DataHitung {
  return dataHitungUji({
    siklus: [musim({ id: "p1", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false }), musim({ id: "s1", urutan: 1 })],
    kategori: [
      { id: "k-tanah", nama: "Kategori 1", peran: "tanah", urutan: 1, aktif: true },
      { id: "k-alat", nama: "Kategori 2", peran: "alat", urutan: 2, aktif: true },
      { id: "k-infra", nama: "Kategori 3", peran: "infrastruktur", urutan: 3, aktif: true },
      { id: "k-sewa", nama: "Kategori 4", peran: "sewa", urutan: 4, aktif: true },
      { id: "k-sapro", nama: "Kategori 5", peran: "saprodi", urutan: 5, aktif: true },
      { id: "k-lain", nama: "Kategori 6", peran: null, urutan: 6, aktif: true },
      { id: "k-kasbon", nama: "Kategori 7", peran: "kasbon_pengelola", urutan: 7, aktif: true },
    ],
    sub_kategori: [
      { id: "sub-tanah", kategori_id: "k-tanah", nama: "Sub 1", jenis: "investasi", urutan: 1, aktif: true },
      { id: "sub-alat", kategori_id: "k-alat", nama: "Sub 2", jenis: "investasi", urutan: 2, aktif: true },
      { id: "sub-infra", kategori_id: "k-infra", nama: "Sub 3", jenis: "investasi", urutan: 3, aktif: true },
      { id: "sub-inv-lain", kategori_id: "k-lain", nama: "Sub 4", jenis: "investasi", urutan: 4, aktif: true },
      { id: "sub-sewa", kategori_id: "k-sewa", nama: "Sub 5", jenis: "biaya_usahatani", urutan: 5, aktif: true },
      { id: "sub-bu", kategori_id: "k-sapro", nama: "Sub 6", jenis: "biaya_usahatani", urutan: 6, aktif: true },
      { id: "sub-umum", kategori_id: "k-lain", nama: "Sub 7", jenis: "biaya_umum", urutan: 7, aktif: true },
      { id: "sub-piutang", kategori_id: "k-kasbon", nama: "Sub 8", jenis: "piutang_pengelola", urutan: 8, aktif: true },
    ],
    ...o,
  });
}

/** Transaksi kebun dasar: semua jenis dan peran yang dipakai neraca. */
function transaksiDasar(): TransaksiHitung[] {
  return [
    tx({ id: "bu", sub_kategori_id: "sub-bu", siklus_id: "s1", jumlah: 300_000, sumber_dana: "dana_operasional" }),
    tx({ id: "sewa", sub_kategori_id: "sub-sewa", siklus_id: "s1", tahun_usaha_id: "th1", jumlah: 2_000_000 }),
    tx({ id: "tanah", sub_kategori_id: "sub-tanah", jumlah: 5_000_000 }),
    tx({ id: "alat", sub_kategori_id: "sub-alat", jumlah: 700_000 }),
    tx({ id: "infra", sub_kategori_id: "sub-infra", jumlah: 400_000 }),
    tx({ id: "inv-lain", sub_kategori_id: "sub-inv-lain", jumlah: 100_000 }),
    tx({ id: "umum", sub_kategori_id: "sub-umum", jumlah: 250_000, sumber_dana: "dana_operasional" }),
    tx({ id: "piutang", sub_kategori_id: "sub-piutang", jumlah: 150_000, sumber_dana: "dana_operasional" }),
  ];
}

const KIRIMAN = [{ id: "do1", tanggal: "2026-09-20", jumlah: 1_000_000, uraian: null }];

/** HasilBagiHasil buatan: hanya ruas yang dibaca NR yang bermakna; sisanya nol. */
function bagiHasilUji(o: { bagian_pengelola?: number; piutang_dipotong?: number; tunai?: number } = {}): HasilBagiHasil {
  const x = o.bagian_pengelola ?? 0;
  const p = o.piutang_dipotong ?? 0;
  const t = o.tunai ?? 0;
  return {
    musim: [],
    total_ditutup: { laba_usahatani: 0, bagian_biaya_umum: 0, penyusutan: 0, laba_musim: 0, bagian_pengelola: x, bagian_pemodal: 0 },
    piutang_dipotong_total: p,
    dibayar_tunai_total: t,
    dibayar_tanpa_tutup: 0,
    hutang_bagi_hasil: x - p - t,
    saldo_rugi_kini: 0,
    saldo_piutang_kini: 0,
    setia_penyelesaian: null,
  };
}

type Dep = Pick<HasilHitungInti, "transaksi" | "dana" | "hutang" | "laba" | "bagi_hasil" | "aset">;

function hitung(d: DataHitung, setia = false, bagi_hasil: HasilBagiHasil = bagiHasilUji()): { n: HasilNeraca; dep: Dep } {
  const k = buatKonteksHitung(d, opsiUji({ setia }));
  const dana = hitungDana(k);
  const hutangH = hitungHutang(k);
  const dep: Dep = {
    dana,
    transaksi: hitungTransaksi(k, { dana }),
    hutang: hutangH,
    aset: hitungAset(k),
    laba: hitungLaba(k, { hutang: hutangH }),
    bagi_hasil,
  };
  return { n: hitungNeraca(k, dep), dep };
}

const dekat = (x: number | null | undefined, v: number) => expect(x ?? NaN).toBeCloseTo(v, 6);

/** NR-1, NR-2, NR-4, NR-5 dan total sama dengan jumlah pos-posnya; NR-6 seimbang. */
function periksaSusunan(n: HasilNeraca, seimbang = true) {
  // NR-1
  dekat(n.aset_lancar, n.kas_dana_operasional + n.piutang_pengelola + n.sewa_dibayar_di_muka + n.biaya_tanaman_dalam_proses);
  // NR-2
  dekat(n.aset_tetap, n.tanah + n.alat + n.infrastruktur + n.investasi_lainnya + n.akumulasi_penyusutan);
  dekat(n.total_aset, n.aset_lancar + n.aset_tetap + n.aset_lain_dari_hutang);
  // NR-4
  dekat(n.kewajiban, n.hutang_tanah + n.hutang_sewa + n.hutang_lainnya + n.hutang_bagi_hasil);
  // NR-5
  dekat(
    n.ekuitas,
    n.modal_disetor + n.penerimaan_panen + n.panen_diserahkan + n.biaya_pokok_musim_selesai + n.beban_umum_dan_penyusutan + n.bagian_laba_pengelola,
  );
  dekat(n.selisih, n.total_aset - (n.kewajiban + n.ekuitas));
  if (seimbang) {
    // NR-6
    dekat(n.selisih, 0);
    expect(n.status).toBe("seimbang");
  }
}

// ---------------------------------------------------------------------------

describe("NR dasar (musim terbuka)", () => {
  const d = kebun({ transaksi: transaksiDasar(), dana_operasional: KIRIMAN });

  it("NR-1.1 sampai NR-1.4 dan NR-1 aset lancar", () => {
    const { n } = hitung(d);
    // NR-1.1: kiriman 1.000.000 − belanja dana operasional (300.000 + 250.000 + 150.000).
    expect(n.kas_dana_operasional).toBe(300_000);
    // NR-1.2: Σ Piutang Pengelola, belum ada pemotongan.
    expect(n.piutang_pengelola).toBe(150_000);
    // NR-1.3: Σ BU berperan sewa + sisa hutang sewa (0) − LB-4 musim selesai (0).
    expect(n.sewa_dibayar_di_muka).toBe(2_000_000);
    // NR-1.4: Σ BU − sewa.
    expect(n.biaya_tanaman_dalam_proses).toBe(300_000);
    // NR-1
    expect(n.aset_lancar).toBe(2_750_000);
  });

  it("NR-2.1 sampai NR-2.5, NR-2 aset tetap, NR-3", () => {
    const { n } = hitung(d);
    expect(n.tanah).toBe(5_000_000); // NR-2.1
    expect(n.alat).toBe(700_000); // NR-2.2
    expect(n.infrastruktur).toBe(400_000); // NR-2.3
    expect(n.investasi_lainnya).toBe(100_000); // NR-2.4: Investasi berkategori di luar tanah, alat, infrastruktur
    expect(n.akumulasi_penyusutan).toBe(0); // NR-2.5 (tanpa −0)
    expect(Object.is(n.akumulasi_penyusutan, -0)).toBe(false);
    expect(n.aset_tetap).toBe(6_200_000); // NR-2
    expect(n.aset_lain_dari_hutang).toBe(0); // NR-3
    expect(n.total_aset).toBe(8_950_000);
  });

  it("NR-4.1 sampai NR-4.4, NR-4, NR-5.1 sampai NR-5.6, NR-5, NR-6", () => {
    const { n } = hitung(d);
    expect([n.hutang_tanah, n.hutang_sewa, n.hutang_lainnya, n.hutang_bagi_hasil, n.kewajiban]).toEqual([0, 0, 0, 0, 0]);
    // NR-5.1: TX-4 8.900.000 + sisa kiriman 300.000 − talangan 0.
    expect(n.modal_disetor).toBe(9_200_000);
    expect(n.penerimaan_panen).toBe(0); // NR-5.2
    expect(n.panen_diserahkan).toBe(0); // NR-5.3
    expect(n.biaya_pokok_musim_selesai).toBe(0); // NR-5.4
    expect(n.beban_umum_dan_penyusutan).toBe(-250_000); // NR-5.5
    expect(n.bagian_laba_pengelola).toBe(0); // NR-5.6
    expect(Object.is(n.bagian_laba_pengelola, -0)).toBe(false);
    expect(n.ekuitas).toBe(8_950_000); // NR-5
    periksaSusunan(n);
    expect(n.persen_ekuitas).toBe(1);
  });

  it("nama kategori dan sub kategori diganti: hasil sama (pembeda hanya peran)", () => {
    const ganti = structuredClone(d);
    ganti.kategori = ganti.kategori.map((x, i) => ({ ...x, nama: `Nama baru ${i}` }));
    ganti.sub_kategori = ganti.sub_kategori.map((x, i) => ({ ...x, nama: `Sub baru ${i}` }));
    expect(hitung(ganti).n).toEqual(hitung(d).n);
  });

  it("data kosong: total aset 0, persen ekuitas kosong, NR-6 seimbang", () => {
    const { n } = hitung(kebun());
    expect(n.total_aset).toBe(0);
    expect(n.persen_ekuitas).toBeNull();
    expect(n.status).toBe("seimbang");
  });
});

describe("NR golongan hutang (NR-1.3, NR-2.1, NR-3, NR-4.1, NR-4.2, NR-4.3)", () => {
  it("Sawala: golongan dipilih; cicilan menunjuk hutangnya", () => {
    const d = kebun({
      hutang: [
        hutang({ id: "h-tanah", jumlah_awal: 10_000_000, terkait: "tanah" }),
        hutang({ id: "h-sewa", jumlah_awal: 3_000_000, terkait: "sewa" }),
        hutang({ id: "h-lain", jumlah_awal: 500_000, terkait: "lainnya" }),
      ],
      transaksi: [
        tx({ sub_kategori_id: "sub-tanah", jumlah: 4_000_000, status: "cicilan_hutang", hutang_id: "h-tanah" }),
        tx({ sub_kategori_id: "sub-sewa", tahun_usaha_id: "th1", jumlah: 1_000_000, status: "cicilan_hutang", hutang_id: "h-sewa" }),
      ],
    });
    const { n } = hitung(d);
    expect(n.tanah).toBe(10_000_000); // NR-2.1: dibayar 4 jt + sisa hutang tanah 6 jt
    expect(n.sewa_dibayar_di_muka).toBe(3_000_000); // NR-1.3: senilai kontrak
    expect(n.aset_lain_dari_hutang).toBe(500_000); // NR-3
    expect(n.hutang_tanah).toBe(6_000_000); // NR-4.1
    expect(n.hutang_sewa).toBe(2_000_000); // NR-4.2
    expect(n.hutang_lainnya).toBe(500_000); // NR-4.3
    expect(n.kewajiban).toBe(8_500_000); // NR-4
    periksaSusunan(n);
  });

  it("hutang lainnya dibayar lebih: sisa negatif masuk NR-3 dan NR-4.3, neraca tetap seimbang", () => {
    const d = kebun({
      hutang: [hutang({ id: "h-lain", jumlah_awal: 500_000, terkait: "lainnya" })],
      transaksi: [tx({ sub_kategori_id: "sub-bu", jumlah: 600_000, status: "cicilan_hutang", hutang_id: "h-lain" })],
    });
    const { n } = hitung(d);
    expect(n.aset_lain_dari_hutang).toBe(-100_000);
    expect(n.hutang_lainnya).toBe(-100_000);
    periksaSusunan(n);
  });

  it("setia: golongan dari teks Uraian (19 no. 3); Sawala: dari pilihan", () => {
    const d = kebun({ hutang: [hutang({ id: "h1", jumlah_awal: 800_000, terkait: "lainnya", uraian: "Sisa sewa lahan" })] });
    const setia = hitung(d, true).n;
    expect(setia.hutang_sewa).toBe(800_000); // NR-4.2
    expect(setia.sewa_dibayar_di_muka).toBe(800_000); // NR-1.3
    expect(setia.aset_lain_dari_hutang).toBe(0); // NR-3
    expect(setia.hutang_lainnya).toBe(0); // NR-4.3
    periksaSusunan(setia);
    const sawala = hitung(d).n;
    expect(sawala.hutang_sewa).toBe(0);
    expect(sawala.aset_lain_dari_hutang).toBe(800_000);
    expect(sawala.hutang_lainnya).toBe(800_000);
    periksaSusunan(sawala);
  });
});

describe("NR talangan Pengelola (NR-4.3, NR-5.1)", () => {
  it("belanja melebihi kiriman: kas 0, talangan menjadi hutang lainnya dan mengurangi modal disetor", () => {
    const d = kebun({
      dana_operasional: [{ id: "do1", tanggal: "2026-09-20", jumlah: 100_000, uraian: null }],
      transaksi: [tx({ sub_kategori_id: "sub-bu", siklus_id: "s1", jumlah: 250_000, sumber_dana: "dana_operasional" })],
    });
    const { n, dep } = hitung(d);
    expect(dep.dana.talangan).toBe(150_000);
    expect(n.kas_dana_operasional).toBe(0); // NR-1.1
    expect(n.hutang_lainnya).toBe(150_000); // NR-4.3
    expect(n.modal_disetor).toBe(100_000); // NR-5.1: 250.000 + 0 − 150.000
    periksaSusunan(n);
  });
});

describe("NR musim ditutup (tutup buku; NR-1.3, NR-1.4, NR-2.5, NR-5.4, NR-5.5)", () => {
  const angkaS1: Partial<AngkaLabaMusim> = { bu_langsung: 300_000, beban_persiapan: 200_000, bagian_sewa: 1_000_000 };
  function kebunDitutup(jumlahBu = 300_000): DataHitung {
    return kebun({
      transaksi: [
        tx({ id: "bu", sub_kategori_id: "sub-bu", siklus_id: "s1", jumlah: jumlahBu }),
        tx({ id: "persiapan", sub_kategori_id: "sub-bu", siklus_id: "p1", jumlah: 600_000 }),
        tx({ id: "sewa", sub_kategori_id: "sub-sewa", tahun_usaha_id: "th1", jumlah: 3_000_000 }),
        tx({ id: "alat", sub_kategori_id: "sub-alat", jumlah: 900_000, aset_id: "a1" }),
      ],
      aset: [{ id: "a1", nama: "Aset 1", umur_tahun: 1 }],
      tutup_buku: [tutup("s1", angkaS1, ["bu", "sewa"])],
    });
  }

  it("angka musim ditutup diambil dari tutup buku; neraca seimbang", () => {
    const { n, dep } = hitung(kebunDitutup());
    expect(dep.laba.musim[0].dari_tutup_buku).toBe(true);
    expect(n.sewa_dibayar_di_muka).toBe(2_000_000); // NR-1.3: 3 jt − LB-4 1 jt
    expect(n.biaya_tanaman_dalam_proses).toBe(400_000); // NR-1.4: 900.000 − 300.000 − 200.000 (sisa persiapan tetap aset)
    expect(n.akumulasi_penyusutan).toBe(-300_000); // NR-2.5: −AS-4 = −(900.000 ÷ (1 × 3)) × 1 musim
    expect(n.biaya_pokok_musim_selesai).toBe(-1_500_000); // NR-5.4
    expect(n.beban_umum_dan_penyusutan).toBe(-300_000); // NR-5.5
    periksaSusunan(n);
  });

  it("transaksi musim ditutup berubah: NR-5.4 tetap angka tersimpan, neraca tetap seimbang", () => {
    const { n } = hitung(kebunDitutup(350_000));
    expect(n.biaya_pokok_musim_selesai).toBe(-1_500_000);
    expect(n.biaya_tanaman_dalam_proses).toBe(450_000);
    periksaSusunan(n);
  });

  it("setia: musim selesai dihitung ulang; LB-2 Excel memuat sewa bermusim sehingga NR-1.4 bisa negatif (Excel D10)", () => {
    const d = kebun({
      siklus: [musim({ id: "p1", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false }), musim({ id: "s1", urutan: 1, status: "ditutup" })],
      transaksi: [
        tx({ sub_kategori_id: "sub-bu", siklus_id: "s1", jumlah: 300_000 }),
        tx({ sub_kategori_id: "sub-sewa", siklus_id: "s1", tahun_usaha_id: "th1", jumlah: 3_000_000 }),
      ],
    });
    const setia = hitung(d, true);
    // LB-2 setia 3,3 jt (memuat sewa), LB-4 setia 3 jt ÷ n (n = 1).
    expect(setia.n.sewa_dibayar_di_muka).toBe(0);
    expect(setia.n.biaya_tanaman_dalam_proses).toBe(-3_000_000);
    expect(setia.n.biaya_pokok_musim_selesai).toBe(-6_300_000);
    periksaSusunan(setia.n);
    // Sawala: LB-2 tanpa sewa; sewa hanya lewat LB-4.
    const sawala = hitung(d);
    expect(sawala.n.sewa_dibayar_di_muka).toBe(0);
    expect(sawala.n.biaya_tanaman_dalam_proses).toBe(0);
    expect(sawala.n.biaya_pokok_musim_selesai).toBe(-3_300_000);
    periksaSusunan(sawala.n);
  });

  it("aset dibeli di antara dua tutup buku: NR-2.5 dan NR-5.5 hanya memuat musim sesudah perolehan (19 no. 24); seimbang", () => {
    // s1 ditutup 31 Jan 2027, alat 900.000 (umur 1 → AS-2 300.000) dibeli 15 Feb 2027, s2 ditutup 31 Mei 2027.
    const d = kebun({
      siklus: [
        musim({ id: "p1", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false }),
        musim({ id: "s1", urutan: 1, status: "ditutup", tanggal_tutup: "2027-01-31" }),
        musim({ id: "s2", urutan: 2, status: "ditutup", tanggal_tutup: "2027-05-31" }),
        musim({ id: "s3", urutan: 3 }),
      ],
      transaksi: [
        tx({ id: "bu", sub_kategori_id: "sub-bu", siklus_id: "s1", jumlah: 300_000 }),
        tx({ id: "umum", sub_kategori_id: "sub-umum", jumlah: 250_000 }),
        tx({ id: "alat", sub_kategori_id: "sub-alat", jumlah: 900_000, aset_id: "a1", tanggal: "2027-02-15" }),
      ],
      aset: [{ id: "a1", nama: "Aset 1", umur_tahun: 1 }],
      tutup_buku: [
        tutup("s1", { bu_langsung: 300_000 }, ["bu"], "2027-01-31"),
        tutup("s2", {}, [], "2027-05-31"),
      ],
    });
    const { n, dep } = hitung(d);
    expect(dep.aset.musim_selesai).toBe(2);
    expect(dep.aset.akumulasi).toBe(300_000); // AS-4: s2 saja (Excel: 2 × 300.000)
    expect(n.akumulasi_penyusutan).toBe(-300_000); // NR-2.5
    expect(n.beban_umum_dan_penyusutan).toBe(-550_000); // NR-5.5: −250.000 − AS-4
    expect(n.aset_tetap).toBe(600_000); // NR-2
    periksaSusunan(n);
    // Mode setia: AS-3 × 2 musim selesai; neraca tetap seimbang.
    const setia = hitung(d, true);
    expect(setia.n.akumulasi_penyusutan).toBe(-600_000);
    expect(setia.n.beban_umum_dan_penyusutan).toBe(-850_000);
    periksaSusunan(setia.n);
  });
});

describe("NR bagi hasil: piutang dipotong dan pembayaran tunai (NR-1.2, NR-4.4, NR-5.1, NR-5.6)", () => {
  const d = kebun({ transaksi: transaksiDasar(), dana_operasional: KIRIMAN });

  it("piutang dipotong: NR-1.2 berkurang, sisa bagian Pengelola menjadi hutang bagi hasil", () => {
    const awal = hitung(d).n;
    const { n } = hitung(d, false, bagiHasilUji({ bagian_pengelola: 3_000_000, piutang_dipotong: 100_000 }));
    expect(n.piutang_pengelola).toBe(50_000); // NR-1.2: 150.000 − 100.000
    expect(n.hutang_bagi_hasil).toBe(2_900_000); // NR-4.4
    expect(n.bagian_laba_pengelola).toBe(-3_000_000); // NR-5.6
    expect(n.modal_disetor).toBe(awal.modal_disetor); // NR-5.1 tanpa pembayaran tunai
    periksaSusunan(n);
  });

  it("pembayaran tunai: hutang bagi hasil turun, modal disetor naik; seimbang sebelum dan sesudah bayar", () => {
    const sebelum = hitung(d, false, bagiHasilUji({ bagian_pengelola: 3_000_000, piutang_dipotong: 100_000 })).n;
    const sesudah = hitung(d, false, bagiHasilUji({ bagian_pengelola: 3_000_000, piutang_dipotong: 100_000, tunai: 2_900_000 })).n;
    expect(sesudah.hutang_bagi_hasil).toBe(0); // NR-4.4
    expect(sesudah.modal_disetor - sebelum.modal_disetor).toBe(2_900_000); // NR-5.1
    expect(sesudah.total_aset).toBe(sebelum.total_aset);
    periksaSusunan(sebelum);
    periksaSusunan(sesudah);
  });

  it("BH-4 negatif (dibagi sesuai porsi): piutang dipotong = BH-4, piutang Pengelola bertambah", () => {
    const { n } = hitung(d, false, bagiHasilUji({ bagian_pengelola: -1_000_000, piutang_dipotong: -1_000_000 }));
    expect(n.piutang_pengelola).toBe(1_150_000); // NR-1.2
    expect(n.hutang_bagi_hasil).toBe(0); // NR-4.4
    expect(n.bagian_laba_pengelola).toBe(1_000_000); // NR-5.6
    periksaSusunan(n);
  });

  it("setia: tanpa suku piutang dipotong dan pembayaran tunai; NR-4.4 = NR-5.6 = 0 (19 no. 12)", () => {
    const bh = bagiHasilUji({ bagian_pengelola: 3_000_000, piutang_dipotong: 100_000, tunai: 500_000 });
    const { n } = hitung(d, true, bh);
    expect(n.piutang_pengelola).toBe(150_000); // NR-1.2
    expect(n.hutang_bagi_hasil).toBe(0); // NR-4.4
    expect(n.bagian_laba_pengelola).toBe(0); // NR-5.6
    expect(n.modal_disetor).toBe(9_200_000); // NR-5.1
    expect(n).toEqual(hitung(d, true).n);
    periksaSusunan(n);
  });
});

describe("NR dengan BH sebenarnya (musim ditutup, piutang dipotong, pembayaran tunai)", () => {
  it("tutup buku menyimpan BH-4 dan piutang dipotong; pembayaran tunai dicatat; NR-4.4 sama dengan BH, neraca seimbang", () => {
    const d = kebun({
      transaksi: [
        tx({ id: "bu", sub_kategori_id: "sub-bu", siklus_id: "s1", jumlah: 300_000 }),
        tx({ id: "piutang", sub_kategori_id: "sub-piutang", jumlah: 150_000 }),
        tx({ id: "umum", sub_kategori_id: "sub-umum", jumlah: 100_000 }),
      ],
      penjualan: [jual({ id: "j1", berat_kg: 1000, harga_per_kg: 4000 })],
      tutup_buku: [
        {
          ...tutup("s1", { penerimaan_bersih: 4_000_000, bu_langsung: 300_000, laba_usahatani: 3_700_000 }, ["bu", "piutang", "umum"]),
          angka: {
            ...ANGKA_TUTUP_BUKU_NOL,
            laba: { ...ANGKA_TUTUP_BUKU_NOL.laba, penerimaan_bersih: 4_000_000, bu_langsung: 300_000, laba_usahatani: 3_700_000 },
            bagi_hasil: {
              ...ANGKA_TUTUP_BUKU_NOL.bagi_hasil,
              laba_musim: 3_600_000,
              dasar_bagi: 3_600_000,
              bagian_pengelola: 1_800_000,
              bagian_pemodal: 1_800_000,
              saldo_piutang: 150_000,
              piutang_dipotong: 150_000,
              dibayarkan: 1_650_000,
              saldo_piutang_sesudah: 0,
            },
          },
        },
      ],
      pembayaran_bagi_hasil: [{ id: "bayar1", tanggal: "2027-02-05", siklus_id: "s1", jumlah_dibayar: 1_000_000 }],
    });
    const k = buatKonteksHitung(d, opsiUji());
    const dana = hitungDana(k);
    const hutangH = hitungHutang(k);
    const aset = hitungAset(k);
    const laba = hitungLaba(k, { hutang: hutangH });
    const bagi_hasil = hitungBagiHasil(k, { laba, aset });
    const n = hitungNeraca(k, { dana, transaksi: hitungTransaksi(k, { dana }), hutang: hutangH, aset, laba, bagi_hasil });
    expect(n.piutang_pengelola).toBe(0); // NR-1.2: 150.000 − piutang dipotong 150.000
    expect(n.hutang_bagi_hasil).toBe(650_000); // NR-4.4: 1.800.000 − 150.000 − 1.000.000
    expect(n.hutang_bagi_hasil).toBe(bagi_hasil.hutang_bagi_hasil);
    expect(n.bagian_laba_pengelola).toBe(-1_800_000); // NR-5.6
    expect(n.modal_disetor).toBe(1_550_000); // NR-5.1: TX-4 550.000 + tunai 1.000.000
    expect(n.penerimaan_panen).toBe(4_000_000); // NR-5.2 dari angka tersimpan
    expect(n.biaya_pokok_musim_selesai).toBe(-300_000); // NR-5.4
    periksaSusunan(n);
  });
});

describe("NR dengan keputusan 26: saldo piutang negatif tidak dipotong (ATURAN 19 no. 27)", () => {
  it("piutang 300 rb lalu pengembalian 600 rb: NR-1.2 −300 rb, NR-4.4 = BH-4, neraca seimbang sebelum dan sesudah tutup", () => {
    const d = kebun({
      transaksi: [
        tx({ id: "bu", sub_kategori_id: "sub-bu", siklus_id: "s1", jumlah: 300_000 }),
        tx({ id: "p1", sub_kategori_id: "sub-piutang", jumlah: 300_000, sumber_dana: "dana_operasional" }),
        tx({ id: "p2", sub_kategori_id: "sub-piutang", jumlah: -600_000, tanggal: "2026-10-05" }),
      ],
      dana_operasional: KIRIMAN,
      penjualan: [jual({ id: "j1", berat_kg: 1000, harga_per_kg: 4000 })],
    });
    const k0 = buatKonteksHitung(d, opsiUji());
    const sebelum = hitungIntiDariKonteks(k0);
    periksaSusunan(sebelum.neraca);
    expect(sebelum.neraca.piutang_pengelola).toBe(-300_000);
    const r = susunTutupBuku(k0, sebelum, "s1", "2027-01-31");
    if (!r.boleh) throw new Error(r.alasan);
    const a = r.angka.bagi_hasil;
    dekat(a.piutang_dipotong, 0);
    dekat(a.dibayarkan, a.bagian_pengelola);
    dekat(a.saldo_piutang_sesudah, -300_000);
    const sesudah = hitungIntiDariKonteks(
      buatKonteksHitung(
        {
          ...d,
          siklus: d.siklus.map((s) => (s.id === "s1" ? { ...s, status: "ditutup" as const, tanggal_tutup: "2027-01-31" } : s)),
          tutup_buku: [{ id: "tb-s1", siklus_id: "s1", tanggal_tutup: "2027-01-31", angka: r.angka, transaksi_dicakup: r.transaksi_dicakup }],
        },
        opsiUji(),
      ),
    );
    const n = sesudah.neraca;
    expect(n.piutang_pengelola).toBe(-300_000); // NR-1.2
    dekat(n.hutang_bagi_hasil, a.bagian_pengelola); // NR-4.4
    dekat(n.hutang_bagi_hasil, sesudah.bagi_hasil.hutang_bagi_hasil);
    dekat(n.bagian_laba_pengelola, -a.bagian_pengelola); // NR-5.6
    periksaSusunan(n);
  });
});

describe("NR penerimaan panen (NR-5.2, NR-5.3)", () => {
  const d = kebun({
    penjualan: [jual({ id: "j1", berat_kg: 100, harga_per_kg: 5000 }), jual({ id: "j2", siklus_id: null, berat_kg: 10, harga_per_kg: 5000 })],
  });

  it("Sawala: Σ LB-1 (musim produksi); setia: semua baris penjualan (Excel D28); keduanya saling meniadakan", () => {
    const sawala = hitung(d).n;
    expect(sawala.penerimaan_panen).toBe(500_000);
    expect(sawala.panen_diserahkan).toBe(-500_000);
    periksaSusunan(sawala);
    const setia = hitung(d, true).n;
    expect(setia.penerimaan_panen).toBe(550_000);
    expect(setia.panen_diserahkan).toBe(-550_000);
    periksaSusunan(setia);
  });
});

describe("NR-6 kontrol dan nilai kosong", () => {
  it("transaksi tanpa jenis: selisih = −jumlahnya, status selisih", () => {
    const d = kebun({ transaksi: [...transaksiDasar(), tx({ sub_kategori_id: null, jumlah: 5_000 })] });
    const { n, dep } = hitung(d);
    expect(dep.transaksi.tanpa_jenis).toBe(5_000);
    dekat(n.selisih, -5_000);
    expect(n.status).toBe("selisih");
    periksaSusunan(n, false);
  });

  it("selisih di bawah 1 masih seimbang", () => {
    const d = kebun({ transaksi: [tx({ sub_kategori_id: null, jumlah: 0.5 })] });
    const { n } = hitung(d);
    dekat(n.selisih, -0.5);
    expect(n.status).toBe("seimbang");
  });

  it("jumlah kosong dihitung 0; jumlah kosong dengan kuantitas × harga memakai TX-1; neraca seimbang", () => {
    const d = kebun({
      transaksi: [
        tx({ sub_kategori_id: "sub-bu", jumlah: null }),
        tx({ sub_kategori_id: "sub-bu", jumlah: null, kuantitas: 4, harga_satuan: 25_000 }),
        tx({ sub_kategori_id: "sub-alat", jumlah: null }),
      ],
    });
    const { n } = hitung(d);
    expect(n.biaya_tanaman_dalam_proses).toBe(100_000);
    expect(n.alat).toBe(0);
    expect(n.modal_disetor).toBe(100_000);
    periksaSusunan(n);
  });
});
