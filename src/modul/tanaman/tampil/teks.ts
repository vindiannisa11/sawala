/**
 * Kalimat layar Modul Tanaman (rancangan Tahap 5 §5.1, §6.2; keputusan kritik ux S-4, cocok S-8, S-12). Murni, tidak
 * pernah melempar, dan aman untuk klien.
 *
 * - Tidak ada nama bahan, fase, jenis kerja, atau angka agronomi di sini: nama datang dari data, angka bawaan dari
 *   pemanggil (`PARAMETER_PANEN_BAWAAN` mesin), jadi kalimat tetap benar untuk komoditas apa pun.
 * - Keadaan kosong punya varian per peran (ux S-4): Pengaturan hanya untuk Pemodal, jadi Pengelola diminta menghubungi
 *   Pemodal ("Minta Pemodal …"), bukan diarahkan ke Pengaturan.
 */
import type { Tanggal } from "../../../inti/hitung/jenis";
import { formatAngka, formatRupiah } from "../../../inti/angka";
import { frasaMusim, rupiahBertanda, tanggalPendek } from "../../../inti/tampil/teks-umum";
import { labelTanaman } from "../hitung/label";
import type { KodeFase, StatusPanen } from "../hitung/jenis";

/** Peran penonton untuk memilih varian kalimat. */
export type PeranTeks = "pemodal" | "pengelola";

/** Teks chip untuk nilai yang datang dari bawaan mesin (D-10). */
export const TEKS_BAWAAN = "bawaan";

export const TEKS_BELUM_TANGGAL_TANAM = "Belum ada tanggal tanam";

/** Musim selain musim berjalan (kritik cocok S-12). */
export const TEKS_HANYA_MUSIM_BERJALAN = "Umur dan perkiraan panen hanya untuk musim berjalan.";

export const TEKS_ISI_PROYEKSI = "Isi produktivitas dan harga jual proyeksi";

/** Judul hero Proyeksi laba bila masukan proyeksi kosong (ux S-4): perintah isi hanya untuk Pemodal yang bisa mengisinya. */
export function judulIsiProyeksi(peran: PeranTeks): string {
  return peran === "pemodal" ? TEKS_ISI_PROYEKSI : "Produktivitas dan harga jual proyeksi belum diisi";
}

/** Dasar pembagian tabel analisis kumulatif (layar §0.4). */
export const TEKS_DASAR_KUMULATIF = "Biaya berlahan Umum dibagi ke semua lahan aktif menurut luas (kumulatif, semua musim).";

/** Musim belum punya baris tanam (lahan belum diikutkan). */
export const TEKS_BELUM_DIIKUTKAN = "Lahan belum diikutkan ke musim ini. Biaya Umum sementara dibagi ke semua lahan aktif.";

export const TEKS_CATATAN_TERLIHAT = "Catatan terlihat oleh semua anggota.";

export const TEKS_SENSITIVITAS =
  "Laba musim pada tiap pasangan produktivitas dan harga jual. Sel bertanda adalah proyeksi dengan nilai yang diisi sekarang.";

/** Judul kolom tabel analisis C/D di luar lahan: biaya berlahan Umum dan biaya yang lahannya belum ditentukan. */
export const KOLOM_UMUM = "Umum";
export const KOLOM_BELUM = "Belum ditentukan";

/** Lini masa tanpa satu pun lahan bertanggal tanam (rancangan §7.1). */
export const TEKS_LINI_MASA_KOSONG = "Lini masa muncul setelah tanggal tanam diisi";

/** Pita fase Timeline tanpa fase berpatokan HST. */
export const TEKS_PITA_KOSONG = "Pita fase muncul setelah fase musim ini punya HST mulai.";

/** Cara hitung HOK jenis kerja (kode skema → label layar). */
export const LABEL_CARA_HOK = { per_tangki: "Per tangki", per_luas: "Per luas", tidak_dihitung: "Tidak dihitung" } as const;

