/**
 * Bacaan basis data Laporan (rancangan Tahap 4 §5.4; keputusan kritik: bocor S-3, ux W-5). Sisi server saja: mengimpor
 * `@/inti/akses` (hanya fungsi `A.*`, K-9) dan `pratinjau.ts` (sidik memakai `node:crypto`).
 *
 * - Semua bacaan di sini Pemodal saja; peran lain mendapat `{}` sehingga tidak ada kueri yang berjalan untuknya
 *   (bocor S-3): nama penutup dan catatan pembayaran tidak pernah dimuat untuk Pengelola.
 * - Nama dari `A.namaAnggotaPernah` (nama saja, termasuk anggota yang sudah keluar).
 * - `muatAset` bukan milik berkas ini (slice B, `aset-muat.ts`; ux W-5).
 */
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { MasukanLaporan } from "./bagi-hasil";
import { pilihMusimTutup, tanggalTutupDari, type MasukanTutupBuku } from "./tutup-buku";

/** Nama anggota, tutup buku berlaku, dan catatan pembayaran; `{}` untuk selain Pemodal. */
export async function muatLaporan(kx: A.Konteks): Promise<MasukanLaporan> {
  if (kx.peran !== "pemodal") return {};
  const [nama, tutup, bayar] = await Promise.all([
    A.namaAnggotaPernah(kx),
    A.daftar(kx, S.tutup_buku, {}),
    A.daftar(kx, S.pembayaran_bagi_hasil, {}),
  ]);
  const catatan: Record<string, string> = {};
  for (const b of bayar) if (b.catatan) catatan[b.id] = b.catatan;
  return {
    nama: Object.fromEntries(nama),
    tutup: tutup.filter((t) => t.dibatalkan_pada == null).map((t) => ({ id: t.id, siklus_id: t.siklus_id, ditutup_oleh: t.ditutup_oleh ?? null })),
    pembayaran_catatan: catatan,
  };
}

/** Id transaksi terlihat yang belum diperiksa (S-2), semua halaman. */
async function idBelumDiperiksa(kx: A.Konteks): Promise<Id[]> {
  const ids: Id[] = [];
  for (let halaman = 1; ; halaman++) {
    const h = await A.daftarTransaksiTerlihat(kx, { diperiksa: "belum", per_halaman: 500, halaman });
    ids.push(...h.baris.map((b) => b.id));
    if (h.baris.length === 0 || ids.length >= h.banyak) return ids;
  }
}

/**
 * Pratinjau tutup buku untuk musim terpilih (Pemodal saja; selain itu `{}`). Musim dicari di `hasil.data.siklus`
 * lewat `pilihMusimTutup` (tidak pernah memakai id kueri yang bukan musim produksi kebun ini, §10 no. 4); musim yang
 * sudah ditutup tidak dipratinjau.
 */
export async function muatTutupBuku(
  kx: A.Konteks,
  hasil: HasilDashboard,
  hariIni: Tanggal,
  q: { musim?: string | null; tanggal?: string | null } = {},
): Promise<MasukanTutupBuku> {
  if (kx.peran !== "pemodal") return {};
  const siklus_id = pilihMusimTutup(hasil, q.musim);
  if (!siklus_id) return {};
  const tanggal = tanggalTutupDari(q.tanggal, hariIni);
  const laba = hasil.inti.laba.musim.find((x) => x.siklus_id === siklus_id);
  if (!laba || laba.ditutup) return { musim: siklus_id, tanggal };
  // Musim rencana tidak dipratinjau (proyektor memberi mode "rencana").
  if (hasil.data.siklus.find((x) => x.id === siklus_id)?.status === "rencana") return { musim: siklus_id, tanggal };
  const belum_diperiksa = await idBelumDiperiksa(kx);
  return { musim: siklus_id, tanggal, pratinjau: pratinjauTutup({ data: hasil.data, hariIni, siklus_id, tanggal, belum_diperiksa }) };
}
