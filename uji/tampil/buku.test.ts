/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Potongan layar Buku (L5a; rancangan Tahap 2 §4, §6.0, §7 "uji/tampil"): daftar kolom DTO tetap (allowlist), baris
 * Kas Pemodal tidak pernah masuk DTO Pengelola tanpa sakelar, alokasi pemakaian kiriman (DO-4) sama dengan mesin
 * hitung, keping Kirim dana dan pratinjau "Sesudah dicatat", dan matriks tab Buku per peran dan sakelar.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import {
  potongDana,
  pratinjauKirim,
  statusDana,
  KOLOM_TAMPIL_DANA,
  PEMBULATAN_SARAN,
} from "@/inti/tampil/dana";
import {
  potongHutang,
  potongDetailHutang,
  KOLOM_TAMPIL_HUTANG,
  KOLOM_HUTANG_TAMPIL,
  KOLOM_DETAIL_HUTANG,
  KOLOM_CICILAN,
} from "@/inti/tampil/hutang";
import { aksesBuku, tabPertama, tabTerbuka } from "@/app/k/[usahaId]/buku/akses";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { alasanBacaSajaPenjualan, muatOpsiPenjualan, KOLOM_OPSI_PENJUALAN } from "@/app/k/[usahaId]/catatan/penjualan/opsi";
import { catatPenjualan } from "@/inti/catat/penjualan/penjualan";
import { muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-04";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

const dengan = (kx: A.Konteks, sakelar: Partial<A.SakelarAkses>) => ({ ...kx, pengaturan: { ...kx.pengaturan, ...sakelar } }) as A.Konteks;
const operasionalSaja = () => dengan(G, A.SETELAN_CEPAT.operasional_saja);
const semuaTerbuka = () => dengan(G, A.SETELAN_CEPAT.semua_terbuka);

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any, kx: A.Konteks = P, t: A.Tindakan = "atur_usaha") => ((await A.buat(kx, t, tabel, nilai)) as any).id as string;
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katKasbon = await b(S.kategori, { nama: "Kasbon", peran: "kasbon_pengelola" });
  id.katSewa = await b(S.kategori, { nama: "Sewa", peran: "sewa" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subPribadi = await b(S.sub_kategori, { nama: "Belanja Pribadi", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.subSewa = await b(S.sub_kategori, { nama: "Sewa Lahan", kategori_id: id.katSewa, jenis: "biaya_umum" });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });

  // Dua kiriman (1.000.000 tgl 1, 500.000 tgl 3) dan tiga belanja dana operasional (700.000, 600.000, 400.000):
  // DO-2 = 1.700.000 → talangan 200.000; kiriman 1 menutup 700.000 + 300.000 (terbagi), kiriman 2 menutup 300.000 sisa
  // baris kedua + 200.000 baris ketiga (terbagi), sisanya 200.000 talangan.
  id.d1 = await b(S.dana_operasional, { tanggal: "2026-12-01", jumlah: 1_000_000, uraian: "Kiriman awal" }, P, "kelola_dana_hutang");
  id.d2 = await b(S.dana_operasional, { tanggal: "2026-12-03", jumlah: 500_000 }, P, "kelola_dana_hutang");
  const tDo = (no: string, tanggal: string, jumlah: number, sub: string, t: A.Tindakan = "catat_belanja_dana_operasional") =>
    b(S.transaksi, { tanggal, no_bukti: no, sumber_dana: "dana_operasional", status: "lunas", sub_kategori_id: sub, lingkup_unit: "umum", jumlah }, G, t);
  id.t1 = await tDo("TR-001", "2026-12-01", 700_000, id.subPupuk);
  id.t2 = await tDo("TR-002", "2026-12-02", 600_000, id.subPribadi, "catat_belanja_pribadi");
  id.t3 = await tDo("TR-003", "2026-12-03", 400_000, id.subPupuk);

  // Hutang sewa dengan dua pembayaran: Kas Pemodal (Pemodal) dan dana operasional.
  id.hutang = await b(S.hutang, { tanggal: "2026-11-20", pihak: "Pak Lahan", uraian: "Sewa L1", jumlah_awal: 2_000_000, terkait: "sewa", tahun_usaha_id: id.th, jatuh_tempo: "2026-12-08" }, P, "kelola_dana_hutang");
  id.hutangLunas = await b(S.hutang, { tanggal: "2026-11-01", pihak: "Toko Alat", jumlah_awal: 100_000, terkait: "lainnya" }, P, "kelola_dana_hutang");
  const cicil = (no: string, sumber: "kas_pemodal" | "dana_operasional", jumlah: number, hutang_id: string, uraian: string) =>
    b(
      S.transaksi,
      { tanggal: "2026-11-25", no_bukti: no, sumber_dana: sumber, status: "cicilan_hutang", hutang_id, sub_kategori_id: id.subSewa, lingkup_unit: "umum", tahun_usaha_id: id.th, jumlah, dibayar_ke: "Pak Lahan", uraian },
      P,
      "kelola_dana_hutang",
    );
  id.cKas = await cicil("TR-010", "kas_pemodal", 500_000, id.hutang, "Cicilan rahasia kas");
  id.cDo = await cicil("TR-011", "dana_operasional", 250_000, id.hutang, "Cicilan dari dana operasional");
  id.cLunas = await cicil("TR-012", "kas_pemodal", 150_000, id.hutangLunas, "Pelunasan alat");
});
afterAll(() => u?.tutup());

