/**
 * Perintah Catat kegiatan (rancangan Tahap 2 §3.2–3.4; alur S2, S7; RANCANGAN §5.5, §8.2):
 * catatKegiatan, ubahKegiatan, simpanKegiatan (memilih salah satunya menurut `id`), tandaiSelesai, hapusKegiatan.
 *
 * Urutan setiap perintah (§3.2):
 * 1. bentuk isian (zod) dan izin `catat_kegiatan` (Pemodal dan Pengelola);
 * 2. kiriman yang sudah tersimpan (kunci sama) langsung dikembalikan dengan `ulang: true`, tanpa pemeriksaan lagi;
 * 3. rujukan: lahan, jenis kegiatan, bahan, dan atribut modul harus baris hidup kebun ini; rujukan baru tidak boleh
 *    nonaktif (rujukan lama yang tidak berubah tetap boleh); atribut harus pilihan dari daftar yang dinyatakan modul;
 * 4. kunci musim menurut tanggal (rentang musim produksi yang ditutup), untuk catatan baru dan nilai baru; entri
 *    sendiri dan kunci baris lama lewat syaratEntri;
 * 5. bahan peringatan (potret mesin hitung) dikumpulkan SEBELUM menulis, di luar transaksi tulis;
 * 6. semua tulisan satu kiriman di satu `sekaliKirim`: kegiatan, pemakaian bahan, foto;
 * 7. peringatan dihitung dengan fungsi murni.
 *
 * Pemakaian bahan dan foto mengikuti kegiatannya: aturan entri sendiri dan kunci musim diperiksa pada kegiatan induk.
 * Isian yang dikirim formulir adalah keadaan lengkap: daftar bahan atau atribut yang kosong berarti tidak ada.
 */
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { kegiatan, pemakaian_bahan, bahan, unit, jenis_kegiatan, pilihan, lampiran } from "@/inti/skema";
import { ambilModul } from "@/inti/kontrak/modul";
import type { Tanggal } from "@/inti/hitung/jenis";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { alasanTerkunci, muatKonteksKunci, type KonteksKunci } from "../bersama/kunci-musim";
import { syaratEntri } from "../bersama/syarat";
import { lampirkanFoto, hapusLampiranPemilik } from "../bersama/lampiran";
import { peringatanTanggal, gabungPeringatan } from "../bersama/peringatan";
import { SkemaKegiatan, SkemaTandaiSelesai, SkemaHapusKegiatan, rujukanDikirim, type IsianKegiatan } from "./skema";
import {
  gabungBahan,
  peringatanStok,
  peringatanHarianTanpaPekerja,
  peringatanBahanGanda,
  peringatanBahanKosong,
  peringatanPorsi,
  peringatanRujukanLepas,
  type BahanPeringatan,
} from "./peringatan";

export type BarisKegiatan = typeof kegiatan.$inferSelect;
export type BarisPemakaianBahan = typeof pemakaian_bahan.$inferSelect;

/** Jenis kiriman di buku kiriman (sekaliKirim). Catat dan ubah memakai satu jenis karena satu Server Action. */
export const JENIS_KIRIM_KEGIATAN = { simpan: "kegiatan", selesai: "kegiatan_selesai", hapus: "kegiatan_hapus" } as const;

const TINDAKAN = "catat_kegiatan" satisfies A.Tindakan;

type BarisBahan = { bahan_id: string; jumlah: number | null };

// ---------------------------------------------------------------------------
// Bantu
// ---------------------------------------------------------------------------

