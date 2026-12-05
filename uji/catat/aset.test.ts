/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Buku › Aset (slice B; rancangan Tahap 4 §4.4, §8.3 baris B, D-20; keputusan kritik: bocor W-1, S-2, S-3, S-6, S-7;
 * akuntansi S-1, S-7 no. 4, W-1 no. 6; ux W-5).
 *
 * - Perintah: buat (+ tautkan dalam satu kiriman), ubah, tautkan/lepas, hapus; Tindakan `atur_usaha` di baris pertama;
 *   kunci musim; peran Alat/Infrastruktur; idempotensi per jenis kiriman; isolasi kebun.
 * - Peringatan W-SUSUT (akuntansi S-1) dan neraca: NR-2.5 dan NR-5.5 bergeser tepat sebesar Δ AS-4, BH-2 tersimpan tetap.
 * - Proyektor `potongAset` + pemuat `muatAset`: gerbang N, baris Kas Pemodal tersembunyi tanpa T, `transaksi_lain`/href
 *   menurut T, bagian Pemodal, `{}` untuk penonton tanpa N.
 * - Kecocokan keluarga AS (Neraca D37:G44) lewat DTO, dipindah dari P ke B (akuntansi W-1 no. 6): workbook dibaca saat
 *   uji berjalan; tidak ada angka kebun yang disalin selain yang ada di ATURAN 18.5.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { eq, isNotNull } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { hitungInti, tulisAngkaTutupBuku } from "@/inti/hitung";
import { buatAset, ubahAset, tautkanAset, hapusAset, PESAN_ASET_TERTAUT, PESAN_ASET_TIDAK_ADA } from "@/inti/catat/aset/aset";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { catatBelanja, ubahBelanja } from "@/inti/catat/belanja/belanja";
import { potongAset, type MasukanAset } from "@/inti/tampil/laporan/aset";
import { KUNCI_DTO_ASET, KUNCI_RINGKAS_ASET, KUNCI_BARIS_ASET } from "@/inti/tampil/laporan/aset-jenis";
import { penontonDari, type Penonton } from "@/inti/tampil/dashboard/jenis";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun, ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { uraiPeta, samaDenganAcuan, type SelPeta } from "../excel/peta-sel";
import { KOSONG, type NilaiSel } from "../excel/buku";

vi.mock("server-only", () => ({}));
const { muatAset } = await import("@/inti/tampil/laporan/aset-muat");

const HARI = "2027-02-01";
const TUTUP = "2027-01-15";
let urut = 0;
const kunci = () => (++urut).toString(16).padStart(32, "0");
const opsi = (k?: string) => ({ hariIni: HARI, kunci: k ?? kunci() });

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nomor = 0;

const dengan = (kx: A.Konteks, sakelar: Record<string, boolean>) => ({ ...kx, pengaturan: { ...kx.pengaturan, ...sakelar } }) as A.Konteks;
const sakelarTLN = (T: boolean, L: boolean, N: boolean) => ({ lihat_semua_transaksi: T, lihat_laba_bagi_hasil: L, lihat_neraca_anggaran: N });
/** Pengelola dengan SEMUA sakelar/izin boolean menyala (bocor W-1). */
const pengelolaPenuh = () =>
  dengan(G, Object.fromEntries(Object.entries(G.pengaturan as Record<string, unknown>).filter(([, v]) => typeof v === "boolean").map(([kk]) => [kk, true])));

/** Transaksi lewat lapisan akses (nomor bukti uji sendiri). Bawaan: Alat, Kas Pemodal, Pemodal. */
async function tx(lain: Record<string, unknown> = {}, kx: A.Konteks = P, tindakan: A.Tindakan = "atur_usaha"): Promise<string> {
  const b = await A.buat(kx, tindakan, S.transaksi, {
    tanggal: "2026-10-01",
    no_bukti: `UJI-${++nomor}`,
    sub_kategori_id: id.subAlat,
    jumlah: 600_000,
    sumber_dana: "kas_pemodal",
    lingkup_unit: "umum",
    ...lain,
  } as any);
  return b.id;
}

