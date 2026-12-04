"use client";
/**
 * Tab Buku (Transaksi · Dana operasional · Hutang · Penjualan · Kegiatan; RANCANGAN §7.3). Hanya tab yang boleh
 * dibuka pengguna yang dikirim ke sini (§6.0); tab tertutup tidak dirender.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

export function TabBuku({ tab }: { tab: { label: string; href: string }[] }) {
  const jalur = usePathname();
  return (
    <nav aria-label="Bagian buku" className="-mx-4 flex gap-1 overflow-x-auto border-b border-garis px-4 sm:mx-0 sm:px-0">
      {tab.map((t) => {
        const aktif = jalur === t.href || jalur.startsWith(t.href + "/");
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={aktif ? "page" : undefined}
            className={`inline-flex min-h-12 shrink-0 items-center border-b-[3px] px-3 text-[15px] no-underline ${
              aktif ? "border-hijau font-extrabold text-tinta" : "border-transparent font-semibold text-redup hover:text-tinta"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
