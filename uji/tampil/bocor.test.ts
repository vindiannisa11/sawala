/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Sapuan lintas slice (tinjauan D4): isi Kas Pemodal tidak bocor ke layar Pengelola "Operasional saja"
 * (RANCANGAN §3.3; rancangan Tahap 2 §4, §6.0, Kritik 7 dan 8).
 *
 * Satu kebun diisi baris Kas Pemodal milik Pemodal yang membawa teks penanda unik (penerima, uraian, pembeli, nomor
 * bukti): belanja saprodi berbahan, kasbon upah, kasbon pribadi, DP alat yang menjadi asal hutang, cicilan hutang, satu
 * baris yang digabung ke nota foto milik Pengelola, dan satu penjualan. Lalu SEMUA pemuat dan projector yang dipakai
 * halaman Pengelola dijalankan sebagai Pengelola, hasilnya di-JSON-kan, dan dicari penandanya.
 *
 * Yang sengaja tidak diperiksa (angka agregat mesin yang memang ikut menghitung baris tersembunyi, keputusan §3.3 dan
 * §6.0): KA-7 saldo piutang, HT-2/HT-3 dibayar/sisa hutang, ST-1 dibeli dan baris gabungan "Pembelian lain".
 * Kontrol positif: sapuan yang sama sebagai Pemodal HARUS memuat penandanya, agar uji ini tidak lulus karena kosong.
 *
 * Tahap 3 (rancangan §7.2, slice P): sapuan juga menjalankan Dashboard (`muatDashboard` + `potongDashboard`) dan
 * Lengkapi data (`potongLengkapi`). Satu baris Kas Pemodal berjumlah kosong membawa penanda di uraiannya, sehingga
 * Lengkapi L-1 milik Pemodal mencantumkannya (kontrol positif khusus `lengkapi` dan `dashboard`), dan sapuan Pengelola
 * membuktikan penanda itu tidak ada.
 *
 * Tahap 4 (rancangan §8.5; kritik bocor W-4, slice D): sapuan Laporan juga menjalankan Buku › Aset (`muatAset` +
 * `potongAset`) dan Pengaturan › Anggaran (`potongPosAnggaran`). Penanda A/B (catatan aset, uraian pos anggaran, uraian
 * baris aset Kas Pemodal) diperiksa per penonton menurut tabel W-4 di blok terakhir.
 *
 * Tahap 5 (rancangan §8.5; kritik bocor W-2, W-3, slice P): sapuan Modul Tanaman (`sapuTanaman`: Lahan setiap musim,
 * kartu setiap lahan × musim, Kelayakan, kartu Proyeksi, Timeline dengan opsi dan sidik, Jadwal, Pustaka) per penonton
 * menurut tabel di blok terakhir: teks agronomi terlihat semua peran, angka uang hanya Pemodal (dan N di kartu,
 * Lahan, Kelayakan), opsi Pakai templat/Salin hanya `ubah_timeline`.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { catatBelanja } from "@/inti/catat/belanja/belanja";
import { bayarHutang } from "@/inti/catat/hutang/hutang";
import { catatPenjualan } from "@/inti/catat/penjualan/penjualan";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { potongStok, riwayatBahan } from "@/inti/tampil/stok";
import { potongKasbonDipotong, potongKasbonPribadi } from "@/inti/tampil/kasbon";
import {
  muatLaporan,
  muatTutupBuku,
  potongBagiHasil,
  potongHargaJual,
  potongIndeksLaporan,
  potongLaba,
  potongLaporanAnggaran,
  potongLaporanKebutuhan,
  potongNeraca,
  potongTenagaKerja,
  potongTutupBuku,
} from "@/inti/tampil/laporan";
import { potongAset } from "@/inti/tampil/laporan/aset";
import { potongPosAnggaran } from "@/inti/tampil/laporan/anggaran-pos";
import { muatAset } from "@/inti/tampil/laporan/aset-muat";
import { tautkanAset } from "@/inti/catat/aset/aset";
import { buatKonteksHitung, hitungIntiDariKonteks, susunTutupBuku, tulisAngkaTutupBuku } from "@/inti/hitung";
import { potongDana } from "@/inti/tampil/dana";
import { potongDetailHutang, potongHutang } from "@/inti/tampil/hutang";
import { muatCatatan, uraiSaringCatatan } from "@/inti/tampil/catatan";
import { muatDashboard, potongDashboard, potongLengkapi, penontonDari } from "@/inti/tampil/dashboard";
import { muatIsianBaru, muatOpsiBelanja, muatUbahBelanja } from "@/app/k/[usahaId]/catatan/belanja/muat";
import { muatOpsiKegiatan } from "@/app/k/[usahaId]/catatan/kegiatan/opsi";
import { muatOpsiPenjualan } from "@/app/k/[usahaId]/catatan/penjualan/opsi";
import { responsLampiran } from "@/app/k/[usahaId]/lampiran/[id]/saji";
import * as T from "@/modul/tanaman/skema";
import {
  bolehTanamanKx,
  masukanTanaman,
  muatHalamanPustaka,
  muatOpsiTimeline,
  muatPustaka,
  muatSidikTimeline,
  potongHalamanPustaka,
  potongJadwal,
  potongKartuLahan,
  potongKartuProyeksi,
  potongKelayakan,
  potongLahan,
  potongLiniMasa,
  potongPustaka,
  potongTimeline,
} from "@/modul/tanaman/tampil";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

vi.mock("server-only", () => ({}));

const HARI = "2026-12-03";
const kunci = () => crypto.randomBytes(16).toString("hex");
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

