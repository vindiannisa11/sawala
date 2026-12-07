/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Projector layar Hari ini (rancangan Tahap 2 §4, §7 uji/tampil; RANCANGAN §3.3, §7.2):
 * - DTO hanya memuat kunci allowlist (juga kunci butirnya);
 * - Pengelola "Operasional saja" tidak melihat kasbon Kas Pemodal (id, uraian, jumlah), dan total kasbon dihitung ulang
 *   atas baris yang terlihat; dengan "Semua terbuka" baris itu muncul;
 * - rencana akun lain tidak bisa ditandai selesai oleh Pengelola;
 * - tombol jatah: siap dengan DO-11, mati "Jatah minggu ini sudah terpakai", mati bila sub jatah tidak ditandai;
 * - entri hari ini hanya milik sendiri (KEG/BLJ/PRB), stok minus masuk Perlu perhatian;
 * - panel modul aman saat kosong.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { tanggalWib } from "@/inti/waktu";
import { KUNCI_DTO_HARI_INI, awalHariIso, muatHariIni, potongHariIni, type DtoHariIni } from "@/inti/tampil/hari-ini";
import { muatDashboard, penontonDari, potongDashboard } from "@/inti/tampil/dashboard";
import { panelHariIni } from "@/modul/tanaman/layar/hari-ini";
import { tandaiSelesai } from "@/inti/catat/kegiatan/kegiatan";
import { tandaiKasbonLunas } from "@/inti/catat/belanja/kasbon";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-03"; // Kamis; Senin minggu ini 2026-11-30.
const KAS_JUMLAH = 987_654;
const KAS_URAIAN = "Uraian-rahasia-kas-pemodal";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

async function segarkan() {
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
}

async function dto(kx: A.Konteks): Promise<DtoHariIni> {
  const hasil = await A.hitungUsaha(kx, { hariIni: HARI });
  return potongHariIni(kx, hasil, HARI, await muatHariIni(kx, HARI));
}

async function subBerperan(peran: string, jenis?: string) {
  const [kat] = await A.daftar(P, S.kategori, { saring: eq(S.kategori.peran, peran as any) });
  const subs = await A.daftar(P, S.sub_kategori, { saring: eq(S.sub_kategori.kategori_id, kat.id) });
  return subs.find((s) => !jenis || s.jenis === jenis)!;
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db, { isi_awal: "jagung_manis" });
  await segarkan();
  await A.ubahPengaturanUsaha(P, { jatah_pribadi_per_minggu: 400_000, upah_per_hok: 100_000 });
  await segarkan();

  const tk = await subBerperan("tenaga_kerja", "biaya_usahatani");
  id.subTk = tk.id;
  const [hok] = await A.daftar(P, S.satuan, { saring: eq(S.satuan.tanda_hok, true) });
  id.hok = hok.id;
  id.lahan = ((await A.buat(P, "atur_usaha", S.unit, { kode: "L7", ukuran: 1000 })) as any).id;
  const [kg] = await A.daftar(P, S.satuan, { saring: eq(S.satuan.tanda_hok, false), batas: 1 });
  id.kg = kg.id;
  id.bahan = ((await A.buat(P, "atur_usaha", S.bahan, { nama: "Pupuk Uji", satuan_pakai_id: kg.id, batas_menipis: 5 })) as any).id;

  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-11-30", jumlah: 2_000_000 });

  // Kasbon upah dana operasional oleh Pengelola (terlihat) dan Kas Pemodal oleh Pemodal (tersembunyi).
  id.kasbonDo = (
    (await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: "2026-12-01", no_bukti: "TR-001", sub_kategori_id: id.subTk, satuan_id: id.hok, kuantitas: 8, harga_satuan: 100_000,
      jumlah: 800_000, status: "kasbon", sumber_dana: "dana_operasional", lingkup_unit: "unit", unit_id: id.lahan, dibayar_ke: "Pak Udin",
    })) as any
  ).id;
  id.kasbonKas = (
    (await A.buat(P, "catat_kas_pemodal", S.transaksi, {
      tanggal: "2026-12-01", no_bukti: "TR-002", sub_kategori_id: id.subTk, jumlah: KAS_JUMLAH, status: "kasbon",
      sumber_dana: "kas_pemodal", lingkup_unit: "umum", uraian: KAS_URAIAN,
    })) as any
  ).id;

  // Rencana: satu milik Pemodal, satu milik Pengelola (dengan bahan melebihi stok).
  id.rencanaP = ((await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-04", status: "rencana", uraian: "Rencana Pemodal" })) as any).id;
  id.rencanaG = (
    (await A.buat(G, "catat_kegiatan", S.kegiatan, {
      tanggal: "2026-12-02", status: "rencana", unit_id: id.lahan, jumlah_pekerja: 3, pekerja_harian: true, uraian: "Pupuk susulan",
    })) as any
  ).id;
  await A.buat(G, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: id.rencanaG, bahan_id: id.bahan, jumlah: 10 });

  // Kegiatan selesai hari ini memakai bahan tanpa pembelian → stok minus.
  id.kegG = ((await A.buat(G, "catat_kegiatan", S.kegiatan, { tanggal: HARI, status: "selesai", uraian: "Semprot" })) as any).id;
  await A.buat(G, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: id.kegG, bahan_id: id.bahan, jumlah: 2 });

  // Belanja hari ini: Pengelola (kebun + pribadi) dan Pemodal (tidak masuk entri Pengelola).
  const saprodi = await subBerperan("saprodi");
  id.saprodi = saprodi.id;
  id.blj = (
    (await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: HARI, no_bukti: "TR-003", sub_kategori_id: saprodi.id, jumlah: 50_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
    })) as any
  ).id;
  const jatahSub = (await A.subKategoriJatah(P))!.sub;
  id.subJatah = jatahSub.id;
  id.prb = (
    (await A.buat(G, "catat_belanja_pribadi", S.transaksi, {
      tanggal: HARI, no_bukti: "TR-004", sub_kategori_id: jatahSub.id, jumlah: 150_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
    })) as any
  ).id;
  id.bljP = (
    (await A.buat(P, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: HARI, no_bukti: "TR-005", sub_kategori_id: saprodi.id, jumlah: 20_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
    })) as any
  ).id;
});
afterAll(() => u?.tutup());

