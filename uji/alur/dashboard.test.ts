/**
 * Uji alur Dashboard Pemodal (rancangan Tahap 3 §7.4, slice D; keputusan kritik cocok S-9, W-3).
 *
 * 1. Oracle basis data = memori. Kebun acuan dengan seluruh riwayat ≤ HARI_INI_WORKBOOK dicatat lewat lapisan akses
 *    (`siapkanKebunAcuan` + `semaiRiwayat`), lalu `hitungUsaha` → `potongDashboard`. Pembandingnya `hitungInti` atas
 *    data acuan yang SAMA (andaian Sawala, rupiah dibulatkan; `acuanSampai`) → `potongDashboard`, `modul: null`.
 *    Yang dibandingkan hanya angka dan status (cocok S-9): kartu, sorotan {status, nilai, pendukung}, kontrol, dana,
 *    dana per minggu, arus, kebutuhan, anggaran (per nama kategori), musim, ringkasan. Id, href, `lengkapi` dan `entri`
 *    tidak dibandingkan (id basis data berbeda dengan id workbook; `m = {}` di kedua sisi). Toleransi 0,01.
 *    Terhadap ATURAN: status sorotan = 18.10, dan KA-6 = Dashboard E10 − Σ pembulatan rupiah baris dana operasional
 *    (ATURAN 19 no. 5; sel dibaca dari workbook, bukan angka tertulis).
 * 2. Entri baru (D-9, ux S-5): baris buatan Pengelola saja; "Tandai semua" mengirim id yang tampil; baris yang
 *    ditandai hari ini oleh akun ini tetap tampil dicoret; baris yang ditandai akun Pemodal lain atau pada hari lain
 *    tidak tampil; baris yang datang sesudah potret tetap belum diperiksa; batal centang per baris; kunci yang sama
 *    tidak menulis riwayat kedua; Pengelola ditolak. Server Action `aksiTandaiDiperiksa` butuh kuki sesi, jadi uji
 *    memanggil perintah di bawahnya (`tandaiDiperiksa`) dengan kunci kiriman, seperti uji Tahap 2.
 * 3. Kirim dana dari dashboard: KA-6 naik tepat sejumlah kiriman dan SR-2 berubah (jumlah dihitung dari laju × ambang).
 * 4. Ambang: menggeser `dana_perhatian_kali_laju` mengubah SR-2 di Dashboard dan `dana.hari_perhatian` di Hari ini.
 *
 * Workbook acuan dibaca saat uji (uji/excel/lokasi.ts): tanpa workbook uji GAGAL, kecuali SAWALA_LEWATI_ACUAN=1.
 * SAWALA_ALUR_KELUAR=<folder di luar repo> juga menulis basis data dan angka walkthrough Dashboard (§7.5 langkah 1-2)
 * untuk hariIni = tanggalWib().
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { AMBANG_BAWAAN, hitungInti, type Tanggal } from "@/inti/hitung";
import { tambahHari } from "@/inti/hitung/bantu";
import { catatBelanja } from "@/inti/catat/belanja/belanja";
import { kirimDana } from "@/inti/catat/dana/dana";
import { tandaiDiperiksa } from "@/inti/catat/periksa/periksa";
import { muatDashboard, penontonDari, potongDashboard, type DtoDashboard } from "@/inti/tampil/dashboard";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { tanggalWib } from "@/inti/waktu";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaAcuan, angkaAcuan } from "../excel/acuan";
import { acuanSampai, eksporDashboard, kunciUji, muatAcuan, pembulatanDo, semaiRiwayat, siapkanKebunAcuan, type Acuan, type KebunAcuan } from "../bantu/kebun-acuan";

const status = periksaAcuan();
const HARI = HARI_INI_WORKBOOK;
const TOLERANSI = 0.01;

/** ATURAN 18.10: status sorotan aturan Sawala pada data workbook. */
const STATUS_18_10 = {
  "SR-1": "ok",
  "SR-2": "perhatian",
  "SR-3": "ok",
  "SR-4": "perhatian",
  "SR-5": "perhatian",
  "SR-6": "perhatian",
  "SR-7": "perhatian",
  "SR-8": "ok",
  "SR-9": "perhatian",
  "SR-10": "ok",
} as const;