/** Penanda unik: tidak boleh muncul di keluaran mana pun untuk Pengelola. */
const PENANDA = {
  penerima: "Penerima-Rahasia-QZ1",
  uraian: "Uraian-Rahasia-QZ2",
  upah: "Upah-Rahasia-QZ3",
  pribadi: "Pinjaman-Rahasia-QZ4",
  dp: "DP-Rahasia-QZ5",
  cicilan: "Cicilan-Rahasia-QZ6",
  nota: "Nota-Rahasia-QZ7",
  pembeli: "Pembeli-Rahasia-QZ8",
  /** Kas Pemodal berjumlah kosong (Lengkapi L-1, Tahap 3). */
  kosong: "Kosong-Rahasia-QZ9",
};

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
let akar: string;
const akarLama = process.env.SAWALA_BERKAS_DIR;
const id: Record<string, string> = {};
/** Nomor bukti baris Kas Pemodal (dibuat server, juga penanda). */
const noBukti: string[] = [];

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-bocor-"));
  process.env.SAWALA_BERKAS_DIR = akar;
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katUpah = await b(S.kategori, { nama: "Tenaga Kerja", peran: "tenaga_kerja" });
  id.katKasbon = await b(S.kategori, { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" });
  id.katAlat = await b(S.kategori, { nama: "Alat", peran: "alat" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subUpah = await b(S.sub_kategori, { nama: "Harian", kategori_id: id.katUpah, jenis: "biaya_usahatani" });
  id.subPribadi = await b(S.sub_kategori, { nama: "Pribadi", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.subAlat = await b(S.sub_kategori, { nama: "Peralatan", kategori_id: id.katAlat, jenis: "investasi" });
  id.kg = await b(S.satuan, { nama: "kg" });
  id.karung = await b(S.satuan, { nama: "karung" });
  id.hok = await b(S.satuan, { nama: "HOK", tanda_hok: true });
  id.urea = await b(S.bahan, { nama: "Urea", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung, isi_per_kemasan: 50 });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.tahun = await b(S.tahun_usaha, { nama: "2026", mulai: "2026-01-01", akhir: "2026-12-31" });
  id.musim = await b(S.siklus, { nama: "MT1", tahun_usaha_id: id.tahun, status: "terbuka" });
  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-01", jumlah: 2_000_000 });

  const o = () => ({ hariIni: HARI, kunci: kunci() });
  const umum = { tanggal: "2026-12-02", lingkup_unit: "umum", status: "lunas" };
  const kas = async (isian: Record<string, unknown>) => {
    const h = await catatBelanja(P, { ...umum, sumber_dana: "kas_pemodal", ...isian }, o());
    noBukti.push(h.no_bukti!);
    return h;
  };

  // Baris Pengelola (dana operasional) yang memang terlihat.
  id.gUrea = (await catatBelanja(G, { ...umum, sub_kategori_id: id.subPupuk, bahan_id: id.urea, satuan_beli: "pakai", kuantitas: "10", jumlah: "50000", dibayar_ke: "Kios Terbuka" }, o())).id;
  id.gNota = (await catatBelanja(G, { ...umum, sub_kategori_id: id.subPupuk, jumlah: "20000", dibayar_ke: "Toko Nota", foto: [new Blob([JPEG], { type: "image/jpeg" })] }, o())).id;
  const notaId = (await A.ambil(P, S.transaksi, id.gNota))!.nota_id!;
  id.nota = notaId;

  // Baris Kas Pemodal milik Pemodal, masing-masing membawa penanda.
  id.kUrea = (await kas({ sub_kategori_id: id.subPupuk, bahan_id: id.urea, satuan_beli: "kemasan", kuantitas: "3", jumlah: "987653", dibayar_ke: PENANDA.penerima, uraian: PENANDA.uraian })).id;
  id.kUpah = (await kas({ sub_kategori_id: id.subUpah, status: "kasbon", kuantitas: "2", satuan_id: id.hok, jumlah: "160000", dibayar_ke: PENANDA.upah, uraian: PENANDA.upah })).id;
  id.kPribadi = (await kas({ sub_kategori_id: id.subPribadi, jumlah: "123457", uraian: PENANDA.pribadi, dibayar_ke: PENANDA.pribadi })).id;
  const dp = await kas({
    sub_kategori_id: id.subAlat,
    status: "dp",
    jumlah: "300000",
    dibayar_ke: "Bengkel Umum",
    uraian: PENANDA.dp,
    dp: { harga_total: "1000000", jatuh_tempo: "2026-12-20" },
    aset: { pilihan: "bukan" },
  });
  id.kDp = dp.id;
  id.hutang = dp.ids.hutang;
  const cicil = await bayarHutang(P, { hutang_id: id.hutang, tanggal: "2026-12-03", jumlah: "200000", sumber_dana: "kas_pemodal", dibayar_ke: PENANDA.cicilan, uraian: PENANDA.cicilan, sub_kategori_id: id.subAlat }, o());
  noBukti.push(cicil.no_bukti!);
  id.kNota = (await kas({ sub_kategori_id: id.subPupuk, jumlah: "45000", nota_id: notaId, uraian: PENANDA.nota })).id;
  // Jumlah kosong (hanya Pemodal yang boleh): masuk Lengkapi L-1 dan SR-10 Pemodal.
  id.kKosong = (await kas({ sub_kategori_id: id.subPupuk, jumlah: "", uraian: PENANDA.kosong })).id;
  await catatPenjualan(P, { tanggal: "2026-12-02", unit_id: id.unit, siklus_id: id.musim, berat_kg: "100", harga_per_kg: "5000", pembeli: PENANDA.pembeli }, o());
});

afterAll(() => {
  u?.tutup();
  if (akarLama === undefined) delete process.env.SAWALA_BERKAS_DIR;
  else process.env.SAWALA_BERKAS_DIR = akarLama;
  fs.rmSync(akar, { recursive: true, force: true });
});

/** Semua keluaran pemuat/projector halaman Pengelola untuk satu konteks. */
async function sapu(kx: A.Konteks): Promise<Record<string, unknown>> {
  const hasil = await A.hitungUsaha(kx, { hariIni: HARI });
  const semuaTransaksi = await A.daftar(kx, S.transaksi, {});
  const cicilan = await A.daftar(kx, S.transaksi, { saring: eq(S.transaksi.hutang_id, id.hutang) });
  const pembelian = await A.daftar(kx, S.transaksi, { saring: eq(S.transaksi.bahan_id, id.urea) });
  const saran: Record<string, string[]> = {};
  for (const s of ["transaksi.dibayar_ke", "transaksi.uraian", "penjualan.pembeli", "kegiatan.uraian"] as const) saran[s] = await A.saranTeks(kx, s);
  const bolehKelola = A.bolehKx(kx, "kelola_dana_hutang");
  const masukanDashboard = await muatDashboard(kx, HARI);
  return {
    dashboard: potongDashboard(penontonDari(kx), hasil, HARI, masukanDashboard),
    lengkapi: potongLengkapi(penontonDari(kx), hasil, masukanDashboard, { batasContoh: 500 }),
    hariIni: potongHariIni(kx, hasil, HARI, await muatHariIni(kx, HARI)),
    stok: potongStok(kx, hasil),
    riwayat: riwayatBahan(kx, hasil, id.urea, pembelian),
    kasbon: potongKasbonPribadi(kx, hasil, semuaTransaksi, HARI),
    dana: potongDana(hasil, HARI, { bolehKelola }),
    hutang: potongHutang(hasil, HARI, { bolehKelola }),
    hutangDetail: potongDetailHutang(hasil, HARI, id.hutang, cicilan, { bolehKelola, terlihat: (t) => A.transaksiTerlihat(kx, t) }),
    hutangAsal: await A.ambilTransaksiTerlihat(kx, id.kDp),
    catatan: await muatCatatan(kx, uraiSaringCatatan({ tgl: "semua", orang: "semua" }, HARI)),
    opsiBelanja: await muatOpsiBelanja(kx, hasil, HARI),
    ubahKas: await muatUbahBelanja(kx, id.kUrea),
    ubahNotaMilikPengelola: await muatUbahBelanja(kx, id.gNota),
    isianNota: await muatIsianBaru(kx, { nota: id.nota }),
    opsiKegiatan: await muatOpsiKegiatan(kx, hasil, HARI),
    opsiPenjualan: await muatOpsiPenjualan(kx, HARI),
    saran,
    transaksi: await A.daftarTransaksiTerlihat(kx, { per_halaman: 500 }),
    laporan: await sapuLaporan(kx, hasil),
  };
}

/**
 * Tahap 4 (rancangan §8.5, slice P): semua proyektor Laporan milik P beserta `muatLaporan`/`muatTutupBuku`, dengan
 * penonton dari konteks (gerbang sakelar sungguhan). Musim yang dipilih: bawaan, dan setiap musim produksi lewat
 * `?musim=` (agar mode "ditutup" tutup buku ikut tersapu).
 */
async function sapuLaporan(kx: A.Konteks, hasil: A.HasilHitungUsaha): Promise<Record<string, unknown>> {
  const p = penontonDari(kx);
  const m = await muatLaporan(kx);
  const musim = hasil.inti.laba.musim.map((x) => x.siklus_id);
  const tutup = [];
  for (const id of [null, ...musim]) {
    const mt = await muatTutupBuku(kx, hasil, HARI, { musim: id });
    tutup.push(potongTutupBuku(p, hasil, HARI, { ...m, ...mt }));
  }
  return {
    muat: m,
    laba: [null, ...musim].map((id) => potongLaba(p, hasil, { musim: id })),
    bagi_hasil: potongBagiHasil(p, hasil, m),
    neraca: potongNeraca(p, hasil),
    anggaran: potongLaporanAnggaran(p, hasil),
    tenaga_kerja: potongTenagaKerja(p, hasil),
    kebutuhan: potongLaporanKebutuhan(p, hasil, HARI),
    harga_jual: potongHargaJual(p, hasil),
    tutup,
    // Dengan kait modul sungguhan (kalimat kelayakan, KP permintaan 5): `hasil` membawa `data_modul`.
    indeks: potongIndeksLaporan(p, hasil, HARI, kx.usaha.modul),
    kasbon_dipotong: potongKasbonDipotong(hasil),
    // Slice D (W-4): Buku › Aset dan Pengaturan › Anggaran.
    aset: potongAset(p, hasil, await muatAset(kx)),
    pos_anggaran: potongPosAnggaran(p, hasil),
  };
}

function penandaDi(teks: string): string[] {
  return [...Object.values(PENANDA), ...noBukti, "987653", "987.653"].filter((p) => teks.includes(p));
}

describe("sapuan kebocoran Kas Pemodal ke Pengelola Operasional saja (D4)", () => {
  it("kontrol positif: Pemodal melihat semua penanda", async () => {
    const keluar = await sapu(P);
    const teks = JSON.stringify(keluar);
    expect(penandaDi(teks).sort()).toEqual([...Object.values(PENANDA), ...noBukti, "987653", "987.653"].sort());
    // Khusus Tahap 3: penanda jumlah kosong sampai ke Lengkapi L-1, baik daftar penuh maupun kartu dashboard.
    const l1 = (x: any) => x.butir.find((b: any) => b.kode === "L-1");
    expect(JSON.stringify(l1(keluar.lengkapi))).toContain(PENANDA.kosong);
    expect(JSON.stringify(l1((keluar.dashboard as any).lengkapi))).toContain(PENANDA.kosong);
    expect(l1(keluar.lengkapi).contoh.map((c: any) => c.id)).toContain(id.kKosong);
  });

  it("Pengelola tanpa sakelar: tidak satu pun penanda muncul di keluaran pemuat dan projector", async () => {
    const keluar = await sapu(G);
    // Hutang terlihat oleh Pengelola (§3.2 "melihat saja"). Hutang dari DP menyalin pihak dan uraian baris DP-nya
    // (buatHutangSisa), jadi uraian HUTANG itu sendiri boleh tampil; baris DP dan cicilan Kas Pemodal tidak.
    const uraianHutang = (keluar.hutang as any).hutang.find((h: any) => h.id === id.hutang);
    expect(uraianHutang.uraian).toBe(PENANDA.dp);
    const tanpaUraianHutang = (x: unknown) => JSON.stringify(x, (kunci, v) => (kunci === "uraian" && v === PENANDA.dp ? undefined : v));
    const bocor: Record<string, string[]> = {};
    for (const [nama, isi] of Object.entries(keluar)) {
      const p = penandaDi((nama.startsWith("hutang") ? tanpaUraianHutang(isi) : JSON.stringify(isi)) ?? "");
      if (p.length) bocor[nama] = p;
    }
    expect(bocor).toEqual({});
    // Baris Kas Pemodal dan nota campuran tidak terbuka sama sekali (404); baris milik sendiri tetap terbuka.
    expect(keluar.ubahKas).toBeNull();
    expect(keluar.hutangAsal).toBeNull();
    expect(keluar.isianNota).toBeNull();
    expect(keluar.ubahNotaMilikPengelola).not.toBeNull();
    // Dashboard Pemodal saja: bagian Pemodal kosong, Lengkapi null, muatDashboard tidak memuat apa pun.
    const dash = keluar.dashboard as any;
    expect(keluar.lengkapi).toBeNull();
    expect([dash.lengkapi, dash.entri, dash.kontrol, dash.ubin.belum_diperiksa]).toEqual([null, null, null, null]);
    expect(JSON.stringify(dash)).not.toContain(id.kKosong);
  });

  it("foto nota yang memuat baris Kas Pemodal: 404 bagi Pengelola, tersaji bagi Pemodal", async () => {
    const [foto] = await A.daftar(P, S.lampiran, { saring: and(eq(S.lampiran.pemilik_jenis, "nota"), eq(S.lampiran.pemilik_id, id.nota)) });
    expect(foto).toBeTruthy();
    expect(await responsLampiran(G, foto.id)).toBeNull();
    expect((await responsLampiran(P, foto.id))?.status).toBe(200);
  });

  it("Semua terbuka: penanda transaksi muncul untuk Pengelola (saringan memang bergantung sakelar)", async () => {
    await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: true } as any);
    const G2 = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
    try {
      const teks = JSON.stringify(await sapu(G2));
      expect(teks).toContain(PENANDA.penerima);
      expect(teks).toContain(PENANDA.cicilan);
      // Penjualan tetap mengikuti sakelar laba dan bagi hasil, bukan sakelar transaksi.
      expect(teks).not.toContain(PENANDA.pembeli);
    } finally {
      await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: false } as any);
    }
  });
});

