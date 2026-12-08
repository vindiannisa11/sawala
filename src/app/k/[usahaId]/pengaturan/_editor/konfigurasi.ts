/**
 * Daftar yang bisa disunting di Pengaturan (RANCANGAN §5.3, §7.3, §11 Tahap 0).
 *
 * Satu penyunting umum dipakai untuk semua daftar; perbedaannya hanya di konfigurasi ini.
 * Server Action menerima `kode` lalu mencarinya di sini, sehingga tabel, kolom, dan nilai tetap
 * tidak pernah ditentukan oleh isian formulir.
 */
import "server-only";
import { and, asc, eq, getTableColumns, type SQL } from "drizzle-orm";
import { daftar, type Konteks, type TabelUsaha } from "@/inti/akses";
import {
  kategori,
  sub_kategori,
  satuan,
  bahan,
  jenis_kegiatan,
  pilihan,
  unit,
  tahun_usaha,
  siklus,
  type PeranKategori,
  type JenisAkuntansi,
} from "@/inti/skema";
// Tahap 5 (rancangan §4.1, keputusan kritik ux W-5): jenis kerja Modul Tanaman memakai penyunting umum. App boleh
// mengimpor modul (D-1); halamannya hanya ada untuk kebun bermodul tanaman.
import { jenis_kerja } from "@/modul/tanaman/skema";
import { LABEL_CARA_HOK } from "@/modul/tanaman/tampil/teks";
import type { JenisKolom, Opsi } from "./jenis";
import { NAMA_PERAN_KATEGORI } from "@/inti/tampil/teks-umum";

export type Baris = Record<string, unknown> & { id: string };

export type KolomDaftar = {
  kunci: string;
  label: string;
  jenis: JenisKolom;
  wajib?: boolean;
  bantuan?: string;
  min?: number;
  lebihDari?: boolean;
  bulat?: boolean;
  maks?: number;
  lebar?: boolean;
  /** Nilai bila isian dikosongkan (dan nilai awal formulir Tambah). Tanpa ini, kosong berarti NULL. */
  bawaan?: string | number | boolean;
  /** Formulir Tambah mengisi angka urutan berikutnya. */
  urutanBerikutnya?: boolean;
  pilihan?: Opsi[] | ((kx: Konteks) => Promise<Opsi[]>);
  labelKosong?: string;
  konfirmasiBilaBerubah?: string;
  /** Jalur (di bawah /pengaturan) daftar sumber pilihan. */
  rujukan?: { label: string; jalur: string };
};

export type BantuRingkas = {
  pilih: (kolom: string) => string | null;
  angka: (kolom: string) => string | null;
  tanggal: (kolom: string) => string | null;
};

export type KonfigDaftar = {
  kode: string;
  /**
   * Kelompok halaman. Rute /pengaturan/daftar/[daftar] hanya menerima kelompok "daftar"; "agronomi" punya halamannya
   * sendiri di /pengaturan/agronomi/ (Tahap 5, ux W-5).
   */
  kelompok: "daftar" | "lahan" | "musim" | "agronomi";
  /** Jalur halaman di bawah /k/[usahaId]/pengaturan/. */
  jalur: string;
  judul: string;
  /** Sebutan satu baris, huruf kecil (misalnya "kategori"). */
  sebutan: string;
  keterangan: string;
  tabel: TabelUsaha;
  kolom: KolomDaftar[];
  /** Urutan tampil: nama kolom tabel. */
  urut: string[];
  /** Kelompokkan baris daftar di bawah subjudul pilihan kolom ini (mis. kategori_id di sub kategori). */
  kelompokKolom?: string;
  /** Nilai yang dipaksakan saat membuat baris dan dipakai sebagai saringan daftar. */
  nilaiTetap?: Record<string, string>;
  /** Kolom yang tidak boleh kembar (tanpa membedakan huruf besar-kecil), bisa dalam lingkup kolom lain. */
  unik?: { kolom: string; dalam?: string; pesan: string };
  namaBaris: (b: Baris) => string;
  /** Ringkasan alami nilai baris untuk daftar (menggantikan pengulangan "Label: Nilai"). */
  ringkasBaris?: (b: Baris, bantu: BantuRingkas) => string[];
  /** Pemeriksaan antarkolom; kembalikan pesan galat atau null. */
  periksa?: (nilai: Record<string, unknown>) => string | null;
  /** Baris yang tidak boleh diubah atau dihapus di sini; kembalikan alasannya atau null. */
  terkunci?: (b: Baris) => string | null;
  /** Alasan tambahan baris tidak boleh dihapus (selain "sudah dipakai" yang diperiksa inti), atau null. */
  syaratHapus?: (kx: Konteks, b: Baris) => string | null;
};

