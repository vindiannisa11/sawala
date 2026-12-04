/**
 * Andaian untuk menjalankan aturan Sawala (di luar mode setia) atas data workbook (ATURAN-HITUNG 18.11).
 *
 * Data dari bacaWorkbook adalah "Excel apa adanya". Aturan Sawala membutuhkan beberapa hal yang tidak ada di Excel.
 * Tiap andaian adalah fungsi murni: menyalin masukan (structuredClone) dan tidak pernah mengubahnya.
 *
 * Andaian 18.11 (ditulis di ATURAN):
 * - andaianTahunUsaha: satu tahun usaha Desember 2026 sampai November 2027 memuat semua siklus; transaksi Sewa dan
 *   hutang sewa ditautkan ke tahun usaha itu (RANCANGAN 9.1, 14 #16).
 * - andaianMasaManfaatMilik: masa manfaat persiapan lahan milik 5 tahun.
 * - andaianLahanIkutMusimBerjalan: ketiga lahan ikut Musim Hujan 2026/27. Pembaca sudah membuat baris tanam untuk
 *   setiap lahan aktif, sehingga andaian ini idempoten pada data workbook (hanya melengkapi bila ada yang kurang).
 * - andaianPosOperasionalKeMusimBerjalan: tujuh pos Operasional berpindah dari Umum ke Musim Hujan 2026/27 (14 #18).
 * - andaianUmurPanen: umur panen 68 sampai 78 HST (keputusan pemilik).
 *
 * Kelengkapan data yang di Sawala diisi lewat formulir, sehingga 18.11 menganggapnya ada ("yang tidak disebut
 * sama dengan 18.1 sampai 18.10"):
 * - andaianTanggalBukaMusimBerjalan: Musim Hujan dibuka 14 November 2026 (RANCANGAN 14 #12; tidak mengubah angka).
 * - tautkanCicilanHutang: transaksi Cicilan Hutang menunjuk hutangnya (aturan Excel: Dibayar ke = Pihak, tanggal ≥).
 * - tautkanHutangSewaLahan: hutang sewa menunjuk lahan yang disebut di uraiannya ("... sewa tanah L3 ...").
 * - tambahJenisKegiatanLuarDaftar: "Sumur" ditambahkan ke daftar jenis kegiatan (14 #4), rekap TK-9 menjadi 90,5.
 *
 * `andaianSawala` menjalankan semuanya berurutan. Perlakuan rugi tetap seperti workbook (tidak disebut 18.11;
 * belum ada musim ditutup sehingga tidak berpengaruh).
 */
import { samaTeksSetia, type Id, type Tanggal } from "@/inti/hitung";
import { masukanIntiTanaman } from "@/modul/tanaman/hitung";
import type { DataAcuan } from "./baca";

function salin(d: DataAcuan): DataAcuan {
  return structuredClone(d);
}

/** Menurunkan ulang masukan_modul sesudah baris tanam, lahan, atau musim berjalan berubah. */
function segarkanMasukanModul(d: DataAcuan): DataAcuan {
  d.inti.masukan_modul = masukanIntiTanaman(d.tanaman, d.inti);
  return d;
}

function musimBerjalan(d: DataAcuan): Id {
  const id = d.inti.pengaturan.siklus_berjalan_id;
  if (!id) throw new Error("Data workbook tidak punya musim berjalan (Dashboard F63).");
  return id;
}

/** 18.11: satu tahun usaha Desember 2026 sampai November 2027 memuat semua siklus; sewa ditautkan ke tahun itu. */
export function andaianTahunUsaha(d0: DataAcuan, mulai: Tanggal = "2026-12-01", akhir: Tanggal = "2027-11-30"): DataAcuan {
  const d = salin(d0);
  const tu = d.inti.tahun_usaha[0];
  if (!tu) throw new Error("Data workbook tidak punya tahun usaha.");
  d.inti.tahun_usaha = [{ ...tu, mulai, akhir }];
  for (const s of d.inti.siklus) s.tahun_usaha_id = tu.id;
  const subSewa = new Set(
    d.inti.sub_kategori
      .filter((s) => d.inti.kategori.find((k) => k.id === s.kategori_id)?.peran === "sewa")
      .map((s) => s.id),
  );
  for (const t of d.inti.transaksi) if (t.sub_kategori_id && subSewa.has(t.sub_kategori_id)) t.tahun_usaha_id = tu.id;
  for (const h of d.inti.hutang) if (h.terkait === "sewa") h.tahun_usaha_id = tu.id;
  return d;
}

/** 18.11: masa manfaat persiapan lahan milik (bawaan 5 tahun). */
export function andaianMasaManfaatMilik(d0: DataAcuan, tahun = 5): DataAcuan {
  const d = salin(d0);
  d.inti.pengaturan.masa_manfaat_persiapan_milik_tahun = tahun;
  return d;
}

/** 18.11: semua lahan aktif ikut musim berjalan (baris tanam). Idempoten: baris yang sudah ada dibiarkan. */
export function andaianLahanIkutMusimBerjalan(d0: DataAcuan): DataAcuan {
  const d = salin(d0);
  const s = musimBerjalan(d);
  for (const u of d.inti.unit.filter((x) => x.aktif)) {
    if (d.tanaman.tanam.some((t) => t.siklus_id === s && t.unit_id === u.id)) continue;
    d.tanaman.tanam.push({ id: `andaian:tanam:${u.id}`, siklus_id: s, unit_id: u.id, tanggal_tanam: null, tanggal_keluar_rambut: null });
  }
  return segarkanMasukanModul(d);
}

