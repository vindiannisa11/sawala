/**
 * Dashboard › Kontrol data KD-1..KD-10 (ATURAN §17; RANCANGAN §11 Tahap 3 "sepuluh kontrol data"; rancangan Tahap 3
 * D-6). Tidak ada di prototipe. Komponen server; hanya menerima bagian DTO `kontrol` (Pemodal saja).
 *
 * `<details id="kontrol">` tertutup bila semua OK ("Kesepuluh kontrol OK"), terbuka bila ada CEK ("{n} kontrol perlu
 * dicek"). Baris CEK membawa kalimat selisih/banyak baris dan, bila ada, tautan ke datanya.
 */
import Link from "next/link";
import type { KontrolDash } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { nadaKontrol } from "@/inti/tampil/dashboard/teks";
import { ChipStatus } from "@/ui/dasar";
import { IkonPanah } from "@/ui/ikon";

const ID_KONTROL = "kontrol" satisfies JangkarDashboard;

function BarisKontrol({ k }: { k: KontrolDash }) {
  return (
    <li className="flex min-h-12 items-start gap-3 border-t border-garis py-2.5 first:border-t-0 lg:[&:nth-child(2)]:border-t-0">
      <ChipStatus nada={nadaKontrol(k.status)} label={k.status_label} lebarMin={56} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold leading-snug">
          <span className="num text-redup">{k.kode}</span> {k.judul}
        </span>
        {k.keterangan && <span className="text-[13px] leading-snug text-redup">{k.keterangan}</span>}
        {k.href && (
          <Link href={k.href} className="-my-1.5 inline-flex min-h-11 items-center self-start text-sm font-bold text-hijau-teks no-underline hover:underline">
            Lihat datanya ›
          </Link>
        )}
      </span>
    </li>
  );
}

export function KartuKontrol({ kontrol }: { kontrol: KontrolDash[] }) {
  const cek = kontrol.filter((k) => k.status === "cek").length;
  const ringkas = cek > 0 ? `${cek} kontrol perlu dicek` : kontrol.length === 10 ? "Kesepuluh kontrol OK" : "Semua kontrol OK";
  return (
    <details id={ID_KONTROL} open={cek > 0} className="group min-w-0 scroll-mt-4 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-lg font-extrabold leading-tight">Kontrol data</span>
          <span className="text-sm text-redup">Pemeriksaan otomatis keseimbangan neraca, kas, stok, dan piutang.</span>
        </span>
        <span className="flex shrink-0 items-center gap-2.5">
          <ChipStatus nada={cek > 0 ? "kritis" : "ok"} label={ringkas} />
          <IkonPanah className="shrink-0 text-redup transition-transform group-open:rotate-90" />
        </span>
      </summary>
      <ul className="mt-3 grid border-t border-garis pt-1 lg:grid-cols-2 lg:gap-x-6">
        {kontrol.map((k) => (
          <BarisKontrol key={k.kode} k={k} />
        ))}
      </ul>
    </details>
  );
}