// ---------------------------------------------------------------------------
// Tahap 4 (rancangan §8.5; kritik bocor W-4): penanda Laporan × penonton
// ---------------------------------------------------------------------------

/** Penanda Tahap 4 milik P: catatan pembayaran bagi hasil, uraian Biaya Umum Kas Pemodal (masuk biaya_umum_rinci). */
const PENANDA_LAPORAN = {
  catatan_bayar: "Catatan-Bayar-Rahasia-QZ10",
  biaya_umum: "BiayaUmum-Rahasia-QZ11",
};

describe("Tahap 4: penanda Laporan (catatan pembayaran, uraian Biaya Umum Kas Pemodal)", () => {
  beforeAll(async () => {
    // Biaya Umum Kas Pemodal bertanggal di dalam musim: uraiannya masuk biaya_umum_rinci (LB-8) musim itu.
    const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
    id.katUmum = await b(S.kategori, { nama: "Operasional", peran: "operasional" });
    id.subUmum = await b(S.sub_kategori, { nama: "Administrasi", kategori_id: id.katUmum, jenis: "biaya_umum" });
    await A.ubah(P, "atur_usaha", S.siklus, id.musim, { tanggal_buka: "2026-11-01" } as any);
    const h = await catatBelanja(
      P,
      { tanggal: "2026-12-02", lingkup_unit: "umum", status: "lunas", sumber_dana: "kas_pemodal", sub_kategori_id: id.subUmum, jumlah: "75000", uraian: PENANDA_LAPORAN.biaya_umum },
      { hariIni: HARI, kunci: kunci() },
    );
    id.kUmum = h.id;
    // Tutup buku MT1 seperti perintah K (angka tersusun mesin, ditulis JSON), lalu satu pembayaran bercatatan.
    const data = (await A.hitungUsaha(P, { hariIni: HARI })).data;
    const kh = buatKonteksHitung(data, { hariIni: HARI, setia: false });
    const r = susunTutupBuku(kh, hitungIntiDariKonteks(kh), id.musim, HARI);
    if (!r.boleh) throw new Error(`tutup buku ditolak: ${r.alasan}`);
    await A.buat(P, "kelola_musim", S.tutup_buku, {
      siklus_id: id.musim,
      tanggal_tutup: HARI,
      angka: tulisAngkaTutupBuku(r.angka),
      transaksi_dicakup: JSON.stringify(r.transaksi_dicakup),
      ditutup_oleh: k.pemodal.id,
    } as any);
    await A.ubah(P, "kelola_musim", S.siklus, id.musim, { status: "ditutup", tanggal_tutup: HARI } as any);
    await A.buat(P, "kelola_musim", S.pembayaran_bagi_hasil, { siklus_id: id.musim, tanggal: HARI, jumlah_dibayar: 10_000, catatan: PENANDA_LAPORAN.catatan_bayar } as any);
  });

  const cari = (x: unknown) => Object.values(PENANDA_LAPORAN).filter((p) => JSON.stringify(x).includes(p));

  it("kontrol positif: Pemodal menemukan kedua penanda; DTO Laporan tidak pernah memuat uraian Biaya Umum (B-6)", async () => {
    const keluar = await sapu(P);
    expect(cari(keluar).sort()).toEqual(Object.values(PENANDA_LAPORAN).sort());
    const lap = keluar.laporan as any;
    expect(JSON.stringify(lap.bagi_hasil)).toContain(PENANDA_LAPORAN.catatan_bayar);
    expect(JSON.stringify(lap.muat)).toContain(PENANDA_LAPORAN.catatan_bayar);
    expect(JSON.stringify(lap)).not.toContain(PENANDA_LAPORAN.biaya_umum);
    expect(JSON.stringify(lap)).not.toContain(id.kUmum);
    // Musim ditutup memang ada (kalau tidak, sapuan lulus karena kosong).
    expect(lap.tutup.some((t: any) => t?.mode === "ditutup")).toBe(true);
    expect(lap.bagi_hasil.pembayaran.length).toBe(1);
  });

  it("Operasional saja: tidak satu pun penanda (lama maupun Tahap 4) di keluaran mana pun", async () => {
    const keluar = await sapu(G);
    expect(cari(keluar)).toEqual([]);
    const lap = keluar.laporan as any;
    expect(penandaDi(JSON.stringify(lap))).toEqual([]);
    expect(lap.muat).toEqual({});
    expect(lap.tutup.every((t: unknown) => t === null)).toBe(true);
    expect([lap.laba[0], lap.bagi_hasil, lap.neraca, lap.anggaran, lap.tenaga_kerja, lap.kebutuhan, lap.harga_jual]).toEqual([null, null, null, null, null, null, null]);
    expect(lap.indeks).toEqual({ kelompok: [] });
  });

  it("Semua terbuka: uraian Biaya Umum terlihat lewat Buku (T), catatan pembayaran tetap Pemodal saja", async () => {
    await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true } as any);
    const G2 = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
    try {
      const keluar = await sapu(G2);
      expect(cari(keluar)).toEqual([PENANDA_LAPORAN.biaya_umum]);
      const lap = keluar.laporan as any;
      expect(lap.bagi_hasil.pembayaran.length).toBe(1);
      expect(lap.bagi_hasil.pembayaran[0].catatan).toBeNull();
      expect(lap.muat).toEqual({});
      expect(JSON.stringify(lap)).not.toContain(PENANDA_LAPORAN.biaya_umum);
    } finally {
      await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false } as any);
    }
  });
});

