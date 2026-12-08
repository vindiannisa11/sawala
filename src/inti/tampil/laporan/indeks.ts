/**
 * Proyektor indeks `/laporan` (rancangan Tahap 4 §6.2, D-1, D-3; keputusan kritik: ux W-4, S-10).
 *
 * Murni. Butir = laporan yang halamannya terbuka bagi penonton (`bolehHalaman`), ditambah Stok saprodi (selalu) dan
 * Kelayakan (Tahap 5 D-25; hanya bila sakelar N terbuka). Penonton tanpa satu pun laporan (`daftarLaporan` kosong)
 * mendapat daftar kosong; layar menulis `TEKS_INDEKS_KOSONG`. Setiap kalimat dari `teks.ts`, atas angka yang memang
 * terbuka untuk butir itu (gerbang halamannya), sehingga baris indeks tidak membuka apa pun yang halamannya tutup.
 *
 * Kalimat Kelayakan milik modul: kait `LayarModul.ringkasLaporan(m, p, hariIni)` (D-25), dipanggil HANYA bila halaman kelayakan
 * terbuka bagi penonton. Inti tidak membaca hasil modul; tanpa kait (atau kait melempar) dipakai kalimat netral.
 *
 * Baris Tutup buku (Pemodal) menghitung butir wajib yang gagal untuk musim produksi terbuka paling awal pada T =
 * hariIni, memakai `periksaTutup` murni (tanpa sidik).
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import { buatKonteksHitung } from "@/inti/hitung/indeks";
import { periksaTutup } from "@/inti/catat/tutup/periksa";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { dasarUsaha } from "@/inti/tampil/dashboard/tujuan";
import type { DtoIndeksLaporan, KelompokLaporan, KodeLaporan } from "./jenis";
import { bolehHalaman, bolehLaporan, daftarLaporan, URUTAN_LAPORAN } from "./gerbang";
import { ambilModul } from "@/inti/kontrak/modul";
import { KELOMPOK_LAPORAN, NAMA_LAPORAN, TEKS_INDEKS_KELAYAKAN_KOSONG, URUTAN_KELOMPOK } from "./nama";
import {
  teksIndeksAnggaran,
  teksIndeksBagiHasil,
  teksIndeksHargaJual,
  teksIndeksKebutuhan,
  teksIndeksLaba,
  teksIndeksNeraca,
  teksIndeksStok,
  teksIndeksTenagaKerja,
  teksIndeksTutup,
} from "./teks";
import { hrefLaporan } from "./tujuan";
import { pilihMusimLaba } from "./laba";
import { musimTerbukaTutup } from "./tutup-buku";

/** Hasil hitung untuk indeks: bagian Dashboard ditambah data modul (untuk kait modul; inti tidak membacanya). */
export type HasilIndeksLaporan = HasilDashboard & { data_modul?: unknown };

/** Kalimat laporan milik modul (kait `ringkasLaporan`); {} bila tidak ada modul, kait, atau kait gagal. */
function ringkasModul(
  p: Penonton,
  hasil: HasilIndeksLaporan,
  hariIni: Tanggal,
  modul: string | null | undefined,
): Partial<Record<KodeLaporan, string>> {
  const kait = modul ? ambilModul(modul)?.layar?.ringkasLaporan : undefined;
  if (!kait) return {};
  try {
    return kait({ hasil: hasil.modul, data_modul: hasil.data_modul ?? null, data: hasil.data, inti: hasil.inti }, p, hariIni) ?? {};
  } catch {
    // Baris tambahan modul tidak boleh menjatuhkan indeks.
    return {};
  }
}

function ringkasTutup(hasil: HasilDashboard, hariIni: Tanggal): string {
  // Hanya musim terbuka: `pilihMusimTutup` jatuh ke musim yang ditutup paling akhir (W-3), dan P-1 pasti gagal di sana.
  const id = musimTerbukaTutup(hasil);
  if (!id) return teksIndeksTutup({ ada_terbuka: false, musim: null, menghalangi: 0 });
  const k = buatKonteksHitung(hasil.data, { hariIni, setia: false });
  const gagal = periksaTutup(k, hasil.inti, id, hariIni).filter((b) => b.tingkat === "wajib" && !b.lulus).length;
  return teksIndeksTutup({ ada_terbuka: true, musim: k.ix.siklus.get(id)?.nama ?? null, menghalangi: gagal });
}