const hitung = () => A.hitungUsaha(P, { hariIni: HARI });

describe("potongDana (Buku › Dana operasional)", () => {
  it("kolom tingkat atas tetap (allowlist)", async () => {
    const t = potongDana(await hitung(), HARI, { bolehKelola: false });
    expect(Object.keys(t).sort()).toEqual([...KOLOM_TAMPIL_DANA].sort());
    expect(t.boleh_kirim).toBe(false);
  });

  it("angka DO sama dengan mesin, pemakaian per kiriman berjumlah DO-4 terpakai, sisanya talangan", async () => {
    const h = await hitung();
    const t = potongDana(h, HARI, { bolehKelola: true });
    // Pembayaran hutang dari dana operasional (TR-011, 250.000, tanggal 25 Nov) ikut DO-2 dan dipakai paling dulu.
    expect(t.diterima).toBe(1_500_000);
    expect(t.dibelanjakan).toBe(1_950_000);
    expect(t.talangan).toBe(450_000);
    expect(t.sisa_bersih).toBe(h.inti.dana.sisa_bersih);
    expect(t.kiriman.map((x) => x.id)).toEqual([id.d1, id.d2]);
    for (const [i, kir] of t.kiriman.entries()) {
      const jumlah = kir.pemakaian.reduce((s, p) => s + p.jumlah, 0);
      expect(jumlah).toBeCloseTo(h.inti.dana.kiriman[i].terpakai, 6);
    }
    expect(t.kiriman[0].pemakaian.map((p) => [p.no_bukti, p.jumlah, p.terbagi])).toEqual([
      ["TR-011", 250_000, false],
      ["TR-001", 700_000, false],
      ["TR-002", 50_000, true],
    ]);
    expect(t.kiriman[1].pemakaian.map((p) => [p.no_bukti, p.jumlah, p.pribadi])).toEqual([["TR-002", 500_000, true]]);
    expect(t.talangan_rincian.map((p) => [p.no_bukti, p.jumlah])).toEqual([
      ["TR-002", 50_000],
      ["TR-003", 400_000],
    ]);
    expect(t.terakhir?.id).toBe(id.d2);
    expect(t.kiriman[0].uraian).toBe("Kiriman awal");
  });

  it("DTO dana tidak memuat transaksi Kas Pemodal (cicilan hutang)", async () => {
    const teks = JSON.stringify(potongDana(await hitung(), HARI, { bolehKelola: false }));
    expect(teks).not.toContain(id.cKas);
    expect(teks).not.toContain("Cicilan rahasia kas");
    expect(teks).not.toContain("TR-010");
  });

  it("keping Cukupkan n hari dihitung dari laju dan dibulatkan ke atas; kiriman terakhir ikut", async () => {
    const h = await hitung();
    const t = potongDana(h, HARI, { bolehKelola: true });
    const laju = h.inti.dana.laju_per_hari;
    expect(laju).toBeGreaterThan(0);
    const harap7 = Math.ceil(Math.ceil(7 * laju - t.sisa_bersih) / PEMBULATAN_SARAN) * PEMBULATAN_SARAN;
    expect(t.saran.find((s) => s.kode === "hari_7")?.nilai).toBe(harap7);
    expect(t.saran.find((s) => s.kode === "hari_14")!.nilai).toBeGreaterThan(harap7);
    expect(t.saran.find((s) => s.kode === "terakhir")?.nilai).toBe(500_000);
    for (const s of t.saran) expect(s.nilai % 50_000 === 0 || s.kode === "terakhir").toBe(true);
  });

  it("pratinjau sesudah kiriman sama dengan mesin hitung sesudah kiriman itu benar-benar dicatat", async () => {
    const t = potongDana(await hitung(), HARI, { bolehKelola: true });
    expect(pratinjauKirim(t.pratinjau, 0).sisa_bersih).toBe(t.sisa_bersih);
    const p = pratinjauKirim(t.pratinjau, 1_000_000);
    const d = await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: HARI, jumlah: 1_000_000 });
    try {
      const h2 = await hitung();
      expect(p.sisa_bersih).toBe(h2.inti.dana.sisa_bersih);
      expect(p.talangan).toBe(h2.inti.dana.talangan);
      expect(p.laju_per_hari).toBeCloseTo(h2.inti.dana.laju_per_hari, 6);
      expect(p.cukup_hari).toBeCloseTo(h2.inti.dana.perkiraan_cukup_hari, 6);
      const sr2 = h2.inti.sorotan.sorotan.find((s) => s.kode === "SR-2")!;
      expect(p.status).toBe(sr2.status);
    } finally {
      await A.hapus(P, "kelola_dana_hutang", S.dana_operasional, d.id);
    }
  });

  it("status SR-2: talangan kritis, laju 0 info", () => {
    const ambang = { dana_kritis_kali_laju: 3, dana_perhatian_kali_laju: 7 };
    expect(statusDana({ talangan: 1, laju_per_hari: 10, sisa_kiriman: 0 }, ambang)).toBe("kritis");
    expect(statusDana({ talangan: 0, laju_per_hari: 0, sisa_kiriman: 0 }, ambang)).toBe("info");
    expect(statusDana({ talangan: 0, laju_per_hari: 10, sisa_kiriman: 50 }, ambang)).toBe("perhatian");
    expect(statusDana({ talangan: 0, laju_per_hari: 10, sisa_kiriman: 100 }, ambang)).toBe("ok");
  });
});

