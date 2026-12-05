/**
 * Pratinjau "Susun pos anggaran dari timeline" (rancangan Tahap 5 D-14, §4.2; keputusan kritik cocok S-5, S-6, S-7).
 * Fungsi murni tanpa basis data dan tanpa `node:crypto`: dipakai halaman (lewat `susun-muat.ts`) dan perintah
 * `susunAnggaranDariTimeline` (di dalam transaksi tulis), sehingga keduanya melihat kelompok yang sama. Jenis di berkas
 * ini juga bentuk DTO lembar Susun pos (klien boleh `import type`).
 *
 * Aturan:
 * - Satu pos per bahan yang dipakai timeline musim itu dengan TL-10 > 0 (`kebutuhanPer1000Musim`).
 * - Cara SELALU per lahan untuk lahan yang ikut musim (cocok S-6): kuantitas lahan = bulat-atas(TL-10 × luas ÷ 1.000);
 *   luas kosong = kuantitas belum diketahui. Lahan yang ikut = lahan aktif yang punya baris tanam musim itu; musim
 *   tanpa baris tanam = semua lahan aktif (sama dengan cadangan `ix.unit_ikut` mesin).
 * - Satuan: satuan pakai bahan; bila TL-10 tetap per kemasan (semua baris per kemasan, isi kemasan kosong) satuan pos =
 *   kemasan beli.
 * - Belum bisa disusun: ada baris bahan itu yang dosisnya kosong (cocok S-5), atau campuran kemasan/pakai dengan isi
 *   kemasan kosong (TL-10 null). Pos susun yang sudah ada untuk bahan itu TIDAK diubah.
 * - Pos susun yang ada (asal 'susun', bahan sama, musim sama): Tetap bila cara per lahan, satuan, dan baris per lahan
 *   (himpunan lahan + kuantitas) sama; selain itu Diperbarui. TL-10 hanya tampil di pratinjau (normalkanPos
 *   mengosongkan kebutuhan per 1.000 m² untuk cara per lahan).
 * - Tidak lagi di timeline: pos susun musim ini yang bahannya tidak dipakai lagi (atau bahannya sudah dihapus).
 * - Saran untuk pos baru: sub kategori pembelian bahan itu yang terakhir; harga dari pembelian terakhir DALAM SATUAN
 *   POS (cocok S-7): satuan pakai = jumlah ÷ (kuantitas × isi bila dibeli per kemasan); pos per kemasan hanya dari
 *   pembelian per kemasan; selain itu kosong. Saran tidak ikut sidik (pengguna mengirim harganya sendiri).
 * - Calon tautan: pos isian musim ini (pengguna boleh menautkan satu ke bahan Baru dengan sub kategori yang sama).
 * - Lahan nonaktif tidak pernah disasar; lahan tanpa luas mendapat kuantitas kosong (belum diketahui).
 *
 * Nama bahan, sub kategori, dan satuan di pratinjau adalah data kebun ini.
 */
import type { AnggaranPosHitung, DataHitung, Id, PosTerhitung } from "../../../inti/hitung/jenis";
import { bulatAtas } from "../../../inti/hitung/bantu";
import { kebutuhanPer1000Musim } from "../hitung/jadwal";
import type { DataTanaman } from "../hitung/jenis";
import {
  ALASAN_BAHAN_DIHAPUS,
  ALASAN_TANPA_LAHAN,
  ALASAN_TIDAK_LAGI,
  CATATAN_POS_TETAP,
  alasanDosisKosong,
  alasanIsiKemasan,
  teksLahanSusun,
} from "./teks-timeline";

/** Asal pos dari tabel anggaran_pos (tidak dimuat mesin; dibaca pemanggil lewat `A.daftar`). */
export type MetaPos = { id: Id; asal: "isian" | "susun"; bahan_id: Id | null };

export type KelompokSusun = "baru" | "diperbarui" | "tetap" | "tidak_lagi" | "belum_bisa";
export const URUTAN_KELOMPOK_SUSUN: readonly KelompokSusun[] = ["baru", "diperbarui", "tetap", "tidak_lagi", "belum_bisa"];

export type LahanSusun = { unit_id: Id; kode: string; kuantitas: number | null };

