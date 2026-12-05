/**
 * Penyusunan pos anggaran (rancangan Tahap 4 §4.4, D-18, D-19; catatan anggaran-aset §1.2-§1.3; kritik bocor W-1, S-7).
 *
 * - Tindakan `atur_usaha` (hanya Pemodal), diperiksa di BARIS PERTAMA, sebelum zod dan sebelum pemeriksaan apa pun yang
 *   membaca data: Pengelola selalu menerima AksesDitolak tanpa isi data di pesannya (bocor W-1).
 * - Pos beserta baris per lahannya ditulis dalam SATU `sekaliKirim`: kunci yang sama dikirim dua kali hanya menulis
 *   sekali. Jenis kiriman sendiri per perintah (bocor S-7): `anggaran_pos` (Tambah dan Ubah), `hapus_anggaran_pos`.
 * - Di dalam kerja hanya `tkx`. Kunci musim (A4): pos yang musimnya ditutup, baik nilai lama maupun nilai baru, ditolak
 *   dengan PESAN_TERKUNCI sebelum apa pun ditulis. Baris per lahan tidak punya musim; penjaganya pemeriksaan pos ini.
 * - `sub_kategori_id` wajib (KD-10 "dicegah saat mengisi"); rujukan baru harus hidup dan aktif di kebun ini, rujukan
 *   nonaktif hanya boleh bila sama dengan nilai lama (pola `rujukan()` di bersama/transaksi.ts).
 * - Normalisasi menurut cara (AG-1..AG-3, anggaran.ts `hitungPos`): kolom yang diabaikan mesin ditulis null secara
 *   eksplisit (A.ubah melewati nilai undefined), dan `cara_pembulatan` kembali ke bawaan bila caranya bukan per ukuran.
 * - Cara "per lahan": paling sedikit satu lahan (tanpa baris sama sekali totalnya 0, bukan "belum diketahui"), lahan
 *   unik; lahan BARU harus aktif, baris lama untuk lahan nonaktif tetap boleh. Selisih dengan isi lama: baris tetap →
 *   ubah kuantitas, baris hilang → hapus lunak, lahan baru → buat (indeks unik parsial migrasi 0003). Berganti dari
 *   "per lahan" ke cara lain menghapus lunak semua baris per lahan di transaksi yang sama.
 * - Peringatan (tetap tersimpan, §8.2): pos Biaya Umum tanpa musim (PR-3, catatan AG §10); lahan aktif tanpa luas
 *   pada cara per ukuran (L-23); pos yang jumlahnya belum diketahui (L-19, L-20).
 *
 * Tahap 5 (rancangan Tahap 5 §2 tabel kode, D-14; keputusan kritik bocor S-9, cocok S-6):
 * - `tulisPosAnggaran` = inti tulis pos (pemeriksaan + tulis + baris per lahan) TANPA `sekaliKirim`, dipakai
 *   `simpanPosAnggaran` dan perintah modul "Susun pos dari timeline" di dalam kiriman mereka sendiri. Hanya pemanggil
 *   modul yang boleh memberi tanda asal (`asal`, `bahan_id`); isian formulir tidak pernah membawanya (skema membuang
 *   kunci asing dan `normalkanPos` tidak meneruskannya).
 * - Pos yang disusun dari timeline (`asal = 'susun'`) tidak bisa diubah cara, satuan, musim, atau kuantitas per
 *   lahannya lewat formulir: PESAN_POS_SUSUN. Uraian, kelompok, sub kategori, dan harga tetap bisa diubah.
 * - `lepasDariTimeline`: pos susun menjadi pos isian biasa (`asal = 'isian'`, `bahan_id` kosong); jenis kiriman
 *   sendiri `pos_lepas_timeline`, kunci musim lama.
 */
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { anggaran_pos, anggaran_pos_unit, satuan, siklus, sub_kategori, unit } from "@/inti/skema";
import type { ASAL_POS } from "@/inti/skema/pembukuan";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { alasanTerkunci, muatKonteksKunci, type KonteksKunci } from "../bersama/kunci-musim";
import { SkemaHapusPosAnggaran, SkemaLepasTimeline, SkemaPosAnggaran, type IsianPosAnggaran } from "./skema";

const TINDAKAN: A.Tindakan = "atur_usaha";
/** Jenis buku kiriman (bocor S-7). */
export const JENIS_KIRIM_POS_ANGGARAN = "anggaran_pos";
export const JENIS_HAPUS_POS_ANGGARAN = "hapus_anggaran_pos";
/** Jenis buku kiriman Lepas dari timeline (keputusan kritik bocor S-9). */
export const JENIS_LEPAS_TIMELINE = "pos_lepas_timeline";

