/**
 * Pembantu murni layar Timeline (rancangan Tahap 5 §6.2, D-9; keputusan kritik ux W-1, W-2, W-12). Aman untuk klien:
 * hanya jenis DTO dan alat tanggal/angka murni, tidak pernah lapisan akses.
 *
 * - `urutTampil`: urutan tampil D-9 (HST kosong paling akhir, lalu urutan, lalu id). Salinan pembanding perintah
 *   `urutTampil` (`M/catat/timeline.ts`), karena berkas perintah itu memuat lapisan akses dan tidak boleh masuk klien.
 * - `kelompokHst`: kelompok baris ber-HST sama (null satu kelompok) untuk daftar HP dan Naik/Turun (ux W-2).
 * - `urutTampilEfektif` / `kelompokTampil`: urutan dan kelompok TAMPIL menurut HST efektif (baris panen tanpa HST
 *   memakai HST dari perkiraan mulai panen: umur panen atau keluar rambut; temuan walkthrough W-2). Naik/Turun tetap
 *   memakai urutan D-9.
 * - `pratinjauGeser`: HST dan tanggal lama → baru untuk lahan terpilih, batas HST, dan baris yang pindah fase (ux W-1).
 */
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import { tambahHari } from "@/inti/hitung/bantu";
import { formatAngka, uraiRupiah } from "@/inti/angka";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import type { BarisTimelineDto, DtoTimeline, PratinjauSalinDto } from "@/modul/tanaman/tampil/jenis";
import type { BarisSusun, PosSusunAda } from "@/modul/tanaman/catat/susun-pratinjau";

/** Istilah umur modul (`istilahUmur`), diteruskan halaman sebagai prop (tidak tertanam). */
export type LabelUmur = { singkat: string; belum: string };

