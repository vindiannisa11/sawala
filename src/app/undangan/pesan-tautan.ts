/**
 * Pesan halaman tautan tidak berlaku per `kode` (rancangan Tahap 6 D-11; catatan-akun §3.2; kritik aman AB-17). Murni.
 * Tidak pernah menyebut nama kebun, pembuat, atau masa berlaku: pemegang tautan tidak sah tidak berhak atas info itu.
 */
import type { KodeUndanganTidakSah } from "@/inti/akses";

export type PesanTautan = { judul: string; isi: string; saran: string; tombolMasuk: boolean };

export function pesanTautanTidakSah(kode: KodeUndanganTidakSah | undefined, alasan: string, jenis: "undangan" | "atur_ulang"): PesanTautan {
  const mintaBaru =
    jenis === "atur_ulang"
      ? "Minta tautan atur ulang yang baru kepada Pemodal kebun Anda. Pemodal: minta kepada admin situs."
      : "Minta tautan baru kepada orang yang mengirimkannya. Untuk akun Pemodal baru: minta kepada admin situs.";
  switch (kode) {
    case "dipakai":
      return {
        judul: "Tautan sudah dipakai",
        isi: jenis === "atur_ulang" ? "Tautan atur ulang ini sudah dipakai." : "Tautan ini sudah dipakai untuk membuat akun atau bergabung.",
        saran:
          jenis === "atur_ulang"
            ? "Bila itu Anda, masuk dengan kata sandi baru. Bila bukan, segera minta tautan atur ulang yang baru."
            : "Bila itu Anda, masuk dengan akun yang sudah dibuat. Bila bukan, minta tautan baru.",
        tombolMasuk: true,
      };
    case "kedaluwarsa":
      return { judul: "Tautan sudah lewat masa berlakunya", isi: "Masa berlaku tautan ini sudah habis.", saran: mintaBaru, tombolMasuk: true };
    case "dicabut":
      return { judul: "Tautan sudah dicabut", isi: "Pengirim sudah mencabut tautan ini.", saran: mintaBaru, tombolMasuk: true };
    case "kebun_nonaktif":
      return { judul: "Tautan tidak berlaku", isi: "Kebun tujuan tautan ini tidak lagi aktif.", saran: "Tanyakan kepada orang yang mengirimkannya.", tombolMasuk: true };
    case "pembuat_tidak_berlaku":
      return { judul: "Tautan tidak berlaku", isi: "Pengirim tautan ini tidak lagi berwenang membuatnya.", saran: mintaBaru, tombolMasuk: true };
    case "tidak_dikenal":
      return { judul: "Tautan tidak dikenal", isi: "Periksa kembali tautan yang Anda terima; mungkin terpotong saat disalin.", saran: mintaBaru, tombolMasuk: true };
    default:
      return { judul: "Tautan tidak berlaku", isi: alasan, saran: mintaBaru, tombolMasuk: true };
  }
}
