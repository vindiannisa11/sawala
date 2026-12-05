/**
 * Pemuat data formulir Catat belanja (RANCANGAN §7.2, §7.4; rancangan Tahap 2 §4 "Form option loaders", §6.0).
 *
 * Aturan (§4, §6.0):
 * - Hasil hitungUsaha (`data`, `inti`, `modul`) dan baris mentah TIDAK pernah dikirim ke komponen klien. Fungsi di sini
 *   mengembalikan DTO datar dari daftar kolom yang tertulis (allowlist), berisi angka dan teks saja.
 * - Baris transaksi dibaca lewat `A.ambilTransaksiTerlihat` (tidak terlihat → null → 404); `?nota=` hanya bila notanya
 *   terlihat (aturan yang sama dengan `A.lampiranTerlihat`); saran "Dibayar ke"/"Uraian" lewat `A.saranTeks` yang
 *   tersaring keterlihatan, sehingga penerima Kas Pemodal tidak bocor ke Pengelola.
 * - Hanya baris daftar yang aktif yang ditawarkan; baris nonaktif yang sudah dipegang catatan yang diubah tetap
 *   ditampilkan dengan tanda "(nonaktif)" (alur C8).
 *
 * Sengaja tanpa `server-only` (K-8, sama dengan src/app/_server/jalur.ts) agar bisa diuji vitest; berkas ini mengimpor
 * lapisan akses, jadi bundel klien yang mengimpornya gagal dibangun. Komponen klien hanya boleh `import type`.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import * as A from "@/inti/akses";
import { kategori, sub_kategori, satuan, bahan, unit, siklus, tahun_usaha, aset, transaksi, nota, hutang, lampiran } from "@/inti/skema";
import { seninDari } from "@/inti/hitung/bantu";
import { isianUpah } from "@/inti/catat/belanja/upah";
import { tindakanTransaksi } from "@/inti/catat/bersama/tindakan";
import { alasanTerkunci, muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { bolehUbahEntri, PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";

// ---------------------------------------------------------------------------
// Bentuk DTO (diimpor klien sebagai `import type`)
// ---------------------------------------------------------------------------

export type ButirNama = { id: string; nama: string; nonaktif?: boolean };

export type OpsiBelanja = {
  hariIni: string;
  peran: "pemodal" | "pengelola";
  kategori: (ButirNama & { peran: string | null })[];
  sub: (ButirNama & { kategori_id: string; jenis: string })[];
  satuan: (ButirNama & { hok: boolean })[];
  bahan: (ButirNama & { satuan_pakai: ButirNama; kemasan: ButirNama | null; isi_kosong: boolean })[];
  lahan: ButirNama[];
  musim: ButirNama[];
  musim_berjalan_id: string | null;
  tahun_usaha: { id: string; nama: string; mulai: string; akhir: string }[];
  /** Nama aset saja (tanpa nilai; Kritik 22). */
  aset: ButirNama[];
  saran: { dibayar_ke: string[]; uraian: string[] };
  izin: { kas_pemodal: boolean; dp_hutang: boolean; pribadi: boolean; satuan_hok: boolean };
  upah_per_hok: number;
  /** Angka petunjuk sebelum simpan (K-7): DO-5 dan jatah minggu ini (K-10, K-11). Selalu boleh dilihat (§3.3). */
  dana: { sisa: number; jatah_per_minggu: number | null; pribadi_minggu_ini: number; senin_ini: string };
  bawaan: { sub_pribadi: string | null; sumber_dana: "dana_operasional" | "kas_pemodal" };
};

/** Kunci tingkat atas OpsiBelanja (diuji: tidak ada kunci lain yang ikut terkirim). */
export const KUNCI_OPSI_BELANJA = [
  "hariIni",
  "peran",
  "kategori",
  "sub",
  "satuan",
  "bahan",
  "lahan",
  "musim",
  "musim_berjalan_id",
  "tahun_usaha",
  "aset",
  "saran",
  "izin",
  "upah_per_hok",
  "dana",
  "bawaan",
] as const satisfies readonly (keyof OpsiBelanja)[];

