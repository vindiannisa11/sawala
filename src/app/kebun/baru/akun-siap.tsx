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
      <p className="text-base">
        Masuk dengan <strong>{pengenal}</strong> dan kata sandi yang baru Anda buat. Simpan kata sandi itu; Sawala tidak bisa menampilkannya lagi.
      </p>
      <p className="text-base">
        Bila Anda membuka tautan ini dari WhatsApp di HP, buka Sawala di peramban (Chrome), masuk sekali, lalu pilih{" "}
        <strong>Tambahkan ke layar utama</strong> agar Sawala bisa dibuka langsung dari layar utama.
      </p>
    </Kartu>
  );
}