/** Proyeksi angka dan status DTO (kritik cocok S-9): tanpa id, href, kalimat bebas, `lengkapi`, dan `entri`. */
function angkaDashboard(d: DtoDashboard) {
  return {
    ringkasan: d.ringkasan,
    musim: { terbuka: d.musim.terbuka.map((m) => ({ nama: m.nama, tanggal_buka: m.tanggal_buka, hari_ke: m.hari_ke })), saldo_rugi_dibawa: d.musim.saldo_rugi_dibawa },
    dana: d.dana,
    kartu: Object.fromEntries(d.kartu.map((k) => [k.kode, k.nilai])),
    ubin_jatah: d.ubin.jatah,
    sorotan: Object.fromEntries(d.sorotan.map((s) => [s.kode, { status: s.status, nilai: s.nilai, pendukung: s.pendukung }])),
    kontrol: Object.fromEntries((d.kontrol ?? []).map((k) => [k.kode, { status: k.status, selisih: k.selisih }])),
    dana_minggu: d.dana_minggu,
    arus: d.arus,
    kebutuhan: d.kebutuhan && { perlu: d.kebutuhan.perlu, ada_rencana: d.kebutuhan.ada_rencana, ada_hutang: d.kebutuhan.ada_hutang, baris: Object.fromEntries(d.kebutuhan.baris.map((b) => [b.kode, b.nilai])) },
    anggaran: d.anggaran && {
      total: d.anggaran.total,
      total_melebihi: d.anggaran.total_melebihi,
      belum_diklasifikasi: d.anggaran.belum_diklasifikasi,
      pos_belum_diketahui: d.anggaran.pos_belum_diketahui,
      baris: Object.fromEntries(
        d.anggaran.baris.map((b) => [b.nama, { rencana: b.rencana, realisasi: b.realisasi, selisih: b.selisih, rasio: b.rasio, status: b.status, bertanda: b.bertanda }]),
      ),
    },
  };
}

