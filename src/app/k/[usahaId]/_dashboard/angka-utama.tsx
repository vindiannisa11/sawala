/**
 * Dashboard › Angka utama (RANCANGAN §7.3; ATURAN §16.1; rancangan Tahap 3 §4.2, §4.3; kritik ux W-1).
 * Komponen server; hanya menerima bagian DTO `kartu` dan `ubin`.
 *
 * - Ubin KA-1..KA-8 yang lolos gerbang, ditambah dua ubin prototipe: "Belanja pribadi minggu ini" (DO-10 minggu
 *   hariIni) dan "Entri belum diperiksa" (Pemodal saja).
 * - Setiap ubin dengan `href` menjadi tautan ke datanya (§3.6). Meter 6 px opsional (KA-3, KA-6, jatah); nada meter
 *   selalu dibarengi teks keterangan, jadi warna bukan satu-satunya pembawa arti.
 * - Grid 2 kolom di HP, 3 di `md`, 5 di `xl`; di laptop bagian ini selebar penuh di atas dua kolom (ux W-1).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { KartuDash, Nada, UbinTambahan } from "@/inti/tampil/dashboard/jenis";
import { nadaJatah } from "@/inti/tampil/dashboard/teks";
import { jangkar } from "@/inti/tampil/dashboard/tujuan";
import { teksPersen } from "@/inti/tampil/teks-umum";
import { IkonPanah } from "@/ui/ikon";

const JALUR_METER: Record<Nada, string> = {
  ok: "bg-hijau-muda",
  perhatian: "bg-oker-muda",
  kritis: "bg-merah-muda",
  info: "bg-info-muda",
  netral: "bg-netral-muda",
};

const ISI_METER: Record<Nada, string> = {
  ok: "bg-hijau",
  perhatian: "bg-oker",
  kritis: "bg-merah",
  info: "bg-info-teks",
  netral: "bg-netral-teks",
};

/** Meter 6 px; rasio dijepit 0..1 (KA-3 bisa > 1: persennya tetap tercetak di keterangan). */
function Meter({ rasio, nada, label }: { rasio: number; nada: Nada; label: string }) {
  const lebar = Number.isFinite(rasio) ? Math.min(1, Math.max(0, rasio)) * 100 : 0;
  return (
    <div role="img" aria-label={label} data-jalur="" className={`mt-auto h-1.5 overflow-hidden rounded-full ${JALUR_METER[nada]}`}>
      {/* data-tanda: isian tetap berwarna di mode kontras tinggi (globals.css). */}
      <div data-tanda="" className={`h-full rounded-full ${ISI_METER[nada]}`} style={{ width: `${lebar}%` }} />
    </div>
  );
}

/** Satu ubin angka; menjadi tautan bila `href` ada. Tinggi sentuh ≥ 48 px. */
export function UbinAngka({
  judul,
  nilai,
  keterangan,
  meter,
  href,
}: {
  judul: string;
  nilai: string;
  keterangan: ReactNode;
  meter?: { rasio: number; nada: Nada; label: string } | null;
  href: string | null;
}) {
  const isi = (
    <>
      <span className="flex items-start justify-between gap-1">
        <span className="text-[13px] font-bold leading-snug text-redup">{judul}</span>
        {href && <IkonPanah className="-mr-1 shrink-0 text-redup" />}
      </span>
      <span className="num text-xl font-extrabold leading-tight tracking-tight break-words sm:text-[22px]">{nilai}</span>
      <span className="text-[13px] leading-snug text-redup">{keterangan}</span>
      {meter && <Meter {...meter} />}
    </>
  );
  const gaya = "flex h-full min-h-12 min-w-0 flex-col gap-1 rounded-kartu border-2 border-rangka bg-kartu p-3.5";
  if (!href) return <div className={gaya}>{isi}</div>;
  return (
    <Link href={href} className={`${gaya} text-tinta no-underline transition-colors hover:bg-latar`}>
      {isi}
    </Link>
  );
}

function teksJatah(j: UbinTambahan["jatah"]): string {
  if (j.per_minggu == null) return "Jatah mingguan belum diatur";
  const bagian = [j.rasio != null ? `${teksPersen(j.rasio)} dari jatah ${formatRupiah(j.per_minggu)}` : `jatah ${formatRupiah(j.per_minggu)}`];
  if (j.status_label) bagian.push(j.status_label.toLowerCase());
  return bagian.join(" · ");
}

export function AngkaUtama({ kartu, ubin }: { kartu: KartuDash[]; ubin: UbinTambahan }) {
  const j = ubin.jatah;
  const b = ubin.belum_diperiksa;
  return (
    <section aria-labelledby="judul-angka-utama" className="flex min-w-0 flex-col gap-2.5">
      <h2 id="judul-angka-utama" className="text-lg font-extrabold leading-tight">
        Angka utama
      </h2>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
        {kartu.map((k) => (
          <li key={k.kode} className="min-w-0">
            <UbinAngka
              judul={k.judul}
              nilai={formatRupiah(k.nilai)}
              keterangan={k.keterangan}
              meter={k.meter ? { ...k.meter, label: `${k.judul}: ${k.keterangan}` } : null}
              href={k.href}
            />
          </li>
        ))}
        <li className="min-w-0">
          <UbinAngka
            judul="Belanja pribadi minggu ini"
            nilai={formatRupiah(j.pribadi)}
            keterangan={teksJatah(j)}
            meter={j.rasio != null ? { rasio: j.rasio, nada: nadaJatah(j.status), label: `Belanja pribadi ${teksPersen(j.rasio)} dari jatah mingguan` } : null}
            href={jangkar("dana-operasional")}
          />
        </li>
        {b && (
          <li className="min-w-0">
            <UbinAngka
              judul="Entri belum diperiksa"
              nilai={formatAngka(b.banyak, 0)}
              keterangan={b.banyak > 0 ? `transaksi dari Pengelola · ${formatRupiah(b.total)}` : "semua entri Pengelola sudah diperiksa"}
              href={b.href}
            />
          </li>
        )}
      </ul>
    </section>
  );
}
