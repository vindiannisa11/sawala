/**
 * Pengaturan › Parameter di lapisan akses (screenshots/FLOW.md, bug validasi lapisan akses).
 * - `ubahPengaturanUsaha` menolak parameter numerik di luar batas bersama (src/inti/batas-pengaturan.ts) sebagai
 *   GalatData; isi lama tetap. Contoh asal bug: `porsi_pengelola: 50` (persen, bukan pecahan).
 * - Nilai di tepi batas diterima.
 * - Pengelola tetap ditolak sebagai AksesDitolak, sebelum isinya diperiksa.
 * - Pembaruan parsial hanya memeriksa kunci yang dikirim.
 * - Kunci selain parameter (id musim berjalan, sakelar) ditolak bila jenisnya salah.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { BATAS_PARAMETER, RUPIAH_MAKS } from "@/inti/batas-pengaturan";
import { dbUji } from "./bantu/db";
import { siapkanKebunKosong } from "./bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;

/** Konteks menyimpan potret pengaturan saat dibuat; dibuat ulang sesudah setiap simpan. */
async function segarkan() {
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db, { isi_awal: "jagung_manis" });
  await segarkan();
});
afterAll(() => u?.tutup());

type Kunci = keyof A.IsianPengaturan;

async function harusDitolak(kunci: Kunci, nilai: unknown) {
  await segarkan();
  const lama = P.pengaturan[kunci as keyof typeof P.pengaturan];
  const janji = A.ubahPengaturanUsaha(P, { [kunci]: nilai } as A.IsianPengaturan);
  await expect(janji).rejects.toBeInstanceOf(A.GalatData);
  await expect(janji).rejects.toThrow(/.+/);
  await segarkan();
  expect(P.pengaturan[kunci as keyof typeof P.pengaturan]).toBe(lama);
}

async function harusDiterima(kunci: Kunci, nilai: unknown) {
  await A.ubahPengaturanUsaha(P, { [kunci]: nilai } as A.IsianPengaturan);
  await segarkan();
  expect(P.pengaturan[kunci as keyof typeof P.pengaturan]).toBe(nilai);
}

describe("ubahPengaturanUsaha: porsi_pengelola", () => {
  it.each<[string, number]>([
    ["persen 50, bukan pecahan", 50],
    ["negatif", -0.01],
    ["sedikit di atas 1", 1.0001],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
  ])("%s → GalatData, nilai lama tetap", async (_, nilai) => {
    await harusDitolak("porsi_pengelola", nilai);
  });

  it("pesan penolakan berbahasa Indonesia dan menyebut rentang", async () => {
    await expect(A.ubahPengaturanUsaha(P, { porsi_pengelola: 50 })).rejects.toThrow(/Porsi Pengelola harus 0 sampai 1/);
  });

  it.each([0, 1, 0.375])("%s diterima", async (nilai) => {
    await harusDiterima("porsi_pengelola", nilai);
  });

  it("teks angka ditolak", async () => {
    await harusDitolak("porsi_pengelola", "0.5");
  });
});

describe("ubahPengaturanUsaha: parameter numerik lain", () => {
  it.each<[Kunci, unknown]>([
    ["upah_per_hok", -1],
    ["upah_per_hok", 1.5],
    ["upah_per_hok", RUPIAH_MAKS + 1],
    ["upah_per_hok", Number.NaN],
    ["upah_per_hok", null],
    ["upah_per_hok", "90000"],
    ["jatah_pribadi_per_minggu", -1],
    ["jatah_pribadi_per_minggu", 1000.5],
    ["jatah_pribadi_per_minggu", RUPIAH_MAKS + 1],
    ["jatah_pribadi_per_minggu", Number.NaN],
    ["siklus_per_tahun", 0],
    ["siklus_per_tahun", 13],
    ["siklus_per_tahun", 2.5],
    ["siklus_per_tahun", Number.NaN],
    ["siklus_per_tahun", "3"],
    ["masa_manfaat_persiapan_milik_tahun", 0],
    ["masa_manfaat_persiapan_milik_tahun", 51],
    ["masa_manfaat_persiapan_milik_tahun", Number.POSITIVE_INFINITY],
    ["perlakuan_rugi", "dihapus"],
  ])("%s = %s → GalatData, nilai lama tetap", async (kunci, nilai) => {
    await harusDitolak(kunci, nilai);
  });

  it.each<[Kunci, unknown]>([
    ["upah_per_hok", 0],
    ["upah_per_hok", 95_000],
    ["upah_per_hok", RUPIAH_MAKS],
    ["jatah_pribadi_per_minggu", null],
    ["jatah_pribadi_per_minggu", 0],
    ["jatah_pribadi_per_minggu", 350_000],
    ["siklus_per_tahun", BATAS_PARAMETER.siklus_per_tahun.min],
    ["siklus_per_tahun", BATAS_PARAMETER.siklus_per_tahun.maks],
    ["masa_manfaat_persiapan_milik_tahun", BATAS_PARAMETER.masa_manfaat_persiapan_milik_tahun.min],
    ["masa_manfaat_persiapan_milik_tahun", BATAS_PARAMETER.masa_manfaat_persiapan_milik_tahun.maks],
    ["perlakuan_rugi", "ditanggung_pemodal"],
    ["perlakuan_rugi", "dibawa"],
  ])("%s = %s diterima", async (kunci, nilai) => {
    await segarkan();
    await harusDiterima(kunci, nilai);
  });

  it("satu kunci salah membatalkan seluruh kiriman", async () => {
    await segarkan();
    const lama = { upah: P.pengaturan.upah_per_hok, porsi: P.pengaturan.porsi_pengelola };
    await expect(A.ubahPengaturanUsaha(P, { upah_per_hok: 120_000, porsi_pengelola: 50 })).rejects.toBeInstanceOf(A.GalatData);
    await segarkan();
    expect(P.pengaturan.upah_per_hok).toBe(lama.upah);
    expect(P.pengaturan.porsi_pengelola).toBe(lama.porsi);
  });
});