/** Nilai awal formulir: semua teks seperti di isian (bentuk yang sama dengan FormData). "" = kosong. */
export type IsianAwal = {
  id: string;
  tanggal: string;
  sub_kategori_id: string;
  jumlah: string;
  kuantitas: string;
  satuan_id: string;
  harga_satuan: string;
  bahan_id: string;
  satuan_beli: string;
  unit_id: string;
  /** "unit" | "umum" | "" (lahan belum ditentukan, data impor). */
  lingkup_unit: string;
  siklus_id: string;
  tahun_usaha_id: string;
  uraian: string;
  dibayar_ke: string;
  status: string;
  sumber_dana: string;
  catatan: string;
  /** Hanya tampilan (aset yang terkait); tidak dikirim kecuali jawaban aset diubah. */
  aset_id: string;
};

export const KUNCI_ISIAN_AWAL = [
  "id",
  "tanggal",
  "sub_kategori_id",
  "jumlah",
  "kuantitas",
  "satuan_id",
  "harga_satuan",
  "bahan_id",
  "satuan_beli",
  "unit_id",
  "lingkup_unit",
  "siklus_id",
  "tahun_usaha_id",
  "uraian",
  "dibayar_ke",
  "status",
  "sumber_dana",
  "catatan",
  "aset_id",
] as const satisfies readonly (keyof IsianAwal)[];

/** Nota yang diteruskan ke baris berikutnya ("Tambah barang dari nota yang sama"). */
export type NotaAwal = {
  /** Nota yang sudah ada (?nota=). */
  nota_id?: string;
  /** Kunci kiriman baris pertama (?asal=, atau dari formulir sebelumnya). */
  kunci_asal?: string;
  tanggal: string;
  dibayar_ke: string;
  sumber_dana: string;
  status: string;
  /** Banyak barang yang sudah ada di nota (0 bila belum diketahui). */
  banyak: number;
  /** Banyak foto nota yang sudah ada. */
  foto: number;
};

export type MuatBaru = { awal: Partial<IsianAwal> | null; nota: NotaAwal | null };

export type MuatUbah = {
  awal: IsianAwal;
  no_bukti: string;
  /** Alasan catatan hanya bisa dibaca (bukan entri sendiri, musim ditutup, pembayaran hutang, Tindakan tidak boleh). */
  alasan_baca: string | null;
  /** Sudah ada hutang dengan transaksi asal ini (DP): formulir tidak menawarkan hutang sisa lagi. */
  ada_hutang: boolean;
  /** Id lampiran foto (nota atau baris) yang boleh dilihat; ditampilkan lewat rute lampiran. */
  foto: string[];
  /**
   * Nota baris ini. `banyak` hanya menghitung baris yang terlihat; `tambah` = "Tambah barang ke nota ini" boleh
   * ditawarkan (syarat yang sama dengan server saat bergabung ke nota).
   */
  nota: { id: string; banyak: number; tambah: boolean } | null;
};

// ---------------------------------------------------------------------------
// Bantuan teks
// ---------------------------------------------------------------------------

const teks = (v: string | null | undefined) => (v == null ? "" : String(v));
/** Rupiah bulat → "150000" (tanpa pemisah, terurai pasti oleh uraiRupiah). */
const teksRupiah = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "" : String(Math.round(n)));
/** Desimal → "1,5" (koma desimal, tanpa pemisah ribuan, sehingga uraiDesimal tidak salah tafsir). */
const teksDesimal = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "" : String(n).replace(".", ","));

