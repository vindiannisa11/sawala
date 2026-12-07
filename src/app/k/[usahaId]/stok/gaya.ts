import type { StatusStok } from "@/inti/hitung";

/** Warna keping status stok (ST-4), sama dengan prototipe yang disetujui. */
export const GAYA_STATUS: Record<StatusStok, string> = {
  aman: "bg-hijau-muda text-hijau-teks",
  menipis: "bg-kuning text-tinta",
  minus: "bg-merah-muda text-merah",
  isi_kemasan_kosong: "bg-oker-muda text-oker-teks",
  belum_dibeli: "bg-netral-muda text-netral-teks",
};
