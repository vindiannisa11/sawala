/**
 * Proyektor Laporan › Tenaga kerja (rancangan Tahap 4 §5.2, §6.3, D-3).
 *
 * Murni. Halaman bergerbang T (D-3): tanpa T seluruh DTO null, sehingga angka kegiatan tidak sampai ke penonton yang
 * halamannya tertutup. Di dalam halaman, bagian kegiatan selalu ada (`tk.kegiatan`), sedangkan upah dan kasbon upah
 * mewarisi gerbangnya sendiri (`tk.upah`, `tk.kasbon` = T).
 */
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { dasarUsaha, hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import type { DtoTenagaKerja } from "./jenis";
import { bolehHalaman, bolehLaporan } from "./gerbang";

export const TEKS_TANPA_JENIS = "Tanpa jenis";
export const TEKS_TANPA_LAHAN = "Tanpa lahan";

/** Tenaga kerja; null bila halaman tertutup. */
export function potongTenagaKerja(p: Penonton, hasil: HasilDashboard): DtoTenagaKerja | null {
  if (!bolehHalaman(p, "tenaga_kerja") || !bolehLaporan(p, "tk.kegiatan")) return null;
  const tk = hasil.inti.tenaga_kerja;
  const dasar = dasarUsaha(p.usaha_id);
  const namaJenis = new Map(hasil.data.jenis_kegiatan.map((j) => [j.id, j.nama]));
  const kodeUnit = new Map(hasil.data.unit.map((u) => [u.id, u.kode]));
  return {
    kegiatan: {
      awal: tk.awal_periode,
      orang_hok: tk.orang_hok_tercatat,
      harian: tk.orang_hok_harian,
      hari_kerja: tk.hari_kerja,
      olah_per_1000: tk.olah_lahan_per_1000,
      per_jenis: tk.per_jenis.map((j) => ({
        nama: j.jenis_kegiatan_id == null ? TEKS_TANPA_JENIS : (namaJenis.get(j.jenis_kegiatan_id) ?? TEKS_TANPA_JENIS),
        orang_hok: j.orang_hok,
        porsi: j.porsi,
        tanpa_jenis: j.jenis_kegiatan_id == null,
      })),
      total_per_jenis: tk.total_per_jenis,
      per_lahan: tk.orang_hok_per_unit.map((u) => ({
        kode: u.unit_id == null ? TEKS_TANPA_LAHAN : (kodeUnit.get(u.unit_id) ?? TEKS_TANPA_LAHAN),
        orang_hok: u.orang_hok,
        tanpa_lahan: u.unit_id == null,
      })),
    },
    upah: bolehLaporan(p, "tk.upah")
      ? {
          per_orang_hok: tk.upah_per_orang_hok,
          hok_dalam: tk.hok_dibayar_dalam_periode,
          hok_sebelum: tk.hok_dibayar_sebelum_periode,
          belum_dibayar: tk.belum_dibayar,
          perkiraan: tk.perkiraan_upah_belum_dicatat,
          href: hrefBuku(dasar, "kegiatan", { harian: "ya" }),
        }
      : null,
    kasbon: bolehLaporan(p, "tk.kasbon")
      ? { banyak: tk.kasbon.banyak, total: tk.kasbon.jumlah, tertua: tk.kasbon.tertua, href: hrefBuku(dasar, "transaksi", { cepat: "kasbon_terbuka" }) }
      : null,
  };
}
