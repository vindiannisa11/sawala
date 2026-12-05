/**
 * Penggerak simulasi dua musim untuk uji di luar mesin (rancang-tahap4 §8.1): langkah A → tutup s1 → C → tutup s2 → E0 →
 * B1 → B2, sama dengan `jalankan()` di `uji/hitung/simulasi-dua-musim.test.ts` (tutup pada hariIni = tanggal tutup, lewat
 * bolak-balik simpanan JSON seperti aplikasi). Dipakai uji paritas DTO Laporan untuk musim yang sudah ditutup.
 *
 * Catatan: s1 harus ditutup SEBELUM entri langkah C dicatat. U4 bertanggal mundur ke masa s1 tetapi dicatat sesudah s1
 * ditutup, jadi masuk LB-8 s2; menutup s1 sesudah C memberi angka s1 yang lain dari HARAPAN_*.
 */
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungInti,
  hitungIntiDariKonteks,
  susunTutupBuku,
  tulisAngkaTutupBuku,
  type DataHitung,
  type Id,
  type PengaturanHitung,
  type Tanggal,
} from "@/inti/hitung";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import {
  HARI_INI_LANGKAH,
  KIRIMAN_SIMULASI,
  PEMBAYARAN_SIMULASI,
  PENJUALAN_SIMULASI,
  TRANSAKSI_SIMULASI,
  TUTUP_SIMULASI,
  dataHitungSimulasi,
  kirimanSimulasi,
  pembayaranSimulasi,
  penjualanSimulasi,
  transaksiSimulasi,
  type LangkahCatat,
  type LangkahSimulasi,
} from "./simulasi-dua-musim";

/** Tutup buku pada hariIni = tanggal tutup, lewat tulis/baca JSON; siklus ikut berstatus ditutup. */
export function tutupSimulasi(d: DataHitung, siklus_id: Id, tanggal: Tanggal): DataHitung {
  const k = buatKonteksHitung(d, { hariIni: tanggal, setia: false });
  const r = susunTutupBuku(k, hitungIntiDariKonteks(k), siklus_id, tanggal);
  if (!r.boleh) throw new Error(`Tutup buku ${siklus_id} ditolak: ${r.alasan}`);
  const angka = bacaAngkaTutupBuku(tulisAngkaTutupBuku(r.angka));
  return {
    ...d,
    siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "ditutup", tanggal_tutup: tanggal } : s)),
    tutup_buku: [...d.tutup_buku, { id: `tb-${siklus_id}`, siklus_id, tanggal_tutup: tanggal, angka, transaksi_dicakup: r.transaksi_dicakup }],
  };
}

/** Menambah entri skenario yang dicatat pada langkah `langkah`. */
export function catatLangkahSimulasi(d: DataHitung, langkah: LangkahCatat): DataHitung {
  return {
    ...d,
    transaksi: [...d.transaksi, ...TRANSAKSI_SIMULASI.filter((b) => b.langkah === langkah).map(transaksiSimulasi)],
    dana_operasional: [...d.dana_operasional, ...KIRIMAN_SIMULASI.filter((x) => x.langkah === langkah).map(kirimanSimulasi)],
    penjualan: [...d.penjualan, ...PENJUALAN_SIMULASI.filter((x) => x.langkah === langkah).map(penjualanSimulasi)],
  };
}

export function bayarSimulasi(d: DataHitung, kode: "B1" | "B2"): DataHitung {
  const b = PEMBAYARAN_SIMULASI.find((x) => x.kode === kode)!;
  return { ...d, pembayaran_bagi_hasil: [...d.pembayaran_bagi_hasil, pembayaranSimulasi(b)] };
}

/** DataHitung tiap langkah skenario utama (atau varian pengaturan untuk seluruh jalannya). */
export function dataLangkahSimulasi(pengaturan: Partial<PengaturanHitung> = {}): Record<LangkahSimulasi, DataHitung> {
  const A = dataHitungSimulasi("A", pengaturan);
  const B = tutupSimulasi(A, "s1", TUTUP_SIMULASI.s1);
  const C = catatLangkahSimulasi(B, "C");
  const D = tutupSimulasi(C, "s2", TUTUP_SIMULASI.s2);
  const E0 = catatLangkahSimulasi(D, "E0");
  const E1 = bayarSimulasi(E0, "B1");
  const E2 = bayarSimulasi(E1, "B2");
  return { A, B, C, D, E0, E1, E2 };
}

/** HasilDashboard (mode Sawala) atas data satu langkah, pada hariIni langkah itu. */
export function hasilDashboardSimulasi(data: DataHitung, hariIni: Tanggal): HasilDashboard {
  return { data, inti: hitungInti(data, { hariIni, setia: false }), modul: null };
}

export function hasilLangkahSimulasi(data: Record<LangkahSimulasi, DataHitung>, l: LangkahSimulasi): HasilDashboard {
  return hasilDashboardSimulasi(data[l], HARI_INI_LANGKAH[l]);
}
