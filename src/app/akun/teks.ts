/**
 * Teks jejak akun (rancangan Tahap 6 D-21). Konstanta biasa, aman untuk komponen server dan klien; dipakai `/akun` dan
 * boleh dipakai `/admin/akun`.
 */
import type { JenisJejak } from "@/inti/skema/akun";

export const NAMA_JEJAK: Record<JenisJejak, string> = {
  masuk: "Masuk",
  gagal: "Percobaan masuk gagal",
  terkunci: "Masuk dikunci sementara",
  keluar_semua: "Keluar dari semua perangkat",
  ganti_sandi: "Kata sandi diganti",
  atur_ulang: "Kata sandi diatur ulang lewat tautan",
  undangan_dipakai: "Tautan undangan dipakai",
  dinonaktifkan: "Akun dinonaktifkan",
};
