/**
 * Potongan tampilan bersama halaman Buku (server component, tanpa data sendiri).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { ChipStatus, GAYA_ISIAN, Kartu } from "@/ui/dasar";
import { tanggalSah } from "@/inti/waktu";
import type { StatusSorotan } from "@/inti/hitung/jenis";
import { LABEL_TAB_BUKU, PESAN_TAB_TERTUTUP, type TabBuku } from "./akses";

const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** '2026-12-03' → '3 Des 2026'. */
export function tglPendek(nilai: string | null | undefined): string {
  if (!nilai || !tanggalSah(nilai)) return "—";
  const [y, m, d] = nilai.split("-").map(Number);
  return `${d} ${BULAN_PENDEK[m - 1]} ${y}`;
}

/** Kartu untuk Pengelola yang membuka tab Buku yang tertutup baginya (§6.0). */
export function KartuTertutup({ tab, usahaId }: { tab: TabBuku; usahaId: string }) {
  return (
    <Kartu judul={`${LABEL_TAB_BUKU[tab]} belum terbuka untuk Anda`}>
      <p className="text-base">{PESAN_TAB_TERTUTUP[tab]}</p>
      <p className="text-base">
        <Link href={`/k/${usahaId}/catatan`} className="font-bold text-hijau-teks underline">
          Buka Catatan
        </Link>
      </p>
    </Kartu>
  );
}


/** Ubin angka besar (prototipe kartu angka). */
export function Ubin({ judul, nilai, keterangan, ragam }: { judul: ReactNode; nilai: ReactNode; keterangan?: ReactNode; ragam?: "galat" | "perhatian" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-kartu border-2 border-rangka bg-kartu p-3 sm:p-3.5">
      <span className="text-xs font-bold uppercase tracking-wide text-redup">{judul}</span>
      <span className={`num break-words text-lg font-extrabold leading-tight tracking-tight sm:text-2xl ${ragam === "galat" ? "text-merah" : ragam === "perhatian" ? "text-oker-teks" : ""}`}>{nilai}</span>
      {keterangan && <span className="text-[13px] text-redup">{keterangan}</span>}
    </div>
  );
}

/** Sorotan Buku: `StatusSorotan` sudah sebagian dari `Nada`, jadi langsung `ChipStatus` (§4.4). */
export function ChipSorotan({ status, label }: { status: StatusSorotan; label: string }) {
  return <ChipStatus nada={status} label={label} />;
}


/** Saringan pilihan pada formulir GET (nilai kosong = semua). */
export function Saring({ nama, judul, nilai, opsi, semua = "Semua" }: { nama: string; judul: string; nilai: string; opsi: { id: string; label: string }[]; semua?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-bold">{judul}</span>
      <select name={nama} defaultValue={nilai} className={`${GAYA_ISIAN} pr-8`}>
        <option value="">{semua}</option>
        {opsi.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Nilai teks tunggal dari searchParams. */
export function satuParam(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}
