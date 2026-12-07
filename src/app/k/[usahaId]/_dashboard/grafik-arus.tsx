/**
 * Dashboard › Arus kas mingguan (AK-2) dan biaya kumulatif dibanding rencana (AG-11) (rancangan Tahap 3 §5,
 * catatan-grafik §3.1; kritik ux W-4, S-9; kritik bocor W-2). Komponen server; menerima bagian DTO `arus` saja.
 *
 * Dua panel bertumpuk berbagi sumbu minggu, masing-masing dengan SATU sumbu y (tidak pernah sumbu kanan):
 * - Panel A: kolom keluar (seri-1); bila `ada_masuk` (gerbang L), berkelompok dengan masuk (seri-2) dan berlegenda.
 *   Label langsung: minggu tertinggi dan minggu terakhir; tertinggi dilewati bila bersebelahan dengan yang terakhir
 *   (`labelTakBerdesakan`).
 * - Panel B: garis kumulatif (seri-1, isian 10 %, titik ujung 8 px). Garis acuan rencana padat 2 px tinta hanya bila
 *   `total_rencana > 0`. Label ujung dan label rencana diratakan kanan di dalam plot; pada wadah < 24rem label ujung
 *   pindah ke baris ringkasan di bawah panel (kritik ux S-9).
 * Gerbang: `total_rencana === null` = tergerbang N (tanpa garis, tanpa catatan, tanpa kolom %); `0` = anggaran belum
 * diisi (catatan tanpa tautan, kritik ux W-4).
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import type { GrafikArus as DtoArus, MingguArus } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { dasarUsaha, hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import { tanggalPendek, teksPersen } from "@/inti/tampil/teks-umum";
import { formatRupiah } from "@/inti/angka";
import { GarisAcuan } from "@/ui/grafik/acuan";
import { KolomMinggu, type BatangSeri } from "@/ui/grafik/batang";
import { GarisKumulatif } from "@/ui/grafik/garis";
import { GrafikKosong, TEKS_ANGGARAN_BELUM_DIISI } from "@/ui/grafik/kosong";
import { Legenda } from "@/ui/grafik/legenda";
import { PelacakMinggu, type BarisTooltip, type IsiTooltip } from "@/ui/grafik/pelacak";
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
  rupiahRingkas,
  tickRapi,
  titikGaris,
} from "@/ui/grafik/skala";
import { BidangPlot, SumbuMinggu } from "@/ui/grafik/sumbu";
import { TabelGrafik, type KolomTabel } from "@/ui/grafik/tabel";
import { GrafikKartu, JudulPanel } from "@/ui/grafik/wadah";

const TINGGI_A = 160;
const TINGGI_B = 120;
/** Jarak minimum (px) antara label ujung dan label rencana sebelum label ujung dipindah ke bawah garis. */
const JARAK_LABEL_PX = 22;

function labelTabel(m: MingguArus): string {
  return `${tanggalPendek(m.minggu)}${m.berjalan ? " (berjalan)" : ""}`;
}