function urai<T>(skema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: import("zod").ZodError } }, isian: unknown): T {
  const r = skema.safeParse(isian ?? {});
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/** Atribut tersimpan (JSON) → { kunci: id pilihan }. Isi yang rusak dianggap kosong. */
export function uraiAtribut(teks: string | null | undefined): Record<string, string> {
  if (!teks) return {};
  try {
    const o: unknown = JSON.parse(teks);
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const hasil: Record<string, string> = {};
    for (const [k, v] of Object.entries(o)) if (typeof v === "string") hasil[k] = v;
    return hasil;
  } catch {
    return {};
  }
}

/** Baris rujukan hidup di kebun ini; nonaktif hanya boleh bila sama dengan nilai lama. */
async function rujukan<T extends A.TabelUsaha>(kx: A.Konteks, tabel: T, id: string, lamaId: string | null | undefined, label: string) {
  const r = (await A.ambil(kx, tabel, id)) as (T["$inferSelect"] & { aktif?: boolean }) | null;
  if (!r) throw new A.GalatData(`${label} tidak ditemukan di kebun ini.`);
  if (r.aktif === false && id !== lamaId) throw new A.GalatData(`${label} sudah nonaktif. Pilih yang lain.`);
  return r;
}

/**
 * Atribut modul (K-15, §3.3 "Atribut"): setiap kunci yang dinyatakan `Modul.layar.atributKegiatan` harus pilihan hidup
 * kebun ini dari daftar yang dinyatakan; kunci lain dibuang. Mengembalikan JSON siap simpan, atau null bila kosong.
 */
async function periksaAtribut(kx: A.Konteks, isi: Record<string, string>, lama: Record<string, string>): Promise<string | null> {
  const deklarasi = ambilModul(kx.usaha.modul)?.layar?.atributKegiatan ?? [];
  const hasil: Record<string, string> = {};
  for (const d of deklarasi) {
    const v = isi[d.kunci];
    if (!v) continue;
    const p = await A.ambil(kx, pilihan, v);
    if (!p) throw new A.GalatData(`${d.label} tidak ditemukan di kebun ini.`);
    if (p.daftar !== d.daftar) throw new A.GalatData(`Pilihan ${d.label} tidak sah.`);
    if (!p.aktif && v !== lama[d.kunci]) throw new A.GalatData(`${d.label} sudah nonaktif. Pilih yang lain.`);
    hasil[d.kunci] = v;
  }
  return Object.keys(hasil).length ? JSON.stringify(hasil) : null;
}

/** Memeriksa rujukan isian; mengembalikan nama bahan (untuk peringatan) dan atribut siap simpan. */
async function periksaRujukanKegiatan(
  kx: A.Konteks,
  d: Pick<IsianKegiatan, "unit_id" | "jenis_kegiatan_id" | "atribut"> & { bahan: BarisBahan[] },
  lama: { kegiatan: BarisKegiatan | null; bahanLama: Set<string> },
  opsi: { atributTetap?: boolean } = {},
): Promise<{ namaBahan: Map<string, string>; atribut: string | null | undefined }> {
  if (d.unit_id) await rujukan(kx, unit, d.unit_id, lama.kegiatan?.unit_id, "Lahan");
  if (d.jenis_kegiatan_id) await rujukan(kx, jenis_kegiatan, d.jenis_kegiatan_id, lama.kegiatan?.jenis_kegiatan_id, "Jenis kegiatan");
  const namaBahan = new Map<string, string>();
  for (const b of d.bahan) {
    const r = await rujukan(kx, bahan, b.bahan_id, lama.bahanLama.has(b.bahan_id) ? b.bahan_id : null, "Bahan");
    namaBahan.set(b.bahan_id, r.nama);
  }
  const atribut = opsi.atributTetap ? undefined : await periksaAtribut(kx, d.atribut, uraiAtribut(lama.kegiatan?.atribut));
  return { namaBahan, atribut };
}

/** Bahan peringatan stok: potret mesin hitung sebelum menulis (hanya bila perlu). */
async function bahanPeringatanStok(
  kx: A.Konteks,
  d: { status: string; bahan: BarisBahan[] },
  opsi: OpsiCatat,
): Promise<{ sisa: Map<string, number>; info: Map<string, BahanPeringatan>; pakai: Map<string, Map<string, number>> } | null> {
  if (opsi.tanpaPeringatan || d.status !== "selesai" || !d.bahan.some((b) => (b.jumlah ?? 0) > 0)) return null;
  const h = await A.hitungUsaha(kx, { hariIni: opsi.hariIni });
  const sisa = new Map(h.inti.stok.bahan.map((s) => [s.bahan_id, s.sisa]));
  const namaSatuan = new Map(h.data.satuan.map((s) => [s.id, s.nama]));
  const info = new Map<string, BahanPeringatan>(
    h.data.bahan.map((b) => [b.id, { bahan_id: b.id, nama: b.nama, satuan: namaSatuan.get(b.satuan_pakai_id) ?? null }]),
  );
  /** kegiatan_id → bahan_id → jumlah, hanya kegiatan selesai (yang dihitung ST-2). */
  const selesai = new Set(h.data.kegiatan.filter((k) => k.status === "selesai").map((k) => k.id));
  const pakai = new Map<string, Map<string, number>>();
  for (const p of h.data.pemakaian_bahan) {
    if (!selesai.has(p.kegiatan_id)) continue;
    let m = pakai.get(p.kegiatan_id);
    if (!m) pakai.set(p.kegiatan_id, (m = new Map()));
    m.set(p.bahan_id, (m.get(p.bahan_id) ?? 0) + (p.jumlah ?? 0));
  }
  return { sisa, info, pakai };
}

function peringatanKegiatan(
  d: { tanggal: Tanggal; status: string; pekerja_harian: boolean; jumlah_pekerja: number | null; porsi_hok: number | null; bahan: BarisBahan[] },
  p: { hariIni: Tanggal; ganda: string[]; namaBahan: Map<string, string>; stok: Awaited<ReturnType<typeof bahanPeringatanStok>>; kegiatanLamaId?: string },
): Peringatan[] {
  const nama = (id: string) => p.namaBahan.get(id) ?? "Bahan";
  const selesai = d.status === "selesai";
  return gabungPeringatan(
    peringatanTanggal(d.tanggal, p.hariIni, { rencana: !selesai }),
    p.stok
      ? peringatanStok({
          bahan: d.bahan,
          sisa: p.stok.sisa,
          pakaiLama: (p.kegiatanLamaId && p.stok.pakai.get(p.kegiatanLamaId)) || new Map(),
          info: p.stok.info,
        })
      : [],
    peringatanHarianTanpaPekerja(d.pekerja_harian, d.jumlah_pekerja),
    peringatanBahanGanda(p.ganda.map(nama)),
    selesai ? peringatanBahanKosong(d.bahan.filter((b) => !b.jumlah).map((b) => nama(b.bahan_id))) : [],
    peringatanPorsi(d.porsi_hok),
  );
}

/** Tawaran Catat upahnya (alur S2): kegiatan selesai dengan pekerja harian. */
function tawaranUpah(d: { status: string; pekerja_harian: boolean; jumlah_pekerja: number | null }, kegiatan_id: string): HasilCatat["tawaran"] {
  return d.status === "selesai" && d.pekerja_harian && (d.jumlah_pekerja ?? 0) > 0 ? { jenis: "upah", kegiatan_id } : undefined;
}

/** Kiriman yang sudah tersimpan dengan kunci ini (jenis sama), atau null. */
async function kirimanLalu(kx: A.Konteks, opsi: OpsiCatat, jenis: string): Promise<A.IdKiriman | null> {
  if (!opsi.kunci) return null;
  const ada = await A.hasilKiriman(kx, opsi.kunci);
  return ada && ada.jenis === jenis ? ada.hasil : null;
}

/**
 * Hasil dari buku kiriman. Ubah dan tandai selesai mencatat `upah: "1"` di buku bila kirimannya mengubah rencana menjadi
 * selesai dengan pekerja harian, agar kiriman ulang (jawaban pertama hilang di jalan) tetap membawa tawaran upah.
 * Kunci `upah` tidak ikut di `ids`.
 */
function pisahHasil(h: A.IdKiriman): { ids: A.IdKiriman; upah: boolean } {
  const { upah, ...ids } = h;
  return { ids, upah: upah === "1" };
}

function hasilUlang(h: A.IdKiriman, tawaran?: HasilCatat["tawaran"]): HasilCatat {
  const { ids, upah } = pisahHasil(h);
  const t = tawaran ?? (upah ? ({ jenis: "upah", kegiatan_id: ids.kegiatan } as const) : undefined);
  return { id: ids.kegiatan, ids, ulang: true, peringatan: [], ...(t ? { tawaran: t } : {}) };
}

const PESAN_SUDAH_SELESAI = "Kegiatan ini sudah ditandai selesai.";

async function pemakaianKegiatan(kx: A.Konteks, kegiatan_id: string): Promise<BarisPemakaianBahan[]> {
  return A.daftar(kx, pemakaian_bahan, { saring: eq(pemakaian_bahan.kegiatan_id, kegiatan_id), urut: [pemakaian_bahan.dibuat_pada] });
}

/**
 * Menyamakan pemakaian bahan kegiatan dengan daftar target (sudah digabung per bahan): ubah yang berubah, buat yang
 * baru, hapus yang tidak ada lagi. Baris lama ganda untuk bahan yang sama: satu dipertahankan, sisanya dihapus.
 */
async function samakanPemakaian(tkx: A.Konteks, kegiatan_id: string, target: BarisBahan[]): Promise<void> {
  const ada = await pemakaianKegiatan(tkx, kegiatan_id);
  const dipakai = new Set<string>();
  for (const t of target) {
    const sama = ada.filter((r) => r.bahan_id === t.bahan_id);
    if (!sama.length) {
      await A.buat(tkx, TINDAKAN, pemakaian_bahan, { kegiatan_id, bahan_id: t.bahan_id, jumlah: t.jumlah });
      continue;
    }
    const [pertama] = sama;
    dipakai.add(pertama.id);
    if (pertama.jumlah !== t.jumlah) await A.ubah(tkx, TINDAKAN, pemakaian_bahan, pertama.id, { jumlah: t.jumlah });
  }
  for (const r of ada) if (!dipakai.has(r.id)) await A.hapus(tkx, TINDAKAN, pemakaian_bahan, r.id);
}

export const PESAN_RUJUKAN_TIDAK_DIDUKUNG = "Kebun ini tidak memakai kaitan jadwal. Catat tanpa kaitan jadwal.";

/**
 * Nilai `rujukan_modul` yang ditulis (rancangan Tahap 6 D-27, §3.4; kritik BB-9), diputuskan di dalam transaksi tulis
 * terhadap nilai tersimpan `lama`:
 * - `kirim` undefined (kunci tidak dikirim) → undefined: kolom tidak disentuh;
 * - null → null (dilepas), tanpa pemeriksaan;
 * - sama dengan yang tersimpan → undefined: tidak diperiksa ulang (kaitan lama yang barisnya sudah dihapus atau musimnya
 *   ditutup tetap tersimpan dan diabaikan mesin);
 * - selain itu → kait modul `rujukanKegiatan.periksa` (GalatRujukanModul bila baris tidak ada, kebun lain, terkunci, atau
 *   lahan tidak ikut). Catat baru menangkapnya dan menyimpan tanpa kaitan (W-RUJUKAN-LEPAS); Ubah menolak.
 */
async function rujukanTulis(
  tkx: A.Konteks,
  kirim: string | null | undefined,
  lama: string | null,
  isian: { unit_id: string | null; tanggal: Tanggal },
): Promise<string | null | undefined> {
  if (kirim === undefined || kirim === lama) return undefined;
  if (kirim === null) return null;
  const kait = ambilModul(tkx.usaha.modul)?.layar?.rujukanKegiatan;
  if (!kait) throw new A.GalatData(PESAN_RUJUKAN_TIDAK_DIDUKUNG);
  return kait.periksa(tkx, kirim, isian);
}

/** Nilai kolom kegiatan dari isian (whitelist §3.3: tanpa dibuat_oleh, tanpa kolom sistem). */
function nilaiKegiatan(d: IsianKegiatan, atribut: string | null | undefined, rujukan?: string | null) {
  return {
    ...(rujukan === undefined ? {} : { rujukan_modul: rujukan }),
    tanggal: d.tanggal,
    unit_id: d.unit_id,
    jenis_kegiatan_id: d.jenis_kegiatan_id,
    uraian: d.uraian,
    jumlah_pekerja: d.jumlah_pekerja,
    pekerja_harian: d.pekerja_harian,
    porsi_hok: d.porsi_hok,
    status: d.status,
    kondisi: d.kondisi,
    ...(atribut === undefined ? {} : { atribut }),
  };
}

function wajibTidakTerkunci(g: { tanggal: Tanggal; unit_id: string | null }, ctx: KonteksKunci) {
  const alasan = alasanTerkunci("kegiatan", { tanggal: g.tanggal, unit_id: g.unit_id }, ctx);
  if (alasan) throw new A.GalatData(alasan);
}

// ---------------------------------------------------------------------------
// Perintah
// ---------------------------------------------------------------------------

/**
 * Catat kegiatan baru (alur S2). `isian` = objek dari uraiFormData (lihat skema.ts); `id` diabaikan.
 * Peringatan: W-TGL, W-STOK, W-HARIAN-0, W-BAHAN-GANDA, W-BAHAN-KOSONG, W-PORSI, W-RUJUKAN-LEPAS. Tawaran upah bila selesai dengan
 * pekerja harian.
 */
export async function catatKegiatan(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const d = urai(SkemaKegiatan, isian);
  A.wajibBoleh(kx, TINDAKAN);
  const lalu = await kirimanLalu(kx, opsi, JENIS_KIRIM_KEGIATAN.simpan);
  if (lalu) return hasilUlang(lalu, tawaranUpah(d, lalu.kegiatan));

  const { bahan: bhn, ganda } = gabungBahan(d.bahan);
  const { namaBahan, atribut } = await periksaRujukanKegiatan(kx, { ...d, bahan: bhn }, { kegiatan: null, bahanLama: new Set() });
  wajibTidakTerkunci({ tanggal: d.tanggal, unit_id: d.unit_id ?? null }, await muatKonteksKunci(kx));
  const stok = await bahanPeringatanStok(kx, { status: d.status, bahan: bhn }, opsi);

  let rujukanLepas = false;
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_KEGIATAN.simpan, async (tkx) => {
    // Kaitan jadwal yang sudah tidak berlaku (baris dihapus atau disusun ulang, musim ditutup, lahan tidak ikut) tidak
    // menolak catatan baru, termasuk draf luring yang dikirim belakangan: disimpan tanpa kaitan + W-RUJUKAN-LEPAS.
    rujukanLepas = false;
    let rujukan: string | null | undefined;
    try {
      rujukan = await rujukanTulis(tkx, d.rujukan_modul, null, { unit_id: d.unit_id ?? null, tanggal: d.tanggal });
    } catch (e) {
      if (!(e instanceof A.GalatRujukanModul)) throw e;
      rujukan = null;
      rujukanLepas = true;
    }
    const k = await A.buat(tkx, TINDAKAN, kegiatan, nilaiKegiatan(d, atribut, rujukan));
    for (const b of bhn) await A.buat(tkx, TINDAKAN, pemakaian_bahan, { kegiatan_id: k.id, bahan_id: b.bahan_id, jumlah: b.jumlah });
    await lampirkanFoto(tkx, TINDAKAN, { jenis: "kegiatan", id: k.id }, d.foto);
    return { kegiatan: k.id };
  });
  const tawaran = tawaranUpah(d, hasil.kegiatan);
  if (ulang) return hasilUlang(hasil, tawaran);
  return {
    id: hasil.kegiatan,
    ids: hasil,
    ulang: false,
    peringatan: [
      ...peringatanKegiatan({ ...d, bahan: bhn }, { hariIni: opsi.hariIni, ganda, namaBahan, stok }),
      ...(rujukanLepas ? peringatanRujukanLepas() : []),
    ],
    ...(tawaran ? { tawaran } : {}),
  };
}

