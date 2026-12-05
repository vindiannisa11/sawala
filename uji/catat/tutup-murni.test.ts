/**
 * Uji murni pemeriksaan, pratinjau, dan sidik tutup buku (rancangan Tahap 4 §4.2, D-9, D-11, D-12; kritik akuntansi
 * W-2, S-3, S-4, S-6, S-12; kritik ux W-3). Data buatan tangan, tanpa basis data.
 */
import { describe, it, expect } from "vitest";
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungInti,
  hitungIntiDariKonteks,
  tulisAngkaTutupBuku,
  type DataHitung,
  type KegiatanHitung,
  type PenjualanHitung,
  type SiklusHitung,
  type TransaksiHitung,
} from "@/inti/hitung";
import { KODE_PERIKSA, TINGKAT_PERIKSA, batasTanggalTutup, periksaTutup, type ButirPeriksa, type KodePeriksa } from "@/inti/catat/tutup/periksa";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import { POLA_SIDIK, sidikTutup } from "@/inti/catat/tutup/sidik";
import { potongTutupBuku } from "@/inti/tampil/laporan/tutup-buku";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { dataHitungUji } from "../bantu/data-hitung";

const HARI = "2027-01-10";
const PEMODAL_UJI: Penonton = {
  peran: "pemodal",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  usaha_id: "u1",
};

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

function jual(siklus_id: string, berat_kg: number | null, harga_per_kg: number | null, tanggal = "2026-12-15"): PenjualanHitung {
  nomor++;
  return { id: `j${nomor}`, tanggal, unit_id: null, siklus_id, berat_kg, harga_per_kg, potongan_per_kg: 0 };
}

function kegiatan(tanggal: string, status: "selesai" | "rencana" = "selesai"): KegiatanHitung {
  nomor++;
  return {
    id: `g${nomor}`,
    tanggal,
    unit_id: null,
    jenis_kegiatan_id: null,
    uraian: null,
    jumlah_pekerja: null,
    pekerja_harian: false,
    porsi_hok: null,
    status,
    kondisi: null,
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
    tanggal_buka: null,
    tanggal_tutup: null,
    gagal_panen: false,
    ...o,
  };
}

/** s1 dibuka 1 Sep (jual 1.000 kg × 3.000, BU 1 jt); s2 dibuka 1 Feb, belum ada apa-apa. siklus_per_tahun 2. */
function kebun(o: Partial<DataHitung> = {}, pengaturan: Partial<DataHitung["pengaturan"]> = {}): DataHitung {
  const d = dataHitungUji({
    siklus: [musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01" }), musim({ id: "s2", urutan: 2, tanggal_buka: "2027-02-01", status: "rencana" })],
    kategori: [
      { id: "k-bu", nama: "Kategori A", peran: "saprodi", urutan: 1, aktif: true },
      { id: "k-umum", nama: "Kategori B", peran: null, urutan: 2, aktif: true },
      { id: "k-kasbon", nama: "Kategori C", peran: "kasbon_pengelola", urutan: 3, aktif: true },
      { id: "k-alat", nama: "Kategori D", peran: "alat", urutan: 4, aktif: true },
      { id: "k-upah", nama: "Kategori E", peran: "tenaga_kerja", urutan: 5, aktif: true },
    ],
    sub_kategori: [
      { id: "sub-bu", kategori_id: "k-bu", nama: "Sub A", jenis: "biaya_usahatani", urutan: 1, aktif: true },
      { id: "sub-umum", kategori_id: "k-umum", nama: "Sub B", jenis: "biaya_umum", urutan: 2, aktif: true },
      { id: "sub-piutang", kategori_id: "k-kasbon", nama: "Sub C", jenis: "piutang_pengelola", urutan: 3, aktif: true },
      { id: "sub-alat", kategori_id: "k-alat", nama: "Sub D", jenis: "investasi", urutan: 4, aktif: true },
      { id: "sub-upah", kategori_id: "k-upah", nama: "Sub E", jenis: "biaya_usahatani", urutan: 5, aktif: true },
    ],
    transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 })],
    penjualan: [jual("s1", 1_000, 3_000)],
    ...o,
  });
  return { ...d, pengaturan: { ...d.pengaturan, siklus_per_tahun: 2, siklus_berjalan_id: "s1", ...pengaturan } };
}

