/**
 * Pemuat data mesin hitung: baris hidup satu usaha → DataHitung (src/inti/hitung/jenis.ts).
 *
 * - Izin: tindakan `lihat_laporan` (semua anggota aktif). Pemuat tidak menyaring per Tampilan; mesin butuh seluruh
 *   data agar angkanya benar. Layar menyaring bagian hasil dengan `bolehLihatKx` (laba_bagi_hasil, neraca_anggaran,
 *   semua_transaksi) sebelum ditampilkan.
 * - Hanya baris hidup (dihapus_pada kosong) milik usaha konteks, lewat `daftar`. Tutup buku yang dibatalkan dibuang.
 * - Urutan larik bermakna (lihat jenis.ts): daftar induk menurut urutan, dibuat_pada, rowid; baris data menurut
 *   dibuat_pada, rowid (urutan pencatatan).
 * - Kolom JSON dibaca dengan simpanan.ts; isi rusak melempar galat.
 * - Modul: lewat kait `Modul.hitung` dari registri (inti tidak mengimpor modul). Data modul dimuat di sini juga
 *   sehingga satu pemeriksaan izin berlaku untuk keduanya.
 * - Satu potret: semua tabel inti dan tabel modul dibaca di dalam SATU transaksi (`dalamTransaksi`), sehingga
 *   penulisan yang berjalan bersamaan tidak membuat potret setengah lama setengah baru. Kait `muat` modul menerima
 *   konteks transaksi itu dan wajib membaca hanya lewat konteks tersebut.
 */