/** Selisih rekursif: angka dengan toleransi, lainnya sama persis. */
function beda(a: unknown, b: unknown, jalur: string, keluar: string[]): void {
  if (typeof a === "number" && typeof b === "number") {
    if (!(Math.abs(a - b) <= TOLERANSI)) keluar.push(`${jalur}: basis data ${a}, acuan ${b}`);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) keluar.push(`${jalur}.length: basis data ${a.length}, acuan ${b.length}`);
    for (let i = 0; i < Math.min(a.length, b.length); i++) beda(a[i], b[i], `${jalur}[${i}]`, keluar);
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const kunci = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of kunci) beda((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${jalur}.${k}`, keluar);
    return;
  }
  if (a !== b) keluar.push(`${jalur}: basis data ${String(a)}, acuan ${String(b)}`);
}

describe("workbook acuan (uji alur dashboard)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("dashboard dari basis data = dashboard dari workbook; kirim dana dan ambang", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  let acuan: Acuan;
  let kebun: KebunAcuan;
  let dtoDb: DtoDashboard;
  let dtoRef: DtoDashboard;
  let e10 = 0;

  async function dtoPemodal(kx: A.Konteks): Promise<DtoDashboard> {
    const h = await A.hitungUsaha(kx, { hariIni: HARI });
    return potongDashboard(penontonDari(kx), h, HARI, {});
  }

  beforeAll(async () => {
    acuan = await muatAcuan(status.jalur);
    e10 = angkaAcuan(await bacaAcuan(status.jalur), "Dashboard", "E10");
    u = await dbUji();
    kebun = await siapkanKebunAcuan(u.db, acuan);
    await semaiRiwayat(kebun, acuan, tambahHari(HARI, 1));
    dtoDb = await dtoPemodal(kebun.kxPemodal);
    const data = acuanSampai(acuan, HARI);
    dtoRef = potongDashboard(penontonDari(kebun.kxPemodal), { data, inti: hitungInti(data, { hariIni: HARI, setia: false }), modul: null }, HARI, {});
  }, 600_000);

  afterAll(() => u?.tutup());

  it("oracle 1: angka dan status DTO dari basis data sama dengan DTO dari acuan (toleransi 0,01)", () => {
    const keluar: string[] = [];
    beda(angkaDashboard(dtoDb), angkaDashboard(dtoRef), "dto", keluar);
    expect(keluar, keluar.join("\n")).toEqual([]);
    // Proyeksi tidak kosong: perbandingan di atas benar-benar memeriksa sesuatu.
    expect(dtoDb.kartu).toHaveLength(8);
    expect(dtoDb.sorotan).toHaveLength(10);
    expect(dtoDb.kontrol).toHaveLength(10);
    expect(dtoDb.arus?.minggu.length).toBeGreaterThan(0);
    expect(dtoDb.dana_minggu.minggu.length).toBeGreaterThan(0);
  });

  it("oracle 2: status sorotan = ATURAN 18.10; KA-6 = Dashboard E10 − Σ pembulatan dana operasional", () => {
    expect(Object.fromEntries(dtoDb.sorotan.map((s) => [s.kode, s.status]))).toEqual(STATUS_18_10);
    expect(dtoDb.kontrol!.every((k) => k.status === "ok")).toBe(true);
    const ka6 = dtoDb.kartu.find((k) => k.kode === "KA-6")!.nilai;
    const bulat = pembulatanDo(acuan, HARI);
    console.log(`[alur dashboard] KA-6: Excel E10 ${e10} − pembulatan ${bulat} = ${e10 - bulat}; basis data ${ka6}`);
    expect(Math.abs(ka6 - (e10 - bulat))).toBeLessThanOrEqual(TOLERANSI);
    expect(dtoDb.dana.nilai).toBe(ka6);
  });

  it("kirim dana dari dashboard: KA-6 naik sejumlah kiriman dan SR-2 menjadi OK", async () => {
    const kx = kebun.kxPemodal;
    const h0 = await A.hitungUsaha(kx, { hariIni: HARI });
    const d0 = h0.inti.dana;
    expect(dtoDb.sorotan.find((s) => s.kode === "SR-2")!.status).toBe("perhatian");
    expect(d0.talangan).toBe(0);
    // Jumlah dari data: cukup untuk melewati ambang PERHATIAN (hari × laju), dibulatkan ke ribuan.
    const kurang = dtoDb.dana.hari_perhatian * d0.laju_per_hari - d0.sisa_kiriman;
    const jumlah = Math.ceil(Math.max(0, kurang) / 1000) * 1000 + 1000;
    const r = await kirimDana(kx, { tanggal: HARI, jumlah: String(jumlah), uraian: "Kiriman uji alur dashboard" }, { hariIni: HARI, kunci: kunciUji() });
    expect(r.ulang).toBe(false);
    const sesudah = await dtoPemodal(kx);
    const ka6 = (d: DtoDashboard) => d.kartu.find((k) => k.kode === "KA-6")!.nilai;
    expect(Math.abs(ka6(sesudah) - (ka6(dtoDb) + jumlah))).toBeLessThanOrEqual(TOLERANSI);
    expect(sesudah.sorotan.find((s) => s.kode === "SR-2")!.status).toBe("ok");
    expect(sesudah.dana.status).toBe("ok");
    expect(sesudah.ringkasan.perhatian).toBe(dtoDb.ringkasan.perhatian - 1);
  });

  it("ambang: dana_perhatian_kali_laju menggeser SR-2 di Dashboard dan hari_perhatian di Hari ini", async () => {
    const awal = await dtoPemodal(kebun.kxPemodal);
    expect(awal.sorotan.find((s) => s.kode === "SR-2")!.status).toBe("ok");
    const baru = Math.ceil(awal.dana.cukup_hari) + 1;
    expect(baru).toBeGreaterThan(AMBANG_BAWAAN.dana_perhatian_kali_laju);
    await A.ubahPengaturanUsaha(kebun.kxPemodal, { ambang_sorotan: JSON.stringify({ ...AMBANG_BAWAAN, dana_perhatian_kali_laju: baru }) });
    // Konteks memotret pengaturan saat dibuat: dibuat ulang sesudah simpan.
    const P = await A.konteksUsaha(u.db, kebun.pemodal, kebun.usaha);
    const G = await A.konteksUsaha(u.db, kebun.pengelola, kebun.usaha);
    const dash = await dtoPemodal(P);
    expect(dash.sorotan.find((s) => s.kode === "SR-2")!.status).toBe("perhatian");
    expect(dash.dana.hari_perhatian).toBe(baru);
    const hg = await A.hitungUsaha(G, { hariIni: HARI });
    const hariIni = potongHariIni(G, hg, HARI, await muatHariIni(G, HARI));
    expect(hariIni.dana.hari_perhatian).toBe(baru);
    expect(hariIni.dana.status).toBe("perhatian");
  });

  it.skipIf(!process.env.SAWALA_ALUR_KELUAR?.trim())(
    "ekspor walkthrough Dashboard (SAWALA_ALUR_KELUAR)",
    async () => {
      const berkas = await eksporDashboard(process.env.SAWALA_ALUR_KELUAR!.trim(), acuan, tanggalWib());
      console.log(`[alur dashboard] walkthrough ditulis: ${berkas.join(", ")}`);
      expect(berkas).toHaveLength(3);
    },
    600_000,
  );
});

describe("panel Entri baru dari Pengelola (D-9, ux S-5)", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  /** Jam dinding: `diperiksa_pada` ditulis dengan waktu nyata, jadi hari panel = hari WIB nyata. */
  const hari: Tanggal = tanggalWib();
  let sub: string;

  async function panel(kx: A.Konteks, hariIni: Tanggal = hari) {
    const h = await A.hitungUsaha(kx, { hariIni });
    return potongDashboard(penontonDari(kx), h, hariIni, await muatDashboard(kx, hariIni));
  }
  const belanja = async (kx: A.Konteks, jumlah: number, tambahan: Record<string, unknown> = {}) =>
    (await catatBelanja(kx, { tanggal: hari, lingkup_unit: "umum", status: "lunas", sub_kategori_id: sub, jumlah: String(jumlah), ...tambahan }, { hariIni: hari, kunci: kunciUji() })).id;
  const banyakRiwayat = async (id: string) => (await u.db.select().from(S.riwayat).where(eq(S.riwayat.baris_id, id))).length;

  beforeAll(async () => {
    u = await dbUji();
    k = await siapkanKebunKosong(u.db);
    const kat = (await A.buat(k.kxPemodal, "atur_usaha", S.kategori, { nama: "Saprodi", peran: "saprodi" } as never)) as { id: string };
    sub = ((await A.buat(k.kxPemodal, "atur_usaha", S.sub_kategori, { nama: "Pupuk", kategori_id: kat.id, jenis: "biaya_usahatani" } as never)) as { id: string }).id;
  });
  afterAll(() => u?.tutup());

  it("tandai semua, potret, hari lain, Pemodal lain, batal centang, kunci ulang, Pengelola ditolak", async () => {
    const P = k.kxPemodal;
    const G = k.kxPengelola;
    const g1 = await belanja(G, 11_000);
    const g2 = await belanja(G, 22_000);
    const p1 = await belanja(P, 33_000, { sumber_dana: "kas_pemodal" });

    // Dua baris Pengelola, terbaru dulu; baris Pemodal tidak pernah masuk panel.
    let d = await panel(P);
    expect(d.entri!.baris.map((b) => b.id)).toEqual([g2, g1]);
    expect(d.entri!.baris.every((b) => !b.diperiksa)).toBe(true);
    expect(d.entri!.banyak).toBe(2);
    expect(d.ubin.belum_diperiksa!.banyak).toBe(2);
    expect(JSON.stringify(d.entri)).not.toContain(p1);
    const potret = d.entri!.baris.filter((b) => !b.diperiksa).map((b) => b.id);

    // "Tandai semua": satu kiriman dengan id yang tampil.
    const kunci = kunciUji();
    const r = await tandaiDiperiksa(P, potret, true, { kunci });
    expect(r).toMatchObject({ berubah: 2, ulang: false });
    d = await panel(P);
    expect(d.entri!.baris.map((b) => [b.id, b.diperiksa])).toEqual([
      [g2, true],
      [g1, true],
    ]);
    expect(d.entri!.banyak).toBe(0);
    expect(d.ubin.belum_diperiksa!.banyak).toBe(0);

    // Ditandai pada hari lain: tidak tampil lagi (dilihat besok).
    const besok = await panel(P, tambahHari(hari, 1));
    expect(besok.entri!.baris).toEqual([]);
    expect(besok.entri!.banyak).toBe(0);

    // Kunci yang sama dikirim ulang: tidak ada riwayat kedua.
    const riwayatG1 = await banyakRiwayat(g1);
    expect((await tandaiDiperiksa(P, potret, true, { kunci })).ulang).toBe(true);
    expect(await banyakRiwayat(g1)).toBe(riwayatG1);

    // Baris yang datang sesudah potret tetap belum diperiksa walau "Tandai semua" potret lama dikirim lagi.
    const g3 = await belanja(G, 44_000);
    expect(await tandaiDiperiksa(P, potret, true, { kunci: kunciUji() })).toMatchObject({ berubah: 0, tetap: 2 });
    d = await panel(P);
    expect(d.entri!.baris.map((b) => [b.id, b.diperiksa])).toEqual([
      [g3, false],
      [g2, true],
      [g1, true],
    ]);
    expect(d.entri!.banyak).toBe(1);

    // Ditandai akun Pemodal lain: tidak tampil di panel Pemodal ini (tanda bukan miliknya), juga tidak dihitung.
    const und = await A.buatUndanganAnggota(P, { peran: "pemodal", nama_usulan: "Pemodal Kedua" });
    const sesi = await A.terimaUndanganAkunBaru(u.db, und.token, { nama: "Pemodal Kedua", pengenal: "pemodal.kedua@contoh.test", sandi: "sandi-rahasia-8" });
    const kedua = (await A.penggunaDariToken(u.db, sesi.token))!;
    const P2 = await A.konteksUsaha(u.db, kedua, k.usaha);
    await tandaiDiperiksa(P2, [g3], true, { kunci: kunciUji() });
    d = await panel(P);
    expect(d.entri!.baris.map((b) => b.id)).toEqual([g2, g1]);
    expect(d.entri!.banyak).toBe(0);
    // Pemodal kedua melihat g3 (miliknya) dan tidak melihat g1/g2 (ditandai akun pertama).
    expect((await panel(P2)).entri!.baris.map((b) => b.id)).toEqual([g3]);

    // Batal centang satu baris: hanya baris itu.
    await tandaiDiperiksa(P, [g1], false, { kunci: kunciUji() });
    d = await panel(P);
    expect(d.entri!.baris.map((b) => [b.id, b.diperiksa])).toEqual([
      [g2, true],
      [g1, false],
    ]);
    expect(d.entri!.banyak).toBe(1);
    expect(d.ubin.belum_diperiksa!.banyak).toBe(1);

    // Pengelola tidak boleh menandai.
    await expect(tandaiDiperiksa(G, [g1], true, { kunci: kunciUji() })).rejects.toBeInstanceOf(A.AksesDitolak);
  });
});

describe("panel Entri baru: baris belum diperiksa didahulukan, catatan susulan ikut (temuan tinjauan)", () => {
  let u: Awaited<ReturnType<typeof dbUji>>;
  let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  const hari: Tanggal = tanggalWib();
  let sub: string;

  async function panel(kx: A.Konteks) {
    const h = await A.hitungUsaha(kx, { hariIni: hari });
    return potongDashboard(penontonDari(kx), h, hari, await muatDashboard(kx, hari));
  }
  const belanja = async (kx: A.Konteks, jumlah: number, tanggal: Tanggal = hari) =>
    (await catatBelanja(kx, { tanggal, lingkup_unit: "umum", status: "lunas", sub_kategori_id: sub, jumlah: String(jumlah) }, { hariIni: hari, kunci: kunciUji() })).id;

  beforeAll(async () => {
    u = await dbUji();
    k = await siapkanKebunKosong(u.db);
    const kat = (await A.buat(k.kxPemodal, "atur_usaha", S.kategori, { nama: "Saprodi", peran: "saprodi" } as never)) as { id: string };
    sub = ((await A.buat(k.kxPemodal, "atur_usaha", S.sub_kategori, { nama: "Pupuk", kategori_id: kat.id, jenis: "biaya_usahatani" } as never)) as { id: string }).id;
  });
  afterAll(() => u?.tutup());

  it("8 entri, tandai 5 yang tampil: 3 sisanya tampil dengan tombol Tandai semua; tandai 3 → semua diperiksa", async () => {
    const P = k.kxPemodal;
    const G = k.kxPengelola;
    const semua: string[] = [];
    for (let i = 1; i <= 8; i++) semua.push(await belanja(G, i * 1000));

    let d = await panel(P);
    expect(d.entri!.baris).toHaveLength(5);
    expect(d.entri!.banyak).toBe(8);
    const tampil1 = d.entri!.baris.map((b) => b.id);
    expect(tampil1.every((id) => semua.includes(id))).toBe(true);
    expect((await tandaiDiperiksa(P, tampil1, true, { kunci: kunciUji() })).berubah).toBe(5);

    // Tiga baris belum diperiksa yang lebih lama tidak tergusur oleh lima baris yang baru dicentang.
    d = await panel(P);
    const sisa = semua.filter((id) => !tampil1.includes(id));
    expect(sisa).toHaveLength(3);
    const belumTampil = d.entri!.baris.filter((b) => !b.diperiksa).map((b) => b.id);
    expect(new Set(belumTampil)).toEqual(new Set(sisa));
    expect(d.entri!.baris).toHaveLength(5);
    expect(d.entri!.baris.filter((b) => b.diperiksa)).toHaveLength(2);
    expect(d.entri!.banyak).toBe(3);

    // Tandai sisanya: panel menampilkan baris yang hari ini dicentang, dan hitungan menjadi 0.
    expect((await tandaiDiperiksa(P, belumTampil, true, { kunci: kunciUji() })).berubah).toBe(3);
    d = await panel(P);
    expect(d.entri!.banyak).toBe(0);
    expect(d.entri!.baris).toHaveLength(5);
    expect(d.entri!.baris.every((b) => b.diperiksa)).toBe(true);
  });

  it("catatan susulan bertanggal lama yang baru dicatat ikut tampil", async () => {
    const P = k.kxPemodal;
    const G = k.kxPengelola;
    for (let i = 1; i <= 6; i++) await belanja(G, i * 2000);
    const susulan = await belanja(G, 99_000, tambahHari(hari, -60));
    const d = await panel(P);
    expect(d.entri!.baris.filter((b) => !b.diperiksa).map((b) => b.id)).toContain(susulan);
  });
});
