"use client";
/**
 * Wadah gulir tabel lebar (§3.4 butir 2): `div.overflow-x-auto` yang memudarkan tepi kanannya selama masih ada kolom
 * di kanan (`data-sisa-kanan`, pudar sama dengan `NavKebun` atas). Kolom pertama lengket (`KOLOM_LENGKET`) di kiri
 * tidak ikut pudar. Tanpa JS tabel tetap bergulir biasa. Dipakai lewat `Tabel lebar` (`./tabel`).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

export function WadahGulirTabel({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [sisaKanan, setSisaKanan] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cek = () => setSisaKanan(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    cek();
    el.addEventListener("scroll", cek, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(cek);
    ro?.observe(el);
    window.addEventListener("resize", cek);
    return () => {
      el.removeEventListener("scroll", cek);
      ro?.disconnect();
      window.removeEventListener("resize", cek);
    };
  }, []);
  return (
    <div
      ref={ref}
      data-sisa-kanan={sisaKanan ? "" : undefined}
      className={`overflow-x-auto data-[sisa-kanan]:[mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)] print:[mask-image:none]${className ? ` ${className}` : ""}`}
    >
      {children}
    </div>
  );
}