// ---------------------------------------------------------------------------
// Label pilihan yang tetap di kode (§5.3)
// ---------------------------------------------------------------------------

/** Label peran kategori: satu sumber `NAMA_PERAN_KATEGORI` (kritik ux S-1; sama dengan kartu persiapan). */
const LABEL_PERAN: Readonly<Record<PeranKategori, string>> = NAMA_PERAN_KATEGORI;

const LABEL_JENIS_AKUNTANSI: Record<JenisAkuntansi, string> = {
  investasi: "Investasi",
  biaya_usahatani: "Biaya Usahatani",
  biaya_umum: "Biaya Umum",
  piutang_pengelola: "Piutang Pengelola",
};

const jadiOpsi = (label: Record<string, string>): Opsi[] => Object.entries(label).map(([nilai, l]) => ({ nilai, label: l }));

// ---------------------------------------------------------------------------
// Pemuat pilihan dari baris kebun sendiri. Baris nonaktif ikut dimuat (ditandai) agar baris lama
// yang merujuknya tetap bisa disimpan; baris terhapus tidak ikut.
// ---------------------------------------------------------------------------

const tandaNonaktif = (b: { aktif?: boolean | null }) => (b.aktif === false ? " (nonaktif)" : "");

async function opsiKategori(kx: Konteks): Promise<Opsi[]> {
  const rows = await daftar(kx, kategori, { urut: [asc(kategori.urutan), asc(kategori.nama)] });
  return rows.map((r) => ({ nilai: r.id, label: r.nama + tandaNonaktif(r) }));
}

async function opsiSatuan(kx: Konteks): Promise<Opsi[]> {
  const rows = await daftar(kx, satuan, { urut: [asc(satuan.urutan), asc(satuan.nama)] });
  return rows.map((r) => ({ nilai: r.id, label: r.nama + tandaNonaktif(r) }));
}

async function opsiSubKategori(kx: Konteks): Promise<Opsi[]> {
  const [kat, sub] = await Promise.all([
    daftar(kx, kategori, { urut: [asc(kategori.urutan), asc(kategori.nama)] }),
    daftar(kx, sub_kategori, { urut: [asc(sub_kategori.urutan), asc(sub_kategori.nama)] }),
  ]);
  const posisi = new Map(kat.map((k, i) => [k.id, i]));
  const namaKat = new Map(kat.map((k) => [k.id, k.nama]));
  return [...sub]
    .sort((a, b) => (posisi.get(a.kategori_id) ?? 1e9) - (posisi.get(b.kategori_id) ?? 1e9))
    .map((s) => ({ nilai: s.id, label: `${namaKat.get(s.kategori_id) ?? "?"} › ${s.nama}${tandaNonaktif(s)}` }));
}

async function opsiTahunUsaha(kx: Konteks): Promise<Opsi[]> {
  const rows = await daftar(kx, tahun_usaha, { urut: [asc(tahun_usaha.mulai)] });
  return rows.map((r) => ({ nilai: r.id, label: r.nama }));
}

// ---------------------------------------------------------------------------
// Kolom yang sering dipakai
// ---------------------------------------------------------------------------

const NAMA: KolomDaftar = { kunci: "nama", label: "Nama", jenis: "teks", wajib: true, maks: 100 };
const URUTAN: KolomDaftar = {
  kunci: "urutan",
  label: "Urutan",
  jenis: "angka",
  bulat: true,
  bawaan: 0,
  urutanBerikutnya: true,
  bantuan: "Angka kecil tampil lebih dulu di daftar pilihan.",
};
const AKTIF: KolomDaftar = {
  kunci: "aktif",
  label: "Aktif",
  jenis: "centang",
  bawaan: true,
  bantuan: "Matikan untuk menyembunyikan dari pilihan tanpa menghapus catatan lama.",
};

const namaSaja = (b: Baris) => String(b.nama ?? "");

// ---------------------------------------------------------------------------
// Registri
// ---------------------------------------------------------------------------

