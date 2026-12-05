/**
 * Pemeriksaan sebelum tutup buku (rancangan Tahap 4 §4.2, D-11, D-12; kritik akuntansi S-3, S-4, S-6, S-12).
 *
 * Murni: tanpa `server-only`, tanpa basis data, dan tidak mengimpor `@/inti/akses`. Dipakai bersama oleh pratinjau
 * (halaman Laporan › Tutup buku) dan perintah `tutupBukuMusim` (di dalam `tkx`), sehingga keduanya menilai hal yang
 * sama. Butir hanya memuat angka dan id; kalimat ada di `src/inti/tampil/laporan/nama.ts` (`TEKS_PERIKSA`) dan tautan di
 * `laporan/tujuan.ts` (`tujuanPeriksa`).
 *
 * Tingkat:
 * - wajib (menghalangi tutup, diperiksa ulang oleh perintah): P-1..P-7;
 * - saran (tanda "!", tidak menghalangi): S-1..S-10. S-3 "semua lahan sudah dipanen" (rancangan Tahap 6 D-29) murni
 *   inti: datanya (penjualan per lahan, `ix.unit_ikut`) sudah ada di `DataHitung`, jadi tidak ada kait modul di dalam
 *   `pratinjauTutup` (D-33). Saran khas modul kelak (mis. "keluar rambut belum dicatat") lewat proyektor halaman
 *   `src/inti/tampil/laporan/tutup-buku.ts` saja, hanya tingkat saran/info, sehingga perintah (yang memeriksa ulang
 *   butir wajib di dalam `tkx`) dan sidik tidak berubah;
 * - info: I-1, I-2.
 *
 * Kunci kegiatan per lahan (D-28; kritik benar BB-6, BB-7): himpunan lahan musim yang DITUTUP dihitung satu fungsi,
 * `unitDicakupTutup`, dipakai I-2, S-5, pratinjau (sidik dan hitungan kunci), dan perintah (kolom
 * `tutup_buku.unit_dicakup`). Himpunan tersimpan hanya dibaca untuk musim LAIN yang sudah ditutup (`kunciLain`) dan
 * proyektor batal.
 *
 * Setiap butir dihitung sendiri-sendiri: kegagalan satu butir tidak menyembunyikan yang lain.
 */
import type {
  DataHitung,
  HasilHitungInti,
  HasilSusunTutupBuku,
  Id,
  KonteksHitung,
  SiklusHitung,
  Tanggal,
  TutupBukuHitung,
} from "@/inti/hitung/jenis";
import { siklusDitutup } from "@/inti/hitung/indeks";
import { tanggalTutupTerakhir } from "@/inti/hitung/bagi-hasil";
import { alasanBelumLengkap } from "@/inti/hitung/transaksi";
import { kegiatanDalamJendela, type JendelaKegiatan } from "@/inti/catat/bersama/kunci-kegiatan";

export const KODE_PERIKSA = [
  "P-1",
  "P-2",
  "P-3",
  "P-4",
  "P-5",
  "P-6",
  "P-7",
  "S-1",
  "S-2",
  "S-3",
  "S-4",
  "S-5",
  "S-6",
  "S-7",
  "S-8",
  "S-9",
  "S-10",
  "I-1",
  "I-2",
] as const;
export type KodePeriksa = (typeof KODE_PERIKSA)[number];

export type TingkatPeriksa = "wajib" | "saran" | "info";

export const TINGKAT_PERIKSA: Readonly<Record<KodePeriksa, TingkatPeriksa>> = {
  "P-1": "wajib",
  "P-2": "wajib",
  "P-3": "wajib",
  "P-4": "wajib",
  "P-5": "wajib",
  "P-6": "wajib",
  "P-7": "wajib",
  "S-1": "saran",
  "S-2": "saran",
  "S-3": "saran",
  "S-4": "saran",
  "S-5": "saran",
  "S-6": "saran",
  "S-7": "saran",
  "S-8": "saran",
  "S-9": "saran",
  "S-10": "saran",
  "I-1": "info",
  "I-2": "info",
};

