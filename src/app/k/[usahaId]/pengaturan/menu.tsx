"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Kelompok = { judul: string; butir: { label: string; href: string }[] };

export function MenuPengaturan({ kelompok }: { kelompok: Kelompok[] }) {
  const jalur = usePathname();
  return (
    <nav aria-label="Menu pengaturan" className="flex flex-col gap-4 rounded-kartu border border-garis bg-white p-3 lg:sticky lg:top-4 lg:self-start">
      {kelompok.map((k) => (
        <div key={k.judul} className="flex flex-col gap-0.5">
          <span className="px-2 text-xs font-bold uppercase tracking-wide text-redup">{k.judul}</span>
          <ul className="flex flex-wrap gap-1 lg:flex-col">
            {k.butir.map((b) => {
              const aktif = jalur === b.href || jalur.startsWith(b.href + "/");
              return (
                <li key={b.href}>
                  <Link
                    href={b.href}
                    aria-current={aktif ? "page" : undefined}
                    className={`flex min-h-10 items-center rounded-[8px] px-2 text-[15px] no-underline ${aktif ? "bg-hijau-muda font-extrabold text-hijau-teks" : "font-semibold text-tinta hover:bg-latar"}`}
                  >
                    {b.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