describe("potongHariIni: allowlist", () => {
  it("kunci DTO dan kunci butirnya tetap", async () => {
    const d = await dto(G);
    expect(Object.keys(d).sort()).toEqual([...KUNCI_DTO_HARI_INI].sort());
    expect(Object.keys(d.dana).sort()).toEqual(["cukup_hari", "hari_kritis", "hari_perhatian", "laju_per_hari", "nilai", "status", "talangan"]);
    expect(Object.keys(d.jatah).sort()).toEqual(["alasan_mati", "lewat", "per_minggu", "siap_tombol", "sisa", "terpakai_minggu_ini"]);
    expect(Object.keys(d.kasbon).sort()).toEqual(["banyak", "baris", "jumlah"]);
    expect(Object.keys(d.kasbon.baris[0]).sort()).toEqual(["alasan", "boleh_lunas", "id", "judul", "kuantitas", "nilai", "rinci", "satuan"]);
    expect(Object.keys(d.rencana[0]).sort()).toEqual(
      ["alasan", "bahan", "boleh_tandai", "href_ubah", "id", "judul", "jumlah_pekerja", "kurang_stok", "lahan", "pekerja_harian", "porsi_hok", "rinci", "tanggal"].sort(),
    );
    expect(Object.keys(d.rencana[0].bahan[0] ?? d.rencana[1].bahan[0]).sort()).toEqual(["bahan_id", "jumlah", "nama", "satuan", "sisa"]);
    expect(Object.keys(d.entri[0]).sort()).toEqual(["hok", "href", "id", "jenis", "judul", "lahan", "nilai", "nilai_sub", "rinci", "tanda"]);
    for (const p of d.perhatian) expect(Object.keys(p).sort()).toEqual(["berat", "kode", "teks"]);
    // Tidak ada id pengguna di DTO (pembuat rencana tidak dibocorkan).
    expect(JSON.stringify(d)).not.toContain(k.pemodal.id);
  });
});

describe("potongHariIni: yang terlihat Pengelola (§3.3)", () => {
  it("Operasional saja: kasbon Kas Pemodal tidak ada di DTO, total dihitung atas baris terlihat", async () => {
    const d = await dto(G);
    const teks = JSON.stringify(d);
    expect(teks).not.toContain(id.kasbonKas);
    expect(teks).not.toContain(KAS_URAIAN);
    expect(teks).not.toContain(String(KAS_JUMLAH));
    expect(d.kasbon.banyak).toBe(1);
    expect(d.kasbon.jumlah).toBe(800_000);
    expect(d.kasbon.baris[0]).toMatchObject({ id: id.kasbonDo, nilai: 800_000, kuantitas: 8 });
    expect(d.kasbon.baris[0].judul).toContain("L7");
    expect(d.kasbon.baris[0].rinci).toContain("dibayar di muka sejak 1 Desember");
  });

  it("baris Kas Pemodal yang lolos ke masukan tetap disaring projector", async () => {
    const hasil = await A.hitungUsaha(G, { hariIni: HARI });
    const m = await muatHariIni(G, HARI);
    const kas = (await A.ambil(P, S.transaksi, id.kasbonKas))!;
    const d = potongHariIni(G, hasil, HARI, { ...m, kasbon: [...m.kasbon, kas] });
    expect(JSON.stringify(d)).not.toContain(KAS_URAIAN);
    expect(d.kasbon.banyak).toBe(1);
  });

  it("Semua terbuka: kasbon Kas Pemodal muncul dan masuk total", async () => {
    await A.ubahPengaturanUsaha(P, A.SETELAN_CEPAT.semua_terbuka);
    await segarkan();
    try {
      const d = await dto(G);
      expect(d.kasbon.banyak).toBe(2);
      expect(d.kasbon.jumlah).toBe(800_000 + KAS_JUMLAH);
      expect(d.kasbon.baris.map((b) => b.id)).toContain(id.kasbonKas);
      // Terlihat tidak berarti boleh dilunasi: Tindakan catat_kas_pemodal tetap milik Pemodal (izin terpisah), jadi
      // projector menyembunyikan tombol, sama dengan penolakan server.
      const kas = d.kasbon.baris.find((b) => b.id === id.kasbonKas)!;
      expect(kas.boleh_lunas).toBe(false);
      expect(kas.alasan).toMatch(/Kas Pemodal/);
      expect(d.kasbon.baris.find((b) => b.id === id.kasbonDo)!.boleh_lunas).toBe(true);
      await expect(tandaiKasbonLunas(G, { id: id.kasbonKas }, { hariIni: HARI, kunci: "c".repeat(32) })).rejects.toBeInstanceOf(A.AksesDitolak);
    } finally {
      await A.ubahPengaturanUsaha(P, A.SETELAN_CEPAT.operasional_saja);
      await segarkan();
    }
  });

  it("dana memakai KA-6 (DO-5) dan ambang dari pengaturan", async () => {
    const hasil = await A.hitungUsaha(G, { hariIni: HARI });
    const d = await dto(G);
    expect(d.dana.nilai).toBe(hasil.inti.kartu.sisa_dana_operasional.nilai);
    expect(d.dana.cukup_hari).toBe(hasil.inti.dana.perkiraan_cukup_hari);
    expect(d.dana.hari_perhatian).toBe(hasil.data.pengaturan.ambang_sorotan.dana_perhatian_kali_laju);
  });
});