/** Peringatan satu baris timeline (tanpa nama bahan atau jenis kerja; nama ada di baris itu sendiri). */
export const PERINGATAN_BARIS = {
  dosis_kosong: "Dosis belum diisi; kebutuhan bahan belum bisa dihitung.",
  isi_kemasan_kosong: "Isi kemasan bahan belum diisi; kebutuhan dalam satuan pakai belum bisa dihitung.",
  // Tanpa nama satuan HOK (nama satuan milik data kebun; serah-s permintaan, slice D).
  patokan_kosong: "Patokan tenaga jenis kerja belum diisi; kebutuhan tenaga kerja belum bisa dihitung.",
} as const;

/** "Proyeksi laba {Rp}, titik impas {x} ton/ha" (indeks Laporan, N). */
export function teksRingkasKelayakan(laba: number, impasTonHa: number | null): string {
  const impas = impasTonHa == null ? "" : `, titik impas ${formatAngka(impasTonHa, 2)} ton/ha`;
  return `Proyeksi laba ${rupiahBertanda(laba)}${impas}`;
}

export const TEKS_RINGKAS_TANPA_LAHAN = "Belum ada lahan yang ikut musim";
export const TEKS_RINGKAS_TANPA_PRODUKTIVITAS = "Produktivitas belum diisi";

/** Porsi bagi hasil: "Pengelola 40%, Pemodal 60%". */
export function teksPorsiBagi(porsiPengelola: number): string {
  const a = Math.round(porsiPengelola * 1000) / 10;
  return `Pengelola ${formatAngka(a, 1)}%, Pemodal ${formatAngka(100 - a, 1)}%`;
}

/** Dasar pembagian per musim: "Musim Hujan, biaya Umum dibagi ke lahan yang ikut musim." */
export function teksDasarMusim(namaMusim: string): string {
  return `${frasaMusim(namaMusim, true)}, biaya Umum dibagi ke lahan yang ikut musim.`;
}

/** PL-4: label kode fase; kode 'fase' memakai nama fase dari data (null bila belum diketahui). */
export function teksFase(kode: KodeFase, nama: string | null): string | null {
  if (kode === "fase") return nama && nama.trim() ? nama.trim() : null;
  return labelTanaman("fase", kode);
}

/** "{n} hari lagi", "besok", "hari ini". */
function hariLagi(n: number): string {
  if (n <= 0) return "hari ini";
  if (n === 1) return "besok";
  return `${formatAngka(n, 0)} hari lagi`;
}

function rentang(mulai: Tanggal, selesai: Tanggal | null): string {
  return selesai && selesai !== mulai ? `${tanggalPendek(mulai)} sampai ${tanggalPendek(selesai)}` : tanggalPendek(mulai);
}

/**
 * PL-5 dalam satu kalimat, misalnya "Menuju panen {mulai} sampai {selesai}, {n} hari lagi" atau "Sedang panen sampai
 * {selesai}". `dari_rambut` menambah "(dari keluar rambut)". Tanpa tanggal mulai: "Perkiraan panen belum diketahui".
 */
export function teksPanen(p: {
  mulai: Tanggal | null;
  selesai: Tanggal | null;
  hari_menuju: number | null;
  status: StatusPanen;
  dari_rambut: boolean;
}): string {
  const asal = p.dari_rambut ? " (dari keluar rambut)" : "";
  if (p.status === "belum_diketahui" || !p.mulai) return "Perkiraan panen belum diketahui";
  const label = labelTanaman("status_panen", p.status);
  switch (p.status) {
    case "menuju_panen": {
      const sisa = p.hari_menuju != null ? `, ${hariLagi(p.hari_menuju)}` : "";
      return `${label} ${rentang(p.mulai, p.selesai)}${sisa}${asal}`;
    }
    case "sedang_panen":
      return p.selesai ? `${label} sampai ${tanggalPendek(p.selesai)}${asal}` : `${label} sejak ${tanggalPendek(p.mulai)}${asal}`;
    case "lewat":
      return `Masa panen lewat (${rentang(p.mulai, p.selesai)})${asal}`;
  }
}

