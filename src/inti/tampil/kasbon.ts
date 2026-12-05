/**
 * Potongan layar Kasbon pribadi (Lainnya › Kasbon pribadi; RANCANGAN §7.2 "Lainnya", §3.3 "kasbon pribadi selalu
 * terlihat"; rancangan Tahap 2 §4). Tidak mengimpor `server-only` (K-8), tetapi memakai lapisan akses: hanya server.
 *
 * - Saldo piutang Pengelola = KA-7 (`inti.kartu.piutang_pengelola.nilai`), satu angka, selalu terlihat.
 * - Belanja pribadi minggu ini = DO-10 minggu berjalan (`inti.dana.per_minggu`, K-11) dibanding jatah per minggu.
 * - Baris kasbon pribadi: transaksi hidup ber-sub kategori jenis `piutang_pengelola` yang boleh dilihat pengguna
 *   (`A.transaksiTerlihat`: Pemodal semua; Pengelola entri sendiri dan baris dana operasional, atau semua dengan
 *   sakelar "lihat semua transaksi"). Baris Kas Pemodal yang tidak terlihat tidak muncul sama sekali.
 * - Potongan saat bagi hasil (rancangan Tahap 4 D-5): satu baris turunan per musim ditutup, selalu terlihat.
 */
import * as A from "@/inti/akses";
import type { HasilHitungUsaha } from "@/inti/akses";
import { seninDari, type Tanggal } from "@/inti/hitung";
import { formatRupiah } from "@/inti/angka";
import { teksDipotongKasbon } from "@/inti/tampil/laporan/teks";

export type BarisKasbonPribadi = {
  id: string;
  tanggal: Tanggal;
  no_bukti: string;
  /** Uraian, atau nama sub kategori bila uraian kosong. */
  judul: string;
  /** Nama sub kategori. */
  sub: string;
  /** TX-1; null bila belum diketahui. */
  nilai: number | null;
  /** Keterangan kecil: "Kas Pemodal" bila bukan dana operasional. */
  catatan: string | null;
  href: string;
};

export type KelompokKasbon = { baris: BarisKasbonPribadi[]; total: number };

export type PotonganKasbonPribadi = {
  /** KA-7 */
  piutang: number;
  /** Senin minggu berjalan. */
  senin: Tanggal;
  /** Jatah pribadi per minggu dari Parameter; null bila belum diisi. */
  jatah_per_minggu: number | null;
  /** DO-10 minggu berjalan (K-11). */
  pribadi_minggu_ini: number;
  minggu_ini: KelompokKasbon;
  sebelumnya: KelompokKasbon & { banyak: number };
};

/** Satu baris turunan "Dipotong dari bagi hasil" (rancangan Tahap 4 D-5). */
export type BarisPotongBagiHasil = {
  siklus_id: string;
  nama: string;
  tanggal: Tanggal | null;
  /** "Dipotong dari bagi hasil {musim} · −Rp X" (`teksDipotongKasbon`). */
  teks: string;
  /** Piutang dipotong (BH-7), selalu > 0. */
  nilai: number;
};

/** Baris basis data yang dibutuhkan (perlu `dibuat_oleh` untuk aturan terlihat). */
export type TransaksiKasbon = Pick<
  A.BarisTransaksi,
  "id" | "tanggal" | "no_bukti" | "sub_kategori_id" | "uraian" | "jumlah" | "kuantitas" | "harga_satuan" | "sumber_dana" | "dibuat_oleh" | "dibuat_pada"
>;

/** Baris "sebelumnya" paling banyak sekian (yang terbaru); total tetap atas semua baris terlihat. */
export const BATAS_KASBON_SEBELUMNYA = 50;

/**
 * @param transaksi baris transaksi hidup dari basis data (boleh semua transaksi atau hanya sub pribadi); fungsi ini
 *   sendiri yang memilih sub `piutang_pengelola` dan menyaring dengan `A.transaksiTerlihat`.
 */