/**
 * Inti perubahan kegiatan (ubahKegiatan dan tandaiSelesai). `bentuk` menyusun isian akhir dari baris lama.
 */
async function ubahInti(
  kx: A.Konteks,
  id: string,
  bentuk: (lama: BarisKegiatan, pakaiLama: BarisPemakaianBahan[]) => IsianKegiatan,
  opsi: OpsiCatat,
  jenis: string,
  pilihan: { atributTetap?: boolean; hanyaRencana?: boolean; rujukan?: string | null } = {},
): Promise<HasilCatat> {
  const lama = await A.ambil(kx, kegiatan, id);
  if (!lama) throw new A.TidakDitemukan("Catatan kegiatan tidak ditemukan.");
  const pakaiLama = await pemakaianKegiatan(kx, id);
  const d = bentuk(lama, pakaiLama);
  const ctx = await muatKonteksKunci(kx);
  const syarat = syaratEntri<BarisKegiatan>(kx, "kegiatan", ctx);
  syarat(lama, { tanggal: d.tanggal, unit_id: d.unit_id ?? null }); // entri sendiri + kunci musim baris lama dan tanggal baru, sebelum apa pun

  const { bahan: bhn, ganda } = gabungBahan(d.bahan);
  const { namaBahan, atribut } = await periksaRujukanKegiatan(
    kx,
    { ...d, bahan: bhn },
    { kegiatan: lama, bahanLama: new Set(pakaiLama.map((p) => p.bahan_id)) },
    pilihan,
  );
  for (const lid of d.hapus_foto) {
    const l = await A.ambil(kx, lampiran, lid);
    if (!l || l.pemilik_jenis !== "kegiatan" || l.pemilik_id !== id) throw new A.GalatData("Foto lama tidak ditemukan pada catatan ini.");
  }
  const stok = await bahanPeringatanStok(kx, { status: d.status, bahan: bhn }, opsi);

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, jenis, async (tkx) => {
    // Status dibaca ulang di dalam transaksi: dua kiriman berbeda kunci yang bersamaan (misalnya Pemodal dan Pengelola
    // menandai selesai rencana yang sama) tidak boleh sama-sama lolos dan sama-sama menawarkan upah.
    const kini = await A.ambil(tkx, kegiatan, id);
    if (!kini) throw new A.TidakDitemukan("Catatan kegiatan tidak ditemukan.");
    if (pilihan.hanyaRencana && kini.status === "selesai") throw new A.GalatData(PESAN_SUDAH_SELESAI);
    const rujukan = await rujukanTulis(tkx, pilihan.rujukan, kini.rujukan_modul ?? null, { unit_id: d.unit_id ?? null, tanggal: d.tanggal });
    await A.ubah(tkx, TINDAKAN, kegiatan, id, nilaiKegiatan(d, atribut, rujukan), { syarat: syaratEntri<BarisKegiatan>(tkx, "kegiatan", ctx) });
    await samakanPemakaian(tkx, id, bhn);
    for (const lid of d.hapus_foto) await A.hapus(tkx, TINDAKAN, lampiran, lid);
    await lampirkanFoto(tkx, TINDAKAN, { jenis: "kegiatan", id }, d.foto);
    return { kegiatan: id, upah: kini.status !== "selesai" && tawaranUpah(d, id) ? "1" : "" };
  });
  if (ulang) return hasilUlang(hasil);
  const { ids, upah } = pisahHasil(hasil);
  const tawaran = upah ? tawaranUpah(d, id) : undefined;
  return {
    id,
    ids,
    ulang: false,
    peringatan: peringatanKegiatan({ ...d, bahan: bhn }, { hariIni: opsi.hariIni, ganda, namaBahan, stok, kegiatanLamaId: id }),
    ...(tawaran ? { tawaran } : {}),
  };
}

