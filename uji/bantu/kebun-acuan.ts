/**
 * Kebun acuan untuk uji alur "satu hari kerja nyata dicatat ulang" (RANCANGAN §11 Tahap 2, rancangan Tahap 2 §7
 * "Done-criterion replay", slice D2).
 *
 * Tidak ada angka kebun di berkas ini: semua baris datang dari workbook acuan saat uji berjalan (uji/excel/lokasi.ts).
 *
 * Isi:
 * - `muatAcuan`: workbook → andaian aturan Sawala (ATURAN 18.11, uji/excel/andaian.ts) → jumlah rupiah bulat
 *   (ATURAN 19 no. 5, RANCANGAN §14 no. 2: 19.999,5 menjadi 20.000). Pembulatan dicatat per baris.
 * - `acuanSampai`: salinan DataHitung acuan yang dipotong sampai tanggal tertentu (oracle 1).
 * - `pilihHariUji`: hari D (SAWALA_HARI_UJI, atau tanggal terakhir ≤ HARI_INI_WORKBOOK dengan transaksi dana
 *   operasional DAN kegiatan selesai berbahan).
 * - `siapkanKebunAcuan`: kebun kosong (siapkanKebunKosong) + daftar induk, pengaturan, rencana anggaran, dan data
 *   Modul Tanaman (tanam, parameter, fase, jenis kerja, timeline) lewat lapisan akses.
 * - `semaiRiwayat`: baris sebelum D lewat `A.buat` dengan nomor bukti workbook (K-2 menjaga nomor berikutnya).
 * - `ulangHari`: baris satu tanggal lewat PERINTAH yang sama dengan Server Action formulir: FormData →
 *   `periksaKiriman` → `uraiFormData` → perintah (rancangan §3.5). Baris dana operasional dan kegiatan dicatat
 *   Pengelola; kiriman dana, hutang, pembayaran hutang, dan Kas Pemodal dicatat Pemodal.
 * - `bedaOracle1`: selisih hitungUsaha (basis data) dengan hitungInti (acuan) untuk DO, stok, dan kasbon upah.
 * - `eksporJalan`: berkas "sebelum D" dan daftar periksa untuk uji jalan di HP (hanya ke folder di luar repo).
 * - `eksporDashboard`: basis data walkthrough Dashboard (riwayat penuh) dan angka DTO yang diharapkan (Tahap 3 §7.5).
 *
 * Pengelompokan nota: baris berurutan di satu tanggal yang dicatat orang yang sama lewat Catat belanja, dengan
 * sumber dana, penerima (dibayar ke), dan golongan (pribadi/kebun) yang sama, dicatat sebagai "Tambah barang dari
 * nota yang sama": baris kedua dan seterusnya membawa kunci baris pertama sebagai kunci_asal.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { ambilModul } from "@/inti/kontrak/modul";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { label, samaTeksSetia, type DataHitung, type HasilHitungInti, type Id, type Tanggal, type TransaksiHitung } from "@/inti/hitung";
import { seninDari, tambahHari } from "@/inti/hitung/bantu";
import { muatDashboard, penontonDari, potongDashboard, type DtoDashboard } from "@/inti/tampil/dashboard";
import { teksCukupHari, teksPersen } from "@/inti/tampil/teks-umum";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import type { HasilCatat, OpsiCatat } from "@/inti/catat/bersama/hasil";
import { catatBelanja } from "@/inti/catat/belanja/belanja";
import { ambilSisaJatah } from "@/inti/catat/jatah/jatah";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { kirimDana } from "@/inti/catat/dana/dana";
import { catatHutang, bayarHutang } from "@/inti/catat/hutang/hutang";
import { catatPenjualan } from "@/inti/catat/penjualan/penjualan";
import { andaianSawala, bacaWorkbook, type DataAcuan } from "../excel/baca";
import { HARI_INI_WORKBOOK } from "../excel/lokasi";
import { siapkanKebunKosong } from "./kebun";

// ===========================================================================
// Data acuan
// ===========================================================================

export type Pembulatan = { id: Id; no_bukti: string | null; tanggal: Tanggal; dana_operasional: boolean; selisih: number };

export type Acuan = {
  data: DataAcuan;
  /** Baris transaksi yang jumlahnya dibulatkan ke rupiah: selisih = bulat − asli. */
  pembulatan: Pembulatan[];
  /** Baris sesudah HARI_INI_WORKBOOK (misalnya rencana kegiatan hari berikutnya): tidak dicatat, tidak dihitung. */
  sesudahAkhir: string[];
};

/** Nilai transaksi TX-1 apa adanya (jumlah, atau kuantitas × harga satuan). */
function nilaiTx(t: Pick<TransaksiHitung, "jumlah" | "kuantitas" | "harga_satuan">): number | null {
  if (t.jumlah != null) return t.jumlah;
  return t.kuantitas != null && t.harga_satuan != null ? t.kuantitas * t.harga_satuan : null;
}

/** Workbook → andaian Sawala → jumlah rupiah bulat (dengan catatan pembulatan). */
export async function muatAcuan(jalur: string): Promise<Acuan> {
  const data = andaianSawala((await bacaWorkbook(jalur)).data);
  const pembulatan: Pembulatan[] = [];
  for (const t of data.inti.transaksi) {
    const n = nilaiTx(t);
    if (n == null || Number.isInteger(n)) continue;
    const bulat = Math.round(n);
    pembulatan.push({ id: t.id, no_bukti: t.no_bukti, tanggal: t.tanggal, dana_operasional: t.sumber_dana === "dana_operasional", selisih: bulat - n });
    t.jumlah = bulat;
  }
  for (const d of data.inti.dana_operasional) if (!Number.isInteger(d.jumlah)) throw new Error(`Kiriman ${d.id}: jumlah bukan rupiah bulat.`);
  for (const h of data.inti.hutang) if (!Number.isInteger(h.jumlah_awal)) throw new Error(`Hutang ${h.id}: jumlah bukan rupiah bulat.`);
  const sesudahAkhir = [
    ...data.inti.transaksi.filter((x) => x.tanggal > HARI_INI_WORKBOOK).map((x) => `${x.no_bukti} ${x.tanggal}`),
    ...data.inti.kegiatan.filter((x) => x.tanggal > HARI_INI_WORKBOOK).map((x) => `${x.id} ${x.tanggal} (${x.status})`),
    ...data.inti.dana_operasional.filter((x) => x.tanggal > HARI_INI_WORKBOOK).map((x) => `${x.id} ${x.tanggal}`),
    ...data.inti.hutang.filter((x) => x.tanggal > HARI_INI_WORKBOOK).map((x) => `${x.id} ${x.tanggal}`),
    ...data.inti.penjualan.filter((x) => x.tanggal > HARI_INI_WORKBOOK).map((x) => `${x.id} ${x.tanggal}`),
  ];
  return { data, pembulatan, sesudahAkhir };
}

/** Σ pembulatan baris dana operasional sampai tanggal (menaikkan DO-2, menurunkan sisa). */
export function pembulatanDo(acuan: Acuan, sampai: Tanggal): number {
  return acuan.pembulatan.filter((p) => p.dana_operasional && p.tanggal <= sampai).reduce((s, p) => s + p.selisih, 0);
}

/** DataHitung acuan yang hanya memuat baris bertanggal ≤ `sampai` (daftar induk utuh). */
export function acuanSampai(acuan: Acuan, sampai: Tanggal): DataHitung {
  const d = structuredClone(acuan.data.inti);
  const ok = (t: Tanggal) => t <= sampai;
  d.transaksi = d.transaksi.filter((x) => ok(x.tanggal));
  d.dana_operasional = d.dana_operasional.filter((x) => ok(x.tanggal));
  d.hutang = d.hutang.filter((x) => ok(x.tanggal));
  d.penjualan = d.penjualan.filter((x) => ok(x.tanggal));
  d.kegiatan = d.kegiatan.filter((x) => ok(x.tanggal));
  const kegiatan = new Set(d.kegiatan.map((k) => k.id));
  d.pemakaian_bahan = d.pemakaian_bahan.filter((p) => kegiatan.has(p.kegiatan_id));
  return d;
}

/** Semua tanggal berisi baris, terurut, sampai HARI_INI_WORKBOOK. */
export function tanggalData(acuan: Acuan): Tanggal[] {
  const d = acuan.data.inti;
  const semua = new Set<Tanggal>([
    ...d.transaksi.map((x) => x.tanggal),
    ...d.dana_operasional.map((x) => x.tanggal),
    ...d.hutang.map((x) => x.tanggal),
    ...d.kegiatan.map((x) => x.tanggal),
    ...d.penjualan.map((x) => x.tanggal),
  ]);
  return [...semua].filter((t) => t <= HARI_INI_WORKBOOK).sort();
}

