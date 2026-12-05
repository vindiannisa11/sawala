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
 */
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { anggaran_pos, anggaran_pos_unit, satuan, siklus, sub_kategori, unit } from "@/inti/skema";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { alasanTerkunci, muatKonteksKunci, type KonteksKunci } from "../bersama/kunci-musim";
import { SkemaHapusPosAnggaran, SkemaPosAnggaran, type IsianPosAnggaran } from "./skema";

const TINDAKAN: A.Tindakan = "atur_usaha";
/** Jenis buku kiriman (bocor S-7). */
export const JENIS_KIRIM_POS_ANGGARAN = "anggaran_pos";
export const JENIS_HAPUS_POS_ANGGARAN = "hapus_anggaran_pos";

export const PESAN_PER_LAHAN_KOSONG = "Pilih paling sedikit satu lahan untuk pos per lahan.";
export const PESAN_POS_BU_TANPA_MUSIM = "Pos Biaya Umum belum diberi musim, sehingga perkiraan biaya umum musim tidak punya pembanding.";

export type BarisPosAnggaran = typeof anggaran_pos.$inferSelect;
export type HasilHapusPosAnggaran = { id: string; ulang: boolean };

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
async function rujukanAktif(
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

function samaNilai(lama: BarisPosAnggaran, baru: NilaiPos): boolean {
  return (Object.keys(baru) as (keyof NilaiPos)[]).every((k) => lama[k] === baru[k]);
}

/**
 * Tambah (`id` kosong) atau Ubah (`id` terisi) satu pos anggaran beserta baris per lahannya. Isian lengkap: formulir
 * selalu mengirim semua isian, dan isian yang dikosongkan berarti kosong.
 */
export async function simpanPosAnggaran(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(isian);
  const nilai = normalkanPos(n);
  let peringatan: Peringatan[] = [];

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_POS_ANGGARAN, async (tkx) => {
    const lama = n.id ? await A.ambil(tkx, anggaran_pos, n.id) : null;
    if (n.id && !lama) throw new A.TidakDitemukan("Pos anggaran tidak ditemukan atau sudah dihapus. Muat ulang halaman.");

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
      if (!samaNilai(lama, nilai)) await A.ubah(tkx, TINDAKAN, anggaran_pos, posId, nilai);
    } else {
      const sejenis = await A.daftar(tkx, anggaran_pos, {
        saring: nilai.siklus_id ? eq(anggaran_pos.siklus_id, nilai.siklus_id) : undefined,
      });
      const kelompokIni = nilai.siklus_id ? sejenis : sejenis.filter((p) => p.siklus_id == null);
      const urutan = kelompokIni.reduce((m, p) => Math.max(m, p.urutan), 0) + 1;
      posId = (await A.buat(tkx, TINDAKAN, anggaran_pos, { ...nilai, urutan })).id;
    }

    // Baris per lahan (selisih dengan isi lama).
    const tetap = new Set<string>();
    if (nilai.cara_kuantitas === "per_unit") {
      for (const b of n.lahan) {
        const ada = lamaMenurutLahan.get(b.unit_id);
        tetap.add(b.unit_id);
        if (ada) {
          if (ada.kuantitas !== b.kuantitas) await A.ubah(tkx, TINDAKAN, anggaran_pos_unit, ada.id, { kuantitas: b.kuantitas });
        } else {
          await A.buat(tkx, TINDAKAN, anggaran_pos_unit, { pos_id: posId, unit_id: b.unit_id, kuantitas: b.kuantitas });
        }
      }
    }
    for (const b of barisLama) if (!tetap.has(b.unit_id)) await A.hapus(tkx, TINDAKAN, anggaran_pos_unit, b.id);

    peringatan = peringatanPos(nilai, n, sub.jenis, semuaLahan);
    return { anggaran_pos: posId };
  });
  return { id: hasil.anggaran_pos, ids: hasil, ulang, peringatan: ulang ? [] : peringatan };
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