/**
 * Ubah kegiatan (alur S2, formulir yang sama). `isian.id` wajib. Daftar bahan dan atribut yang dikirim adalah keadaan
 * lengkap (kosong = tidak ada). Foto baru ditambahkan; `hapus_foto` menghapus lunak foto lama catatan ini.
 * Hanya entri sendiri (kecuali ubah_entri_orang_lain) dan tidak pada musim yang ditutup (tanggal lama maupun baru).
 * Tawaran upah hanya bila kegiatan berubah dari rencana menjadi selesai.
 */
export async function ubahKegiatan(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const d = urai(SkemaKegiatan, isian);
  if (!d.id) throw new A.GalatData("Pilih kegiatan yang diubah.");
  A.wajibBoleh(kx, TINDAKAN);
  const lalu = await kirimanLalu(kx, opsi, JENIS_KIRIM_KEGIATAN.simpan);
  if (lalu) return hasilUlang(lalu);
  // Kaitan jadwal hanya berubah bila formulir mengirim kuncinya (D-27): Ubah biasa tidak membawanya.
  return ubahInti(kx, d.id, () => d, opsi, JENIS_KIRIM_KEGIATAN.simpan, { rujukan: rujukanDikirim(isian) ? d.rujukan_modul : undefined });
}

/** Satu pintu untuk Server Action formulir kegiatan (§3.2 "Edits share the create action"): ada `id` → ubah. */
export async function simpanKegiatan(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const id = (isian as { id?: unknown } | null)?.id;
  return typeof id === "string" && id.trim() !== "" ? ubahKegiatan(kx, isian, opsi) : catatKegiatan(kx, isian, opsi);
}