/** Banyaknya baris per jenis pada satu tanggal (untuk log). */
export function ringkasHari(acuan: Acuan, tanggal: Tanggal) {
  const d = acuan.data.inti;
  const tr = d.transaksi.filter((x) => x.tanggal === tanggal);
  const kg = d.kegiatan.filter((x) => x.tanggal === tanggal);
  return {
    transaksi: tr.length,
    dana_operasional_tx: tr.filter((x) => x.sumber_dana === "dana_operasional").length,
    kas_pemodal_tx: tr.filter((x) => x.sumber_dana === "kas_pemodal").length,
    cicilan_hutang: tr.filter((x) => x.status === "cicilan_hutang").length,
    kegiatan: kg.length,
    pemakaian_bahan: d.pemakaian_bahan.filter((p) => kg.some((k) => k.id === p.kegiatan_id)).length,
    kiriman: d.dana_operasional.filter((x) => x.tanggal === tanggal).length,
    hutang: d.hutang.filter((x) => x.tanggal === tanggal).length,
    penjualan: d.penjualan.filter((x) => x.tanggal === tanggal).length,
  };
}

/**
 * Hari D: SAWALA_HARI_UJI bila diatur; selain itu tanggal terakhir ≤ HARI_INI_WORKBOOK yang punya transaksi dana
 * operasional dan kegiatan selesai dengan pemakaian bahan.
 */
export function pilihHariUji(acuan: Acuan): Tanggal {
  const env = process.env.SAWALA_HARI_UJI?.trim();
  if (env) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(env) || env > HARI_INI_WORKBOOK) throw new Error(`SAWALA_HARI_UJI "${env}" bukan tanggal ≤ ${HARI_INI_WORKBOOK}.`);
    return env;
  }
  const d = acuan.data.inti;
  const berbahan = new Set(d.pemakaian_bahan.map((p) => p.kegiatan_id));
  const cocok = tanggalData(acuan).filter(
    (t) =>
      d.transaksi.some((x) => x.tanggal === t && x.sumber_dana === "dana_operasional") &&
      d.kegiatan.some((k) => k.tanggal === t && k.status === "selesai" && berbahan.has(k.id)),
  );
  const hari = cocok.at(-1);
  if (!hari) throw new Error("Workbook tidak punya hari dengan transaksi dana operasional dan kegiatan berbahan.");
  return hari;
}

// ===========================================================================
// Kebun
// ===========================================================================

export type KebunAcuan = Awaited<ReturnType<typeof siapkanKebunKosong>> & {
  db: A.Db;
  kxPemodal: A.Konteks;
  kxPengelola: A.Konteks;
  /** id acuan → id basis data (daftar induk, aset, dan setiap baris yang sudah dicatat). */
  peta: Map<Id, string>;
  /** Sub kategori jatah (tanda_jatah) bila workbook punya sub dengan nama sub jatah isi awal; selain itu null. */
  subJatahAcuan: Id | null;
};

function petaWajib(peta: Map<Id, string>, id: Id | null | undefined, apa: string): string | null {
  if (id == null) return null;
  const v = peta.get(id);
  if (!v) throw new Error(`Rujukan ${apa} "${id}" belum ada di kebun acuan.`);
  return v;
}

/** Nama sub kategori jatah dari isi awal modul (penanda tanda_jatah); pencocokan nama hanya boleh di uji. */
function namaSubJatahIsiAwal(kodeModul: string): string | null {
  for (const pilihan of ambilModul(kodeModul)?.isiAwal ?? []) {
    const s = pilihan.inti.sub_kategori.find((x) => x.tanda_jatah);
    if (s) return s.nama;
  }
  return null;
}

/** Kebun kosong + daftar induk + pengaturan dari acuan, lewat lapisan akses (Pemodal). */
export async function siapkanKebunAcuan(db: A.Db, acuan: Acuan): Promise<KebunAcuan> {
  const k = await siapkanKebunKosong(db, { nama: "Kebun Acuan" });
  const kx = k.kxPemodal;
  const d = acuan.data.inti;
  const peta = new Map<Id, string>();
  const buat = async (tindakan: A.Tindakan, tabel: A.TabelUsaha, idAcuan: Id, nilai: Record<string, unknown>) => {
    const r = (await A.buat(kx, tindakan, tabel, nilai as never)) as { id: string };
    peta.set(idAcuan, r.id);
    return r.id;
  };

  for (const u of d.unit) {
    await buat("atur_usaha", S.unit, u.id, { kode: u.kode, nama: u.nama, kepemilikan: u.kepemilikan, ukuran: u.ukuran, aktif: u.aktif, urutan: u.urutan });
  }
  for (const t of d.tahun_usaha) await buat("atur_usaha", S.tahun_usaha, t.id, { nama: t.nama, mulai: t.mulai, akhir: t.akhir });
  for (const s of d.siklus) {
    await buat("kelola_musim", S.siklus, s.id, {
      nama: s.nama,
      komoditas: s.komoditas,
      jenis: s.jenis,
      tahun_usaha_id: petaWajib(peta, s.tahun_usaha_id, "tahun usaha"),
      tanggung_biaya_bersama: s.tanggung_biaya_bersama,
      status: s.status,
      tanggal_buka: s.tanggal_buka,
      tanggal_tutup: s.tanggal_tutup,
      gagal_panen: s.gagal_panen,
      urutan: s.urutan,
    });
  }
  for (const x of d.kategori) await buat("atur_usaha", S.kategori, x.id, { nama: x.nama, peran: x.peran, urutan: x.urutan, aktif: x.aktif });

  // Sub kategori jatah: ditandai lewat nama sub jatah isi awal (pencocokan nama hanya di uji, rancangan §7). Bila
  // workbook tidak punya sub itu, sub jatah ditambahkan (seperti Pemodal yang menyiapkan tombol jatah); tidak ada
  // baris workbook yang memakainya, jadi angka tidak berubah.
  const namaJatah = namaSubJatahIsiAwal(kx.usaha.modul);
  let subJatahAcuan: Id | null = null;
  for (const s of d.sub_kategori) {
    const jatah = namaJatah != null && samaTeksSetia(s.nama, namaJatah);
    if (jatah) subJatahAcuan = s.id;
    await buat("atur_usaha", S.sub_kategori, s.id, {
      kategori_id: petaWajib(peta, s.kategori_id, "kategori"),
      nama: s.nama,
      jenis: s.jenis,
      urutan: s.urutan,
      aktif: s.aktif,
      tanda_jatah: jatah,
    });
  }
  if (namaJatah && !subJatahAcuan) {
    const kasbon = d.kategori.find((x) => x.peran === "kasbon_pengelola");
    if (kasbon) {
      await buat("atur_usaha", S.sub_kategori, "uji:sub-jatah", {
        kategori_id: petaWajib(peta, kasbon.id, "kategori"),
        nama: namaJatah,
        jenis: "piutang_pengelola",
        urutan: d.sub_kategori.length + 1,
        aktif: true,
        tanda_jatah: true,
      });
    }
  }

  for (const s of d.satuan) await buat("atur_usaha", S.satuan, s.id, { nama: s.nama, tanda_hok: s.tanda_hok, urutan: s.urutan, aktif: s.aktif });
  for (const b of d.bahan) {
    await buat("atur_usaha", S.bahan, b.id, {
      nama: b.nama,
      satuan_pakai_id: petaWajib(peta, b.satuan_pakai_id, "satuan"),
      kemasan_beli_id: petaWajib(peta, b.kemasan_beli_id, "satuan"),
      isi_per_kemasan: b.isi_per_kemasan,
      batas_menipis: b.batas_menipis,
      stok_awal: b.stok_awal,
      urutan: b.urutan,
      aktif: b.aktif,
    });
  }
  for (const j of d.jenis_kegiatan) {
    await buat("atur_usaha", S.jenis_kegiatan, j.id, { nama: j.nama, tanda_olah_lahan: j.tanda_olah_lahan, urutan: j.urutan, aktif: j.aktif });
  }

  // Rencana anggaran dan data Modul Tanaman (Tahap 3, uji alur dashboard): tanpa keduanya AG, DN-2/DN-3, SR-5, SR-7
  // dan SR-9 dari basis data tidak bisa sama dengan workbook. Angka DO, stok, kasbon dan hutang (oracle Tahap 2) tidak
  // bergantung padanya.
  for (const p of d.anggaran_pos) {
    await buat("atur_usaha", S.anggaran_pos, p.id, {
      kelompok: p.kelompok,
      uraian: p.uraian,
      satuan_id: petaWajib(peta, p.satuan_id, "satuan"),
      harga_satuan: p.harga_satuan,
      cara_kuantitas: p.cara_kuantitas,
      kebutuhan_per_1000: p.kebutuhan_per_1000,
      cara_pembulatan: p.cara_pembulatan,
      kuantitas_total: p.kuantitas_total,
      jumlah: p.jumlah,
      sub_kategori_id: petaWajib(peta, p.sub_kategori_id, "sub kategori"),
      siklus_id: petaWajib(peta, p.siklus_id, "musim"),
      urutan: p.urutan,
    });
  }
  for (const x of d.anggaran_pos_unit) {
    await buat("atur_usaha", S.anggaran_pos_unit, x.id, { pos_id: petaWajib(peta, x.pos_id, "pos anggaran"), unit_id: petaWajib(peta, x.unit_id, "lahan"), kuantitas: x.kuantitas });
  }
  const tn = acuan.data.tanaman;
  const buatModul = async (tabel: unknown, idAcuan: Id, nilai: Record<string, unknown>) => buat("atur_usaha", tabel as A.TabelUsaha, idAcuan, nilai);
  for (const t of tn.tanam) {
    await buatModul(T.tanam, t.id, {
      siklus_id: petaWajib(peta, t.siklus_id, "musim"),
      unit_id: petaWajib(peta, t.unit_id, "lahan"),
      tanggal_tanam: t.tanggal_tanam,
      tanggal_keluar_rambut: t.tanggal_keluar_rambut,
    });
  }
  for (const p of tn.parameter_tanam) {
    await buatModul(T.parameter_tanam, p.id, {
      siklus_id: petaWajib(peta, p.siklus_id, "musim"),
      umur_panen_awal_hst: p.umur_panen_awal_hst,
      umur_panen_akhir_hst: p.umur_panen_akhir_hst,
      hari_rambut_ke_panen_awal: p.hari_rambut_ke_panen_awal,
      hari_rambut_ke_panen_akhir: p.hari_rambut_ke_panen_akhir,
      potensi_hasil_min_ton_ha: p.potensi_hasil_min_ton_ha,
      potensi_hasil_maks_ton_ha: p.potensi_hasil_maks_ton_ha,
      produktivitas_acuan_ton_ha: p.produktivitas_acuan_ton_ha,
      harga_jual_acuan_per_kg: p.harga_jual_acuan_per_kg,
      harga_jual_proyeksi_per_kg: p.harga_jual_proyeksi_per_kg,
      sensitivitas_produktivitas: JSON.stringify(p.sensitivitas_produktivitas),
      sensitivitas_harga: JSON.stringify(p.sensitivitas_harga),
    });
  }
  for (const f of tn.fase_tanam) {
    await buatModul(T.fase_tanam, f.id, { siklus_id: petaWajib(peta, f.siklus_id, "musim"), nama: f.nama, hst_mulai: f.hst_mulai, tanda_panen: f.tanda_panen, urutan: f.urutan });
  }
  for (const j of tn.jenis_kerja) {
    await buatModul(T.jenis_kerja, j.id, {
      nama: j.nama,
      cara_hok: j.cara_hok,
      tangki_per_orang_per_hok: j.tangki_per_orang_per_hok,
      tangki_per_1000: j.tangki_per_1000,
      hok_per_1000: j.hok_per_1000,
      urutan: j.urutan,
      aktif: j.aktif,
    });
  }
  for (const x of tn.timeline) {
    await buatModul(T.timeline, x.id, {
      siklus_id: petaWajib(peta, x.siklus_id, "musim"),
      urutan: x.urutan,
      hst: x.hst,
      fase_id: petaWajib(peta, x.fase_id, "fase"),
      kegiatan: x.kegiatan,
      bahan_id: petaWajib(peta, x.bahan_id, "bahan"),
      dosis_per_1000: x.dosis_per_1000,
      satuan_dosis: x.satuan_dosis,
      tangki_per_1000: x.tangki_per_1000,
      jenis_kerja_id: petaWajib(peta, x.jenis_kerja_id, "jenis kerja"),
    });
  }

  const p = d.pengaturan;
  await A.ubahPengaturanUsaha(kx, {
    upah_per_hok: p.upah_per_hok,
    porsi_pengelola: p.porsi_pengelola,
    potong_biaya_umum: p.potong_biaya_umum,
    potong_penyusutan: p.potong_penyusutan,
    perlakuan_rugi: p.perlakuan_rugi,
    jatah_pribadi_per_minggu: p.jatah_pribadi_per_minggu,
    siklus_per_tahun: p.siklus_per_tahun,
    masa_manfaat_persiapan_milik_tahun: p.masa_manfaat_persiapan_milik_tahun,
    siklus_berjalan_id: petaWajib(peta, p.siklus_berjalan_id, "musim berjalan"),
  });
  // Konteks menyimpan pengaturan saat dibuat: dibuat ulang agar jatah, upah, dan musim berjalan terbaca.
  const kxPemodal = await A.konteksUsaha(db, k.pemodal, k.usaha);
  const kxPengelola = await A.konteksUsaha(db, k.pengelola, k.usaha);
  return { ...k, db, kxPemodal, kxPengelola, peta, subJatahAcuan };
}

