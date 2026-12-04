/**
 * Pengaturan › Ambang sorotan (rancangan Tahap 3 D-18, §7.3 baris A).
 * - Simpan yang sah menulis JSON hasil urai (bukan teks masukan).
 * - Bukan bilangan bulat, negatif, urutan terbalik, kunci asing/kurang, atau JSON rusak → GalatData; isi lama tetap.
 * - Kembalikan ke bawaan → null.
 * - Pengelola ditolak.
 * - Sesudah simpan, hitungUsaha memakai ambang baru (status SR-2 berubah), dihitung dari data uji, bukan angka tertanam.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { AMBANG_BAWAAN, PESAN_URUTAN_AMBANG, SkemaAmbangSorotanTulis, bacaAmbangSorotan, type AmbangSorotan } from "@/inti/hitung";
import { dbUji } from "./bantu/db";
import { siapkanKebunKosong } from "./bantu/kebun";
import { KELOMPOK_AMBANG, KETERANGAN_AMBANG } from "@/app/k/[usahaId]/pengaturan/ambang/bidang";

const HARI = "2026-12-03";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;

/** Konteks menyimpan potret pengaturan saat dibuat; dibuat ulang sesudah setiap simpan. */
async function segarkan() {
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
}

async function simpan(nilai: string | null) {
  await A.ubahPengaturanUsaha(P, { ambang_sorotan: nilai });
  await segarkan();
}

async function statusSr2() {
  const h = await A.hitungUsaha(P, { hariIni: HARI });
  const sr2 = h.inti.sorotan.sorotan.find((s) => s.kode === "SR-2")!;
  return { status: sr2.status, cukup: h.inti.dana.perkiraan_cukup_hari, laju: h.inti.dana.laju_per_hari, talangan: h.inti.dana.talangan, ambang: h.data.pengaturan.ambang_sorotan };
}

const sah: AmbangSorotan = {
  hutang_kritis_hari: 5,
  hutang_perhatian_hari: 20,
  dana_kritis_kali_laju: 2,
  dana_perhatian_kali_laju: 10,
  update_perhatian_hari: 2,
  update_kritis_hari: 4,
};

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db, { isi_awal: "jagung_manis" });
  await segarkan();
  // Satu kiriman dan satu belanja dana operasional oleh Pengelola: laju > 0 dan tanpa talangan.
  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-11-30", jumlah: 2_000_000 });
  const [kat] = await A.daftar(P, S.kategori, { saring: eq(S.kategori.peran, "saprodi") });
  const [sub] = await A.daftar(P, S.sub_kategori, { saring: eq(S.sub_kategori.kategori_id, kat.id) });
  await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, {
    tanggal: "2026-12-01", no_bukti: "TR-001", sub_kategori_id: sub.id, jumlah: 300_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
  });
});
afterAll(() => u?.tutup());

describe("SkemaAmbangSorotanTulis", () => {
  it("nilai bawaan Excel lolos pemeriksaannya sendiri", () => {
    expect(SkemaAmbangSorotanTulis.safeParse(AMBANG_BAWAAN).success).toBe(true);
  });

  it("batas KRITIS sama dengan PERHATIAN diterima", () => {
    const sama = { ...sah, hutang_kritis_hari: 9, hutang_perhatian_hari: 9, dana_kritis_kali_laju: 4, dana_perhatian_kali_laju: 4, update_perhatian_hari: 2, update_kritis_hari: 2 };
    expect(SkemaAmbangSorotanTulis.safeParse(sama).success).toBe(true);
    // Salinan halaman selaras dengan skema dan bantuan bidang: sama diperbolehkan (temuan tinjauan).
    expect(KETERANGAN_AMBANG).not.toContain("harus lebih ketat");
    expect(KETERANGAN_AMBANG).toContain("boleh sama");
    for (const b of KELOMPOK_AMBANG.flatMap((k) => k.bidang)) expect(b.bantuan).not.toContain("lebih ketat");
  });
});

