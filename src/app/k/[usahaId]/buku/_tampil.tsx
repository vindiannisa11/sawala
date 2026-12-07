/**
 * Potongan tampilan bersama halaman Buku (server component, tanpa data sendiri).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { ChipStatus, GAYA_ISIAN, Kartu, TautanTombol, Tombol } from "@/ui/dasar";
import { IkonBuka } from "@/ui/ikon";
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
      <Link href={`/k/${usahaId}/catatan`} className="inline-flex min-h-11 items-center self-start font-bold text-hijau-teks underline underline-offset-2">
        Buka Catatan
      </Link>
    </Kartu>
  );
}


/** Ubin angka besar (prototipe kartu angka). Nilai mengikuti aturan nilai ubin §2.3. */
export function Ubin({ judul, nilai, keterangan, ragam }: { judul: ReactNode; nilai: ReactNode; keterangan?: ReactNode; ragam?: "galat" | "perhatian" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-kartu border-2 border-rangka bg-kartu p-3 sm:p-3.5">
      <span className="text-xs font-bold uppercase tracking-wide text-redup">{judul}</span>
      <span className={`num break-words text-xl font-extrabold leading-tight tracking-tight sm:text-[22px] ${ragam === "galat" ? "text-merah" : ragam === "perhatian" ? "text-oker-teks" : ""}`}>{nilai}</span>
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

/**
 * Panel saringan Buku (§3.3 butir 5): `form[method=get]` dalam kotak rangka, berisi baris cari (opsional), lipatan
 * *Saringan lengkap* berisi isian berlabel padat, lalu baris aksi `Terapkan` dan `Atur ulang`. Bila hanya ada satu
 * isian (`tanpaLipat`), isian dan baris aksi tampil sebaris tanpa lipatan. `catatan` (mis.
 * *Menampilkan 30 hari terakhir.*) ditulis di bawah panel. Satu rupa untuk Transaksi, Kegiatan, dan Penjualan.
 */
export function PanelSaring({
  cari,
  terbuka = false,
  tanpaLipat = false,
  aturUlang,
  aksiLain,
  kolom = "lg:grid-cols-4",
  tersembunyi,
  catatan,
  children,
}: {
  /** Baris cari: isian `type="search"` dan tombol *Cari*. */
  cari?: { nama: string; nilai: string; placeholder: string; label: string };
  /** Keadaan awal lipatan *Saringan lengkap*; diabaikan bila `tanpaLipat`. */
  terbuka?: boolean;
  /** Satu isian saja (mis. Musim di Penjualan): isian dan baris aksi sebaris tanpa lipatan. */
  tanpaLipat?: boolean;
  aturUlang: string;
  /** Tautan tambahan di baris aksi (mis. *Semua tanggal*). */
  aksiLain?: ReactNode;
  kolom?: "lg:grid-cols-3" | "lg:grid-cols-4";
  tersembunyi?: ReactNode;
  catatan?: ReactNode;
  children: ReactNode;
}) {
  return (
    <form method="get" role="search" className="flex flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-3 sm:p-4">
      {tersembunyi}
      {cari && (
        <div className="flex gap-2">
          <input type="search" name={cari.nama} defaultValue={cari.nilai} placeholder={cari.placeholder} aria-label={cari.label} className={`${GAYA_ISIAN} min-w-0 flex-1`} />
          <Tombol ragam="kedua" className="shrink-0">
            Cari
          </Tombol>
        </div>
      )}
      {tanpaLipat ? (
        <div className="flex flex-wrap items-end gap-x-2 gap-y-3">
          <div className="min-w-0 basis-full sm:basis-64">{children}</div>
          <Tombol ragam="kedua">Terapkan</Tombol>
          <TautanTombol href={aturUlang}>Atur ulang</TautanTombol>
          {aksiLain}
        </div>
      ) : (
        <details open={terbuka} className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2 text-base font-bold text-hijau-teks [&::-webkit-details-marker]:hidden">
            <span>Saringan lengkap</span>
            <IkonBuka />
          </summary>
          <div className={`grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 ${kolom}`}>{children}</div>
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <Tombol ragam="kedua">Terapkan</Tombol>
            <TautanTombol href={aturUlang}>Atur ulang</TautanTombol>
            {aksiLain}
          </div>
        </details>
      )}
      {catatan}
    </form>
  );
}

/** Isian tanggal berlabel padat di panel saringan. */
export function SaringTanggal({ nama, judul, nilai }: { nama: string; judul: string; nilai: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-bold">{judul}</span>
      <input type="date" name={nama} defaultValue={nilai} className={GAYA_ISIAN} />
    </label>
  );
}

/** Tautan mandiri di baris aksi panel saringan (§4.9). */
export function TautanSaring({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-hijau-teks underline underline-offset-2">
      {children}
    </Link>
  );
}

/** Nilai teks tunggal dari searchParams. */
export function satuParam(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}