// ===========================================================================
// Riwayat sebelum hari D (A.buat, nomor bukti workbook)
// ===========================================================================

type Pelaku = "pemodal" | "pengelola";

/** Siapa yang mencatat baris transaksi di aplikasi (rancangan §7: dana operasional = Pengelola). */
function pelakuTransaksi(t: TransaksiHitung): Pelaku {
  if (t.status === "cicilan_hutang") return "pemodal";
  return t.sumber_dana === "dana_operasional" ? "pengelola" : "pemodal";
}

function jenisSub(d: DataHitung, sub_id: Id | null): string | null {
  return d.sub_kategori.find((s) => s.id === sub_id)?.jenis ?? null;
}

function tindakanTransaksiAcuan(d: DataHitung, t: TransaksiHitung): A.Tindakan {
  if (t.status === "cicilan_hutang") return "kelola_dana_hutang";
  if (t.sumber_dana === "kas_pemodal") return "catat_kas_pemodal";
  return jenisSub(d, t.sub_kategori_id) === "piutang_pengelola" ? "catat_belanja_pribadi" : "catat_belanja_dana_operasional";
}

async function asetUntuk(k: KebunAcuan, d: DataHitung, aset_id: Id | null, kx: A.Konteks, tindakan: A.Tindakan): Promise<string | null> {
  if (!aset_id) return null;
  const ada = k.peta.get(aset_id);
  if (ada) return ada;
  const a = d.aset.find((x) => x.id === aset_id);
  if (!a) throw new Error(`Aset ${aset_id} tidak ada di acuan.`);
  const r = await A.buat(kx, tindakan, S.aset, { nama: a.nama, umur_tahun: a.umur_tahun });
  k.peta.set(aset_id, r.id);
  return r.id;
}

/** Mencatat semua baris bertanggal < `sebelum` lewat A.buat, urutan baris workbook, nomor bukti workbook. */
export async function semaiRiwayat(k: KebunAcuan, acuan: Acuan, sebelum: Tanggal): Promise<void> {
  const d = acuan.data.inti;
  const kx = (p: Pelaku) => (p === "pemodal" ? k.kxPemodal : k.kxPengelola);
  const m = (id: Id | null | undefined, apa: string) => petaWajib(k.peta, id, apa);

  for (const x of d.dana_operasional.filter((r) => r.tanggal < sebelum)) {
    const r = await A.buat(k.kxPemodal, "kelola_dana_hutang", S.dana_operasional, { tanggal: x.tanggal, jumlah: x.jumlah, uraian: x.uraian });
    k.peta.set(x.id, r.id);
  }
  for (const h of d.hutang.filter((r) => r.tanggal < sebelum)) {
    const r = await A.buat(k.kxPemodal, "kelola_dana_hutang", S.hutang, {
      tanggal: h.tanggal,
      pihak: h.pihak,
      uraian: h.uraian,
      jumlah_awal: h.jumlah_awal,
      jatuh_tempo: h.jatuh_tempo,
      terkait: h.terkait,
      tahun_usaha_id: m(h.tahun_usaha_id, "tahun usaha"),
      unit_id: m(h.unit_id, "lahan"),
      transaksi_asal_id: m(h.transaksi_asal_id, "transaksi asal"),
    });
    k.peta.set(h.id, r.id);
  }
  for (const t of d.transaksi.filter((r) => r.tanggal < sebelum)) {
    const pelaku = kx(pelakuTransaksi(t));
    const tindakan = tindakanTransaksiAcuan(d, t);
    const r = await A.buat(pelaku, tindakan, S.transaksi, {
      tanggal: t.tanggal,
      no_bukti: t.no_bukti,
      sub_kategori_id: m(t.sub_kategori_id, "sub kategori"),
      lingkup_unit: t.lingkup_unit,
      unit_id: m(t.unit_id, "lahan"),
      siklus_id: m(t.siklus_id, "musim"),
      tahun_usaha_id: m(t.tahun_usaha_id, "tahun usaha"),
      uraian: t.uraian,
      satuan_id: m(t.satuan_id, "satuan"),
      kuantitas: t.kuantitas,
      harga_satuan: t.harga_satuan,
      jumlah: t.jumlah,
      status: t.status,
      dibayar_ke: t.dibayar_ke,
      sumber_dana: t.sumber_dana,
      bahan_id: m(t.bahan_id, "bahan"),
      satuan_beli: t.satuan_beli,
      hutang_id: m(t.hutang_id, "hutang"),
      aset_id: await asetUntuk(k, d, t.aset_id, pelaku, tindakan),
    });
    k.peta.set(t.id, r.id);
  }
  for (const g of d.kegiatan.filter((r) => r.tanggal < sebelum)) {
    const r = await A.buat(k.kxPengelola, "catat_kegiatan", S.kegiatan, {
      tanggal: g.tanggal,
      unit_id: m(g.unit_id, "lahan"),
      jenis_kegiatan_id: m(g.jenis_kegiatan_id, "jenis kegiatan"),
      uraian: g.uraian,
      jumlah_pekerja: g.jumlah_pekerja,
      pekerja_harian: g.pekerja_harian,
      porsi_hok: g.porsi_hok,
      status: g.status,
      kondisi: g.kondisi,
    });
    k.peta.set(g.id, r.id);
    for (const p of d.pemakaian_bahan.filter((x) => x.kegiatan_id === g.id)) {
      const b = await A.buat(k.kxPengelola, "catat_kegiatan", S.pemakaian_bahan, { kegiatan_id: r.id, bahan_id: m(p.bahan_id, "bahan")!, jumlah: p.jumlah });
      k.peta.set(p.id, b.id);
    }
  }
  for (const j of d.penjualan.filter((r) => r.tanggal < sebelum)) {
    const r = await A.buat(k.kxPemodal, "catat_penjualan", S.penjualan, {
      tanggal: j.tanggal,
      unit_id: m(j.unit_id, "lahan"),
      siklus_id: m(j.siklus_id, "musim"),
      berat_kg: j.berat_kg,
      harga_per_kg: j.harga_per_kg,
      potongan_per_kg: j.potongan_per_kg,
    });
    k.peta.set(j.id, r.id);
  }
}

