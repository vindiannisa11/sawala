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

const ID_KONTROL = "kontrol" satisfies JangkarDashboard;

function BarisKontrol({ k }: { k: KontrolDash }) {
  return (
    <li className="flex min-h-12 items-start gap-3 border-t border-grafik-grid py-2.5 first:border-t-0">
      <ChipStatus nada={nadaKontrol(k.status)} label={k.status_label} lebarMin={56} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[13px] font-bold leading-snug">
          <span className="num text-redup">{k.kode}</span> {k.judul}
        </span>
        {k.keterangan && <span className="text-xs leading-snug text-redup">{k.keterangan}</span>}
        {k.href && (
          <Link href={k.href} className="inline-flex min-h-11 items-center self-start text-xs font-bold text-hijau-teks">
            Lihat datanya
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
    <details id={ID_KONTROL} open={cek > 0} className="group min-w-0 scroll-mt-4 rounded-kartu border border-garis bg-kartu px-4 py-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2">
        <span className="flex flex-col">
          <span className="text-base font-extrabold">Kontrol data</span>
          <span className={`text-sm font-semibold ${cek > 0 ? "text-merah" : "text-hijau-teks"}`}>{ringkas}</span>
        </span>
        <span aria-hidden="true" className="text-xl text-redup transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <ul className="flex flex-col pb-3">
        {kontrol.map((k) => (
          <BarisKontrol key={k.kode} k={k} />
        ))}
      </ul>
    </details>
  );
}