describe("potongHariIni: rencana", () => {
  it("rencana semua akun tampil, terlama dulu; rencana akun lain tidak bisa ditandai Pengelola", async () => {
    const d = await dto(G);
    expect(d.rencana.map((r) => r.id)).toEqual([id.rencanaG, id.rencanaP]);
    const milikP = d.rencana.find((r) => r.id === id.rencanaP)!;
    expect(milikP.boleh_tandai).toBe(false);
    expect(milikP.alasan).toMatch(/akun lain/);
    const milikG = d.rencana.find((r) => r.id === id.rencanaG)!;
    expect(milikG).toMatchObject({ boleh_tandai: true, alasan: null, lahan: "L7", jumlah_pekerja: 3, pekerja_harian: true });
    expect(milikG.bahan).toEqual([expect.objectContaining({ bahan_id: id.bahan, nama: "Pupuk Uji", jumlah: 10 })]);
    expect(milikG.kurang_stok).toMatch(/^Butuh 10 .*Pupuk Uji, sisa stok -2/);
    expect(milikG.href_ubah).toBe(`/k/${k.usaha}/catatan/kegiatan/${id.rencanaG}`);
    // Pemodal boleh menandai rencana siapa pun.
    const dp = await dto(P);
    expect(dp.rencana.every((r) => r.boleh_tandai)).toBe(true);
  });
});

describe("potongHariIni: jatah", () => {
  it("siap dengan sisa DO-11; terpakai minggu ini dari belanja pribadi (K-11)", async () => {
    const d = await dto(G);
    expect(d.jatah).toMatchObject({ per_minggu: 400_000, terpakai_minggu_ini: 150_000, sisa: 250_000, lewat: false, siap_tombol: true, alasan_mati: null });
  });

  it("jatah habis → 'Jatah minggu ini sudah terpakai'", async () => {
    const t = await A.buat(G, "catat_belanja_pribadi", S.transaksi, {
      tanggal: "2026-12-02", no_bukti: "TR-006", sub_kategori_id: id.subJatah, jumlah: 250_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
    });
    try {
      const d = await dto(G);
      expect(d.jatah).toMatchObject({ terpakai_minggu_ini: 400_000, sisa: 0, siap_tombol: false, alasan_mati: "Jatah minggu ini sudah terpakai" });
    } finally {
      await A.hapus(G, "catat_belanja_pribadi", S.transaksi, (t as any).id);
    }
  });

  it("melewati jatah → lewat dan masuk Perlu perhatian", async () => {
    const t = await A.buat(G, "catat_belanja_pribadi", S.transaksi, {
      tanggal: "2026-12-02", no_bukti: "TR-007", sub_kategori_id: id.subJatah, jumlah: 300_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
    });
    try {
      const d = await dto(G);
      expect(d.jatah.lewat).toBe(true);
      expect(d.perhatian.some((p) => p.kode === "W-JATAH")).toBe(true);
    } finally {
      await A.hapus(G, "catat_belanja_pribadi", S.transaksi, (t as any).id);
    }
  });

  it("sub jatah tidak ditandai → tombol mati dengan penjelasan sesuai peran", async () => {
    await A.ubah(P, "atur_usaha", S.sub_kategori, id.subJatah, { tanda_jatah: false });
    try {
      expect((await dto(G)).jatah).toMatchObject({ siap_tombol: false, alasan_mati: "Tombol jatah belum bisa dipakai: Pemodal belum menandai sub kategori jatah." });
      expect((await dto(P)).jatah.alasan_mati).toMatch(/Pengaturan › Daftar/);
    } finally {
      await A.ubah(P, "atur_usaha", S.sub_kategori, id.subJatah, { tanda_jatah: true });
    }
  });
});