/**
 * Satu butir pemeriksaan. `banyak` = banyaknya baris penyebab (null bila tidak bermakna); `nilai` = angka pendukung
 * (rupiah, kg, atau hitungan lain; arti per kode di bawah); `ids` = id baris penyebab (transaksi, penjualan, kegiatan,
 * siklus, aset). Info selalu `lulus: true`.
 *
 * Arti `nilai`: P-3 panen kg; S-1 selisih neraca (bila selisih); S-3 banyaknya penjualan musim ini tanpa lahan (`banyak`
 * = lahan ikut tanpa penjualan ber-berat, `ids` = id lahannya); S-6 perkiraan upah belum dicatat; S-7 saldo piutang;
 * S-9 saldo rugi tutup buku terakhir; S-10 siklus per tahun (`banyak` = musim penanggung yang ada); I-2 banyaknya lahan
 * yang dicakup kunci per lahan (null = kunci menurut tanggal saja).
 */
export type ButirPeriksa = {
  kode: KodePeriksa;
  tingkat: TingkatPeriksa;
  lulus: boolean;
  banyak: number | null;
  nilai: number | null;
  ids: Id[];
};

export type MasukanPeriksa = {
  /**
   * Hasil `susunTutupBuku` untuk T (bila sudah dihitung). Memberi transaksi yang akan dicakup (P-6, S-2, S-4) dan saldo
   * piutang pada T (S-7). Tanpa itu, cakupan hanya transaksi bermusim ini dan saldo piutang memakai saldo kini.
   */
  susun?: HasilSusunTutupBuku | null;
  /**
   * Id transaksi yang belum diperiksa (`diperiksa_oleh` kosong; dimuat lewat lapisan akses oleh pemanggil karena
   * `TransaksiHitung` tidak membawanya). Tanpa daftar ini butir S-2 tidak dikirim.
   */
  belum_diperiksa?: readonly Id[];
};

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

function maks(...xs: (Tanggal | null | undefined)[]): Tanggal | null {
  return xs.reduce<Tanggal | null>((a, x) => (x != null && (a == null || x > a) ? x : a), null);
}

/** Tutup buku berlaku paling akhir (tanggal tutup, lalu urutan musim produksi); null bila belum ada. */
export function tutupBukuTerakhir(k: KonteksHitung): TutupBukuHitung | null {
  const urutan = new Map(k.ix.musim_produksi.map((s, i) => [s.id, i]));
  let hasil: TutupBukuHitung | null = null;
  for (const t of k.ix.tutup_buku.values()) {
    if (
      hasil == null ||
      t.tanggal_tutup > hasil.tanggal_tutup ||
      (t.tanggal_tutup === hasil.tanggal_tutup && (urutan.get(t.siklus_id) ?? -1) > (urutan.get(hasil.siklus_id) ?? -1))
    ) {
      hasil = t;
    }
  }
  return hasil;
}

/**
 * Batas tanggal tutup (D-12; kritik akuntansi S-6): `min` = yang paling akhir dari tanggal buka, tanggal tutup musim
 * ditutup terakhir (tanggalTutupTerakhir mesin, termasuk musim berstatus 'ditutup' tanpa baris tutup_buku), dan tanggal
 * penjualan terakhir musim ini; `max` = hariIni. `min` null bila musim belum punya tanggal buka.
 */
export function batasTanggalTutup(k: KonteksHitung, siklus_id: Id): { min: Tanggal | null; max: Tanggal } {
  const s = k.ix.siklus.get(siklus_id);
  const max = k.opsi.hariIni;
  if (!s || s.tanggal_buka == null) return { min: null, max };
  const jualTerakhir = maks(...k.ix.penjualan.filter((p) => p.siklus_id === siklus_id).map((p) => p.tanggal));
  return { min: maks(s.tanggal_buka, tanggalTutupTerakhir(k), jualTerakhir), max };
}

/** P-5: tanggal tutup sah. Diperiksa SEBELUM `susunTutupBuku`, yang melempar galat bila T < tutup terakhir. */
export function tanggalTutupSah(k: KonteksHitung, siklus_id: Id, T: Tanggal): boolean {
  if (!POLA_TANGGAL.test(T)) return false;
  const { min, max } = batasTanggalTutup(k, siklus_id);
  return min != null && T >= min && T <= max;
}