/** Baris transaksi → nilai awal formulir ubah: SEMUA kolom yang boleh ditulis (isian ubah = pengganti lengkap). */
export function isianUbah(t: A.BarisTransaksi): IsianAwal {
  return {
    id: t.id,
    tanggal: t.tanggal,
    sub_kategori_id: teks(t.sub_kategori_id),
    jumlah: teksRupiah(t.jumlah),
    kuantitas: teksDesimal(t.kuantitas),
    satuan_id: teks(t.satuan_id),
    harga_satuan: teksRupiah(t.harga_satuan),
    bahan_id: teks(t.bahan_id),
    satuan_beli: teks(t.satuan_beli),
    unit_id: teks(t.unit_id),
    lingkup_unit: t.lingkup_unit === "belum" && !t.unit_id ? "" : t.unit_id ? "unit" : "umum",
    siklus_id: teks(t.siklus_id),
    tahun_usaha_id: teks(t.tahun_usaha_id),
    uraian: teks(t.uraian),
    dibayar_ke: teks(t.dibayar_ke),
    status: t.status,
    sumber_dana: t.sumber_dana,
    catatan: teks(t.catatan),
    aset_id: teks(t.aset_id),
  };
}

// ---------------------------------------------------------------------------
// Pilihan formulir
// ---------------------------------------------------------------------------

type DipegangCatatan = Partial<Pick<A.BarisTransaksi, "sub_kategori_id" | "satuan_id" | "bahan_id" | "unit_id" | "siklus_id" | "aset_id">> | null;

/** Hasil hitung yang dibutuhkan: hanya angka dana (tidak pernah diteruskan utuh). */
type HasilDana = Pick<A.HasilHitungUsaha, "data" | "inti">;

/**
 * Pilihan formulir belanja untuk pengguna konteks. `hasil` = hitungKini (satu kali per permintaan); `lama` = baris
 * yang diubah (nilai nonaktif yang dipegangnya tetap ditampilkan).
 */