export const PESAN_PER_LAHAN_KOSONG = "Pilih paling sedikit satu lahan untuk pos per lahan.";
export const PESAN_POS_BU_TANPA_MUSIM = "Pos Biaya Umum belum diberi musim, sehingga perkiraan biaya umum musim tidak punya pembanding.";
/** Pos susun: cara, satuan, musim, dan kuantitas per lahan diatur dari timeline (rancangan Tahap 5 §2). */
export const PESAN_POS_SUSUN = "Diatur dari timeline. Ubah dosis di timeline lalu susun ulang.";
export const PESAN_BUKAN_POS_SUSUN = "Pos ini tidak disusun dari timeline.";

export type BarisPosAnggaran = typeof anggaran_pos.$inferSelect;
export type HasilHapusPosAnggaran = { id: string; ulang: boolean };
/** Tanda asal pos yang hanya diberi perintah modul (Susun pos dari timeline), tidak pernah dari isian formulir. */
export type TandaAsalPos = { asal: (typeof ASAL_POS)[number]; bahan_id: string | null };
/** Hasil inti tulis pos: id pos, apakah ada baris yang ditulis, dan peringatan pos (§8.2). */
export type HasilTulisPos = { id: string; berubah: boolean; peringatan: Peringatan[] };

type NilaiPos = Pick<
  BarisPosAnggaran,
  | "kelompok"
  | "uraian"
  | "sub_kategori_id"
  | "siklus_id"
  | "cara_kuantitas"
  | "satuan_id"
  | "harga_satuan"
  | "kebutuhan_per_1000"
  | "cara_pembulatan"
  | "kuantitas_total"
  | "jumlah"
>;