function periksa(d: DataHitung, siklus_id: string, T: string, belum_diperiksa?: string[]): Record<KodePeriksa, ButirPeriksa> {
  const r = pratinjauTutup({ data: d, hariIni: HARI, siklus_id, tanggal: T, belum_diperiksa });
  return Object.fromEntries(r.periksa.map((b) => [b.kode, b])) as Record<KodePeriksa, ButirPeriksa>;
}

/** Menyimpan tutup buku seperti perintah K: angka lewat tulis/baca JSON, status siklus 'ditutup'. */
function tutup(d: DataHitung, siklus_id: string, T: string): DataHitung {
  const r = pratinjauTutup({ data: d, hariIni: HARI, siklus_id, tanggal: T });
  if (!r.boleh || !r.hasil?.boleh) throw new Error(`tidak boleh: ${JSON.stringify(r.periksa.filter((b) => !b.lulus))}`);
  return {
    ...d,
    siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "ditutup", tanggal_tutup: T } : s)),
    tutup_buku: [
      ...d.tutup_buku,
      { id: `tb-${siklus_id}`, siklus_id, tanggal_tutup: T, angka: bacaAngkaTutupBuku(tulisAngkaTutupBuku(r.hasil.angka)), transaksi_dicakup: r.hasil.transaksi_dicakup },
    ],
  };
}

describe("periksaTutup: daftar dan tingkat", () => {
  it("urutan KODE_PERIKSA, tingkat dari TINGKAT_PERIKSA, info selalu lulus; S-2 hanya bila daftar diberikan", () => {
    const tanpa = pratinjauTutup({ data: kebun(), hariIni: HARI, siklus_id: "s1", tanggal: HARI });
    expect(tanpa.periksa.map((b) => b.kode)).toEqual(KODE_PERIKSA.filter((x) => x !== "S-2"));
    const dengan = pratinjauTutup({ data: kebun(), hariIni: HARI, siklus_id: "s1", tanggal: HARI, belum_diperiksa: [] });
    expect(dengan.periksa.map((b) => b.kode)).toEqual([...KODE_PERIKSA]);
    for (const b of dengan.periksa) {
      expect(b.tingkat).toBe(TINGKAT_PERIKSA[b.kode]);
      if (b.tingkat === "info") expect(b.lulus).toBe(true);
    }
    expect(KODE_PERIKSA.filter((x) => TINGKAT_PERIKSA[x] === "wajib")).toEqual(["P-1", "P-2", "P-3", "P-4", "P-5", "P-6", "P-7"]);
  });

  it("kebun lengkap: semua wajib lulus, boleh, sidik 16 heksa", () => {
    const r = pratinjauTutup({ data: kebun(), hariIni: HARI, siklus_id: "s1", tanggal: HARI });
    expect(r.periksa.filter((b) => b.tingkat === "wajib" && !b.lulus)).toEqual([]);
    expect(r.boleh).toBe(true);
    expect(r.hasil?.boleh).toBe(true);
    expect(r.sidik).toMatch(POLA_SIDIK);
    expect(r.batas).toEqual({ min: "2026-12-15", max: HARI });
  });
});