const SEMUA: KonfigDaftar[] = [
  {
    kode: "kategori",
    kelompok: "daftar",
    jalur: "daftar/kategori",
    judul: "Kategori",
    sebutan: "kategori",
    keterangan:
      "Kelompok besar pengeluaran, misalnya Tenaga Kerja atau Saprodi. Dipakai untuk mengelompokkan transaksi, anggaran, dan laporan.",
    tabel: kategori,
    urut: ["urutan", "nama"],
    unik: { kolom: "nama", pesan: "Kategori dengan nama itu sudah ada." },
    namaBaris: namaSaja,
    ringkasBaris: (b, bantu) => {
      const peran = bantu.pilih("peran");
      if (!peran) return [];
      return [peran.toLocaleLowerCase("id-ID") === String(b.nama ?? "").toLocaleLowerCase("id-ID") ? "Dipakai hitungan" : `Peran: ${peran}`];
    },
    kolom: [
      NAMA,
      {
        kunci: "peran",
        label: "Peran",
        jenis: "pilih",
        pilihan: jadiOpsi(LABEL_PERAN),
        labelKosong: "Tanpa peran",
        bantuan: "Aturan hitung mengenali kategori dari perannya, bukan dari namanya. Nama boleh diubah tanpa merusak hitungan.",
      },
      URUTAN,
      AKTIF,
    ],
  },
  {
    kode: "sub-kategori",
    kelompok: "daftar",
    jalur: "daftar/sub-kategori",
    judul: "Sub kategori",
    sebutan: "sub kategori",
    keterangan:
      "Rincian di bawah kategori. Jenisnya menentukan perlakuan akuntansi: investasi, biaya usahatani, biaya umum, atau piutang Pengelola.",
    tabel: sub_kategori,
    urut: ["urutan", "nama"],
    kelompokKolom: "kategori_id",
    unik: { kolom: "nama", dalam: "kategori_id", pesan: "Sub kategori dengan nama itu sudah ada di kategori yang sama." },
    namaBaris: namaSaja,
    ringkasBaris: (b, bantu) => [bantu.pilih("jenis"), b.tanda_jatah ? "Sub kategori jatah mingguan" : null].filter((x): x is string => Boolean(x)),
    kolom: [
      {
        kunci: "kategori_id",
        label: "Kategori",
        jenis: "pilih",
        wajib: true,
        pilihan: opsiKategori,
        rujukan: { label: "Isi daftar kategori", jalur: "daftar/kategori" },
      },
      NAMA,
      {
        kunci: "jenis",
        label: "Jenis",
        jenis: "pilih",
        wajib: true,
        pilihan: jadiOpsi(LABEL_JENIS_AKUNTANSI),
        bantuan: "Mengubah jenis mengubah klasifikasi semua transaksi lama di sub kategori ini.",
        konfirmasiBilaBerubah:
          "Mengubah jenis akan mengubah klasifikasi semua transaksi lama di sub kategori ini, termasuk laporan yang sudah dibuat.",
      },
      {
        // K-3: syaratnya (satu saja per kebun; jenis Piutang Pengelola; kategori berperan Kasbon Pengelola) diperiksa
        // lapisan akses, bukan di sini. Penyunting umum belum bisa menyembunyikan kolom menurut kategori, jadi kotak
        // centang selalu tampil dengan penjelasan.
        kunci: "tanda_jatah",
        label: "Sub kategori jatah mingguan",
        jenis: "centang",
        bawaan: false,
        bantuan:
          "Dipakai tombol Ambil sisa jatah di layar Pengelola. Hanya satu per kebun, berjenis Piutang Pengelola, di kategori berperan Kasbon Pengelola.",
      },
      URUTAN,
      AKTIF,
    ],
  },
  {
    kode: "bahan",
    kelompok: "daftar",
    jalur: "daftar/bahan",
    judul: "Bahan dan stok awal",
    sebutan: "bahan",
    keterangan:
      "Bahan yang dipantau stoknya. Stok awal adalah jumlah yang sudah ada sebelum pencatatan dimulai.",
    tabel: bahan,
    urut: ["urutan", "nama"],
    unik: { kolom: "nama", pesan: "Bahan dengan nama itu sudah ada." },
    namaBaris: namaSaja,
    ringkasBaris: (b, bantu) => {
      const pakai = bantu.pilih("satuan_pakai_id");
      const beli = bantu.pilih("kemasan_beli_id");
      const isi = bantu.angka("isi_per_kemasan");
      const menipis = b.batas_menipis != null && Number(b.batas_menipis) > 0 ? bantu.angka("batas_menipis") : null;
      const awal = b.stok_awal != null && Number(b.stok_awal) > 0 ? bantu.angka("stok_awal") : null;
      return [
        pakai ? `Satuan ${pakai}` : null,
        beli ? `beli ${beli}${isi ? ` (${isi}${pakai ? ` ${pakai}` : ""})` : ""}` : null,
        menipis ? `menipis < ${menipis}${pakai ? ` ${pakai}` : ""}` : null,
        awal ? `stok awal ${awal}${pakai ? ` ${pakai}` : ""}` : null,
      ].filter((x): x is string => Boolean(x));
    },
    kolom: [
      NAMA,
      {
        kunci: "satuan_pakai_id",
        label: "Satuan pakai",
        jenis: "pilih",
        wajib: true,
        pilihan: opsiSatuan,
        bantuan: "Satuan saat bahan dipakai di lahan, misalnya kg atau ml.",
        rujukan: { label: "Isi daftar satuan", jalur: "daftar/satuan" },
      },
      {
        kunci: "kemasan_beli_id",
        label: "Kemasan beli",
        jenis: "pilih",
        pilihan: opsiSatuan,
        labelKosong: "Tidak ada",
        bantuan: "Satuan saat dibeli, misalnya Karung.",
      },
      {
        kunci: "isi_per_kemasan",
        label: "Isi per kemasan",
        jenis: "angka",
        min: 0,
        lebihDari: true,
        bantuan: "Dalam satuan pakai. Kosongkan bila belum diketahui.",
      },
      { kunci: "batas_menipis", label: "Batas menipis", jenis: "angka", min: 0, bantuan: "Stok di bawah angka ini ditandai menipis." },
      { kunci: "stok_awal", label: "Stok awal", jenis: "angka", min: 0, bawaan: 0, bantuan: "Dalam satuan pakai." },
      URUTAN,
      AKTIF,
    ],
  },
  {
    kode: "satuan",
    kelompok: "daftar",
    jalur: "daftar/satuan",
    judul: "Satuan",
    sebutan: "satuan",
    keterangan: "Satuan yang dipakai kebun, misalnya kg, ml, HOK, Karung. Dipakai di bahan, belanja, dan catatan kegiatan.",
    tabel: satuan,
    urut: ["urutan", "nama"],
    unik: { kolom: "nama", pesan: "Satuan dengan nama itu sudah ada." },
    namaBaris: namaSaja,
    ringkasBaris: (b) => (b.tanda_hok ? ["Satuan upah harian (HOK)"] : []),
    kolom: [
      { ...NAMA, maks: 40 },
      {
        kunci: "tanda_hok",
        label: "Satuan upah harian (HOK)",
        jenis: "centang",
        bawaan: false,
        bantuan: "Dipakai untuk mencocokkan upah dengan catatan tenaga kerja.",
      },
      URUTAN,
      AKTIF,
    ],
  },
  {
    kode: "jenis-kegiatan",
    kelompok: "daftar",
    jalur: "daftar/jenis-kegiatan",
    judul: "Jenis kegiatan",
    sebutan: "jenis kegiatan",
    keterangan: "Jenis kegiatan lapangan yang dipilih saat mencatat kegiatan harian.",
    tabel: jenis_kegiatan,
    urut: ["urutan", "nama"],
    unik: { kolom: "nama", pesan: "Jenis kegiatan dengan nama itu sudah ada." },
    namaBaris: namaSaja,
    ringkasBaris: (b, bantu) => {
      const saran = bantu.pilih("sub_kategori_upah_id");
      return [saran ? `Saran upah: ${saran}` : null, b.tanda_olah_lahan ? "Kegiatan olah lahan" : null].filter((x): x is string => Boolean(x));
    },
    kolom: [
      NAMA,
      {
        kunci: "sub_kategori_upah_id",
        label: "Saran sub kategori upah",
        jenis: "pilih",
        pilihan: opsiSubKategori,
        labelKosong: "Tidak ada saran",
        lebar: true,
        bantuan: "Diisikan otomatis saat mencatat upah untuk kegiatan ini; tetap bisa diganti.",
      },
      { kunci: "tanda_olah_lahan", label: "Kegiatan olah lahan", jenis: "centang", bawaan: false },
      URUTAN,
      AKTIF,
    ],
  },
  {
    kode: "cuaca",
    kelompok: "daftar",
    jalur: "daftar/cuaca",
    judul: "Cuaca",
    sebutan: "pilihan cuaca",
    keterangan: "Pilihan cuaca pada catatan kegiatan harian.",
    tabel: pilihan,
    nilaiTetap: { daftar: "cuaca" },
    urut: ["urutan", "nama"],
    unik: { kolom: "nama", pesan: "Pilihan cuaca itu sudah ada." },
    namaBaris: namaSaja,
    kolom: [{ ...NAMA, maks: 60 }, URUTAN, AKTIF],
  },
  {
    kode: "bentuk-hasil",
    kelompok: "daftar",
    jalur: "daftar/bentuk-hasil",
    judul: "Bentuk hasil",
    sebutan: "bentuk hasil",
    keterangan: "Bentuk hasil panen yang dijual, misalnya tongkol atau ikat. Dipakai saat mencatat penjualan.",
    tabel: pilihan,
    nilaiTetap: { daftar: "bentuk_hasil" },
    urut: ["urutan", "nama"],
    unik: { kolom: "nama", pesan: "Bentuk hasil itu sudah ada." },
    namaBaris: namaSaja,
    kolom: [{ ...NAMA, maks: 60 }, URUTAN, AKTIF],
  },
  {
    kode: "lahan",
    kelompok: "lahan",
    jalur: "lahan",
    judul: "Lahan",
    sebutan: "lahan",
    keterangan:
      "Petak lahan kebun. Kode lahan (misalnya L1) dipakai di setiap catatan transaksi dan kegiatan; luas dipakai untuk membagi biaya bersama.",
    tabel: unit,
    urut: ["urutan", "kode"],
    unik: { kolom: "kode", pesan: "Kode lahan itu sudah dipakai." },
    namaBaris: (b) => (b.nama ? `${b.kode} (${b.nama})` : String(b.kode ?? "")),
    ringkasBaris: (b, bantu) => {
      const luas = bantu.angka("ukuran");
      return [bantu.pilih("kepemilikan"), luas ? `${luas} m²` : null, b.sumber_air ? String(b.sumber_air) : null, b.keterangan ? String(b.keterangan) : null].filter(
        (x): x is string => Boolean(x),
      );
    },
    kolom: [
      { kunci: "kode", label: "Kode", jenis: "teks", wajib: true, maks: 20, bantuan: "Singkat, misalnya L1." },
      { kunci: "nama", label: "Nama", jenis: "teks", maks: 100 },
      {
        kunci: "kepemilikan",
        label: "Kepemilikan",
        jenis: "pilih",
        pilihan: [
          { nilai: "milik", label: "Milik" },
          { nilai: "sewa", label: "Sewa" },
        ],
        labelKosong: "Belum ditentukan",
        bantuan: "Menentukan cara membebankan biaya persiapan lahan.",
      },
      { kunci: "ukuran", label: "Luas (m²)", jenis: "angka", min: 0, lebihDari: true },
      { kunci: "sumber_air", label: "Sumber air", jenis: "teks", maks: 100 },
      { kunci: "keterangan", label: "Keterangan", jenis: "teks", maks: 500, lebar: true },
      URUTAN,
      AKTIF,
    ],
  },
  {
    kode: "tahun-usaha",
    kelompok: "musim",
    jalur: "musim",
    judul: "Tahun usaha",
    sebutan: "tahun usaha",
    keterangan:
      "Tahun usaha mengikuti masa sewa lahan, misalnya Desember 2026 sampai November 2027, dan memuat beberapa musim. Buat tahun usaha berikutnya saat sewa diperpanjang.",
    tabel: tahun_usaha,
    urut: ["mulai"],
    unik: { kolom: "nama", pesan: "Tahun usaha dengan nama itu sudah ada." },
    namaBaris: namaSaja,
    ringkasBaris: (_b, bantu) => {
      const mulai = bantu.tanggal("mulai");
      const akhir = bantu.tanggal("akhir");
      return [mulai && akhir ? `${mulai} sampai ${akhir}` : (mulai ?? akhir)].filter((x): x is string => Boolean(x));
    },
    periksa: (n) =>
      typeof n.mulai === "string" && typeof n.akhir === "string" && n.akhir <= n.mulai
        ? "Tanggal akhir harus sesudah tanggal mulai."
        : null,
    kolom: [
      { ...NAMA, maks: 40, bantuan: "Misalnya 2026/27." },
      { kunci: "mulai", label: "Mulai", jenis: "tanggal", wajib: true },
      { kunci: "akhir", label: "Akhir", jenis: "tanggal", wajib: true },
    ],
  },
  {
    kode: "musim",
    kelompok: "musim",
    jalur: "musim",
    judul: "Musim",
    sebutan: "musim",
    keterangan:
      "Musim tanam di dalam satu tahun usaha. Musim persiapan menampung biaya olah lahan awal. Musim dibuka di kartu Status musim di bawah. Musim ditutup lewat Laporan › Tutup buku musim; musim yang sudah ditutup hanya bisa dilihat di sini.",
    tabel: siklus,
    urut: ["urutan", "nama"],
    namaBaris: namaSaja,
    ringkasBaris: (b, bantu) =>
      [
        b.komoditas ? String(b.komoditas) : null,
        bantu.pilih("jenis"),
        bantu.pilih("tahun_usaha_id"),
        b.tanggung_biaya_bersama ? "Ikut biaya bersama" : "Tidak ikut biaya bersama",
      ].filter((x): x is string => Boolean(x)),
    // Setara dengan "ditutup ATAU punya tutup_buku berlaku": tutupBukuMusim dan batalkanTutupBuku selalu menulis status
    // musim bersama baris tutup_buku dalam satu transaksi (rancangan Tahap 4 D-14, §4.1; kritik ux W-1).
    terkunci: (b) =>
      b.status === "ditutup" ? "Musim ini sudah ditutup bukunya sehingga tidak bisa diubah atau dihapus di sini." : null,
    syaratHapus: (kx, b) =>
      b.id === kx.pengaturan.siklus_berjalan_id
        ? "Musim ini sedang dipakai sebagai musim berjalan. Ganti musim berjalan di Parameter dulu."
        : null,
    kolom: [
      { ...NAMA, maks: 60, bantuan: "Misalnya Musim 1 atau Musim hujan 2027." },
      { kunci: "komoditas", label: "Komoditas", jenis: "teks", maks: 60 },
      {
        kunci: "jenis",
        label: "Jenis",
        jenis: "pilih",
        wajib: true,
        bawaan: "produksi",
        pilihan: [
          { nilai: "persiapan", label: "Persiapan" },
          { nilai: "produksi", label: "Produksi" },
        ],
      },
      {
        kunci: "tahun_usaha_id",
        label: "Tahun usaha",
        jenis: "pilih",
        wajib: true,
        pilihan: opsiTahunUsaha,
        rujukan: { label: "Buat tahun usaha dulu di atas", jalur: "musim" },
      },
      {
        kunci: "tanggung_biaya_bersama",
        label: "Ikut menanggung biaya bersama",
        jenis: "centang",
        bawaan: true,
        bantuan: "Biaya bersama tahun usaha dibagi ke musim yang dicentang.",
      },
      // `status` dan `tanggal_buka` sengaja TIDAK ada di sini (rancangan Tahap 4 D-16; kritik ux W-1, bocor S-5):
      // uraiIsian hanya mengurai kolom di daftar ini, jadi jalur simpan umum tidak bisa membuka musim atau mengubah
      // tanggal bukanya. Musim baru tetap "rencana" (bawaan skema). Buka musim dan ubah tanggal buka lewat perintah
      // bukaMusim (kartu Status musim, `kelola_musim`, riwayat dan peringatan D-17).
      URUTAN,
    ],
  },
  {
    // Rancangan Tahap 5 §4.1, catatan data §4.D, keputusan kritik ux W-5: jenis kerja dan patokan tenaga (TL-3, TL-4).
    // Milik kebun, bukan musim (tanpa kunci musim). Tabel modul ditulis dengan `atur_usaha` (peta tindakan D-6). Jenis
    // kerja yang dirujuk baris timeline atau templat tidak bisa dihapus, hanya dinonaktifkan (`sudahDipakai`).
    // Nama jenis kerja selalu data pengguna; teks di sini tidak menyebut contoh (T-SCAN, catatan kosong §1.3).
    kode: "jenis-kerja",
    kelompok: "agronomi",
    jalur: "agronomi/jenis-kerja",
    judul: "Jenis kerja",
    sebutan: "jenis kerja",
    keterangan:
      "Cara kerja di timeline beserta patokan tenaganya. Patokan dipakai menghitung tangki dan HOK tiap baris timeline; patokan yang kosong membuat HOK belum diketahui.",
    tabel: jenis_kerja as unknown as TabelUsaha,
    urut: ["urutan", "nama"],
    unik: { kolom: "nama", pesan: "Jenis kerja dengan nama itu sudah ada." },
    namaBaris: namaSaja,
    ringkasBaris: (_b, bantu) =>
      [
        bantu.pilih("cara_hok"),
        bantu.angka("tangki_per_orang_per_hok") ? `${bantu.angka("tangki_per_orang_per_hok")} tangki/orang/HOK` : null,
        bantu.angka("tangki_per_1000") ? `${bantu.angka("tangki_per_1000")} tangki/1.000 m²` : null,
        bantu.angka("hok_per_1000") ? `${bantu.angka("hok_per_1000")} HOK/1.000 m²` : null,
      ].filter((x): x is string => Boolean(x)),
    kolom: [
      { ...NAMA, maks: 60 },
      {
        kunci: "cara_hok",
        label: "Cara hitung HOK",
        jenis: "pilih",
        wajib: true,
        bawaan: "tidak_dihitung",
        pilihan: jadiOpsi(LABEL_CARA_HOK),
        lebar: true,
        bantuan:
          "Per tangki: tangki per 1.000 m² dibagi tangki per orang per HOK. Per luas: HOK per 1.000 m². Tidak dihitung: tanpa HOK. Patokan yang tidak sesuai cara diabaikan.",
      },
      {
        kunci: "tangki_per_orang_per_hok",
        label: "Tangki per orang per HOK",
        jenis: "angka",
        min: 0,
        lebihDari: true,
        bantuan: "Untuk cara Per tangki. Kosongkan bila belum diketahui.",
      },
      {
        kunci: "tangki_per_1000",
        label: "Tangki per 1.000 m²",
        jenis: "angka",
        min: 0,
        lebihDari: true,
        bantuan: "Dipakai bila baris timeline tidak mengisi angka tangkinya sendiri, apa pun cara hitungnya.",
      },
      {
        kunci: "hok_per_1000",
        label: "HOK per 1.000 m²",
        jenis: "angka",
        min: 0,
        lebihDari: true,
        bantuan: "Untuk cara Per luas. Kosongkan bila belum diketahui.",
      },
      URUTAN,
      AKTIF,
    ],
  },
];