describe("potongHutang dan potongDetailHutang (Buku › Hutang)", () => {
  it("kolom tetap; angka HT dari mesin; jatuh tempo ≤ 7 hari bertanda kritis; lunas di belakang", async () => {
    const t = potongHutang(await hitung(), HARI, { bolehKelola: false });
    expect(Object.keys(t).sort()).toEqual([...KOLOM_TAMPIL_HUTANG].sort());
    for (const h of t.hutang) expect(Object.keys(h).sort()).toEqual([...KOLOM_HUTANG_TAMPIL].sort());
    expect(t.hutang.map((h) => h.id)).toEqual([id.hutang, id.hutangLunas]);
    const sewa = t.hutang[0];
    expect(sewa.dibayar).toBe(750_000);
    expect(sewa.sisa).toBe(1_250_000);
    expect(sewa.status).toBe("dicicil");
    expect(sewa.sisa_hari).toBe(4);
    expect(sewa.tanda_tempo).toBe("kritis");
    expect(sewa.golongan).toBe("sewa");
    expect(t.hutang[1].kelebihan_bayar).toBe(50_000);
    expect(t.hutang[1].status).toBe("lunas");
    // HT-4 hanya sisa positif; kelebihan bayar 50.000 tidak mengurangi (ATURAN 19 no. 26).
    expect(t.total_sisa).toBe(1_250_000);
  });

  it("Pengelola Operasional saja: cicilan Kas Pemodal tidak ada di DTO; Semua terbuka: ada", async () => {
    const h = await hitung();
    const cicilan = await A.daftar(P, S.transaksi, { saring: eq(S.transaksi.hutang_id, id.hutang) });
    const detail = (kx: A.Konteks) =>
      potongDetailHutang(h, HARI, id.hutang, cicilan, { bolehKelola: A.bolehKx(kx, "kelola_dana_hutang"), terlihat: (t) => A.transaksiTerlihat(kx, t) })!;

    const tertutup = detail(operasionalSaja());
    expect(Object.keys(tertutup).sort()).toEqual([...KOLOM_DETAIL_HUTANG].sort());
    for (const c of tertutup.cicilan) expect(Object.keys(c).sort()).toEqual([...KOLOM_CICILAN].sort());
    expect(tertutup.cicilan.map((c) => c.id)).toEqual([id.cDo]);
    expect(tertutup.ada_tersembunyi).toBe(true);
    expect(tertutup.boleh_kelola).toBe(false);
    const teks = JSON.stringify(tertutup);
    expect(teks).not.toContain(id.cKas);
    expect(teks).not.toContain("TR-010");
    expect(teks).not.toContain("Cicilan rahasia kas");
    // Angka hutang (HT-1) tetap dari mesin (§6.0).
    expect(tertutup.hutang.dibayar).toBe(750_000);

    const terbuka = detail(semuaTerbuka());
    expect(terbuka.cicilan.map((c) => c.id).sort()).toEqual([id.cKas, id.cDo].sort());
    expect(terbuka.ada_tersembunyi).toBe(false);
    expect(JSON.stringify(terbuka)).toContain("Cicilan rahasia kas");

    const pemodal = detail(P);
    expect(pemodal.cicilan).toHaveLength(2);
    expect(pemodal.boleh_kelola).toBe(true);
  });

  it("cicilan hutang lain dan hutang tak dikenal tidak masuk", async () => {
    const h = await hitung();
    const semua = await A.daftar(P, S.transaksi);
    const d = potongDetailHutang(h, HARI, id.hutang, semua, { bolehKelola: true, terlihat: () => true })!;
    expect(d.cicilan.map((c) => c.id)).not.toContain(id.cLunas);
    expect(potongDetailHutang(h, HARI, "tidak-ada", semua, { bolehKelola: true, terlihat: () => true })).toBeNull();
  });
});

