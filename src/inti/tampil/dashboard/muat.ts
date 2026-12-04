/**
 * Bacaan basis data Dashboard (rancangan Tahap 3 §3.1, D-9; keputusan kritik: bocor S-2, ux S-5). Sisi server saja:
 * mengimpor `@/inti/akses` dan hanya memanggil fungsi `A.*` (tidak ada kueri mentah di sini).
 *
 * - Hanya Pemodal (`periksa_entri`); peran lain mendapat `{}` sehingga tidak ada kueri yang berjalan untuknya
 *   (bocor S-2).
 * - Panel Entri baru: paling banyak `BATAS_ENTRI_DASHBOARD` baris (ux S-5). Baris buatan akun Pengelola yang belum
 *   diperiksa mengisi slot lebih dulu (terbaru menurut `dibuat_pada`); sisa slot diisi baris yang hari ini (WIB)
 *   ditandai diperiksa oleh pengguna ini. Hasilnya ditampilkan terbaru dulu menurut `dibuat_pada`.
 *   `banyak`/`total` hanya menghitung yang belum diperiksa.
 * - L-9 dan L-10 Lengkapi: banyak dan contoh dari saringan SQL yang sudah ada.
 */
import * as A from "@/inti/akses";
import type { Tanggal } from "@/inti/hitung/jenis";
import { awalHariIso } from "@/inti/tampil/hari-ini";
import type { BarisEntriMuat, MasukanDashboard } from "./jenis";
import { BATAS_CONTOH_DASHBOARD, BATAS_ENTRI_DASHBOARD } from "./potong";

function keEntri(b: A.BarisTransaksi, nama: Map<string, string>): BarisEntriMuat {
  return {
    id: b.id,
    no_bukti: b.no_bukti,
    tanggal: b.tanggal,
    uraian: b.uraian,
    dibayar_ke: b.dibayar_ke,
    jumlah: b.jumlah,
    kuantitas: b.kuantitas,
    harga_satuan: b.harga_satuan,
    sub_kategori_id: b.sub_kategori_id,
    lingkup_unit: b.lingkup_unit,
    satuan_id: b.satuan_id,
    sumber_dana: b.sumber_dana,
    diperiksa_pada: b.diperiksa_pada,
    nama_pembuat: (b.dibuat_oleh ? nama.get(b.dibuat_oleh) : undefined) ?? "Pengelola",
  };
}

function ringkasContoh(h: A.HalamanTransaksi): NonNullable<MasukanDashboard["dp_tanpa_hutang"]> {
  return { banyak: h.banyak, contoh: h.baris.map((b) => ({ id: b.id, no_bukti: b.no_bukti, tanggal: b.tanggal })) };
}

/** Terbaru dulu menurut saat dicatat, lalu tanggal transaksi. */
function bandingEntri(a: A.BarisTransaksi, b: A.BarisTransaksi): number {
  if (a.dibuat_pada !== b.dibuat_pada) return a.dibuat_pada < b.dibuat_pada ? 1 : -1;
  if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
  return 0;
}

/**
 * `batasContoh`: banyaknya contoh L-9/L-10 yang diambil (bawaan 3, sama dengan dashboard). Halaman Lengkapi penuh
 * memberi angka yang sama dengan `batasContoh` potongLengkapi-nya.
 */
export async function muatDashboard(kx: A.Konteks, hariIni: Tanggal, o: { batasContoh?: number } = {}): Promise<MasukanDashboard> {
  if (!A.bolehKx(kx, "periksa_entri")) return {};
  const batasContoh = Math.min(500, Math.max(1, Math.floor(o.batasContoh ?? BATAS_CONTOH_DASHBOARD)));
  // Kedua kueri diurutkan menurut saat dicatat di SQL (bukan tanggal transaksi), jadi catatan susulan bertanggal lama
  // yang baru dibuat ikut terambil tanpa pengambilan berlebih.
  const belum = await A.daftarTransaksiTerlihat(kx, { diperiksa: "belum", pembuat_peran: "pengelola", urut: "dicatat", per_halaman: BATAS_ENTRI_DASHBOARD });
  const sudah = await A.daftarTransaksiTerlihat(kx, {
    diperiksa: "sudah",
    pembuat_peran: "pengelola",
    diperiksa_oleh: kx.pengguna.id,
    diperiksa_sejak: awalHariIso(hariIni),
    urut: "dicatat",
    per_halaman: BATAS_ENTRI_DASHBOARD,
  });
  const dp = await A.daftarTransaksiTerlihat(kx, { dp_tanpa_hutang: true, per_halaman: batasContoh });
  const aset = await A.daftarTransaksiTerlihat(kx, { aset_kosong: true, per_halaman: batasContoh });
  const nama = await A.namaAnggotaPernah(kx);

  // Baris belum diperiksa mengisi slot lebih dulu; sisa slot untuk baris yang hari ini ditandai pengguna ini. Tanpa
  // prioritas ini, baris yang baru dicentang (tetap terbaru menurut dibuat_pada) menggusur baris belum diperiksa yang
  // lebih lama, dan panel macet tanpa tombol "Tandai semua" sampai besok.
  const utama = belum.baris.slice(0, BATAS_ENTRI_DASHBOARD);
  const idUtama = new Set(utama.map((b) => b.id));
  const sisa = sudah.baris.filter((b) => !idUtama.has(b.id)).slice(0, BATAS_ENTRI_DASHBOARD - utama.length);
  const gabung = [...utama, ...sisa].sort(bandingEntri);

  return {
    entri: { baris: gabung.map((b) => keEntri(b, nama)), banyak: belum.banyak, total: belum.total_jumlah },
    dp_tanpa_hutang: ringkasContoh(dp),
    aset_kosong: ringkasContoh(aset),
  };
}
