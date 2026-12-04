/**
 * Potongan layar Buku › Hutang dan detail hutang (rancangan Tahap 2 §4, §6.0; alur S13; ATURAN HT-1..6, SR-1).
 *
 * Murni dan aman untuk klien (K-8): hanya `import type` dari `@/inti/akses`. Hasil hitung tidak dikirim ke klien; yang
 * dikirim hanya DTO di bawah (daftar kolom tetap, diuji di uji/tampil/buku.test.ts).
 *
 * Daftar hutang dan angkanya (HT-1..5) terlihat oleh Pengelola (RANCANGAN §3.2 "melihat saja"). Baris pembayaran
 * (cicilan) adalah transaksi, jadi hanya yang lolos aturan `transaksiTerlihat` yang masuk DTO (§6.0, Kritik 8). Aturan
 * itu disuntikkan pemanggil (`terlihat`), agar berkas ini tetap murni.
 */
import type { HasilHitungUsaha } from "@/inti/akses";
import type { StatusHutang, SumberDana, Tanggal, TerkaitHutang } from "@/inti/hitung/jenis";
import { nilaiTransaksi } from "@/inti/hitung/indeks";
import { bandingTanggal, selisihHari, urutkan } from "@/inti/hitung/bantu";
import { label } from "@/inti/hitung/label";

export const KOLOM_TAMPIL_HUTANG = ["hutang", "total_sisa", "jatuh_tempo_terdekat", "banyak_tanpa_jatuh_tempo", "sisa_per_golongan", "boleh_kelola"] as const;
export const KOLOM_HUTANG_TAMPIL = [
  "id",
  "tanggal",
  "pihak",
  "uraian",
  "golongan",
  "golongan_label",
  "jumlah_awal",
  "dibayar",
  "sisa",
  "kelebihan_bayar",
  "status",
  "status_label",
  "jatuh_tempo",
  "sisa_hari",
  "tanda_tempo",
  "lahan",
  "tahun_usaha",
  "dari_dp",
] as const;
export const KOLOM_DETAIL_HUTANG = ["hutang", "catatan", "cicilan", "ada_tersembunyi", "boleh_kelola"] as const;
export const KOLOM_CICILAN = ["id", "tanggal", "no_bukti", "jumlah", "sumber_dana", "sumber_label", "uraian", "dibayar_ke"] as const;

/** Tanda jatuh tempo (SR-1): lewat, ≤ ambang kritis, ≤ ambang perhatian. */
export type TandaTempo = "lewat" | "kritis" | "perhatian" | null;

export type HutangTampil = {
  id: string;
  tanggal: Tanggal;
  pihak: string;
  uraian: string | null;
  /** HT-6 */
  golongan: TerkaitHutang;
  golongan_label: string;
  jumlah_awal: number;
  /** HT-1 */
  dibayar: number;
  /** HT-2 (bisa negatif: lebih bayar). */
  sisa: number;
  /** maks(0, −HT-2): ditampilkan "Kelebihan bayar" (alur U-32). */
  kelebihan_bayar: number;
  /** HT-3 */
  status: StatusHutang;
  status_label: string;
  jatuh_tempo: Tanggal | null;
  /** Hari menuju jatuh tempo (negatif = lewat); null bila tanpa jatuh tempo atau sudah lunas. */
  sisa_hari: number | null;
  tanda_tempo: TandaTempo;
  /** Kode lahan, atau null (Umum). */
  lahan: string | null;
  tahun_usaha: string | null;
  /** Dibuat dari transaksi DP ("Buat hutang sisa"). */
  dari_dp: boolean;
};

export type TampilHutang = {
  hutang: HutangTampil[];
  /** HT-4 */
  total_sisa: number;
  /** HT-5 */
  jatuh_tempo_terdekat: Tanggal | null;
  banyak_tanpa_jatuh_tempo: number;
  /** HT-6: Σ sisa per golongan (hanya golongan yang punya hutang). */
  sisa_per_golongan: { golongan: TerkaitHutang; label: string; nilai: number }[];
  boleh_kelola: boolean;
};

export type CicilanTampil = {
  id: string;
  tanggal: Tanggal;
  no_bukti: string;
  /** TX-1; null bila belum diketahui. */
  jumlah: number | null;
  sumber_dana: SumberDana;
  sumber_label: string;
  uraian: string | null;
  dibayar_ke: string | null;
};

export type TampilDetailHutang = {
  hutang: HutangTampil;
  catatan: string | null;
  /** Pembayaran yang boleh dilihat pengguna, terbaru dulu. */
  cicilan: CicilanTampil[];
  /** Ada pembayaran yang tidak boleh dilihat (HT-1 tetap memuatnya). */
  ada_tersembunyi: boolean;
  boleh_kelola: boolean;
};

type HasilHutangMasuk = Pick<HasilHitungUsaha, "data" | "inti">;

/** Baris transaksi pembayaran yang diperlukan detail hutang (kolom baris DB). */
export type BarisCicilanMasuk = {
  id: string;
  tanggal: Tanggal;
  no_bukti: string;
  jumlah: number | null;
  kuantitas: number | null;
  harga_satuan: number | null;
  sumber_dana: SumberDana;
  uraian: string | null;
  dibayar_ke: string | null;
  dibuat_oleh: string | null;
  hutang_id: string | null;
  status: string;
};

