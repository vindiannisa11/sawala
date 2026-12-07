/**
 * Membuat kebun dan menyalin isi awal (RANCANGAN §11 Tahap 0; §4.3 butir 5).
 */
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "./db";
import { usaha, anggota, riwayat } from "../skema/akun";
import { pengaturan_usaha, kategori, sub_kategori, satuan, bahan, jenis_kegiatan, pilihan, siklus } from "../skema/induk";
import { ambilModul, type IsiAwalInti, type PetaIsiAwal } from "../kontrak/modul";
import { SkemaAmbangSorotanTulis } from "../hitung/simpanan";
import { periksaParameterTulis } from "../batas-pengaturan";
import { AksesDitolak, GalatData } from "./galat";
import { bolehBuatUsaha } from "./akun";
import { buat, daftar } from "./data";
import { sekaliKirimPengguna } from "./kirim";
import { type Konteks, type PenggunaMasuk, wajibBoleh } from "./konteks";

export type IsianUsahaBaru = {
  nama: string;
  lokasi?: string | null;
  modul: string;
  /** Kode isi awal dari modul, atau null untuk mulai kosong. */
  isi_awal: string | null;
};

/** Jenis kiriman Buat kebun di buku kiriman_klien. */
export const JENIS_KIRIM_KEBUN_BARU = "kebun_baru";

/**
 * Membuat kebun; pembuatnya menjadi Pemodal. Dengan `kunci` (kunci_kirim formulir), kiriman ulang yang sama tidak
 * membuat kebun kedua tetapi mengembalikan id kebun yang pertama (sekaliKirimPengguna). Izin dan isian diperiksa di
 * dalam transaksi, sesudah pencarian kunci.
 */
export async function buatUsaha(db: Db, p: PenggunaMasuk, isian: IsianUsahaBaru, opsi: { kunci?: string } = {}): Promise<string> {
  return (await buatUsahaLengkap(db, p, isian, opsi)).usaha_id;
}

/** Peringatan isi awal modul (bentuk `Peringatan` perintah catat; lapisan akses tidak mengimpor `catat`). */
export type PeringatanIsiAwal = { kode: string; pesan: string };

/**
 * `buatUsaha` beserta peringatan isi awal modul (rancangan Tahap 6 §3.2, D-10; catatan-akun §2.5): misalnya bahan isi
 * awal modul yang tidak ada di isi awal inti. Urutan transaksi tidak berubah. Kiriman ulang (`ulang: true`) mengembalikan
 * kebun yang pertama tanpa peringatan: buku kiriman hanya menyimpan id, dan peringatan sudah tampil pada jawaban pertama
 * (atau hilang bersama jawaban yang tidak sampai; isinya tetap terlihat di Pengaturan › Agronomi).
 */