// ===========================================================================
// Ulang satu hari lewat perintah formulir
// ===========================================================================

export type NamaPerintah = "kirimDana" | "catatHutang" | "bayarHutang" | "catatBelanja" | "ambilSisaJatah" | "catatKegiatan" | "catatPenjualan";

export type CatatanUlang = {
  /** id baris acuan ("TR-104", "UH!38", "HDO!8"). */
  asal: Id;
  label: string;
  tanggal: Tanggal;
  perintah: NamaPerintah;
  pelaku: Pelaku;
  kunci: string;
  kunci_asal?: string;
  hasil: HasilCatat;
  /** Mengirim ulang FormData yang sama (kunci sama), seperti Antrean sesudah jawaban hilang. */
  kirimUlang: () => Promise<HasilCatat>;
};

export type HasilHari = { catatan: CatatanUlang[]; ditolak: string[]; ms: number[] };

/** 32 hex dari crypto (K-6), seperti kunciBaru() di HP. */
export function kunciUji(): string {
  return randomBytes(16).toString("hex");
}

type Nilai = string | number | boolean | null | undefined;
type Isian = [string, Nilai, ("rp" | "ds")?][];

/** Teks seperti yang diketik di HP: rupiah "Rp 13.333", desimal "1,5" / "2.500". */
function teksIsian(v: Nilai, jenis?: "rp" | "ds"): string | null {
  if (v === undefined) return null;
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "on" : null;
  if (typeof v === "number") {
    if (jenis === "rp") return Number.isInteger(v) ? formatRupiah(v) : String(v);
    return formatAngka(v, 10);
  }
  return v;
}

/** FormData seperti kiriman FormDraf / IsianKirim: isian + kunci_kirim, pengguna_draf, usaha_draf, kunci_asal. */
function formData(kx: A.Konteks, isian: Isian, kunci: string, kunci_asal?: string): FormData {
  const fd = new FormData();
  for (const [nama, nilai, jenis] of isian) {
    const t = teksIsian(nilai, jenis);
    if (t !== null) fd.append(nama, t);
  }
  fd.append("kunci_kirim", kunci);
  fd.append("pengguna_draf", kx.pengguna.id);
  fd.append("usaha_draf", kx.usaha_id);
  if (kunci_asal) fd.append("kunci_asal", kunci_asal);
  return fd;
}

type Perintah = (kx: A.Konteks, isian: unknown, opsi: OpsiCatat) => Promise<HasilCatat>;

const PERINTAH: Record<NamaPerintah, Perintah> = {
  kirimDana,
  catatHutang,
  bayarHutang,
  catatBelanja,
  ambilSisaJatah,
  catatKegiatan,
  catatPenjualan,
};

/** Jalur Server Action (rancangan §3.5, jalankanKirim I1) tanpa Next: periksaKiriman → uraiFormData → perintah. */
async function jalankan(kx: A.Konteks, perintah: NamaPerintah, fd: FormData, hariIni: Tanggal, tanpaPeringatan: boolean): Promise<HasilCatat> {
  const k = periksaKiriman(kx, kx.usaha_id, fd);
  return PERINTAH[perintah](kx, uraiFormData(fd), { hariIni, kunci: k.kunci, kunci_asal: k.kunci_asal, tanpaPeringatan });
}

export type RencanaBaris = { asal: Id; label: string; perintah: NamaPerintah; pelaku: Pelaku; isian: Isian; kelompokNota: string | null };

/** Isian formulir Catat belanja untuk satu baris transaksi acuan (pengelola atau Pemodal). */
function isianBelanja(k: KebunAcuan, t: TransaksiHitung): Isian {
  const m = (id: Id | null | undefined, apa: string) => petaWajib(k.peta, id, apa);
  const isian: Isian = [
    ["tanggal", t.tanggal],
    ["sub_kategori_id", m(t.sub_kategori_id, "sub kategori")],
    ["jumlah", t.jumlah, "rp"],
    ["kuantitas", t.kuantitas, "ds"],
    ["harga_satuan", t.harga_satuan, "rp"],
    ["bahan_id", m(t.bahan_id, "bahan")],
    ["satuan_beli", t.satuan_beli],
    ["satuan_id", t.bahan_id ? null : m(t.satuan_id, "satuan")],
    ["unit_id", t.lingkup_unit === "unit" ? m(t.unit_id, "lahan") : null],
    // Formulir tidak pernah menulis 'belum'; baris workbook 'belum' dikirim tanpa lingkup (akan menjadi Umum).
    ["lingkup_unit", t.lingkup_unit === "belum" ? null : t.lingkup_unit],
    ["siklus_id", m(t.siklus_id, "musim")],
    ["tahun_usaha_id", m(t.tahun_usaha_id, "tahun usaha")],
    ["uraian", t.uraian],
    ["dibayar_ke", t.dibayar_ke],
    ["status", t.status],
    ["sumber_dana", t.sumber_dana],
  ];
  return isian;
}

/** Isian Catat belanja (objek polos seperti `uraiFormData`) untuk satu transaksi acuan; untuk uji negatif. */
export function isianCatatBelanja(k: KebunAcuan, t: TransaksiHitung): Record<string, unknown> {
  const fd = new FormData();
  for (const [nama, nilai, jenis] of isianBelanja(k, t)) {
    const teks = teksIsian(nilai, jenis);
    if (teks !== null) fd.append(nama, teks);
  }
  return uraiFormData(fd);
}