/** 18.11: pos anggaran kategori Operasional yang bermusim Umum dipindahkan ke musim berjalan. */
export function andaianPosOperasionalKeMusimBerjalan(d0: DataAcuan, namaKategori = "Operasional"): DataAcuan {
  const d = salin(d0);
  const s = musimBerjalan(d);
  const kat = d.inti.kategori.find((k) => samaTeksSetia(k.nama, namaKategori));
  if (!kat) throw new Error(`Kategori "${namaKategori}" tidak ada.`);
  const sub = new Set(d.inti.sub_kategori.filter((x) => x.kategori_id === kat.id).map((x) => x.id));
  for (const pos of d.inti.anggaran_pos) {
    if (pos.siklus_id == null && pos.sub_kategori_id && sub.has(pos.sub_kategori_id)) pos.siklus_id = s;
  }
  return d;
}

/** 18.11: umur panen musim berjalan (bawaan 68 sampai 78 HST). */
export function andaianUmurPanen(d0: DataAcuan, awal = 68, akhir = 78): DataAcuan {
  const d = salin(d0);
  const s = musimBerjalan(d);
  const p = d.tanaman.parameter_tanam.find((x) => x.siklus_id === s);
  if (!p) throw new Error("Musim berjalan tidak punya parameter tanam.");
  p.umur_panen_awal_hst = awal;
  p.umur_panen_akhir_hst = akhir;
  return d;
}

/** Tanggal buka musim berjalan (RANCANGAN 14 #12: 14 November 2026). */
export function andaianTanggalBukaMusimBerjalan(d0: DataAcuan, tanggal: Tanggal = "2026-11-14"): DataAcuan {
  const d = salin(d0);
  const s = d.inti.siklus.find((x) => x.id === musimBerjalan(d))!;
  s.tanggal_buka = tanggal;
  s.status = "terbuka";
  return d;
}

/**
 * Menautkan transaksi Cicilan Hutang ke hutangnya menurut aturan Excel (HDO F): Dibayar ke = Pihak dan tanggal
 * transaksi ≥ tanggal hutang. Bila lebih dari satu hutang cocok, dipilih hutang terbaru yang tidak sesudah transaksi.
 */
export function tautkanCicilanHutang(d0: DataAcuan): DataAcuan {
  const d = salin(d0);
  for (const t of d.inti.transaksi) {
    if (t.status !== "cicilan_hutang" || t.hutang_id) continue;
    const cocok = d.inti.hutang
      .filter((h) => samaTeksSetia(h.pihak, t.dibayar_ke) && t.tanggal >= h.tanggal)
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));
    if (cocok[0]) t.hutang_id = cocok[0].id;
  }
  return d;
}

/** Hutang sewa menunjuk lahan yang kodenya disebut sebagai kata di uraian (misalnya "sewa tanah L3"). */
export function tautkanHutangSewaLahan(d0: DataAcuan): DataAcuan {
  const d = salin(d0);
  for (const h of d.inti.hutang) {
    if (h.terkait !== "sewa" || h.unit_id || !h.uraian) continue;
    const kata = h.uraian.split(/[^\p{L}\p{N}]+/u);
    const u = d.inti.unit.filter((x) => kata.some((k) => samaTeksSetia(k, x.kode)));
    if (u.length === 1) h.unit_id = u[0].id;
  }
  return d;
}

/** Jenis kegiatan di luar daftar Excel ("Sumur") ditambahkan ke daftar dan kegiatannya ditautkan (19 #4). */
export function tambahJenisKegiatanLuarDaftar(d0: DataAcuan): DataAcuan {
  const d = salin(d0);
  for (const { kegiatan_id, teks } of d.luar_daftar.kegiatan_jenis) {
    let j = d.inti.jenis_kegiatan.find((x) => samaTeksSetia(x.nama, teks));
    if (!j) {
      j = {
        id: `andaian:jenis_kegiatan:${teks.trim().toLocaleLowerCase("id-ID")}`,
        nama: teks.trim(),
        tanda_olah_lahan: false,
        urutan: d.inti.jenis_kegiatan.length + 1,
        aktif: true,
      };
      d.inti.jenis_kegiatan.push(j);
    }
    const k = d.inti.kegiatan.find((x) => x.id === kegiatan_id);
    if (k) k.jenis_kegiatan_id = j.id;
  }
  d.luar_daftar.kegiatan_jenis = [];
  return d;
}

/** Semua andaian aturan Sawala (ATURAN 18.11), berurutan. */
export function andaianSawala(d: DataAcuan): DataAcuan {
  const langkah: ((x: DataAcuan) => DataAcuan)[] = [
    andaianTahunUsaha,
    (x) => andaianMasaManfaatMilik(x),
    andaianLahanIkutMusimBerjalan,
    (x) => andaianPosOperasionalKeMusimBerjalan(x),
    (x) => andaianUmurPanen(x),
    (x) => andaianTanggalBukaMusimBerjalan(x),
    tautkanCicilanHutang,
    tautkanHutangSewaLahan,
    tambahJenisKegiatanLuarDaftar,
  ];
  return langkah.reduce((x, f) => f(x), d);
}