export async function muatOpsiBelanja(kx: A.Konteks, hasil: HasilDana, hariIni: string, lama: DipegangCatatan = null): Promise<OpsiBelanja> {
  const urutNama = <T extends { urutan: number; nama: string }>(a: T, b: T) => a.urutan - b.urutan || a.nama.localeCompare(b.nama, "id");
  const urutKode = <T extends { urutan: number; kode: string }>(a: T, b: T) => a.urutan - b.urutan || a.kode.localeCompare(b.kode, "id");

  const [semuaKat, semuaSub, semuaSatuan, semuaBahan, semuaUnit, semuaSiklus, semuaTahun, semuaAset, ctx] = await Promise.all([
    A.daftar(kx, kategori),
    A.daftar(kx, sub_kategori),
    A.daftar(kx, satuan),
    A.daftar(kx, bahan),
    A.daftar(kx, unit),
    A.daftar(kx, siklus),
    A.daftar(kx, tahun_usaha, { urut: [asc(tahun_usaha.mulai)] }),
    A.daftar(kx, aset, { urut: [asc(aset.nama)] }),
    muatKonteksKunci(kx),
  ]);

  const tandai = <T extends { id: string; aktif: boolean }>(daftar: T[], dipegang: string | null | undefined) =>
    daftar.filter((r) => r.aktif || r.id === dipegang).map((r) => ({ r, nonaktif: !r.aktif }));
  const nonaktif = (n: boolean) => (n ? { nonaktif: true as const } : {});

  // Sub kategori: aktif dan kategorinya aktif, atau sub yang dipegang catatan ini.
  const katAktif = new Map(semuaKat.map((k) => [k.id, k]));
  const subDipakai = semuaSub
    .filter((s) => (s.aktif && katAktif.get(s.kategori_id)?.aktif) || s.id === lama?.sub_kategori_id)
    .sort(urutNama);
  const katDipakai = new Set(subDipakai.map((s) => s.kategori_id));
  // Kategori hanya bila punya sub yang bisa dipilih (kategori nonaktif hanya lewat sub yang dipegang catatan ini).
  const kat = semuaKat.filter((k) => katDipakai.has(k.id)).sort(urutNama);

  const satuanPeta = new Map(semuaSatuan.map((s) => [s.id, s]));
  const namaSatuan = (id: string): ButirNama => {
    const s = satuanPeta.get(id);
    return { id, nama: s?.nama ?? "?" };
  };

  // Musim: terbuka dan tidak terkunci tutup buku, atau musim yang dipegang catatan ini.
  const musim = semuaSiklus
    .filter((s) => (s.status === "terbuka" && !alasanTerkunci("transaksi", { siklus_id: s.id }, ctx)) || s.id === lama?.siklus_id)
    .sort(urutNama)
    .map((s) => ({ id: s.id, nama: s.nama, ...nonaktif(s.status !== "terbuka" || !!alasanTerkunci("transaksi", { siklus_id: s.id }, ctx)) }));
  const berjalan = kx.pengaturan.siklus_berjalan_id;

  const subPribadi = subDipakai.filter((s) => s.jenis === "piutang_pengelola" && katAktif.get(s.kategori_id)?.peran === "kasbon_pengelola").map((s) => s.id);
  const [terakhirPribadi, terakhir, saranKe, saranUraian] = await Promise.all([
    subPribadi.length ? A.terakhirDipakai(kx, transaksi, inArray(transaksi.sub_kategori_id, subPribadi)) : Promise.resolve(null),
    kx.peran === "pemodal" ? A.terakhirDipakai(kx, transaksi) : Promise.resolve(null),
    A.saranTeks(kx, "transaksi.dibayar_ke"),
    A.saranTeks(kx, "transaksi.uraian"),
  ]);

  const dana = hasil.inti.dana;
  const senin = seninDari(hariIni);
  const bolehKas = A.bolehKx(kx, "catat_kas_pemodal");

  return {
    hariIni,
    peran: kx.peran,
    kategori: kat.map((k) => ({ id: k.id, nama: k.nama, peran: k.peran ?? null, ...nonaktif(!k.aktif) })),
    sub: subDipakai.map((s) => ({ id: s.id, nama: s.nama, kategori_id: s.kategori_id, jenis: s.jenis, ...nonaktif(!s.aktif || !katAktif.get(s.kategori_id)?.aktif) })),
    satuan: tandai([...semuaSatuan].sort(urutNama), lama?.satuan_id).map(({ r, nonaktif: n }) => ({ id: r.id, nama: r.nama, hok: r.tanda_hok, ...nonaktif(n) })),
    bahan: tandai([...semuaBahan].sort(urutNama), lama?.bahan_id).map(({ r, nonaktif: n }) => ({
      id: r.id,
      nama: r.nama,
      satuan_pakai: namaSatuan(r.satuan_pakai_id),
      kemasan: r.kemasan_beli_id ? namaSatuan(r.kemasan_beli_id) : null,
      isi_kosong: r.kemasan_beli_id != null && r.isi_per_kemasan == null,
      ...nonaktif(n),
    })),
    lahan: tandai([...semuaUnit].sort(urutKode), lama?.unit_id).map(({ r, nonaktif: n }) => ({ id: r.id, nama: r.kode, ...nonaktif(n) })),
    musim,
    musim_berjalan_id: berjalan && musim.some((m) => m.id === berjalan && !m.nonaktif) ? berjalan : null,
    tahun_usaha: semuaTahun.map((t) => ({ id: t.id, nama: t.nama, mulai: t.mulai, akhir: t.akhir })),
    aset: semuaAset.map((a) => ({ id: a.id, nama: a.nama })),
    saran: { dibayar_ke: saranKe, uraian: saranUraian },
    izin: {
      kas_pemodal: bolehKas,
      dp_hutang: A.bolehKx(kx, "kelola_dana_hutang"),
      pribadi: A.bolehKx(kx, "catat_belanja_pribadi"),
      satuan_hok: A.bolehKx(kx, "atur_usaha"),
    },
    upah_per_hok: kx.pengaturan.upah_per_hok,
    dana: {
      sisa: hasil.inti.kartu.sisa_dana_operasional.nilai,
      jatah_per_minggu: hasil.data.pengaturan.jatah_pribadi_per_minggu ?? null,
      pribadi_minggu_ini: dana.per_minggu.find((m) => m.minggu === senin)?.pribadi ?? 0,
      senin_ini: senin,
    },
    bawaan: {
      sub_pribadi: terakhirPribadi?.sub_kategori_id && subPribadi.includes(terakhirPribadi.sub_kategori_id) ? terakhirPribadi.sub_kategori_id : null,
      sumber_dana: bolehKas && terakhir?.sumber_dana === "kas_pemodal" ? "kas_pemodal" : "dana_operasional",
    },
  };
}