// ---------------------------------------------------------------------------
// Tahap 4 slice D (rancangan §8.5; kritik bocor W-4): penanda Aset dan Anggaran × penonton
// ---------------------------------------------------------------------------

/**
 * Penanda A/B: catatan aset, uraian pos anggaran, dan uraian baris Kas Pemodal yang tertaut ke aset. Tabel W-4:
 * Pemodal melihat ketiganya; Operasional saja tidak satu pun; Semua terbuka hanya uraian baris aset (lewat T →
 * `transaksiTerlihat`), BUKAN catatan aset dan BUKAN uraian pos.
 */
const PENANDA_AB = {
  catatan_aset: "Catatan-Aset-Rahasia-QZ12",
  uraian_pos: "Uraian-Pos-Rahasia-QZ13",
  uraian_aset: "Uraian-Aset-Rahasia-QZ14",
};

describe("Tahap 4: penanda Aset dan Anggaran (catatan aset, uraian pos, uraian baris aset Kas Pemodal)", () => {
  beforeAll(async () => {
    id.aset = ((await A.buat(P, "atur_usaha", S.aset, { nama: "Pompa", umur_tahun: 5, catatan: PENANDA_AB.catatan_aset } as any)) as any).id;
    // Baris Kas Pemodal tanpa musim (tidak terkunci oleh tutup buku MT1) yang ditautkan ke aset lewat perintah B.
    const h = await catatBelanja(
      P,
      { tanggal: "2026-12-03", lingkup_unit: "umum", status: "lunas", sumber_dana: "kas_pemodal", sub_kategori_id: id.subAlat, jumlah: "450000", dibayar_ke: "Toko Pompa", uraian: PENANDA_AB.uraian_aset, aset: { pilihan: "ada", aset_id: id.aset } },
      { hariIni: HARI, kunci: kunci() },
    );
    id.kAset = h.id;
    const t = await A.ambil(P, S.transaksi, id.kAset);
    if (t?.aset_id !== id.aset) await tautkanAset(P, { aset_id: id.aset, transaksi_ids: [id.kAset] }, { hariIni: HARI, kunci: kunci() });
    // Pos anggaran Umum (tanpa musim, jadi tidak terkunci) berjumlah langsung.
    id.pos = ((await A.buat(P, "atur_usaha", S.anggaran_pos, { uraian: PENANDA_AB.uraian_pos, cara_kuantitas: "lumpsum", jumlah: 250_000, sub_kategori_id: id.subPupuk } as any)) as any).id;
  });

  const cari = (x: unknown) => Object.values(PENANDA_AB).filter((p) => JSON.stringify(x).includes(p)).sort();

  it("kontrol positif: Pemodal menemukan ketiga penanda di Aset dan Anggaran", async () => {
    const keluar = await sapu(P);
    expect(cari(keluar)).toEqual(Object.values(PENANDA_AB).sort());
    const lap = keluar.laporan as any;
    expect(cari(lap.aset)).toEqual([PENANDA_AB.catatan_aset, PENANDA_AB.uraian_aset].sort());
    expect(cari(lap.pos_anggaran)).toEqual([PENANDA_AB.uraian_pos]);
    // Aset memang ada di DTO (kalau tidak, sapuan lulus karena kosong).
    expect(JSON.stringify(lap.aset)).toContain(id.aset);
  });

  it("Operasional saja: tidak satu pun penanda A/B; Aset dan Anggaran tertutup", async () => {
    const keluar = await sapu(G);
    expect(cari(keluar)).toEqual([]);
    const lap = keluar.laporan as any;
    expect([lap.aset, lap.pos_anggaran]).toEqual([null, null]);
    expect(await muatAset(G)).toEqual({});
  });

  it("Semua terbuka: hanya uraian baris aset (T), bukan catatan aset dan bukan uraian pos", async () => {
    await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true } as any);
    const G2 = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
    try {
      const keluar = await sapu(G2);
      expect(cari(keluar)).toEqual([PENANDA_AB.uraian_aset]);
      const lap = keluar.laporan as any;
      expect(lap.aset).not.toBeNull();
      expect(cari(lap.aset)).toEqual([PENANDA_AB.uraian_aset]);
      expect(lap.pos_anggaran).toBeNull();
      const m = await muatAset(G2);
      expect(m.catatan).toBeUndefined();
      expect(m.belum_terkait).toBeUndefined();
    } finally {
      await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false } as any);
    }
  });
});

