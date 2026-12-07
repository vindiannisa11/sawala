/**
 * Komponen tampilan dasar (server dan klien). Gaya "Lapangan": kartu putih berangka 2px tinta, tombol tebal, tanpa gradien.
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Nada } from "@/inti/tampil/dashboard/jenis";

function gabung(...k: (string | false | null | undefined)[]) {
  return k.filter(Boolean).join(" ");
}

export function Kartu({ judul, keterangan, aksi, children, className }: { judul?: ReactNode; keterangan?: ReactNode; aksi?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={gabung("rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5 flex flex-col gap-3", className)}>
      {(judul || aksi) && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            {judul && <h2 className="text-lg font-extrabold leading-tight">{judul}</h2>}
            {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
          </div>
          {aksi}
        </div>
      )}
      {children}
    </section>
  );
}

/** Tombol Lapangan: garis 2px tinta, sudut 14px; 56px di HP dan 48px di layar lebar. */
const GAYA_TOMBOL_DASAR = "inline-flex min-h-14 items-center justify-center gap-2 rounded-[14px] border-2 border-rangka px-5 text-[17px] font-bold sm:min-h-12";

/** Ukuran padat untuk baris rapat (daftar langkah, kepala kartu, baris aksi): 44px di semua lebar. */
const GAYA_TOMBOL_PADAT = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-rangka px-3.5 text-base font-bold";

const GAYA_TOMBOL = {
  utama: "bg-hijau text-white hover:bg-hijau-tua shadow-tombol transition-transform active:translate-y-[2px] active:shadow-none",
  kedua: "bg-white text-tinta hover:bg-latar",
  bahaya: "bg-white text-merah hover:bg-merah-muda",
} as const;

export function Tombol({ ragam = "utama", ukuran = "biasa", className, ...p }: ComponentProps<"button"> & { ragam?: keyof typeof GAYA_TOMBOL; ukuran?: "biasa" | "padat" }) {
  return (
    <button
      type="submit"
      {...p}
      className={gabung(
        ukuran === "padat" ? GAYA_TOMBOL_PADAT : GAYA_TOMBOL_DASAR,
        "disabled:opacity-60 disabled:cursor-not-allowed",
        GAYA_TOMBOL[ragam],
        className,
      )}
    />
  );
}

export function TautanTombol({ ragam = "kedua", ukuran = "biasa", className, ...p }: ComponentProps<typeof Link> & { ragam?: keyof typeof GAYA_TOMBOL; ukuran?: "biasa" | "padat" }) {
  return (
    <Link
      {...p}
      className={gabung(
        ukuran === "padat" ? GAYA_TOMBOL_PADAT : GAYA_TOMBOL_DASAR,
        "no-underline",
        GAYA_TOMBOL[ragam],
        className,
      )}
    />
  );
}

export function Label({ judul, bantuan, children, wajib }: { judul: ReactNode; bantuan?: ReactNode; children: ReactNode; wajib?: boolean }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-base font-bold">
        {judul}
        {wajib && <span className="text-merah"> *</span>}
      </span>
      {children}
      {bantuan && <span className="text-[13px] text-redup">{bantuan}</span>}
    </label>
  );
}

/** Isian 16 px (text-base): di bawah itu Safari iOS memperbesar layar saat isian disentuh. */
export const GAYA_ISIAN =
  "min-h-14 w-full rounded-xl border-2 border-rangka bg-white px-3.5 text-[17px] font-semibold text-tinta placeholder:font-medium placeholder:text-redup/70 focus:border-hijau sm:min-h-12";

export function Isian({ className, ...p }: ComponentProps<"input">) {
  return <input {...p} className={gabung(GAYA_ISIAN, className)} />;
}

export function Pilih({ className, ...p }: ComponentProps<"select">) {
  return <select {...p} className={gabung(GAYA_ISIAN, "pr-8", className)} />;
}

export function Centang({ judul, ...p }: ComponentProps<"input"> & { judul: ReactNode }) {
  return (
    <label className="flex min-h-12 items-center gap-3 text-base font-medium">
      <input type="checkbox" {...p} className="h-6 w-6 accent-hijau" />
      <span>{judul}</span>
    </label>
  );
}