export async function buatUsahaLengkap(
  db: Db,
  p: PenggunaMasuk,
  isian: IsianUsahaBaru,
  opsi: { kunci?: string } = {},
): Promise<{ usaha_id: string; peringatan: PeringatanIsiAwal[]; ulang: boolean }> {
  let peringatan: PeringatanIsiAwal[] = [];
  const { hasil, ulang } = await sekaliKirimPengguna(db, p.id, opsi.kunci, JENIS_KIRIM_KEBUN_BARU, async (tx) => {
    if (!(await bolehBuatUsaha(tx, p))) throw new AksesDitolak("Akun Anda belum boleh membuat kebun. Minta undangan Pemodal dari admin situs.");
    const nama = isian.nama.trim();
    if (nama.length < 2 || nama.length > 80) throw new GalatData("Nama kebun harus 2 sampai 80 huruf.");
    const modul = ambilModul(isian.modul);
    if (!modul) throw new GalatData("Jenis usaha tidak dikenal.");
    const pilihanIsi = isian.isi_awal ? modul.isiAwal.find((i) => i.kode === isian.isi_awal) : null;
    if (isian.isi_awal && !pilihanIsi) throw new GalatData("Isi awal tidak dikenal.");

    const [u] = await tx
      .insert(usaha)
      .values({ nama, lokasi: isian.lokasi?.trim() || null, modul: modul.kode, dibuat_oleh: p.id })
      .returning();
    const [atur] = await tx.insert(pengaturan_usaha).values({ usaha_id: u.id, dibuat_oleh: p.id }).returning();
    await tx.insert(anggota).values({ usaha_id: u.id, pengguna_id: p.id, peran: "pemodal", dibuat_oleh: p.id });
    await tx.insert(riwayat).values({
      usaha_id: u.id,
      pengguna_id: p.id,
      tabel: "usaha",
      baris_id: u.id,
      aksi: "buat",
      sesudah: JSON.stringify({ ...u, isi_awal: isian.isi_awal }),
    });
    const kx: Konteks = {
      db: tx as unknown as Db,
      pengguna: p,
      usaha: { id: u.id, nama: u.nama, modul: u.modul, lokasi: u.lokasi },
      usaha_id: u.id,
      peran: "pemodal",
      pengaturan: atur,
    };
    if (pilihanIsi) {
      const peta = await salinIsiAwal(kx, pilihanIsi.inti);
      // Isi awal modul (rancangan Tahap 5 D-26) di transaksi yang sama: galat membatalkan pembuatan kebun. Peringatannya
      // dikembalikan ke Buat kebun (rancangan Tahap 6 §3.2).
      if (modul.salinIsiAwal) peringatan = (await modul.salinIsiAwal(kx, pilihanIsi.modul, peta)).map((w) => ({ kode: w.kode, pesan: w.pesan }));
    }
    return { usaha_id: u.id, hasil: { usaha: u.id } };
  });
  return { usaha_id: hasil.usaha, peringatan: ulang ? [] : peringatan, ulang };
}

/**
 * Menyalin isi awal ke usaha. Rujukan nama diterjemahkan menjadi id baris yang baru dibuat. Mengembalikan peta nama → id
 * (bahan, satuan, sub kategori, jenis kegiatan) untuk isi awal modul (rancangan Tahap 5 D-26).
 */
export async function salinIsiAwal(kx: Konteks, isi: IsiAwalInti): Promise<PetaIsiAwal> {
  const T = "atur_usaha" as const;
  const idKategori = new Map<string, string>();
  for (const [i, k] of isi.kategori.entries()) {
    const b = await buat(kx, T, kategori, { nama: k.nama, peran: k.peran, urutan: i });
    idKategori.set(k.nama, b.id);
  }
  const idSub = new Map<string, string>();
  for (const [i, s] of isi.sub_kategori.entries()) {
    const kategori_id = idKategori.get(s.kategori);
    if (!kategori_id) throw new Error(`Isi awal rusak: kategori ${s.kategori} tidak ada`);
    // tanda_jatah ikut disalin sebagai data (K-3); syaratnya diperiksa buat() (data.ts, periksaTandaJatah).
    const b = await buat(kx, T, sub_kategori, { nama: s.nama, kategori_id, jenis: s.jenis, urutan: i, tanda_jatah: !!s.tanda_jatah });
    idSub.set(s.nama, b.id);
  }
  const idSatuan = new Map<string, string>();
  for (const [i, s] of isi.satuan.entries()) {
    const b = await buat(kx, T, satuan, { nama: s.nama, tanda_hok: !!s.tanda_hok, urutan: i });
    idSatuan.set(s.nama, b.id);
  }
  const idBahan = new Map<string, string>();
  for (const [i, b] of isi.bahan.entries()) {
    const satuan_pakai_id = idSatuan.get(b.satuan_pakai);
    if (!satuan_pakai_id) throw new Error(`Isi awal rusak: satuan ${b.satuan_pakai} tidak ada`);
    const kemasan_beli_id = b.kemasan_beli ? idSatuan.get(b.kemasan_beli) : null;
    if (b.kemasan_beli && !kemasan_beli_id) throw new Error(`Isi awal rusak: satuan ${b.kemasan_beli} tidak ada`);
    const baru = await buat(kx, T, bahan, {
      nama: b.nama,
      satuan_pakai_id,
      kemasan_beli_id: kemasan_beli_id ?? null,
      isi_per_kemasan: b.isi_per_kemasan,
      batas_menipis: b.batas_menipis,
      stok_awal: b.stok_awal,
      urutan: i,
    });
    idBahan.set(b.nama, baru.id);
  }
  const idJenisKegiatan = new Map<string, string>();
  for (const [i, j] of isi.jenis_kegiatan.entries()) {
    const sub_kategori_upah_id = j.sub_kategori_upah ? idSub.get(j.sub_kategori_upah) : null;
    if (j.sub_kategori_upah && !sub_kategori_upah_id) throw new Error(`Isi awal rusak: sub kategori ${j.sub_kategori_upah} tidak ada`);
    const baru = await buat(kx, T, jenis_kegiatan, {
      nama: j.nama,
      sub_kategori_upah_id: sub_kategori_upah_id ?? null,
      tanda_olah_lahan: !!j.tanda_olah_lahan,
      urutan: i,
    });
    idJenisKegiatan.set(j.nama, baru.id);
  }
  for (const [daftarKode, nama] of Object.entries(isi.pilihan)) {
    for (const [i, n] of nama.entries()) await buat(kx, T, pilihan, { daftar: daftarKode, nama: n, urutan: i });
  }
  return { bahan: idBahan, satuan: idSatuan, sub_kategori: idSub, jenis_kegiatan: idJenisKegiatan };
}