/** Rencana pencatatan satu tanggal: urutan kiriman, hutang, kegiatan, transaksi (baris workbook), penjualan. */
export function rencanaHari(k: KebunAcuan, acuan: Acuan, tanggal: Tanggal): RencanaBaris[] {
  const d = acuan.data.inti;
  const m = (id: Id | null | undefined, apa: string) => petaWajib(k.peta, id, apa);
  const hasil: RencanaBaris[] = [];

  for (const x of d.dana_operasional.filter((r) => r.tanggal === tanggal)) {
    hasil.push({
      asal: x.id,
      label: x.id,
      perintah: "kirimDana",
      pelaku: "pemodal",
      kelompokNota: null,
      isian: [
        ["tanggal", x.tanggal],
        ["jumlah", x.jumlah, "rp"],
        ["uraian", x.uraian],
      ],
    });
  }
  for (const h of d.hutang.filter((r) => r.tanggal === tanggal)) {
    hasil.push({
      asal: h.id,
      label: h.id,
      perintah: "catatHutang",
      pelaku: "pemodal",
      kelompokNota: null,
      isian: [
        ["tanggal", h.tanggal],
        ["pihak", h.pihak],
        ["uraian", h.uraian],
        ["jumlah_awal", h.jumlah_awal, "rp"],
        ["jatuh_tempo", h.jatuh_tempo],
        ["terkait", h.terkait],
        ["tahun_usaha_id", m(h.tahun_usaha_id, "tahun usaha")],
        ["unit_id", m(h.unit_id, "lahan")],
      ],
    });
  }
  for (const g of d.kegiatan.filter((r) => r.tanggal === tanggal)) {
    const isian: Isian = [
      ["tanggal", g.tanggal],
      ["unit_id", m(g.unit_id, "lahan")],
      ["jenis_kegiatan_id", m(g.jenis_kegiatan_id, "jenis kegiatan")],
      ["uraian", g.uraian],
      ["jumlah_pekerja", g.jumlah_pekerja, "ds"],
      ["pekerja_harian", g.pekerja_harian],
      ["porsi_hok", g.porsi_hok, "ds"],
      ["status", g.status],
      ["kondisi", g.kondisi],
    ];
    d.pemakaian_bahan
      .filter((p) => p.kegiatan_id === g.id)
      .forEach((p, i) => {
        isian.push([`bahan.${i}.bahan_id`, m(p.bahan_id, "bahan")], [`bahan.${i}.jumlah`, p.jumlah, "ds"]);
      });
    hasil.push({ asal: g.id, label: g.id, perintah: "catatKegiatan", pelaku: "pengelola", kelompokNota: null, isian });
  }

  let sebelumnya: { kelompok: string; ciri: string } | null = null;
  for (const t of d.transaksi.filter((r) => r.tanggal === tanggal)) {
    const label = t.no_bukti ?? t.id;
    if (t.status === "cicilan_hutang") {
      sebelumnya = null;
      hasil.push({
        asal: t.id,
        label,
        perintah: "bayarHutang",
        pelaku: "pemodal",
        kelompokNota: null,
        // Semua kolom bawaan dikirim (kosong = kosong), agar bawaan hutang tidak menimpa nilai baris workbook.
        isian: [
          ["hutang_id", m(t.hutang_id, "hutang")],
          ["tanggal", t.tanggal],
          ["jumlah", t.jumlah, "rp"],
          ["kuantitas", t.kuantitas, "ds"],
          ["harga_satuan", t.harga_satuan, "rp"],
          ["satuan_id", m(t.satuan_id, "satuan")],
          ["dibayar_ke", t.dibayar_ke],
          ["sub_kategori_id", m(t.sub_kategori_id, "sub kategori")],
          ["unit_id", t.lingkup_unit === "unit" ? m(t.unit_id, "lahan") : null],
          ["siklus_id", m(t.siklus_id, "musim")],
          ["tahun_usaha_id", m(t.tahun_usaha_id, "tahun usaha")],
          ["sumber_dana", t.sumber_dana],
          ["uraian", t.uraian],
        ],
      });
      continue;
    }
    const pelaku = pelakuTransaksi(t);
    if (pelaku === "pengelola" && k.subJatahAcuan && t.sub_kategori_id === k.subJatahAcuan) {
      sebelumnya = null;
      hasil.push({
        asal: t.id,
        label,
        perintah: "ambilSisaJatah",
        pelaku,
        kelompokNota: null,
        isian: [
          ["tanggal", t.tanggal],
          ["jumlah", nilaiTx(t), "rp"],
        ],
      });
      continue;
    }
    const isian = isianBelanja(k, t);
    if (t.aset_id) {
      const ada = k.peta.get(t.aset_id);
      const a = d.aset.find((x) => x.id === t.aset_id);
      if (ada) isian.push(["aset.pilihan", "ada"], ["aset.aset_id", ada]);
      else isian.push(["aset.pilihan", "baru"], ["aset.nama", a?.nama ?? null], ["aset.umur_tahun", a?.umur_tahun ?? null, "ds"]);
    }
    const golongan = jenisSub(d, t.sub_kategori_id) === "piutang_pengelola" ? "pribadi" : "kebun";
    const ciri = t.dibayar_ke ? JSON.stringify([pelaku, t.sumber_dana, t.dibayar_ke.trim().toLowerCase(), golongan]) : null;
    let kelompok: string | null = null;
    // Aset baru di baris kedua nota tidak bisa mengacu aset baris pertama; baris beraset tetap catatan sendiri.
    if (ciri && !t.aset_id) {
      kelompok = sebelumnya && sebelumnya.ciri === ciri ? sebelumnya.kelompok : t.id;
      sebelumnya = { kelompok, ciri };
    } else {
      sebelumnya = null;
    }
    hasil.push({ asal: t.id, label, perintah: "catatBelanja", pelaku, kelompokNota: kelompok, isian });
  }

  for (const j of d.penjualan.filter((r) => r.tanggal === tanggal)) {
    hasil.push({
      asal: j.id,
      label: j.id,
      perintah: "catatPenjualan",
      pelaku: "pengelola",
      kelompokNota: null,
      isian: [
        ["tanggal", j.tanggal],
        ["unit_id", m(j.unit_id, "lahan")],
        ["siklus_id", m(j.siklus_id, "musim")],
        ["berat_kg", j.berat_kg, "ds"],
        ["harga_per_kg", j.harga_per_kg, "rp"],
        ["potongan_per_kg", j.potongan_per_kg, "rp"],
      ],
    });
  }
  return hasil;
}

/**
 * Mencatat semua baris satu tanggal lewat perintah formulir dengan hariIni = tanggal itu. Baris yang ditolak
 * dicatat (nomor bukti/id, tanggal, perintah, pesan) dan pencatatan berlanjut.
 */
