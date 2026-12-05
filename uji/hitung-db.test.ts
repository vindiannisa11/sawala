/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Mesin hitung dari basis data: kebun kecil dibangun lewat lapisan akses (A.buat) di basis data sementara, lalu
 * muatDataHitung(kx) → hitungInti dibandingkan dengan hitungInti atas DataHitung yang disusun tangan dari baris yang
 * sama (urutan pencatatan sama). Juga: Pengelola boleh memuat (lihat_laporan), bukan anggota tidak.
 *
 * Kebun B dari siapkanDuaKebun dibuat tanpa isi awal, sehingga seluruh isinya berasal dari berkas ini.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { hitungInti, AMBANG_BAWAAN, type DataHitung, type HasilHitungInti } from "@/inti/hitung";
import { masukanIntiTanaman, DATA_TANAMAN_KOSONG, type DataTanaman } from "@/modul/tanaman/hitung";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun } from "./bantu/kebun";

const HARI_INI = "2026-12-08";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let kx: A.Konteks;
let tangan: DataHitung;
let dariDb: DataHitung;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  const kxAwal = k.kxB;

  /** Mencatat satu baris lewat lapisan akses; mengembalikan baris bentuk DataHitung (id + nilai yang dicatat). */
  const catat = async <R extends Record<string, unknown>>(tindakan: A.Tindakan, tabel: any, nilai: R): Promise<R & { id: string }> => {
    const r: any = await A.buat(kxAwal, tindakan, tabel, nilai as any);
    return { id: r.id as string, ...nilai };
  };

  const l1 = await catat("atur_usaha", S.unit, { kode: "L1", nama: null, kepemilikan: "milik" as const, ukuran: 1000, aktif: true, urutan: 0 });
  const l2 = await catat("atur_usaha", S.unit, { kode: "L2", nama: null, kepemilikan: "sewa" as const, ukuran: 2000, aktif: true, urutan: 1 });
  const th = await catat("atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  const siklusDasar = { komoditas: null, tahun_usaha_id: th.id, tanggung_biaya_bersama: true, tanggal_tutup: null, gagal_panen: false };
  const persiapan = await catat("kelola_musim", S.siklus, {
    ...siklusDasar, nama: "Persiapan", jenis: "persiapan" as const, status: "terbuka" as const, tanggal_buka: "2026-11-20", urutan: 0,
  });
  const mh = await catat("kelola_musim", S.siklus, {
    ...siklusDasar, nama: "Musim Uji", jenis: "produksi" as const, status: "terbuka" as const, tanggal_buka: "2026-12-01", urutan: 1,
  });
  const katSaprodi = await catat("atur_usaha", S.kategori, { nama: "K Saprodi", peran: "saprodi" as const, urutan: 0, aktif: true });
  const katTk = await catat("atur_usaha", S.kategori, { nama: "K Tenaga", peran: "tenaga_kerja" as const, urutan: 1, aktif: true });
  const katUmum = await catat("atur_usaha", S.kategori, { nama: "K Umum", peran: null, urutan: 2, aktif: true });
  const subPupuk = await catat("atur_usaha", S.sub_kategori, { kategori_id: katSaprodi.id, nama: "S Pupuk", jenis: "biaya_usahatani" as const, urutan: 0, aktif: true });
  const subUpah = await catat("atur_usaha", S.sub_kategori, { kategori_id: katTk.id, nama: "S Upah", jenis: "biaya_usahatani" as const, urutan: 1, aktif: true });
  const subUmum = await catat("atur_usaha", S.sub_kategori, { kategori_id: katUmum.id, nama: "S Umum", jenis: "biaya_umum" as const, urutan: 2, aktif: true });
  const kg = await catat("atur_usaha", S.satuan, { nama: "kg", tanda_hok: false, urutan: 0, aktif: true });
  const hok = await catat("atur_usaha", S.satuan, { nama: "HOK", tanda_hok: true, urutan: 1, aktif: true });
  const bahan = await catat("atur_usaha", S.bahan, {
    nama: "Pupuk X", satuan_pakai_id: kg.id, kemasan_beli_id: null, isi_per_kemasan: null, batas_menipis: 10, stok_awal: 0, urutan: 0, aktif: true,
  });
  const jk = await catat("atur_usaha", S.jenis_kegiatan, { nama: "Pemupukan", tanda_olah_lahan: false, urutan: 0, aktif: true });

  const dana = [
    await catat("kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-01", jumlah: 1_000_000, uraian: null }),
    await catat("kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-05", jumlah: 250_000, uraian: "tambahan" }),
  ];
  const hutang = await catat("kelola_dana_hutang", S.hutang, {
    tanggal: "2026-12-01", pihak: "Toko", uraian: null, jumlah_awal: 500_000, jatuh_tempo: "2026-12-20", terkait: "lainnya" as const,
    tahun_usaha_id: null, unit_id: null, transaksi_asal_id: null,
  });

  const trxDasar = {
    uraian: null, satuan_id: null, kuantitas: null, harga_satuan: null, status: "lunas" as const, dibayar_ke: null,
    sumber_dana: "kas_pemodal" as const, bahan_id: null, satuan_beli: null, hutang_id: null, aset_id: null, tahun_usaha_id: null,
  };
  const transaksi = [
    await catat("catat_kas_pemodal", S.transaksi, {
      ...trxDasar, tanggal: "2026-11-25", no_bukti: "TR-1", sub_kategori_id: subPupuk.id, lingkup_unit: "unit" as const, unit_id: l1.id,
      siklus_id: persiapan.id, jumlah: 300_000,
    }),
    await catat("catat_kas_pemodal", S.transaksi, {
      ...trxDasar, tanggal: "2026-12-02", no_bukti: "TR-2", sub_kategori_id: subPupuk.id, lingkup_unit: "unit" as const, unit_id: l1.id,
      siklus_id: mh.id, satuan_id: kg.id, kuantitas: 50, harga_satuan: 3_000, jumlah: 150_000, bahan_id: bahan.id, satuan_beli: "pakai" as const,
    }),
    await catat("catat_belanja_dana_operasional", S.transaksi, {
      ...trxDasar, tanggal: "2026-12-03", no_bukti: "TR-3", sub_kategori_id: subUmum.id, lingkup_unit: "umum" as const, unit_id: null,
      siklus_id: null, jumlah: 75_000, sumber_dana: "dana_operasional" as const,
    }),
    await catat("catat_kas_pemodal", S.transaksi, {
      ...trxDasar, tanggal: "2026-12-04", no_bukti: "TR-4", sub_kategori_id: subPupuk.id, lingkup_unit: "umum" as const, unit_id: null,
      siklus_id: mh.id, jumlah: 200_000, status: "cicilan_hutang" as const, hutang_id: hutang.id,
    }),
    await catat("catat_belanja_dana_operasional", S.transaksi, {
      ...trxDasar, tanggal: "2026-12-05", no_bukti: "TR-5", sub_kategori_id: subUpah.id, lingkup_unit: "unit" as const, unit_id: l2.id,
      siklus_id: mh.id, satuan_id: hok.id, kuantitas: 2, harga_satuan: 100_000, jumlah: 200_000, sumber_dana: "dana_operasional" as const,
    }),
  ];
  // rujukan_modul (Tahap 6 D-27): kolom inti generik, null untuk kegiatan tanpa kaitan baris modul.
  const kegiatanDasar = { jenis_kegiatan_id: jk.id, kondisi: null, pekerja_harian: true, rujukan_modul: null };
  const kegiatan = [
    await catat("catat_kegiatan", S.kegiatan, {
      ...kegiatanDasar, tanggal: "2026-12-02", unit_id: l1.id, uraian: "Pupuk dasar", jumlah_pekerja: 2, porsi_hok: 1, status: "selesai" as const,
    }),
    await catat("catat_kegiatan", S.kegiatan, {
      ...kegiatanDasar, tanggal: "2026-12-10", unit_id: l2.id, uraian: "Rencana pupuk", jumlah_pekerja: null, porsi_hok: null, status: "rencana" as const,
    }),
  ];
  const pemakaian = [await catat("catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: kegiatan[0].id, bahan_id: bahan.id, jumlah: 20 })];
  const tanam = await catat("atur_usaha", T.tanam, { siklus_id: mh.id, unit_id: l1.id, tanggal_tanam: "2026-12-02", tanggal_keluar_rambut: null });

  await A.ubahPengaturanUsaha(kxAwal, { siklus_berjalan_id: mh.id });
  kx = await A.konteksUsaha(u.db, k.pemodalB, k.usahaB);

  tangan = {
    usaha_id: k.usahaB,
    pengaturan: {
      upah_per_hok: 100_000,
      porsi_pengelola: 0.5,
      potong_biaya_umum: true,
      potong_penyusutan: true,
      perlakuan_rugi: "dibawa",
      jatah_pribadi_per_minggu: 400_000,
      siklus_per_tahun: 3,
      masa_manfaat_persiapan_milik_tahun: 5,
      siklus_berjalan_id: mh.id,
      ambang_sorotan: { ...AMBANG_BAWAAN },
    },
    unit: [l1, l2],
    tahun_usaha: [th],
    siklus: [persiapan, mh],
    kategori: [katSaprodi, katTk, katUmum],
    sub_kategori: [subPupuk, subUpah, subUmum],
    satuan: [kg, hok],
    bahan: [bahan],
    jenis_kegiatan: [jk],
    transaksi,
    dana_operasional: dana,
    hutang: [hutang],
    aset: [],
    penjualan: [],
    kegiatan,
    pemakaian_bahan: pemakaian,
    anggaran_pos: [],
    anggaran_pos_unit: [],
    tutup_buku: [],
    pembayaran_bagi_hasil: [],
    masukan_modul: { keikutsertaan: null, unit_belum_mulai: null },
  };
  const tanaman: DataTanaman = { ...DATA_TANAMAN_KOSONG, tanam: [tanam] };
  tangan.masukan_modul = masukanIntiTanaman(tanaman, tangan);

  dariDb = await A.muatDataHitung(kx);
});
afterAll(() => u?.tutup());