/** Pos yang sudah ada (pos susun bahan itu, atau pos calon tautan). Rupiah: hanya Pemodal (lembar `atur_usaha`). */
export type PosSusunAda = {
  id: Id;
  uraian: string;
  kelompok: string | null;
  sub_kategori_id: Id | null;
  sub_kategori: string | null;
  cara_kuantitas: AnggaranPosHitung["cara_kuantitas"];
  satuan_id: Id | null;
  satuan: string | null;
  harga_satuan: number | null;
  per_lahan: LahanSusun[];
  /** AG-3 mesin; null bila belum diketahui atau mesin tidak diberikan. */
  jumlah: number | null;
};

export type BarisSusun = {
  kelompok: KelompokSusun;
  bahan_id: Id;
  /** Nama bahan (data), atau uraian pos bila bahannya sudah dihapus. */
  bahan: string;
  /** TL-10 (Σ dosis per 1.000 m² musim itu, satuan pos); null bila belum bisa disusun atau tidak lagi di timeline. */
  per_1000: number | null;
  satuan_dosis: "pakai" | "kemasan";
  satuan_id: Id | null;
  satuan: string | null;
  /** Baris per lahan yang akan ditulis (kosong untuk Tidak lagi dan Belum bisa). */
  per_lahan: LahanSusun[];
  /** AG-2 sesudah: Σ kuantitas; null bila ada lahan tanpa luas. */
  kuantitas_total: number | null;
  /** Pos susun yang sudah ada untuk bahan ini, atau null (Baru). */
  pos: PosSusunAda | null;
  /** Saran isian pos Baru. Harga dalam satuan pos (cocok S-7). */
  saran: { sub_kategori_id: Id | null; harga_satuan: number | null; uraian: string; kelompok: string | null };
  /** AG-3 sebelum (pos yang ada) dan sesudah (harga pos lama, atau saran untuk Baru); null = belum diketahui. */
  jumlah_sebelum: number | null;
  jumlah_sesudah: number | null;
  /** Kalimat untuk Belum bisa disusun / Tidak lagi di timeline. */
  alasan: string | null;
  /**
   * Calon tautan (hanya Baru): pos isian musim ini dengan sub kategori saran dan satuan yang sama dengan satuan pos
   * bahan ini; tanpa saran sub, semua pos isian bersub kategori dengan satuan itu (lembar menyaring lagi menurut sub yang
   * dipilih; perintah memeriksa kesamaan sub dan satuan). Tautan memakai harga pos lama (atau harga isian bila kosong).
   */
  kandidat_tautkan: Id[];
};

export type PratinjauSusun = {
  siklus_id: Id;
  musim: string;
  kosong: null | "tanpa_musim" | "persiapan" | "terkunci";
  /** Lahan sasaran per lahan (urutan lahan), dan apakah itu cadangan "semua lahan aktif". */
  lahan: { unit_id: Id; kode: string; luas_m2: number | null }[];
  semua_lahan_aktif: boolean;
  teks_lahan: string;
  baris: BarisSusun[];
  /** Pos isian musim ini (calon tautan). */
  pos_isian: PosSusunAda[];
  total: { sebelum: number; sesudah: number; selisih: number; belum_diketahui_sesudah: number };
};

export type MasukanSusun = {
  data: Pick<
    DataHitung,
    "siklus" | "unit" | "bahan" | "satuan" | "kategori" | "sub_kategori" | "transaksi" | "anggaran_pos" | "anggaran_pos_unit" | "tutup_buku"
  >;
  data_modul: Pick<DataTanaman, "timeline" | "tanam"> | null;
  meta_pos: readonly MetaPos[];
  /** Hasil AG mesin (hanya untuk angka "sebelum"); boleh kosong di perintah. */
  anggaran?: { pos: readonly Pick<PosTerhitung, "pos_id" | "jumlah">[] } | null;
};

function samaBarisLahan(a: readonly LahanSusun[], b: readonly LahanSusun[]): boolean {
  if (a.length !== b.length) return false;
  const peta = new Map(a.map((x) => [x.unit_id, x.kuantitas]));
  return b.every((x) => peta.has(x.unit_id) && peta.get(x.unit_id) === x.kuantitas);
}

function jumlahKuantitas(xs: readonly LahanSusun[]): number | null {
  let n = 0;
  for (const x of xs) {
    if (x.kuantitas == null) return null;
    n += x.kuantitas;
  }
  return n;
}

function kali(q: number | null, h: number | null): number | null {
  return q == null || h == null ? null : q * h;
}