describe("ubahPengaturanUsaha: izin dan pembaruan parsial", () => {
  it("Pengelola tetap AksesDitolak, juga dengan nilai di luar batas", async () => {
    await expect(A.ubahPengaturanUsaha(G, { porsi_pengelola: 0.9 })).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.ubahPengaturanUsaha(G, { porsi_pengelola: 50 })).rejects.toBeInstanceOf(A.AksesDitolak);
  });

  it("hanya ambang_sorotan yang dikirim: parameter lain tidak diperiksa dan tidak berubah", async () => {
    // Nilai di luar batas ditulis langsung ke basis data (melewati lapisan akses), lalu dikembalikan di akhir uji.
    await segarkan();
    const asli = P.pengaturan.porsi_pengelola;
    await u.db.update(S.pengaturan_usaha).set({ porsi_pengelola: 50 }).where(eq(S.pengaturan_usaha.usaha_id, k.usaha));
    try {
      await segarkan();
      const lama = { ...P.pengaturan };
      expect(lama.porsi_pengelola).toBe(50);
      await A.ubahPengaturanUsaha(P, { ambang_sorotan: null });
      await segarkan();
      expect(P.pengaturan.ambang_sorotan).toBeNull();
      expect(P.pengaturan.porsi_pengelola).toBe(50);
      expect(P.pengaturan.upah_per_hok).toBe(lama.upah_per_hok);
    } finally {
      await u.db.update(S.pengaturan_usaha).set({ porsi_pengelola: asli }).where(eq(S.pengaturan_usaha.usaha_id, k.usaha));
    }
  });

  it("kunci bernilai undefined dilewati", async () => {
    await segarkan();
    const lama = P.pengaturan.porsi_pengelola;
    await A.ubahPengaturanUsaha(P, { porsi_pengelola: undefined, lihat_semua_transaksi: false });
    await segarkan();
    expect(P.pengaturan.porsi_pengelola).toBe(lama);
  });
});

describe("ubahPengaturanUsaha: jenis kunci selain parameter", () => {
  it.each<[Kunci, unknown]>([
    ["siklus_berjalan_id", 123],
    ["siklus_berjalan_id", ""],
    ["potong_biaya_umum", "ya"],
    ["potong_penyusutan", 1],
    ["izin_catat_kas_pemodal", "true"],
    ["izin_catat_penjualan", null],
    ["izin_ubah_timeline", 0],
    ["lihat_semua_transaksi", "ya"],
    ["lihat_laba_bagi_hasil", 1],
    ["lihat_neraca_anggaran", "tidak"],
  ])("%s = %s → GalatData, nilai lama tetap", async (kunci, nilai) => {
    await harusDitolak(kunci, nilai);
  });

  it("sakelar boolean dan musim kosong tetap diterima", async () => {
    await segarkan();
    await harusDiterima("lihat_semua_transaksi", true);
    await harusDiterima("lihat_semua_transaksi", false);
    await harusDiterima("potong_penyusutan", false);
    await harusDiterima("potong_penyusutan", true);
    await harusDiterima("siklus_berjalan_id", null);
  });
});