describe("butir wajib (P-1..P-7) dihitung sendiri-sendiri", () => {
  it("P-1: musim rencana, tanpa tanggal buka, atau sudah ditutup", () => {
    expect(periksa(kebun(), "s2", HARI)["P-1"].lulus).toBe(false);
    const tanpaBuka = kebun({ siklus: [musim({ id: "s1", urutan: 1 })] });
    const r = pratinjauTutup({ data: tanpaBuka, hariIni: HARI, siklus_id: "s1", tanggal: HARI });
    expect(r.periksa.find((b) => b.kode === "P-1")?.lulus).toBe(false);
    expect(r.periksa.find((b) => b.kode === "P-5")?.lulus).toBe(false);
    expect(r).toMatchObject({ boleh: false, hasil: null, sidik: null, kunci: null });
    const sesudah = tutup(kebun(), "s1", HARI);
    expect(periksa(sesudah, "s1", HARI)["P-1"].lulus).toBe(false);
  });

  it("P-2: musim produksi sebelumnya masih terbuka", () => {
    const d = kebun({}, {});
    d.siklus[1] = { ...d.siklus[1], status: "terbuka", tanggal_buka: "2026-12-01" };
    const b = periksa(d, "s2", HARI)["P-2"];
    expect(b).toMatchObject({ lulus: false, banyak: 1, ids: ["s1"] });
    expect(periksa(tutup(d, "s1", "2026-12-20"), "s2", HARI)["P-2"].lulus).toBe(true);
  });

  it("P-3: tanpa penjualan gagal; gagal panen lulus; nilai = panen kg", () => {
    expect(periksa(kebun(), "s1", HARI)["P-3"]).toMatchObject({ lulus: true, nilai: 1_000 });
    expect(periksa(kebun({ penjualan: [] }), "s1", HARI)["P-3"]).toMatchObject({ lulus: false, nilai: 0 });
    const gagal = kebun({ penjualan: [], siklus: [musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01", gagal_panen: true })] });
    expect(periksa(gagal, "s1", HARI)["P-3"].lulus).toBe(true);
    expect(pratinjauTutup({ data: gagal, hariIni: HARI, siklus_id: "s1", tanggal: HARI }).boleh).toBe(true);
  });

  it("P-4: penjualan musim ini tanpa berat atau harga; musim lain tidak menghalangi", () => {
    const kurang = jual("s1", 500, null, "2026-12-16");
    const lain = jual("s2", null, 1_000, "2026-12-16");
    const b = periksa(kebun({ penjualan: [jual("s1", 1_000, 3_000), kurang, lain] }), "s1", HARI)["P-4"];
    expect(b).toMatchObject({ lulus: false, banyak: 1, ids: [kurang.id] });
  });

  it("P-5: T di luar [maks(tanggal buka, tutup terakhir, penjualan terakhir), hariIni] tidak pernah melempar galat", () => {
    for (const T of ["2026-08-31", "2026-12-14", "2027-01-11", "bukan-tanggal"]) {
      const r = pratinjauTutup({ data: kebun(), hariIni: HARI, siklus_id: "s1", tanggal: T });
      expect(r.periksa.find((b) => b.kode === "P-5")?.lulus, T).toBe(false);
      expect(r.hasil, T).toBeNull();
      expect(r.boleh, T).toBe(false);
    }
    // T sebelum tutup buku terakhir (susunTutupBuku akan melempar galat).
    const d = tutup(kebun(), "s1", "2027-01-05");
    d.siklus[1] = { ...d.siklus[1], status: "terbuka", tanggal_buka: "2026-12-01" };
    d.penjualan.push(jual("s2", 100, 1_000, "2026-12-20"));
    const r = pratinjauTutup({ data: d, hariIni: HARI, siklus_id: "s2", tanggal: "2027-01-04" });
    expect(r.periksa.find((b) => b.kode === "P-5")?.lulus).toBe(false);
    expect(r.hasil).toBeNull();
    expect(pratinjauTutup({ data: d, hariIni: HARI, siklus_id: "s2", tanggal: "2027-01-05" }).boleh).toBe(true);
  });

  it("P-5 (kritik akuntansi S-6): musim berstatus 'ditutup' tanpa baris tutup_buku ikut menjadi batas", () => {
    const d = kebun();
    d.siklus[0] = { ...d.siklus[0], status: "ditutup", tanggal_tutup: "2027-01-06" };
    d.siklus[1] = { ...d.siklus[1], status: "terbuka", tanggal_buka: "2026-12-01" };
    d.penjualan.push(jual("s2", 100, 1_000, "2026-12-20"));
    const k = buatKonteksHitung(d, { hariIni: HARI, setia: false });
    expect(batasTanggalTutup(k, "s2").min).toBe("2027-01-06");
    const r = pratinjauTutup({ data: d, hariIni: HARI, siklus_id: "s2", tanggal: "2027-01-05" });
    expect(r.periksa.find((b) => b.kode === "P-5")?.lulus).toBe(false);
    expect(r.hasil).toBeNull();
  });

  it("P-6: kasbon upah musim ini atau yang dicakup; kasbon kategori lain tidak", () => {
    const upah = tx({ sub_kategori_id: "sub-upah", siklus_id: "s1", status: "kasbon", jumlah: 50_000 });
    const lain = tx({ sub_kategori_id: "sub-bu", siklus_id: "s1", status: "kasbon", jumlah: 50_000 });
    const musimLain = tx({ sub_kategori_id: "sub-upah", siklus_id: "s2", status: "kasbon", jumlah: 50_000 });
    const d = kebun({ transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }), upah, lain, musimLain] });
    expect(periksa(d, "s1", HARI)["P-6"]).toMatchObject({ lulus: false, banyak: 1, ids: [upah.id] });
  });

  it("P-7 (kritik akuntansi S-12): transaksi bermusim ini tanpa sub kategori", () => {
    const tanpa = tx({ sub_kategori_id: null, siklus_id: "s1", jumlah: 10_000 });
    const umum = tx({ sub_kategori_id: null, siklus_id: null, jumlah: 10_000 });
    const b = periksa(kebun({ transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }), tanpa, umum] }), "s1", HARI);
    expect(b["P-7"]).toMatchObject({ lulus: false, banyak: 1, ids: [tanpa.id] });
    // Transaksi tanpa jenis di luar musim hanya membuat S-1 (neraca selisih) gagal, tidak menghalangi.
    expect(b["S-1"].lulus).toBe(false);
  });
});