describe("aksesBuku (matriks tab §6.0)", () => {
  it("Pemodal: semua tab penuh", () => {
    expect(aksesBuku(P)).toEqual({ transaksi: "penuh", dana: "penuh", hutang: "penuh", penjualan: "penuh", kegiatan: "penuh", aset: "penuh" });
    expect(tabPertama(aksesBuku(P))).toBe("transaksi");
    expect(tabTerbuka(aksesBuku(P))).toEqual(["transaksi", "dana", "hutang", "penjualan", "kegiatan", "aset"]);
  });

  it("Pengelola Operasional saja: tanpa Transaksi, Penjualan, dan Aset; Dana, Hutang, Kegiatan baca saja", () => {
    const a = aksesBuku(operasionalSaja());
    expect(a).toEqual({ transaksi: null, dana: "baca", hutang: "baca", penjualan: null, kegiatan: "baca", aset: null });
    expect(tabTerbuka(a)).toEqual(["dana", "hutang", "kegiatan"]);
    expect(tabPertama(a)).toBe("dana");
  });

  it("Pengelola Termasuk bagi hasil: Penjualan baca; Semua terbuka: Transaksi baca", () => {
    expect(aksesBuku(dengan(G, A.SETELAN_CEPAT.termasuk_bagi_hasil)).penjualan).toBe("baca");
    expect(aksesBuku(dengan(G, A.SETELAN_CEPAT.termasuk_bagi_hasil)).transaksi).toBeNull();
    const a = aksesBuku(semuaTerbuka());
    expect(a.transaksi).toBe("baca");
    expect(a.penjualan).toBe("baca");
    expect(a.dana).toBe("baca");
    expect(a.aset).toBe("baca");
    expect(tabPertama(a)).toBe("transaksi");
    expect(aksesBuku(dengan(G, A.SETELAN_CEPAT.termasuk_bagi_hasil)).aset).toBeNull();
  });

  it("Aset (Tahap 4 D-20): Pengelola baca hanya dengan N; sama dengan GERBANG_HALAMAN.aset di semua 8 kombinasi sakelar", () => {
    const hanyaN = aksesBuku(dengan(G, { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: true }));
    expect(hanyaN.aset).toBe("baca");
    expect(tabTerbuka(hanyaN)).toEqual(["dana", "hutang", "kegiatan", "aset"]);
    for (const T of [false, true])
      for (const L of [false, true])
        for (const N of [false, true]) {
          const kx = dengan(G, { lihat_semua_transaksi: T, lihat_laba_bagi_hasil: L, lihat_neraca_anggaran: N });
          expect(aksesBuku(kx).aset !== null, `T=${T} L=${L} N=${N}`).toBe(bolehHalaman(penontonDari(kx), "aset"));
          expect(aksesBuku(kx).aset).not.toBe("penuh");
        }
  });
});