export function potongKasbonPribadi(kx: A.Konteks, hasil: HasilHitungUsaha, transaksi: TransaksiKasbon[], hariIni: Tanggal): PotonganKasbonPribadi {
  const senin = seninDari(hariIni);
  const subPribadi = new Map(hasil.data.sub_kategori.filter((s) => s.jenis === "piutang_pengelola").map((s) => [s.id, s.nama]));
  const terlihat = transaksi
    .filter((t) => t.sub_kategori_id && subPribadi.has(t.sub_kategori_id) && A.transaksiTerlihat(kx, t))
    .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : a.dibuat_pada < b.dibuat_pada ? 1 : a.dibuat_pada > b.dibuat_pada ? -1 : 0));

  const ke = (t: TransaksiKasbon): BarisKasbonPribadi => {
    const sub = subPribadi.get(t.sub_kategori_id!) ?? "";
    const nilai = t.jumlah ?? (t.kuantitas != null && t.harga_satuan != null ? t.kuantitas * t.harga_satuan : null);
    return {
      id: t.id,
      tanggal: t.tanggal,
      no_bukti: t.no_bukti,
      judul: t.uraian?.trim() || sub,
      sub,
      nilai,
      catatan: t.sumber_dana === "kas_pemodal" ? "Kas Pemodal" : null,
      href: `/k/${kx.usaha_id}/catatan/belanja/${t.id}`,
    };
  };
  const jumlah = (d: BarisKasbonPribadi[]) => d.reduce((n, b) => n + (b.nilai ?? 0), 0);

  const ini = terlihat.filter((t) => t.tanggal >= senin).map(ke);
  const lalu = terlihat.filter((t) => t.tanggal < senin).map(ke);
  const pekan = hasil.inti.dana.per_minggu.find((m) => m.minggu === senin);

  return {
    piutang: hasil.inti.kartu.piutang_pengelola.nilai,
    senin,
    jatah_per_minggu: hasil.data.pengaturan.jatah_pribadi_per_minggu,
    pribadi_minggu_ini: pekan?.pribadi ?? 0,
    minggu_ini: { baris: ini, total: jumlah(ini) },
    sebelumnya: { baris: lalu.slice(0, BATAS_KASBON_SEBELUMNYA), total: jumlah(lalu), banyak: lalu.length },
  };
}

/**
 * Rancangan Tahap 4 D-5 (gerbang `kasbon.dipotong` = selalu; kritik bocor B-1 diterima): satu baris turunan per musim
 * ditutup dengan piutang dipotong > 0, bertanggal tanggal tutup, terbaru dulu.
 * Hanya nama musim, tanggal, dan BH-7 "dipotong"; tidak ada angka bagi hasil lain. Murni; fungsi terpisah agar kunci
 * `PotonganKasbonPribadi` (diuji `uji/tampil/stok.test.ts`) tidak berubah.
 */
export function potongKasbonDipotong(hasil: Pick<HasilHitungUsaha, "data" | "inti">): BarisPotongBagiHasil[] {
  const namaSiklus = new Map(hasil.data.siklus.map((s) => [s.id, s.nama]));
  const out: BarisPotongBagiHasil[] = [];
  for (const m of hasil.inti.bagi_hasil.musim) {
    // D-5 (pemilik): hanya potongan > 0 (setelah dibulatkan); bagian rugi yang menambah piutang tidak ditampilkan.
    if (!m.ditutup || !(Math.round(m.piutang_dipotong ?? 0) > 0)) continue;
    const nama = namaSiklus.get(m.siklus_id) ?? "";
    const teks = teksDipotongKasbon(nama, m.piutang_dipotong);
    if (teks) out.push({ siklus_id: m.siklus_id, nama, tanggal: m.tanggal_tutup, teks, nilai: m.piutang_dipotong ?? 0 });
  }
  return out.sort((a, b) => ((a.tanggal ?? "") < (b.tanggal ?? "") ? 1 : (a.tanggal ?? "") > (b.tanggal ?? "") ? -1 : 0));
}

/** Teks ringkas untuk menu Lainnya. */
export function teksSaldoPiutang(piutang: number): string {
  return `Saldo piutang ${formatRupiah(piutang)}, dipotong saat bagi hasil`;
}