/** "Tidak ikut musim Hujan" (kelayakan lahan yang tidak ikut, D-11). */
export function teksTidakIkut(namaMusim: string): string {
  return `Tidak ikut ${frasaMusim(namaMusim)}`;
}

/** Kartu lahan untuk lahan yang tidak ikut musim. */
export function teksLahanTidakIkut(namaMusim: string): string {
  return `Lahan ini tidak ikut ${frasaMusim(namaMusim)}.`;
}

/** Kontrol kartu lahan (PL-31, Pemodal): "Kontrol cocok" / "Beda Rp 1.000 dengan biaya usahatani lahan ini". */
export function teksKontrolKartu(k: { cocok: boolean; selisih: number }): string {
  if (k.cocok) return "Jumlah kartu sama dengan biaya usahatani lahan ini";
  return `Beda ${rupiahBertanda(Math.abs(k.selisih))} dengan biaya usahatani lahan ini`;
}

/** "{n} pos rencana belum diketahui"; null bila 0. */
export function teksPosBelumDiketahui(n: number): string | null {
  return n > 0 ? `${formatAngka(n, 0)} pos rencana belum diketahui` : null;
}

/** "{n} kebutuhan belum diketahui"; null bila 0. */
export function teksKebutuhanBelumDiketahui(n: number): string | null {
  return n > 0 ? `${formatAngka(n, 0)} kebutuhan belum diketahui` : null;
}

/** Sebab kebutuhan bahan belum diketahui (cermin TL-6/TL-7): dosis baris kosong, isi kemasan bahan kosong, luas lahan kosong. */
export type SebabKebutuhanBelum = { dosis?: boolean; isi_kemasan?: readonly string[]; luas?: readonly string[] };

/**
 * Petunjuk di bawah daftar belanja, dipisah menurut sebab (temuan tinjauan: isi kemasan kolom bahan, bukan kolom
 * timeline). Tujuan hanya disebut bila penonton bisa membukanya: dosis lewat `ubah_timeline`, isi kemasan dan luas
 * lewat `atur_usaha` (Pengaturan). Sebab yang tidak bisa ia lengkapi sendiri ditutup "Minta Pemodal melengkapinya."
 */
export function petunjukKebutuhanBelum(s: SebabKebutuhanBelum, boleh: { ubah_timeline: boolean; atur_usaha: boolean }): string | null {
  const kalimat: string[] = [];
  let mintaPemodal = false;
  if (s.dosis) {
    kalimat.push(boleh.ubah_timeline ? "Dosis sebagian baris belum diisi; lengkapi di Timeline." : "Dosis sebagian baris timeline belum diisi.");
    mintaPemodal ||= !boleh.ubah_timeline;
  }
  const isi = s.isi_kemasan ?? [];
  const luas = s.luas ?? [];
  if (isi.length > 0) {
    const nama = isi.join(", ");
    kalimat.push(boleh.atur_usaha ? `Isi kemasan ${nama} belum diisi; lengkapi di Pengaturan › Daftar › Bahan.` : `Isi kemasan ${nama} belum diisi.`);
    mintaPemodal ||= !boleh.atur_usaha;
  }
  if (luas.length > 0) {
    const kode = luas.join(", ");
    kalimat.push(boleh.atur_usaha ? `Luas lahan ${kode} belum diisi; lengkapi di Pengaturan › Lahan.` : `Luas lahan ${kode} belum diisi.`);
    mintaPemodal ||= !boleh.atur_usaha;
  }
  if (kalimat.length === 0) return null;
  if (mintaPemodal) kalimat.push("Minta Pemodal melengkapinya.");
  return kalimat.join(" ");
}

