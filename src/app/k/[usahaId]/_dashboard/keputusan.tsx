/**
 * Dashboard › Dua angka keputusan (prototipe bagian 3; rancangan Tahap 3 §4.2, D-19, D-22; kritik ux S-1, W-7).
 * Komponen server; hanya menerima bagian DTO `kebutuhan`, `dana`, dan sorotan SR-9.
 *
 * (a) "Dana perlu disiapkan · 30 hari": DN-6 besar, tautan ke `#kebutuhan`. Kalimat dan keping diambil dari sorotan
 *     SR-9 yang sudah tergerbang sama dengan `kebutuhan` (N). Keadaan "belum bisa dihitung" memakai
 *     `kebutuhanBelumBisaDihitung` atas `kebutuhan.ada_rencana/ada_hutang`, sama dengan kalimat SR-9 dan kartu DN, sehingga
 *     kebun tanpa rencana dan tanpa hutang membaca "Belum ada rencana atau hutang untuk dihitung" (ux W-7) tanpa keping OK.
 * (b) "Dana operasional cukup": `HeroDana` Hari ini dipakai ulang dengan salinan untuk Pemodal (ux S-1). Skala bilah
 *     dan tanda batas aman dari `ambang_sorotan` (D-19), sudah ada di `dana.hari_*`.
 * (c) "Proyeksi laba musim" (kartu ketiga prototipe; rancangan Tahap 5 D-22, §6.2): PR-4 dari `potongKartuProyeksi`
 *     modul (Pemodal saja; null tanpa musim berjalan atau tanpa lahan ikut → kartu tidak dirender dan grid kembali ke
 *     dua kolom). Masukan proyeksi kosong: "Isi produktivitas untuk melihat proyeksi", tanpa angka (rugi semu −PR-3
 *     tidak pernah tampil). Keping "Rugi" hanya bila PR-4 < 0.
 * Grid: kelas Tailwind harfiah per banyak kartu; tiga kartu berdampingan baru di `xl` agar Rupiah 34 px tidak terjepit.
 */
import Link from "next/link";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { DtoDashboard, SorotanDash } from "@/inti/tampil/dashboard/jenis";
import { kebutuhanBelumBisaDihitung, nadaSorotan } from "@/inti/tampil/dashboard/teks";
import { jangkar } from "@/inti/tampil/dashboard/tujuan";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import type { DtoProyeksiDashboard } from "@/modul/tanaman/tampil/jenis";
import { ChipStatus } from "@/ui/dasar";
import { HeroDana } from "../_hari-ini/tampilan";

/** Kelas grid per banyak kartu (harfiah, agar terbaca Tailwind). */
const GRID_KARTU: Readonly<Record<number, string>> = { 1: "", 2: "lg:grid-cols-2", 3: "lg:grid-cols-2 xl:grid-cols-3" };

function KartuProyeksiLaba({ proyeksi }: { proyeksi: NonNullable<DtoProyeksiDashboard> }) {
  const { laba } = proyeksi;
  const kosong = proyeksi.isi_kurang || laba == null;
  return (
    <section aria-labelledby="judul-proyeksi" className="flex min-w-0 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="judul-proyeksi" className="text-[13px] font-semibold text-redup">
          Proyeksi laba musim
        </h2>
        {kosong ? (
          <p className="text-[17px] font-extrabold leading-snug">Isi produktivitas untuk melihat proyeksi</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="num min-w-0 break-words text-[34px] font-extrabold leading-tight tracking-tight">{rupiahBertanda(laba)}</p>
              {laba < 0 && <ChipStatus nada="perhatian" label="Rugi" />}
            </div>
            <span className="inline-flex min-h-[26px] items-center self-start rounded-full border-2 border-rangka bg-latar px-2.5 text-xs font-bold text-tinta">
              Pada {formatAngka(proyeksi.produktivitas, 2)} ton/ha × {formatRupiah(proyeksi.harga)}/kg
            </span>
            {proyeksi.bagian_pengelola != null && (
              <p className="text-[13px] leading-snug text-redup">
                Bagian Pengelola {rupiahBertanda(proyeksi.bagian_pengelola)} (bagi hasil {proyeksi.porsi_label}).
              </p>
            )}
          </>
        )}
      </div>
      <div className="mt-auto border-t border-garis pt-2">
        <Link href={proyeksi.href} className="-my-1.5 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
          Lihat kelayakan ›
        </Link>
      </div>
    </section>
  );
}