// ---------------------------------------------------------------------------
// Isian awal catatan baru: ?upah=, ?nota=, ?asal=
// ---------------------------------------------------------------------------

async function banyakFotoNota(kx: A.Konteks, notaId: string): Promise<number> {
  const l = await A.daftar(kx, lampiran, { saring: and(eq(lampiran.pemilik_jenis, "nota"), eq(lampiran.pemilik_id, notaId)) });
  return l.length;
}

/**
 * Nota yang boleh dilihat pengguna konteks beserta isinya, atau null (aturan sama dengan A.lampiranTerlihat): Pemodal
 * atau sakelar semua transaksi selalu; selain itu setiap transaksi hidup di nota harus terlihat (nota kosong: hanya
 * pembuatnya).
 */
export async function notaTerlihat(kx: A.Konteks, notaId: string) {
  const n = await A.ambil(kx, nota, notaId);
  if (!n) return null;
  const isi = await A.daftar(kx, transaksi, { saring: eq(transaksi.nota_id, n.id), urut: [asc(transaksi.no_bukti)] });
  if (kx.peran !== "pemodal" && !A.bolehLihatKx(kx, "semua_transaksi")) {
    if (!isi.length && n.dibuat_oleh !== kx.pengguna.id) return null;
    if (!isi.every((t) => A.transaksiTerlihat(kx, t))) return null;
  }
  return { nota: n, isi };
}

/**
 * Pengguna konteks boleh menambah barang ke nota ini: syarat yang sama dengan `periksaGabungNota` di server (setiap
 * baris hidup boleh diubah dan terlihat, nota kosong hanya pembuatnya, tidak terkunci). Tanpa ini formulir ?nota=
 * pasti ditolak saat dikirim (draf menjadi "ditolak" di HP).
 */
async function bolehTambahKeNota(kx: A.Konteks, pembuatNota: string | null, isi: A.BarisTransaksi[]): Promise<boolean> {
  if (!isi.length && !bolehUbahEntri(kx, pembuatNota)) return false;
  if (!isi.every((t) => bolehUbahEntri(kx, t.dibuat_oleh) && A.transaksiTerlihat(kx, t))) return false;
  return !alasanTerkunci("nota", { transaksi: isi }, await muatKonteksKunci(kx));
}

/**
 * Isian awal formulir baru dari alamat. null = 404 (kegiatan/nota tidak ada atau tidak terlihat).
 * - `upah`: id kegiatan → isianUpah (Catat upahnya);
 * - `nota`: id nota yang sudah ada → tanggal, penerima, sumber dana, dan status dari nota;
 * - `asal`: kunci kiriman baris pertama → bila sudah sampai, nilai dari baris itu; bila belum (masih di antrean HP),
 *   kunci tetap dipakai sebagai kunci_asal tanpa isian.
 */