function urai(isian: unknown): IsianPosAnggaran {
  const r = SkemaPosAnggaran.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/**
 * Nilai yang disimpan menurut cara: kolom yang diabaikan mesin dikosongkan agar data tidak menyesatkan
 * (catatan anggaran-aset §1.2 tabel "Mesin mengabaikan").
 */
export function normalkanPos(n: IsianPosAnggaran): NilaiPos {
  const dasar: NilaiPos = {
    kelompok: n.kelompok,
    uraian: n.uraian,
    sub_kategori_id: n.sub_kategori_id,
    siklus_id: n.siklus_id,
    cara_kuantitas: n.cara_kuantitas,
    satuan_id: n.satuan_id,
    harga_satuan: n.harga_satuan,
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: null,
    jumlah: null,
  };
  switch (n.cara_kuantitas) {
    case "per_ukuran":
      return { ...dasar, kebutuhan_per_1000: n.kebutuhan_per_1000, cara_pembulatan: n.cara_pembulatan };
    case "per_unit":
      return dasar;
    case "total":
      return { ...dasar, kuantitas_total: n.kuantitas_total };
    case "lumpsum":
      return { ...dasar, satuan_id: null, harga_satuan: null, jumlah: n.jumlah };
  }
}

/** Baris rujukan hidup di usaha ini; nonaktif hanya boleh bila sama dengan nilai lama. */
export async function rujukanAktif(
  tkx: A.Konteks,
  tabel: typeof sub_kategori | typeof satuan,
  id: string,
  lamaId: string | null | undefined,
  label: string,
): Promise<{ id: string; aktif: boolean }> {
  const r = (await A.ambil(tkx, tabel, id)) as { id: string; aktif: boolean } | null;
  if (!r) throw new A.GalatData(`${label} tidak ditemukan di kebun ini.`);
  if (r.aktif === false && id !== lamaId) throw new A.GalatData(`${label} sudah nonaktif. Pilih yang lain.`);
  return r;
}

function periksaKunci(ctx: KonteksKunci, siklus_id: string | null | undefined): void {
  const alasan = alasanTerkunci("anggaran_pos", { siklus_id: siklus_id ?? null }, ctx);
  if (alasan) throw new A.GalatData(alasan);
}

function samaNilai(lama: BarisPosAnggaran, baru: NilaiPos & Partial<TandaAsalPos>): boolean {
  return (Object.keys(baru) as (keyof typeof baru)[]).every((k) => lama[k] === baru[k]);
}

/**
 * Inti tulis satu pos anggaran beserta baris per lahannya, di dalam transaksi tulis `tkx` milik pemanggil (TANPA
 * `sekaliKirim`; rancangan Tahap 5 §2). `lama` = baris pos yang diubah (sudah dicari pemanggil di `tkx`), atau null untuk
 * pos baru. Pemeriksaan sama untuk semua pemanggil: kunci musim lama dan baru, musim di kebun ini, sub kategori dan
 * satuan hidup (baru harus aktif), lahan per lahan. Nilai yang tidak berubah tidak ditulis (tanpa riwayat kosong).
 *
 * `tanda` hanya dari perintah modul (Susun pos dari timeline): `asal` dan `bahan_id` ditulis saat membuat, dan saat
 * mengubah hanya bila berbeda. Tanpa `tanda`, kedua kolom itu tidak pernah disentuh.
 */
export async function tulisPosAnggaran(tkx: A.Konteks, n: IsianPosAnggaran, lama: BarisPosAnggaran | null, tanda?: TandaAsalPos): Promise<HasilTulisPos> {
  const nilai: NilaiPos & Partial<TandaAsalPos> = { ...normalkanPos(n), ...(tanda ?? {}) };
  let berubah = false;

  // A4: kunci musim, nilai lama dan nilai baru, sebelum apa pun ditulis.
  const ctx = await muatKonteksKunci(tkx);
  if (lama) periksaKunci(ctx, lama.siklus_id);
  if (nilai.siklus_id) {
    const s = await A.ambil(tkx, siklus, nilai.siklus_id);
    if (!s) throw new A.GalatData("Musim tidak ditemukan di kebun ini.");
  }
  periksaKunci(ctx, nilai.siklus_id);

  // Rujukan daftar pilihan.
  const sub = (await rujukanAktif(tkx, sub_kategori, n.sub_kategori_id, lama?.sub_kategori_id, "Sub kategori")) as typeof sub_kategori.$inferSelect;
  if (nilai.satuan_id) await rujukanAktif(tkx, satuan, nilai.satuan_id, lama?.satuan_id, "Satuan");

  // Lahan: per lahan diperiksa sebelum menulis pos.
  const semuaLahan = await A.daftar(tkx, unit);
  const lahanMenurutId = new Map(semuaLahan.map((u) => [u.id, u]));
  const barisLama = lama ? await A.daftar(tkx, anggaran_pos_unit, { saring: eq(anggaran_pos_unit.pos_id, lama.id) }) : [];
  const lamaMenurutLahan = new Map(barisLama.map((b) => [b.unit_id, b]));
  if (nilai.cara_kuantitas === "per_unit") {
    if (n.lahan.length === 0) throw new A.GalatData(PESAN_PER_LAHAN_KOSONG);
    const dilihat = new Set<string>();
    for (const b of n.lahan) {
      const u = lahanMenurutId.get(b.unit_id);
      if (!u) throw new A.GalatData("Lahan tidak ditemukan di kebun ini.");
      if (dilihat.has(b.unit_id)) throw new A.GalatData(`Lahan ${u.kode} dipilih dua kali.`);
      dilihat.add(b.unit_id);
      if (!u.aktif && !lamaMenurutLahan.has(b.unit_id)) throw new A.GalatData(`Lahan ${u.kode} sudah nonaktif. Pilih lahan lain.`);
    }
  }

  // Pos.
  let posId: string;
  if (lama) {
    posId = lama.id;
    if (!samaNilai(lama, nilai)) {
      await A.ubah(tkx, TINDAKAN, anggaran_pos, posId, nilai);
      berubah = true;
    }
  } else {
    const sejenis = await A.daftar(tkx, anggaran_pos, {
      saring: nilai.siklus_id ? eq(anggaran_pos.siklus_id, nilai.siklus_id) : undefined,
    });
    const kelompokIni = nilai.siklus_id ? sejenis : sejenis.filter((p) => p.siklus_id == null);
    const urutan = kelompokIni.reduce((m, p) => Math.max(m, p.urutan), 0) + 1;
    posId = (await A.buat(tkx, TINDAKAN, anggaran_pos, { ...nilai, urutan })).id;
    berubah = true;
  }

  // Baris per lahan (selisih dengan isi lama).
  const tetap = new Set<string>();
  if (nilai.cara_kuantitas === "per_unit") {
    for (const b of n.lahan) {
      const ada = lamaMenurutLahan.get(b.unit_id);
      tetap.add(b.unit_id);
      if (ada) {
        if (ada.kuantitas !== b.kuantitas) {
          await A.ubah(tkx, TINDAKAN, anggaran_pos_unit, ada.id, { kuantitas: b.kuantitas });
          berubah = true;
        }
      } else {
        await A.buat(tkx, TINDAKAN, anggaran_pos_unit, { pos_id: posId, unit_id: b.unit_id, kuantitas: b.kuantitas });
        berubah = true;
      }
    }
  }
  for (const b of barisLama) {
    if (tetap.has(b.unit_id)) continue;
    await A.hapus(tkx, TINDAKAN, anggaran_pos_unit, b.id);
    berubah = true;
  }

  return { id: posId, berubah, peringatan: peringatanPos(nilai, n, sub.jenis, semuaLahan) };
}

/**
 * Pos susun (`asal = 'susun'`): isian formulir tidak boleh mengubah cara, satuan, musim, atau baris per lahan
 * (himpunan lahan dan kuantitasnya). Formulir mengirim nilai lama lewat isian tersembunyi, jadi Ubah uraian atau harga
 * tetap lolos. Membandingkan `kebutuhan_per_1000` saja tidak cukup: pos susun berbentuk per lahan (cocok S-6).
 */
async function periksaPosSusun(tkx: A.Konteks, lama: BarisPosAnggaran, n: IsianPosAnggaran): Promise<void> {
  if (lama.asal !== "susun") return;
  const nilai = normalkanPos(n);
  const sama = nilai.cara_kuantitas === lama.cara_kuantitas && nilai.satuan_id === lama.satuan_id && nilai.siklus_id === lama.siklus_id;
  if (!sama) throw new A.GalatData(PESAN_POS_SUSUN);
  if (nilai.cara_kuantitas !== "per_unit") {
    if (nilai.kebutuhan_per_1000 !== lama.kebutuhan_per_1000 || nilai.kuantitas_total !== lama.kuantitas_total) throw new A.GalatData(PESAN_POS_SUSUN);
    return;
  }
  const barisLama = await A.daftar(tkx, anggaran_pos_unit, { saring: eq(anggaran_pos_unit.pos_id, lama.id) });
  const lamaMenurutLahan = new Map(barisLama.map((b) => [b.unit_id, b.kuantitas]));
  const baru = new Map(n.lahan.map((b) => [b.unit_id, b.kuantitas]));
  if (baru.size !== n.lahan.length || baru.size !== lamaMenurutLahan.size) throw new A.GalatData(PESAN_POS_SUSUN);
  for (const [u, q] of baru) if (!lamaMenurutLahan.has(u) || lamaMenurutLahan.get(u) !== q) throw new A.GalatData(PESAN_POS_SUSUN);
}

/**
 * Tambah (`id` kosong) atau Ubah (`id` terisi) satu pos anggaran beserta baris per lahannya. Isian lengkap: formulir
 * selalu mengirim semua isian, dan isian yang dikosongkan berarti kosong.
 */
export async function simpanPosAnggaran(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(isian);
  let peringatan: Peringatan[] = [];

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_POS_ANGGARAN, async (tkx) => {
    const lama = n.id ? await A.ambil(tkx, anggaran_pos, n.id) : null;
    if (n.id && !lama) throw new A.TidakDitemukan("Pos anggaran tidak ditemukan atau sudah dihapus. Muat ulang halaman.");
    if (lama) {
      // Kunci musim lebih dulu (pesan yang sama dengan pos isian), baru penjaga pos susun.
      periksaKunci(await muatKonteksKunci(tkx), lama.siklus_id);
      await periksaPosSusun(tkx, lama, n);
    }
    const t = await tulisPosAnggaran(tkx, n, lama);
    peringatan = t.peringatan;
    return { anggaran_pos: t.id };
  });
  return { id: hasil.anggaran_pos, ids: hasil, ulang, peringatan: ulang ? [] : peringatan };
}