/**
 * Tandai selesai sebuah rencana (alur S7). Isian kosong memakai nilai rencana (lihat SkemaTandaiSelesai); tanggal
 * bawaan = tanggal rencana bila ≤ hari ini, selain itu hari ini. Atribut tidak berubah. Kegiatan yang sudah selesai
 * ditolak, juga bila kiriman lain menandainya selesai lebih dulu (diperiksa ulang di dalam transaksi). Aturan entri
 * sendiri dan kunci musim berlaku. Peringatan dan tawaran upah sama dengan Catat kegiatan; kiriman ulang dengan kunci
 * yang sama membawa tawaran upah yang sama.
 */
export async function tandaiSelesai(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const s = urai(SkemaTandaiSelesai, isian);
  A.wajibBoleh(kx, TINDAKAN);
  const lalu = await kirimanLalu(kx, opsi, JENIS_KIRIM_KEGIATAN.selesai);
  if (lalu) return hasilUlang(lalu);
  return ubahInti(
    kx,
    s.id,
    (lama, pakaiLama) => {
      if (lama.status === "selesai") throw new A.GalatData(PESAN_SUDAH_SELESAI);
      const bahanAkhir = s.tanpa_bahan ? [] : (s.bahan ?? pakaiLama.map((p) => ({ bahan_id: p.bahan_id, jumlah: p.jumlah })));
      return {
        id: lama.id,
        tanggal: s.tanggal ?? (lama.tanggal <= opsi.hariIni ? lama.tanggal : opsi.hariIni),
        unit_id: lama.unit_id,
        jenis_kegiatan_id: lama.jenis_kegiatan_id,
        uraian: lama.uraian,
        jumlah_pekerja: s.jumlah_pekerja ?? lama.jumlah_pekerja,
        pekerja_harian: s.pekerja_harian ?? lama.pekerja_harian,
        porsi_hok: s.porsi_hok ?? lama.porsi_hok,
        status: "selesai",
        kondisi: lama.kondisi,
        atribut: {},
        bahan: bahanAkhir,
        foto: s.foto,
        hapus_foto: [],
        // Tidak dipakai: Tandai selesai tidak mengirim `pilihan.rujukan`, jadi kaitan tersimpan tetap (D-27).
        rujukan_modul: null,
      };
    },
    opsi,
    JENIS_KIRIM_KEGIATAN.selesai,
    { atributTetap: true, hanyaRencana: true },
  );
}