export async function muatIsianBaru(kx: A.Konteks, q: { upah?: string | null; nota?: string | null; asal?: string | null }): Promise<MuatBaru | null> {
  if (q.nota) {
    const n = await notaTerlihat(kx, q.nota);
    if (!n || !(await bolehTambahKeNota(kx, n.nota.dibuat_oleh, n.isi))) return null;
    const pertama = n.isi[0];
    return {
      awal: null,
      nota: {
        nota_id: n.nota.id,
        tanggal: n.nota.tanggal,
        dibayar_ke: teks(n.nota.dibayar_ke),
        sumber_dana: pertama?.sumber_dana ?? "dana_operasional",
        status: pertama && pertama.status !== "cicilan_hutang" ? pertama.status : "lunas",
        banyak: n.isi.length,
        foto: await banyakFotoNota(kx, n.nota.id),
      },
    };
  }
  if (q.asal) {
    const ada = await A.hasilKiriman(kx, q.asal);
    const asal = ada && ada.jenis === "belanja" && ada.hasil.transaksi ? await A.ambilTransaksiTerlihat(kx, ada.hasil.transaksi) : null;
    if (ada && !asal) return null;
    return {
      awal: null,
      nota: {
        kunci_asal: q.asal,
        tanggal: asal?.tanggal ?? "",
        dibayar_ke: teks(asal?.dibayar_ke),
        sumber_dana: asal?.sumber_dana ?? "dana_operasional",
        status: asal && asal.status !== "cicilan_hutang" ? asal.status : "lunas",
        banyak: asal ? 1 : 0,
        foto: asal?.nota_id ? await banyakFotoNota(kx, asal.nota_id) : 0,
      },
    };
  }
  if (q.upah) {
    let u: Awaited<ReturnType<typeof isianUpah>>;
    try {
      u = await isianUpah(kx, q.upah);
    } catch (e) {
      if (e instanceof A.TidakDitemukan) return null;
      throw e;
    }
    return {
      awal: {
        tanggal: u.tanggal,
        sub_kategori_id: teks(u.sub_kategori_id),
        satuan_id: teks(u.satuan_id),
        kuantitas: teksDesimal(u.kuantitas),
        harga_satuan: teksRupiah(u.harga_satuan),
        jumlah: teksRupiah(u.jumlah),
        lingkup_unit: u.lingkup_unit,
        unit_id: teks(u.unit_id),
        siklus_id: teks(u.siklus_id),
        uraian: teks(u.uraian),
        status: u.status,
        sumber_dana: u.sumber_dana,
      },
      nota: null,
    };
  }
  return { awal: null, nota: null };
}

/**
 * Isian awal "Catat belanja" untuk satu bahan dari daftar belanja Jadwal (`?bahan=`; rancangan Tahap 5 §5.2; kritik
 * ux W-8). Kueri tidak dipercaya untuk angka:
 * - bahan harus ada di pilihan aktif formulir ini (selain itu null: tanpa isian, diam-diam);
 * - sub kategori = sub transaksi terakhir yang TERLIHAT dengan bahan itu, bila sub itu ada di pilihan formulir; bila
 *   belum ada, satu-satunya sub aktif berkategori saprodi; selain itu kosong (bahan tetap terpilih saat kategori
 *   saprodi dipilih, karena `terapkanPeran` hanya mengosongkan bahan untuk peran lain);
 * - kuantitas = kekurangan dari mesin (dalam satuan pakai; diberikan halaman), dibulatkan 3 desimal; kosong bila 0;
 * - musim = musim berjalan bila ada.
 * Hanya kunci `KUNCI_ISIAN_AWAL`.
 */