export async function ulangHari(k: KebunAcuan, acuan: Acuan, tanggal: Tanggal, opsi: { tanpaPeringatan?: boolean } = {}): Promise<HasilHari> {
  const hasil: HasilHari = { catatan: [], ditolak: [], ms: [] };
  const kunciKelompok = new Map<string, string>();
  for (const r of rencanaHari(k, acuan, tanggal)) {
    const kx = r.pelaku === "pemodal" ? k.kxPemodal : k.kxPengelola;
    const kunci = kunciUji();
    const kunci_asal = r.kelompokNota && r.kelompokNota !== r.asal ? kunciKelompok.get(r.kelompokNota) : undefined;
    if (r.kelompokNota === r.asal) kunciKelompok.set(r.asal, kunci);
    const fd = formData(kx, r.isian, kunci, kunci_asal);
    const mulai = performance.now();
    try {
      const h = await jalankan(kx, r.perintah, fd, tanggal, opsi.tanpaPeringatan ?? false);
      hasil.ms.push(performance.now() - mulai);
      k.peta.set(r.asal, h.id);
      if (h.ids.aset) {
        const t = acuan.data.inti.transaksi.find((x) => x.id === r.asal);
        if (t?.aset_id) k.peta.set(t.aset_id, h.ids.aset);
      }
      hasil.catatan.push({
        asal: r.asal,
        label: r.label,
        tanggal,
        perintah: r.perintah,
        pelaku: r.pelaku,
        kunci,
        kunci_asal,
        hasil: h,
        kirimUlang: () => jalankan(kx, r.perintah, formData(kx, r.isian, kunci, kunci_asal), tanggal, opsi.tanpaPeringatan ?? false),
      });
    } catch (e) {
      const jenis = e instanceof Error ? e.constructor.name : typeof e;
      hasil.ditolak.push(`${r.label} ${tanggal} (${r.perintah}, ${r.pelaku}): ${jenis}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return hasil;
}

// ===========================================================================
// Oracle 1: mesin dari basis data vs mesin dari acuan
// ===========================================================================

const TOLERANSI = 0.01;

function sama(a: number | null | undefined, b: number | null | undefined): boolean {
  if (a == null || b == null) return a == null && b == null;
  return Math.abs(a - b) <= TOLERANSI;
}

/**
 * Selisih DO (dana.*, kiriman per id, per minggu), stok per bahan, kasbon/belum dibayar tenaga kerja, transaksi per
 * jenis (TX-3/TX-4), dan hutang per id (HT-1..HT-4).
 * `db` dari hitungUsaha(kebun), `ref` dari hitungInti(acuanSampai(...)). Id acuan dipetakan lewat `peta`.
 */
export function bedaOracle1(db: HasilHitungInti, ref: HasilHitungInti, peta: Map<Id, string>): string[] {
  const beda: string[] = [];
  const cek = (nama: string, a: number | null | undefined, b: number | null | undefined) => {
    if (!sama(a, b)) beda.push(`${nama}: basis data ${a}, acuan ${b}`);
  };
  const cekTeks = (nama: string, a: unknown, b: unknown) => {
    if (a !== b) beda.push(`${nama}: basis data ${String(a)}, acuan ${String(b)}`);
  };

  const kunciDana = [
    "diterima",
    "dibelanjakan",
    "sisa",
    "talangan",
    "sisa_kiriman",
    "sisa_bersih",
    "belanja_kebun",
    "belanja_pribadi",
    "sisa_jatah_minggu_ini",
    "laju_per_hari",
    "perkiraan_cukup_hari",
  ] as const;
  for (const kunci of kunciDana) cek(`dana.${kunci}`, db.dana[kunci], ref.dana[kunci]);

  cekTeks("dana.kiriman.length", db.dana.kiriman.length, ref.dana.kiriman.length);
  for (const r of ref.dana.kiriman) {
    const idDb = peta.get(r.dana_operasional_id);
    const x = db.dana.kiriman.find((y) => y.dana_operasional_id === idDb);
    if (!x) {
      beda.push(`dana.kiriman ${r.dana_operasional_id}: tidak ada di basis data`);
      continue;
    }
    cekTeks(`dana.kiriman ${r.dana_operasional_id}.tanggal`, x.tanggal, r.tanggal);
    cek(`dana.kiriman ${r.dana_operasional_id}.jumlah`, x.jumlah, r.jumlah);
    cek(`dana.kiriman ${r.dana_operasional_id}.terpakai`, x.terpakai, r.terpakai);
    cek(`dana.kiriman ${r.dana_operasional_id}.sisa`, x.sisa, r.sisa);
    cekTeks(`dana.kiriman ${r.dana_operasional_id}.status`, x.status, r.status);
  }
  // Urutan pemakaian kiriman (DO-4) harus sama.
  cekTeks(
    "dana.kiriman urutan",
    db.dana.kiriman.map((x) => x.dana_operasional_id).join(","),
    ref.dana.kiriman.map((x) => peta.get(x.dana_operasional_id)).join(","),
  );

  cekTeks("dana.per_minggu.length", db.dana.per_minggu.length, ref.dana.per_minggu.length);
  ref.dana.per_minggu.forEach((r, i) => {
    const x = db.dana.per_minggu[i];
    if (!x) return;
    cekTeks(`dana.per_minggu[${i}].minggu`, x.minggu, r.minggu);
    cek(`dana.per_minggu ${r.minggu}.kebun`, x.kebun, r.kebun);
    cek(`dana.per_minggu ${r.minggu}.pribadi`, x.pribadi, r.pribadi);
    cekTeks(`dana.per_minggu ${r.minggu}.status`, x.status, r.status);
  });

  for (const r of ref.stok.bahan) {
    const idDb = peta.get(r.bahan_id);
    const x = db.stok.bahan.find((y) => y.bahan_id === idDb);
    if (!x) {
      beda.push(`stok ${r.bahan_id}: tidak ada di basis data`);
      continue;
    }
    cek(`stok ${r.bahan_id}.dibeli`, x.dibeli, r.dibeli);
    cek(`stok ${r.bahan_id}.dipakai`, x.dipakai, r.dipakai);
    cek(`stok ${r.bahan_id}.sisa`, x.sisa, r.sisa);
    cekTeks(`stok ${r.bahan_id}.status`, x.status, r.status);
    cekTeks(`stok ${r.bahan_id}.kemasan_tanpa_isi`, x.kemasan_tanpa_isi, r.kemasan_tanpa_isi);
  }

  cek("tenaga_kerja.kasbon.jumlah", db.tenaga_kerja.kasbon.jumlah, ref.tenaga_kerja.kasbon.jumlah);
  cek("tenaga_kerja.kasbon.banyak", db.tenaga_kerja.kasbon.banyak, ref.tenaga_kerja.kasbon.banyak);
  cekTeks("tenaga_kerja.kasbon.tertua", db.tenaga_kerja.kasbon.tertua, ref.tenaga_kerja.kasbon.tertua);
  cek("tenaga_kerja.belum_dibayar", db.tenaga_kerja.belum_dibayar, ref.tenaga_kerja.belum_dibayar);

  // Baris Kas Pemodal dan cicilan hutang tidak tampak di DO: TX-3/TX-4 per jenis dan HT-1..4 per hutang
  // memastikan efek catatBelanja (Pemodal), catatHutang, dan bayarHutang juga sama dengan workbook.
  for (const j of Object.keys(ref.transaksi.per_jenis) as (keyof HasilHitungInti["transaksi"]["per_jenis"])[]) {
    cek(`transaksi.per_jenis.${j}`, db.transaksi.per_jenis[j], ref.transaksi.per_jenis[j]);
  }
  cek("transaksi.tanpa_jenis", db.transaksi.tanpa_jenis, ref.transaksi.tanpa_jenis);
  cek("transaksi.total", db.transaksi.total, ref.transaksi.total);

  cekTeks("hutang.length", db.hutang.hutang.length, ref.hutang.hutang.length);
  for (const r of ref.hutang.hutang) {
    const idDb = peta.get(r.hutang_id);
    const x = db.hutang.hutang.find((y) => y.hutang_id === idDb);
    if (!x) {
      beda.push(`hutang ${r.hutang_id}: tidak ada di basis data`);
      continue;
    }
    cek(`hutang ${r.hutang_id}.dibayar`, x.dibayar, r.dibayar);
    cek(`hutang ${r.hutang_id}.sisa`, x.sisa, r.sisa);
    cekTeks(`hutang ${r.hutang_id}.status`, x.status, r.status);
    cekTeks(`hutang ${r.hutang_id}.jatuh_tempo`, x.jatuh_tempo, r.jatuh_tempo);
  }
  cek("hutang.total_sisa", db.hutang.total_sisa, ref.hutang.total_sisa);
  return beda;
}

// ===========================================================================
// Ekspor untuk uji jalan di HP (SAWALA_ALUR_KELUAR)
// ===========================================================================

export type AngkaHariIni = {
  sisa_dana_operasional: number;
  cukup_hari: number;
  sisa_jatah_minggu_ini: number | null;
  pribadi_minggu_ini: number;
  stok: { nama: string; satuan: string; sisa: number; status: string }[];
};

/** Angka yang dilihat Pengelola di Hari ini dan Stok (K-10, K-11). */
export function angkaHariIni(h: A.HasilHitungUsaha, hariIni: Tanggal): AngkaHariIni {
  const satuan = new Map(h.data.satuan.map((s) => [s.id, s.nama]));
  return {
    sisa_dana_operasional: h.inti.dana.sisa_bersih,
    cukup_hari: h.inti.dana.perkiraan_cukup_hari,
    sisa_jatah_minggu_ini: h.inti.dana.sisa_jatah_minggu_ini,
    pribadi_minggu_ini: h.inti.dana.per_minggu.find((m) => m.minggu === seninDari(hariIni))?.pribadi ?? 0,
    stok: h.inti.stok.bahan.map((s) => {
      const b = h.data.bahan.find((x) => x.id === s.bahan_id)!;
      return { nama: b.nama, satuan: satuan.get(b.satuan_pakai_id) ?? "", sisa: s.sisa, status: label("status_stok", s.status, "sawala") };
    }),
  };
}

function tulisAngka(judul: string, a: AngkaHariIni): string[] {
  return [
    `## ${judul}`,
    "",
    `- Sisa dana operasional: ${formatRupiah(a.sisa_dana_operasional)} (cukup ±${formatAngka(a.cukup_hari, 1)} hari)`,
    `- Sisa jatah minggu ini: ${a.sisa_jatah_minggu_ini == null ? "—" : formatRupiah(a.sisa_jatah_minggu_ini)}`,
    `- Belanja pribadi minggu ini: ${formatRupiah(a.pribadi_minggu_ini)}`,
    "",
    "| Bahan | Sisa | Status |",
    "|---|---|---|",
    ...a.stok.map((s) => `| ${s.nama} | ${formatAngka(s.sisa, 3)} ${s.satuan} | ${s.status} |`),
    "",
  ];
}

/** Baris hari D dalam bahasa formulir (nama, bukan id), untuk diketik ulang di HP. */
function daftarIsianHari(acuan: Acuan, tanggal: Tanggal, kebun: KebunAcuan): string[] {
  const d = acuan.data.inti;
  const nama = (xs: { id: Id; nama?: string | null; kode?: string }[], id: Id | null | undefined) =>
    id == null ? "Umum" : (xs.find((x) => x.id === id)?.nama ?? xs.find((x) => x.id === id)?.kode ?? id);
  const angka = (v: number | null | undefined) => (v == null ? "—" : formatAngka(v, 3));
  const rp = (v: number | null | undefined) => (v == null ? "—" : formatRupiah(v));
  const baris: string[] = [];
  for (const r of rencanaHari(kebun, acuan, tanggal)) {
    const akun = r.pelaku === "pemodal" ? "Pemodal" : "Pengelola";
    const t = d.transaksi.find((x) => x.id === r.asal);
    const g = d.kegiatan.find((x) => x.id === r.asal);
    const x = d.dana_operasional.find((y) => y.id === r.asal);
    const h = d.hutang.find((y) => y.id === r.asal);
    if (t) {
      const bhn = t.bahan_id ? `, bahan ${nama(d.bahan, t.bahan_id)} (${t.satuan_beli === "kemasan" ? "kemasan" : "satuan pakai"})` : "";
      const nota = r.kelompokNota && r.kelompokNota !== r.asal ? " · Tambah barang dari nota yang sama" : "";
      baris.push(
        `- [ ] ${r.label} · ${akun} · ${r.perintah === "bayarHutang" ? "Bayar hutang" : "Catat belanja"}${nota}: ${nama(d.sub_kategori, t.sub_kategori_id)}, ` +
          `${angka(t.kuantitas)} × ${rp(t.harga_satuan)}${t.jumlah != null ? ` (jumlah ${rp(t.jumlah)})` : ""}${bhn}, lahan ${nama(d.unit, t.unit_id)}, ` +
          `musim ${nama(d.siklus, t.siklus_id)}, ${t.status}, ${t.sumber_dana === "dana_operasional" ? "Dana operasional" : "Kas Pemodal"}, dibayar ke ${t.dibayar_ke ?? "—"}`,
      );
    } else if (g) {
      const bhn = d.pemakaian_bahan.filter((p) => p.kegiatan_id === g.id).map((p) => `${nama(d.bahan, p.bahan_id)} ${angka(p.jumlah)}`);
      baris.push(
        `- [ ] ${r.label} · ${akun} · Catat kegiatan: ${nama(d.jenis_kegiatan, g.jenis_kegiatan_id)}, lahan ${nama(d.unit, g.unit_id)}, ` +
          `${angka(g.jumlah_pekerja)} pekerja${g.pekerja_harian ? " harian" : ""}, porsi ${angka(g.porsi_hok)}, ${g.status}` +
          `${bhn.length ? `, bahan: ${bhn.join("; ")}` : ""}`,
      );
    } else if (x) {
      baris.push(`- [ ] ${r.label} · ${akun} · Kirim dana: ${rp(x.jumlah)}`);
    } else if (h) {
      baris.push(`- [ ] ${r.label} · ${akun} · Tambah hutang: ${h.pihak}, ${rp(h.jumlah_awal)}, jatuh tempo ${h.jatuh_tempo ?? "—"}`);
    } else {
      baris.push(`- [ ] ${r.label} · ${akun} · ${r.perintah}`);
    }
  }
  return baris;
}

/** Folder ekspor uji jalan: harus di luar repo (data kebun dan sandi uji tidak boleh masuk repo). Dibuat bila belum ada. */
function folderUjiJalan(folder: string): string {
  const repo = path.resolve(import.meta.dirname, "..", "..");
  const tujuan = path.resolve(folder);
  const relatif = path.relative(repo, tujuan);
  const diLuar = relatif === ".." || relatif.startsWith(".." + path.sep) || path.isAbsolute(relatif);
  if (!diLuar) throw new Error(`SAWALA_ALUR_KELUAR tidak boleh di dalam repo (${tujuan}).`);
  fs.mkdirSync(tujuan, { recursive: true });
  return tujuan;
}

/** Sandi acak untuk akun Pemodal dan Pengelola kebun ekspor (lewat tautan atur ulang admin, seperti alur nyata). */
async function akunUjiJalan(db: A.Db, kb: KebunAcuan): Promise<{ peran: string; pengenal: string; sandi: string }[]> {
  const akun: { peran: string; pengenal: string; sandi: string }[] = [];
  for (const [peran, p] of [
    ["Pemodal", kb.pemodal],
    ["Pengelola", kb.pengelola],
  ] as const) {
    const sandi = `uji-${randomBytes(9).toString("base64url")}`;
    const { token } = await A.buatTautanAturUlangAdmin(db, kb.admin, p.id);
    await A.aturUlangSandi(db, token, sandi);
    akun.push({ peran, pengenal: p.pengenal_masuk, sandi });
  }
  return akun;
}

/**
 * Menulis `sebelum-<D>.db` (kebun acuan dengan riwayat sebelum D, akun uji dengan sandi acak) dan `hari-<D>.md`
 * (daftar isian hari D, angka sebelum dan sesudah) ke `folder`. Menolak folder di dalam repo.
 */
export async function eksporJalan(folder: string, acuan: Acuan, hari: Tanggal, sebelum: AngkaHariIni, sesudah: AngkaHariIni): Promise<string[]> {
  const tujuan = folderUjiJalan(folder);
  const berkasDb = path.join(tujuan, `sebelum-${hari}.db`);
  for (const akhiran of ["", "-wal", "-shm"]) fs.rmSync(berkasDb + akhiran, { force: true });

  const { client, db } = await A.bukaDb("file:" + berkasDb.split(path.sep).join("/"));
  let akun: { peran: string; pengenal: string; sandi: string }[] = [];
  const kebun = await (async () => {
    try {
      const kb = await siapkanKebunAcuan(db, acuan);
      await semaiRiwayat(kb, acuan, hari);
      akun = await akunUjiJalan(db, kb);
      return kb;
    } finally {
      client.close();
    }
  })();

  const md = [
    `# Uji jalan hari ${hari} (dibuat uji/alur/hari-kerja.test.ts)`,
    "",
    "Berkas ini berisi data kebun dan sandi uji. Jangan disalin ke repo.",
    "",
    `Basis data: \`${berkasDb}\` (keadaan sebelum ${hari}).`,
    "",
    "| Akun | Pengenal | Sandi uji |",
    "|---|---|---|",
    ...akun.map((a) => `| ${a.peran} | ${a.pengenal} | ${a.sandi} |`),
    "",
    ...tulisAngka(`Sebelum ${hari} (Hari ini, hariIni = ${hari})`, sebelum),
    `## Isian hari ${hari} (urutan pencatatan)`,
    "",
    ...daftarIsianHari(acuan, hari, kebun),
    "",
    ...tulisAngka(`Sesudah semua isian ${hari}`, sesudah),
  ].join("\n");
  const berkasMd = path.join(tujuan, `hari-${hari}.md`);
  fs.writeFileSync(berkasMd, md, "utf8");
  return [berkasDb, berkasMd];
}

// ===========================================================================
// Ekspor untuk walkthrough Dashboard (rancangan Tahap 3 §7.5 langkah 1-3)
// ===========================================================================

/** Daftar periksa walkthrough §7.5 langkah 4-6, ditambah pemeriksaan yang diminta slice G, U dan kritik ux. */
const PERIKSA_WALKTHROUGH = [
  "## Daftar periksa (rancangan Tahap 3 §7.5)",
  "",
  "Preset HP (375×812):",
  "- [ ] Urutan bagian: (persiapan bila belum siap), judul, dua kartu keputusan, sorotan, entri baru, angka utama, grafik (dana operasional, arus kas, anggaran, kebutuhan), lengkapi data, kontrol data.",
  "- [ ] Tidak ada gulir mendatar di halaman mana pun yang dibuka di bawah.",
  "- [ ] Sorotan OK terlipat di \"{n} indikator OK\"; di desktop semua terbuka (ux S-5).",
  "- [ ] Setiap baris sorotan dan setiap ubin angka membuka halaman tersaring yang benar; baris lama (sebelum 30 hari terakhir) tetap terlihat (href memuat `dari=`).",
  "- [ ] Tautan Lengkapi data mendarat di baris `#baris-…` (cincin `:target`); baris nonaktif membuka `?nonaktif=1`.",
  "- [ ] \"Buka daftar lengkap\" membuka /lengkapi, dan menu Dashboard tetap bergaris bawah di sana (ux W-2).",
  "- [ ] Lembar Kirim dana: tombol selebar penuh di HP, keping jumlah, pratinjau \"Sesudah dicatat\", simpan berhasil.",
  "- [ ] Entri baru: centang, batal centang, \"Tandai semua sudah diperiksa\" (menandai baris yang tampil saja; jumlah \"belum diperiksa\" turun sebanyak itu). Kalimat \"Semua entri sudah diperiksa…\" hanya muncul bila tidak ada lagi yang belum diperiksa; riwayat workbook dicatat Pengelola, jadi kalimat itu tidak muncul di sini kecuali semua baris ditandai di Buku › Transaksi.",
  "- [ ] `#kontrol` terbuka sendiri bila ada CEK, tertutup bila \"Kesepuluh kontrol OK\".",
  "- [ ] Angka ubin panjang tidak meluap di dua kolom.",
  "- [ ] Grafik terbaca; \"Lihat sebagai tabel\" bekerja tanpa JS. Label minggu ganjil tersembunyi, label genap membawa tahun; label ujung kumulatif pindah ke bawah panel (G).",
  "- [ ] Tooltip grafik tidak keluar dari kartu; keyboard: Tab ke grafik, panah/Home/End/Escape (G).",
  "",
  "Preset desktop:",
  "- [ ] Dua kolom, aside kanan; angka utama selebar penuh di baris pertama (ux W-1).",
  "- [ ] Tidak ada celah kosong > 16 px antara Entri baru dan Lengkapi data pada lebar 1024 dan 1280 px (ux W-1).",
  "- [ ] Mode kontras tinggi Windows (forced-colors): batang dan isian meter tetap terlihat (G).",
  "",
  "Terakhir: bandingkan angka layar dengan tabel di atas, catat gesekan, kembalikan preset ke desktop.",
  "",
];

/**
 * Menulis `dashboard-<hariIni>.db` (kebun acuan dengan seluruh riwayat ≤ HARI_INI_WORKBOOK), folder `berkas`,
 * `dashboard-<hariIni>.md` (angka DTO Dashboard yang diharapkan untuk hariIni walkthrough, tanpa sandi) dan
 * `akun-dashboard-<hariIni>.md` (akun uji dengan sandi acak) ke `folder` di luar repo.
 * Angka dihitung dengan `hariIni` yang sama dengan server dev (`tanggalWib()` saat ekspor): bila walkthrough berjalan
 * di hari lain, ekspor ulang.
 */
export async function eksporDashboard(folder: string, acuan: Acuan, hariIni: Tanggal): Promise<string[]> {
  const tujuan = folderUjiJalan(folder);
  const berkasDb = path.join(tujuan, `dashboard-${hariIni}.db`);
  for (const akhiran of ["", "-wal", "-shm"]) fs.rmSync(berkasDb + akhiran, { force: true });
  const folderBerkas = path.join(tujuan, "berkas");
  fs.mkdirSync(folderBerkas, { recursive: true });

  const { client, db } = await A.bukaDb("file:" + berkasDb.split(path.sep).join("/"));
  let akun: { peran: string; pengenal: string; sandi: string }[] = [];
  let dto: DtoDashboard;
  try {
    const kb = await siapkanKebunAcuan(db, acuan);
    await semaiRiwayat(kb, acuan, tambahHari(HARI_INI_WORKBOOK, 1));
    akun = await akunUjiJalan(db, kb);
    const h = await A.hitungUsaha(kb.kxPemodal, { hariIni });
    dto = potongDashboard(penontonDari(kb.kxPemodal), h, hariIni, await muatDashboard(kb.kxPemodal, hariIni));
  } finally {
    client.close();
  }

  const rp = (v: number | null | undefined) => (v == null ? "—" : formatRupiah(v));
  const persen = (v: number | null | undefined) => (v == null ? "—" : teksPersen(v));
  const sel = (t: string | null | undefined) => (t ?? "—").replace(/\|/g, "\\|");
  const delapan = <T>(xs: T[]) => xs.slice(-8);
  const md = [
    `# Walkthrough Dashboard, hariIni ${hariIni} (dibuat uji/alur/dashboard.test.ts)`,
    "",
    "Berkas ini berisi angka kebun. Jangan disalin ke repo. Sandi uji ada di berkas akun terpisah.",
    "",
    `- Basis data: \`${berkasDb}\` (seluruh riwayat sampai ${HARI_INI_WORKBOOK}).`,
    `- Folder berkas (SAWALA_BERKAS_DIR): \`${folderBerkas}\`.`,
    `- Akun uji: \`${path.join(tujuan, `akun-dashboard-${hariIni}.md`)}\` (Pemodal dan Pengelola).`,
    "- Server: konfigurasi `sawala-dasbor` di `.claude/launch.json` (port 3102).",
    `- Angka di bawah dihitung untuk hariIni = ${hariIni}. Bila walkthrough dijalankan pada hari lain, ekspor ulang:`,
    "  `SAWALA_ALUR_KELUAR=<folder ini> npx vitest run uji/alur/dashboard.test.ts`, lalu sesuaikan nama berkas di launch.json.",
    "",
    "## Judul dan keputusan",
    "",
    `- Ringkasan: ${dto.ringkasan.teks} (KRITIS ${dto.ringkasan.kritis}, PERHATIAN ${dto.ringkasan.perhatian})`,
    `- Musim terbuka: ${dto.musim.terbuka.map((m) => `${m.nama} · dibuka ${m.tanggal_buka ?? "—"} · hari ke-${m.hari_ke ?? "—"}`).join("; ") || "Belum ada musim terbuka"}`,
    `- Saldo rugi dibawa: ${dto.musim.saldo_rugi_dibawa == null ? "tidak tampil" : rp(dto.musim.saldo_rugi_dibawa)}`,
    `- Dana perlu disiapkan · 30 hari (DN-6): ${rp(dto.kebutuhan ? Math.max(0, dto.kebutuhan.perlu) : null)}`,
    `- Dana operasional cukup: sisa ${rp(dto.dana.nilai)}, talangan ${rp(dto.dana.talangan)}, laju ${rp(dto.dana.laju_per_hari)}/hari, ` +
      `cukup ±${teksCukupHari(dto.dana.cukup_hari, dto.dana.laju_per_hari) ?? "—"} hari, status SR-2 ${dto.dana.status}, ` +
      `ambang ${dto.dana.hari_kritis}/${dto.dana.hari_perhatian} hari`,
    "",
    "## Angka utama",
    "",
    "| Kode | Judul | Nilai | Keterangan | Tujuan |",
    "|---|---|---|---|---|",
    ...dto.kartu.map((k) => `| ${k.kode} | ${sel(k.judul)} | ${rp(k.nilai)} | ${sel(k.keterangan)} | ${sel(k.href)} |`),
    `| — | Belanja pribadi minggu ini | ${rp(dto.ubin.jatah.pribadi)} | jatah ${rp(dto.ubin.jatah.per_minggu)} · ${sel(dto.ubin.jatah.status_label)} | #dana-operasional |`,
    `| — | Entri belum diperiksa | ${dto.ubin.belum_diperiksa?.banyak ?? "—"} | ${rp(dto.ubin.belum_diperiksa?.total)} | ${sel(dto.ubin.belum_diperiksa?.href)} |`,
    "",
    "## Sorotan (urutan layar)",
    "",
    "| Kode | Judul | Status | Keterangan | Tujuan |",
    "|---|---|---|---|---|",
    ...dto.sorotan.map((s) => `| ${s.kode} | ${sel(s.judul)} | ${s.status_label} | ${sel(s.keterangan)} | ${sel(s.href)} |`),
    "",
    "## Kontrol data",
    "",
    "| Kode | Judul | Status | Keterangan |",
    "|---|---|---|---|",
    ...(dto.kontrol ?? []).map((k) => `| ${k.kode} | ${sel(k.judul)} | ${k.status_label} | ${sel(k.keterangan)} |`),
    "",
    `## Entri baru dari Pengelola: ${dto.entri?.banyak ?? 0} belum diperiksa, ${dto.entri?.baris.length ?? 0} baris tampil`,
    "",
    ...(dto.entri?.baris ?? []).map((e) => `- ${sel(e.no_bukti)} · ${e.tanggal} · ${sel(e.judul)} · ${rp(e.nilai)}${e.diperiksa ? " (diperiksa)" : ""}`),
    "",
    `## Dana operasional per minggu (8 minggu terakhir; jatah ${rp(dto.dana_minggu.jatah)})`,
    "",
    "| Minggu | Kebun | Pribadi | % pribadi | Status |",
    "|---|---|---|---|---|",
    ...delapan(dto.dana_minggu.minggu).map(
      (m) => `| ${m.minggu}${m.berjalan ? " (berjalan)" : ""} | ${rp(m.kebun)} | ${rp(m.pribadi)} | ${persen(m.persen_pribadi)} | ${sel(m.status_label)} |`,
    ),
    `| Total | ${rp(dto.dana_minggu.total.kebun)} | ${rp(dto.dana_minggu.total.pribadi)} | ${persen(dto.dana_minggu.total.persen_pribadi)} | |`,
    "",
    `## Arus kas per minggu (8 minggu terakhir; rencana ${rp(dto.arus?.total_rencana)})`,
    "",
    "| Minggu | Keluar | Masuk | Kumulatif | % rencana |",
    "|---|---|---|---|---|",
    ...delapan(dto.arus?.minggu ?? []).map(
      (m) => `| ${m.minggu}${m.berjalan ? " (berjalan)" : ""} | ${rp(m.keluar)} | ${rp(m.masuk)} | ${rp(m.kumulatif)} | ${persen(m.persen_rencana)} |`,
    ),
    "",
    "## Realisasi dibanding rencana, per kategori",
    "",
    "| Kategori | Rencana | Realisasi | % | Status |",
    "|---|---|---|---|---|",
    ...(dto.anggaran?.baris ?? []).map((b) => `| ${sel(b.nama)}${b.bertanda ? " *" : ""} | ${rp(b.rencana)} | ${rp(b.realisasi)} | ${persen(b.rasio)} | ${b.status_label} |`),
    dto.anggaran
      ? `| Total | ${rp(dto.anggaran.total.rencana)} | ${rp(dto.anggaran.total.realisasi)} | ${persen(dto.anggaran.total.rasio)} | ${dto.anggaran.total_melebihi ? "Melebihi" : ""} |`
      : "",
    "",
    "## Dana yang perlu disiapkan, 30 hari",
    "",
    ...(dto.kebutuhan?.baris ?? []).map((b) => `- ${b.kode} ${b.tanda} ${sel(b.label)}: ${rp(Math.abs(b.nilai))}`),
    "",
    `## Lengkapi data: ${dto.lengkapi?.banyak_lengkapi ?? 0} hal perlu dilengkapi, ${dto.lengkapi?.banyak_info ?? 0} catatan lain`,
    "",
    ...(dto.lengkapi?.butir ?? []).map((b) => `- ${b.kode} (${b.tingkat}) ${sel(b.judul)}: ${b.banyak}`),
    "",
    ...PERIKSA_WALKTHROUGH,
  ].join("\n");
  const berkasMd = path.join(tujuan, `dashboard-${hariIni}.md`);
  fs.writeFileSync(berkasMd, md, "utf8");

  const mdAkun = [
    `# Akun uji walkthrough Dashboard ${hariIni}`,
    "",
    "Sandi uji acak untuk basis data uji di folder ini saja. Jangan disalin ke repo.",
    "",
    "| Akun | Pengenal | Sandi uji |",
    "|---|---|---|",
    ...akun.map((a) => `| ${a.peran} | ${a.pengenal} | ${a.sandi} |`),
    "",
  ].join("\n");
  const berkasAkun = path.join(tujuan, `akun-dashboard-${hariIni}.md`);
  fs.writeFileSync(berkasAkun, mdAkun, "utf8");
  return [berkasDb, berkasMd, berkasAkun];
}
