/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tombol "Ambil sisa jatah" (DO-11, keputusan 27; rancangan Tahap 2 K-3, K-14, Kritik 23): nilai bawaan = DO-11,
 * keadaan mati (belum ditandai, sub nonaktif, jatah kosong, sisa 0), nilai yang diubah memberi peringatan tanpa
 * menghalangi, ketukan ganda dengan kunci sama → satu baris, Tindakan catat_belanja_pribadi, dan sisa dana operasional
 * sesudah simpan.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { ambilSisaJatah, keadaanJatah } from "@/inti/catat/jatah/jatah";
import { tindakanTransaksi } from "@/inti/catat/bersama/tindakan";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-03";
const opsi = (o: Record<string, unknown> = {}) => ({ hariIni: HARI, ...o });
const kunci = () => crypto.randomBytes(16).toString("hex");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

async function segarkan() {
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
}
const hitung = () => A.hitungUsaha(P, { hariIni: HARI });
const jatahRows = () => A.daftar(P, S.transaksi, { saring: eq(S.transaksi.sub_kategori_id, id.subJatah) });

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  await segarkan();
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katKasbon = await b(S.kategori, { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" });
  id.subJatah = await b(S.sub_kategori, { nama: "Jatah Mingguan", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.subLain = await b(S.sub_kategori, { nama: "Pribadi Lain", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-11-30", jumlah: 2_000_000 });
  // Belanja pribadi 100.000 minggu ini → DO-11 = 400.000 − 100.000.
  await A.buat(G, "catat_belanja_pribadi", S.transaksi, {
    tanggal: "2026-12-01", no_bukti: "TR-001", sub_kategori_id: id.subLain, jumlah: 100_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
  });
  // Musim berjalan terbuka: jatah tetap tanpa musim.
  const th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  const musim = await b(S.siklus, { nama: "M2", tahun_usaha_id: th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01" });
  await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: musim });
  await segarkan();
});
afterAll(() => u?.tutup());

/** Temuan walkthrough Tahap 6 S-2: kalimat Pengelola menyebut tombol jatah, bukan "jatah belum diatur". */
const BELUM_DITANDAI = "Tombol jatah belum bisa dipakai: Pemodal belum menandai sub kategori jatah.";
const SUB_TIDAK_SIAP = "Tombol jatah belum bisa dipakai: sub kategori jatah perlu diperiksa Pemodal.";

describe("keadaanJatah (fungsi murni, K-3)", () => {
  const sub = { sub: { id: "s", nama: "Jatah" }, siap: true };
  it("mati bila belum ditandai, tidak siap, jatah kosong, atau sisa 0; pesan sesuai peran", () => {
    expect(keadaanJatah({ subJatah: null, sisaJatah: 5, peran: "pengelola" })).toMatchObject({ siap: false, alasan: BELUM_DITANDAI });
    expect(keadaanJatah({ subJatah: null, sisaJatah: 5, peran: "pemodal" }).alasan).toMatch(/Pengaturan › Daftar/);
    expect(keadaanJatah({ subJatah: { ...sub, siap: false }, sisaJatah: 5, peran: "pemodal" }).alasan).toMatch(/nonaktif/);
    expect(keadaanJatah({ subJatah: { ...sub, siap: false }, sisaJatah: 5, peran: "pengelola" })).toMatchObject({ siap: false, alasan: SUB_TIDAK_SIAP });
    expect(keadaanJatah({ subJatah: sub, sisaJatah: null, peran: "pengelola" })).toMatchObject({ siap: false, alasan: "Jatah belum diisi." });
    expect(keadaanJatah({ subJatah: sub, sisaJatah: null, peran: "pemodal" }).alasan).toMatch(/Parameter/);
    expect(keadaanJatah({ subJatah: sub, sisaJatah: 0, peran: "pengelola" })).toMatchObject({ siap: false, nilai: null, alasan: "Jatah minggu ini sudah habis." });
    expect(keadaanJatah({ subJatah: sub, sisaJatah: 250_000, peran: "pengelola" })).toEqual({ siap: true, nilai: 250_000, alasan: null, sub_kategori_id: "s" });
  });
});

describe("ambilSisaJatah", () => {
  it("belum ada sub bertanda → ditolak dengan pesan sesuai peran", async () => {
    await expect(ambilSisaJatah(G, {}, opsi())).rejects.toThrow(BELUM_DITANDAI);
    await expect(ambilSisaJatah(P, {}, opsi())).rejects.toThrow(/Pengaturan › Daftar/);
  });

  it("sub bertanda tetapi nonaktif → ditolak", async () => {
    await A.ubah(P, "atur_usaha", S.sub_kategori, id.subJatah, { tanda_jatah: true, aktif: false });
    expect((await A.subKategoriJatah(G))?.siap).toBe(false);
    await expect(ambilSisaJatah(G, {}, opsi())).rejects.toThrow(SUB_TIDAK_SIAP);
    // Jumlah yang diisi tidak melewati pemeriksaan sub jatah.
    await expect(ambilSisaJatah(G, { jumlah: 10_000 }, opsi())).rejects.toThrow(SUB_TIDAK_SIAP);
    await A.ubah(P, "atur_usaha", S.sub_kategori, id.subJatah, { aktif: true });
    // Kategori yang bukan Kasbon Pengelola lagi: sub tidak siap walau aktif.
    await A.ubah(P, "atur_usaha", S.kategori, id.katKasbon, { peran: null });
    await expect(ambilSisaJatah(G, { jumlah: 10_000 }, opsi())).rejects.toThrow(SUB_TIDAK_SIAP);
    await A.ubah(P, "atur_usaha", S.kategori, id.katKasbon, { peran: "kasbon_pengelola" });
    expect(await jatahRows()).toHaveLength(0);
  });

  it("nilai bawaan = DO-11; baris lunas, dana operasional, Umum, tanpa musim, dibayar ke pengguna; sisa DO turun", async () => {
    const sebelum = await hitung();
    expect(sebelum.inti.dana.sisa_jatah_minggu_ini).toBe(300_000);
    const kn = kunci();
    const r = await ambilSisaJatah(G, {}, opsi({ kunci: kn }));
    expect(r.peringatan).toEqual([]);
    // Kiriman ulang sesudah jatah habis tetap mengembalikan hasil pertama (tidak ditolak "habis").
    expect(await ambilSisaJatah(G, {}, opsi({ kunci: kn }))).toMatchObject({ id: r.id, no_bukti: r.no_bukti, ulang: true });
    const t = (await A.ambil(P, S.transaksi, r.id))!;
    expect(t).toMatchObject({
      no_bukti: r.no_bukti,
      tanggal: HARI,
      jumlah: 300_000,
      sub_kategori_id: id.subJatah,
      status: "lunas",
      sumber_dana: "dana_operasional",
      lingkup_unit: "umum",
      unit_id: null,
      siklus_id: null,
      dibayar_ke: "Pengelola Uji",
      dibuat_oleh: k.pengelola.id,
    });
    expect(t.uraian).toBe("Jatah Mingguan minggu 30 November 2026");
    const sub = (await A.ambil(P, S.sub_kategori, id.subJatah))!;
    expect(tindakanTransaksi(t, sub)).toBe("catat_belanja_pribadi");
    const sesudah = await hitung();
    expect(sesudah.inti.dana.sisa_jatah_minggu_ini).toBe(0);
    expect(sesudah.inti.dana.sisa_bersih).toBe(sebelum.inti.dana.sisa_bersih - 300_000);
    expect(sesudah.inti.kartu.sisa_dana_operasional.nilai).toBe(sebelum.inti.dana.sisa_bersih - 300_000);
  });

  it("sisa 0 tanpa jumlah → habis; jumlah diisi di atas DO-11 → W-JATAH tetapi tetap tersimpan", async () => {
    await expect(ambilSisaJatah(G, {}, opsi())).rejects.toThrow("Jatah minggu ini sudah habis.");
    const r = await ambilSisaJatah(G, { jumlah: "50.000" }, opsi());
    expect(r.peringatan.map((p) => p.kode)).toContain("W-JATAH");
    expect((await A.ambil(P, S.transaksi, r.id))?.jumlah).toBe(50_000);
    await expect(ambilSisaJatah(G, { jumlah: "0" }, opsi())).rejects.toThrow(/lebih dari 0/);
  });

  it("ketukan ganda dengan kunci sama → satu baris, ulang:true", async () => {
    const n0 = (await jatahRows()).length;
    const kn = kunci();
    const [a, b] = await Promise.all([ambilSisaJatah(G, { jumlah: 10_000 }, opsi({ kunci: kn })), ambilSisaJatah(G, { jumlah: 10_000 }, opsi({ kunci: kn }))]);
    expect(a.id).toBe(b.id);
    expect(a.no_bukti).toBe(b.no_bukti);
    expect([a.ulang, b.ulang].sort()).toEqual([false, true]);
    expect((await jatahRows()).length).toBe(n0 + 1);
  });

  it("jatah kosong → ditolak; tanggal lain memberi W-TGL", async () => {
    const r = await ambilSisaJatah(G, { jumlah: 1_000, tanggal: "2026-11-20" }, opsi());
    expect(r.peringatan.map((p) => p.kode)).toContain("W-TGL");
    expect((await A.ambil(P, S.transaksi, r.id))?.uraian).toBe("Jatah Mingguan minggu 16 November 2026");
    await A.ubahPengaturanUsaha(P, { jatah_pribadi_per_minggu: null });
    await segarkan();
    await expect(ambilSisaJatah(G, { jumlah: 1_000 }, opsi())).rejects.toThrow("Jatah belum diisi.");
    await expect(ambilSisaJatah(P, { jumlah: 1_000 }, opsi())).rejects.toThrow(/Parameter/);
    await A.ubahPengaturanUsaha(P, { jatah_pribadi_per_minggu: 400_000 });
    await segarkan();
  });
});