describe("potongHariIni: perhatian dan entri", () => {
  it("pemakaian tanpa pembelian, lalu stok minus, masuk Perlu perhatian", async () => {
    const belum = (await dto(G)).perhatian.find((p) => p.kode === "ST-BELUM-DIBELI");
    expect(belum?.teks).toMatch(/^Pupuk Uji sudah dipakai 2 .*belum ada pembelian tercatat\.$/);
    const beli = await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: "2026-12-01", no_bukti: "TR-008", sub_kategori_id: id.saprodi, bahan_id: id.bahan, satuan_beli: "pakai", satuan_id: id.kg,
      kuantitas: 1, jumlah: 10_000, sumber_dana: "dana_operasional", lingkup_unit: "umum",
    });
    try {
      const d = await dto(G);
      const minus = d.perhatian.find((p) => p.kode === "ST-MINUS");
      expect(minus?.berat).toBe("kritis");
      expect(minus?.teks).toMatch(/^Stok Pupuk Uji minus 1 .*belum tercatat pembeliannya\.$/);
    } finally {
      await A.hapus(G, "catat_belanja_dana_operasional", S.transaksi, (beli as any).id);
    }
  });

  it("entri hari ini: hanya milik sendiri, bertanda KEG/BLJ/PRB, terbaru dulu, dengan alamat ubah", async () => {
    const d = await dto(G);
    const ids = d.entri.map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining([id.kegG, id.blj, id.prb]));
    expect(ids).not.toContain(id.bljP);
    const tanda = Object.fromEntries(d.entri.map((e) => [e.id, e.tanda]));
    expect(tanda[id.kegG]).toBe("KEG");
    expect(tanda[id.blj]).toBe("BLJ");
    expect(tanda[id.prb]).toBe("PRB");
    expect(d.entri.find((e) => e.id === id.prb)).toMatchObject({ nilai: 150_000, href: `/k/${k.usaha}/catatan/belanja/${id.prb}` });
  });

  it("awalHariIso: tengah malam WIB", () => {
    expect(awalHariIso("2026-12-03")).toBe("2026-12-02T17:00:00.000Z");
  });

  it("entri yang dicatat hari ini untuk tanggal lampau ikut (U-10); milik akun lain tidak", async () => {
    // Semua baris uji dicatat sekarang, jadi untuk hari ini (WIB) kasbon bertanggal 1 Desember termasuk entri.
    const sekarang = tanggalWib();
    const m = await muatHariIni(G, sekarang);
    const ids = m.transaksi_sendiri.map((t) => t.id);
    expect(ids).toContain(id.kasbonDo);
    expect(ids).not.toContain(id.kasbonKas);
    expect(ids).not.toContain(id.bljP);
    // Hari lain yang jauh: hanya baris bertanggal hari itu.
    const lain = await muatHariIni(G, "2020-01-01");
    expect(lain.transaksi_sendiri).toEqual([]);
  });
});