// ---------------------------------------------------------------------------
// Tahap 5 (rancangan §8.5; kritik bocor W-2, W-3, S-1; slice P): penanda Modul Tanaman × penonton
// ---------------------------------------------------------------------------

/** Penanda teks agronomi: terlihat semua peran (opsi templat hanya `ubah_timeline`). */
const PENANDA_TANAMAN = {
  tanam: "Tanam-Catatan-QZ16",
  timeline: "Timeline-QZ17",
  pustaka: "Pustaka-QZ18",
  templat: "Templat-QZ19",
};
/** Penanda uang Tahap 5: hanya Pemodal (N di kartu, Lahan, Kelayakan). Uraian pos dan uraian Kas Pemodal tidak pernah. */
const PENANDA_UANG_TEKS = { pos: "Pos-Timeline-QZ20", kas: "Lahan-Rahasia-QZ15" };
/** Angka uang sintetis, dicari dengan batas digit (tidak cocok di dalam angka lain). */
const ANGKA_UANG: Record<string, RegExp> = {
  bu_lahan: /(?<![\d.,])876[.,]?543(?!\d)/,
  harga_proyeksi: /(?<![\d.,])7[.,]?351(?!\d)/,
  produktivitas: /(?<![\d.,])13[.,]579(?!\d)/,
  harga_pos: /(?<![\d.,])54[.,]?321(?!\d)/,
};

/**
 * Semua proyektor dan pemuat Modul Tanaman milik P, penonton dan izin dari konteks (gerbang sungguhan). Musim:
 * bawaan dan setiap musim lewat `?musim=`; kartu: setiap lahan × musim.
 */
async function sapuTanaman(kx: A.Konteks): Promise<Record<string, unknown>> {
  const hasil = await A.hitungUsaha(kx, { hariIni: HARI });
  const m = masukanTanaman(hasil);
  const p = penontonDari(kx);
  const b = bolehTanamanKx(kx);
  const musim = [null, ...hasil.data.siklus.map((s) => s.id)];
  const unit = hasil.data.unit.map((x) => x.id);
  const timeline = [];
  const opsi = [];
  for (const s of musim) {
    const o = await muatOpsiTimeline(kx, m, HARI, s);
    const sidik = await muatSidikTimeline(kx, m, HARI, s);
    opsi.push({ opsi: o, sidik });
    timeline.push(potongTimeline(m, p, b, HARI, s, { opsi: o, sidik, lahan: id.tL2 }));
  }
  const sumber = await muatPustaka(kx);
  return {
    lahan: musim.map((s) => potongLahan(m, p, b, HARI, s)),
    kartu: musim.flatMap((s) => unit.map((x) => potongKartuLahan(m, p, b, HARI, x, s))),
    kelayakan: potongKelayakan(m, p, HARI),
    proyeksi: potongKartuProyeksi(m, p, HARI),
    timeline,
    opsi,
    jadwal: potongJadwal(m, p, b, HARI),
    pustaka: potongPustaka(p, sumber),
    halaman: potongHalamanPustaka(p, await muatHalamanPustaka(kx, id.tPustaka)),
  };
}