/**
 * Asal dan bahan semua pos hidup kebun ini (kolom yang tidak dimuat mesin; rancangan Tahap 5 §2). Dipakai halaman
 * Pengaturan › Anggaran (chip "Dari timeline") dan pratinjau Susun pos milik modul, sehingga keduanya membaca sumber yang
 * sama. Bukan perintah tulis.
 */
export async function muatAsalPos(kx: A.Konteks): Promise<{ id: string; asal: (typeof ASAL_POS)[number]; bahan_id: string | null }[]> {
  const xs = await A.daftar(kx, anggaran_pos);
  return xs.map((p) => ({ id: p.id, asal: p.asal, bahan_id: p.bahan_id }));
}

/**
 * Lepas dari timeline (keputusan kritik bocor S-9): pos susun menjadi pos isian biasa. Kuantitas, harga, dan sub
 * kategori tetap; susun ulang berikutnya tidak lagi menemukan pos ini (pos itu tampil sebagai calon tautan). Isian
 * `{id}`. Pos isian → GalatData; musim ditutup → PESAN_TERKUNCI.
 */
export async function lepasDariTimeline(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const r = SkemaLepasTimeline.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  const id = r.data.id;
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_LEPAS_TIMELINE, async (tkx) => {
    const lama = await A.ambil(tkx, anggaran_pos, id);
    if (!lama) throw new A.TidakDitemukan("Pos anggaran tidak ditemukan atau sudah dihapus. Muat ulang halaman.");
    periksaKunci(await muatKonteksKunci(tkx), lama.siklus_id);
    if (lama.asal !== "susun") throw new A.GalatData(PESAN_BUKAN_POS_SUSUN);
    await A.ubah(tkx, TINDAKAN, anggaran_pos, id, { asal: "isian", bahan_id: null });
    return { anggaran_pos: id };
  });
  return { id: hasil.anggaran_pos, ids: hasil, ulang, peringatan: [] };
}