const baris = async (tid: string) => (await A.ambil(P, S.transaksi, tid))!;
const banyakAset = async () => (await A.daftar(P, S.aset)).length;
const banyakTertaut = async () => (await A.daftar(P, S.transaksi, { saring: isNotNull(S.transaksi.aset_id) })).length;
const banyakRiwayat = async () => (await A.riwayatUsaha(P, { batas: 100_000 })).length;
const hitung = () => A.hitungUsaha(P, { hariIni: HARI });

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any, kx: A.Konteks = P) => ((await A.buat(kx, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katAlat = await b(S.kategori, { nama: "Alat", peran: "alat" });
  id.subAlat = await b(S.sub_kategori, { nama: "Alat Kerja", kategori_id: id.katAlat, jenis: "investasi" });
  id.katInfra = await b(S.kategori, { nama: "Infrastruktur", peran: "infrastruktur" });
  id.subInfra = await b(S.sub_kategori, { nama: "Sumur", kategori_id: id.katInfra, jenis: "investasi" });
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-09-01", akhir: "2027-08-31" });
  // Musim ditutup (status + tutup buku berlaku) dan musim terbuka.
  id.sTutup = await b(S.siklus, { nama: "M1", tahun_usaha_id: id.th, jenis: "produksi", status: "ditutup", tanggal_buka: "2026-09-01", tanggal_tutup: TUTUP });
  await b(S.tutup_buku, { siklus_id: id.sTutup, tanggal_tutup: TUTUP, angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  id.sBuka = await b(S.siklus, { nama: "M2", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2027-01-16" });

  // Kebun B: aset dan transaksi alat milik kebun lain.
  const katB = await b(S.kategori, { nama: "Alat", peran: "alat" }, d.kxB);
  const subB = await b(S.sub_kategori, { nama: "Alat B", kategori_id: katB, jenis: "investasi" }, d.kxB);
  id.asetB = await b(S.aset, { nama: "Aset B" }, d.kxB);
  id.txB = await b(S.transaksi, { tanggal: "2026-10-01", no_bukti: "B-1", sub_kategori_id: subB, jumlah: 5_000, sumber_dana: "kas_pemodal", lingkup_unit: "umum" }, d.kxB);
});
afterAll(() => u?.tutup());

// ---------------------------------------------------------------------------
// Perintah
// ---------------------------------------------------------------------------

describe("buatAset", () => {
  it("membuat aset dan menautkan transaksi dalam SATU kiriman; kirim ulang → satu aset, tautan sama (bocor S-6)", async () => {
    const t1 = await tx({ tanggal: "2027-01-20" });
    const t2 = await tx({ tanggal: "2027-01-21", sub_kategori_id: id.subInfra });
    const kk = kunci();
    const sebelum = await banyakAset();
    const h = await buatAset(P, { nama: "Pompa air", umur_tahun: "2,5", catatan: "Garansi 1 tahun", transaksi_ids: [t1, t2, t1] }, opsi(kk));
    expect(h.ulang).toBe(false);
    const a = (await A.ambil(P, S.aset, h.id))!;
    expect(a).toMatchObject({ nama: "Pompa air", umur_tahun: 2.5, catatan: "Garansi 1 tahun" });
    expect((await baris(t1)).aset_id).toBe(h.id);
    expect((await baris(t2)).aset_id).toBe(h.id);
    // Hanya aset_id yang ditulis: kolom lain baris tidak berubah.
    expect((await baris(t1)).jumlah).toBe(600_000);

    const lagi = await buatAset(P, { nama: "Pompa air", umur_tahun: "2,5", catatan: null, transaksi_ids: [t1, t2] }, opsi(kk));
    expect(lagi).toMatchObject({ id: h.id, ulang: true, peringatan: [] });
    expect(await banyakAset()).toBe(sebelum + 1);
    // Kunci yang sama untuk perintah lain (jenis lain) ditolak.
    await expect(tautkanAset(P, { aset_id: null, transaksi_ids: [t1] }, opsi(kk))).rejects.toThrow(/sudah dipakai untuk catatan lain/);
    expect((await baris(t1)).aset_id).toBe(h.id);
    id.asetPompa = h.id;
  });

  it("validasi: nama wajib; umur 0, negatif, atau > 100 ditolak; umur kosong boleh", async () => {
    await expect(buatAset(P, { nama: "", umur_tahun: "1" }, opsi())).rejects.toThrow(/Nama aset wajib/);
    await expect(buatAset(P, { nama: "X", umur_tahun: "0" }, opsi())).rejects.toThrow(/Umur pakai harus lebih dari 0/);
    await expect(buatAset(P, { nama: "X", umur_tahun: "-1" }, opsi())).rejects.toThrow(A.GalatData);
    await expect(buatAset(P, { nama: "X", umur_tahun: "101" }, opsi())).rejects.toThrow(/Umur pakai terlalu besar/);
    await expect(buatAset(P, { nama: "X", lain: 1 } as any, opsi())).rejects.toThrow(A.GalatData);
    const h = await buatAset(P, { nama: "Terpal", umur_tahun: "" }, opsi());
    expect((await A.ambil(P, S.aset, h.id))!.umur_tahun).toBeNull();
    id.asetTerpal = h.id;
  });

  it("transaksi yang gagal ditautkan membatalkan seluruh kiriman (aset tidak tertinggal)", async () => {
    const pupuk = await tx({ sub_kategori_id: id.subPupuk });
    const alat = await tx();
    const sebelum = await banyakAset();
    await expect(buatAset(P, { nama: "Salah", transaksi_ids: [alat, pupuk] }, opsi())).rejects.toThrow(/Alat atau Infrastruktur/);
    expect(await banyakAset()).toBe(sebelum);
    expect((await baris(alat)).aset_id).toBeNull();
  });
});

describe("tautkanAset", () => {
  it("menautkan dan melepas; baris yang sudah dalam keadaan tujuan dilewati tanpa riwayat", async () => {
    const t = await tx({ tanggal: "2027-01-25" });
    const h = await tautkanAset(P, { aset_id: id.asetTerpal, transaksi_ids: [t] }, opsi());
    expect(h).toMatchObject({ aset_id: id.asetTerpal, berubah: 1, tetap: 0, ulang: false });
    const r0 = await banyakRiwayat();
    const lagi = await tautkanAset(P, { aset_id: id.asetTerpal, transaksi_ids: [t] }, opsi());
    expect(lagi).toMatchObject({ berubah: 0, tetap: 1 });
    expect(await banyakRiwayat()).toBe(r0);
    const lepas = await tautkanAset(P, { aset_id: "", transaksi_ids: t }, opsi());
    expect(lepas).toMatchObject({ aset_id: null, berubah: 1 });
    expect((await baris(t)).aset_id).toBeNull();
  });

  it("transaksi berperan lain ditolak; aset kebun lain atau terhapus ditolak; daftar kosong ditolak", async () => {
    const pupuk = await tx({ sub_kategori_id: id.subPupuk });
    await expect(tautkanAset(P, { aset_id: id.asetTerpal, transaksi_ids: [pupuk] }, opsi())).rejects.toThrow(/Alat atau Infrastruktur/);
    const t = await tx();
    await expect(tautkanAset(P, { aset_id: id.asetB, transaksi_ids: [t] }, opsi())).rejects.toThrow(PESAN_ASET_TIDAK_ADA);
    await expect(tautkanAset(P, { aset_id: id.asetTerpal, transaksi_ids: [] }, opsi())).rejects.toThrow(/Pilih transaksi/);
    const ids = Array.from({ length: 501 }, (_, i) => `x${i}`);
    await expect(tautkanAset(P, { aset_id: id.asetTerpal, transaksi_ids: ids }, opsi())).rejects.toThrow(/Paling banyak 500/);
  });

  it("transaksi kebun lain → TidakDitemukan, tanpa tulisan", async () => {
    const t = await tx();
    await expect(tautkanAset(P, { aset_id: id.asetTerpal, transaksi_ids: [t, id.txB] }, opsi())).rejects.toThrow(A.TidakDitemukan);
    expect((await baris(t)).aset_id).toBeNull();
    expect((await A.ambil(d.kxB, S.transaksi, id.txB))!.aset_id).toBeNull();
  });

  it("baris di musim yang sudah ditutup terkunci (menautkan dan melepas), termasuk bagi Pemodal (D-20)", async () => {
    const kunciTutup = await tx({ siklus_id: id.sTutup, tanggal: "2026-10-05" });
    await expect(tautkanAset(P, { aset_id: id.asetTerpal, transaksi_ids: [kunciTutup] }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
    // Baris yang sudah tertaut sebelum tutup: melepasnya juga ditolak. (Ditulis langsung, seolah ditautkan sebelum tutup.)
    const lama = await tx({ siklus_id: id.sBuka, tanggal: "2027-01-20" });
    await A.ubah(P, "atur_usaha", S.transaksi, lama, { aset_id: id.asetTerpal });
    await A.ubah(P, "atur_usaha", S.siklus, id.sBuka, { status: "ditutup" });
    try {
      await expect(tautkanAset(P, { aset_id: null, transaksi_ids: [lama] }, opsi())).rejects.toThrow(PESAN_TERKUNCI);
      expect((await baris(lama)).aset_id).toBe(id.asetTerpal);
    } finally {
      await A.ubah(P, "atur_usaha", S.siklus, id.sBuka, { status: "terbuka" });
      await A.ubah(P, "atur_usaha", S.transaksi, lama, { aset_id: null });
    }
  });
});

describe("ubahAset", () => {
  it("isi yang sama tidak menulis riwayat; kolom yang tidak dikirim tetap", async () => {
    const r0 = await banyakRiwayat();
    await ubahAset(P, { id: id.asetPompa }, opsi());
    expect(await banyakRiwayat()).toBe(r0);
    await ubahAset(P, { id: id.asetPompa, nama: "Pompa air 3 inci" }, opsi());
    expect((await A.ambil(P, S.aset, id.asetPompa))!).toMatchObject({ nama: "Pompa air 3 inci", umur_tahun: 2.5, catatan: "Garansi 1 tahun" });
    await ubahAset(P, { id: id.asetPompa, catatan: "" }, opsi());
    expect((await A.ambil(P, S.aset, id.asetPompa))!.catatan).toBeNull();
    await expect(ubahAset(P, { id: id.asetPompa, umur_tahun: "0" }, opsi())).rejects.toThrow(/lebih dari 0/);
    await expect(ubahAset(P, { id: id.asetB, nama: "Curi" }, opsi())).rejects.toThrow(A.TidakDitemukan);
    expect((await A.ambil(d.kxB, S.aset, id.asetB))!.nama).toBe("Aset B");
  });

  it("kirim ulang dengan kunci yang sama: ulang, tanpa tulisan kedua", async () => {
    const kk = kunci();
    await ubahAset(P, { id: id.asetPompa, nama: "Pompa A" }, opsi(kk));
    const lagi = await ubahAset(P, { id: id.asetPompa, nama: "Pompa B" }, opsi(kk));
    expect(lagi.ulang).toBe(true);
    expect((await A.ambil(P, S.aset, id.asetPompa))!.nama).toBe("Pompa A");
  });
});

describe("ubahAset: umur yang hanya dibulatkan lembar Ubah (4 desimal) tidak menulis ulang umur", () => {
  it("umur 0,666666666666; Simpan '0,6667' dengan catatan baru: umur mentah tetap, riwayat hanya catatan; '0,7' tetap mengubah", async () => {
    const a = await buatAset(P, { nama: "Sprayer bulat", umur_tahun: "0,666666666666" }, opsi());
    const lama = (await A.ambil(P, S.aset, a.id))!.umur_tahun!;
    expect(lama).toBeCloseTo(2 / 3, 10);

    // Isian lembar Ubah: umur = formatAngka(umur, 4) = "0,6667".
    const r = await ubahAset(P, { id: a.id, nama: "Sprayer bulat", umur_tahun: "0,6667", catatan: "Hanya catatan" }, opsi());
    const baru = (await A.ambil(P, S.aset, a.id))!;
    expect(baru.umur_tahun).toBe(lama);
    expect(baru.catatan).toBe("Hanya catatan");
    expect(r.peringatan).toEqual([]);
    // Tanpa perubahan lain: kiriman yang sama persis tidak menulis riwayat baru.
    const rw = (await A.riwayatUsaha(P, { tabel: "aset", baris_id: a.id })).length;
    await ubahAset(P, { id: a.id, umur_tahun: "0,6667", catatan: "Hanya catatan" }, opsi());
    expect((await A.riwayatUsaha(P, { tabel: "aset", baris_id: a.id })).length).toBe(rw);

    // Perubahan nyata tetap ditulis.
    await ubahAset(P, { id: a.id, umur_tahun: "0,7" }, opsi());
    expect((await A.ambil(P, S.aset, a.id))!.umur_tahun).toBe(0.7);
    await hapusAset(P, { id: a.id }, { kunci: kunci() });
  });
});

describe("peringatan W-SUSUT dan neraca (akuntansi S-1, S-7 no. 4)", () => {
  it("menautkan alat bertanggal sebelum tutup: AS-4 naik, NR-2.5 dan NR-5.5 bergeser tepat Δ, BH-2 tersimpan tetap", async () => {
    const a = await buatAset(P, { nama: "Traktor tangan", umur_tahun: "2" }, opsi());
    const t = await tx({ tanggal: "2026-10-10", jumlah: 1_200_000 });
    const h0 = await hitung();
    const r = await tautkanAset(P, { aset_id: a.id, transaksi_ids: [t] }, opsi());
    const h1 = await hitung();
    // AS-2 = 1.200.000 ÷ (2 × 3) = 200.000; satu musim ditutup sesudah perolehan.
    const beda = h1.inti.aset.akumulasi - h0.inti.aset.akumulasi;
    expect(beda).toBeCloseTo(200_000, 6);
    expect(r.peringatan.map((p) => p.kode)).toEqual(["W-SUSUT"]);
    expect(r.peringatan[0].pesan).toContain("Rp 200.000");
    expect(r.peringatan[0].pesan).not.toMatch(/-Rp|−Rp/);
    expect(h1.inti.neraca.akumulasi_penyusutan - h0.inti.neraca.akumulasi_penyusutan).toBeCloseTo(-beda, 6);
    expect(h1.inti.neraca.beban_umum_dan_penyusutan - h0.inti.neraca.beban_umum_dan_penyusutan).toBeCloseTo(-beda, 6);
    expect(h1.inti.neraca.total_aset - h0.inti.neraca.total_aset).toBeCloseTo(-beda, 6);
    expect(h1.inti.neraca.selisih).toBeCloseTo(h0.inti.neraca.selisih, 6);
    expect(h1.inti.neraca.status).toBe(h0.inti.neraca.status);
    expect(h1.inti.bagi_hasil.total_ditutup.penyusutan).toBe(h0.inti.bagi_hasil.total_ditutup.penyusutan);

    // Ubah umur 2 → 1: AS-2 400.000, Δ AS-4 = +200.000 lagi.
    const u1 = await ubahAset(P, { id: a.id, umur_tahun: "1" }, opsi());
    const h2 = await hitung();
    expect(h2.inti.aset.akumulasi - h1.inti.aset.akumulasi).toBeCloseTo(200_000, 6);
    expect(u1.peringatan.map((p) => p.kode)).toEqual(["W-SUSUT"]);
    expect(h2.inti.neraca.akumulasi_penyusutan - h1.inti.neraca.akumulasi_penyusutan).toBeCloseTo(-200_000, 6);
    expect(h2.inti.neraca.beban_umum_dan_penyusutan - h1.inti.neraca.beban_umum_dan_penyusutan).toBeCloseTo(-200_000, 6);
    expect(h2.inti.neraca.selisih).toBeCloseTo(h0.inti.neraca.selisih, 6);
    expect(h2.inti.bagi_hasil.total_ditutup.penyusutan).toBe(h0.inti.bagi_hasil.total_ditutup.penyusutan);
    // Angka tutup buku tersimpan tidak tersentuh.
    const [tb] = await A.daftar(P, S.tutup_buku, { saring: eq(S.tutup_buku.siklus_id, id.sTutup) });
    expect(tb.angka).toBe(tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL));

    // Melepas: AS-4 kembali, peringatan bertanda minus.
    const l = await tautkanAset(P, { aset_id: null, transaksi_ids: [t] }, opsi());
    expect(l.peringatan[0]?.pesan).toContain("−Rp 400.000");
    const h3 = await hitung();
    expect(h3.inti.aset.akumulasi).toBeCloseTo(h0.inti.aset.akumulasi, 6);
    expect(h3.inti.neraca.selisih).toBeCloseTo(h0.inti.neraca.selisih, 6);
    await A.hapus(P, "atur_usaha", S.transaksi, t);
    id.asetTraktor = a.id;
  });

  it("perubahan yang tidak menggeser AS-4 (perolehan sesudah tutup, nama saja) tanpa peringatan", async () => {
    const t = await tx({ tanggal: "2027-01-20" });
    const r = await tautkanAset(P, { aset_id: id.asetTraktor, transaksi_ids: [t] }, opsi());
    expect(r.peringatan).toEqual([]);
    const n = await ubahAset(P, { id: id.asetTraktor, nama: "Traktor" }, opsi());
    expect(n.peringatan).toEqual([]);
    const um = await ubahAset(P, { id: id.asetTraktor, umur_tahun: "3" }, opsi());
    expect(um.peringatan).toEqual([]);
    await tautkanAset(P, { aset_id: null, transaksi_ids: [t] }, opsi());
  });
});

describe("hapusAset", () => {
  it("ditolak selama ada transaksi tertaut; sesudah dilepas boleh; kirim ulang idempoten; riwayat tercatat", async () => {
    const t = await tx();
    const a = await buatAset(P, { nama: "Hapus saya", transaksi_ids: [t] }, opsi());
    await expect(hapusAset(P, { id: a.id }, { kunci: kunci() })).rejects.toThrow(PESAN_ASET_TERTAUT);
    await tautkanAset(P, { aset_id: null, transaksi_ids: [t] }, opsi());
    const kk = kunci();
    const h = await hapusAset(P, { id: a.id }, { kunci: kk });
    expect(h).toEqual({ id: a.id, ulang: false });
    expect(await A.ambil(P, S.aset, a.id)).toBeNull();
    expect(await hapusAset(P, { id: a.id }, { kunci: kk })).toEqual({ id: a.id, ulang: true });
    await expect(hapusAset(P, { id: a.id }, { kunci: kunci() })).rejects.toThrow(A.TidakDitemukan);
    const rw = await A.riwayatUsaha(P, { tabel: "aset", baris_id: a.id });
    expect(rw.map((r: any) => r.aksi).sort()).toEqual(["buat", "hapus"]);
  });

  it("aset kebun lain → TidakDitemukan", async () => {
    await expect(hapusAset(P, { id: id.asetB }, { kunci: kunci() })).rejects.toThrow(A.TidakDitemukan);
    expect(await A.ambil(d.kxB, S.aset, id.asetB)).not.toBeNull();
  });
});

describe("batas peran (bocor W-1): Pengelola dengan semua sakelar dan izin", () => {
  it("setiap perintah → AksesDitolak sebelum isian dibaca; pesan tanpa angka; tanpa tulisan", async () => {
    const G2 = pengelolaPenuh();
    const kunciTutup = await tx({ siklus_id: id.sTutup, tanggal: "2026-10-06" });
    const pupuk = await tx({ sub_kategori_id: id.subPupuk });
    const [a0, t0, r0] = [await banyakAset(), await banyakTertaut(), await banyakRiwayat()];
    const coba: (() => Promise<unknown>)[] = [
      () => buatAset(G2, { nama: "X", umur_tahun: "0", transaksi_ids: [kunciTutup] }, opsi()),
      () => buatAset(G2, { nama: "X", umur_tahun: "2" }, opsi()),
      () => ubahAset(G2, { id: id.asetPompa, umur_tahun: "0" }, opsi()),
      () => ubahAset(G2, { id: id.asetPompa, nama: "Y" }, opsi()),
      () => tautkanAset(G2, { aset_id: id.asetPompa, transaksi_ids: [kunciTutup, pupuk] }, opsi()),
      () => tautkanAset(G2, { aset_id: null, transaksi_ids: [] }, opsi()),
      () => hapusAset(G2, { id: id.asetPompa }, { kunci: kunci() }),
    ];
    for (const f of coba) {
      const e = await f().then(
        () => null,
        (x) => x,
      );
      expect(e).toBeInstanceOf(A.AksesDitolak);
      expect((e as Error).message).not.toMatch(/\d/);
    }
    expect([await banyakAset(), await banyakTertaut(), await banyakRiwayat()]).toEqual([a0, t0, r0]);
  });
});

// ---------------------------------------------------------------------------
// Proyektor dan pemuat
// ---------------------------------------------------------------------------

describe("potongAset + muatAset (gerbang, bocor S-2/S-3)", () => {
  const PENANDA_URAIAN = "Penanda-uraian-kas-pemodal";
  const PENANDA_CATATAN = "Penanda-catatan-aset";

  beforeAll(async () => {
    // Aset bertaut tiga baris: Kas Pemodal (Pemodal), dana operasional (Pemodal), dana operasional (Pengelola sendiri).
    const kas = await tx({ uraian: PENANDA_URAIAN, jumlah: 900_000, tanggal: "2026-11-01" });
    const doP = await tx({ uraian: "Selang DO", jumlah: 100_000, sumber_dana: "dana_operasional", tanggal: "2026-11-02" });
    const doG = await tx({ uraian: "Paku sendiri", jumlah: 50_000, sumber_dana: "dana_operasional", tanggal: "2026-11-03" }, G, "catat_belanja_dana_operasional");
    const a = await buatAset(P, { nama: "Gudang", umur_tahun: "1", catatan: PENANDA_CATATAN, transaksi_ids: [kas, doP, doG] }, opsi());
    id.asetGudang = a.id;
    id.kas = kas;
    id.doP = doP;
    id.doG = doG;
  });

  async function dto(kx: A.Konteks) {
    const h = await A.hitungUsaha(kx, { hariIni: HARI });
    const m = await muatAset(kx);
    return { m, t: potongAset(penontonDari(kx), h, m) };
  }

  it("Pemodal: kunci DTO tetap, angka dari mesin, bagian Pemodal terisi", async () => {
    const h = await hitung();
    const { t } = await dto(P);
    expect(t).not.toBeNull();
    expect(Object.keys(t!).sort()).toEqual([...KUNCI_DTO_ASET].sort());
    expect(Object.keys(t!.ringkas).sort()).toEqual([...KUNCI_RINGKAS_ASET].sort());
    for (const b of t!.baris) expect(Object.keys(b).sort()).toEqual([...KUNCI_BARIS_ASET].sort());
    const ia = h.inti.aset;
    expect(t!.ringkas.perolehan).toBeCloseTo(ia.aset.reduce((s, a) => s + a.nilai_perolehan, 0), 6);
    expect(t!.ringkas.per_musim).toBe(ia.penyusutan_per_musim);
    expect(t!.ringkas.akumulasi).toBe(ia.akumulasi);
    expect(t!.ringkas.nilai_buku).toBeCloseTo(t!.ringkas.perolehan - ia.akumulasi, 6);
    expect(t!.ringkas.musim_selesai).toBe(ia.musim_selesai);
    // Rekonsiliasi = NR-2.2 + NR-2.3 − Σ AS-1.
    expect(t!.ringkas.neraca_alat_infra).toBe(h.inti.neraca.alat + h.inti.neraca.infrastruktur);
    expect(t!.ringkas.belum_terkait).toBeCloseTo(t!.ringkas.neraca_alat_infra - t!.ringkas.perolehan, 6);
    expect(t!.ringkas.penyusutan_dipotong_bagi_hasil).toBe(h.inti.bagi_hasil.total_ditutup.penyusutan);
    expect(t!.boleh_ubah).toBe(true);

    const g = t!.baris.find((b) => b.id === id.asetGudang)!;
    expect(g.catatan).toBe(PENANDA_CATATAN);
    expect(g.perolehan).toBe(1_050_000);
    expect(g.transaksi.map((x) => x.id)).toEqual([id.kas, id.doP, id.doG]);
    expect(g.transaksi_lain).toBe(0);
    expect(g.transaksi[0].href).toMatch(/\/buku\/transaksi\?cari=UJI-\d+&dari=$/);
    // umur 1 tahun = 3 musim; AS-2 = 350.000; satu musim ditutup sesudah perolehan.
    expect(g.umur_musim).toBe(3);
    expect(g.per_musim).toBeCloseTo(350_000, 6);
    expect(g.akumulasi).toBeCloseTo(350_000, 6);
    expect(g.musim_disusutkan).toBe(1);
    expect(g.keping).toEqual([]);

    // Panel belum terkait = saringan aset_kosong (alat/infrastruktur tanpa aset).
    const kosong = await A.daftarTransaksiTerlihat(P, { aset_kosong: true, per_halaman: 500 });
    expect(t!.belum_terkait!.map((x) => x.id).sort()).toEqual(kosong.baris.map((x) => x.id).sort());
    expect(t!.belum_terkait!.every((x) => x.href.includes("/catatan/belanja/"))).toBe(true);

    // Keping: Terpal (umur kosong); aset tanpa transaksi di urutan terakhir.
    const terpal = t!.baris.find((b) => b.id === id.asetTerpal)!;
    expect(terpal.keping).toEqual(["tanpa_transaksi", "umur_kosong"]);
    const iTanpa = t!.baris.findIndex((b) => b.tanggal_perolehan == null);
    expect(t!.baris.slice(iTanpa).every((b) => b.tanggal_perolehan == null)).toBe(true);
  });

  it("habis disusutkan: akumulasi = perolehan (dibatasi 19 no. 9)", async () => {
    const t = await tx({ tanggal: "2026-10-02", jumlah: 300_000 });
    const a = await buatAset(P, { nama: "Cangkul", umur_tahun: "0,25", transaksi_ids: [t] }, opsi());
    const { t: d1 } = await dto(P);
    const b = d1!.baris.find((x) => x.id === a.id)!;
    expect(b.akumulasi).toBe(300_000);
    expect(b.habis).toBe(true);
    expect(b.keping).toEqual(["habis"]);
    expect(b.nilai_buku).toBe(0);
  });

  it("Operasional saja dan T/L tanpa N: DTO null, pemuat {} (tanpa kueri)", async () => {
    for (const [T, L] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ] as const) {
      const kx = dengan(G, sakelarTLN(T, L, false));
      const { m, t } = await dto(kx);
      expect(m, `T=${T} L=${L}`).toEqual({});
      expect(t).toBeNull();
    }
  });

  it("N saja: angka terlihat, baris Kas Pemodal tersembunyi, transaksi_lain null, href hanya baris sendiri", async () => {
    const kx = dengan(G, sakelarTLN(false, false, true));
    const { m, t } = await dto(kx);
    expect(Object.keys(m).sort()).toEqual(["transaksi"]);
    const teks = JSON.stringify({ m, t });
    expect(teks).not.toContain(PENANDA_URAIAN);
    expect(teks).not.toContain(PENANDA_CATATAN);
    const g = t!.baris.find((b) => b.id === id.asetGudang)!;
    // Nilai perolehan (N) tetap utuh dari mesin; baris tersembunyi tidak dihitung.
    expect(g.perolehan).toBe(1_050_000);
    expect(g.transaksi.map((x) => x.id)).toEqual([id.doP, id.doG]);
    expect(g.transaksi_lain).toBeNull();
    expect(g.transaksi.find((x) => x.id === id.doP)!.href).toBeNull();
    expect(g.transaksi.find((x) => x.id === id.doG)!.href).toMatch(new RegExp(`/catatan/belanja/${id.doG}$`));
    expect(g.catatan).toBeNull();
    expect(t!.belum_terkait).toBeNull();
    expect(t!.boleh_ubah).toBe(false);
    expect(t!.ringkas.penyusutan_dipotong_bagi_hasil).toBeNull();
  });

  it("Semua terbuka (T+L+N): baris Kas Pemodal terlihat dengan href Buku; catatan dan panel tetap Pemodal saja", async () => {
    const kx = dengan(G, sakelarTLN(true, true, true));
    const { t } = await dto(kx);
    const g = t!.baris.find((b) => b.id === id.asetGudang)!;
    expect(g.transaksi.map((x) => x.id)).toEqual([id.kas, id.doP, id.doG]);
    expect(g.transaksi_lain).toBe(0);
    expect(g.transaksi.every((x) => x.href?.includes("/buku/transaksi?"))).toBe(true);
    expect(JSON.stringify(t)).toContain(PENANDA_URAIAN);
    expect(JSON.stringify(t)).not.toContain(PENANDA_CATATAN);
    expect(t!.belum_terkait).toBeNull();
    expect(t!.boleh_ubah).toBe(false);
  });

  it("transaksi_lain menghitung baris tertaut yang tidak dimuat (T, mis. di luar halaman)", () => {
    const p: Penonton = { peran: "pemodal", sakelar: sakelarTLN(false, false, false), usaha_id: "u" };
    const hasil = {
      data: { aset: [{ id: "a1", nama: "A", umur_tahun: null }], sub_kategori: [], pengaturan: { siklus_per_tahun: 3 }, transaksi: [{ aset_id: "a1" }, { aset_id: "a1" }] },
      inti: {
        aset: { aset: [{ aset_id: "a1", nilai_perolehan: 10, umur_tahun: null, penyusutan_per_musim: null, tanggal_perolehan: "2026-01-01", musim_selesai: 0, akumulasi: 0 }], penyusutan_per_musim: 0, musim_selesai: 0, akumulasi: 0, tanpa_tanggal_perolehan: [] },
        neraca: { alat: 10, infrastruktur: 0 },
        bagi_hasil: { total_ditutup: { penyusutan: 0 } },
      },
      modul: null,
    } as any;
    const m: MasukanAset = { transaksi: { a1: [{ id: "t1", no_bukti: "TR-1", tanggal: "2026-01-01", uraian: null, sub_kategori_id: null, jumlah: 10, kuantitas: null, harga_satuan: null, milik_sendiri: false }] } };
    const t = potongAset(p, hasil, m)!;
    expect(t.baris[0].transaksi_lain).toBe(1);
    expect(t.baris[0].transaksi[0].uraian).toBe("Tanpa uraian");
    expect(t.belum_terkait).toEqual([]);
  });

  it("isolasi: A.ambil aset kebun lain null; muatAset kebun A tidak memuat baris kebun B", async () => {
    expect(await A.ambil(P, S.aset, id.asetB)).toBeNull();
    const { m } = await dto(P);
    expect(Object.keys(m.transaksi ?? {})).not.toContain(id.asetB);
    expect(JSON.stringify(m)).not.toContain(id.txB);
  });
});

// ---------------------------------------------------------------------------
// Kecocokan keluarga AS lewat DTO (akuntansi W-1 no. 6)
// ---------------------------------------------------------------------------

const status = periksaAcuan();

describe("workbook acuan (Buku › Aset)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("DtoAset = Excel Neraca D37:G44 (setia) dan ATURAN 18.5 (Sawala)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
  }, 120_000);

  const pemodal = (usaha_id: string): Penonton => ({ peran: "pemodal", sakelar: sakelarTLN(false, false, false), usaha_id });
  const angka = (v: number): NilaiSel => ({ t: "angka", v });

  it("setiap sel AS-1..AS-4 peta sama dengan nilai tersimpan Excel", () => {
    const data = h.data.inti;
    const inti = hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: true });
    const t = potongAset(pemodal(data.usaha_id), { data, inti, modul: null }, {})!;
    const perId = new Map(t.baris.map((b) => [b.id, b]));
    const nilai = (s: SelPeta): NilaiSel => {
      if (s.sel === "D37") return angka(t.ringkas.musim_selesai);
      if (s.sel === "D43") return angka(t.ringkas.perolehan);
      if (s.sel === "G43") return angka(t.ringkas.per_musim);
      if (s.sel === "G44") return angka(t.ringkas.akumulasi);
      const m = /^([A-Z]+)(\d+)$/.exec(s.sel)!;
      const a = data.aset[Number(m[2]) - 39];
      const b = a ? perId.get(a.id) : undefined;
      if (!b) return KOSONG;
      if (m[1] === "D") return angka(b.perolehan);
      if (m[1] === "F") return b.umur_musim == null ? KOSONG : angka(b.umur_musim);
      if (m[1] === "G") return angka(b.per_musim ?? 0);
      throw new Error(`Sel ${s.sel} tidak dikenal.`);
    };
    // N tetap (seperti KELUARGA di laporan-pembukuan.test.ts): D39:D43 (5) + F39:G42 (8) + G43 + D37 + G44 = 16.
    const N_AS = 16;
    const sel = uraiPeta().filter((s) => s.kode.startsWith("AS-"));
    expect(sel.length).toBe(N_AS);
    const beda: string[] = [];
    let cocok = 0;
    for (const s of sel) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
        continue;
      }
      const m = nilai(s);
      if (samaDenganAcuan(a.nilai, m, s)) cocok++;
      else beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, DTO ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
    expect(cocok).toBe(N_AS);
  });

  it("Sawala (andaianSawala): 4 aset senilai 5.300.000, AS-3 = 340.000, AS-4 = 0 (ATURAN 18.5)", () => {
    const data = andaianSawala(h.data).inti;
    const inti = hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const t = potongAset(pemodal(data.usaha_id), { data, inti, modul: null }, {})!;
    expect(t.baris).toHaveLength(4);
    expect(Math.abs(t.ringkas.perolehan - 5_300_000)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(t.ringkas.per_musim - 340_000)).toBeLessThanOrEqual(0.5);
    expect(t.ringkas.akumulasi).toBe(0);
    expect(t.ringkas.nilai_buku).toBeCloseTo(t.ringkas.perolehan, 6);
    expect(t.ringkas.belum_terkait).toBeCloseTo(inti.neraca.alat + inti.neraca.infrastruktur - t.ringkas.perolehan, 6);
  });
});

