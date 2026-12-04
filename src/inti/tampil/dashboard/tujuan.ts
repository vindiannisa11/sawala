/**
 * Sasaran ketuk Dashboard (rancangan Tahap 3 §3.6, D-25; keputusan kritik: cocok S-1, S-2, ux W-7, S-10).
 *
 * - Setiap tautan ke Buku › Transaksi dan Buku › Kegiatan dibangun `hrefBuku`, yang SELALU memasang `dari=`
 *   (kosong = tanpa batas bawah). Tanpa `dari`, kedua halaman hanya menampilkan 30 hari terakhir, sehingga baris
 *   yang lebih tua hilang diam-diam.
 * - Tautan dalam halaman ("#…") hanya memakai `JANGKAR_DASHBOARD`.
 * - Murni dan aman untuk klien. Id yang masuk sudah lolos gerbang (pemanggil: proyektor).
 */
import type { Id, KodeKontrol, KodeSorotan, StatusKontrol, StatusSorotan, Tanggal } from "@/inti/hitung/jenis";
import type { KodeKartu } from "./jenis";
import type { JangkarDashboard } from "./nama";

/** `/k/{usaha_id}`. */
export function dasarUsaha(usaha_id: string): string {
  return `/k/${encodeURIComponent(usaha_id)}`;
}

/** "#sorotan" dsb.; jenisnya membatasi ke JANGKAR_DASHBOARD. */
export function jangkar(j: JangkarDashboard): string {
  return `#${j}`;
}

export type HalamanBuku = "transaksi" | "kegiatan";

/**
 * `{dasar}/buku/{halaman}?…&dari=`. Saringan bernilai null/undefined dilewati; string kosong tetap ditulis.
 * `dari` selalu ada: bila tidak diberikan, ditulis kosong (tanpa batas bawah).
 */
export function hrefBuku(dasar: string, halaman: HalamanBuku, saring: Readonly<Record<string, string | null | undefined>> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(saring)) {
    if (k === "dari" || v == null) continue;
    q.set(k, v);
  }
  q.set("dari", saring.dari ?? "");
  return `${dasar}/buku/${halaman}?${q.toString()}`;
}

/** Hutang: satu hutang → halaman hutang itu; selain itu daftar hutang. */
function hrefHutang(dasar: string, hutang_ids: readonly Id[] | undefined): string {
  return hutang_ids && hutang_ids.length === 1
    ? `${dasar}/buku/hutang/${encodeURIComponent(hutang_ids[0])}`
    : `${dasar}/buku/hutang`;
}

/** Ubin "Entri belum diperiksa" dan "Lihat semua" panel Entri (D-9). */
export function hrefBelumDiperiksa(dasar: string): string {
  return hrefBuku(dasar, "transaksi", { diperiksa: "belum", pembuat_peran: "pengelola" });
}

export type MasukanTujuanKartu = {
  /** KA-5: id hutang yang jatuh tempo pada HT-5 (SR-1 `rincian`; cocok S-1). */
  hutang_ids?: readonly Id[];
  /** KA-7: id kategori berperan kasbon_pengelola. */
  kategori_kasbon_id?: Id | null;
  /** KA-8: TK-2. */
  awal_periode?: Tanggal | null;
};

export function tujuanKartu(dasar: string, kode: KodeKartu, m: MasukanTujuanKartu = {}): string | null {
  switch (kode) {
    case "KA-1":
      return hrefBuku(dasar, "transaksi");
    case "KA-4":
      // Hanya transaksi berjenis Biaya Umum (TX-2/TX-3), sama dengan angka ubinnya.
      return hrefBuku(dasar, "transaksi", { jenis: "biaya_umum" });
    case "KA-2":
      // Laporan › Neraca menunggu Tahap 4.
      return null;
    case "KA-3":
      return jangkar("anggaran");
    case "KA-5":
      return hrefHutang(dasar, m.hutang_ids);
    case "KA-6":
      return jangkar("dana-operasional");
    case "KA-7":
      return hrefBuku(dasar, "transaksi", { kategori: m.kategori_kasbon_id ?? null });
    case "KA-8":
      return hrefBuku(dasar, "kegiatan", { harian: "ya", dari: m.awal_periode ?? "" });
  }
}

export type MasukanTujuanSorotan = {
  status?: StatusSorotan;
  /** SR-1: SR-1 `rincian` (hutang). */
  hutang_ids?: readonly Id[];
  /** SR-6: SR-6 `rincian` (bahan). */
  bahan_ids?: readonly Id[];
  /** SR-3: TK-2. */
  awal_periode?: Tanggal | null;
  /** SR-7: musim berjalan sudah dipilih (urutan cabang sama dengan teksSorotan SR-7). */
  musim_berjalan_ada?: boolean;
  /** SR-7: banyaknya lahan aktif (0 → Pengaturan › Lahan; ux W-7). */
  lahan_aktif?: number;
};

export function tujuanSorotan(dasar: string, kode: KodeSorotan, m: MasukanTujuanSorotan = {}): string | null {
  switch (kode) {
    case "SR-1":
      return hrefHutang(dasar, m.hutang_ids);
    case "SR-2":
      return `${dasar}/buku/dana`;
    case "SR-3":
      return hrefBuku(dasar, "kegiatan", { harian: "ya", dari: m.awal_periode ?? "" });
    case "SR-4":
      return hrefBuku(dasar, "transaksi", { cepat: "kasbon_terbuka" });
    case "SR-5":
      return jangkar("anggaran");
    case "SR-6":
      return m.bahan_ids && m.bahan_ids.length === 1 ? `${dasar}/stok/${encodeURIComponent(m.bahan_ids[0])}` : `${dasar}/stok`;
    case "SR-7":
      // Sama urutannya dengan kalimat: musim belum dipilih (Lengkapi L-21) → lahan aktif 0 → Lengkapi.
      if (m.musim_berjalan_ada === false) return jangkar("lengkapi");
      return m.lahan_aktif === 0 ? `${dasar}/pengaturan/lahan` : jangkar("lengkapi");
    case "SR-8":
      return hrefBuku(dasar, "kegiatan");
    case "SR-9":
      return jangkar("kebutuhan");
    case "SR-10":
      return m.status === "kritis" ? jangkar("kontrol") : jangkar("lengkapi");
  }
}

export type MasukanTujuanKontrol = {
  status: StatusKontrol;
  /** KD-9: nomor bukti yang ganda (server, dari `d.transaksi`); hanya dipakai bila tepat satu. */
  no_bukti_ganda?: readonly string[];
};

/** Hanya baris CEK yang bertaut. */
export function tujuanKontrol(dasar: string, kode: KodeKontrol, m: MasukanTujuanKontrol): string | null {
  if (m.status !== "cek") return null;
  switch (kode) {
    case "KD-1":
    case "KD-2":
    case "KD-3": // cocok S-2: rincian KD-3 = transaksi tanpa kategori, bukan lahan 'belum'.
    case "KD-6":
      return hrefBuku(dasar, "transaksi", { cepat: "tanpa_sub" });
    case "KD-4":
      return jangkar("lengkapi");
    case "KD-8":
      return `${dasar}/pengaturan/musim`;
    case "KD-9": {
      const nomor = [...new Set((m.no_bukti_ganda ?? []).map((n) => n.trim()).filter(Boolean))];
      return nomor.length === 1 ? hrefBuku(dasar, "transaksi", { cari: nomor[0] }) : hrefBuku(dasar, "transaksi");
    }
    case "KD-5":
    case "KD-7":
    case "KD-10":
      return null;
  }
}
