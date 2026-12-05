/* eslint-disable @typescript-eslint/no-explicit-any */
import { getTableName } from "drizzle-orm";
import type { Db } from "@/inti/akses/db";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { tulisAngkaTutupBuku, type AngkaTutupBuku } from "@/inti/hitung";

/** Angka tutup buku yang sah (BH-9) dengan semua nilai 0, untuk baris uji. */
export const ANGKA_TUTUP_BUKU_NOL: AngkaTutupBuku = {
  versi: 1,
  laba: {
    penerimaan_bersih: 0,
    bu_langsung: 0,
    beban_persiapan: 0,
    bagian_sewa: 0,
    laba_usahatani: 0,
    panen_kg: 0,
    biaya_pokok_per_kg: null,
    biaya_umum_musim: 0,
    beban_persiapan_rinci: [],
    bagian_sewa_rinci: [],
    biaya_umum_rinci: [],
  },
  bagi_hasil: {
    bagian_biaya_umum: 0,
    penyusutan: 0,
    laba_musim: 0,
    saldo_rugi_awal: 0,
    dasar_bagi: 0,
    saldo_rugi_akhir: 0,
    bagian_pengelola: 0,
    bagian_pemodal: 0,
    keterangan: "siap_dibagi",
    saldo_piutang: null,
    piutang_dipotong: null,
    dibayarkan: null,
    saldo_piutang_sesudah: null,
  },
};

/** Dua kebun, masing-masing dengan Pemodal dan Pengelola yang masuk lewat undangan. */
export async function siapkanDuaKebun(db: Db) {
  const adminId = await A.buatAdminSitus(db, { nama: "Admin", pengenal: "admin@contoh.test" });
  const admin = { id: adminId, nama: "Admin", pengenal_masuk: "admin@contoh.test", admin_situs: true };

  async function pemodalBaru(nama: string, pengenal: string) {
    const { token } = await A.buatUndanganPemodalBaru(db, admin, nama);
    const sesi = await A.terimaUndanganAkunBaru(db, token, { nama, pengenal, sandi: "sandi-rahasia-1" });
    const p = (await A.penggunaDariToken(db, sesi.token))!;
    return p;
  }
  const pemodalA = await pemodalBaru("Pemodal A", "pemodal.a@contoh.test");
  const pemodalB = await pemodalBaru("Pemodal B", "0812-1111-2222");
  const usahaA = await A.buatUsaha(db, pemodalA, { nama: "Kebun A", modul: "tanaman", isi_awal: "jagung_manis" });
  const usahaB = await A.buatUsaha(db, pemodalB, { nama: "Kebun B", modul: "tanaman", isi_awal: null });
  const kxA = await A.konteksUsaha(db, pemodalA, usahaA);
  const kxB = await A.konteksUsaha(db, pemodalB, usahaB);

  const undA = await A.buatUndanganAnggota(kxA, { peran: "pengelola", nama_usulan: "Pengelola A" });
  const sesiPA = await A.terimaUndanganAkunBaru(db, undA.token, { nama: "Pengelola A", pengenal: "0813 3333 4444", sandi: "sandi-rahasia-2" });
  const pengelolaA = (await A.penggunaDariToken(db, sesiPA.token))!;
  const kxPA = await A.konteksUsaha(db, pengelolaA, usahaA);

  return { admin, pemodalA, pemodalB, pengelolaA, usahaA, usahaB, kxA, kxB, kxPA };
}

/**
 * Satu kebun kosong (tanpa isi awal, kecuali diminta) dengan Pemodal dan Pengelola yang masuk lewat undangan.
 * Pengenal berbeda dari siapkanDuaKebun, sehingga keduanya bisa dipakai pada basis data yang sama.
 */
export async function siapkanKebunKosong(db: Db, opsi: { isi_awal?: string | null; nama?: string } = {}) {
  const pengenalAdmin = "admin.kosong@contoh.test";
  const adminId = await A.buatAdminSitus(db, { nama: "Admin Kebun Kosong", pengenal: pengenalAdmin });
  const admin = { id: adminId, nama: "Admin Kebun Kosong", pengenal_masuk: pengenalAdmin, admin_situs: true };
  const und = await A.buatUndanganPemodalBaru(db, admin, "Pemodal Uji");
  const sesiP = await A.terimaUndanganAkunBaru(db, und.token, { nama: "Pemodal Uji", pengenal: "pemodal.uji@contoh.test", sandi: "sandi-rahasia-7" });
  const pemodal = (await A.penggunaDariToken(db, sesiP.token))!;
  const usaha = await A.buatUsaha(db, pemodal, { nama: opsi.nama ?? "Kebun Uji", modul: "tanaman", isi_awal: opsi.isi_awal ?? null });
  const kxPemodal = await A.konteksUsaha(db, pemodal, usaha);
  const undP = await A.buatUndanganAnggota(kxPemodal, { peran: "pengelola", nama_usulan: "Pengelola Uji" });
  const sesiG = await A.terimaUndanganAkunBaru(db, undP.token, { nama: "Pengelola Uji", pengenal: "pengelola.uji@contoh.test", sandi: "sandi-rahasia-8" });
  const pengelola = (await A.penggunaDariToken(db, sesiG.token))!;
  const kxPengelola = await A.konteksUsaha(db, pengelola, usaha);
  return { admin, pemodal, pengelola, usaha, kxPemodal, kxPengelola };
}