import { asc, isNull, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { Konteks } from "./konteks";
import { wajibBoleh } from "./konteks";
import { daftar, dalamTransaksi } from "./data";
import { ambilModul } from "../kontrak/modul";
import {
  unit,
  tahun_usaha,
  siklus,
  kategori,
  sub_kategori,
  satuan,
  bahan,
  jenis_kegiatan,
} from "../skema/induk";
import {
  transaksi,
  dana_operasional,
  hutang,
  aset,
  penjualan,
  anggaran_pos,
  anggaran_pos_unit,
  tutup_buku,
  pembayaran_bagi_hasil,
} from "../skema/pembukuan";
import { kegiatan, pemakaian_bahan } from "../skema/operasional";
import { MASUKAN_MODUL_KOSONG, type DataHitung, type OpsiHitung, type HasilHitungInti, type PengaturanHitung } from "../hitung/jenis";
import { bacaAmbangSorotan, bacaAngkaTutupBuku, bacaTransaksiDicakup, bacaUnitDicakup } from "../hitung/simpanan";
import { buatKonteksHitung } from "../hitung/indeks";
import { hitungIntiDariKonteks } from "../hitung/mesin";

const rowid = sql`rowid`;
const urutCatat = (dibuat_pada: SQLiteColumn) => [asc(dibuat_pada), rowid];
const urutInduk = (urutan: SQLiteColumn, dibuat_pada: SQLiteColumn) => [asc(urutan), asc(dibuat_pada), rowid];

export type DataUsahaHitung = {
  data: DataHitung;
  /** Data modul (bentuknya milik modul), atau null bila modul tidak punya kait hitung. */
  modul: { kode: string; data: unknown } | null;
};

function pengaturanHitung(kx: Konteks): PengaturanHitung {
  const p = kx.pengaturan;
  return {
    upah_per_hok: p.upah_per_hok,
    porsi_pengelola: p.porsi_pengelola,
    potong_biaya_umum: p.potong_biaya_umum,
    potong_penyusutan: p.potong_penyusutan,
    perlakuan_rugi: p.perlakuan_rugi,
    jatah_pribadi_per_minggu: p.jatah_pribadi_per_minggu,
    siklus_per_tahun: p.siklus_per_tahun,
    masa_manfaat_persiapan_milik_tahun: p.masa_manfaat_persiapan_milik_tahun,
    siklus_berjalan_id: p.siklus_berjalan_id,
    ambang_sorotan: bacaAmbangSorotan(p.ambang_sorotan),
  };
}

/**
 * Data inti dan data modul satu usaha, dibaca dalam satu transaksi (satu potret basis data). Izin diperiksa
 * sebelum transaksi dibuka. Pengaturan hitung diambil dari konteks (dibaca saat konteks dibuat).
 */
export async function muatDataUsaha(kx: Konteks): Promise<DataUsahaHitung> {
  wajibBoleh(kx, "lihat_laporan");
  return dalamTransaksi(kx, (tkx) => bacaPotret(tkx));
}

/** Membaca semua tabel lewat `tkx` (konteks transaksi). Jangan dipanggil di luar muatDataUsaha. */
async function bacaPotret(kx: Konteks): Promise<DataUsahaHitung> {
  const [
    b_unit,
    b_tahun,
    b_siklus,
    b_kategori,
    b_sub,
    b_satuan,
    b_bahan,
    b_jenis_kegiatan,
    b_transaksi,
    b_dana,
    b_hutang,
    b_aset,
    b_penjualan,
    b_kegiatan,
    b_pemakaian,
    b_pos,
    b_pos_unit,
    b_tutup,
    b_bayar,
  ] = await Promise.all([
    daftar(kx, unit, { urut: urutInduk(unit.urutan, unit.dibuat_pada) }),
    daftar(kx, tahun_usaha, { urut: [asc(tahun_usaha.mulai), ...urutCatat(tahun_usaha.dibuat_pada)] }),
    daftar(kx, siklus, { urut: urutInduk(siklus.urutan, siklus.dibuat_pada) }),
    daftar(kx, kategori, { urut: urutInduk(kategori.urutan, kategori.dibuat_pada) }),
    daftar(kx, sub_kategori, { urut: urutInduk(sub_kategori.urutan, sub_kategori.dibuat_pada) }),
    daftar(kx, satuan, { urut: urutInduk(satuan.urutan, satuan.dibuat_pada) }),
    daftar(kx, bahan, { urut: urutInduk(bahan.urutan, bahan.dibuat_pada) }),
    daftar(kx, jenis_kegiatan, { urut: urutInduk(jenis_kegiatan.urutan, jenis_kegiatan.dibuat_pada) }),
    daftar(kx, transaksi, { urut: urutCatat(transaksi.dibuat_pada) }),
    daftar(kx, dana_operasional, { urut: urutCatat(dana_operasional.dibuat_pada) }),
    daftar(kx, hutang, { urut: urutCatat(hutang.dibuat_pada) }),
    daftar(kx, aset, { urut: urutCatat(aset.dibuat_pada) }),
    daftar(kx, penjualan, { urut: urutCatat(penjualan.dibuat_pada) }),
    daftar(kx, kegiatan, { urut: urutCatat(kegiatan.dibuat_pada) }),
    daftar(kx, pemakaian_bahan, { urut: urutCatat(pemakaian_bahan.dibuat_pada) }),
    daftar(kx, anggaran_pos, { urut: urutInduk(anggaran_pos.urutan, anggaran_pos.dibuat_pada) }),
    daftar(kx, anggaran_pos_unit, { urut: urutCatat(anggaran_pos_unit.dibuat_pada) }),
    daftar(kx, tutup_buku, { saring: isNull(tutup_buku.dibatalkan_pada), urut: urutCatat(tutup_buku.dibuat_pada) }),
    daftar(kx, pembayaran_bagi_hasil, { urut: urutCatat(pembayaran_bagi_hasil.dibuat_pada) }),
  ]);

  const data: DataHitung = {
    usaha_id: kx.usaha_id,
    pengaturan: pengaturanHitung(kx),
    unit: b_unit.map((u) => ({
      id: u.id,
      kode: u.kode,
      nama: u.nama,
      kepemilikan: u.kepemilikan,
      ukuran: u.ukuran,
      aktif: u.aktif,
      urutan: u.urutan,
    })),
    tahun_usaha: b_tahun.map((t) => ({ id: t.id, nama: t.nama, mulai: t.mulai, akhir: t.akhir })),
    siklus: b_siklus.map((s) => ({
      id: s.id,
      nama: s.nama,
      komoditas: s.komoditas,
      jenis: s.jenis,
      tahun_usaha_id: s.tahun_usaha_id,
      tanggung_biaya_bersama: s.tanggung_biaya_bersama,
      status: s.status,
      tanggal_buka: s.tanggal_buka,
      tanggal_tutup: s.tanggal_tutup,
      gagal_panen: s.gagal_panen,
      urutan: s.urutan,
    })),
    kategori: b_kategori.map((k) => ({ id: k.id, nama: k.nama, peran: k.peran, urutan: k.urutan, aktif: k.aktif })),
    sub_kategori: b_sub.map((s) => ({
      id: s.id,
      kategori_id: s.kategori_id,
      nama: s.nama,
      jenis: s.jenis,
      urutan: s.urutan,
      aktif: s.aktif,
    })),
    satuan: b_satuan.map((s) => ({ id: s.id, nama: s.nama, tanda_hok: s.tanda_hok, urutan: s.urutan, aktif: s.aktif })),
    bahan: b_bahan.map((b) => ({
      id: b.id,
      nama: b.nama,
      satuan_pakai_id: b.satuan_pakai_id,
      kemasan_beli_id: b.kemasan_beli_id,
      isi_per_kemasan: b.isi_per_kemasan,
      batas_menipis: b.batas_menipis,
      stok_awal: b.stok_awal,
      urutan: b.urutan,
      aktif: b.aktif,
    })),
    jenis_kegiatan: b_jenis_kegiatan.map((j) => ({
      id: j.id,
      nama: j.nama,
      tanda_olah_lahan: j.tanda_olah_lahan,
      urutan: j.urutan,
      aktif: j.aktif,
    })),
    transaksi: b_transaksi.map((t) => ({
      id: t.id,
      tanggal: t.tanggal,
      no_bukti: t.no_bukti,
      sub_kategori_id: t.sub_kategori_id,
      lingkup_unit: t.lingkup_unit,
      unit_id: t.unit_id,
      siklus_id: t.siklus_id,
      tahun_usaha_id: t.tahun_usaha_id,
      uraian: t.uraian,
      satuan_id: t.satuan_id,
      kuantitas: t.kuantitas,
      harga_satuan: t.harga_satuan,
      jumlah: t.jumlah,
      status: t.status,
      dibayar_ke: t.dibayar_ke,
      sumber_dana: t.sumber_dana,
      bahan_id: t.bahan_id,
      satuan_beli: t.satuan_beli,
      hutang_id: t.hutang_id,
      aset_id: t.aset_id,
    })),
    dana_operasional: b_dana.map((d) => ({ id: d.id, tanggal: d.tanggal, jumlah: d.jumlah, uraian: d.uraian })),
    hutang: b_hutang.map((h) => ({
      id: h.id,
      tanggal: h.tanggal,
      pihak: h.pihak,
      uraian: h.uraian,
      jumlah_awal: h.jumlah_awal,
      jatuh_tempo: h.jatuh_tempo,
      terkait: h.terkait,
      tahun_usaha_id: h.tahun_usaha_id,
      unit_id: h.unit_id,
      transaksi_asal_id: h.transaksi_asal_id,
    })),
    aset: b_aset.map((a) => ({ id: a.id, nama: a.nama, umur_tahun: a.umur_tahun })),
    penjualan: b_penjualan.map((p) => ({
      id: p.id,
      tanggal: p.tanggal,
      unit_id: p.unit_id,
      siklus_id: p.siklus_id,
      berat_kg: p.berat_kg,
      harga_per_kg: p.harga_per_kg,
      potongan_per_kg: p.potongan_per_kg,
    })),
    kegiatan: b_kegiatan.map((k) => ({
      id: k.id,
      tanggal: k.tanggal,
      unit_id: k.unit_id,
      jenis_kegiatan_id: k.jenis_kegiatan_id,
      uraian: k.uraian,
      jumlah_pekerja: k.jumlah_pekerja,
      pekerja_harian: k.pekerja_harian,
      porsi_hok: k.porsi_hok,
      status: k.status,
      kondisi: k.kondisi,
      rujukan_modul: k.rujukan_modul,
    })),
    pemakaian_bahan: b_pemakaian.map((p) => ({ id: p.id, kegiatan_id: p.kegiatan_id, bahan_id: p.bahan_id, jumlah: p.jumlah })),
    anggaran_pos: b_pos.map((p) => ({
      id: p.id,
      kelompok: p.kelompok,
      uraian: p.uraian,
      satuan_id: p.satuan_id,
      harga_satuan: p.harga_satuan,
      cara_kuantitas: p.cara_kuantitas,
      kebutuhan_per_1000: p.kebutuhan_per_1000,
      cara_pembulatan: p.cara_pembulatan,
      kuantitas_total: p.kuantitas_total,
      jumlah: p.jumlah,
      sub_kategori_id: p.sub_kategori_id,
      siklus_id: p.siklus_id,
      urutan: p.urutan,
      bahan_id: p.bahan_id,
      asal: p.asal,
    })),
    anggaran_pos_unit: b_pos_unit.map((p) => ({ id: p.id, pos_id: p.pos_id, unit_id: p.unit_id, kuantitas: p.kuantitas })),
    // Paling banyak satu tutup buku berlaku per siklus (aplikasi membatalkan yang lama sebelum menutup lagi).
    // Bila tetap ada lebih dari satu, indeks memakai yang dicatat paling akhir.
    tutup_buku: b_tutup.map((t) => ({
      id: t.id,
      siklus_id: t.siklus_id,
      tanggal_tutup: t.tanggal_tutup,
      angka: bacaAngkaTutupBuku(t.angka),
      transaksi_dicakup: bacaTransaksiDicakup(t.transaksi_dicakup),
      unit_dicakup: bacaUnitDicakup(t.unit_dicakup),
    })),
    pembayaran_bagi_hasil: b_bayar.map((p) => ({
      id: p.id,
      tanggal: p.tanggal,
      siklus_id: p.siklus_id,
      jumlah_dibayar: p.jumlah_dibayar,
    })),
    masukan_modul: MASUKAN_MODUL_KOSONG,
  };

  const kait = ambilModul(kx.usaha.modul)?.hitung;
  if (!kait) return { data, modul: null };
  const dataModul = await kait.muat(kx);
  data.masukan_modul = kait.masukanInti(dataModul, data);
  return { data, modul: { kode: kx.usaha.modul, data: dataModul } };
}

/** Data inti saja (masukan_modul sudah diisi modul). */
export async function muatDataHitung(kx: Konteks): Promise<DataHitung> {
  return (await muatDataUsaha(kx)).data;
}

/**
 * `modul` = hasil hitung modul; `data_modul` = data modul yang sudah dimuat (rancangan Tahap 5 D-2), misalnya nama fase,
 * teks timeline, dan parameter, yang tidak ada di hasil hitung. Bentuk keduanya milik modul (inti menyimpannya sebagai
 * `unknown`); null bila usaha tidak punya modul berhitung. Keduanya hanya untuk server: proyektor memotongnya menjadi DTO.
 */
export type HasilHitungUsaha = { data: DataHitung; inti: HasilHitungInti; modul: unknown; data_modul: unknown };

/**
 * Memuat lalu menghitung: mesin inti, lalu hitungan modul. `opsi.hariIni` diberikan pemanggil (tanggal WIB hari ini);
 * `setia` selalu false di aplikasi.
 */
export async function hitungUsaha(kx: Konteks, opsi: Pick<OpsiHitung, "hariIni">): Promise<HasilHitungUsaha> {
  const { data, modul } = await muatDataUsaha(kx);
  const k = buatKonteksHitung(data, { hariIni: opsi.hariIni, setia: false });
  const inti = hitungIntiDariKonteks(k);
  const kait = ambilModul(kx.usaha.modul)?.hitung;
  return {
    data,
    inti,
    modul: kait && modul ? kait.hitung(modul.data, k, inti) : null,
    data_modul: kait && modul ? modul.data : null,
  };
}
