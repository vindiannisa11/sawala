import type { StatusStok } from "@/inti/hitung";

/** Warna keping status stok (ST-4), sama dengan prototipe yang disetujui. */
export const GAYA_STATUS: Record<StatusStok, string> = {
  aman: "bg-hijau-muda text-hijau-teks",
  menipis: "bg-oker-muda text-[#8A4A0C]",
  minus: "bg-merah-muda text-merah",
  isi_kemasan_kosong: "bg-oker-muda text-[#8A4A0C]",
  belum_dibeli: "bg-[#EEF0EA] text-[#4A5444]",
};