type LahanPeringatan = { kode: string; ukuran: number | null; aktif: boolean };

/** Peringatan pos (tidak menghalangi simpan). Fungsi murni atas nilai yang disimpan. */
export function peringatanPos(nilai: NilaiPos, n: Pick<IsianPosAnggaran, "lahan">, jenisSub: string, lahan: readonly LahanPeringatan[]): Peringatan[] {
  const hasil: Peringatan[] = [];
  if (jenisSub === "biaya_umum" && !nilai.siklus_id) hasil.push({ kode: "W-AG-BU", pesan: PESAN_POS_BU_TANPA_MUSIM });
  const aktifTanpaLuas = lahan.filter((u) => u.aktif && u.ukuran == null);
  if (nilai.cara_kuantitas === "per_ukuran") {
    for (const u of aktifTanpaLuas) {
      hasil.push({ kode: "W-AG-LUAS", pesan: `Kuantitas lahan ${u.kode} belum diketahui sampai luasnya diisi.` });
    }
  }
  let diketahui: boolean;
  switch (nilai.cara_kuantitas) {
    case "lumpsum":
      diketahui = nilai.jumlah != null;
      break;
    case "per_ukuran":
      diketahui = nilai.harga_satuan != null && nilai.kebutuhan_per_1000 != null && aktifTanpaLuas.length === 0;
      break;
    case "per_unit":
      diketahui = nilai.harga_satuan != null && n.lahan.every((b) => b.kuantitas != null);
      break;
    case "total":
      diketahui = nilai.harga_satuan != null && nilai.kuantitas_total != null;
      break;
  }
  if (!diketahui) {
    hasil.push({
      kode: "W-AG-BELUM",
      pesan:
        nilai.cara_kuantitas === "lumpsum"
          ? "Pos ini tercatat belum diketahui sampai jumlahnya diisi."
          : "Pos ini tercatat belum diketahui sampai harga dan kuantitasnya lengkap.",
    });
  }
  return hasil;
}

/**
 * Menghapus pos (hapus lunak): baris per lahannya lebih dulu, lalu posnya, dalam satu transaksi (A.hapus menolak pos
 * yang masih dirujuk baris per lahan hidup). Pos yang sudah terhapus → TidakDitemukan (aksi: "sudah dihapus").
 */
export async function hapusPosAnggaran(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilHapusPosAnggaran> {
  A.wajibBoleh(kx, TINDAKAN);
  const r = SkemaHapusPosAnggaran.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  const id = r.data.id;
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_HAPUS_POS_ANGGARAN, async (tkx) => {
    const lama = await A.ambil(tkx, anggaran_pos, id);
    if (!lama) throw new A.TidakDitemukan("Pos anggaran tidak ditemukan atau sudah dihapus.");
    periksaKunci(await muatKonteksKunci(tkx), lama.siklus_id);
    const baris = await A.daftar(tkx, anggaran_pos_unit, { saring: eq(anggaran_pos_unit.pos_id, id) });
    for (const b of baris) await A.hapus(tkx, TINDAKAN, anggaran_pos_unit, b.id);
    await A.hapus(tkx, TINDAKAN, anggaran_pos, id);
    return { anggaran_pos: id };
  });
  return { id: hasil.anggaran_pos, ulang };
}