const teksDi = (x: unknown) => JSON.stringify(x) ?? "";
const cariTeks = (x: unknown) => Object.values(PENANDA_TANAMAN).filter((p) => teksDi(x).includes(p)).sort();
const cariUang = (x: unknown) => [
  ...Object.entries(ANGKA_UANG).filter(([, r]) => r.test(teksDi(x))).map(([n]) => n),
  ...Object.values(PENANDA_UANG_TEKS).filter((p) => teksDi(x).includes(p)),
].sort();
/** Bagian sapuan yang memuat penanda uang, untuk pesan galat yang jelas. */
const uangPer = (keluar: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(keluar).map(([n, v]) => [n, cariUang(v)]).filter(([, v]) => (v as string[]).length > 0));

describe("Tahap 5: penanda Modul Tanaman (catatan tanam, timeline, pustaka, templat, angka uang)", () => {
  beforeAll(async () => {
    const b = async (izin: string, tabel: any, nilai: any) => ((await A.buat(P, izin as any, tabel, nilai)) as any).id as string;
    // MT1 ditutup blok Tahap 4: musim baru terbuka dijadikan musim berjalan, dengan dua lahan ikut.
    id.tL2 = await b("atur_usaha", S.unit, { kode: "L2", ukuran: 2000 });
    id.tMusim = await b("atur_usaha", S.siklus, { nama: "MT2", tahun_usaha_id: id.tahun, status: "terbuka", tanggal_buka: "2026-11-15" });
    await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.tMusim, izin_ubah_timeline: true } as any);
    P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
    for (const unit of [id.unit, id.tL2]) await b("kelola_musim", T.tanam, { siklus_id: id.tMusim, unit_id: unit, tanggal_tanam: "2026-11-25", catatan: PENANDA_TANAMAN.tanam });
    // Baris timeline HST 14 → 2026-12-09, di dalam jendela Jadwal 14 hari.
    await b("atur_usaha", T.timeline, { siklus_id: id.tMusim, hst: 14, kegiatan: PENANDA_TANAMAN.timeline, bahan_id: id.urea, dosis_per_1000: 2, urutan: 1 });
    await b("atur_usaha", T.parameter_tanam, { siklus_id: id.tMusim, umur_panen_awal_hst: 60, umur_panen_akhir_hst: 70, harga_jual_proyeksi_per_kg: 7351, produktivitas_acuan_ton_ha: 13.579 });
    await b("atur_usaha", T.templat_timeline, { nama: "Templat Uji", keterangan: PENANDA_TANAMAN.templat });
    id.tPustaka = await b("atur_usaha", T.pustaka, { judul: "Halaman Uji", isi: PENANDA_TANAMAN.pustaka });
    // Kas Pemodal biaya usahatani berlahan L2 di musim berjalan; pos anggaran bahan timeline berharga satuan.
    await catatBelanja(
      P,
      { tanggal: "2026-12-02", lingkup_unit: "unit", unit_id: id.tL2, siklus_id: id.tMusim, status: "lunas", sumber_dana: "kas_pemodal", sub_kategori_id: id.subPupuk, jumlah: "876543", uraian: PENANDA_UANG_TEKS.kas },
      { hariIni: HARI, kunci: kunci() },
    );
    await b("atur_usaha", S.anggaran_pos, {
      uraian: PENANDA_UANG_TEKS.pos,
      cara_kuantitas: "per_ukuran",
      kebutuhan_per_1000: 2,
      harga_satuan: 54_321,
      siklus_id: id.tMusim,
      sub_kategori_id: id.subPupuk,
      bahan_id: id.urea,
      satuan_id: id.kg,
    });
    // Konteks membawa pengaturan saat dibuat: Pengelola dimuat ulang agar MT2 terbaca sebagai musim berjalan.
    G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
  });

  /** Konteks Pengelola dengan sakelar/izin tertentu; pengaturan dikembalikan sesudahnya. */
  async function sebagaiPengelola<R>(atur: Record<string, boolean>, fn: (kx: A.Konteks) => Promise<R>): Promise<R> {
    const balik = Object.fromEntries(Object.keys(atur).map((x) => [x, x === "izin_ubah_timeline"]));
    await A.ubahPengaturanUsaha(P, atur as any);
    try {
      return await fn(await A.konteksUsaha(u.db, k.pengelola, k.usaha));
    } finally {
      await A.ubahPengaturanUsaha(P, balik as any);
    }
  }
  /** Bagian bersakelar N yang memuat angka uang; kartu Proyeksi Dashboard hanya Pemodal (GERBANG `dashboard.proyeksi`). */
  const BAGIAN_UANG_N = ["kartu", "kelayakan", "lahan"];

  it("kontrol positif: Pemodal menemukan semua penanda teks dan angka uang; uraian pos dan Kas Pemodal tidak pernah", async () => {
    const keluar = await sapuTanaman(P);
    expect(cariTeks(keluar)).toEqual(Object.values(PENANDA_TANAMAN).sort());
    const uang = uangPer(keluar);
    expect(uang.lahan).toEqual(expect.arrayContaining(["bu_lahan", "harga_proyeksi", "produktivitas"]));
    expect(uang.kartu).toEqual(expect.arrayContaining(["bu_lahan"]));
    expect(uang.kelayakan).toEqual(expect.arrayContaining(["harga_proyeksi", "produktivitas"]));
    // Timeline, Pustaka, opsi templat: tanpa rupiah untuk siapa pun (rancangan §5.1, §5.2). Tahap 6 D-31 (§8.5):
    // Jadwal memuat harga pos (bahan belanja) untuk penonton N, jadi Pemodal melihat `harga_pos` hanya di Jadwal.
    expect(Object.keys(uang).sort()).toEqual([...BAGIAN_UANG_N, "jadwal", "proyeksi"].sort());
    expect(uang.jadwal).toEqual(["harga_pos"]);
    // Uraian pos dan uraian baris Kas Pemodal bukan isi DTO Tanaman (D-14; B-6).
    const semua = cariUang(keluar);
    expect(semua).not.toContain(PENANDA_UANG_TEKS.pos);
    expect(semua).not.toContain(PENANDA_UANG_TEKS.kas);
    // Penanda memang sampai ke tempatnya (kalau tidak, sapuan lulus karena kosong).
    expect(teksDi(keluar.jadwal)).toContain(PENANDA_TANAMAN.timeline);
    expect(teksDi(keluar.opsi)).toContain(PENANDA_TANAMAN.templat);
    expect(teksDi(keluar.halaman)).toContain(PENANDA_TANAMAN.pustaka);
  });

  it("Operasional saja dengan izin ubah timeline: teks agronomi dan opsi templat terlihat, tanpa satu pun angka uang", async () => {
    expect(A.bolehKx(G, "ubah_timeline")).toBe(true);
    const keluar = await sapuTanaman(G);
    expect(cariTeks(keluar)).toEqual(Object.values(PENANDA_TANAMAN).sort());
    expect(uangPer(keluar)).toEqual({});
    expect(penandaDi(teksDi(keluar))).toEqual([]);
    // Jadwal Pengelola memang jadwal musim berjalan MT2 (sapuan tidak lulus karena kosong).
    expect((keluar.jadwal as any).musim?.id).toBe(id.tMusim);
    expect(teksDi(keluar.jadwal)).toContain(PENANDA_TANAMAN.timeline);
    // Kelayakan dan bagian uang Lahan/kartu null (bocor W-2), bukan sekadar kosong.
    expect(keluar.kelayakan).toBeNull();
    expect((keluar.opsi as any[]).some((o) => o.opsi !== null && o.sidik !== null)).toBe(true);
  });

  it("Operasional saja tanpa izin ubah timeline: opsi dan sidik null, keterangan templat tidak terlihat", async () => {
    const keluar = await sebagaiPengelola({ izin_ubah_timeline: false }, async (kx) => {
      expect(A.bolehKx(kx, "ubah_timeline")).toBe(false);
      return sapuTanaman(kx);
    });
    expect((keluar.opsi as any[]).every((o) => o.opsi === null && o.sidik === null)).toBe(true);
    expect(cariTeks(keluar)).toEqual([PENANDA_TANAMAN.tanam, PENANDA_TANAMAN.timeline, PENANDA_TANAMAN.pustaka].sort());
    expect(uangPer(keluar)).toEqual({});
  });

  it("sakelar T saja atau L saja: tanpa angka uang Tanaman; N: angka uang hanya di Lahan, kartu, Kelayakan (kartu Proyeksi null)", async () => {
    for (const s of ["lihat_semua_transaksi", "lihat_laba_bagi_hasil"]) {
      const keluar = await sebagaiPengelola({ [s]: true }, sapuTanaman);
      expect({ [s]: uangPer(keluar) }).toEqual({ [s]: {} });
    }
    const keluar = await sebagaiPengelola({ lihat_neraca_anggaran: true }, sapuTanaman);
    const uang = uangPer(keluar);
    expect(keluar.kelayakan).not.toBeNull();
    expect(keluar.proyeksi).toBeNull();
    // Tahap 6 D-31: harga pos di Jadwal ikut gerbang N.
    expect(Object.keys(uang).sort()).toEqual([...BAGIAN_UANG_N, "jadwal"].sort());
    expect(uang.jadwal).toEqual(["harga_pos"]);
    expect(uang.kartu).toEqual(expect.arrayContaining(["bu_lahan"]));
    expect(cariUang(keluar)).not.toContain(PENANDA_UANG_TEKS.kas);
    expect(cariUang(keluar)).not.toContain(PENANDA_UANG_TEKS.pos);
  });

  it("Hari ini Pengelola Operasional saja: tanpa angka parameter proyeksi Tanaman", async () => {
    const hariIni = (await sapu(G)).hariIni;
    expect(uangPer({ hariIni })).toEqual({});
  });

  it("Hari ini: penanda baris timeline muncul di panel modul untuk Pemodal dan Pengelola (kontrol positif)", async () => {
    // Panel hanya memuat jadwal yang jatuh hari ini: baris HST 8 dari tanam 2026-11-25 = HARI. Dihapus sesudahnya.
    const baris = (await A.buat(P, "atur_usaha", T.timeline, { siklus_id: id.tMusim, hst: 8, kegiatan: PENANDA_TANAMAN.timeline, urutan: 2 })) as any;
    try {
      for (const kx of [P, G]) {
        const hariIni = (await sapu(kx)).hariIni;
        expect(teksDi(hariIni), kx.peran).toContain(PENANDA_TANAMAN.timeline);
        // Catatan tanam bukan isi panel (masukan panel dipersempit, slice JP).
        expect(teksDi(hariIni), kx.peran).not.toContain(PENANDA_TANAMAN.tanam);
      }
      expect(uangPer({ hariIni: (await sapu(G)).hariIni })).toEqual({});
      expect(penandaDi(teksDi((await sapu(G)).hariIni))).toEqual([]);
    } finally {
      await A.hapus(P, "atur_usaha", T.timeline, baris.id);
    }
  });
});