describe("isian lembar Tandai selesai (kontrak FormData → tandaiSelesai)", () => {
  it("pekerja harian '0' mengosongkan nilai, tanpa_bahan=1 menghapus bahan rencana, kunci sama → sekali tulis", async () => {
    const r = (await A.buat(G, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-02", status: "rencana", jumlah_pekerja: 2, pekerja_harian: true })) as any;
    await A.buat(G, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: r.id, bahan_id: id.bahan, jumlah: 1 });
    const fd = new FormData();
    fd.set("id", r.id);
    fd.set("tanggal", "2026-12-02");
    fd.set("jumlah_pekerja", "2");
    fd.set("pekerja_harian", "0");
    fd.set("porsi_hok", "");
    fd.set("tanpa_bahan", "1");
    const kunci = "a".repeat(32);
    const h1 = await tandaiSelesai(G, uraiFormData(fd), { hariIni: HARI, kunci });
    const h2 = await tandaiSelesai(G, uraiFormData(fd), { hariIni: HARI, kunci });
    expect(h2.ulang).toBe(true);
    expect(h1.tawaran).toBeUndefined(); // bukan pekerja harian → tanpa tawaran upah
    const baru = (await A.ambil(G, S.kegiatan, r.id))!;
    expect(baru).toMatchObject({ status: "selesai", pekerja_harian: false, jumlah_pekerja: 2 });
    expect(await A.daftar(G, S.pemakaian_bahan, { saring: eq(S.pemakaian_bahan.kegiatan_id, r.id) })).toEqual([]);
    // Kiriman kedua dengan kunci lain: ditolak sebagai "sudah ditandai selesai" (lembar menampilkannya sebagai galat).
    await expect(tandaiSelesai(G, uraiFormData(fd), { hariIni: HARI, kunci: "b".repeat(32) })).rejects.toThrow(/sudah ditandai selesai/);
    await A.hapus(G, "catat_kegiatan", S.kegiatan, r.id);
  });
});

describe("kebun baru tanpa isi awal (Dashboard Pemodal dan Hari ini tidak boleh jatuh)", () => {
  it("projector berjalan atas kebun kosong untuk kedua peran", async () => {
    const u2 = await dbUji();
    const k2 = await siapkanKebunKosong(u2.db);
    const p2 = await A.konteksUsaha(u2.db, k2.pemodal, k2.usaha);
    const g2 = await A.konteksUsaha(u2.db, k2.pengelola, k2.usaha);
    const hasilP = await A.hitungUsaha(p2, { hariIni: HARI });
    // Beranda Pemodal diganti Dashboard (Tahap 3): projector dashboard juga tidak jatuh pada kebun kosong.
    expect(potongDashboard(penontonDari(p2), hasilP, HARI, await muatDashboard(p2, HARI)).dana.nilai).toBe(0);
    const hasilG = await A.hitungUsaha(g2, { hariIni: HARI });
    const d = potongHariIni(g2, hasilG, HARI, await muatHariIni(g2, HARI));
    expect(d.dana).toMatchObject({ nilai: 0, talangan: 0 });
    expect(d.jatah.siap_tombol).toBe(false);
    expect(d.rencana).toEqual([]);
    expect(d.kasbon).toEqual({ baris: [], banyak: 0, jumlah: 0 });
    expect(d.entri).toEqual([]);
    expect(d.panel).toBeNull();
  });
});

describe("panel modul (Tanaman, K-12/K-15)", () => {
  // Masukan kait panel yang dipersempit (Tahap 5 F0, kritik bocor S-2): hasil modul, data modul, bahan dan satuan.
  const masukanPanel = (hasil: any) => ({ hasil, data_modul: null, data: { bahan: [], satuan: [] } });

  it("aman saat kosong", async () => {
    expect(panelHariIni(masukanPanel(null), HARI)).toBeNull();
    const kosong: any = { pantau: { siklus_id: null, unit: [], hst_kegiatan: [] }, jadwal: { siklus_id: null, baris: [], jadwal: [], butuh_bahan: [] } };
    expect(panelHariIni(masukanPanel(kosong), HARI)).toBeNull();
    // Kebun tanpa tanggal tanam: DTO panel null.
    expect((await dto(G)).panel).toBeNull();
  });

  it("lahan bertanggal tanam menampilkan umur, fase, dan panen", () => {
    const hasil: any = {
      pantau: {
        siklus_id: "s",
        hst_kegiatan: [],
        unit: [
          {
            unit_id: "u1", porsi_luas: 1, tanggal_tanam: "2026-11-01", hst: 32, umur_panen: { awal: 68, akhir: 75 },
            fase: { kode: "belum_tanam", fase_id: null },
            panen: { mulai: "2027-01-08", selesai: "2027-01-15", hari_menuju: 36, status: "menuju_panen", dari_rambut: false },
            kegiatan_terakhir: null, orang_hok: 0, orang_hok_per_1000: null, rencana_belum_selesai: 0,
          },
          {
            unit_id: "u2", porsi_luas: 1, tanggal_tanam: null, hst: null, umur_panen: { awal: null, akhir: null },
            fase: { kode: "belum_ada_tanggal_tanam", fase_id: null },
            panen: { mulai: null, selesai: null, hari_menuju: null, status: "belum_diketahui", dari_rambut: false },
            kegiatan_terakhir: null, orang_hok: 0, orang_hok_per_1000: null, rencana_belum_selesai: 0,
          },
        ],
      },
      jadwal: { siklus_id: "s", baris: [], butuh_bahan: [], jadwal: [{ timeline_id: "t", unit_id: "u1", tanggal: HARI, kebutuhan_bahan: 2.5, hok: 3 }] },
    };
    const p = panelHariIni(masukanPanel(hasil), HARI)!;
    expect(p.unit).toEqual([{ unit_id: "u1", umur: 32, fase: "Belum tanam", panen: "Menuju panen mulai 8 Jan, 36 hari lagi", rambut: null }]);
    // Tahap 6 W-4: entri belum tertaut membawa href_catat RELATIF (inti memasang dasar dan gerbang).
    expect(p.jadwal).toEqual([
      {
        unit_id: "u1",
        uraian: "Kegiatan dari timeline",
        keterangan: "kebutuhan bahan 2,5 · 3 HOK",
        href_catat: `/catatan/kegiatan?dari=jadwal&baris=t&lahan=u1&tanggal=${HARI}`,
        status_catat: null,
      },
    ]);
  });
});

/**
 * Panel Tanaman Tahap 5 (slice JP; §5.4, D-16, D-23; catatan kebun kosong H3/H4): nama fase, kegiatan, bahan, satuan
 * dosis, jenis kerja, dan satuan HOK dari data (nama buatan); tombol keluar rambut mengikuti syarat Lahan; inti
 * menambah dasar kebun dan gerbang izin/kunci musim.
 */
describe("panel Tanaman Tahap 5 (JP)", () => {
  const TANAM = "2026-10-24"; // HST 40 pada HARI.
  const NAMA = { fase: "Tunas-uji", fasePanen: "Petik-uji", bahan: "Pupuk Alfa", pakai: "takar", kemasan: "karung", hok: "orang-hari", kerja: "Siram", kegiatan: "Siram Alfa" };

  function unitPantau(unit_id: string, o: Record<string, unknown> = {}) {
    return {
      unit_id, porsi_luas: 1, tanggal_tanam: TANAM, hst: 40, umur_panen: { awal: 60, akhir: 70 },
      fase: { kode: "fase", fase_id: "f2" },
      panen: { mulai: "2026-12-23", selesai: "2027-01-02", hari_menuju: 20, status: "menuju_panen", dari_rambut: false },
      kegiatan_terakhir: null, orang_hok: 0, orang_hok_per_1000: null, rencana_belum_selesai: 0,
      ...o,
    };
  }
  function masukan(unit_id: string, o: { rambut?: string | null; tandaRambut?: boolean; unit?: Record<string, unknown> } = {}) {
    return {
      hasil: {
        pantau: { siklus_id: "s", hst_kegiatan: [], unit: [unitPantau(unit_id, o.unit)] },
        jadwal: { siklus_id: "s", baris: [], butuh_bahan: [], jadwal: [{ timeline_id: "t1", unit_id, tanggal: HARI, kebutuhan_bahan: 30, hok: 1.5 }] },
      },
      data_modul: {
        tanam: [{ id: "tn", siklus_id: "s", unit_id, tanggal_tanam: TANAM, tanggal_keluar_rambut: o.rambut ?? null, varietas: "rahasia-varietas", catatan: "rahasia-catatan" }],
        parameter_tanam: [],
        fase_tanam: [
          { id: "f2", siklus_id: "s", nama: NAMA.fase, hst_mulai: 10, tanda_panen: false, tanda_rambut: false, urutan: 1 },
          { id: "fr", siklus_id: "s", nama: "Rambut-uji", hst_mulai: 35, tanda_panen: false, tanda_rambut: o.tandaRambut ?? true, urutan: 2 },
          { id: "fp", siklus_id: "s", nama: NAMA.fasePanen, hst_mulai: 60, tanda_panen: true, tanda_rambut: false, urutan: 3 },
        ],
        jenis_kerja: [{ id: "j1", nama: NAMA.kerja, cara_hok: "per_luas", tangki_per_orang_per_hok: null, tangki_per_1000: null, hok_per_1000: 1, urutan: 1, aktif: true }],
        timeline: [
          { id: "t1", siklus_id: "s", urutan: 1, hst: 40, fase_id: "f2", kegiatan: NAMA.kegiatan, bahan_id: "b1", dosis_per_1000: 3, satuan_dosis: "kemasan", tangki_per_1000: null, jenis_kerja_id: "j1" },
        ],
      },
      data: {
        bahan: [{ id: "b1", nama: NAMA.bahan, satuan_pakai_id: "sp", kemasan_beli_id: "sk", isi_per_kemasan: 50, batas_menipis: null, stok_awal: 0, urutan: 1, aktif: true }],
        satuan: [
          { id: "sp", nama: NAMA.pakai, tanda_hok: false, urutan: 1, aktif: true },
          { id: "sk", nama: NAMA.kemasan, tanda_hok: false, urutan: 2, aktif: true },
          { id: "sh", nama: NAMA.hok, tanda_hok: true, urutan: 3, aktif: true },
        ],
      },
    } as any;
  }

  it("nama dari data: fase, kegiatan, bahan + satuan dosis kemasan, jenis kerja, satuan HOK", () => {
    const p = panelHariIni(masukan("u1"), HARI)!;
    expect(p.unit[0]).toMatchObject({ unit_id: "u1", umur: 40, fase: NAMA.fase });
    expect(p.jadwal).toEqual([
      {
        unit_id: "u1",
        uraian: NAMA.kegiatan,
        keterangan: `${NAMA.bahan} 30 ${NAMA.kemasan} · ${NAMA.kerja} · 1,5 ${NAMA.hok}`,
        href_catat: `/catatan/kegiatan?dari=jadwal&baris=t1&lahan=u1&tanggal=${HARI}`,
        status_catat: null,
      },
    ]);
    // Kode 'panen' memakai nama fase bertanda panen milik pengguna.
    const panen = panelHariIni(masukan("u1", { unit: { fase: { kode: "panen", fase_id: "fp" } } }), HARI)!;
    expect(panen.unit[0].fase).toBe(NAMA.fasePanen);
    // Varietas dan catatan tanam tidak pernah sampai ke panel.
    expect(JSON.stringify(p)).not.toMatch(/rahasia/);
  });

  it("tombol keluar rambut: syarat sama dengan Lahan; href relatif dasar kebun", () => {
    expect(panelHariIni(masukan("u1"), HARI)!.unit[0].rambut).toEqual({ href: "/lahan/u1?musim=s" });
    // Sudah ada tanggal keluar rambut, tidak ada fase bertanda rambut, HST belum sampai, atau panen lewat → tidak ada.
    expect(panelHariIni(masukan("u1", { rambut: "2026-11-30" }), HARI)!.unit[0].rambut).toBeNull();
    expect(panelHariIni(masukan("u1", { tandaRambut: false }), HARI)!.unit[0].rambut).toBeNull();
    expect(panelHariIni(masukan("u1", { unit: { hst: 20 } }), HARI)!.unit[0].rambut).toBeNull();
    expect(panelHariIni(masukan("u1", { unit: { panen: { mulai: null, selesai: null, hari_menuju: null, status: "lewat", dari_rambut: false } } }), HARI)!.unit[0].rambut).toBeNull();
  });

  it("DTO Hari ini: inti memasang dasar kebun, siklus, dan tanggal paling awal; musim terkunci → tanpa tombol", async () => {
    const asli = await A.hitungUsaha(G, { hariIni: HARI });
    const m = masukan(id.lahan);
    const hasil = (tutup: boolean) =>
      ({
        ...asli,
        data: {
          ...asli.data,
          ...m.data,
          pengaturan: { ...asli.data.pengaturan, siklus_berjalan_id: "s" },
          tutup_buku: tutup ? [{ ...(asli.data.tutup_buku[0] ?? {}), siklus_id: "s" }] : [],
        },
        modul: m.hasil,
        data_modul: m.data_modul,
      }) as any;
    const masuk = await muatHariIni(G, HARI);
    const p = potongHariIni(G, hasil(false), HARI, masuk).panel!;
    expect(p.unit[0]).toMatchObject({ unit_id: id.lahan, lahan: "L7", fase: NAMA.fase });
    expect(p.unit[0].rambut).toEqual({ href: `/k/${G.usaha_id}/lahan/${id.lahan}?musim=s`, siklus_id: "s", min: "2026-10-25" });
    expect(potongHariIni(G, hasil(true), HARI, masuk).panel!.unit[0].rambut).toBeNull();
  });

  /** Masukan dengan satu lahan bertanggal (u1) dan lahan ikut tanpa tanggal (u2, u3), plus u4 yang tidak ikut. */
  function masukanTanpaTanggal(unitDated: string, ikutTanpa: string[], tidakIkut: string[] = []) {
    const m = masukan(unitDated);
    const kosong = { tanggal_tanam: null, hst: null, fase: { kode: "belum_ada_tanggal_tanam", fase_id: null } };
    m.hasil.pantau.unit.push(...[...ikutTanpa, ...tidakIkut].map((u) => unitPantau(u, kosong)));
    m.data_modul.tanam.push(...ikutTanpa.map((u) => ({ id: `tn-${u}`, siklus_id: "s", unit_id: u, tanggal_tanam: null, tanggal_keluar_rambut: null, varietas: null, catatan: null })));
    return m;
  }

  it("S-3: panel menyebut lahan ikut musim yang belum bertanggal tanam (bukan lahan yang tidak ikut); href relatif", () => {
    const p = panelHariIni(masukanTanpaTanggal("u1", ["u2", "u3"], ["u4"]), HARI)!;
    expect(p.unit.map((x) => x.unit_id)).toEqual(["u1"]);
    expect(p.tanpa_tanggal).toEqual({ unit_id: ["u2", "u3"], href: "/lahan?musim=s" });
    // Semua lahan ikut bertanggal → tanpa baris.
    expect(panelHariIni(masukan("u1"), HARI)!.tanpa_tanggal).toBeUndefined();
  });

  it("S-3: inti memberi kode lahan; tautan hanya bila boleh catat_tanam dan musim tidak terkunci; tampilan menulis barisnya", async () => {
    const asli = await A.hitungUsaha(G, { hariIni: HARI });
    const m = masukanTanpaTanggal(id.lahan, ["tak-dikenal"]);
    const hasil = (tutup: boolean) =>
      ({
        ...asli,
        data: { ...asli.data, ...m.data, pengaturan: { ...asli.data.pengaturan, siklus_berjalan_id: "s" }, tutup_buku: tutup ? [{ ...(asli.data.tutup_buku[0] ?? {}), siklus_id: "s" }] : [] },
        modul: m.hasil,
        data_modul: m.data_modul,
      }) as any;
    const masuk = await muatHariIni(G, HARI);
    const p = potongHariIni(G, hasil(false), HARI, masuk).panel!;
    expect(p.tanpa_tanggal).toEqual({ lahan: ["?"], href: `/k/${G.usaha_id}/lahan?musim=s` });
    expect(potongHariIni(G, hasil(true), HARI, masuk).panel!.tanpa_tanggal).toEqual({ lahan: ["?"], href: null });

    const { KartuPanelModul } = await import("@/app/k/[usahaId]/_hari-ini/tampilan");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const panel = { ...p, tanpa_tanggal: { lahan: ["L1", "L3"], href: "/k/u/lahan?musim=s" } };
    const html = renderToStaticMarkup(createElement(KartuPanelModul, { panel }));
    expect(html).toContain("Belum ada tanggal tanam: L1, L3");
    expect(html).toMatch(/<a [^>]*href="\/k\/u\/lahan\?musim=s"[^>]*>Isi ›<\/a>/);
    const teks = renderToStaticMarkup(createElement(KartuPanelModul, { panel: { ...panel, tanpa_tanggal: { lahan: ["L1"], href: null } } }));
    expect(teks).toContain("Belum ada tanggal tanam: L1");
    expect(teks).not.toContain("Isi ›");
  });
});

/**
 * Tahap 6 (rancangan §8.7 TJ; D-26, W-3, W-4; kritik BB-8): spanduk kebun belum siap, baris Perlu perhatian dari TL-11
 * (tanpa duplikat terhadap ST-MINUS, ST-BELUM-DIBELI, dan kurang_stok rencana hari ini), Catat dari jadwal di panel.
 * Hasil hitung kebun uji ditambah bahan sintetis dan hasil modul buatan (fungsi proyektor murni atas `hasil`).
 */
describe("Hari ini Tahap 6 (TJ)", () => {
  it("kebun_siap: Pemodal selalu true; Pengelola mengikuti predikat F0 kebunSiap; spanduk di atas formulir", async () => {
    const { kebunSiap } = await import("@/inti/tampil/persiapan");
    const hasil = await A.hitungUsaha(G, { hariIni: HARI });
    expect((await dto(P)).kebun_siap).toBe(true);
    expect((await dto(G)).kebun_siap).toBe(kebunSiap({ musim: hasil.data.siklus, lahan: hasil.data.unit, kategori: hasil.data.kategori }));
    // Tanpa musim terbuka: Pengelola melihat spanduk.
    const tanpaMusim = { ...hasil, data: { ...hasil.data, siklus: hasil.data.siklus.map((s) => ({ ...s, status: "rencana" as const })) } } as any;
    expect(potongHariIni(G, tanpaMusim, HARI, await muatHariIni(G, HARI)).kebun_siap).toBe(false);
    expect(potongHariIni(P, tanpaMusim, HARI, await muatHariIni(P, HARI)).kebun_siap).toBe(true);

    const { SpandukBelumSiap } = await import("@/app/k/[usahaId]/_hari-ini/tampilan");
    const { TEKS_SPANDUK_BELUM_SIAP } = await import("@/inti/tampil/persiapan");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    expect(renderToStaticMarkup(createElement(SpandukBelumSiap, { siap: false }))).toContain(TEKS_SPANDUK_BELUM_SIAP.ket);
    expect(renderToStaticMarkup(createElement(SpandukBelumSiap, { siap: true }))).toBe("");
  });

  it("TL-11: satu baris per bahan kurang; tanpa duplikat ST-MINUS / ST-BELUM-DIBELI / kurang_stok rencana hari ini; butuh 0 dilewati", async () => {
    const asli = await A.hitungUsaha(G, { hariIni: HARI });
    const masuk = await muatHariIni(G, HARI);
    const hasil = structuredClone(asli) as any;
    const bahan = (idb: string, nama: string) => ({ ...hasil.data.bahan.find((b: any) => b.id === id.bahan), id: idb, nama, batas_menipis: null });
    hasil.data.bahan.push(bahan("bX", "Bahan-TL-X"), bahan("bY", "Bahan-TL-Y"), bahan("bZ", "Bahan-TL-Z"), bahan("bW", "Bahan-TL-W"));
    const stok = (bahan_id: string, sisa: number, status: string) => ({ ...hasil.inti.stok.bahan[0], bahan_id, sisa, status });
    hasil.inti.stok.bahan.push(stok("bX", 0, "belum_dibeli"), stok("bY", -1, "minus"), stok("bZ", 1, "cukup"), stok("bW", -4, "minus"));
    // Rencana hari ini memakai Z melebihi sisa → kurang_stok rencana sudah menyebut Z.
    const rencanaZ = { ...masuk.kegiatan.find((x) => x.status === "rencana")!, id: "kz", tanggal: HARI, unit_id: null };
    hasil.data.pemakaian_bahan.push({ id: "pz", kegiatan_id: "kz", bahan_id: "bZ", jumlah: 5 });
    const kurang = (bahan_id: string, butuh: number, sisa: number) => ({ bahan_id, butuh, sisa_stok: sisa, kurang: butuh - sisa, belum_diketahui: 0 });
    hasil.modul = {
      pantau: { siklus_id: null, unit: [], hst_kegiatan: [] },
      jadwal: {
        siklus_id: null, baris: [], butuh_bahan: [], terlewat: [], berikutnya: null,
        jadwal: [{ timeline_id: "t", unit_id: id.lahan, tanggal: HARI, kebutuhan_bahan: 1, hok: null, kegiatan_id: null, status_catat: null }],
        // id.bahan: sudah punya baris ST (minus/belum dibeli dengan sisa < 0) dari kebun uji.
        kurang_hari_ini: [kurang("bX", 3, 0), kurang("bY", 2, -1), kurang("bZ", 5, 1), kurang(id.bahan, 4, -2), { ...kurang("bW", 0, -4), belum_diketahui: 1 }],
      },
    };
    hasil.data_modul = { tanam: [], parameter_tanam: [], fase_tanam: [], jenis_kerja: [], timeline: [], abaikan: [] };
    // Catat dari jadwal hanya dengan musim berjalan yang tidak terkunci.
    hasil.data.pengaturan.siklus_berjalan_id = "s";
    hasil.data.tutup_buku = [];
    const d = potongHariIni(G, hasil, HARI, { ...masuk, kegiatan: [...masuk.kegiatan, rencanaZ as any] });
    const tl = d.perhatian.filter((x) => x.kode === "TL-KURANG-HARI-INI");
    expect(tl.map((x) => x.teks)).toEqual([`Hari ini butuh 3 ${await namaSatuan()} Bahan-TL-X, sisa stok 0 ${await namaSatuan()}.`]);
    expect(tl[0].berat).toBe("perhatian");
    // Baris TL sesudah baris stok, sebelum W-JATAH.
    const kode = d.perhatian.map((x) => x.kode);
    expect(kode.indexOf("TL-KURANG-HARI-INI")).toBeGreaterThan(kode.lastIndexOf("ST-MINUS"));
    if (kode.includes("W-JATAH")) expect(kode.indexOf("TL-KURANG-HARI-INI")).toBeLessThan(kode.indexOf("W-JATAH"));
    // Panel: Catat dari jadwal (relatif kait → berawalan dasar kebun) untuk Pengelola catat_kegiatan.
    expect(d.panel!.jadwal[0]).toMatchObject({
      href_catat: `/k/${G.usaha_id}/catatan/kegiatan?dari=jadwal&baris=t&lahan=${id.lahan}&tanggal=${HARI}`,
      status_catat: null,
    });
    // Musim berjalan terkunci (tutup buku) → tanpa tautan Catat.
    hasil.data.tutup_buku = [{ ...(asli.data.tutup_buku[0] ?? {}), siklus_id: "s" }];
    expect(potongHariIni(G, hasil, HARI, masuk).panel!.jadwal[0].href_catat).toBeNull();
  });

  it("panel: entri tertaut → chip Sudah dicatat tanpa Catat (tampilan)", async () => {
    const { KartuPanelModul } = await import("@/app/k/[usahaId]/_hari-ini/tampilan");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const panel = {
      judul: "Tanaman", istilah_umur: "HST", unit: [], catatan: null, tanpa_tanggal: null,
      jadwal: [
        { lahan: "L1", uraian: "Siram", keterangan: null, href_catat: null, status_catat: "selesai" as const },
        { lahan: "L2", uraian: "Pupuk", keterangan: null, href_catat: "/k/u/catatan/kegiatan?dari=jadwal&baris=t2", status_catat: null },
      ],
    };
    const html = renderToStaticMarkup(createElement(KartuPanelModul, { panel }));
    expect(html).toContain("Sudah dicatat");
    expect((html.match(/>Catat</g) ?? []).length).toBe(1);
  });
});

async function namaSatuan() {
  return (await A.ambil(P, S.satuan, id.kg))!.nama;
}