function butir(kode: KodePeriksa, lulus: boolean, banyak: number | null = null, nilai: number | null = null, ids: Id[] = []): ButirPeriksa {
  const tingkat = TINGKAT_PERIKSA[kode];
  return { kode, tingkat, lulus: tingkat === "info" ? true : lulus, banyak, nilai, ids };
}

/**
 * Himpunan lahan yang dicakup tutup buku `siklus_id` (rancangan Tahap 6 D-28; kritik benar BB-6): id lahan dari catatan
 * keikutsertaan modul (`masukan_modul.keikutsertaan`) untuk musim itu, unik dan terurut; null bila musim itu tidak punya
 * catatan keikutsertaan sama sekali. null = kunci kegiatan menurut tanggal saja, sehingga lahan yang dinonaktifkan
 * sebelum tutup (yang tidak lagi masuk `ix.unit_ikut` cadangan "semua lahan aktif") tetap terkunci seperti sebelum
 * Tahap 6. Satu-satunya sumber himpunan musim yang sedang ditutup: I-2, S-5, sidik pratinjau, dan kolom
 * `tutup_buku.unit_dicakup` yang ditulis perintah.
 */
export function unitDicakupTutup(data: Pick<DataHitung, "masukan_modul">, siklus_id: Id): Id[] | null {
  const ikut = (data.masukan_modul?.keikutsertaan ?? []).filter((x) => x.siklus_id === siklus_id).map((x) => x.unit_id);
  return ikut.length ? [...new Set(ikut)].sort() : null;
}

/** Jendela kunci kegiatan musim yang akan ditutup pada T (null bila musim belum punya tanggal buka). */
function jendelaTutup(buka: Tanggal | null, T: Tanggal, unit: readonly Id[] | null): JendelaKegiatan[] {
  return buka ? [{ buka, tutup: T, unit: unit ? new Set(unit) : null }] : [];
}

/** Penilai kunci yang sudah berlaku tanpa tutup buku satu musim (lihat `kunciLain`). */
export type KunciLain = {
  transaksi: (t: { id: Id; siklus_id: Id | null }) => boolean;
  /** Aturan per lahan `kunci-kegiatan.ts` (rancangan Tahap 6 D-28). */
  kegiatan: (g: { tanggal: Tanggal; unit_id?: Id | null }) => boolean;
};

/**
 * Kunci yang tetap berlaku bila `kecuali_siklus_id` TIDAK ditutup (temuan walkthrough W-2). Aturannya sama dengan kunci
 * musim (`catat/bersama/kunci-musim.ts`): transaksi terkunci bila musimnya ditutup ATAU id-nya dicakup tutup buku berlaku
 * mana pun; kegiatan terkunci bila tanggalnya di [tanggal buka, tanggal tutup] musim produksi yang ditutup dan lahannya
 * dicakup himpunan tersimpan `unit_dicakup` tutup buku itu (null, atau musim 'ditutup' tanpa tutup buku = tanggal saja).
 *
 * `transaksi_dicakup` mesin kumulatif (BH-7 memuat semua kasbon pribadi ≤ T; sewa dan persiapan dibagi ke beberapa musim
 * penanggung), jadi baris yang sudah terkunci tutup buku lain ikut tercantum lagi. Pratinjau (baris yang BARU terkunci)
 * dan proyektor batal (baris yang terbuka lagi) membuang baris yang dinilai `true` di sini. `transaksi_dicakup` yang
 * disimpan dan sidik tidak berubah.
 */
