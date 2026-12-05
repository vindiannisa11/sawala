/**
 * Kartu "Akun siap" sesudah mendaftar lewat tautan undangan (kritik ux S-3). Tautan WhatsApp biasanya terbuka di
 * peramban dalam aplikasi WhatsApp, sehingga sesi tertinggal di sana: pengguna perlu tahu pengenal masuknya dan cara
 * membuka Sawala di Chrome. Pengenal dibaca dari sesi (bukan dari alamat halaman); penanda `?akun=baru` dipasang aksi
 * daftar (slice AM) dan tidak membawa data pribadi.
 */
import { Kartu } from "@/ui/dasar";

export const PENANDA_AKUN_BARU = "baru";

export function KartuAkunSiap({ pengenal }: { pengenal: string }) {
  return (
    <Kartu judul="Akun Anda siap">
      <p className="text-[15px]">
        Masuk dengan <strong>{pengenal}</strong> dan kata sandi yang baru Anda buat. Simpan kata sandi itu; Sawala tidak bisa menampilkannya lagi.
      </p>
      <p className="text-[15px]">
        Bila halaman ini terbuka di dalam WhatsApp, buka Sawala di Chrome, masuk sekali, lalu pilih <strong>Tambahkan ke layar utama</strong>. Sesudah itu Sawala
        bisa dibuka dari ikon di HP tanpa lewat WhatsApp.
      </p>
    </Kartu>
  );
}