export type SubKategoriJatah = {
  sub: typeof sub_kategori.$inferSelect;
  kategori: typeof kategori.$inferSelect | null;
  /**
   * Siap dipakai tombol jatah: sub dan kategorinya aktif, kategori masih berperan kasbon_pengelola, sub masih
   * berjenis piutang_pengelola (Kritik 23). Bila tidak, tombol dimatikan.
   */
  siap: boolean;
};

/** Sub kategori bertanda jatah mingguan (K-3), atau null bila kebun belum menandai satu pun. */
export async function subKategoriJatah(kx: Konteks): Promise<SubKategoriJatah | null> {
  const [sub] = await daftar(kx, sub_kategori, { saring: eq(sub_kategori.tanda_jatah, true), batas: 1 });
  if (!sub) return null;
  const [kat] = await daftar(kx, kategori, { saring: eq(kategori.id, sub.kategori_id), batas: 1 });
  const siap = sub.aktif && sub.jenis === "piutang_pengelola" && !!kat && kat.aktif && kat.peran === "kasbon_pengelola";
  return { sub, kategori: kat ?? null, siap };
}

/** Kolom pengaturan yang boleh diubah lewat layar Pengaturan. */
export type IsianPengaturan = Partial<
  Omit<typeof pengaturan_usaha.$inferInsert, "id" | "usaha_id" | "dibuat_pada" | "diubah_pada" | "dibuat_oleh" | "parameter_diperiksa_pada">
>;

/**
 * Opsi `ubahPengaturanUsaha`. `parameterDiperiksa` (rancangan Tahap 6 D-9; kritik BB-1/W-1): HANYA aksi halaman
 * Parameter yang mengirim true, sehingga `parameter_diperiksa_pada` diisi saat Pemodal menyimpan parameter (walau tidak
 * ada yang diubah). Simpan ambang, sakelar akses, buka musim, dan tutup buku tidak mengisinya.
 */
export type OpsiUbahPengaturan = { parameterDiperiksa?: boolean };

/**
 * Isi `ambang_sorotan` yang akan ditulis (rancangan Tahap 3 D-18): null/kosong → null (semua nilai bawaan); teks JSON
 * diperiksa dengan `SkemaAmbangSorotanTulis` lalu ditulis ulang dari hasil urainya, bukan dari teks masukan. Isi yang
 * tidak sah ditolak sebagai GalatData, sehingga JSON rusak tidak pernah tersimpan dan mematikan semua halaman kebun.
 */
