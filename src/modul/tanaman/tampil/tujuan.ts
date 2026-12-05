/**
 * Sasaran tautan layar Modul Tanaman (rancangan Tahap 5 §5.1, D-17, D-18; keputusan kritik ux W-4, W-5, W-8, W-9).
 *
 * - `dasar` = `/k/{usaha_id}` (`dasarUsaha` inti). Nilai kueri null/kosong dilewati; id di-encode.
 * - Tautan ke Buku › Transaksi/Kegiatan memakai `hrefBuku` inti (selalu memasang `dari=`), tidak dibuat di sini.
 * - Href yang dikembalikan belum bergerbang: proyektor memutuskan null bila tujuan tertutup bagi penonton.
 * - Murni dan aman untuk klien.
 */
import type { Id, Tanggal } from "../../../inti/hitung/jenis";

type Kueri = Readonly<Record<string, string | null | undefined>>;

function kueri(q: Kueri | undefined): string {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(q ?? {})) if (v != null && v !== "") s.set(k, v);
  const t = s.toString();
  return t ? `?${t}` : "";
}

/**
 * Halaman Lahan (`{dasar}/lahan?musim=`) atau Kartu lahan (`{dasar}/lahan/{unit}?musim=`). `atur: "ikut"` membuka
 * lembar "Atur lahan yang ikut" (langkah 2 Buka musim, ux W-9).
 */
export function hrefLahan(dasar: string, musim?: Id | null, unit?: Id | null, q: { atur?: "ikut" | null; tambah?: Id | null } = {}): string {
  const jalur = unit ? `${dasar}/lahan/${encodeURIComponent(unit)}` : `${dasar}/lahan`;
  // `tambah` (bersama `atur=ikut`): lahan yang ikut dicentang saat lembar Atur lahan yang ikut terbuka (tautan Ikutkan
  // dari Kartu lahan).
  return `${jalur}${kueri({ musim, atur: q.atur, tambah: q.atur ? q.tambah : null })}`;
}

/** Jangkar kartu satu lahan di halaman Lahan (`#lahan-{id}`), misalnya dari Lengkapi L-30. */
export function hrefLahanJangkar(dasar: string, unit: Id, musim?: Id | null): string {
  return `${hrefLahan(dasar, musim)}#lahan-${encodeURIComponent(unit)}`;
}

/** Timeline musim (`?musim=`), lahan terpilih (`?lahan=`, ux W-12), dan pembuka lembar Susun pos (`?susun=1`). */
export function hrefTimeline(dasar: string, musim?: Id | null, q: { lahan?: Id | null; susun?: boolean } = {}): string {
  return `${dasar}/lahan/timeline${kueri({ musim, lahan: q.lahan, susun: q.susun ? "1" : null })}`;
}

/** Jadwal 14 hari. */
export function hrefJadwal(dasar: string): string {
  return `${dasar}/jadwal`;
}

/** Pustaka (daftar) atau satu halaman pustaka. */
export function hrefPustaka(dasar: string, id?: Id | null): string {
  return id ? `${dasar}/pustaka/${encodeURIComponent(id)}` : `${dasar}/pustaka`;
}

/** Laporan › Kelayakan dan proyeksi. */
export function hrefKelayakan(dasar: string): string {
  return `${dasar}/laporan/kelayakan`;
}

/** Halaman Pengaturan › Agronomi (Pemodal). Jenis kerja punya halamannya sendiri di grup ini (ux W-5). */
export type HalamanAgronomi = "parameter" | "fase" | "templat" | "pustaka" | "jenis-kerja";

/** `{dasar}/pengaturan/agronomi/{halaman}?…`, misalnya `hrefAgronomi(dasar, "parameter", { musim })`. */
export function hrefAgronomi(dasar: string, halaman: HalamanAgronomi, q?: Kueri): string {
  return `${dasar}/pengaturan/agronomi/${halaman}${kueri(q)}`;
}

/** Penyunting satu templat timeline. */
export function hrefTemplat(dasar: string, id: Id): string {
  return `${dasar}/pengaturan/agronomi/templat/${encodeURIComponent(id)}`;
}

/**
 * "Catat" dari satu entri jadwal (D-17): halaman Catat kegiatan menyelesaikan baris di server (jumlah dihitung ulang
 * dari timeline, nilai kueri tidak dipercaya untuk angka).
 */
export function hrefCatatDariJadwal(dasar: string, e: { timeline_id: Id; unit_id: Id; tanggal: Tanggal }): string {
  return `${dasar}/catatan/kegiatan${kueri({ dari: "jadwal", baris: e.timeline_id, lahan: e.unit_id, tanggal: e.tanggal })}`;
}

/** "Catat belanja" untuk satu bahan dari daftar belanja (Pemodal; ux W-8). */
export function hrefCatatBelanjaBahan(dasar: string, bahan_id: Id): string {
  return `${dasar}/catatan/belanja${kueri({ bahan: bahan_id })}`;
}

/** Tab strip Lahan (ux W-4): Lahan · Timeline · Jadwal · Pustaka. */
export type TabLahan = "lahan" | "timeline" | "jadwal" | "pustaka";

/** Href satu tab; tab Lahan dan Timeline membawa `?musim=` agar pilihan musim tidak hilang saat berpindah. */
export function hrefTab(dasar: string, tab: TabLahan, musim?: Id | null): string {
  switch (tab) {
    case "lahan":
      return hrefLahan(dasar, musim);
    case "timeline":
      return hrefTimeline(dasar, musim);
    case "jadwal":
      return hrefJadwal(dasar);
    case "pustaka":
      return hrefPustaka(dasar);
  }
}