/** Urutan tampil D-9. */
export function urutTampil<T extends { hst: number | null; urutan: number; id: string }>(xs: readonly T[]): T[] {
  return [...xs].sort((a, b) => {
    if (a.hst == null && b.hst != null) return 1;
    if (a.hst != null && b.hst == null) return -1;
    if (a.hst != null && b.hst != null && a.hst !== b.hst) return a.hst - b.hst;
    if (a.urutan !== b.urutan) return a.urutan - b.urutan;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export type KelompokHst<T> = { hst: number | null; baris: T[] };

/** Baris berurutan tampil → kelompok HST berurutan (HST kosong satu kelompok di akhir). */
export function kelompokHst<T extends { hst: number | null }>(urut: readonly T[]): KelompokHst<T>[] {
  const out: KelompokHst<T>[] = [];
  for (const b of urut) {
    const akhir = out[out.length - 1];
    if (akhir && akhir.hst === b.hst) akhir.baris.push(b);
    else out.push({ hst: b.hst, baris: [b] });
  }
  return out;
}

type BarisEfektif = {
  hst: number | null;
  hst_efektif: number | null;
  hst_dari_umur: boolean;
  hst_dari_rambut?: boolean;
  urutan: number;
  id: string;
};

/**
 * Urutan TAMPIL daftar dan tabel (temuan walkthrough W-2): menurut HST efektif (HST baris, atau HST dari umur panen
 * untuk baris panen tanpa HST); kosong paling akhir; pada HST sama baris ber-HST dulu, lalu urutan, lalu id. Hanya untuk
 * tampilan: posisi Naik/Turun tetap dihitung dari `urutTampil` (D-9, cermin perintah).
 */
export function urutTampilEfektif<T extends BarisEfektif>(xs: readonly T[]): T[] {
  return [...xs].sort((a, b) => {
    const ha = a.hst ?? a.hst_efektif;
    const hb = b.hst ?? b.hst_efektif;
    if (ha == null && hb != null) return 1;
    if (ha != null && hb == null) return -1;
    if (ha != null && hb != null && ha !== hb) return ha - hb;
    const da = a.hst == null ? 1 : 0;
    const db = b.hst == null ? 1 : 0;
    if (da !== db) return da - db;
    if (a.urutan !== b.urutan) return a.urutan - b.urutan;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export type KelompokTampil<T> = { hst: number | null; dari_umur: boolean; dari_rambut: boolean; baris: T[] };

/**
 * Kelompok kepala daftar HP menurut HST efektif (W-2). Baris panen dari umur panen tidak digabung dengan baris ber-HST
 * yang angkanya sama (perintah memperlakukannya sebagai HST kosong), jadi kuncinya (HST, dari umur, dari rambut).
 */
export function kelompokTampil<T extends BarisEfektif>(urut: readonly T[]): KelompokTampil<T>[] {
  const out: KelompokTampil<T>[] = [];
  for (const b of urut) {
    const hst = b.hst ?? b.hst_efektif;
    const dari_umur = b.hst == null && b.hst_dari_umur;
    const dari_rambut = dari_umur && b.hst_dari_rambut === true;
    const akhir = out[out.length - 1];
    if (akhir && akhir.hst === hst && akhir.dari_umur === dari_umur && akhir.dari_rambut === dari_rambut) akhir.baris.push(b);
    else out.push({ hst, dari_umur, dari_rambut, baris: [b] });
  }
  return out;
}

/** Posisi baris di kelompok HST-nya: Naik/Turun hanya bila kelompok ≥ 2 baris, nonaktif di tepi (ux W-2). */
export function posisiDalamKelompok(urut: readonly BarisTimelineDto[], id: Id): { banyak: number; naik: boolean; turun: boolean } {
  const b = urut.find((x) => x.id === id);
  if (!b) return { banyak: 0, naik: false, turun: false };
  const kel = urut.filter((x) => x.hst === b.hst);
  const i = kel.findIndex((x) => x.id === id);
  return { banyak: kel.length, naik: i > 0, turun: i >= 0 && i < kel.length - 1 };
}

const kunciTampil = (b: Pick<BarisTimelineDto, "hst" | "hst_efektif" | "hst_dari_umur">) =>
  b.hst != null ? `h${b.hst}` : b.hst_dari_umur && b.hst_efektif != null ? `u${b.hst_efektif}` : "tanpa";

/**
 * Posisi Naik/Turun untuk layar (W-2): sama dengan `posisiDalamKelompok` (urutan D-9, cermin perintah), tetapi Naik/Turun
 * hanya menyala bila tetangga D-9 yang akan ditukar berada di kelompok TAMPIL yang sama. Baris panen dari umur panen
 * dan baris HST kosong lain sekelompok bagi perintah, tetapi tampil terpisah; menukar keduanya tidak terlihat.
 */
export function posisiTampil(urut: readonly BarisTimelineDto[], id: Id): { banyak: number; naik: boolean; turun: boolean } {
  const b = urut.find((x) => x.id === id);
  if (!b) return { banyak: 0, naik: false, turun: false };
  const kel = urut.filter((x) => x.hst === b.hst);
  const i = kel.findIndex((x) => x.id === id);
  const k = kunciTampil(b);
  const naik = i > 0 && kunciTampil(kel[i - 1]) === k;
  const turun = i >= 0 && i < kel.length - 1 && kunciTampil(kel[i + 1]) === k;
  return { banyak: kel.filter((x) => kunciTampil(x) === k).length, naik, turun };
}

export function angka(n: number | null | undefined, desimal = 2): string {
  return n == null ? "—" : formatAngka(n, desimal);
}

/** Keterangan HST yang diambil dari umur panen (temuan walkthrough W-2). */
export const TEKS_DARI_UMUR_PANEN = "dari umur panen";
/** Keterangan HST yang diambil dari tanggal keluar rambut (temuan tinjauan W-2; sama dengan kartu Lahan PL-5). */
export const TEKS_DARI_KELUAR_RAMBUT = "dari keluar rambut";

/** Keterangan sumber HST efektif baris panen tanpa HST: keluar rambut atau umur panen. */
export const teksAsalHst = (dariRambut: boolean): string => (dariRambut ? TEKS_DARI_KELUAR_RAMBUT : TEKS_DARI_UMUR_PANEN);

/**
 * Label kepala kelompok HP: "{hst} HST, {tgl} ({kode})" (ux W-12), atau istilah "belum diketahui". `dariUmur`
 * (W-2): HST diambil dari perkiraan mulai panen, ditandai ", dari umur panen", atau ", dari keluar rambut" bila
 * `dariRambut` (dengan atau tanpa tanggal lahan terpilih).
 */
export function judulKelompok(
  hst: number | null,
  tanggal: Tanggal | null,
  kode: string | null,
  umur: LabelUmur,
  dariUmur = false,
  dariRambut = false,
): string {
  if (hst == null) return umur.belum;
  const tgl = tanggal ? `, ${tanggalPendek(tanggal)}${kode ? ` (${kode})` : ""}` : "";
  return `${formatAngka(hst, 0)} ${umur.singkat}${tgl}${dariUmur ? `, ${teksAsalHst(dariRambut)}` : ""}`;
}

/** "{bahan} {dosis} {satuan}/1.000 m²", atau cara aplikasi bila dosis kosong (rancangan §6.2). */
export function teksDosis(b: Pick<BarisTimelineDto, "bahan" | "dosis" | "satuan" | "cara_aplikasi">): string | null {
  if (b.bahan && b.dosis != null) return `${b.bahan.nama} ${formatAngka(b.dosis, 3)}${b.satuan ? ` ${b.satuan}` : ""}/1.000 m²`;
  if (b.bahan) return b.cara_aplikasi ? `${b.bahan.nama}, ${b.cara_aplikasi}` : b.bahan.nama;
  return b.cara_aplikasi;
}

/** Ringkasan satu baris di daftar HP. */
export function teksBaris(b: BarisTimelineDto): string {
  const bagian: string[] = [];
  const dosis = teksDosis(b);
  if (dosis) bagian.push(dosis);
  if (b.jenis_kerja) bagian.push(b.jenis_kerja.nama);
  if (b.kebutuhan_seluruh != null) bagian.push(`butuh ${formatAngka(b.kebutuhan_seluruh, 2)}${b.satuan ? ` ${b.satuan}` : ""}`);
  return bagian.join(", ");
}

/** HOK tampil: "{n}", "?" bila patokan kosong, atau null bila belum ada (sel menampilkan `BelumAda`, §9). */
export function teksHok(b: Pick<BarisTimelineDto, "hok_total" | "hok_belum">): string | null {
  if (b.hok_belum) return "?";
  return b.hok_total == null ? null : formatAngka(b.hok_total, 2);
}

// ---------------------------------------------------------------------------
// Geser HST (ux W-1)
// ---------------------------------------------------------------------------

export type BarisGeser = { id: Id; kegiatan: string; hst_lama: number; hst_baru: number; tgl_lama: Tanggal | null; tgl_baru: Tanggal | null };

/** Fase yang memuat HST `h` menurut `hst_mulai` (fase panen dan fase tanpa HST tidak dihitung). */
export function faseUntukHst(fase: DtoTimeline["fase"], h: number): DtoTimeline["fase"][number] | null {
  const berpatokan = fase.filter((f) => !f.tanda_panen && f.hst_mulai != null).sort((a, b) => (a.hst_mulai ?? 0) - (b.hst_mulai ?? 0));
  let hasil: DtoTimeline["fase"][number] | null = null;
  for (const f of berpatokan) if ((f.hst_mulai ?? 0) <= h) hasil = f;
  return hasil;
}

/**
 * Pratinjau geser: baris ber-HST yang dipilih (urutan tampil), baris tanpa HST (dilewati perintah), baris yang keluar
 * batas, dan baris yang kini jatuh di fase lain tanpa fasenya berubah.
 */
export function pratinjauGeser(
  dipilih: readonly BarisTimelineDto[],
  hari: number,
  lahan: Id | null,
  fase: DtoTimeline["fase"],
  batas: { min: number; maks: number },
): { baris: BarisGeser[]; tanpa_hst: number; keluar: BarisGeser[]; pindah_fase: { kegiatan: string; lama: string; baru: string }[] } {
  const baris: BarisGeser[] = [];
  let tanpa_hst = 0;
  const pindah_fase: { kegiatan: string; lama: string; baru: string }[] = [];
  for (const b of dipilih) {
    if (b.hst == null) {
      tanpa_hst += 1;
      continue;
    }
    const tgl = lahan ? (b.tanggal[lahan] ?? null) : null;
    const g: BarisGeser = { id: b.id, kegiatan: b.kegiatan, hst_lama: b.hst, hst_baru: b.hst + hari, tgl_lama: tgl, tgl_baru: tgl ? tambahHari(tgl, hari) : null };
    baris.push(g);
    if (b.fase && hari !== 0) {
      const baru = faseUntukHst(fase, g.hst_baru);
      if (baru && baru.id !== b.fase.id) pindah_fase.push({ kegiatan: b.kegiatan, lama: b.fase.nama, baru: baru.nama });
    }
  }
  const keluar = baris.filter((g) => g.hst_baru < batas.min || g.hst_baru > batas.maks);
  return { baris, tanpa_hst, keluar, pindah_fase };
}

/** "HST 15 → 18, 16 Des 2026 → 19 Des 2026 (L1)". */
export function teksGeser(g: BarisGeser, umur: LabelUmur, kode: string | null): string {
  const tgl = g.tgl_lama && g.tgl_baru ? `, ${tanggalPendek(g.tgl_lama)} → ${tanggalPendek(g.tgl_baru)}${kode ? ` (${kode})` : ""}` : "";
  return `${umur.singkat} ${formatAngka(g.hst_lama, 0)} → ${formatAngka(g.hst_baru, 0)}${tgl}`;
}

// ---------------------------------------------------------------------------
// Pratinjau Pakai templat / Salin (ux W-3, S-1; cocok S-11c)
// ---------------------------------------------------------------------------

/** Judul konfirmasi Ganti (ux W-3 b): "Ganti {n} baris timeline {musim} dengan {m} baris dari "{sumber}"?". */
export function judulGanti(n: number, musim: string, m: number, sumber: string): string {
  return `Ganti ${formatAngka(n, 0)} baris timeline ${musim} dengan ${formatAngka(m, 0)} baris dari "${sumber}"?`;
}

/** Kotak kuning Tambah pada timeline berisi (ux W-3 c). */
export function teksTambahGanda(sumber: string, n: number): string {
  return `Baris ${sumber} ditambahkan di bawah ${formatAngka(n, 0)} baris yang ada; kegiatan yang sama bisa tercatat dua kali.`;
}

/** Kalimat pratinjau sumber (sebelum memilih Ganti atau Tambahkan). */
export function kalimatPratinjau(p: PratinjauSalinDto, tanpaBahan: number): string[] {
  const out: string[] = [];
  const bahan = p.bahan.length + p.bahan_nonaktif.length;
  out.push(`${formatAngka(p.baris, 0)} baris, ${formatAngka(bahan, 0)} bahan.`);
  if (p.bahan.length) out.push(`Bahan: ${p.bahan.join(", ")}.`);
  if (p.bahan_nonaktif.length) out.push(`${formatAngka(p.bahan_nonaktif.length, 0)} bahan nonaktif: ${p.bahan_nonaktif.join(", ")}.`);
  if (tanpaBahan > 0) out.push(`${formatAngka(tanpaBahan, 0)} baris tanpa bahan; tidak masuk daftar belanja dan susun pos.`);
  if (p.fase_baru.length) out.push(`Fase yang ditambahkan: ${p.fase_baru.join(", ")}.`);
  if (p.fase_tanpa_padanan.length)
    out.push(`Baris berfase berikut dibuat tanpa fase karena fasenya tidak ada di musim ini: ${p.fase_tanpa_padanan.join(", ")}.`);
  if (p.tanpa_hst_dilewati > 0)
    out.push(`${formatAngka(p.tanpa_hst_dilewati, 0)} baris tanpa HST tidak disalin karena musim ini tidak punya fase panen.`);
  if (p.parameter === "diisi") out.push("Parameter tanam musim ini (umur panen dan hari keluar rambut ke panen) diisi dari sumber karena musim ini belum punya parameter.");
  return out;
}

// ---------------------------------------------------------------------------
// Lembar Susun pos (D-14; temuan tinjauan: tautan ke pos yang ada, label tombol yang menghapus)
// ---------------------------------------------------------------------------

/** Isian satu baris lembar Susun pos. */
export type IsianSusun = { pilih: boolean; sub: string; harga: string; simpan: boolean; tautkan: string };

/**
 * Harga yang akan ditulis untuk baris Baru: pos yang ditautkan memakai harga pos itu (perintah menulis
 * `harga_satuan` pos lama; isian harga hanya dipakai bila pos itu belum punya harga), selain itu harga isian.
 */
export function hargaSusun(x: IsianSusun, taut: PosSusunAda | null): number | null {
  if (taut && taut.harga_satuan != null) return taut.harga_satuan;
  return uraiRupiah(x.harga);
}

/** AG-3 sebelum menurut isian: baris Baru yang ditautkan → jumlah pos yang ditautkan (bisa belum diketahui). */
export function sebelumSusun(b: BarisSusun, x: IsianSusun, taut: PosSusunAda | null): number | null {
  if (b.kelompok === "baru") return x.pilih && taut ? taut.jumlah : 0;
  return b.jumlah_sebelum;
}

/** AG-3 sesudah menurut isian lembar (Baru: harga × kuantitas; harga pos yang ditautkan bila ada). */
export function sesudahSusun(b: BarisSusun, x: IsianSusun, taut: PosSusunAda | null): number | null {
  switch (b.kelompok) {
    case "baru": {
      if (!x.pilih) return 0;
      const h = hargaSusun(x, taut);
      return h == null || b.kuantitas_total == null ? null : h * b.kuantitas_total;
    }
    case "diperbarui":
      return x.pilih ? b.jumlah_sesudah : b.jumlah_sebelum;
    case "tidak_lagi":
      return x.simpan ? b.jumlah_sebelum : 0;
    default:
      return b.jumlah_sebelum;
  }
}

/** Banyak pos per tindakan menurut isian: Baru (pos baru), Perbarui (Diperbarui + tautan), Hapus (Tidak lagi). */
export function hitungSusun(baris: readonly BarisSusun[], isian: readonly IsianSusun[]): { baru: number; perbarui: number; hapus: number } {
  let baru = 0;
  let perbarui = 0;
  let hapus = 0;
  baris.forEach((b, i) => {
    const x = isian[i];
    if (!x) return;
    if (b.kelompok === "baru" && x.pilih) {
      if (x.tautkan) perbarui += 1;
      else baru += 1;
    } else if (b.kelompok === "diperbarui" && x.pilih) perbarui += 1;
    else if (b.kelompok === "tidak_lagi" && !x.simpan) hapus += 1;
  });
  return { baru, perbarui, hapus };
}

/** Label tombol kirim yang menyebut setiap tindakan, termasuk penghapusan (tidak pernah "Perbarui" untuk Hapus). */
export function labelSusun(n: { baru: number; perbarui: number; hapus: number }): string {
  const bagian: string[] = [];
  if (n.baru > 0) bagian.push(`buat ${formatAngka(n.baru, 0)} pos`);
  if (n.perbarui > 0) bagian.push(`perbarui ${formatAngka(n.perbarui, 0)} pos`);
  if (n.hapus > 0) bagian.push(`hapus ${formatAngka(n.hapus, 0)} pos`);
  if (bagian.length === 0) return "Perbarui pos yang ada";
  const teks = bagian.length === 1 ? bagian[0] : `${bagian.slice(0, -1).join(", ")} dan ${bagian[bagian.length - 1]}`;
  return teks.charAt(0).toUpperCase() + teks.slice(1);
}

/** Kalimat di atas kaki bila ada pos yang dihapus. */
export function teksHapusSusun(hapus: number): string | null {
  return hapus > 0 ? `${formatAngka(hapus, 0)} pos dihapus dari anggaran musim ini; tercatat di riwayat.` : null;
}
