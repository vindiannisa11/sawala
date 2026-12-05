/**
 * Proyektor Laporan › Riwayat harga jual (AK-3; rancangan Tahap 4 §5.2, §6.3; keputusan kritik: akuntansi W-1 no. 5).
 *
 * Murni. Gerbang L (halaman dan tautan Buku › Penjualan, sama dengan `buku/akses.ts`). Satu baris per baris mesin AK-3
 * (musim produksi), termasuk yang beratnya 0 dengan nilai null; layar menyaring sendiri.
 */
import { jumlahDari } from "@/inti/hitung/bantu";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { dasarUsaha } from "@/inti/tampil/dashboard/tujuan";
import type { DtoHargaJual } from "./jenis";
import { bolehLaporan } from "./gerbang";
import { hrefPenjualan } from "./tujuan";

/** Riwayat harga jual; null tanpa L. */
export function potongHargaJual(p: Penonton, hasil: HasilDashboard): DtoHargaJual | null {
  if (!bolehLaporan(p, "harga_jual")) return null;
  const dasar = dasarUsaha(p.usaha_id);
  const nama = new Map(hasil.data.siklus.map((s) => [s.id, s.nama]));
  const href = bolehLaporan(p, "harga_jual.href");
  const baris = hasil.inti.arus_kas.harga_jual;
  return {
    musim: baris.map((r) => ({
      siklus_id: r.siklus_id,
      nama: nama.get(r.siklus_id) ?? "",
      berat_kg: r.berat_kg,
      rata_rata: r.rata_rata,
      tertinggi: r.tertinggi,
      terendah: r.terendah,
      bersih_per_kg: r.bersih_per_kg,
      href: href ? hrefPenjualan(dasar, r.siklus_id) : null,
    })),
    belum_ada_penjualan: jumlahDari(baris, (r) => r.berat_kg) === 0,
  };
}
