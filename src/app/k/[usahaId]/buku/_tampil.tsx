/**
 * Potongan tampilan bersama halaman Buku (server component, tanpa data sendiri).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Chip, GAYA_ISIAN, Kartu } from "@/ui/dasar";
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

/** Keterangan "baca saja" untuk Pengelola. */
export function KeteranganBaca({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border-2 border-rangka bg-info-muda px-3.5 py-2.5 text-sm font-semibold text-info-teks">{children}</p>;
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

export function ChipSorotan({ status, label }: { status: StatusSorotan; label: string }) {
  const ragam = status === "kritis" ? "galat" : status === "perhatian" ? "perhatian" : status === "ok" ? "ok" : "info";
  return <Chip ragam={ragam}>{label}</Chip>;
}

/** Navigasi halaman (prev/next) yang mempertahankan saringan di alamat. */
export function NavHalaman({ dasar, query, halaman, banyakHalaman }: { dasar: string; query: Record<string, string>; halaman: number; banyakHalaman: number }) {
  if (banyakHalaman <= 1) return null;
  const ke = (h: number) => {
    const q = new URLSearchParams(query);
    if (h > 1) q.set("halaman", String(h));
    else q.delete("halaman");
    const s = q.toString();
    return s ? `${dasar}?${s}` : dasar;
  };
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm font-bold">
      {halaman > 1 ? (
        <Link href={ke(halaman - 1)} className="inline-flex min-h-11 items-center rounded-[14px] border-2 border-rangka bg-white px-4 text-tinta no-underline hover:bg-latar">
          ‹ Sebelumnya
        </Link>
      ) : (
        <span />
      )}
      <span className="text-redup">
        Halaman {halaman} dari {banyakHalaman}
      </span>
      {halaman < banyakHalaman ? (
        <Link href={ke(halaman + 1)} className="inline-flex min-h-11 items-center rounded-[14px] border-2 border-rangka bg-white px-4 text-tinta no-underline hover:bg-latar">
          Berikutnya ›
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Ikon gembok: baris terkunci karena musimnya sudah ditutup bukunya (§3.3). */
export function IkonKunci() {
  return (
    <span title="Musim sudah ditutup bukunya" className="inline-flex items-center text-redup">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
      <span className="sr-only">Terkunci</span>
    </span>
  );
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