describe("ubahPengaturanUsaha: ambang_sorotan", () => {
  it("simpan yang sah menulis JSON hasil urai", async () => {
    await simpan(` ${JSON.stringify(sah, null, 2)} `);
    expect(P.pengaturan.ambang_sorotan).toBe(JSON.stringify(sah));
    expect(bacaAmbangSorotan(P.pengaturan.ambang_sorotan)).toEqual(sah);
  });

  it.each<[string, unknown, RegExp | string]>([
    ["bukan bilangan bulat", { ...sah, dana_kritis_kali_laju: 1.5 }, "Ambang harus angka bulat."],
    ["negatif", { ...sah, update_perhatian_hari: -1 }, "Ambang tidak boleh negatif."],
    ["terlalu besar", { ...sah, hutang_perhatian_hari: 366 }, /paling banyak 365/],
    ["teks", { ...sah, hutang_kritis_hari: "7" }, "Ambang harus angka bulat."],
    ["urutan hutang terbalik", { ...sah, hutang_kritis_hari: 21 }, PESAN_URUTAN_AMBANG],
    ["urutan dana terbalik", { ...sah, dana_kritis_kali_laju: 11 }, PESAN_URUTAN_AMBANG],
    ["urutan update terbalik", { ...sah, update_perhatian_hari: 5 }, PESAN_URUTAN_AMBANG],
    ["kunci kurang", { hutang_kritis_hari: 7 }, /.+/],
    ["kunci asing", { ...sah, lain: 1 }, /.+/],
  ])("%s → GalatData, isi lama tetap", async (_, isi, pesan) => {
    const lama = P.pengaturan.ambang_sorotan;
    const janji = A.ubahPengaturanUsaha(P, { ambang_sorotan: JSON.stringify(isi) });
    await expect(janji).rejects.toBeInstanceOf(A.GalatData);
    await expect(janji).rejects.toThrow(pesan);
    await segarkan();
    expect(P.pengaturan.ambang_sorotan).toBe(lama);
  });

  it("JSON rusak ditolak, tidak pernah tersimpan", async () => {
    const lama = P.pengaturan.ambang_sorotan;
    await expect(A.ubahPengaturanUsaha(P, { ambang_sorotan: "{rusak" })).rejects.toBeInstanceOf(A.GalatData);
    await segarkan();
    expect(P.pengaturan.ambang_sorotan).toBe(lama);
  });

  it("kembalikan ke bawaan → null (juga dari teks kosong)", async () => {
    await simpan(JSON.stringify(sah));
    await simpan(null);
    expect(P.pengaturan.ambang_sorotan).toBeNull();
    await simpan(JSON.stringify(sah));
    await simpan("   ");
    expect(P.pengaturan.ambang_sorotan).toBeNull();
    expect(bacaAmbangSorotan(P.pengaturan.ambang_sorotan)).toEqual(AMBANG_BAWAAN);
  });

  it("Pengelola ditolak", async () => {
    await expect(A.ubahPengaturanUsaha(G, { ambang_sorotan: JSON.stringify(sah) })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.ubahPengaturanUsaha(G, { ambang_sorotan: null })).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  it("kolom lain tidak ikut diperiksa bila ambang tidak dikirim", async () => {
    await simpan(JSON.stringify(sah));
    await A.ubahPengaturanUsaha(P, { upah_per_hok: 90_000 });
    await segarkan();
    expect(P.pengaturan.ambang_sorotan).toBe(JSON.stringify(sah));
    expect(P.pengaturan.upah_per_hok).toBe(90_000);
  });
});

describe("hitungUsaha memakai ambang tersimpan", () => {
  it("status SR-2 berpindah OK → PERHATIAN → KRITIS mengikuti ambang dana", async () => {
    await simpan(null);
    const awal = await statusSr2();
    expect(awal.talangan).toBe(0);
    expect(awal.laju).toBeGreaterThan(0);
    // Data uji dibuat agar dana cukup lebih lama dari batas PERHATIAN bawaan.
    expect(awal.cukup).toBeGreaterThan(AMBANG_BAWAAN.dana_perhatian_kali_laju);
    expect(awal.status).toBe("ok");

    const batas = Math.ceil(awal.cukup) + 1;
    await simpan(JSON.stringify({ ...AMBANG_BAWAAN, dana_kritis_kali_laju: 0, dana_perhatian_kali_laju: batas }));
    const perhatian = await statusSr2();
    expect(perhatian.ambang.dana_perhatian_kali_laju).toBe(batas);
    expect(perhatian.status).toBe("perhatian");

    await simpan(JSON.stringify({ ...AMBANG_BAWAAN, dana_kritis_kali_laju: batas, dana_perhatian_kali_laju: batas }));
    expect((await statusSr2()).status).toBe("kritis");

    await simpan(null);
    expect((await statusSr2()).status).toBe("ok");
  });
});