export function pratinjauSusun(m: MasukanSusun, siklus_id: Id): PratinjauSusun {
  const { data } = m;
  const s = data.siklus.find((x) => x.id === siklus_id);
  const kosongHasil = (kosong: PratinjauSusun["kosong"], musim = ""): PratinjauSusun => ({
    siklus_id,
    musim,
    kosong,
    lahan: [],
    semua_lahan_aktif: false,
    teks_lahan: "",
    baris: [],
    pos_isian: [],
    total: { sebelum: 0, sesudah: 0, selisih: 0, belum_diketahui_sesudah: 0 },
  });
  if (!s) return kosongHasil("tanpa_musim");
  if (s.jenis === "persiapan") return kosongHasil("persiapan", s.nama);
  if (s.status === "ditutup" || data.tutup_buku.some((t) => t.siklus_id === s.id)) return kosongHasil("terkunci", s.nama);

  const timeline = (m.data_modul?.timeline ?? []).filter((t) => t.siklus_id === siklus_id);
  const tanam = (m.data_modul?.tanam ?? []).filter((t) => t.siklus_id === siklus_id);

  // Lahan sasaran: aktif ∩ ikut; tanpa baris tanam = semua lahan aktif (cadangan mesin).
  const ikut = new Set(tanam.map((t) => t.unit_id));
  const aktif = data.unit.filter((u) => u.aktif);
  const semua_lahan_aktif = ikut.size === 0;
  const lahan = aktif.filter((u) => semua_lahan_aktif || ikut.has(u.id)).map((u) => ({ unit_id: u.id, kode: u.kode, luas_m2: u.ukuran }));

  const satuanNama = new Map(data.satuan.map((x) => [x.id, x.nama]));
  const subMenurutId = new Map(data.sub_kategori.map((x) => [x.id, x]));
  const katMenurutId = new Map(data.kategori.map((x) => [x.id, x]));
  const kodeLahan = new Map(data.unit.map((u) => [u.id, u.kode]));
  const meta = new Map(m.meta_pos.map((x) => [x.id, x]));
  const jumlahMesin = new Map((m.anggaran?.pos ?? []).map((p) => [p.pos_id, p.jumlah]));
  const barisUnit = new Map<Id, LahanSusun[]>();
  for (const r of data.anggaran_pos_unit) {
    const xs = barisUnit.get(r.pos_id) ?? [];
    xs.push({ unit_id: r.unit_id, kode: kodeLahan.get(r.unit_id) ?? "?", kuantitas: r.kuantitas });
    barisUnit.set(r.pos_id, xs);
  }

  const posAda = (p: AnggaranPosHitung): PosSusunAda => {
    const sub = p.sub_kategori_id ? subMenurutId.get(p.sub_kategori_id) : undefined;
    return {
      id: p.id,
      uraian: p.uraian,
      kelompok: p.kelompok,
      sub_kategori_id: p.sub_kategori_id,
      sub_kategori: sub?.nama ?? null,
      cara_kuantitas: p.cara_kuantitas,
      satuan_id: p.satuan_id,
      satuan: p.satuan_id ? (satuanNama.get(p.satuan_id) ?? null) : null,
      harga_satuan: p.harga_satuan,
      per_lahan: barisUnit.get(p.id) ?? [],
      jumlah: jumlahMesin.get(p.id) ?? null,
    };
  };

  // Pos musim ini menurut asal.
  const posMusim = data.anggaran_pos.filter((p) => p.siklus_id === siklus_id);
  const posSusun = new Map<Id, AnggaranPosHitung>();
  const pos_isian: PosSusunAda[] = [];
  for (const p of posMusim) {
    const mt = meta.get(p.id);
    if (mt?.asal === "susun" && mt.bahan_id) {
      if (!posSusun.has(mt.bahan_id)) posSusun.set(mt.bahan_id, p);
    } else pos_isian.push(posAda(p));
  }

  // Saran dari pembelian terakhir bahan itu (urutan tanggal, lalu no bukti; yang terakhir menang).
  const beliTerakhir = new Map<Id, DataHitung["transaksi"][number]>();
  const subTerakhir = new Map<Id, Id>();
  const urutBeli = [...data.transaksi]
    .filter((t) => t.bahan_id != null)
    .sort((a, b) => (a.tanggal === b.tanggal ? (a.no_bukti < b.no_bukti ? -1 : a.no_bukti > b.no_bukti ? 1 : 0) : a.tanggal < b.tanggal ? -1 : 1));
  for (const t of urutBeli) {
    const nilai = t.jumlah ?? (t.kuantitas != null && t.harga_satuan != null ? t.kuantitas * t.harga_satuan : null);
    if (t.kuantitas != null && t.kuantitas > 0 && nilai != null) beliTerakhir.set(t.bahan_id!, t);
    if (t.sub_kategori_id) subTerakhir.set(t.bahan_id!, t.sub_kategori_id);
  }
  const subAktif = (id: Id | undefined): Id | null => {
    if (!id) return null;
    const sub = subMenurutId.get(id);
    const kat = sub ? katMenurutId.get(sub.kategori_id) : undefined;
    return sub && sub.aktif && kat?.aktif !== false ? id : null;
  };

  const baris: BarisSusun[] = [];
  const dipakai = new Set<Id>();
  for (const b of data.bahan) {
    if (!timeline.some((t) => t.bahan_id === b.id)) continue;
    const k = kebutuhanPer1000Musim({ timeline }, b, siklus_id);
    const ada = posSusun.get(b.id) ?? null;
    const pos = ada ? posAda(ada) : null;
    const satuan_id = k.satuan === "kemasan" ? b.kemasan_beli_id : b.satuan_pakai_id;
    const subSaran = subAktif(subTerakhir.get(b.id));
    const sub = subSaran ? subMenurutId.get(subSaran) : undefined;
    const saranDasar = { sub_kategori_id: subSaran, harga_satuan: null as number | null, uraian: b.nama, kelompok: sub ? (katMenurutId.get(sub.kategori_id)?.nama ?? null) : null };

    let alasan: string | null = null;
    if (k.belum_diketahui) alasan = alasanDosisKosong(b.nama);
    else if (k.per_1000 == null) alasan = alasanIsiKemasan(b.nama);
    else if (lahan.length === 0 && k.per_1000 > 0) alasan = ALASAN_TANPA_LAHAN;
    if (alasan) {
      if (ada) dipakai.add(b.id);
      baris.push({
        kelompok: "belum_bisa",
        bahan_id: b.id,
        bahan: b.nama,
        per_1000: null,
        satuan_dosis: k.satuan,
        satuan_id,
        satuan: satuan_id ? (satuanNama.get(satuan_id) ?? null) : null,
        per_lahan: [],
        kuantitas_total: null,
        pos,
        saran: saranDasar,
        jumlah_sebelum: pos ? pos.jumlah : null,
        jumlah_sesudah: pos ? pos.jumlah : null,
        alasan: pos ? `${alasan} ${CATATAN_POS_TETAP}` : alasan,
        kandidat_tautkan: [],
      });
      continue;
    }
    const per1000 = k.per_1000 ?? 0;
    if (per1000 <= 0) continue; // dosis nol semua = tidak dipakai (pos lama → Tidak lagi di timeline)
    dipakai.add(b.id);

    const per_lahan: LahanSusun[] = lahan.map((u) => ({
      unit_id: u.unit_id,
      kode: u.kode,
      kuantitas: u.luas_m2 == null ? null : bulatAtas((per1000 * u.luas_m2) / 1000),
    }));
    const kuantitas_total = jumlahKuantitas(per_lahan);

    // Saran harga dalam satuan pos (cocok S-7).
    let harga: number | null = null;
    const beli = beliTerakhir.get(b.id);
    if (beli && beli.kuantitas) {
      const nilai = beli.jumlah ?? beli.kuantitas * (beli.harga_satuan ?? 0);
      const perBeli = nilai / beli.kuantitas;
      const beliKemasan = beli.satuan_beli === "kemasan";
      if (k.satuan === "pakai") harga = beliKemasan ? (b.isi_per_kemasan ? perBeli / b.isi_per_kemasan : null) : perBeli;
      else harga = beliKemasan ? perBeli : null;
      if (harga != null) harga = Math.round(harga);
    }
    const saran = { ...saranDasar, harga_satuan: harga };

    let kelompok: KelompokSusun;
    if (!pos) kelompok = "baru";
    else if (pos.cara_kuantitas === "per_unit" && pos.satuan_id === satuan_id && samaBarisLahan(pos.per_lahan, per_lahan)) kelompok = "tetap";
    else kelompok = "diperbarui";

    const hargaSesudah = pos ? pos.harga_satuan : saran.harga_satuan;
    baris.push({
      kelompok,
      bahan_id: b.id,
      bahan: b.nama,
      per_1000: per1000,
      satuan_dosis: k.satuan,
      satuan_id,
      satuan: satuan_id ? (satuanNama.get(satuan_id) ?? null) : null,
      per_lahan,
      kuantitas_total,
      pos,
      saran,
      jumlah_sebelum: pos ? pos.jumlah : 0,
      jumlah_sesudah: kelompok === "tetap" ? pos!.jumlah : kali(kuantitas_total, hargaSesudah),
      alasan: null,
      kandidat_tautkan:
        kelompok === "baru"
          ? pos_isian
              .filter(
                (p) =>
                  p.sub_kategori_id != null &&
                  (saran.sub_kategori_id == null || p.sub_kategori_id === saran.sub_kategori_id) &&
                  // Tautan menulis satuan bahan (TL-10) dengan harga pos lama: hanya pos bersatuan sama (temuan tinjauan).
                  satuan_id != null &&
                  p.satuan_id === satuan_id,
              )
              .map((p) => p.id)
          : [],
    });
  }

  // Pos susun yang bahannya tidak dipakai lagi (urutan pos).
  const namaBahan = new Map(data.bahan.map((b) => [b.id, b.nama]));
  for (const [bahan_id, p] of posSusun) {
    if (dipakai.has(bahan_id)) continue;
    const pos = posAda(p);
    const dikenal = namaBahan.has(bahan_id);
    baris.push({
      kelompok: "tidak_lagi",
      bahan_id,
      bahan: namaBahan.get(bahan_id) ?? p.uraian,
      per_1000: null,
      satuan_dosis: "pakai",
      satuan_id: p.satuan_id,
      satuan: pos.satuan,
      per_lahan: [],
      kuantitas_total: null,
      pos,
      saran: { sub_kategori_id: p.sub_kategori_id, harga_satuan: p.harga_satuan, uraian: p.uraian, kelompok: p.kelompok },
      jumlah_sebelum: pos.jumlah,
      jumlah_sesudah: 0,
      alasan: dikenal ? ALASAN_TIDAK_LAGI : ALASAN_BAHAN_DIHAPUS,
      kandidat_tautkan: [],
    });
  }

  const urut = new Map(URUTAN_KELOMPOK_SUSUN.map((k, i) => [k, i]));
  baris.sort((a, b) => urut.get(a.kelompok)! - urut.get(b.kelompok)!);

  let sebelum = 0;
  let sesudah = 0;
  let belum = 0;
  for (const b of baris) {
    sebelum += b.jumlah_sebelum ?? 0;
    if (b.jumlah_sesudah == null) belum += 1;
    else sesudah += b.jumlah_sesudah;
  }

  return {
    siklus_id,
    musim: s.nama,
    kosong: null,
    lahan,
    semua_lahan_aktif,
    teks_lahan: teksLahanSusun(
      lahan.map((u) => u.kode),
      semua_lahan_aktif,
    ),
    baris,
    pos_isian,
    total: { sebelum, sesudah, selisih: sesudah - sebelum, belum_diketahui_sesudah: belum },
  };
}