export function kunciLain(
  data: {
    siklus: readonly SiklusHitung[];
    tutup_buku: readonly (Pick<TutupBukuHitung, "siklus_id" | "tanggal_tutup" | "transaksi_dicakup"> & Partial<Pick<TutupBukuHitung, "unit_dicakup">>)[];
  },
  kecuali_siklus_id: Id,
): KunciLain {
  const tutup = new Map<Id, Tanggal>();
  const unit = new Map<Id, ReadonlySet<Id> | null>();
  const dicakup = new Set<Id>();
  for (const t of data.tutup_buku) {
    if (t.siklus_id === kecuali_siklus_id) continue;
    tutup.set(t.siklus_id, t.tanggal_tutup);
    unit.set(t.siklus_id, t.unit_dicakup ? new Set(t.unit_dicakup) : null);
    for (const id of t.transaksi_dicakup) dicakup.add(id);
  }
  const ditutup = data.siklus.filter((s) => s.id !== kecuali_siklus_id && (siklusDitutup(s) || tutup.has(s.id)));
  const idDitutup = new Set(ditutup.map((s) => s.id));
  // Himpunan tersimpan per tutup buku (D-28); tidak ada (baris lama, musim 'ditutup' tanpa tutup buku) = tanggal saja.
  const jendela: JendelaKegiatan[] = [];
  for (const s of ditutup) {
    const akhir = s.tanggal_tutup ?? tutup.get(s.id) ?? null;
    if (s.jenis === "produksi" && s.tanggal_buka && akhir) jendela.push({ buka: s.tanggal_buka, tutup: akhir, unit: unit.get(s.id) ?? null });
  }
  return {
    transaksi: (t) => (t.siklus_id != null && idDitutup.has(t.siklus_id)) || dicakup.has(t.id),
    kegiatan: (g) => kegiatanDalamJendela({ tanggal: g.tanggal, unit_id: g.unit_id ?? null }, jendela),
  };
}

/**
 * Semua butir untuk menutup `siklus_id` pada tanggal T, urut KODE_PERIKSA. `inti` dihitung dari konteks yang sama
 * (`hitungIntiDariKonteks(k)`). Tidak pernah melempar galat.
 */
