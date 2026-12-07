/**
 * Label status. Mesin hitung hanya mengeluarkan KODE; label dipilih saat ditampilkan.
 * - LABEL_SAWALA: kata-kata layar Sawala (ATURAN 19 nomor 13).
 * - LABEL_EXCEL: kata-kata persis rumus Excel. Uji kecocokan membandingkan lewat peta ini.
 *
 * Label modul (misalnya fase tanaman) berada di modulnya, dengan bentuk yang sama.
 */
import type {
  StatusKiriman,
  StatusJatah,
  StatusHutang,
  StatusStok,
  StatusAnggaran,
  StatusBelumDiklasifikasi,
  KeteranganBagiHasil,
  StatusSorotan,
  StatusKontrol,
  StatusNeraca,
  SumberDana,
  StatusTransaksi,
  JenisAkuntansi,
  PerlakuanRugi,
  TerkaitHutang,
} from "./jenis";

/** Kelompok label dan kodenya. */
export type KodeLabel = {
  status_kiriman: StatusKiriman;
  status_jatah: StatusJatah;
  status_hutang: StatusHutang;
  status_stok: StatusStok;
  status_anggaran: StatusAnggaran;
  status_belum_diklasifikasi: StatusBelumDiklasifikasi;
  keterangan_bagi_hasil: KeteranganBagiHasil;
  status_sorotan: StatusSorotan;
  status_kontrol: StatusKontrol;
  status_neraca: StatusNeraca;
  sumber_dana: SumberDana;
  status_transaksi: StatusTransaksi;
  jenis_akuntansi: JenisAkuntansi;
  perlakuan_rugi: PerlakuanRugi;
  golongan_hutang: TerkaitHutang;
};

export type PetaLabel = { [K in keyof KodeLabel]: Record<KodeLabel[K], string> };
export type GayaLabel = "sawala" | "excel";

export const LABEL_SAWALA: PetaLabel = {
  status_kiriman: { lunas: "Lunas", berjalan: "Berjalan" },
  status_jatah: { dalam_jatah: "Dalam jatah", melebihi_jatah: "Melebihi jatah", jatah_kosong: "Jatah belum diisi" },
  status_hutang: { lunas: "Lunas", dicicil: "Dicicil", belum_bayar: "Belum Bayar" },
  status_stok: {
    isi_kemasan_kosong: "Isi kemasan belum diketahui",
    belum_dibeli: "Belum dibeli",
    minus: "Minus",
    menipis: "Menipis",
    aman: "Aman",
  },
  status_anggaran: {
    piutang: "Piutang",
    rencana_belum_lengkap: "Rencana belum lengkap",
    tidak_dianggarkan: "Tidak dianggarkan",
    belum_terealisasi: "Belum terealisasi",
    nihil: "-",
    melebihi: "Melebihi",
    sesuai: "Sesuai rencana",
    hampir_habis: "Hampir habis",
    dalam_rencana: "Dalam rencana",
  },
  status_belum_diklasifikasi: { perlu_diklasifikasi: "Perlu diklasifikasi", belum_dirinci: "Belum dirinci", nihil: "-" },
  keterangan_bagi_hasil: {
    belum_ditutup: "Musim belum ditutup",
    rugi_dibawa: "Rugi dibawa ke musim berikutnya",
    rugi_ditanggung_pemodal: "Rugi ditanggung Pemodal",
    rugi_dibagi_porsi: "Rugi dibagi sesuai porsi",
    laba_menutup_rugi: "Laba sesudah menutup rugi sebelumnya",
    siap_dibagi: "Siap dibagi",
  },
  status_sorotan: { kritis: "KRITIS", perhatian: "PERHATIAN", ok: "OK", info: "INFO" },
  status_kontrol: { ok: "OK", cek: "CEK" },
  status_neraca: { seimbang: "SEIMBANG", selisih: "SELISIH" },
  sumber_dana: { kas_pemodal: "Kas Pemodal", dana_operasional: "Dana Operasional Pengelola" },
  status_transaksi: { lunas: "Lunas", dp: "DP", kasbon: "Kasbon", belum_bayar: "Belum Bayar", cicilan_hutang: "Cicilan Hutang" },
  jenis_akuntansi: {
    investasi: "Investasi",
    biaya_usahatani: "Biaya Usahatani",
    biaya_umum: "Biaya Umum",
    piutang_pengelola: "Piutang Pengelola",
  },
  perlakuan_rugi: {
    dibawa: "Dibawa ke musim berikutnya",
    ditanggung_pemodal: "Ditanggung Pemodal",
    dibagi_porsi: "Dibagi sesuai porsi",
  },
  golongan_hutang: { tanah: "Hutang pembelian tanah", sewa: "Hutang sewa lahan", lainnya: "Hutang lainnya" },
};

/** Kata-kata rumus Excel (dump literals). Kode yang tidak ada di Excel memakai label Sawala. */
export const LABEL_EXCEL: PetaLabel = {
  ...LABEL_SAWALA,
  status_jatah: { dalam_jatah: "Dalam batas", melebihi_jatah: "Melebihi batas", jatah_kosong: "Batas belum diisi" },
  status_hutang: { lunas: "Lunas", dicicil: "DP", belum_bayar: "Belum Bayar" },
  status_stok: { ...LABEL_SAWALA.status_stok, isi_kemasan_kosong: "Isi kemasan ?" },
  status_anggaran: { ...LABEL_SAWALA.status_anggaran, rencana_belum_lengkap: "Rencana ?" },
  keterangan_bagi_hasil: { ...LABEL_SAWALA.keterangan_bagi_hasil, belum_ditutup: "Musim belum selesai" },
  sumber_dana: { kas_pemodal: "Kas", dana_operasional: "Dana Operasional Pengelola" },
};

export function label<K extends keyof KodeLabel>(kelompok: K, kode: KodeLabel[K], gaya: GayaLabel = "sawala"): string {
  const peta = (gaya === "excel" ? LABEL_EXCEL : LABEL_SAWALA)[kelompok] as Record<KodeLabel[K], string>;
  return peta[kode];
}

/** Baris ringkasan sorotan (Dashboard B4). */
export function teksRingkasanSorotan(r: { kritis: number; perhatian: number }, gaya: GayaLabel = "sawala"): string {
  const excel = gaya === "excel";
  const ekor = excel ? ", lihat Sorotan & Peringatan" : "";
  if (r.kritis > 0 && excel) return `⚠ ${r.kritis} hal KRITIS dan ${r.perhatian} hal PERHATIAN${ekor}`;
  // Sawala: kalimat biasa tanpa huruf kapital (gap A3, §9).
  if (r.kritis > 0) return r.perhatian > 0 ? `${r.kritis} hal kritis dan ${r.perhatian} hal perlu perhatian` : `${r.kritis} hal kritis`;
  if (r.perhatian > 0) return `${excel ? "● " : ""}${r.perhatian} hal perlu perhatian${ekor}`;
  return `${excel ? "✓ " : ""}Semua indikator aman`;
}