/**
 * Isi yang di-sidik: semua yang menentukan tulisan (kelompok, bahan, satuan, baris per lahan, pos yang ada beserta
 * cara/satuan/harga/sub/baris lahannya, dan calon tautan). Saran harga dan sub, nama, serta angka mesin tidak ikut.
 * Teks murni; sha256-nya dihitung `susun-sidik.ts` (server).
 */
export function isiSidikSusun(p: PratinjauSusun): string {
  const lahan = (xs: readonly LahanSusun[]) => xs.map((x) => [x.unit_id, x.kuantitas]);
  const pos = (x: PosSusunAda | null) => (x ? [x.id, x.cara_kuantitas, x.satuan_id, x.harga_satuan, x.sub_kategori_id, lahan(x.per_lahan)] : null);
  return JSON.stringify([
    p.siklus_id,
    p.kosong,
    p.semua_lahan_aktif,
    p.lahan.map((u) => [u.unit_id, u.luas_m2]),
    p.baris.map((b) => [b.kelompok, b.bahan_id, b.satuan_id, b.per_1000, lahan(b.per_lahan), pos(b.pos)]),
    // Satuan dan harga pos isian menentukan tautan (calon dan harga yang ditulis).
    p.pos_isian.map((x) => [x.id, x.sub_kategori_id, x.satuan_id, x.harga_satuan]),
  ]);
}
