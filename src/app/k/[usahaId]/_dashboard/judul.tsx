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
import type { DtoDashboard, Nada } from "@/inti/tampil/dashboard/jenis";
import { jangkar } from "@/inti/tampil/dashboard/tujuan";
import { hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import { tanggalPendek, teksCukupHari } from "@/inti/tampil/teks-umum";
import { tanggalPanjang } from "@/inti/waktu";
import { ChipStatus, TautanTombol } from "@/ui/dasar";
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

function nadaRingkasan(r: DtoDashboard["ringkasan"]): Nada {
  if (r.kritis > 0) return "kritis";
  if (r.perhatian > 0) return "perhatian";
  return "ok";
}

export function JudulDashboard({
  usahaId,
  hariIni,
  ringkasan,
  musim,
  tombol,
}: {
  usahaId: string;
  hariIni: DtoDashboard["hari_ini"];
  ringkasan: DtoDashboard["ringkasan"];
  musim: DtoDashboard["musim"];
  tombol?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-semibold text-redup">{tanggalPanjang(hariIni)}</span>
        {musim.terbuka.length === 0 ? (
          <span className="text-sm text-redup">
            Belum ada musim terbuka.{" "}
            <Link href={`/k/${usahaId}/pengaturan/musim`} className="inline-flex min-h-11 items-center font-bold text-hijau-teks">
              Buka musim di Pengaturan › Musim
            </Link>
          </span>
        ) : (
          <ul className="flex flex-col text-sm text-redup">
            {musim.terbuka.map((m) => (
              <li key={m.id}>
                <span className="font-bold text-tinta">{m.nama}</span>
                {m.tanggal_buka ? ` · dibuka ${tanggalPendek(m.tanggal_buka)}` : " · tanggal buka belum diisi"}
                {m.hari_ke != null && m.hari_ke > 0 ? ` · hari ke-${m.hari_ke}` : ""}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
          <h1 className="text-2xl font-extrabold tracking-tight">Keputusan minggu ini</h1>
          <Link href={jangkar("sorotan")} className="inline-flex min-h-11 items-center no-underline" aria-label={`${ringkasan.teks}. Lihat sorotan dan peringatan`}>
            <ChipStatus nada={nadaRingkasan(ringkasan)} label={ringkasan.teks} />
          </Link>
        </div>
        {/* Tahap 4 §6.5 no. 15: saldo rugi (gerbang L, sama dengan halaman Bagi hasil) menaut ke Laporan › Bagi hasil. */}
        {musim.saldo_rugi_dibawa != null && musim.saldo_rugi_dibawa > 0 && (
          <Link href={hrefLaporan(`/k/${usahaId}`, "bagi_hasil") ?? `/k/${usahaId}/laporan`} className="inline-flex min-h-11 items-center text-sm text-redup no-underline hover:underline">
            <span>
              Saldo rugi dibawa: <b className="num text-tinta">{formatRupiah(musim.saldo_rugi_dibawa)}</b> ›
            </span>
          </Link>
        )}
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-auto">
        {tombol && <div className="flex flex-col [&>button]:min-h-11 [&>button]:w-full">{tombol}</div>}
        {/* Pintasan catat dari beranda Tahap 2, dipertahankan atas keputusan pemilik (4 Des 2026). */}
        <div className="grid grid-cols-2 gap-2">
          <TautanTombol href={`/k/${usahaId}/catatan/belanja`}>Catat belanja</TautanTombol>
          <TautanTombol href={`/k/${usahaId}/catatan/kegiatan`}>Catat kegiatan</TautanTombol>
        </div>
      </div>
    </div>
  );
}