function KartuKebutuhan({ kebutuhan, sr9 }: { kebutuhan: NonNullable<DtoDashboard["kebutuhan"]>; sr9: SorotanDash | null }) {
  // Aturan ux W-7 yang sama dengan kalimat SR-9 dan kartu DN: tanpa keping OK bila belum bisa dihitung.
  const belumBisa = kebutuhanBelumBisaDihitung({ perlu_disiapkan: kebutuhan.perlu, ada_rencana: kebutuhan.ada_rencana, ada_hutang: kebutuhan.ada_hutang });
  return (
    <section aria-labelledby="judul-perlu" className="flex min-w-0 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="judul-perlu" className="text-[13px] font-semibold text-redup">
          Dana perlu disiapkan · 30 hari
        </h2>
        <p className="num text-[34px] font-extrabold leading-tight tracking-tight">{formatRupiah(Math.max(0, kebutuhan.perlu))}</p>
        {sr9 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {!belumBisa && <ChipStatus nada={nadaSorotan(sr9.status)} label={sr9.status_label} />}
            <span className="text-sm font-medium text-redup">{sr9.keterangan}</span>
          </div>
        )}
      </div>
      <p className="text-[13px] leading-snug text-redup">Hutang jatuh tempo dan sisa rencana 30 hari ke depan, dikurangi sisa dana operasional di tangan Pengelola.</p>
      <div className="mt-auto border-t border-garis pt-2">
        <Link href={jangkar("kebutuhan")} className="-my-1.5 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
          Lihat perhitungannya ›
        </Link>
      </div>
    </section>
  );
}

export function KeputusanDashboard({
  kebutuhan,
  dana,
  sorotan,
  proyeksi = null,
  adaDana = true,
  hrefDana,
}: {
  kebutuhan: DtoDashboard["kebutuhan"];
  dana: DtoDashboard["dana"];
  sorotan: SorotanDash[];
  /** Kartu Proyeksi laba (Tahap 5 D-22); null/tidak ada = tidak dirender. */
  proyeksi?: DtoProyeksiDashboard;
  /**
   * Sudah ada kiriman dana operasional atau belanjanya (DO-1 atau DO-2 bukan 0). false: judul kartu dana netral
   * (judul bawaan `HeroDana`), bukan "Dana operasional cukup" di atas Rp 0 (temuan walkthrough Tahap 6 S-3). Judul
   * juga netral bila ada talangan atau status SR-2 kritis.
   */
  adaDana?: boolean;
  /** Tautan opsional ke Buku › Dana operasional di kanan atas kartu dana. */
  hrefDana?: string;
}) {
  const sr9 = sorotan.find((s) => s.kode === "SR-9") ?? null;
  // "Dana operasional cukup" hanya bila dana memang tidak bermasalah: sudah ada data, tanpa talangan, dan SR-2 tidak
  // kritis. Selain itu judul netral bawaan `HeroDana`, supaya judul tidak bertentangan dengan chip Talangan (poles S-3).
  const cukup = adaDana && !(dana.talangan > 0) && dana.status !== "kritis";
  const banyak = 1 + (kebutuhan ? 1 : 0) + (proyeksi ? 1 : 0);
  return (
    <div className={`grid gap-4 ${GRID_KARTU[banyak]}`}>
      {kebutuhan && <KartuKebutuhan kebutuhan={kebutuhan} sr9={sr9} />}
      <HeroDana
        dana={dana}
        judul={cukup ? "Dana operasional cukup" : undefined}
        hrefRincian={hrefDana}
        pesanTalangan={`Pengelola menalangi ${formatRupiah(dana.talangan)}. Kirim dana operasional sekarang.`}
      >
        <div className="mt-auto border-t border-garis pt-2">
          <Link href={jangkar("dana-operasional")} className="-my-1.5 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
            Lihat belanja per minggu ›
          </Link>
        </div>
      </HeroDana>
      {proyeksi && <KartuProyeksiLaba proyeksi={proyeksi} />}
    </div>
  );
}