export async function muatIsianBahan(
  kx: A.Konteks,
  opsi: Pick<OpsiBelanja, "bahan" | "sub" | "kategori" | "musim_berjalan_id">,
  bahanId: string,
  kurang: number | null,
): Promise<Partial<IsianAwal> | null> {
  const b = opsi.bahan.find((x) => x.id === bahanId && !x.nonaktif);
  if (!b) return null;
  const subAda = new Set(opsi.sub.filter((s) => !s.nonaktif).map((s) => s.id));
  const terakhir = await A.daftar(kx, transaksi, { saring: eq(transaksi.bahan_id, b.id), urut: [desc(transaksi.tanggal), desc(transaksi.no_bukti)], batas: 50 });
  // Belum pernah dibeli: bila hanya ada satu sub aktif di kategori ber-peran saprodi, pakai itu (pilihan bahan muncul).
  const katSaprodi = new Set(opsi.kategori.filter((k) => k.peran === "saprodi" && !k.nonaktif).map((k) => k.id));
  const subSaprodi = opsi.sub.filter((s) => !s.nonaktif && katSaprodi.has(s.kategori_id));
  const sub =
    terakhir.find((t) => t.sub_kategori_id && subAda.has(t.sub_kategori_id) && A.transaksiTerlihat(kx, t))?.sub_kategori_id ??
    (subSaprodi.length === 1 ? subSaprodi[0].id : "");
  const qty = kurang != null && Number.isFinite(kurang) && kurang > 0 ? Math.round(kurang * 1000) / 1000 : null;
  return {
    sub_kategori_id: sub,
    bahan_id: b.id,
    satuan_beli: "pakai",
    kuantitas: teksDesimal(qty),
    siklus_id: opsi.musim_berjalan_id ?? "",
  };
}

// ---------------------------------------------------------------------------
// Catatan yang diubah: [id]
// ---------------------------------------------------------------------------

/**
 * Catatan belanja untuk halaman ubah, atau null bila tidak ada atau tidak terlihat (→ 404, §6.0). Catatan yang
 * terlihat tetapi bukan entri sendiri, terkunci musim, pembayaran hutang, atau Tindakannya tidak boleh: hanya dibaca.
 */
export async function muatUbahBelanja(kx: A.Konteks, id: string): Promise<{ baris: A.BarisTransaksi; muat: MuatUbah } | null> {
  const t = await A.ambilTransaksiTerlihat(kx, id);
  if (!t) return null;
  const sub = t.sub_kategori_id ? await A.ambil(kx, sub_kategori, t.sub_kategori_id, { termasukTerhapus: true }) : null;
  const ctx = await muatKonteksKunci(kx);

  let alasan: string | null = null;
  if (t.status === "cicilan_hutang" || t.hutang_id) alasan = "Pembayaran hutang diubah di Buku › Hutang.";
  else if (!bolehUbahEntri(kx, t.dibuat_oleh)) alasan = PESAN_BUKAN_MILIK;
  else if (!A.bolehKx(kx, tindakanTransaksi(t, sub))) alasan = "Catatan ini tidak boleh Anda ubah.";
  else alasan = alasanTerkunci("transaksi", t, ctx);

  const [h] = await A.daftar(kx, hutang, { saring: eq(hutang.transaksi_asal_id, t.id), batas: 1 });

  const pemilik = t.nota_id ? { jenis: "nota" as const, id: t.nota_id } : { jenis: "transaksi" as const, id: t.id };
  const lamp = await A.daftar(kx, lampiran, {
    saring: and(eq(lampiran.pemilik_jenis, pemilik.jenis), eq(lampiran.pemilik_id, pemilik.id)),
  });
  const foto: string[] = [];
  for (const l of lamp) if (await A.lampiranTerlihat(kx, l.id)) foto.push(l.id);

  let notaInfo: MuatUbah["nota"] = null;
  if (t.nota_id) {
    const isi = await A.daftar(kx, transaksi, { saring: eq(transaksi.nota_id, t.nota_id) });
    const n = await A.ambil(kx, nota, t.nota_id);
    // Baris Kas Pemodal yang tidak terlihat tidak ikut dihitung (§6.0), dan tautan tambah barang hanya bila boleh.
    notaInfo = { id: t.nota_id, banyak: isi.filter((x) => A.transaksiTerlihat(kx, x)).length, tambah: await bolehTambahKeNota(kx, n?.dibuat_oleh ?? null, isi) };
  }

  return {
    baris: t,
    muat: { awal: isianUbah(t), no_bukti: t.no_bukti, alasan_baca: alasan, ada_hutang: !!h, foto, nota: notaInfo },
  };
}