/**
 * Hapus kegiatan (C4): dalam satu transaksi, pemakaian bahan, lalu foto (hapus lunak; berkas tetap), lalu
 * kegiatannya. Hanya entri sendiri (kecuali ubah_entri_orang_lain) dan tidak pada musim yang ditutup.
 * `isian` = { id }.
 */
export async function hapusKegiatan(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const { id } = urai(SkemaHapusKegiatan, isian);
  A.wajibBoleh(kx, TINDAKAN);
  const lalu = await kirimanLalu(kx, opsi, JENIS_KIRIM_KEGIATAN.hapus);
  if (lalu) return hasilUlang(lalu);
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_KEGIATAN.hapus, async (tkx) => {
    const lama = await A.ambil(tkx, kegiatan, id);
    if (!lama) throw new A.TidakDitemukan("Catatan kegiatan tidak ditemukan.");
    const syarat = syaratEntri<BarisKegiatan>(tkx, "kegiatan", await muatKonteksKunci(tkx));
    syarat(lama);
    for (const p of await pemakaianKegiatan(tkx, id)) await A.hapus(tkx, TINDAKAN, pemakaian_bahan, p.id);
    await hapusLampiranPemilik(tkx, TINDAKAN, { jenis: "kegiatan", id });
    await A.hapus(tkx, TINDAKAN, kegiatan, id, { syarat });
    return { kegiatan: id };
  });
  return { id: hasil.kegiatan, ids: hasil, ulang, peringatan: [] };
}

/** Foto hidup sebuah kegiatan (untuk formulir ubah; penyajian berkas tetap lewat A.lampiranTerlihat). */
export async function fotoKegiatan(kx: A.Konteks, kegiatan_id: string) {
  return A.daftar(kx, lampiran, {
    saring: and(eq(lampiran.pemilik_jenis, "kegiatan"), eq(lampiran.pemilik_id, kegiatan_id)),
    urut: [lampiran.dibuat_pada],
  });
}
