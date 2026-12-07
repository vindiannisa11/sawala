/**
 * Dashboard › Baris judul (RANCANGAN §7.3 "Musim yang terbuka, dan saldo rugi dibawa bila ada"; rancangan Tahap 3
 * §4.2, D-8, D-13, D-23). Komponen server; hanya menerima bagian DTO `hari_ini`, `ringkasan`, `musim`.
 *
 * - Keterangan: tanggal hari ini (D-23), lalu tiap musim produksi terbuka "nama · dibuka {tgl} · hari ke-{n}" (D-13).
 *   Tanpa musim terbuka: "Belum ada musim terbuka" dengan tautan ke Pengaturan › Musim.
 * - H1 "Keputusan minggu ini" dengan keping ringkasan sorotan yang menaut ke `#sorotan` (D-8: pengganti keping
 *   topbar).
 * - "Saldo rugi dibawa" hanya bila > 0 (D-13; proyektor sudah memberi null untuk 0 atau tergerbang); menaut ke
 *   Laporan › Bagi hasil (Tahap 4 §6.5 no. 15).
 * - `tombol`: tombol Kirim dana operasional (dirakit `dashboard.tsx`, hanya bila boleh kirim); lebar penuh di HP.
 *   Di bawahnya dua pintasan Catat belanja / Catat kegiatan (keputusan pemilik 4 Des 2026).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { formatRupiah } from "@/inti/angka";
import type { TampilDana } from "@/inti/tampil/dana";
import type { DtoDashboard } from "@/inti/tampil/dashboard/jenis";
import { hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import { teksCukupHari } from "@/inti/tampil/teks-umum";
import { TautanTombol } from "@/ui/dasar";
import { Ikon } from "@/ui/ikon";
import type { AksiLembar } from "../buku/_lembar/form-lembar";

/** Kunci props `LembarKirimDana` yang boleh menyeberang dari dashboard (kritik ux S-2, bocor S-5). */
export const KUNCI_PROPS_KIRIM = ["aksi", "usahaId", "penggunaId", "saran", "pratinjau", "ringkas"] as const;

export type PropsKirimDashboard = {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  saran: TampilDana["saran"];
  pratinjau: TampilDana["pratinjau"];
  ringkas: string;
};

/**
 * Props lembar Kirim dana dari `potongDana` (sama dengan Buku › Dana, `buku/dana/page.tsx:25-33`): null bila tidak
 * boleh kirim. Hanya kunci `KUNCI_PROPS_KIRIM`; `TampilDana` tidak pernah disebar utuh. Murni, jadi bisa diuji.
 */
export function propsKirimDashboard(
  t: Pick<TampilDana, "boleh_kirim" | "saran" | "pratinjau" | "sisa_bersih" | "cukup_hari" | "laju_per_hari">,
  o: { aksi: AksiLembar; usahaId: string; penggunaId: string },
): PropsKirimDashboard | null {
  if (!t.boleh_kirim) return null;
  const hari = teksCukupHari(t.cukup_hari, t.laju_per_hari);
  const cukup = hari == null ? "—" : `${hari} hari`;
  return {
    aksi: o.aksi,
    usahaId: o.usahaId,
    penggunaId: o.penggunaId,
    saran: t.saran,
    pratinjau: t.pratinjau,
    ringkas: `Sekarang sisa ${formatRupiah(t.sisa_bersih)}, cukup ${cukup} pada laju belanja ${formatRupiah(t.laju_per_hari)} per hari.`,
  };
}

export function JudulDashboard({
  usahaId,
  musim,
  tombol,
}: {
  usahaId: string;
  hariIni: DtoDashboard["hari_ini"];
  ringkasan: DtoDashboard["ringkasan"];
  musim: DtoDashboard["musim"];
  tombol?: ReactNode;
}) {
  const adaInfoMusim = musim.terbuka.length === 0 || (musim.saldo_rugi_dibawa != null && musim.saldo_rugi_dibawa > 0);
  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">Keputusan minggu ini</h1>
      {adaInfoMusim && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {musim.terbuka.length === 0 && (
            <span className="text-sm text-redup">
              Belum ada musim terbuka.{" "}
              <Link href={`/k/${usahaId}/pengaturan/musim`} className="inline-flex min-h-11 items-center font-bold text-hijau-teks no-underline hover:underline">
                Buka musim di Pengaturan › Musim
              </Link>
            </span>
          )}
          {/* Tahap 4 §6.5 no. 15: saldo rugi (gerbang L, sama dengan halaman Bagi hasil) menaut ke Laporan › Bagi hasil. */}
          {musim.saldo_rugi_dibawa != null && musim.saldo_rugi_dibawa > 0 && (
            <Link href={hrefLaporan(`/k/${usahaId}`, "bagi_hasil") ?? `/k/${usahaId}/laporan`} className="inline-flex min-h-11 items-center text-sm text-redup no-underline hover:underline">
              <span>
                Saldo rugi dibawa: <b className="num text-tinta">{formatRupiah(musim.saldo_rugi_dibawa)}</b> ›
              </span>
            </Link>
          )}
        </div>
      )}
      <div className={`grid gap-2.5 lg:gap-4 ${tombol ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
        {tombol && (
          <div className="col-span-2 flex flex-col sm:col-span-1 [&>button]:w-full sm:[&>button]:whitespace-nowrap sm:[&>button]:px-4 sm:[&>button]:text-base">
            {tombol}
          </div>
        )}
        <TautanTombol
          href={`/k/${usahaId}/catatan/kegiatan`}
          className="px-3 text-[15px] shadow-tombol transition-transform active:translate-y-[2px] active:shadow-none sm:px-4 sm:text-base"
        >
          <Ikon nama="kegiatan" ukuran={18} />
          <span className="whitespace-nowrap">Catat kegiatan</span>
        </TautanTombol>
        <TautanTombol
          href={`/k/${usahaId}/catatan/belanja`}
          className="px-3 text-[15px] shadow-tombol transition-transform active:translate-y-[2px] active:shadow-none sm:px-4 sm:text-base"
        >
          <Ikon nama="belanja" ukuran={18} />
          <span className="whitespace-nowrap">Catat belanja</span>
        </TautanTombol>
      </div>
    </div>
  );
}
