/**
 * Proyektor Laporan › Kebutuhan dana (rancangan Tahap 4 §5.2, §6.3; keputusan kritik: akuntansi W-3).
 *
 * Murni. Gerbang N. `grafik` = potongan dashboard `potongKebutuhan`. Daftar hutang DN-1 memakai syarat mesin persis
 * (`kebutuhan-dana.ts`): jatuh tempo terisi, ≤ hariIni + 30 (yang sudah lewat ikut), dan sisa > 0 (keputusan 25), jadi
 * Σ daftar = DN-1 di kartu yang sama. Sisa rencana DN-2/DN-3 per sub kategori = maks(0, rencana − realisasi).
 */
import type { Id, PeranKategori, Tanggal } from "@/inti/hitung/jenis";
import { bandingTanggal, tambahHari, urutkan } from "@/inti/hitung/bantu";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { potongKebutuhan, type HasilDashboard } from "@/inti/tampil/dashboard/potong";
import { dasarUsaha } from "@/inti/tampil/dashboard/tujuan";
import type { DtoLaporanKebutuhan } from "./jenis";
import { bolehLaporan } from "./gerbang";

/** Kebutuhan dana; null tanpa N. */
export function potongLaporanKebutuhan(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal): DtoLaporanKebutuhan | null {
  if (!bolehLaporan(p, "kebutuhan")) return null;
  const grafik = potongKebutuhan(p, hasil);
  if (!grafik) return null;
  const dasar = dasarUsaha(p.usaha_id);
  const batas = tambahHari(hariIni, 30);
  const pihak = new Map(hasil.data.hutang.map((h) => [h.id, h.pihak]));
  const hutang_30 = urutkan(
    hasil.inti.hutang.hutang.filter((h) => h.jatuh_tempo != null && h.jatuh_tempo <= batas && h.sisa > 0),
    (a, b) => bandingTanggal(a.jatuh_tempo!, b.jatuh_tempo!),
  ).map((h) => ({
    pihak: pihak.get(h.hutang_id) ?? "",
    jatuh_tempo: h.jatuh_tempo!,
    sisa: h.sisa,
    href: `${dasar}/buku/hutang/${encodeURIComponent(h.hutang_id)}`,
  }));

  const peranKategori = new Map<Id, PeranKategori | null>(hasil.data.kategori.map((k) => [k.id, k.peran]));
  const namaSub = new Map(hasil.data.sub_kategori.map((s) => [s.id, s.nama]));
  const sisa = (peran: PeranKategori) =>
    hasil.inti.anggaran.per_sub_kategori
      .filter((s) => peranKategori.get(s.kategori_id) === peran && s.rencana > s.realisasi)
      .map((s) => ({ nama: namaSub.get(s.sub_kategori_id) ?? "", nilai: s.rencana - s.realisasi }));

  const laju = hasil.inti.dana.laju_per_hari;
  return {
    grafik,
    hutang_30,
    sisa_tk: sisa("tenaga_kerja"),
    sisa_saprodi: sisa("saprodi"),
    laju_per_hari: Number.isFinite(laju) ? laju : null,
    boleh_kirim: bolehLaporan(p, "kebutuhan.boleh_kirim"),
  };
}