function ambangUntukDitulis(v: unknown): string | null {
  if (v === null || (typeof v === "string" && v.trim() === "")) return null;
  if (typeof v !== "string") throw new GalatData("Isian ambang sorotan tidak sah.");
  let mentah: unknown;
  try {
    mentah = JSON.parse(v);
  } catch {
    throw new GalatData("Isian ambang sorotan bukan JSON yang sah.");
  }
  const cek = SkemaAmbangSorotanTulis.safeParse(mentah);
  if (!cek.success) throw new GalatData(cek.error.issues[0]?.message ?? "Isian ambang sorotan tidak sah.");
  return JSON.stringify(cek.data);
}

/** Mengubah pengaturan usaha (parameter, sakelar akses, ambang sorotan). Hanya Pemodal. */
export async function ubahPengaturanUsaha(kx: Konteks, nilai: IsianPengaturan, opsi: OpsiUbahPengaturan = {}) {
  wajibBoleh(kx, "atur_usaha");
  const isi: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(nilai)) {
    if (["id", "usaha_id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "parameter_diperiksa_pada"].includes(k) || v === undefined) continue;
    isi[k] = v;
  }
  if (opsi.parameterDiperiksa === true) isi.parameter_diperiksa_pada = new Date().toISOString();
  // Batas yang sama dengan aksi halaman Parameter (src/inti/batas-pengaturan.ts); hanya kunci yang dikirim diperiksa.
  const galatParameter = periksaParameterTulis(isi);
  if (galatParameter) throw new GalatData(galatParameter);
  if ("ambang_sorotan" in isi) isi.ambang_sorotan = ambangUntukDitulis(isi.ambang_sorotan);
  return kx.db.transaction(async (tx) => {
    // Diperiksa di dalam transaksi agar musim tidak terhapus di antara pemeriksaan dan penyimpanan.
    if (typeof isi.siklus_berjalan_id === "string") {
      const [ada] = await tx
        .select({ id: siklus.id })
        .from(siklus)
        .where(and(eq(siklus.id, isi.siklus_berjalan_id), eq(siklus.usaha_id, kx.usaha_id), isNull(siklus.dihapus_pada)));
      if (!ada) throw new GalatData("Musim tidak ditemukan di kebun ini.");
    }
    const [lama] = await tx.select().from(pengaturan_usaha).where(eq(pengaturan_usaha.usaha_id, kx.usaha_id));
    const [baru] = await tx
      .update(pengaturan_usaha)
      .set({ ...isi, diubah_pada: new Date().toISOString() })
      .where(eq(pengaturan_usaha.usaha_id, kx.usaha_id))
      .returning();
    await tx.insert(riwayat).values({
      usaha_id: kx.usaha_id,
      pengguna_id: kx.pengguna.id,
      tabel: "pengaturan_usaha",
      baris_id: lama.id,
      aksi: "ubah",
      sebelum: JSON.stringify(lama),
      sesudah: JSON.stringify(baru),
    });
    return baru;
  });
}

/** Mengubah nama dan lokasi kebun. Hanya Pemodal. */
export async function ubahDataUsaha(kx: Konteks, nilai: { nama: string; lokasi: string | null }) {
  wajibBoleh(kx, "atur_usaha");
  const nama = nilai.nama.trim();
  if (nama.length < 2 || nama.length > 80) throw new GalatData("Nama kebun harus 2 sampai 80 huruf.");
  await kx.db.transaction(async (tx) => {
    const [lama] = await tx.select().from(usaha).where(eq(usaha.id, kx.usaha_id));
    const [baru] = await tx
      .update(usaha)
      .set({ nama, lokasi: nilai.lokasi?.trim() || null, diubah_pada: new Date().toISOString() })
      .where(eq(usaha.id, kx.usaha_id))
      .returning();
    await tx.insert(riwayat).values({
      usaha_id: kx.usaha_id,
      pengguna_id: kx.pengguna.id,
      tabel: "usaha",
      baris_id: kx.usaha_id,
      aksi: "ubah",
      sebelum: JSON.stringify(lama),
      sesudah: JSON.stringify(baru),
    });
  });
}