/**
 * Membuat satu baris di setiap tabel milik usaha. Mengembalikan peta nama tabel → id baris.
 * Uji memastikan peta ini mencakup semua tabel terdaftar, sehingga tabel baru wajib ditambahkan di sini.
 */
export async function isiSemuaTabel(kx: A.Konteks) {
  const t = "atur_usaha" as const;
  const id: Record<string, string> = {};
  const b = async (tabel: any, nilai: any) => {
    const r: any = await A.buat(kx, t, tabel, nilai);
    id[getTableName(tabel)] = r.id;
    return r.id as string;
  };
  const unit = await b(S.unit, { kode: "L9", ukuran: 1000 });
  const th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  const sik = await b(S.siklus, { nama: "Musim Uji", tahun_usaha_id: th });
  const kat = await b(S.kategori, { nama: "Kategori Uji" });
  const sub = await b(S.sub_kategori, { nama: "Sub Uji", kategori_id: kat, jenis: "biaya_usahatani" });
  const sat = await b(S.satuan, { nama: "satuan-uji" });
  const bhn = await b(S.bahan, { nama: "Bahan Uji", satuan_pakai_id: sat });
  const jk = await b(S.jenis_kegiatan, { nama: "Kegiatan Uji", sub_kategori_upah_id: sub });
  const pil = await b(S.pilihan, { daftar: "cuaca", nama: "Uji" });
  const nota = await b(S.nota, { tanggal: "2026-12-03" });
  const hut = await b(S.hutang, { tanggal: "2026-12-03", pihak: "Pihak", jumlah_awal: 1000 });
  const aset = await b(S.aset, { nama: "Aset Uji" });
  const trx = await b(S.transaksi, {
    tanggal: "2026-12-03", no_bukti: "TR-900", sumber_dana: "kas_pemodal", nota_id: nota, sub_kategori_id: sub,
    lingkup_unit: "unit", unit_id: unit, siklus_id: sik, satuan_id: sat, bahan_id: bhn, hutang_id: hut, aset_id: aset, jumlah: 1000,
  });
  await b(S.lampiran, { pemilik_jenis: "transaksi", pemilik_id: trx, berkas: "x.jpg" });
  await b(S.dana_operasional, { tanggal: "2026-12-03", jumlah: 1000 });
  await b(S.penjualan, { tanggal: "2026-12-03", unit_id: unit, siklus_id: sik, bentuk_id: pil });
  const pos = await b(S.anggaran_pos, { uraian: "Pos", cara_kuantitas: "total", siklus_id: sik, sub_kategori_id: sub, satuan_id: sat });
  await b(S.anggaran_pos_unit, { pos_id: pos, unit_id: unit, kuantitas: 1 });
  await b(S.tutup_buku, { siklus_id: sik, tanggal_tutup: "2027-03-01", angka: tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL), transaksi_dicakup: "[]" });
  await b(S.pembayaran_bagi_hasil, { tanggal: "2027-03-02", siklus_id: sik, jumlah_dibayar: 1 });
  const keg = await b(S.kegiatan, { tanggal: "2026-12-03", unit_id: unit, jenis_kegiatan_id: jk });
  await b(S.pemakaian_bahan, { kegiatan_id: keg, bahan_id: bhn, jumlah: 1 });
  await b(T.tanam, { siklus_id: sik, unit_id: unit });
  await b(T.parameter_tanam, { siklus_id: sik });
  const fase = await b(T.fase_tanam, { siklus_id: sik, nama: "Fase" });
  const jkr = await b(T.jenis_kerja, { nama: "Kerja" });
  await b(T.timeline, { siklus_id: sik, fase_id: fase, bahan_id: bhn, jenis_kerja_id: jkr });
  const tpl = await b(T.templat_timeline, { nama: "Templat" });
  await b(T.templat_fase, { templat_id: tpl, nama: "Fase" });
  await b(T.templat_timeline_baris, { templat_id: tpl, bahan_id: bhn, jenis_kerja_id: jkr });
  await b(T.pustaka, { judul: "Judul", isi: "Isi" });
  return id;
}