/** Petunjuk isian parameter kosong: "Kosong: dipakai {bawaan} {satuan}" (angka dari bawaan mesin, diberikan pemanggil). */
export function teksKosongDipakai(bawaan: number, satuan: string): string {
  return `Kosong: dipakai ${formatAngka(bawaan)} ${satuan}`.trim();
}

/** "hari ke-12" musim berjalan; null bila tidak diketahui. */
export function teksHariKe(n: number | null): string | null {
  return n == null || !Number.isFinite(n) ? null : `hari ke-${formatAngka(n, 0)}`;
}

const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** Judul hari Jadwal: '2026-12-08' → "Selasa, 8 Desember"; teks yang bukan tanggal dikembalikan apa adanya. */
export function judulHari(t: Tanggal): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return t;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const bulan = NAMA_BULAN[Number(m[2]) - 1];
  if (Number.isNaN(d.getTime()) || !bulan) return t;
  return `${NAMA_HARI[d.getUTCDay()]}, ${Number(m[3])} ${bulan}`;
}

// ---------------------------------------------------------------------------
// Keadaan kosong per peran (ux S-4)
// ---------------------------------------------------------------------------

export function kosongTanpaLahan(peran: PeranTeks): string {
  return peran === "pemodal"
    ? "Belum ada lahan. Tambahkan lahan di Pengaturan › Lahan."
    : "Belum ada lahan. Minta Pemodal menambahkan lahan.";
}

export function kosongTanpaMusim(peran: PeranTeks): string {
  return peran === "pemodal"
    ? "Belum ada musim berjalan. Buka musim di Pengaturan › Tahun usaha dan musim."
    : "Belum ada musim berjalan. Minta Pemodal membuka musim.";
}

/** Timeline tanpa musim berjalan terpilih. */
export function kosongTimelineTanpaMusim(peran: PeranTeks): string {
  return peran === "pemodal"
    ? "Pilih musim berjalan di Pengaturan › Parameter."
    : "Belum ada musim berjalan. Minta Pemodal memilih musim berjalan.";
}

/** L-31: produktivitas acuan dan harga jual belum diisi (pesan mewarisi gerbang N, bocor S-1). */
export function kosongParameter(peran: PeranTeks): string {
  return peran === "pemodal"
    ? "Isi produktivitas acuan dan harga jual di Pengaturan › Agronomi › Parameter tanam."
    : "Produktivitas acuan dan harga jual belum diisi. Minta Pemodal mengisi parameter tanam.";
}

export function kosongLahanIkut(namaMusim: string, peran: PeranTeks): string {
  const awal = `Belum ada lahan yang ikut ${frasaMusim(namaMusim)}.`;
  return peran === "pemodal" ? `${awal} Ikutkan lahan di halaman Lahan.` : `${awal} Minta Pemodal mengikutkan lahan.`;
}

export function kosongTemplat(peran: PeranTeks): string {
  return peran === "pemodal"
    ? "Belum ada templat. Buat templat di Pengaturan › Agronomi › Templat timeline, atau susun baris sendiri."
    : "Belum ada templat. Minta Pemodal membuat templat timeline, atau susun baris sendiri.";
}

export function kosongFase(peran: PeranTeks): string {
  return peran === "pemodal" ? "Fase musim ini belum diatur." : "Fase musim ini belum diatur. Minta Pemodal mengatur fase.";
}

export function kosongPustaka(peran: PeranTeks): string {
  return peran === "pemodal"
    ? "Belum ada halaman pustaka. Tambah halaman di Pengaturan › Agronomi › Pustaka."
    : "Belum ada halaman pustaka. Minta Pemodal menambah halaman pustaka.";
}

/** Kepala Laporan › Kelayakan. */
export function teksDasarKelayakan(peran: PeranTeks): string {
  return peran === "pemodal" ? "Dihitung untuk musim berjalan. Ganti di Pengaturan › Parameter." : "Dihitung untuk musim berjalan.";
}

