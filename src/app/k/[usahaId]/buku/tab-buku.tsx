"use client";
/**
 * Tab Buku (Transaksi, Dana operasional, Hutang, Penjualan, Kegiatan, Aset; RANCANGAN §7.3, Tahap 4 D-20). Hanya
 * tab yang boleh dibuka pengguna yang dikirim ke sini (§6.0, daftar dari `buku/layout.tsx`); tab tertutup tidak
 * dirender.
 *
 * Strip tab §3.3 butir 4 lewat primitif `StripTab` (`src/ui/gulir-aktif.tsx`): tab aktif digulir ke dalam baris, dan
 * tepi yang masih menyimpan tab di luar layar memudar (`data-sisa-kiri`/`data-sisa-kanan`).
 */
import { usePathname } from "next/navigation";
import { StripTab } from "@/ui/gulir-aktif";

export function TabBuku({ tab }: { tab: { label: string; href: string }[] }) {
  const jalur = usePathname();
  return (
    <StripTab
      label="Bagian buku"
      tab={tab.map((t) => ({ ...t, aktif: jalur === t.href || jalur.startsWith(t.href + "/") }))}
    />
  );
}