// ---------------------------------------------------------------------------
// Tahap 6 (rancangan §8.5; slice TJ): Jadwal (rupiah, terlewat, status), lini masa dashboard, baris TL-11 Hari ini
// ---------------------------------------------------------------------------

/** Nilai di bawah setiap kunci yang cocok `pola` (rekursif), untuk memeriksa kunci ada tetapi bernilai null. */
function cariKunci(x: unknown, pola: RegExp, keluar: unknown[] = []): unknown[] {
  if (Array.isArray(x)) for (const v of x) cariKunci(v, pola, keluar);
  else if (x && typeof x === "object") {
    for (const [kunciObj, v] of Object.entries(x)) {
      if (pola.test(kunciObj)) keluar.push(v);
      cariKunci(v, pola, keluar);
    }
  }
  return keluar;
}

/** Nama kunci yang cocok `pola` (rekursif). */
function namaKunci(x: unknown, pola: RegExp, keluar: string[] = []): string[] {
  if (Array.isArray(x)) for (const v of x) namaKunci(v, pola, keluar);
  else if (x && typeof x === "object") {
    for (const [kunciObj, v] of Object.entries(x)) {
      if (pola.test(kunciObj)) keluar.push(kunciObj);
      namaKunci(v, pola, keluar);
    }
  }
  return keluar;
}

const KUNCI_RUPIAH = /^(rupiah|harga_satuan|perkiraan_kurang|total_kurang_rupiah)$/;