// Ditaruh paling akhir: baris di bawah ini tidak boleh menggeser angka uji DB di atas.
describe("Catat belanja: peringatan W-SUSUT tanpa rupiah (walkthrough W-5; akuntansi S-1)", () => {
  const alat = (o: Record<string, unknown>) => ({
    sub_kategori_id: id.subAlat,
    lingkup_unit: "umum",
    status: "lunas",
    sumber_dana: "dana_operasional",
    dibayar_ke: "Toko Alat",
    jumlah: "300.000",
    ...o,
  });
  const susut = (r: { peringatan: { kode: string; pesan: string }[] }) => r.peringatan.filter((p) => p.kode === "W-SUSUT");

  it("aset baru diperoleh sebelum tutup terakhir → W-SUSUT tanpa Rp (Pengelola tanpa N); sesudah tutup → tanpa", async () => {
    const r = await catatBelanja(G, alat({ tanggal: "2027-01-10", aset: { pilihan: "baru", nama: "Cangkul uji", umur_tahun: "2" } }), opsi());
    expect(r.ids.aset).toBeTruthy();
    const w = susut(r);
    expect(w).toHaveLength(1);
    expect(w[0].pesan).not.toMatch(/Rp|\d{3}\.\d{3}/);
    expect(w[0].pesan).toContain("15 Jan 2027");
    id.asetCangkul = r.ids.aset;

    const sesudah = await catatBelanja(G, alat({ tanggal: "2027-01-20", aset: { pilihan: "baru", nama: "Sabit uji", umur_tahun: "2" } }), opsi());
    expect(susut(sesudah)).toEqual([]);
    id.txSabit = sesudah.id;
  });

  it("tambahan sesudah tutup pada aset yang diperoleh sebelum tutup → W-SUSUT (tanggal perolehan, bukan tanggal baris)", async () => {
    const r = await catatBelanja(G, alat({ tanggal: "2027-01-25", aset: { pilihan: "ada", aset_id: id.asetCangkul } }), opsi());
    expect(susut(r)).toHaveLength(1);
    // Kiriman ulang (kunci sama) tidak mengulang peringatan.
    const kk = kunci();
    const a = await catatBelanja(G, alat({ tanggal: "2027-01-26", jumlah: "10.000", aset: { pilihan: "ada", aset_id: id.asetCangkul } }), opsi(kk));
    expect(susut(a)).toHaveLength(1);
    const ulang = await catatBelanja(G, alat({ tanggal: "2027-01-26", jumlah: "10.000", aset: { pilihan: "ada", aset_id: id.asetCangkul } }), opsi(kk));
    expect(ulang.ulang).toBe(true);
    expect(susut(ulang)).toEqual([]);
  });

  it("ubah belanja: tanggal alat dipindah ke sebelum tutup → W-SUSUT; uraian saja → tanpa", async () => {
    const lama = (await A.ambil(P, S.transaksi, id.txSabit))!;
    const isi = { id: lama.id, tanggal: lama.tanggal, uraian: "Sabit", sub_kategori_id: id.subAlat, lingkup_unit: "umum", status: "lunas", sumber_dana: "dana_operasional", dibayar_ke: "Toko Alat", jumlah: "300.000" };
    const uraian = await ubahBelanja(G, isi, opsi());
    expect(susut(uraian)).toEqual([]);
    const pindah = await ubahBelanja(G, { ...isi, tanggal: "2027-01-12" }, opsi());
    expect(susut(pindah)).toHaveLength(1);
    expect(susut(pindah)[0].pesan).not.toMatch(/Rp/);
  });

  it("ubah belanja: tanggal saja dipindah antar tanggal sesudah tutup → tanpa W-SUSUT; nilai berubah → W-SUSUT (tinjauan poles 2)", async () => {
    const awal = await catatBelanja(G, alat({ tanggal: "2027-01-10", aset: { pilihan: "baru", nama: "Garu uji", umur_tahun: "2" } }), opsi());
    expect(susut(awal)).toHaveLength(1);
    const tambah = await catatBelanja(G, alat({ tanggal: "2027-01-20", jumlah: "50.000", aset: { pilihan: "ada", aset_id: awal.ids.aset } }), opsi());
    const isi = { id: tambah.id, tanggal: "2027-01-20", sub_kategori_id: id.subAlat, lingkup_unit: "umum", status: "lunas", sumber_dana: "dana_operasional", dibayar_ke: "Toko Alat", jumlah: "50.000" };
    // Tanggal perolehan (10 Jan) dan AS-1 tidak berubah: AS-4 tetap, jadi tidak ada yang perlu diperingatkan.
    const geser = await ubahBelanja(G, { ...isi, tanggal: "2027-01-22" }, opsi());
    expect(susut(geser)).toEqual([]);
    expect((await baris(tambah.id)).tanggal).toBe("2027-01-22");
    // Nilai berubah menggeser AS-1, jadi AS-2 dan akumulasi musim yang sudah ditutup.
    const nilai = await ubahBelanja(G, { ...isi, tanggal: "2027-01-22", jumlah: "60.000" }, opsi());
    expect(susut(nilai)).toHaveLength(1);
  });

  it("batas peran: tanggal baris Kas Pemodal tersembunyi tidak menentukan W-SUSUT bagi Pengelola tanpa T dan N (tinjauan poles 2)", async () => {
    expect(A.bolehLihatKx(G, "semua_transaksi")).toBe(false);
    expect(A.bolehLihatKx(G, "neraca_anggaran")).toBe(false);
    const asetSebelum = ((await A.buat(P, "atur_usaha", S.aset, { nama: "Traktor uji", umur_tahun: 5 } as any)) as any).id as string;
    const asetSesudah = ((await A.buat(P, "atur_usaha", S.aset, { nama: "Pompa uji", umur_tahun: 5 } as any)) as any).id as string;
    // Satu-satunya baris tertaut masing-masing: Kas Pemodal milik Pemodal, sebelum dan sesudah tutup 15 Jan 2027.
    const txSebelum = await tx({ aset_id: asetSebelum, tanggal: "2026-10-05" });
    const txSesudah = await tx({ aset_id: asetSesudah, tanggal: "2027-01-18" });
    expect(A.transaksiTerlihat(G, await baris(txSebelum))).toBe(false);
    expect(A.transaksiTerlihat(G, await baris(txSesudah))).toBe(false);

    const isi = (aset_id: string) => alat({ tanggal: "2027-01-28", jumlah: "15.000", aset: { pilihan: "ada", aset_id } });
    const rs = await catatBelanja(G, isi(asetSebelum), opsi());
    const rd = await catatBelanja(G, isi(asetSesudah), opsi());
    expect(susut(rs)).toEqual(susut(rd));
    expect(susut(rs)).toEqual([]);

    // Ubah (memindahkan baris sendiri ke aset lain) juga tidak membuka apa pun.
    const ubahKe = await ubahBelanja(
      G,
      { id: rd.id, tanggal: "2027-01-28", sub_kategori_id: id.subAlat, lingkup_unit: "umum", status: "lunas", sumber_dana: "dana_operasional", dibayar_ke: "Toko Alat", jumlah: "15.000", aset: { pilihan: "ada", aset_id: asetSebelum } },
      opsi(),
    );
    expect(susut(ubahKe)).toEqual([]);

    // Pemodal dan Pengelola dengan N (membaca tanggal perolehan di Buku › Aset) tetap mendapat peringatannya.
    expect(susut(await catatBelanja(P, alat({ tanggal: "2027-01-28", jumlah: "15.000", sumber_dana: "kas_pemodal", aset: { pilihan: "ada", aset_id: asetSebelum } }), opsi()))).toHaveLength(1);
    expect(susut(await catatBelanja(dengan(G, sakelarTLN(false, false, true)), isi(asetSebelum), opsi()))).toHaveLength(1);
  });
});