export function Pesan({ ragam = "info", children }: { ragam?: "info" | "ok" | "galat" | "perhatian"; children: ReactNode }) {
  const gaya = {
    info: "bg-info-muda text-info-teks",
    ok: "bg-hijau-muda text-hijau-teks",
    galat: "bg-merah-muda text-merah",
    perhatian: "bg-oker-muda text-oker-teks",
  }[ragam];
  return (
    <p role={ragam === "galat" ? "alert" : "status"} className={gabung("rounded-xl border-2 border-rangka px-3.5 py-3 text-base font-semibold", gaya)}>
      {children}
    </p>
  );
}

export function Chip({ ragam = "info", children }: { ragam?: "info" | "ok" | "galat" | "perhatian" | "redup" | "netral"; children: ReactNode }) {
  const gaya = {
    info: "bg-info-muda text-info-teks",
    ok: "bg-hijau-muda text-hijau-teks",
    galat: "bg-merah-muda text-merah",
    perhatian: "bg-kuning text-tinta",
    redup: "bg-latar text-redup",
    netral: "bg-netral-muda text-netral-teks",
  }[ragam];
  return <span className={gabung("inline-flex items-center rounded-full border-2 border-rangka px-2.5 py-0.5 text-[13px] font-bold", gaya)}>{children}</span>;
}

const GAYA_NADA: Record<Nada, string> = {
  ok: "bg-hijau-muda text-hijau-teks",
  perhatian: "bg-kuning text-tinta",
  kritis: "bg-merah-muda text-merah",
  info: "bg-info-muda text-info-teks",
  netral: "bg-netral-muda text-netral-teks",
};

/** Ikon status 12 px (✓ ok, ! perhatian, ✕ kritis, i info); netral tanpa ikon. Hiasan saja: label tetap berupa teks. */
function IkonNada({ nada }: { nada: Nada }) {
  if (nada === "netral") return null;
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 12 12" width="12" height="12" className="shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {nada === "ok" && <path d="M2.5 6.5l2.3 2.3L9.5 3.6" />}
      {nada === "perhatian" && (
        <>
          <path d="M6 2.2v4.6" />
          <path d="M6 9.6v.1" />
        </>
      )}
      {nada === "kritis" && <path d="M3.2 3.2l5.6 5.6M8.8 3.2l-5.6 5.6" />}
      {nada === "info" && (
        <>
          <path d="M6 2.4v.1" />
          <path d="M6 5.2v4.4" />
        </>
      )}
    </svg>
  );
}

/**
 * Keping status dengan ikon dan label (rancangan Tahap 3 §4.3, §5): warna tidak pernah satu-satunya pembawa arti.
 * 12 px/800, tinggi minimal 24 px; `lebarMin` (px) menyeragamkan lebar di daftar (mis. 84 di sorotan).
 */
export function ChipStatus({ nada, label, lebarMin }: { nada: Nada; label: ReactNode; lebarMin?: number }) {
  return (
    <span
      className={gabung("inline-flex min-h-7 items-center justify-center gap-1 rounded-full border-2 border-rangka px-2.5 text-[13px] font-bold", GAYA_NADA[nada])}
      style={lebarMin ? { minWidth: lebarMin } : undefined}
    >
      <IkonNada nada={nada} />
      <span>{label}</span>
    </span>
  );
}

/** Halaman sempit di tengah untuk masuk, undangan, dan atur ulang. */
export function HalamanSempit({ judul, keterangan, children }: { judul: ReactNode; keterangan?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-10">
      <div className="flex flex-col gap-1">
        <span className="text-lg font-extrabold text-hijau-tua">Sawala</span>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{judul}</h1>
        {keterangan && <p className="text-base text-redup">{keterangan}</p>}
      </div>
      {children}
    </main>
  );
}

export function JudulHalaman({ judul, keterangan, aksi }: { judul: ReactNode; keterangan?: ReactNode; aksi?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        {keterangan && <span className="text-sm font-semibold text-redup">{keterangan}</span>}
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{judul}</h1>
      </div>
      {aksi}
    </div>
  );
}

/** Kepala sub-halaman standar: tombol kembali bulat 44 px di kiri sejajar judul. */
export function KepalaSubHalaman({
  kembali,
  labelKembali = "Kembali",
  judul,
  keterangan,
  aksi,
}: {
  kembali: string;
  labelKembali?: string;
  judul: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <Link
        href={kembali}
        aria-label={labelKembali}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl text-tinta no-underline hover:bg-latar print:hidden"
      >
        ‹
      </Link>
      <div className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          {keterangan && <span className="text-sm font-semibold text-redup">{keterangan}</span>}
          <h1 className="break-words text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">{judul}</h1>
        </div>
        {aksi}
      </div>
    </div>
  );
}