describe("Tahap 6: Jadwal rupiah/terlewat, lini masa, TL-11 × Pemodal dan 8 kombinasi T/L/N", () => {
  let barisTerlewat = "";
  let barisKurang = "";
  let bahanKurang = "";
  /** Bahan sintetis tanpa stok untuk baris TL-11 hari ini (bukan stok minus, jadi tidak disaring ST-MINUS). */
  const BAHAN_TL = "Bahan-TL-QZ22";
  beforeAll(async () => {
    // Baris HST 2 dari tanam 2026-11-25 → 2026-11-27, di dalam jendela Terlewat [2026-11-19, 2026-12-02].
    barisTerlewat = ((await A.buat(P, "atur_usaha", T.timeline, { siklus_id: id.tMusim, hst: 2, kegiatan: PENANDA_TANAMAN.timeline, urutan: 3 })) as any).id;
    // Baris HST 8 → 2026-12-03 (= HARI) dengan bahan yang belum pernah dibeli: TL-11 memberi baris Perlu perhatian, agar
    // pemeriksaan "tanpa uang di baris TL" tidak lulus karena kosong.
    bahanKurang = ((await A.buat(P, "atur_usaha", S.bahan, { nama: BAHAN_TL, satuan_pakai_id: id.kg })) as any).id;
    barisKurang = ((await A.buat(P, "atur_usaha", T.timeline, { siklus_id: id.tMusim, hst: 8, kegiatan: "Kurang hari ini", bahan_id: bahanKurang, dosis_per_1000: 5, urutan: 4 })) as any).id;
  });
  afterAll(async () => {
    if (barisTerlewat) await A.hapus(P, "atur_usaha", T.timeline, barisTerlewat);
    if (barisKurang) await A.hapus(P, "atur_usaha", T.timeline, barisKurang);
    if (bahanKurang) await A.hapus(P, "atur_usaha", S.bahan, bahanKurang);
  });

  async function sapuTahap6(kx: A.Konteks) {
    const hasil = await A.hitungUsaha(kx, { hariIni: HARI });
    const m = masukanTanaman(hasil);
    const p = penontonDari(kx);
    const b = bolehTanamanKx(kx);
    const jadwal = potongJadwal(m, p, b, HARI);
    return {
      jadwal,
      terlewat: jadwal.terlewat,
      lini_masa: potongLiniMasa(m, p, b, HARI),
      hariIni: potongHariIni(kx, hasil, HARI, await muatHariIni(kx, HARI)),
    };
  }

  async function sebagai(s: { T?: boolean; L?: boolean; N?: boolean }) {
    const atur = { lihat_semua_transaksi: !!s.T, lihat_laba_bagi_hasil: !!s.L, lihat_neraca_anggaran: !!s.N };
    await A.ubahPengaturanUsaha(P, atur as any);
    try {
      return await sapuTahap6(await A.konteksUsaha(u.db, k.pengelola, k.usaha));
    } finally {
      await A.ubahPengaturanUsaha(P, { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false } as any);
    }
  }

  function periksa(nama: string, x: Awaited<ReturnType<typeof sapuTahap6>>, n: boolean) {
    // Terlewat selalu (kontrol positif teks); baris TL-11 hari ini selalu (kontrol positif, nama bahan dari data).
    expect(teksDi(x.terlewat), nama).toContain(PENANDA_TANAMAN.timeline);
    const tl = x.hariIni.perhatian.filter((y) => y.kode === "TL-KURANG-HARI-INI");
    expect(tl.length, nama).toBeGreaterThan(0);
    expect(teksDi(tl), nama).toContain(BAHAN_TL);
    // Harga pos (D-31) hanya N/Pemodal; kunci rupiah selalu ada, nilainya null tanpa N.
    expect(ANGKA_UANG.harga_pos.test(teksDi(x.jadwal)), nama).toBe(n);
    const rupiah = cariKunci(x.jadwal, KUNCI_RUPIAH);
    expect(rupiah.length, nama).toBeGreaterThan(0);
    if (!n) expect(rupiah.filter((v) => v !== null), nama).toEqual([]);
    // Uang BU lahan dan uraian Kas Pemodal tidak pernah di lini masa, terlewat, atau baris Hari ini.
    for (const bagian of [x.lini_masa, x.terlewat, x.hariIni.perhatian, x.hariIni.panel]) {
      expect(ANGKA_UANG.bu_lahan.test(teksDi(bagian)), nama).toBe(false);
      expect(teksDi(bagian), nama).not.toContain(PENANDA_UANG_TEKS.kas);
      expect(teksDi(bagian), nama).not.toContain(PENANDA_UANG_TEKS.pos);
    }
    expect(namaKunci(x.lini_masa, /rupiah|biaya|harga|nilai/), nama).toEqual([]);
  }

  it("Pemodal: harga pos di Jadwal, terlewat memuat penanda, lini masa ada tanpa kunci uang", async () => {
    const x = await sapuTahap6(P);
    periksa("pemodal", x, true);
    expect(x.lini_masa).not.toBeNull();
    expect(x.jadwal.total_kurang_rupiah).not.toBeNull();
    expect(x.jadwal.href_anggaran).not.toBeNull();
  });

  it("8 kombinasi T/L/N Pengelola: harga pos hanya bila N; terlewat selalu; tautan Anggaran tidak pernah", async () => {
    for (const T_ of [false, true])
      for (const L of [false, true])
        for (const N of [false, true]) {
          const nama = `T${+T_}L${+L}N${+N}`;
          const x = await sebagai({ T: T_, L, N });
          periksa(nama, x, N);
          expect(x.jadwal.total_kurang_rupiah === null, nama).toBe(!N);
          expect(x.jadwal.href_anggaran, nama).toBeNull();
          // Operasional saja: penanda Kas Pemodal lama juga tidak ada di keluaran baru.
          if (!T_ && !L && !N) expect(penandaDi(teksDi(x)), nama).toEqual([]);
        }
  });

  it("kop cetak Pengelola: nama kebun dan label peran, tanpa nama Pemodal", async () => {
    const { KopCetak } = await import("@/app/k/[usahaId]/laporan/_bagian/kop-cetak");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const html = renderToStaticMarkup(createElement(KopCetak, { namaKebun: G.usaha.nama, peran: G.peran, saatAwal: "3 Des 2026 10.00 WIB" }));
    expect(html).toContain(G.usaha.nama);
    expect(html).toContain("Pengelola");
    expect(P.pengguna.nama.length).toBeGreaterThan(0);
    expect(html).not.toContain(P.pengguna.nama);
    expect(html).not.toContain(G.pengguna.nama);
  });
});