describe("Catat penjualan: pilihan formulir dan visibilitas (§6.0)", () => {
  it("kolom opsi tetap; musim ditutup tidak bisa dipilih; bawaan dari penjualan terakhir akun sendiri", async () => {
    const thn = id.th;
    const sBuka = ((await A.buat(P, "atur_usaha", S.siklus, { nama: "Musim uji", tahun_usaha_id: thn, status: "terbuka" })) as any).id as string;
    const sTutup = ((await A.buat(P, "atur_usaha", S.siklus, { nama: "Musim lama", tahun_usaha_id: thn, status: "ditutup" })) as any).id as string;
    const h = await catatPenjualan(P, { tanggal: HARI, unit_id: id.unit, siklus_id: sBuka, berat_kg: "100", harga_per_kg: "5000" }, { hariIni: HARI });
    id.jual = h.id;

    const o = await muatOpsiPenjualan(P, HARI);
    expect(Object.keys(o).sort()).toEqual([...KOLOM_OPSI_PENJUALAN].sort());
    expect(o.musim.map((m) => m.id)).toContain(sBuka);
    expect(o.musim.map((m) => m.id)).not.toContain(sTutup);
    expect(o.bawaan.unit_id).toBe(id.unit);
    expect(o.bawaan.siklus_id).toBe(sBuka);
    // Pengelola tanpa penjualan sendiri: musim cadangan = musim terbuka, satu-satunya lahan aktif.
    const og = await muatOpsiPenjualan(dengan(G, { izin_catat_penjualan: true }), HARI);
    expect(og.bawaan).toMatchObject({ unit_id: id.unit, siklus_id: sBuka });
  });

  it("Pengelola tanpa izin laba tidak melihat penjualan Pemodal; dengan izin laba melihat tetapi hanya-baca", async () => {
    expect(await A.ambilPenjualanTerlihat(operasionalSaja(), id.jual)).toBeNull();
    const gLaba = dengan(G, { ...A.SETELAN_CEPAT.termasuk_bagi_hasil, izin_catat_penjualan: true });
    const p = await A.ambilPenjualanTerlihat(gLaba, id.jual);
    expect(p?.id).toBe(id.jual);
    const ctx = await muatKonteksKunci(gLaba);
    expect(alasanBacaSajaPenjualan(gLaba, p!, ctx)).toBeTruthy();
    expect(alasanBacaSajaPenjualan(dengan(G, { ...A.SETELAN_CEPAT.termasuk_bagi_hasil, izin_catat_penjualan: false }), p!, ctx)).toMatch(/tidak bisa mencatat/);
    expect(alasanBacaSajaPenjualan(P, p!, ctx)).toBeNull();
  });

  it("saran pembeli di DTO formulir mengikuti aturan lihat penjualan (§6.0)", async () => {
    const s = await A.daftar(P, S.siklus);
    const sBuka = s.find((x) => x.status === "terbuka")!.id;
    await catatPenjualan(P, { tanggal: HARI, unit_id: id.unit, siklus_id: sBuka, berat_kg: "10", harga_per_kg: "5000", pembeli: "Pembeli Pemodal Rahasia" }, { hariIni: HARI });
    const gSaja = dengan(G, { ...A.SETELAN_CEPAT.operasional_saja, izin_catat_penjualan: true });
    await catatPenjualan(gSaja, { tanggal: HARI, unit_id: id.unit, siklus_id: sBuka, berat_kg: "5", harga_per_kg: "5000", pembeli: "Pembeli Sendiri" }, { hariIni: HARI });

    const oSaja = await muatOpsiPenjualan(gSaja, HARI);
    expect(oSaja.saranPembeli).toContain("Pembeli Sendiri");
    expect(oSaja.saranPembeli).not.toContain("Pembeli Pemodal Rahasia");
    expect(JSON.stringify(oSaja)).not.toContain("Pembeli Pemodal Rahasia");

    const oLaba = await muatOpsiPenjualan(dengan(G, { ...A.SETELAN_CEPAT.termasuk_bagi_hasil, izin_catat_penjualan: true }), HARI);
    expect(oLaba.saranPembeli).toContain("Pembeli Pemodal Rahasia");
  });
});