/** Lahan ikut yang belum punya baris tanam saat Pengelola mencatat tanggal tanam (D-5). */
export function teksLahanBelumIkut(kodeLahan: string): string {
  return `Lahan ${kodeLahan} belum ikut musim ini. Minta Pemodal mengikutkannya di halaman Lahan.`;
}

// ---------------------------------------------------------------------------
// Jadwal (sama untuk semua peran)
// ---------------------------------------------------------------------------

export const TEKS_JADWAL_TANPA_MUSIM = "Belum ada musim berjalan.";
export const TEKS_JADWAL_TANPA_TANGGAL = "Belum ada lahan bertanggal tanam. Jadwal muncul setelah tanggal tanam diisi.";

export function teksJadwalTanpaTimeline(namaMusim: string): string {
  return `Timeline ${namaMusim} masih kosong. Jadwal tersusun dari timeline.`;
}

/** Jendela kosong: "Tidak ada kegiatan terjadwal sampai {akhir}. Kegiatan berikutnya: {tanggal}, {kegiatan}." */
export function teksJadwalTanpaEntri(akhir: Tanggal, berikutnya: { tanggal: Tanggal; kegiatan: string } | null): string {
  const awal = `Tidak ada kegiatan terjadwal sampai ${tanggalPendek(akhir)}.`;
  return berikutnya ? `${awal} Kegiatan berikutnya: ${tanggalPendek(berikutnya.tanggal)}, ${berikutnya.kegiatan}.` : awal;
}

/**
 * Baris total perkiraan belanja di bawah daftar belanja (D-31, penonton N; temuan walkthrough Tahap 6 W-1). Nama bahan
 * dari data. `utama` dicetak tebal; `tambahan` keterangan redup (null bila tidak ada).
 * - Semua baris kurang berharga: "Perkiraan belanja kurang Rp X".
 * - Sebagian berharga: angka + "(belum termasuk: A, B)".
 * - Tidak satu pun baris kurang berharga: tanpa angka, "… belum bisa dihitung: harga A, B belum ada." dan/atau
 *   "kebutuhan C belum diketahui" (baris berharga yang kebutuhannya belum diketahui; bukan "Rp 0").
 */
export function teksPerkiraanBelanja(t: {
  jumlah: number;
  sebagian: boolean;
  berharga: boolean;
  tanpa_harga: readonly string[];
  belum_diketahui?: readonly string[];
}): {
  utama: string;
  tambahan: string | null;
} {
  // Murni dan tidak pernah melempar (kepala berkas): masukan rusak diperlakukan kosong.
  const daftar = (x: unknown) => (Array.isArray(x) ? x : []).filter(Boolean).join(", ");
  const nama = daftar(t?.tanpa_harga);
  const belum = daftar(t?.belum_diketahui);
  const jumlah = Number.isFinite(t?.jumlah) ? t.jumlah : 0;
  if (t?.sebagian && !t.berharga) {
    const sebab = [nama ? `harga ${nama} belum ada` : "", belum ? `kebutuhan ${belum} belum diketahui` : ""].filter(Boolean).join("; ");
    return { utama: `Perkiraan belanja kurang belum bisa dihitung: ${sebab || "harga belum ada"}.`, tambahan: null };
  }
  const utama = `Perkiraan belanja kurang ${formatRupiah(jumlah)}`;
  if (!t?.sebagian) return { utama, tambahan: null };
  const kecuali = [nama, belum ? `kebutuhan ${belum} yang belum diketahui` : ""].filter(Boolean).join("; ");
  return { utama, tambahan: kecuali ? `(belum termasuk: ${kecuali})` : "(sebagian harga belum ada)" };
}

/** Daftar belanja kosong dalam jendela `hari` hari. */
export function teksBelanjaKosong(hari: number): string {
  return `Tidak ada bahan yang dibutuhkan ${formatAngka(hari, 0)} hari ke depan.`;
}
