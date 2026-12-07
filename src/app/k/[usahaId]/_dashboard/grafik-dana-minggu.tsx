/**
 * Dashboard › Dana operasional di tangan Pengelola: belanja per minggu (DO-10; rancangan Tahap 3 §5,
 * catatan-grafik §3.2; kritik ux W-5). Komponen server; menerima bagian DTO `dana_minggu` saja.
 *
 * - Kolom berkelompok per minggu: Kebun (seri-1) dan Pribadi Pengelola (seri-2), celah 2 px. Garis jatah padat 2 px
 *   tinta hanya melintang di slot batang Pribadi. Label langsung hanya untuk pribadi yang melebihi jatah, dan tidak di dua minggu bersebelahan
 *   (yang terbaru dipertahankan; `labelTakBerdesakan`).
 * - Di bawah tiap minggu HANYA ikon status (semua lebar; `title` dan nama aksesibel = label). Satu baris ringkasan di
 *   bawah grafik memuat keping lengkap untuk minggu yang tidak "Dalam jatah" (kritik ux W-5).
 * - 8 minggu terakhir di grafik; tabel memuat semua minggu, terbaru di atas, dengan baris jumlah DO-10.
 * - Satu-satunya grafik tanpa sakelar (RANCANGAN §3.3): selalu terlihat.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { Tanggal } from "@/inti/hitung/jenis";
import type { GrafikDanaMinggu as DtoDanaMinggu, MingguDana } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { nadaJatah } from "@/inti/tampil/dashboard/teks";
import { tanggalPendek, teksPersen } from "@/inti/tampil/teks-umum";
import { formatRupiah } from "@/inti/angka";
import { ChipStatus } from "@/ui/dasar";
import { KolomMinggu } from "@/ui/grafik/batang";
import { IkonStatus } from "@/ui/grafik/ikon-status";
import { GrafikKosong } from "@/ui/grafik/kosong";
import { Legenda, type ButirLegenda } from "@/ui/grafik/legenda";
import { PelacakMinggu, type IsiTooltip } from "@/ui/grafik/pelacak";
import {
  JENDELA_MINGGU,
  formatRingkas,
  jendela,
  labelMinggu,
  labelTakBerdesakan,
  persenDari,
  pitaKelompok,
  rentangJendela,
  rentangMinggu,
  tickRapi,
} from "@/ui/grafik/skala";
import { BarisPita, BidangPlot, SumbuMinggu } from "@/ui/grafik/sumbu";
import { TabelGrafik } from "@/ui/grafik/tabel";
import { GrafikKartu } from "@/ui/grafik/wadah";

const TINGGI_PLOT = 150;

function labelTabel(m: MingguDana): string {
  return `${tanggalPendek(m.minggu)}${m.berjalan ? " (berjalan)" : ""}`;
}

export function GrafikDanaMingguan({
  data,
  hariIni,
  id = "dana-operasional",
  judul = "Dana operasional di tangan Pengelola",
  sisipan,
  aksi,
  hrefParameter,
}: {
  data: DtoDanaMinggu;
  /** DtoDashboard.hari_ini, untuk "(berjalan, s.d. 2 Des)" di tooltip. */
  hariIni?: Tanggal | null;
  /** Jangkar `#dana-operasional`; null bila layar sudah memasangnya di pembungkus. */
  id?: JangkarDashboard | null;
  judul?: string;
  /** Isi layar di atas grafik (mis. meter dana operasional). */
  sisipan?: ReactNode;
  /** Tautan lanjut di kanan kepala kartu (mis. "Rincian dana ›" ke Buku › Dana operasional). */
  aksi?: ReactNode;
  /** Tautan "isi jatah" (Pengaturan › Parameter); hanya dikirim untuk Pemodal. */
  hrefParameter?: string | null;
}) {
  const semua = data.minggu;
  const jatah = data.jatah;
  const adaBelanja = semua.some((m) => m.kebun > 0 || m.pribadi > 0);
  const keterangan = "Belanja dari dana operasional per minggu, untuk kebun dan untuk pribadi Pengelola (Rp).";

  if (!adaBelanja) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={keterangan} aksi={aksi} sisipan={sisipan}>
        <GrafikKosong pesan="Belum ada belanja dari dana operasional." tinggi={TINGGI_PLOT} />
      </GrafikKartu>
    );
  }

  const w = jendela(semua, JENDELA_MINGGU);
  const skala = tickRapi(Math.max(0, ...w.map((m) => m.kebun), ...w.map((m) => m.pribadi), jatah ?? 0));
  const kelompok = pitaKelompok(w.length, 2);
  const tinggiJatah = jatah != null ? persenDari(jatah, skala.maks) : null;

  // Dua minggu berturut-turut melebihi jatah: hanya yang terbaru berlabel (label bertumpuk di HP).
  const berlabel = labelTakBerdesakan(w.map((m) => jatah != null && m.pribadi > jatah));
  const batang = w.map((m, i) => [
    { warna: "seri-1" as const, tinggi: persenDari(m.kebun, skala.maks) },
    {
      warna: "seri-2" as const,
      tinggi: persenDari(m.pribadi, skala.maks),
      acuan: tinggiJatah,
      label: berlabel[i] ? formatRingkas(m.pribadi) : null,
    },
  ]);

  const legenda: ButirLegenda[] = [
    { bentuk: "kotak", warna: "seri-1", teks: "Kebun" },
    { bentuk: "kotak", warna: "seri-2", teks: "Pribadi Pengelola" },
  ];
  if (jatah != null) legenda.push({ bentuk: "garis", warna: "tinta", teks: `Jatah pribadi ${formatRupiah(jatah)}/minggu` });

  const tooltip: IsiTooltip[] = w.map((m) => ({
    judul: rentangMinggu(m.minggu, hariIni),
    baris: [
      { nilai: formatRupiah(m.kebun), nama: "Kebun", kunci: "seri-1" },
      { nilai: formatRupiah(m.pribadi), nama: jatah != null ? `Pribadi, jatah ${formatRupiah(jatah)}` : "Pribadi", kunci: "seri-2" },
      ...(m.status_label ? [{ nilai: m.status_label, nama: "status", kunci: null }] : []),
    ],
  }));

  const melebihi = w.filter((m) => m.status === "melebihi_jatah");
  const tidakDalam = w.filter((m) => m.status != null && m.status !== "dalam_jatah");
  const labelAria = [
    `Belanja dana operasional per minggu, ${rentangJendela(w[0].minggu, w[w.length - 1].minggu)}`,
    jatah == null ? "jatah mingguan belum diisi" : melebihi.length ? `pribadi melebihi jatah pada ${melebihi.length} minggu` : "pribadi dalam jatah",
  ].join("; ");

  let ringkasStatus: ReactNode;
  if (jatah == null) {
    ringkasStatus = (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-redup">
        <span>Jatah mingguan belum diisi.</span>
        {hrefParameter && (
          <Link href={hrefParameter} className="inline-flex min-h-11 items-center font-bold text-hijau-teks underline underline-offset-2">
            Isi di Pengaturan › Parameter
          </Link>
        )}
      </p>
    );
  } else if (tidakDalam.length) {
    ringkasStatus = (
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
        {tidakDalam.map((m) => (
          <li key={m.minggu} className="inline-flex items-center gap-1.5">
            <ChipStatus nada={nadaJatah(m.status)} label={m.status_label ?? ""} />
            <span className="text-redup">minggu {labelMinggu(m.minggu, m.minggu)}</span>
          </li>
        ))}
      </ul>
    );
  } else if (w.some((m) => m.status != null)) {
    ringkasStatus = <p className="text-redup">Semua minggu dalam jatah.</p>;
  }

  const t = data.total;
  const ringkasan = (
    <>
      {ringkasStatus}
      <p className="text-redup">
        Seluruh {semua.length} minggu: kebun {formatRupiah(t.kebun)}, pribadi {formatRupiah(t.pribadi)}
        {t.persen_pribadi != null ? ` (${teksPersen(t.persen_pribadi)} dari belanja)` : ""}.
      </p>
    </>
  );

  const tabel = (
    <TabelGrafik
      caption="Belanja dana operasional per minggu (Rp), terbaru di atas"
      kolom={[{ judul: "Minggu" }, { judul: "Kebun", angka: true }, { judul: "Pribadi", angka: true }, { judul: "% pribadi", angka: true }, { judul: "Status" }]}
      baris={[...semua].reverse().map((m) => ({
        kunci: m.minggu,
        sel: [labelTabel(m), formatRupiah(m.kebun), formatRupiah(m.pribadi), m.persen_pribadi != null ? teksPersen(m.persen_pribadi) : "—", m.status_label ?? "—"],
      }))}
      kaki={["Jumlah", formatRupiah(t.kebun), formatRupiah(t.pribadi), t.persen_pribadi != null ? teksPersen(t.persen_pribadi) : "—", ""]}
    />
  );

  return (
    <GrafikKartu id={id} judul={judul} keterangan={keterangan} aksi={aksi} sisipan={sisipan} legenda={<Legenda butir={legenda} />} ringkasan={ringkasan} tabel={tabel}>
      <PelacakMinggu label={labelAria} minggu={tooltip}>
        <BidangPlot skala={skala} tinggi={TINGGI_PLOT}>
          <KolomMinggu kelompok={kelompok} minggu={batang} />
        </BidangPlot>
        <SumbuMinggu minggu={w} />
        <BarisPita n={w.length} className="justify-items-center pt-1" data-baris="status">
          {w.map((m) => (
            <div key={m.minggu} className="flex min-h-5 items-center justify-center">
              {m.status && m.status_label ? <IkonStatus nada={nadaJatah(m.status)} label={`Minggu ${labelMinggu(m.minggu, null)}: ${m.status_label}`} /> : null}
            </div>
          ))}
        </BarisPita>
      </PelacakMinggu>
    </GrafikKartu>
  );
}