export function GrafikArusKas({
  data,
  usahaId,
  hariIni,
  id = "arus-kas",
  lipat = false,
}: {
  data: DtoArus;
  usahaId: string;
  /** DtoDashboard.hari_ini, untuk "(berjalan, s.d. 2 Des)" di tooltip. */
  hariIni?: Tanggal | null;
  id?: JangkarDashboard | null;
  /** Kartu lipat tertutup bawaan (Dashboard, keputusan P-4). */
  lipat?: boolean;
}) {
  const semua = data.minggu;
  const adaMasuk = data.ada_masuk && semua.some((m) => m.masuk != null);
  const judul = adaMasuk ? "Uang keluar dan masuk per minggu" : "Uang keluar per minggu";
  const keterangan = `Semua pengeluaran Pemodal, termasuk investasi dan kasbon${adaMasuk ? "; masuk = hasil penjualan" : ""} (Rp).`;

  if (!semua.length) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={keterangan} lipat={lipat}>
        <GrafikKosong
          pesan="Belum ada transaksi. Grafik muncul sesudah pengeluaran pertama dicatat."
          tautan={{ href: hrefBuku(dasarUsaha(usahaId), "transaksi"), teks: "Buka Buku › Transaksi" }}
          tinggi={TINGGI_A}
        />
      </GrafikKartu>
    );
  }

  const w = jendela(semua, JENDELA_MINGGU);
  const akhir = w[w.length - 1];

  // Panel A
  const skalaA = tickRapi(Math.max(0, ...w.map((m) => m.keluar), ...(adaMasuk ? w.map((m) => m.masuk ?? 0) : [])));
  const kelompokA = pitaKelompok(w.length, adaMasuk ? 2 : 1);
  let iTertinggi = 0;
  w.forEach((m, i) => {
    if (m.keluar > w[iTertinggi].keluar) iTertinggi = i;
  });
  // Minggu tertinggi tidak diberi label bila bersebelahan dengan minggu terakhir (label akan bertumpuk di HP).
  const berlabel = labelTakBerdesakan(w.map((m, i) => (i === iTertinggi || i === w.length - 1) && m.keluar > 0));
  const batangA: BatangSeri[][] = w.map((m, i) => {
    const keluar: BatangSeri = {
      warna: "seri-1",
      tinggi: persenDari(m.keluar, skalaA.maks),
      label: berlabel[i] ? formatRingkas(m.keluar) : null,
    };
    return adaMasuk ? [keluar, { warna: "seri-2", tinggi: persenDari(m.masuk ?? 0, skalaA.maks) }] : [keluar];
  });

  // Panel B
  const rencana = data.total_rencana;
  const adaRencana = rencana != null && rencana > 0;
  const skalaB = tickRapi(Math.max(0, ...w.map((m) => m.kumulatif), adaRencana ? rencana : 0));
  const bentuk = titikGaris(
    w.map((m) => m.kumulatif),
    skalaB.maks,
  );
  const yUjung = bentuk.titik[bentuk.titik.length - 1]?.y ?? 0;
  const yRencana = adaRencana ? persenDari(rencana, skalaB.maks) : null;
  const labelUjung = `${rupiahRingkas(akhir.kumulatif)}${akhir.persen_rencana != null ? `, ${teksPersen(akhir.persen_rencana)} rencana` : ""}`;
  // Label ujung dan label rencana berdekatan: yang lebih rendah pindah ke bawah garisnya, agar keduanya tidak bertumpuk.
  const berdekatan = yRencana != null && (Math.abs(yUjung - yRencana) * TINGGI_B) / 100 < JARAK_LABEL_PX;
  const ujungDiBawah = berdekatan && yRencana != null && yUjung < yRencana;
  const rencanaDiBawah = berdekatan && !ujungDiBawah;
  const judulB = rencana != null ? "Biaya kumulatif dibanding rencana" : "Biaya kumulatif";

  const catatanB: string[] = [];
  if (rencana === 0) catatanB.push(`${TEKS_ANGGARAN_BELUM_DIISI}, jadi persen rencana belum bisa dihitung.`);
  if (rencana != null && data.rencana_belum_lengkap === true) catatanB.push("Sebagian pos rencana belum diketahui jumlahnya, jadi persen rencana belum final.");

  // Tooltip, nama grup, tabel
  const tooltip: IsiTooltip[] = w.map((m) => {
    const baris: BarisTooltip[] = [{ nilai: formatRupiah(m.keluar), nama: "Keluar", kunci: "seri-1" }];
    if (adaMasuk) baris.push({ nilai: formatRupiah(m.masuk ?? 0), nama: "Masuk", kunci: "seri-2" });
    baris.push({
      nilai: formatRupiah(m.kumulatif),
      nama: m.persen_rencana != null ? `Kumulatif, ${teksPersen(m.persen_rencana)} rencana` : "Kumulatif",
      kunci: "seri-1",
    });
    return { judul: rentangMinggu(m.minggu, hariIni), baris };
  });

  const labelAria = [
    `${judul}, ${rentangJendela(w[0].minggu, akhir.minggu)}, tertinggi ${formatRupiah(w[iTertinggi].keluar)} pada minggu ${labelMinggu(w[iTertinggi].minggu, w[iTertinggi].minggu)}`,
    `biaya kumulatif ${formatRupiah(akhir.kumulatif)}${akhir.persen_rencana != null ? `, ${teksPersen(akhir.persen_rencana)} dari rencana ${formatRupiah(rencana)}` : ""}`,
  ].join("; ");

  const adaPersen = rencana != null;
  const kolom: KolomTabel[] = [{ judul: "Minggu" }, { judul: "Keluar", angka: true }];
  if (adaMasuk) kolom.push({ judul: "Masuk", angka: true });
  kolom.push({ judul: "Kumulatif", angka: true });
  if (adaPersen) kolom.push({ judul: "% rencana", angka: true });
  const tabel = (
    <TabelGrafik
      caption={`Arus kas per minggu (Rp), terbaru di atas${adaRencana ? `; rencana ${formatRupiah(rencana)}` : ""}`}
      kolom={kolom}
      baris={[...semua].reverse().map((m) => ({
        kunci: m.minggu,
        sel: [
          labelTabel(m),
          formatRupiah(m.keluar),
          ...(adaMasuk ? [formatRupiah(m.masuk ?? 0)] : []),
          formatRupiah(m.kumulatif),
          ...(adaPersen ? [m.persen_rencana != null ? teksPersen(m.persen_rencana) : "—"] : []),
        ],
      }))}
    />
  );

  const legenda = adaMasuk ? (
    <Legenda
      butir={[
        { bentuk: "kotak", warna: "seri-1", teks: "Keluar" },
        { bentuk: "kotak", warna: "seri-2", teks: "Masuk" },
      ]}
    />
  ) : null;

  return (
    <GrafikKartu id={id} judul={judul} keterangan={keterangan} legenda={legenda} tabel={tabel} lipat={lipat}>
      <PelacakMinggu label={labelAria} minggu={tooltip}>
        <BidangPlot skala={skalaA} tinggi={TINGGI_A}>
          <KolomMinggu kelompok={kelompokA} minggu={batangA} />
        </BidangPlot>
        <JudulPanel keterangan={catatanB.length ? catatanB.join(" ") : null}>{judulB}</JudulPanel>
        <BidangPlot skala={skalaB} tinggi={TINGGI_B} jenis="garis">
          {yRencana != null && <GarisAcuan tinggi={yRencana} label={`Rencana ${rupiahRingkas(rencana ?? 0)}`} posisiLabel={rencanaDiBawah ? "bawah" : "atas"} />}
          <GarisKumulatif bentuk={bentuk} />
          <span
            data-label-ujung=""
            className="absolute right-0 whitespace-nowrap text-xs font-bold leading-none text-tinta @max-sm:hidden"
            style={ujungDiBawah ? { top: `calc(${100 - yUjung}% + 8px)` } : { bottom: `calc(${yUjung}% + 8px)` }}
          >
            {labelUjung}
          </span>
        </BidangPlot>
        <SumbuMinggu minggu={w} />
      </PelacakMinggu>
      <p className="hidden text-sm font-bold @max-sm:block">Kumulatif {labelUjung}</p>
    </GrafikKartu>
  );
}