function ringkas(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal, kode: KodeLaporan, modul: Partial<Record<KodeLaporan, string>>): string {
  const h = hasil.inti;
  switch (kode) {
    case "tutup_buku":
      return ringkasTutup(hasil, hariIni);
    case "laba": {
      const id = pilihMusimLaba(hasil, null);
      const m = id ? h.laba.musim.find((x) => x.siklus_id === id) : undefined;
      return teksIndeksLaba({ laba_usahatani: m ? m.laba_usahatani : null, sementara: !!m && !m.ditutup });
    }
    case "bagi_hasil":
      return teksIndeksBagiHasil({ hutang_bagi_hasil: h.bagi_hasil.hutang_bagi_hasil, saldo_rugi: h.bagi_hasil.saldo_rugi_kini });
    case "neraca":
      return teksIndeksNeraca({
        total_aset: h.neraca.total_aset,
        status: h.neraca.status,
        selisih: bolehLaporan(p, "neraca.pasiva") ? h.neraca.selisih : null,
      });
    case "anggaran":
      return teksIndeksAnggaran({ rencana: h.anggaran.total.rencana, rasio: h.anggaran.total.persen, pos_belum_diketahui: h.anggaran.pos_belum_diketahui });
    case "kebutuhan_dana":
      return teksIndeksKebutuhan(h.kebutuhan_dana.perlu_disiapkan);
    case "tenaga_kerja":
      return teksIndeksTenagaKerja({ orang_hok: h.tenaga_kerja.orang_hok_tercatat, hari_kerja: h.tenaga_kerja.hari_kerja });
    case "stok":
      return teksIndeksStok(h.stok.bahan.filter((b) => b.status === "menipis" || b.status === "minus").length);
    case "harga_jual": {
      const r = [...h.arus_kas.harga_jual].reverse().find((x) => x.berat_kg > 0);
      return teksIndeksHargaJual(r ? { nama: hasil.data.siklus.find((s) => s.id === r.siklus_id)?.nama ?? "", rata_rata: r.rata_rata } : null);
    }
    case "kelayakan":
      return modul.kelayakan ?? TEKS_INDEKS_KELAYAKAN_KOSONG;
  }
}

export type ButirSusunanLaporan = { kode: KodeLaporan; label: string; href: string | null; tanda: string | null };
export type KelompokSusunanLaporan = { judul: KelompokLaporan; butir: ButirSusunanLaporan[] };

/**
 * Sumber tunggal daftar kelompok dan butir Laporan menurut gerbang `p` (dipakai bersama oleh indeks `/laporan` di HP
 * dan sub-menu Laporan di sidebar laptop). Kosong bila `daftarLaporan(p)` kosong ("Operasional saja").
 */
export function susunKelompokLaporan(p: Penonton): KelompokSusunanLaporan[] {
  if (daftarLaporan(p).length === 0) return [];
  const dasar = dasarUsaha(p.usaha_id);
  const kode = URUTAN_LAPORAN.filter((k) => bolehHalaman(p, k));
  return URUTAN_KELOMPOK.map((judul) => ({
    judul,
    butir: kode
      .filter((k) => KELOMPOK_LAPORAN[k] === judul)
      .map((k) => ({ kode: k, label: NAMA_LAPORAN[k], href: hrefLaporan(dasar, k), tanda: null })),
  })).filter((g) => g.butir.length > 0);
}

/**
 * Indeks laporan untuk penonton ini. `modul` = kode modul kebun (`kx.usaha.modul`) untuk kait kalimat modul; tanpa
 * kode, baris modul memakai kalimat netral.
 */
export function potongIndeksLaporan(p: Penonton, hasil: HasilIndeksLaporan, hariIni: Tanggal, modul?: string | null): DtoIndeksLaporan {
  const susunan = susunKelompokLaporan(p);
  if (susunan.length === 0) return { kelompok: [] };
  // Kait modul hanya untuk penonton yang boleh membuka halaman kelayakan (D-25).
  const kalimatModul = bolehHalaman(p, "kelayakan") ? ringkasModul(p, hasil, hariIni, modul) : {};
  return {
    kelompok: susunan.map((g) => ({
      judul: g.judul,
      butir: g.butir.map((b) => ({
        kode: b.kode,
        judul: b.label,
        ringkas: ringkas(p, hasil, hariIni, b.kode, kalimatModul),
        href: b.href,
        tanda: b.tanda,
      })),
    })),
  };
}