const REGISTRI = new Map(SEMUA.map((k) => [k.kode, k]));

/** Konfigurasi daftar menurut kode, atau undefined bila kode tidak dikenal. */
export function konfigDaftar(kode: unknown): KonfigDaftar | undefined {
  return typeof kode === "string" ? REGISTRI.get(kode) : undefined;
}

export function jalurHalaman(k: KonfigDaftar, usahaId: string): string {
  return `/k/${usahaId}/pengaturan/${k.jalur}`;
}

export function punyaAktif(k: KonfigDaftar): boolean {
  return "aktif" in getTableColumns(k.tabel);
}

/** Saringan dari nilai tetap (misalnya daftar = 'cuaca'), atau undefined. */
export function saringTetap(k: KonfigDaftar): SQL | undefined {
  if (!k.nilaiTetap) return undefined;
  const kolom = getTableColumns(k.tabel);
  const syarat = Object.entries(k.nilaiTetap).map(([kunci, nilai]) => eq(kolom[kunci], nilai));
  return and(...syarat);
}

/** Semua baris daftar (termasuk nonaktif), sesuai urutan tampil. */
export async function muatBaris(kx: Konteks, k: KonfigDaftar): Promise<Baris[]> {
  const kolom = getTableColumns(k.tabel);
  const rows = await daftar(kx, k.tabel, { saring: saringTetap(k), urut: k.urut.map((c) => asc(kolom[c])) });
  return rows as unknown as Baris[];
}

/** Pilihan setiap kolom pilih, sudah dimuat. */
export async function muatPilihan(kx: Konteks, k: KonfigDaftar): Promise<Record<string, Opsi[]>> {
  const hasil: Record<string, Opsi[]> = {};
  await Promise.all(
    k.kolom.map(async (kol) => {
      if (kol.jenis !== "pilih") return;
      hasil[kol.kunci] = typeof kol.pilihan === "function" ? await kol.pilihan(kx) : (kol.pilihan ?? []);
    }),
  );
  return hasil;
}
