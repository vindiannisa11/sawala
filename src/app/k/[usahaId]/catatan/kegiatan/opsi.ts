/**
 * Pemuat pilihan formulir Catat kegiatan (rancangan Tahap 2 §4 "Form option loaders", §6.0; alur S2, C7, C8).
 *
 * Hasil hitung (`data`, `inti`, `modul`) TIDAK pernah dikirim ke komponen klien. Berkas ini memotongnya menjadi DTO kecil
 * dengan daftar kolom tetap (diuji di uji/tampil/kegiatan-form.test.ts):
 * - daftar aktif saja (lahan, jenis kegiatan, bahan, satuan, pilihan atribut modul); baris nonaktif hanya muncul bila
 *   catatan yang sedang diubah memegangnya, dengan label "(nonaktif)";
 * - sisa stok per bahan (ST-3) dan statusnya (ST-4): selalu terlihat oleh Pengelola (RANCANGAN §3.3);
 * - tanggal tanam per lahan dari kait modul (umur tanaman langsung di formulir) dan istilah umurnya dari modul;
 * - saran uraian: kegiatan selalu terlihat semua peran, jadi tidak perlu saringan visibilitas.
 * Tidak ada transaksi, harga, atau penerima di sini.
 *
 * Tanpa `server-only` agar bisa diuji vitest (K-8); halaman yang memanggilnya.
 */