describe("butir saran dan info", () => {
  it("S-2: hanya transaksi dalam cakupan yang belum diperiksa", () => {
    const luar = tx({ siklus_id: "s2", jumlah: 1 });
    const d = kebun({ transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }), luar] });
    expect(periksa(d, "s1", HARI, ["bu1", luar.id])["S-2"]).toMatchObject({ lulus: false, banyak: 1, ids: ["bu1"] });
    expect(periksa(d, "s1", HARI, [luar.id])["S-2"]).toMatchObject({ lulus: true, banyak: 0 });
  });

  it("S-4: transaksi dicakup belum lengkap dan aset tanpa umur bila potong penyusutan", () => {
    const kosong = tx({ siklus_id: "s1", jumlah: null });
    const alat = tx({ sub_kategori_id: "sub-alat", aset_id: "a1", jumlah: 300_000, tanggal: "2026-10-05" });
    const d = kebun({ transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }), kosong, alat], aset: [{ id: "a1", nama: "Alat", umur_tahun: null }] });
    expect(periksa(d, "s1", HARI)["S-4"]).toMatchObject({ lulus: false, banyak: 2, ids: [kosong.id, "a1"] });
    const tanpaPotong = { ...d, pengaturan: { ...d.pengaturan, potong_penyusutan: false } };
    expect(periksa(tanpaPotong, "s1", HARI)["S-4"]).toMatchObject({ banyak: 1, ids: [kosong.id] });
  });

  it("S-5 dan I-2: kegiatan di [tanggal buka, T]", () => {
    const g1 = kegiatan("2026-10-01", "rencana");
    const g2 = kegiatan("2026-11-01");
    const g3 = kegiatan("2027-01-09", "rencana");
    const b = periksa(kebun({ kegiatan: [g1, g2, g3, kegiatan("2026-08-01")] }), "s1", "2027-01-08");
    expect(b["S-5"]).toMatchObject({ lulus: false, banyak: 1, ids: [g1.id] });
    expect(b["I-2"]).toMatchObject({ lulus: true, banyak: 2, ids: [g1.id, g2.id] });
  });

  it("S-7: saldo piutang negatif pada T (keputusan 26: tidak dipotong)", () => {
    const negatif = tx({ sub_kategori_id: "sub-piutang", jumlah: -300_000, tanggal: "2026-10-01", sumber_dana: "dana_operasional" });
    const r = pratinjauTutup({ data: kebun({ transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }), negatif] }), hariIni: HARI, siklus_id: "s1", tanggal: HARI });
    expect(r.periksa.find((b) => b.kode === "S-7")).toMatchObject({ lulus: false, nilai: -300_000 });
    expect(r.hasil?.boleh && r.hasil.angka.bagi_hasil.piutang_dipotong).toBe(0);
  });

  it("S-9 (kritik akuntansi S-3): perlakuan rugi atau porsi berubah sejak tutup terakhir dengan saldo rugi > 0", () => {
    // s1 rugi: BU 5 jt, jual 3 jt → saldo rugi dibawa 2 jt.
    const d0 = kebun({ transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 5_000_000 })] });
    const d = tutup(d0, "s1", "2027-01-05");
    d.siklus[1] = { ...d.siklus[1], status: "terbuka", tanggal_buka: "2026-12-01" };
    expect(periksa(d, "s2", HARI)["S-9"].lulus).toBe(true);
    const ganti = { ...d, pengaturan: { ...d.pengaturan, perlakuan_rugi: "ditanggung_pemodal" as const } };
    expect(periksa(ganti, "s2", HARI)["S-9"]).toMatchObject({ lulus: false, nilai: 2_000_000, ids: ["s1"] });
    const porsi = { ...d, pengaturan: { ...d.pengaturan, porsi_pengelola: 0.3 } };
    expect(periksa(porsi, "s2", HARI)["S-9"].lulus).toBe(false);
    // Versi 1 tidak membawa parameter: tidak bisa dibandingkan.
    const v1 = { ...ganti, tutup_buku: ganti.tutup_buku.map((t) => ({ ...t, angka: { versi: 1 as const, laba: t.angka.laba, bagi_hasil: t.angka.bagi_hasil } })) };
    expect(periksa(v1, "s2", HARI)["S-9"].lulus).toBe(true);
  });

  it("S-10 (kritik akuntansi S-4): musim penanggung yang ada < siklus per tahun dan musim ini menanggung sewa", () => {
    const sewa = { id: "k-sewa", nama: "Sewa", peran: "sewa" as const, urutan: 9, aktif: true };
    const subSewa = { id: "sub-sewa", kategori_id: "k-sewa", nama: "Sewa lahan", jenis: "biaya_usahatani" as const, urutan: 9, aktif: true };
    const base = kebun();
    const d = {
      ...base,
      kategori: [...base.kategori, sewa],
      sub_kategori: [...base.sub_kategori, subSewa],
      transaksi: [...base.transaksi, tx({ sub_kategori_id: "sub-sewa", tahun_usaha_id: "th1", jumlah: 1_200_000 })],
    };
    // s1 dan s2 sama-sama penanggung di th1 (2 = siklus per tahun) → lulus.
    expect(periksa(d, "s1", HARI)["S-10"]).toMatchObject({ lulus: true, banyak: 2, nilai: 2 });
    const satu = { ...d, siklus: d.siklus.filter((s) => s.id === "s1") };
    expect(periksa(satu, "s1", HARI)["S-10"]).toMatchObject({ lulus: false, banyak: 1, nilai: 2, ids: ["s1"] });
    // Tanpa biaya bersama: tidak relevan.
    expect(periksa({ ...satu, transaksi: base.transaksi }, "s1", HARI)["S-10"].lulus).toBe(true);
  });

  it("S-1, S-6, S-8 membaca kontrol, KA-8, dan KD-4 dari inti yang sama", () => {
    const d = kebun();
    const k = buatKonteksHitung(d, { hariIni: HARI, setia: false });
    const inti = hitungIntiDariKonteks(k);
    const b = Object.fromEntries(periksaTutup(k, inti, "s1", HARI).map((x) => [x.kode, x]));
    expect(b["S-1"].banyak).toBe(inti.kontrol.kontrol.filter((r) => r.status === "cek").length);
    expect(b["S-6"].nilai).toBe(inti.kartu.upah_belum_dicatat.nilai);
    expect(b["S-8"].lulus).toBe(inti.kontrol.kontrol.find((r) => r.kode === "KD-4")?.status !== "cek");
  });
});

