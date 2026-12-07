"use client";
/**
 * Pemicu muat lanjut daftar Catatan: menjaga posisi gulir (`scroll: false`) saat diklik maupun saat otomatis
 * memuat ketika pengguna menggulir sampai mendekati bagian bawah daftar.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";
import { useCallback, useEffect, useRef, useTransition } from "react";

export function MuatLanjut({
  href,
  label,
  otomatis = true,
  perluGulir = false,
}: {
  href: string;
  label: string;
  /** true: otomatis memuat saat penanda masuk area pandang. */
  otomatis?: boolean;
  /** true: hanya otomatis bila halaman memang sudah digulir (mencegah perpindahan otomatis saat daftar pendek). */
  perluGulir?: boolean;
}) {
  const router = useRouter();
  const luring = useOffline();
  const [memuat, mulai] = useTransition();
  const penanda = useRef<HTMLDivElement>(null);
  const dipicu = useRef<string | null>(null);

  const muat = useCallback(() => {
    if (dipicu.current === href) return;
    dipicu.current = href;
    mulai(() => {
      router.replace(href, { scroll: false });
    });
  }, [href, router]);

  useEffect(() => {
    if (!otomatis || luring) return;
    const el = penanda.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    let terlihat = false;
    const coba = () => {
      if (!terlihat) return;
      if (perluGulir && window.scrollY < 80) return;
      muat();
    };

    const pengamat = new IntersectionObserver(
      (entri) => {
        terlihat = entri.some((e) => e.isIntersecting);
        coba();
      },
      { rootMargin: "240px 0px" },
    );
    pengamat.observe(el);

    if (perluGulir) window.addEventListener("scroll", coba, { passive: true });
    return () => {
      pengamat.disconnect();
      if (perluGulir) window.removeEventListener("scroll", coba);
    };
  }, [otomatis, perluGulir, luring, muat]);

  return (
    <div ref={penanda} className="flex flex-col items-center gap-2 py-1 print:hidden">
      {memuat ? (
        <span role="status" aria-live="polite" className="inline-flex min-h-12 items-center text-sm font-bold text-redup">
          Memuat catatan…
        </span>
      ) : (
        <Link
          href={href}
          replace
          scroll={false}
          className="inline-flex min-h-12 items-center justify-center rounded-tombol border-2 border-rangka bg-white px-5 text-base font-bold text-tinta no-underline hover:bg-latar"
        >
          {label}
        </Link>
      )}
    </div>
  );
}
