/**
 * Panel Modul Tanaman di layar Hari ini (rancangan Tahap 2 K-15): umur tanaman (HST, PL-2), fase (PL-4) dan perkiraan
 * panen (PL-5) per lahan musim berjalan, serta jadwal timeline hari ini (TL-6). Fungsi murni atas hasil hitung modul;
 * keluarannya DTO kecil (`PanelModulHariIni`) tanpa hasil hitung mentah.
 *
 * Tanggal tanam dan timeline baru dicatat di Tahap 5 (K-12), jadi sampai saat itu panel kosong: fungsi ini
 * mengembalikan null bila tidak ada lahan bertanggal tanam dan tidak ada jadwal hari ini, sehingga layar tidak
 * menampilkan kartu kosong.
 *
 * Batas kontrak: `HasilTanaman` hanya memuat `fase_id` (bukan nama fase dari data) dan `timeline_id` (bukan teks
 * kegiatan timeline). Karena itu fase berkode 'fase' tampil tanpa nama (null) dan baris jadwal memakai uraian umum.
 * Untuk menampilkan namanya, kontrak `LayarModul.panelHariIni` perlu ikut menerima data modul (dicatat di serah L1).
 */
import type { JadwalPanelModul, PanelModulHariIni, UnitPanelModul } from "../../../inti/kontrak/modul";
import type { Tanggal } from "../../../inti/hitung/jenis";
import type { HasilTanaman, PantauUnit } from "../hitung/jenis";
import { labelTanaman } from "../hitung/label";

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** '2027-02-14' → '14 Feb'. */
function tanggalPendek(t: Tanggal): string {
  const [, m, d] = t.split("-").map(Number);
  return `${d} ${BULAN[m - 1] ?? ""}`.trim();
}

function angka(n: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(n);
}

/** Keterangan panen singkat dari PL-5; null bila belum diketahui. */
function teksPanen(p: PantauUnit["panen"]): string | null {
  if (p.status === "belum_diketahui") return null;
  const label = labelTanaman("status_panen", p.status);
  if (p.status === "menuju_panen" && p.mulai) {
    const sisa = p.hari_menuju != null ? `, ${p.hari_menuju} hari lagi` : "";
    return `${label} mulai ${tanggalPendek(p.mulai)}${sisa}`;
  }
  if (p.status === "sedang_panen" && p.selesai) return `${label} sampai ${tanggalPendek(p.selesai)}`;
  return label;
}

/** Label fase PL-4; kode 'fase' memakai nama dari data yang tidak ada di hasil hitung (lihat komentar berkas). */
function teksFase(f: PantauUnit["fase"]): string | null {
  return f.kode === "fase" ? null : labelTanaman("fase", f.kode);
}

export function panelHariIni(hasil: HasilTanaman | null, hariIni: Tanggal): PanelModulHariIni | null {
  if (!hasil) return null;
  const unit: UnitPanelModul[] = (hasil.pantau?.unit ?? [])
    .filter((u) => u.tanggal_tanam != null)
    .map((u) => ({ unit_id: u.unit_id, umur: u.hst, fase: teksFase(u.fase), panen: teksPanen(u.panen) }));
  const jadwal: JadwalPanelModul[] = (hasil.jadwal?.jadwal ?? [])
    .filter((j) => j.tanggal === hariIni)
    .map((j) => {
      const rinci: string[] = [];
      if (j.kebutuhan_bahan != null) rinci.push(`kebutuhan bahan ${angka(j.kebutuhan_bahan)}`);
      if (j.hok != null) rinci.push(`${angka(j.hok)} HOK`);
      return { unit_id: j.unit_id, uraian: "Kegiatan dari timeline", keterangan: rinci.length ? rinci.join(" · ") : null };
    });
  if (!unit.length && !jadwal.length) return null;
  return { judul: "Tanaman", unit, jadwal, catatan: null };
}