import { eq, inArray } from "drizzle-orm";
import * as A from "@/inti/akses";
import { unit, jenis_kegiatan, bahan, satuan, pilihan, kegiatan, pemakaian_bahan } from "@/inti/skema";
import { ambilModul } from "@/inti/kontrak/modul";
import { label } from "@/inti/hitung/label";
import { uraiAtribut, fotoKegiatan, type BarisKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { bolehUbahEntri, PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import { alasanTerkunci, type KonteksKunci } from "@/inti/catat/bersama/kunci-musim";

/** Butir pilihan sederhana. `nonaktif`: baris nonaktif yang dipegang catatan lama (tetap bisa dipilih ulang). */
export type ButirOpsi = { id: string; nama: string; nonaktif: boolean };
export type ButirLahan = ButirOpsi & { kode: string };
export type ButirBahan = ButirOpsi & { satuan: string | null; sisa: number | null; status: string | null };
export type GrupAtribut = { kunci: string; label: string; daftar: string; pilihan: ButirOpsi[] };

/** DTO pilihan formulir; kolom tetap (allowlist). */
export type OpsiKegiatan = {
  hariIni: string;
  lahan: ButirLahan[];
  jenis: ButirOpsi[];
  bahan: ButirBahan[];
  /** Satuan aktif, untuk Tambah bahan baru (satuan pakai wajib). */
  satuan: ButirOpsi[];
  atribut: GrupAtribut[];
  /** Istilah umur tanaman dari modul (mis. HST), atau null bila modul tidak punya. */
  umur: { singkat: string; belumDiketahui: string } | null;
  /** unit_id → tanggal tanam musim berjalan. */
  tanam: Record<string, string>;
  /** Saran uraian umum untuk datalist (terbaru dulu). */
  saranUraian: string[];
  /** jenis_kegiatan_id → paling banyak 5 uraian terbaru jenis itu (alur S2). */
  saranPerJenis: Record<string, string[]>;
  /** Lahan terakhir yang dipakai akun ini (bawaan catatan baru), atau null. */
  lahanTerakhir: string | null;
  /** Tombol "Tambah baru" (tambah_daftar_lapangan). */
  bolehTambah: boolean;
};

/** Kolom DTO, urut sesuai jenis di atas (dipakai uji allowlist). */
export const KOLOM_OPSI_KEGIATAN = [
  "hariIni",
  "lahan",
  "jenis",
  "bahan",
  "satuan",
  "atribut",
  "umur",
  "tanam",
  "saranUraian",
  "saranPerJenis",
  "lahanTerakhir",
  "bolehTambah",
] as const satisfies readonly (keyof OpsiKegiatan)[];

/** Isian awal formulir ubah (bentuk polos, tanpa kolom sistem selain `versi`). */
export type AwalKegiatan = {
  id: string;
  /** diubah_pada: formulir dipasang ulang bila catatan berubah di server. */
  versi: string;
  tanggal: string;
  unit_id: string | null;
  jenis_kegiatan_id: string | null;
  uraian: string | null;
  jumlah_pekerja: number | null;
  pekerja_harian: boolean;
  porsi_hok: number | null;
  status: "selesai" | "rencana";
  kondisi: string | null;
  atribut: Record<string, string>;
  bahan: { bahan_id: string; jumlah: number | null }[];
  /** Pemakaian lama per bahan bila catatan lama selesai (ditambahkan kembali ke sisa yang ditampilkan). */
  pakaiLama: Record<string, number>;
  foto: { id: string }[];
};

export const KOLOM_AWAL_KEGIATAN = [
  "id",
  "versi",
  "tanggal",
  "unit_id",
  "jenis_kegiatan_id",
  "uraian",
  "jumlah_pekerja",
  "pekerja_harian",
  "porsi_hok",
  "status",
  "kondisi",
  "atribut",
  "bahan",
  "pakaiLama",
  "foto",
] as const satisfies readonly (keyof AwalKegiatan)[];

/**
 * Isian awal catatan BARU dari satu entri jadwal (rancangan Tahap 5 D-17; kritik ux W-8, bocor S-4). Dibentuk server
 * dari `isianDariJadwal` (kueri tidak dipercaya; jumlah dari TL-6), lalu disaring ke pilihan formulir ini.
 */
export type IsianAwalKegiatan = {
  unit_id: string;
  tanggal: string;
  status: "selesai" | "rencana";
  uraian: string;
  bahan: { bahan_id: string; jumlah: number | null }[];
  /** Jenis kegiatan terpilih otomatis (temuan walkthrough S-6), atau null bila tidak ada padanan yang pasti. */
  jenis_kegiatan_id: string | null;
  /**
   * Id baris jadwal asal (rancangan Tahap 6 D-27), dikirim formulir sebagai `rujukan_modul` agar catatan menaut ke baris
   * itu. null/tidak ada bila isian tidak membawa baris. Server memeriksa ulang (Modul.layar.rujukanKegiatan).
   */
  rujukan_modul?: string | null;
};

const kunciNama = (s: string) => s.trim().toLocaleLowerCase("id");

/**
 * Jenis kegiatan untuk isian dari jadwal (temuan walkthrough S-6). Timeline tidak punya kolom jenis kegiatan, jadi
 * satu-satunya pemetaan dari data adalah nama jenis kerja baris itu yang sama persis (huruf besar/kecil dan spasi tepi
 * diabaikan) dengan nama TEPAT SATU jenis kegiatan aktif. Tanpa padanan, atau lebih dari satu → null (tidak menebak).
 */
export function jenisDariJadwal(jenisKerja: string | null | undefined, jenis: readonly ButirOpsi[]): string | null {
  if (!jenisKerja || !jenisKerja.trim()) return null;
  const cocok = jenis.filter((j) => !j.nonaktif && kunciNama(j.nama) === kunciNama(jenisKerja));
  return cocok.length === 1 ? cocok[0].id : null;
}

/**
 * Menyaring isian dari jadwal ke pilihan aktif formulir: lahan harus ada dan aktif (selain itu null, diam-diam);
 * bahan yang tidak ada atau nonaktif dibuang; jenis kegiatan dipilih hanya lewat `jenisDariJadwal`. Fungsi murni.
 */
export function saringIsianJadwal(
  isian: {
    unit_id: string;
    tanggal: string;
    status: "selesai" | "rencana";
    uraian: string;
    bahan: { bahan_id: string; jumlah: number | null }[];
    jenis_kerja?: string | null;
    rujukan_modul?: string | null;
  } | null,
  opsi: Pick<OpsiKegiatan, "lahan" | "bahan"> & Partial<Pick<OpsiKegiatan, "jenis">>,
): IsianAwalKegiatan | null {
  if (!isian) return null;
  if (!opsi.lahan.some((l) => l.id === isian.unit_id && !l.nonaktif)) return null;
  const bahan = new Set(opsi.bahan.filter((b) => !b.nonaktif).map((b) => b.id));
  return {
    unit_id: isian.unit_id,
    tanggal: isian.tanggal,
    status: isian.status,
    uraian: isian.uraian,
    bahan: isian.bahan.filter((b) => bahan.has(b.bahan_id)).map((b) => ({ bahan_id: b.bahan_id, jumlah: b.jumlah })),
    jenis_kegiatan_id: jenisDariJadwal(isian.jenis_kerja, opsi.jenis ?? []),
    rujukan_modul: isian.rujukan_modul ?? null,
  };
}

const MAKS_SARAN_PER_JENIS = 5;

/** Bahan masukan dari hasil hitung yang dipakai di sini (bukan seluruh hasil). */
export type MasukanHitung = Pick<A.HasilHitungUsaha, "data" | "inti" | "modul">;

/** Baris daftar dengan kolom aktif: aktif, atau dipegang catatan lama. */
function saring<T extends { id: string; aktif: boolean }>(baris: T[], dipegang: Set<string>): T[] {
  return baris.filter((b) => b.aktif || dipegang.has(b.id));
}

/**
 * Pilihan formulir untuk konteks ini. `lama` (formulir ubah) memasukkan baris nonaktif yang dipegang catatan itu.
 */
export async function muatOpsiKegiatan(
  kx: A.Konteks,
  hasil: MasukanHitung,
  hariIni: string,
  lama?: { kegiatan: BarisKegiatan; bahanIds: string[] } | null,
): Promise<OpsiKegiatan> {
  const layar = ambilModul(kx.usaha.modul)?.layar;
  const deklarasi = layar?.atributKegiatan ?? [];
  const atributLama = uraiAtribut(lama?.kegiatan.atribut);
  const dipegang = new Set<string>(
    [lama?.kegiatan.unit_id, lama?.kegiatan.jenis_kegiatan_id, ...(lama?.bahanIds ?? []), ...Object.values(atributLama)].filter(
      (x): x is string => !!x,
    ),
  );
  const daftarAtribut = deklarasi.map((d) => d.daftar);

  const [lahan, jenis, bhn, sat, pil, saranUraian, terakhir] = await Promise.all([
    A.daftar(kx, unit, { urut: [unit.urutan, unit.kode] }),
    A.daftar(kx, jenis_kegiatan, { urut: [jenis_kegiatan.urutan, jenis_kegiatan.nama] }),
    A.daftar(kx, bahan, { urut: [bahan.urutan, bahan.nama] }),
    A.daftar(kx, satuan, { urut: [satuan.urutan, satuan.nama] }),
    daftarAtribut.length
      ? A.daftar(kx, pilihan, { saring: inArray(pilihan.daftar, daftarAtribut), urut: [pilihan.urutan, pilihan.nama] })
      : Promise.resolve([] as (typeof pilihan.$inferSelect)[]),
    A.saranTeks(kx, "kegiatan.uraian", { batas: 20 }),
    lama ? Promise.resolve(null) : A.terakhirDipakai(kx, kegiatan),
  ]);

  const namaSatuan = new Map(sat.map((s) => [s.id, s.nama]));
  const stok = new Map(hasil.inti.stok.bahan.map((s) => [s.bahan_id, s]));
  const lahanAktif = new Set(lahan.filter((l) => l.aktif).map((l) => l.id));

  // Saran uraian per jenis: kegiatan terbaru dulu (tanggal), teks berbeda tanpa beda huruf.
  const saranPerJenis: Record<string, string[]> = {};
  const urutKegiatan = [...hasil.data.kegiatan].sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));
  for (const k of urutKegiatan) {
    const teks = k.uraian?.trim();
    if (!k.jenis_kegiatan_id || !teks) continue;
    const daftar = (saranPerJenis[k.jenis_kegiatan_id] ??= []);
    if (daftar.length >= MAKS_SARAN_PER_JENIS) continue;
    if (!daftar.some((t) => t.toLocaleLowerCase("id-ID") === teks.toLocaleLowerCase("id-ID"))) daftar.push(teks);
  }

  const umurModul = layar?.istilahUmur;
  return {
    hariIni,
    lahan: saring(lahan, dipegang).map((l) => ({ id: l.id, kode: l.kode, nama: l.nama ?? l.kode, nonaktif: !l.aktif })),
    jenis: saring(jenis, dipegang).map((j) => ({ id: j.id, nama: j.nama, nonaktif: !j.aktif })),
    bahan: saring(bhn, dipegang).map((b) => {
      const s = stok.get(b.id);
      return {
        id: b.id,
        nama: b.nama,
        nonaktif: !b.aktif,
        satuan: namaSatuan.get(b.satuan_pakai_id) ?? null,
        sisa: s ? s.sisa : null,
        status: s ? label("status_stok", s.status) : null,
      };
    }),
    satuan: sat.filter((s) => s.aktif).map((s) => ({ id: s.id, nama: s.nama, nonaktif: false })),
    atribut: deklarasi.map((d) => ({
      kunci: d.kunci,
      label: d.label,
      daftar: d.daftar,
      pilihan: saring(
        pil.filter((p) => p.daftar === d.daftar),
        dipegang,
      ).map((p) => ({ id: p.id, nama: p.nama, nonaktif: !p.aktif })),
    })),
    umur: umurModul ? { singkat: umurModul.singkat, belumDiketahui: umurModul.belumDiketahui } : null,
    tanam: layar ? { ...layar.tanggalTanamPerUnit(hasil.modul, hariIni) } : {},
    saranUraian,
    saranPerJenis,
    lahanTerakhir: terakhir?.unit_id && lahanAktif.has(terakhir.unit_id) ? terakhir.unit_id : null,
    bolehTambah: A.bolehKx(kx, "tambah_daftar_lapangan"),
  };
}

