/**
 * Persiapan kebun (rancangan Tahap 6 D-10; keputusan kritik W-3). Murni, tanpa basis data, aman untuk komponen klien.
 *
 * - `kebunSiap` (F0): SATU predikat "kebun siap dipakai harian" untuk kartu persiapan Pemodal dan spanduk Pengelola
 *   ("Pemodal masih menyiapkan kebun…", di atas formulir, bukan pengganti). Siap = ada musim berstatus terbuka (jenis
 *   apa pun, termasuk persiapan) atau kebun sudah pernah menutup musim (`musimSiap`), ada lahan aktif, dan setiap peran
 *   kategori wajib punya kategori aktif.
 * - `susunLangkahPersiapan` (slice AK): langkah kartu persiapan; `spandukPersiapan` (slice AK): data spanduk Pengelola
 *   yang dipasang slice TJ di Hari ini.
 *
 * `PERAN_KATEGORI_HARIAN` adalah kunci hitung (peran yang dipakai mesin dan formulir harian: upah, belanja bahan,
 * kasbon), bukan data pengguna; diketik terhadap `PERAN_KATEGORI` skema.
 */
import type { PeranKategori } from "@/inti/skema/induk";
import type { LangkahModul } from "@/inti/kontrak/modul";

export const PERAN_KATEGORI_HARIAN: readonly PeranKategori[] = ["tenaga_kerja", "saprodi", "kasbon_pengelola"];

export type MasukanKebunSiap = {
  musim: readonly { status: string }[];
  lahan: readonly { aktif: boolean }[];
  kategori: readonly { peran: PeranKategori | null; aktif: boolean }[];
};

/** Peran kategori wajib yang belum punya kategori aktif (urutan `PERAN_KATEGORI_HARIAN`). */
export function peranKategoriKurang(kategori: MasukanKebunSiap["kategori"]): PeranKategori[] {
  const ada = new Set(kategori.filter((k) => k.aktif && k.peran != null).map((k) => k.peran));
  return PERAN_KATEGORI_HARIAN.filter((p) => !ada.has(p));
}

/**
 * Syarat musim persiapan: ada musim terbuka, ATAU kebun sudah pernah menjalankan musim (ada yang ditutup). Kebun di
 * antara musim (yang lama ditutup, yang berikutnya belum dibuka) bukan kebun baru: kartu persiapan tidak muncul lagi dan
 * Pengelola tidak diberi spanduk "masih menyiapkan" (perbaikan tinjauan Tahap 6).
 */
export function musimSiap(musim: MasukanKebunSiap["musim"]): boolean {
  return musim.some((s) => s.status === "terbuka" || s.status === "ditutup");
}

export function kebunSiap(m: MasukanKebunSiap): boolean {
  return musimSiap(m.musim) && m.lahan.some((u) => u.aktif) && peranKategoriKurang(m.kategori).length === 0;
}

// ---------------------------------------------------------------------------
// Langkah persiapan (slice AK; rancangan Tahap 6 D-9, D-10; keputusan kritik BB-1/W-1, W-2, W-3, ux S-1)
// ---------------------------------------------------------------------------

export type MasukanLangkahPersiapan = MasukanKebunSiap & {
  jumlah_tahun_usaha: number;
  jumlah_bahan: number;
  /** `pengaturan_usaha.parameter_diperiksa_pada` terisi (hanya dari aksi halaman Parameter, BB-1). */
  parameter_diperiksa: boolean;
  /** Ada sedikitnya satu kiriman dana operasional. */
  ada_kiriman_dana: boolean;
  jumlah_pengelola: number;
  /** Langkah dari kait `Modul.langkahPersiapan`; `href` RELATIF terhadap dasar kebun. */
  modul: readonly LangkahModul[];
};

export type LangkahPersiapan = {
  kode: string;
  judul: string;
  ket: string;
  selesai: boolean;
  /** Href mutlak (`{dasar}/…`). */
  href: string;
  opsional: boolean;
};

/** Petunjuk langkah Parameter (D-9): nilai awal kolom tidak boleh terpakai diam-diam. */
export const TEKS_PARAMETER_BELUM_DIPERIKSA = "Nilai awal mengikuti isi awal. Periksa lalu Simpan, walau tidak ada yang diubah.";

/** Gabung nama: "A", "A dan B", "A, B, dan C". */
function gabungNama(nama: readonly string[]): string {
  if (nama.length <= 1) return nama.join("");
  if (nama.length === 2) return `${nama[0]} dan ${nama[1]}`;
  return `${nama.slice(0, -1).join(", ")}, dan ${nama[nama.length - 1]}`;
}