describe("pratinjau dan sidik (D-9; kritik akuntansi W-2; kritik ux W-3)", () => {
  it("sidik stabil terhadap urutan dicakup, berubah bila angka, cakupan, atau T berubah", () => {
    const r = pratinjauTutup({ data: kebun(), hariIni: HARI, siklus_id: "s1", tanggal: HARI });
    if (!r.hasil?.boleh) throw new Error("harus boleh");
    const { angka, transaksi_dicakup } = r.hasil;
    expect(sidikTutup(angka, transaksi_dicakup, HARI)).toBe(r.sidik);
    expect(sidikTutup(angka, [...transaksi_dicakup].reverse(), HARI)).toBe(r.sidik);
    expect(sidikTutup(angka, [...transaksi_dicakup, "lain"], HARI)).not.toBe(r.sidik);
    expect(sidikTutup(angka, transaksi_dicakup, "2027-01-09")).not.toBe(r.sidik);
    // Data yang sama → sidik yang sama (halaman dan perintah).
    expect(pratinjauTutup({ data: kebun(), hariIni: HARI, siklus_id: "s1", tanggal: HARI }).sidik).toBe(r.sidik);
    // Biaya Umum bertanggal ≤ T mengubah LB-8 → sidik basi.
    const d = kebun();
    d.transaksi.push(tx({ sub_kategori_id: "sub-umum", jumlah: 70_000, tanggal: "2027-01-02" }));
    expect(pratinjauTutup({ data: d, hariIni: HARI, siklus_id: "s1", tanggal: HARI }).sidik).not.toBe(r.sidik);
  });

  it("W-2: T < hariIni dengan alat dan Biaya Umum di (T, hariIni]: angka pratinjau = angka tersimpan, BH-2 ≠ AS-3 hidup", () => {
    const T = "2027-01-05";
    const alatLama = tx({ sub_kategori_id: "sub-alat", aset_id: "a0", jumlah: 600_000, tanggal: "2026-10-01" });
    const alatBaru = tx({ sub_kategori_id: "sub-alat", aset_id: "a1", jumlah: 600_000, tanggal: "2027-01-07" });
    const buSebelum = tx({ sub_kategori_id: "sub-umum", jumlah: 40_000, tanggal: "2027-01-03" });
    const buSesudah = tx({ sub_kategori_id: "sub-umum", jumlah: 90_000, tanggal: "2027-01-08" });
    const d = kebun({
      transaksi: [tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }), alatLama, alatBaru, buSebelum, buSesudah],
      aset: [
        { id: "a0", nama: "Alat lama", umur_tahun: 1 },
        { id: "a1", nama: "Alat baru", umur_tahun: 1 },
      ],
    });
    const r = pratinjauTutup({ data: d, hariIni: HARI, siklus_id: "s1", tanggal: T });
    if (!r.hasil?.boleh) throw new Error("harus boleh");
    const k = buatKonteksHitung(d, { hariIni: HARI, setia: false });
    const inti = hitungIntiDariKonteks(k);
    expect(inti.aset.penyusutan_per_musim).toBe(600_000);
    expect(r.hasil.angka.bagi_hasil.penyusutan).toBe(300_000);
    expect(r.hasil.angka.laba.biaya_umum_rinci.map((x) => x.transaksi_id)).toContain(buSebelum.id);
    expect(r.hasil.angka.laba.biaya_umum_rinci.map((x) => x.transaksi_id)).not.toContain(buSesudah.id);
    // Disimpan → dibaca: ruas demi ruas sama dengan pratinjau.
    const tersimpan = tutup(d, "s1", T).tutup_buku[0].angka;
    expect(tersimpan).toEqual(r.hasil.angka);
    expect(r.hasil.angka.versi).toBe(2);
  });

  it("kunci: transaksi (tanpa biaya umum dan kasbon yang dicakup), Biaya Umum, kasbon pribadi, kegiatan, penjualan; saling lepas", () => {
    const d = kebun({
      transaksi: [
        tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }),
        tx({ sub_kategori_id: "sub-umum", jumlah: 40_000, tanggal: "2026-12-01" }),
        tx({ sub_kategori_id: "sub-piutang", jumlah: 25_000, tanggal: "2026-12-02", sumber_dana: "dana_operasional" }),
        tx({ sub_kategori_id: "sub-piutang", jumlah: 25_000, tanggal: "2027-01-10", sumber_dana: "dana_operasional" }),
      ],
      kegiatan: [kegiatan("2026-10-01"), kegiatan("2027-01-10")],
    });
    const r = pratinjauTutup({ data: d, hariIni: HARI, siklus_id: "s1", tanggal: "2027-01-09" });
    // bu1 bermusim; biaya umum dan kasbon 2026-12 dicakup; kasbon 2027-01-10 sesudah T tidak. Konfirmasi tidak boleh
    // menghitung baris biaya umum/kasbon dua kali (temuan tinjauan: "3 transaksi musim ini, 1 biaya umum ...").
    expect(r.kunci).toEqual({ transaksi: 1, biaya_umum: 1, kasbon_pribadi: 1, kegiatan: 1, penjualan: 1 });
    if (!r.hasil?.boleh) throw new Error("pratinjau harus boleh");
    const dicakup = new Set(r.hasil.transaksi_dicakup);
    const terkunci = d.transaksi.filter((t) => t.siklus_id === "s1" || dicakup.has(t.id)).length;
    expect(r.kunci!.transaksi + r.kunci!.biaya_umum + r.kunci!.kasbon_pribadi).toBe(terkunci);
  });

  /**
   * Temuan walkthrough W-2: `transaksi_dicakup` mesin kumulatif (BH-7 memuat SEMUA kasbon pribadi ≤ T, termasuk yang
   * sudah dicakup tutup buku sebelumnya; `bagi-hasil.ts` "BH-7"). Hitungan konfirmasi dan batal hanya boleh menyebut baris
   * yang BARU terkunci (atau terbuka lagi) oleh tutup ini; `transaksi_dicakup` dan sidik tetap.
   */
  describe("W-2: hitungan hanya baris yang baru terkunci", () => {
    const T1 = "2027-01-09";
    const T2 = "2027-03-10";
    function duaMusim(): DataHitung {
      return kebun({
        siklus: [
          musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01" }),
          // Dibuka sebelum T1: kegiatan 7 Jan ada di dua jendela.
          musim({ id: "s2", urutan: 2, tanggal_buka: "2027-01-05" }),
        ],
        transaksi: [
          tx({ id: "bu1", siklus_id: "s1", jumlah: 1_000_000 }),
          tx({ id: "bu2", siklus_id: "s2", jumlah: 500_000, tanggal: "2027-02-01" }),
          tx({ id: "kp1", sub_kategori_id: "sub-piutang", jumlah: 25_000, tanggal: "2026-12-02", sumber_dana: "dana_operasional" }),
          tx({ id: "kp2", sub_kategori_id: "sub-piutang", jumlah: 25_000, tanggal: "2027-02-10", sumber_dana: "dana_operasional" }),
        ],
        penjualan: [jual("s1", 1_000, 3_000), jual("s2", 500, 3_000, "2027-03-01")],
        kegiatan: [kegiatan("2026-10-01"), kegiatan("2027-01-07"), kegiatan("2027-02-15")],
      });
    }

    it("pratinjau musim kedua: dicakup kumulatif (bukti), kunci tanpa baris yang sudah terkunci tutup s1", () => {
      const d1 = tutup(duaMusim(), "s1", T1);
      const r = pratinjauTutup({ data: d1, hariIni: T2, siklus_id: "s2", tanggal: T2 });
      if (!r.hasil?.boleh) throw new Error("pratinjau s2 harus boleh");
      // Bukti kumulatif: kp1 sudah dicakup tutup s1 dan dicakup lagi oleh s2.
      const dicakupS1 = new Set(d1.tutup_buku[0].transaksi_dicakup);
      expect(dicakupS1.has("kp1")).toBe(true);
      expect(r.hasil.transaksi_dicakup.filter((id) => dicakupS1.has(id))).toContain("kp1");
      // Yang baru terkunci: bu2, kp2, kegiatan 15 Feb (7 Jan sudah terkunci jendela s1).
      expect(r.kunci).toEqual({ transaksi: 1, biaya_umum: 0, kasbon_pribadi: 1, kegiatan: 1, penjualan: 1 });
      // transaksi_dicakup dan sidik tidak berubah oleh perbaikan hitungan.
      expect(r.sidik).toBe(sidikTutup(r.hasil.angka, r.hasil.transaksi_dicakup, T2));
    });

    it("batal tutup s2: banyak_entri hanya baris yang terbuka lagi (bukan yang tetap terkunci tutup s1)", () => {
      const d2 = (() => {
        const d1 = tutup(duaMusim(), "s1", T1);
        const r = pratinjauTutup({ data: d1, hariIni: T2, siklus_id: "s2", tanggal: T2 });
        if (!r.hasil?.boleh) throw new Error("pratinjau s2 harus boleh");
        return {
          ...d1,
          siklus: d1.siklus.map((s) => (s.id === "s2" ? { ...s, status: "ditutup" as const, tanggal_tutup: T2 } : s)),
          tutup_buku: [
            ...d1.tutup_buku,
            { id: "tb-s2", siklus_id: "s2", tanggal_tutup: T2, angka: bacaAngkaTutupBuku(tulisAngkaTutupBuku(r.hasil.angka)), transaksi_dicakup: r.hasil.transaksi_dicakup },
          ],
        };
      })();
      const hasil = { data: d2, inti: hitungInti(d2, { hariIni: T2, setia: false }), modul: null };
      const dto = potongTutupBuku(PEMODAL_UJI, hasil, T2, { musim: "s2" });
      expect(dto?.mode).toBe("ditutup");
      // bu2 + kp2 (kp1 tetap terkunci tutup s1) + 1 penjualan s2 + kegiatan 15 Feb (7 Jan tetap di jendela s1).
      expect(dto?.ditutup?.banyak_entri).toBe(4);
      expect(dto?.ditutup?.boleh_batal).toBe(true);
    });
  });
});