describe("mesin hitung dari basis data (muatDataHitung → hitungInti)", () => {
  it("DataHitung yang dimuat sama dengan yang disusun tangan (urutan pencatatan, pengaturan, masukan modul)", () => {
    expect(dariDb).toEqual(tangan);
    // L1 sudah bertanggal tanam; L2 aktif tanpa baris tanam pada musim berjalan, jadi tanpa tanggal tanam (SR-7, PL-4).
    expect(dariDb.masukan_modul).toEqual({
      keikutsertaan: [{ siklus_id: tangan.siklus[1].id, unit_id: tangan.unit[0].id }],
      unit_belum_mulai: [tangan.unit[1].id],
    });
  });

  it("angka mesin sama dengan hitungInti atas data tangan", () => {
    const opsi = { hariIni: HARI_INI, setia: false };
    const h: HasilHitungInti = hitungInti(dariDb, opsi);
    const t: HasilHitungInti = hitungInti(tangan, opsi);
    // Beberapa angka utama, lalu seluruh hasil.
    expect(h.transaksi.total).toBe(t.transaksi.total);
    expect(h.transaksi.total).toBe(925_000);
    expect(h.dana.sisa).toBe(t.dana.sisa);
    expect(h.dana.sisa).toBe(1_250_000 - 75_000 - 200_000);
    expect(h.hutang.total_sisa).toBe(t.hutang.total_sisa);
    expect(h.hutang.total_sisa).toBe(300_000);
    expect(h.tenaga_kerja).toEqual(t.tenaga_kerja);
    expect(h.stok).toEqual(t.stok);
    expect(h.laba).toEqual(t.laba);
    expect(h).toEqual(t);
  });

  it("hitungUsaha memberi hasil inti yang sama dan menjalankan modul Tanaman", async () => {
    const r = await A.hitungUsaha(kx, { hariIni: HARI_INI });
    expect(r.inti).toEqual(hitungInti(tangan, { hariIni: HARI_INI, setia: false }));
    expect(r.modul).not.toBeNull();
  });

  it("Pengelola boleh memuat (lihat_laporan) dan mendapat data yang sama", async () => {
    const und = await A.buatUndanganAnggota(kx, { peran: "pengelola", nama_usulan: "Pengelola B" });
    const sesi = await A.terimaUndanganAkunBaru(u.db, und.token, { nama: "Pengelola B", pengenal: "0815 5555 6666", sandi: "sandi-rahasia-3" });
    const pengelola = (await A.penggunaDariToken(u.db, sesi.token))!;
    const kxP = await A.konteksUsaha(u.db, pengelola, k.usahaB);
    expect(A.boleh(kxP.peran, kxP.pengaturan, "lihat_laporan")).toBe(true);
    expect(await A.muatDataHitung(kxP)).toEqual(tangan);
  });

  it("bukan anggota tidak mendapat konteks, sehingga tidak bisa memuat", async () => {
    await expect(A.konteksUsaha(u.db, k.pemodalA, k.usahaB)).rejects.toBeInstanceOf(A.AksesDitolak);
    await expect(A.konteksUsaha(u.db, k.pengelolaA, k.usahaB)).rejects.toBeInstanceOf(A.AksesDitolak);
  });
});