function tandaTempo(sisaHari: number | null, ambang: { hutang_kritis_hari: number; hutang_perhatian_hari: number }): TandaTempo {
  if (sisaHari == null) return null;
  if (sisaHari < 0) return "lewat";
  if (sisaHari <= ambang.hutang_kritis_hari) return "kritis";
  if (sisaHari <= ambang.hutang_perhatian_hari) return "perhatian";
  return null;
}

function satuHutang(hasil: HasilHutangMasuk, hariIni: Tanggal, id: string): HutangTampil | null {
  const { data, inti } = hasil;
  const h = data.hutang.find((x) => x.id === id);
  const r = inti.hutang.hutang.find((x) => x.hutang_id === id);
  if (!h || !r) return null;
  const ambang = data.pengaturan.ambang_sorotan;
  const sisa_hari = r.sisa > 0 && r.jatuh_tempo ? selisihHari(hariIni, r.jatuh_tempo) : null;
  const unit = h.unit_id ? data.unit.find((u) => u.id === h.unit_id) : undefined;
  const th = h.tahun_usaha_id ? data.tahun_usaha.find((t) => t.id === h.tahun_usaha_id) : undefined;
  return {
    id: h.id,
    tanggal: h.tanggal,
    pihak: h.pihak,
    uraian: h.uraian,
    golongan: r.golongan,
    golongan_label: label("golongan_hutang", r.golongan),
    jumlah_awal: h.jumlah_awal,
    dibayar: r.dibayar,
    sisa: r.sisa,
    kelebihan_bayar: r.sisa < 0 ? -r.sisa : 0,
    status: r.status,
    status_label: label("status_hutang", r.status),
    jatuh_tempo: h.jatuh_tempo,
    sisa_hari,
    tanda_tempo: tandaTempo(sisa_hari, ambang),
    lahan: unit?.kode ?? null,
    tahun_usaha: th?.nama ?? null,
    dari_dp: !!h.transaksi_asal_id,
  };
}

/**
 * Daftar hutang: belum lunas dulu (jatuh tempo terdekat, tanpa jatuh tempo di belakang), lalu yang lunas (terbaru dulu).
 */
export function potongHutang(hasil: HasilHutangMasuk, hariIni: Tanggal, akses: { bolehKelola: boolean }): TampilHutang {
  const { inti } = hasil;
  const semua = hasil.data.hutang.map((h) => satuHutang(hasil, hariIni, h.id)).filter((x): x is HutangTampil => x !== null);
  const terbuka = urutkan(
    semua.filter((h) => h.sisa > 0),
    (a, b) => (a.jatuh_tempo && b.jatuh_tempo ? bandingTanggal(a.jatuh_tempo, b.jatuh_tempo) : a.jatuh_tempo ? -1 : b.jatuh_tempo ? 1 : bandingTanggal(a.tanggal, b.tanggal)),
  );
  const lunas = urutkan(
    semua.filter((h) => h.sisa <= 0),
    (a, b) => bandingTanggal(b.tanggal, a.tanggal),
  );
  const golongan = (["tanah", "sewa", "lainnya"] as const).filter((g) => semua.some((h) => h.golongan === g));
  return {
    hutang: [...terbuka, ...lunas],
    total_sisa: inti.hutang.total_sisa,
    jatuh_tempo_terdekat: inti.hutang.jatuh_tempo_terdekat,
    banyak_tanpa_jatuh_tempo: inti.hutang.banyak_tanpa_jatuh_tempo,
    sisa_per_golongan: golongan.map((g) => ({ golongan: g, label: label("golongan_hutang", g), nilai: inti.hutang.sisa_per_golongan[g] })),
    boleh_kelola: akses.bolehKelola,
  };
}

/**
 * Detail satu hutang. `cicilan` = semua transaksi hidup yang menunjuk hutang ini (dari pemanggil); hanya yang lolos
 * `terlihat` (aturan `transaksiTerlihat` untuk pengguna ini) yang masuk DTO. null bila hutang tidak ada.
 */
export function potongDetailHutang(
  hasil: HasilHutangMasuk,
  hariIni: Tanggal,
  hutang_id: string,
  cicilan: readonly BarisCicilanMasuk[],
  akses: { bolehKelola: boolean; terlihat: (t: BarisCicilanMasuk) => boolean; /** Dari baris DB (DataHitung tidak memuatnya). */ catatan?: string | null },
): TampilDetailHutang | null {
  const h = satuHutang(hasil, hariIni, hutang_id);
  if (!h) return null;
  const milik = cicilan.filter((t) => t.hutang_id === hutang_id && t.status === "cicilan_hutang");
  const tampak = milik.filter((t) => akses.terlihat(t));
  const urut = urutkan(tampak, (a, b) => bandingTanggal(b.tanggal, a.tanggal));
  return {
    hutang: h,
    catatan: akses.catatan ?? null,
    cicilan: urut.map((t) => ({
      id: t.id,
      tanggal: t.tanggal,
      no_bukti: t.no_bukti,
      jumlah: nilaiTransaksi(t),
      sumber_dana: t.sumber_dana,
      sumber_label: label("sumber_dana", t.sumber_dana),
      uraian: t.uraian,
      dibayar_ke: t.dibayar_ke,
    })),
    ada_tersembunyi: tampak.length < milik.length,
    boleh_kelola: akses.bolehKelola,
  };
}