export function periksaTutup(
  k: KonteksHitung,
  inti: Pick<HasilHitungInti, "laba" | "bagi_hasil" | "aset" | "neraca" | "kontrol" | "kartu">,
  siklus_id: Id,
  T: Tanggal,
  m: MasukanPeriksa = {},
): ButirPeriksa[] {
  const { ix, data } = k;
  const s: SiklusHitung | undefined = ix.siklus.get(siklus_id);
  const produksi = s?.jenis === "produksi";
  const tertutup = (x: SiklusHitung) => ix.tutup_buku.has(x.id) || siklusDitutup(x);
  const buka = s?.tanggal_buka ?? null;
  const dicakup = new Set<Id>(m.susun?.boleh ? m.susun.transaksi_dicakup : []);
  const dalamCakupan = (t: { id: Id; siklus_id: Id | null }) => t.siklus_id === siklus_id || dicakup.has(t.id);
  const lm = inti.laba.musim.find((x) => x.siklus_id === siklus_id);
  const out: ButirPeriksa[] = [];

  // P-1: musim produksi berstatus terbuka dengan tanggal buka, dan belum ditutup.
  out.push(butir("P-1", !!s && produksi && s.status === "terbuka" && buka != null && !tertutup(s)));

  // P-2: musim produksi sebelumnya (urutan siklus) belum ditutup.
  const posisi = ix.musim_produksi.findIndex((x) => x.id === siklus_id);
  const sebelum = posisi < 0 ? [] : ix.musim_produksi.slice(0, posisi).filter((x) => !tertutup(x));
  out.push(butir("P-2", sebelum.length === 0, sebelum.length, null, sebelum.map((x) => x.id)));

  // P-3: sudah ada penjualan (LB-6 > 0) atau ditandai gagal panen.
  const panen = lm?.panen_kg ?? 0;
  out.push(butir("P-3", panen > 0 || !!s?.gagal_panen, null, panen));

  // P-4: penjualan musim ini yang berat atau harganya kosong.
  const belumLengkap = new Set(inti.laba.penjualan_belum_lengkap);
  const jualKurang = ix.penjualan.filter((p) => p.siklus_id === siklus_id && belumLengkap.has(p.id)).map((p) => p.id);
  out.push(butir("P-4", jualKurang.length === 0, jualKurang.length, null, jualKurang));

  // P-5: tanggal tutup (D-12).
  out.push(butir("P-5", tanggalTutupSah(k, siklus_id, T)));

  // P-6: kasbon upah (status kasbon, kategori tenaga kerja) musim ini atau yang akan dicakup.
  const kasbon = ix.transaksi.filter((t) => t.status === "kasbon" && t.peran === "tenaga_kerja" && dalamCakupan(t)).map((t) => t.id);
  out.push(butir("P-6", kasbon.length === 0, kasbon.length, null, kasbon));

  // P-7: transaksi bermusim ini tanpa jenis (sub kategori kosong); sesudah tutup menjadi selisih neraca permanen.
  const tanpaJenis = ix.transaksi.filter((t) => t.siklus_id === siklus_id && t.jenis == null).map((t) => t.id);
  out.push(butir("P-7", tanpaJenis.length === 0, tanpaJenis.length, null, tanpaJenis));

  // S-1: kontrol data dan neraca.
  const cek = inti.kontrol.kontrol.filter((r) => r.status === "cek");
  const seimbang = inti.neraca.status === "seimbang";
  out.push(butir("S-1", cek.length === 0 && seimbang, cek.length, seimbang ? null : inti.neraca.selisih));

  // S-2: entri dalam cakupan yang belum diperiksa (hanya bila pemanggil memberi daftarnya).
  if (m.belum_diperiksa) {
    const belum = new Set(m.belum_diperiksa);
    const ids = ix.transaksi.filter((t) => belum.has(t.id) && dalamCakupan(t)).map((t) => t.id);
    out.push(butir("S-2", ids.length === 0, ids.length, null, ids));
  }

  // S-3 (Tahap 6 D-29): setiap lahan ikut musim ini (`ix.unit_ikut`; tanpa catatan keikutsertaan = semua lahan aktif)
  // sudah punya penjualan musim ini dengan berat > 0. Lulus bila gagal panen. `nilai` = penjualan tanpa lahan, yang
  // mungkin berasal dari lahan yang tercantum.
  const jualMusim = ix.penjualan.filter((p) => p.siklus_id === siklus_id);
  const dipanen = new Set(jualMusim.filter((p) => p.unit_id != null && (p.berat_kg ?? 0) > 0).map((p) => p.unit_id));
  const belumPanen = produksi && !s?.gagal_panen ? (ix.unit_ikut.get(siklus_id) ?? []).filter((u) => !dipanen.has(u)) : [];
  const tanpaLahan = jualMusim.filter((p) => p.unit_id == null).length;
  out.push(butir("S-3", belumPanen.length === 0, belumPanen.length, tanpaLahan, belumPanen));

  // S-4: data musim ini belum lengkap (angkanya akan beku): transaksi dalam cakupan dengan alasan Lengkapi, dan bila
  // "potong penyusutan" menyala, aset tanpa tanggal perolehan atau tanpa umur (L-26, L-27).
  const kurang = ix.transaksi.filter((t) => dalamCakupan(t) && alasanBelumLengkap(t).length > 0).map((t) => t.id);
  const asetKurang = data.pengaturan.potong_penyusutan
    ? inti.aset.aset.filter((a) => a.tanggal_perolehan == null || a.penyusutan_per_musim == null).map((a) => a.aset_id)
    : [];
  out.push(butir("S-4", kurang.length + asetKurang.length === 0, kurang.length + asetKurang.length, null, [...kurang, ...asetKurang]));

  // S-5: kegiatan berstatus rencana yang akan terkunci tutup ini (aturan per lahan D-28, himpunan musim ini; kritik benar
  // BB-7): sesudah ditutup tidak bisa ditandai selesai. Rencana lahan lain tetap bisa diubah, jadi tidak dihitung.
  const jendela = jendelaTutup(buka, T, unitDicakupTutup(data, siklus_id));
  const rencana = ix.kegiatan.filter((g) => g.status === "rencana" && kegiatanDalamJendela(g, jendela)).map((g) => g.id);
  out.push(butir("S-5", rencana.length === 0, rencana.length, null, rencana));

  // S-6: perkiraan upah belum dicatat (KA-8).
  const upah = inti.kartu.upah_belum_dicatat.nilai;
  out.push(butir("S-6", !(upah > 0), null, upah));

  // S-7: saldo piutang Pengelola negatif pada T (keputusan 26: tidak dipotong).
  const saldo = (m.susun?.boleh ? m.susun.angka.bagi_hasil.saldo_piutang : null) ?? inti.bagi_hasil.saldo_piutang_kini;
  out.push(butir("S-7", !(saldo < 0), null, saldo));

  // S-8: biaya yang tidak terbebankan ke musim mana pun (KD-4; L-7, L-8).
  const kd4 = inti.kontrol.kontrol.find((r) => r.kode === "KD-4");
  out.push(butir("S-8", !kd4 || kd4.status !== "cek", kd4?.rincian.length ?? 0, null, kd4 ? [...kd4.rincian] : []));

  // S-9: perlakuan rugi atau porsi berubah sejak tutup buku terakhir (parameter v2) sementara saldo rugi > 0.
  const akhir = tutupBukuTerakhir(k);
  const rugi = akhir?.angka.bagi_hasil.saldo_rugi_akhir ?? 0;
  const p = data.pengaturan;
  const berubah =
    akhir?.angka.versi === 2 &&
    (akhir.angka.parameter.perlakuan_rugi !== p.perlakuan_rugi || akhir.angka.parameter.porsi_pengelola !== p.porsi_pengelola);
  out.push(butir("S-9", !(berubah && rugi > 0), null, berubah ? rugi : null, berubah && akhir ? [akhir.siklus_id] : []));

  // S-10: tahun usaha musim ini baru punya n < siklus_per_tahun musim penanggung, padahal musim ini ikut menanggung
  // biaya bersama (LB-3 atau LB-4): sewa dan persiapan dibagi ke n musim saja dan angka itu beku.
  const penanggung = s ? ix.musim_penanggung.filter((x) => x.tahun_usaha_id === s.tahun_usaha_id) : [];
  const ikutBersama = !!lm?.penanggung && ((lm?.beban_persiapan ?? 0) !== 0 || (lm?.bagian_sewa ?? 0) !== 0);
  const kurangMusim = ikutBersama && penanggung.length < p.siklus_per_tahun;
  out.push(butir("S-10", !kurangMusim, penanggung.length, p.siklus_per_tahun, penanggung.map((x) => x.id)));

  // I-1: kasbon pribadi dan biaya umum sesudah T pindah ke musim berikutnya (BH-7, LB-8).
  out.push(butir("I-1", true));

  // I-2: kegiatan di [tanggal buka, T] yang ikut terkunci (D-17; per lahan sejak Tahap 6 D-28: lahan musim ini dan
  // kegiatan tanpa lahan); kegiatan yang sudah terkunci jendela musim lain yang ditutup tidak dihitung lagi (temuan
  // walkthrough W-2). Hitungan ini = banyaknya kegiatan yang ditolak perintah sesudah tutup.
  const lain = kunciLain(data, siklus_id);
  const kegiatan = ix.kegiatan.filter((g) => kegiatanDalamJendela(g, jendela) && !lain.kegiatan(g)).map((g) => g.id);
  out.push(butir("I-2", true, kegiatan.length, jendela[0]?.unit ? jendela[0].unit.size : null, kegiatan));

  return out;
}

/** Semua butir wajib lulus. */
export function wajibLulus(periksa: readonly ButirPeriksa[]): boolean {
  return periksa.every((b) => b.tingkat !== "wajib" || b.lulus);
}

/**
 * Musim yang boleh dijadikan musim berjalan sesudah `ditutup_id` ditutup (kritik ux W-2): musim produksi lain yang
 * terbuka (status terbuka, punya tanggal buka) dan belum punya tutup buku berlaku. Dipakai bersama oleh perintah
 * `tutupBukuMusim` (validasi `berjalan_baru`) dan proyektor halaman (kotak centang), sehingga halaman tidak pernah
 * menawarkan musim yang ditolak server.
 */
export function bolehJadiBerjalan(
  data: { siklus: readonly SiklusHitung[]; tutup_buku: readonly Pick<TutupBukuHitung, "siklus_id">[] },
  id: Id,
  ditutup_id: Id,
): boolean {
  const b = data.siklus.find((x) => x.id === id);
  return (
    !!b &&
    b.id !== ditutup_id &&
    b.jenis === "produksi" &&
    b.status === "terbuka" &&
    !!b.tanggal_buka &&
    !siklusDitutup(b) &&
    !data.tutup_buku.some((t) => t.siklus_id === b.id)
  );
}