/**
 * Alasan catatan hanya bisa dibaca (alur C2, C3): bukan entri sendiri (tanpa `ubah_entri_orang_lain`) atau tanggalnya
 * di musim yang sudah ditutup. null = boleh diubah dan dihapus.
 */
export function alasanBacaSaja(kx: A.Konteks, k: Pick<BarisKegiatan, "dibuat_oleh" | "tanggal"> & { unit_id?: string | null }, ctx: KonteksKunci): string | null {
  if (!A.bolehKx(kx, "catat_kegiatan")) return "Akun ini tidak bisa mengubah catatan kegiatan.";
  return alasanTerkunci("kegiatan", { tanggal: k.tanggal, unit_id: k.unit_id ?? null }, ctx) ?? (bolehUbahEntri(kx, k.dibuat_oleh) ? null : PESAN_BUKAN_MILIK);
}

/** Isian awal formulir ubah dari baris tersimpan. Pemakaian dijumlah per bahan (urutan pertama muncul). */
export async function muatAwalKegiatan(kx: A.Konteks, k: BarisKegiatan): Promise<AwalKegiatan> {
  const [pakai, foto] = await Promise.all([
    A.daftar(kx, pemakaian_bahan, { saring: eq(pemakaian_bahan.kegiatan_id, k.id), urut: [pemakaian_bahan.dibuat_pada] }),
    fotoKegiatan(kx, k.id),
  ]);
  const bahanAwal: { bahan_id: string; jumlah: number | null }[] = [];
  for (const p of pakai) {
    const ada = bahanAwal.find((b) => b.bahan_id === p.bahan_id);
    if (ada) ada.jumlah = ada.jumlah === null && p.jumlah === null ? null : (ada.jumlah ?? 0) + (p.jumlah ?? 0);
    else bahanAwal.push({ bahan_id: p.bahan_id, jumlah: p.jumlah });
  }
  const pakaiLama: Record<string, number> = {};
  if (k.status === "selesai") for (const p of pakai) pakaiLama[p.bahan_id] = (pakaiLama[p.bahan_id] ?? 0) + (p.jumlah ?? 0);
  return {
    id: k.id,
    versi: k.diubah_pada,
    tanggal: k.tanggal,
    unit_id: k.unit_id,
    jenis_kegiatan_id: k.jenis_kegiatan_id,
    uraian: k.uraian,
    jumlah_pekerja: k.jumlah_pekerja,
    pekerja_harian: k.pekerja_harian,
    porsi_hok: k.porsi_hok,
    status: k.status,
    kondisi: k.kondisi,
    atribut: uraiAtribut(k.atribut),
    bahan: bahanAwal,
    pakaiLama,
    foto: foto.map((f) => ({ id: f.id })),
  };
}