/**
 * Langkah kartu persiapan Pemodal, berurutan (D-10, W-2): Daftar pilihan, Parameter dan bagi hasil, Lahan, Tahun usaha
 * dan musim, langkah modul, Kirim dana operasional pertama, Undang Pengelola. Langkah musim memakai syarat yang sama
 * dengan `kebunSiap` (ada musim terbuka; W-3). `namaPeran` = label peran kategori (`NAMA_PERAN_KATEGORI`), diberikan
 * pemanggil agar berkas ini tidak bergantung pada teks lapisan tampil lain.
 */
export function susunLangkahPersiapan(
  m: MasukanLangkahPersiapan,
  dasar: string,
  namaPeran: Readonly<Record<PeranKategori, string>>,
): LangkahPersiapan[] {
  const kurang = peranKategoriKurang(m.kategori);
  const kategoriAktif = m.kategori.filter((k) => k.aktif).length;
  const lahanAktif = m.lahan.filter((u) => u.aktif).length;
  const siapMusim = musimSiap(m.musim);
  const ketMusim =
    m.musim.length === 0
      ? `${m.jumlah_tahun_usaha} tahun usaha, belum ada musim`
      : siapMusim
        ? `${m.jumlah_tahun_usaha} tahun usaha, ${m.musim.length} musim`
        : "Musim belum dibuka";
  const p = `${dasar}/pengaturan`;
  const inti = (kode: string, judul: string, ket: string, selesai: boolean, href: string): LangkahPersiapan => ({ kode, judul, ket, selesai, href, opsional: false });
  return [
    inti(
      "daftar",
      "Daftar pilihan",
      kurang.length ? `Belum ada kategori berperan ${gabungNama(kurang.map((k) => namaPeran[k]))}` : `${kategoriAktif} kategori, ${m.jumlah_bahan} bahan`,
      kurang.length === 0,
      `${p}/daftar/kategori`,
    ),
    inti("parameter", "Parameter dan bagi hasil", m.parameter_diperiksa ? "Sudah diperiksa" : TEKS_PARAMETER_BELUM_DIPERIKSA, m.parameter_diperiksa, `${p}/parameter`),
    inti("lahan", "Lahan", `${lahanAktif} lahan aktif`, lahanAktif > 0, `${p}/lahan`),
    inti("musim", "Tahun usaha dan musim", ketMusim, m.jumlah_tahun_usaha > 0 && siapMusim, `${p}/musim`),
    ...m.modul.map((l) => ({ kode: `modul:${l.kode}`, judul: l.judul, ket: l.ket, selesai: l.selesai, href: `${dasar}${l.href}`, opsional: !!l.opsional })),
    inti("dana", "Kirim dana operasional pertama", m.ada_kiriman_dana ? "Sudah ada kiriman dana" : "Belum ada kiriman dana ke Pengelola", m.ada_kiriman_dana, `${dasar}/buku/dana`),
    inti("pengelola", "Undang Pengelola", `${m.jumlah_pengelola} Pengelola`, m.jumlah_pengelola > 0, `${p}/anggota`),
  ];
}

/** Kartu persiapan tampil selama ada langkah wajib (bukan opsional) yang belum selesai (W-2). */
export function persiapanTampil(langkah: readonly LangkahPersiapan[]): boolean {
  return langkah.some((l) => !l.opsional && !l.selesai);
}

/**
 * Gerbang Dashboard (§4.10 langkah awal, gap A2): halaman HANYA berisi Langkah persiapan bila kartu tampil DAN kebun
 * belum punya data (belum ada transaksi maupun kiriman dana). Kebun yang sudah berjalan tetap melihat Dashboard penuh
 * dengan kartu persiapan di atasnya, walau langkah wajib mundur (mis. satu-satunya Pengelola dikeluarkan, atau
 * `parameter_diperiksa_pada` kosong pada kebun lama).
 */
export function persiapanSaja(langkah: readonly LangkahPersiapan[], berdata: boolean): boolean {
  return persiapanTampil(langkah) && !berdata;
}

/**
 * Spanduk Pengelola di atas formulir harian (W-3; ditempatkan slice TJ di Hari ini): null bila kebun siap. Teks tanpa
 * angka atau nama data, jadi aman untuk semua peran. Satu-satunya sumber teks spanduk (komponen `SpandukBelumSiap`
 * memakainya); menyebut ketiga syarat `kebunSiap` (lahan, musim, daftar pilihan).
 */
export const TEKS_SPANDUK_BELUM_SIAP = {
  judul: "Pemodal masih menyiapkan kebun",
  ket: "Catatan bisa dimulai sesudah Pemodal menyiapkan lahan, musim, dan daftar pilihan.",
} as const;

export function spandukPersiapan(m: MasukanKebunSiap): { judul: string; ket: string } | null {
  return kebunSiap(m) ? null : { ...TEKS_SPANDUK_BELUM_SIAP };
}
