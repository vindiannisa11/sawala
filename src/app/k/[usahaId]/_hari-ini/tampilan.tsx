/**
 * Potongan tampilan layar Hari ini (komponen server; hanya menerima DTO dari src/inti/tampil/hari-ini.ts).
 * Gaya dan urutan mengikuti prototipe Hari ini (Main.dc.html, 390 px): kartu putih bergaris, sudut 16 px,
 * tombol tinggi ≥ 48 px.
 */
import { GAYA_TANDA, Ikon, IkonPanah, IkonTanda } from "@/ui/ikon";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { DanaHariIni, EntriHariIni, JatahHariIni, PanelHariIni } from "@/inti/tampil/hari-ini";
import { teksCukupHari } from "@/inti/tampil/teks-umum";
import { TEKS_SPANDUK_BELUM_SIAP } from "@/inti/tampil/persiapan";

function batas(n: number, min: number, maks: number) {
  return Math.min(maks, Math.max(min, n));
}

const KARTU = "flex flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5";

/**
 * Kartu utama: sisa dana operasional (DO-5), perkiraan cukup hari (DO-8) dengan bilah berskala ambang SR-2.
 * "cukup ±N hari" dibulatkan ROUND Excel lewat `teksCukupHari` (rancangan Tahap 3 D-10), sama dengan KA-6 dan Buku › Dana.
 * `judul` dan `pesanTalangan` opsional (kritik ux S-1): bawaannya salinan untuk Pengelola di Hari ini; dashboard
 * Pemodal mengirim salinannya sendiri.
 */
export type RingkasanDanaWeb = {
  diterima: number;
  dibelanjakan: number;
  banyakKiriman: number;
};

export function HeroDana({
  dana,
  children,
  judul = "Sisa dana operasional",
  pesanTalangan = "Belanja melebihi kiriman. Minta Pemodal mengirim dana.",
  hrefRincian,
  ringkasanWeb,
  className,
}: {
  dana: DanaHariIni;
  children?: ReactNode;
  judul?: string;
  pesanTalangan?: string;
  hrefRincian?: string;
  ringkasanWeb?: RingkasanDanaWeb;
  className?: string;
}) {
  const kritis = dana.status === "kritis";
  const skala = Math.max(1, dana.hari_perhatian * 2);
  const persen = batas((dana.cukup_hari / skala) * 100, 0, 100);
  const tandaPersen = batas((dana.hari_perhatian / skala) * 100, 0, 100);
  const warnaBar = kritis ? "bg-merah" : dana.status === "perhatian" ? "bg-oker" : "bg-hijau";
  const cukup = teksCukupHari(dana.cukup_hari, dana.laju_per_hari);
  const teksLaju =
    dana.laju_per_hari > 0 ? (
      <span className="num text-xs font-semibold text-redup">Laju {formatRupiah(dana.laju_per_hari)}/hari</span>
    ) : null;
  let keterangan: ReactNode;
  if (dana.talangan > 0) {
    keterangan = (
      <div className="flex flex-col gap-1">
        <span className="inline-flex min-h-[26px] items-center self-start rounded-full border-2 border-rangka bg-merah-muda px-2.5 text-sm font-extrabold text-merah">
          Talangan {formatRupiah(dana.talangan)}
        </span>
        <span className="text-sm text-redup">{pesanTalangan}</span>
      </div>
    );
  } else if (cukup == null) {
    keterangan = <span className="text-base font-semibold text-redup">Perkiraan cukup berapa hari muncul sesudah ada kiriman dan belanja.</span>;
  } else if (kritis) {
    keterangan = (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex min-h-[26px] items-center rounded-full border-2 border-rangka bg-merah-muda px-2.5 text-sm font-extrabold text-merah">
          cukup ± {cukup} hari
        </span>
        {teksLaju}
      </div>
    );
  } else if (dana.status === "perhatian") {
    keterangan = (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex min-h-[26px] items-center rounded-full border-2 border-rangka bg-kuning px-2.5 text-sm font-extrabold text-tinta">
          cukup ± {cukup} hari
        </span>
        {teksLaju}
      </div>
    );
  } else {
    keterangan = (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex min-h-[26px] items-center rounded-full border-2 border-rangka bg-hijau-muda px-2.5 text-sm font-extrabold text-hijau-teks">
          cukup ± {cukup} hari
        </span>
        {teksLaju}
      </div>
    );
  }
  return (
    <section className={className ? `${KARTU} gap-4 ${className}` : `${KARTU} gap-4`}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-redup">{judul}</h2>
            {hrefRincian && (
              <Link href={hrefRincian} className="-my-1 inline-flex min-h-9 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
                Rincian dana ›
              </Link>
            )}
          </div>
          <p className="num text-[34px] font-extrabold leading-tight tracking-tight">{formatRupiah(dana.nilai)}</p>
          {keterangan}
        </div>
        {dana.laju_per_hari > 0 && dana.talangan <= 0 && (
          <div className="flex flex-col gap-1.5">
            <div
              role="img"
              aria-label={`Dana cukup sekitar ${formatAngka(dana.cukup_hari, 1)} hari; batas aman ${dana.hari_perhatian} hari`}
              data-jalur=""
              className="relative h-3 overflow-hidden rounded-md bg-grafik-grid"
            >
              <div data-tanda="" className={`h-full rounded-md ${warnaBar}`} style={{ width: `${persen}%` }} />
              <div data-tanda="" className="absolute inset-y-0 w-0.5 bg-tinta" style={{ left: `${tandaPersen}%` }} />
            </div>
            <div className="flex justify-between text-xs font-semibold text-redup">
              <span>0 hari</span>
              <span>Batas aman {dana.hari_perhatian} hari</span>
              <span>{skala} hari</span>
            </div>
          </div>
        )}
        {ringkasanWeb && (
          <div className="hidden lg:grid lg:grid-cols-2 lg:gap-2.5">
            <div className="flex flex-col gap-0.5 rounded-xl border-2 border-rangka bg-latar px-3 py-2">
              <span className="text-xs font-semibold text-redup">
                Diterima{ringkasanWeb.banyakKiriman > 0 ? ` (${ringkasanWeb.banyakKiriman}×)` : ""}
              </span>
              <span className="num text-[15px] font-extrabold leading-snug text-tinta">{formatRupiah(ringkasanWeb.diterima)}</span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-xl border-2 border-rangka bg-latar px-3 py-2">
              <span className="text-xs font-semibold text-redup">Sudah dibelanjakan</span>
              <span className="num text-[15px] font-extrabold leading-snug text-tinta">{formatRupiah(ringkasanWeb.dibelanjakan)}</span>
            </div>
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

/** Bagian jatah di dalam kartu dana: belanja pribadi minggu ini dibanding jatah (DO-10, K-11). */
export function BagianJatah({ jatah, tombol }: { jatah: JatahHariIni; tombol: ReactNode }) {
  const persen = jatah.per_minggu && jatah.per_minggu > 0 ? batas(Math.round((jatah.terpakai_minggu_ini / jatah.per_minggu) * 100), 0, 100) : 0;
  return (
    <div className="mt-auto flex flex-col gap-3 border-t border-garis pt-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-base">
          <span className="font-bold">Belanja pribadi minggu ini</span>
          <span className="num whitespace-nowrap font-semibold text-redup">
            {formatRupiah(jatah.terpakai_minggu_ini)}
            {jatah.per_minggu != null ? ` / ${formatRupiah(jatah.per_minggu)}` : ""}
          </span>
        </div>
        {jatah.per_minggu != null && (
          <div role="img" aria-label={`Belanja pribadi ${persen} persen dari jatah mingguan`} className="h-2.5 overflow-hidden rounded-[5px] bg-grafik-grid">
            <div className={`h-full rounded-[5px] ${jatah.lewat ? "bg-merah" : "bg-hijau"}`} style={{ width: `${persen}%` }} />
          </div>
        )}
      </div>
      {tombol}
    </div>
  );
}

/** Dua tombol besar Catat kegiatan / Catat belanja (RANCANGAN §7.2). */
export function TombolCatat({ usahaId, className }: { usahaId: string; className?: string }) {
  const gaya =
    "flex min-h-24 flex-col items-start justify-between gap-2.5 rounded-kartu border-2 border-rangka bg-kartu p-3.5 text-left text-tinta no-underline shadow-tombol transition-transform active:translate-y-[2px] active:shadow-none";
  return (
    <div className={className ? `grid grid-cols-2 gap-3 lg:gap-4 ${className}` : "grid grid-cols-2 gap-3 lg:gap-4"}>
      <Link href={`/k/${usahaId}/catatan/kegiatan`} className={gaya}>
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${GAYA_TANDA.KEG}`}>
          <Ikon nama="kegiatan" ukuran={24} />
        </span>
        <span className="text-[17px] font-extrabold">Catat kegiatan</span>
      </Link>
      <Link href={`/k/${usahaId}/catatan/belanja`} className={gaya}>
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${GAYA_TANDA.BLJ}`}>
          <Ikon nama="belanja" ukuran={24} />
        </span>
        <span className="text-[17px] font-extrabold">Catat belanja</span>
      </Link>
    </div>
  );
}

/** Panel modul (HST, fase, panen, jadwal hari ini); tidak dirender bila kosong. */
/**
 * Panel modul (K-15; Tahap 5 §5.4, D-16, ux W-7). `tautanJadwal` (tautan ke jadwal lengkap) dan `tombolRambut`
 * (lembar klien keluar rambut per lahan) disusun halaman; komponen ini hanya menaruhnya.
 */
export function KartuPanelModul({
  panel,
  dasar,
  tautanJadwal,
  tombolRambut,
}: {
  panel: PanelHariIni | null;
  /** Alamat dasar kebun (`/k/{id}`) untuk menautkan tiap baris lahan ke kartu lahannya. */
  dasar?: string;
  tautanJadwal?: { href: string; teks: string } | null;
  tombolRambut?: (u: PanelHariIni["unit"][number]) => ReactNode;
}) {
  if (!panel || (!panel.unit.length && !panel.jadwal.length)) return null;
  return (
    <section className={KARTU}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="text-lg font-extrabold leading-tight">{panel.judul}</h2>
        {tautanJadwal && (
          <Link href={tautanJadwal.href} className="-my-2 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
            {tautanJadwal.teks}
          </Link>
        )}
      </div>
      {panel.unit.length > 0 && (
        <ul className="flex flex-col divide-y divide-garis">
          {panel.unit.map((x) => {
            const tombol = x.rambut && tombolRambut ? tombolRambut(x) : null;
            const konten = (
              <>
                <PilLahan kode={x.lahan} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="num text-base font-extrabold leading-snug text-tinta">
                      {x.umur != null ? `${x.umur} ${panel.istilah_umur ?? "hari"}` : "Umur belum diketahui"}
                    </span>
                    {x.fase && (
                      <span className="inline-flex items-center rounded-full border-2 border-rangka bg-hijau-muda px-2 py-0.5 text-xs font-bold leading-none text-hijau-teks">
                        {x.fase}
                      </span>
                    )}
                  </span>
                  {x.panen && <span className="text-sm text-redup">{x.panen}</span>}
                </div>
              </>
            );
            return (
              <li key={x.unit_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 first:pt-0.5 last:pb-0.5">
                {dasar ? (
                  <Link
                    href={`${dasar}/lahan/${encodeURIComponent(x.unit_id)}`}
                    className="flex min-w-0 flex-1 items-start gap-3 rounded-xl py-1 text-tinta no-underline hover:bg-latar/60 sm:-mx-2 sm:px-2"
                  >
                    {konten}
                    <IkonPanah className="mt-1 flex-none text-redup" />
                  </Link>
                ) : (
                  <div className="flex min-w-0 flex-1 items-start gap-3">{konten}</div>
                )}
                {tombol && <div className="shrink-0">{tombol}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {/* Temuan walkthrough S-3: lahan ikut yang belum bertanggal tanam; tautan hanya bila boleh catat_tanam. */}
      {panel.tanpa_tanggal && panel.tanpa_tanggal.lahan.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-2.5 text-sm text-redup">
          <span>{`Belum ada tanggal tanam: ${panel.tanpa_tanggal.lahan.join(", ")}`}</span>
          {panel.tanpa_tanggal.href && (
            <Link href={panel.tanpa_tanggal.href} className="-my-2 inline-flex min-h-11 items-center font-bold text-hijau-teks no-underline hover:underline">
              Isi ›
            </Link>
          )}
        </div>
      )}
      {panel.jadwal.length > 0 && (
        <div className={`flex flex-col gap-2 ${panel.unit.length > 0 || (panel.tanpa_tanggal && panel.tanpa_tanggal.lahan.length > 0) ? "border-t border-garis pt-3" : ""}`}>
          <h3 className="text-base font-extrabold">Terjadwal hari ini</h3>
          <ul className="flex flex-col gap-2">
            {panel.jadwal.map((j, i) => (
              <li key={i} className="flex items-start gap-3">
                <PilLahan kode={j.lahan} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-base font-bold">{j.uraian}</span>
                  {j.keterangan && <span className="text-sm text-redup">{j.keterangan}</span>}
                  {j.status_catat && <ChipStatusCatat status={j.status_catat} />}
                </div>
                {/* Tahap 6 W-4: Catat dari jadwal menaut catatan ke baris ini; hilang sesudah tertaut. */}
                {j.href_catat && (
                  <Link
                    href={j.href_catat}
                    className="-my-1 inline-flex min-h-11 shrink-0 items-center rounded-[14px] border-2 border-rangka bg-white px-3.5 text-base font-bold text-tinta no-underline hover:bg-latar"
                  >
                    Catat
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {panel.catatan && <p className="text-sm text-redup">{panel.catatan}</p>}
    </section>
  );
}

/** Teks chip status catat jadwal (Tahap 6 D-27), dipakai juga halaman Jadwal. */
export const TEKS_STATUS_CATAT = { selesai: "Sudah dicatat", rencana: "Direncanakan" } as const;

/** Chip TL-12: Sudah dicatat (hijau) / Direncanakan (info). */
export function ChipStatusCatat({ status }: { status: "selesai" | "rencana" }) {
  return (
    <span
      className={`inline-flex min-h-7 items-center self-start rounded-full border-2 border-rangka px-2.5 text-[13px] font-bold ${
        status === "selesai" ? "bg-hijau-muda text-hijau-teks" : "bg-info-muda text-info-teks"
      }`}
    >
      {TEKS_STATUS_CATAT[status]}
    </span>
  );
}

/**
 * Spanduk "kebun belum siap" (Tahap 6 W-3; predikat F0 `kebunSiap`): DI ATAS formulir, bukan pengganti. `siap` dari
 * `DtoHariIni.kebun_siap` (false hanya untuk Pengelola). Teks dari satu sumber, `TEKS_SPANDUK_BELUM_SIAP`.
 */
export function SpandukBelumSiap({ siap }: { siap: boolean }) {
  if (siap) return null;
  return (
    <p role="status" className="rounded-kartu border-2 border-rangka bg-info-muda px-4 py-3 text-base font-semibold text-info-teks">
      {TEKS_SPANDUK_BELUM_SIAP.judul}. {TEKS_SPANDUK_BELUM_SIAP.ket}
    </p>
  );
}

export function PilLahan({ kode }: { kode: string | null }) {
  return (
    <span className="flex h-7 min-w-9 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-hijau-muda px-2 text-[13px] font-extrabold text-hijau-teks">{kode ?? "Umum"}</span>
  );
}

/** Entri hari ini (sendiri), bisa diketuk untuk diubah. */
export function DaftarEntri({
  entri,
  dasar,
  batasTampil = 2,
  className,
}: {
  entri: EntriHariIni[];
  dasar?: string;
  batasTampil?: number;
  className?: string;
}) {
  const tampil = entri.slice(0, batasTampil);
  const sisa = entri.length - tampil.length;
  return (
    <section className={className ? `${KARTU} ${className}` : KARTU}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold leading-tight">Entri hari ini</h2>
        {dasar && entri.length > 0 && (
          <Link href={`${dasar}/catatan?tgl=hari`} className="-my-1 inline-flex min-h-9 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
            {sisa > 0 ? `Semua (${entri.length}) ›` : "Lihat di Catatan ›"}
          </Link>
        )}
      </div>
      {entri.length === 0 ? (
        <p className="text-base text-redup">Belum ada entri hari ini. Catatan kegiatan dan belanja akan muncul di sini.</p>
      ) : (
        <ul className="flex flex-col">
          {tampil.map((e) => {
            const satuBaris = !e.rinci && !e.nilai_sub;
            return (
              <li key={e.id} className="border-t border-garis first:border-t-0">
                <Link
                  href={e.href}
                  className={`flex min-h-14 gap-3 py-2.5 text-tinta no-underline hover:bg-latar/60 sm:-mx-2 sm:rounded-xl sm:px-2 ${satuBaris ? "items-center" : "items-start"}`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${satuBaris ? "" : "mt-0.5"} ${GAYA_TANDA[e.tanda]}`}>
                    <IkonTanda tanda={e.tanda} ukuran={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="text-base font-extrabold leading-snug">{e.judul}</span>
                      {e.lahan && (
                        <span
                          className={`inline-flex items-center rounded-full border-2 border-rangka px-2 py-0.5 text-xs font-extrabold leading-none ${
                            e.lahan === "Umum" ? "bg-netral-muda text-netral-teks" : "bg-hijau-muda text-hijau-teks"
                          }`}
                        >
                          {e.lahan}
                        </span>
                      )}
                      {e.tanda === "PRB" && (
                        <span className="inline-flex items-center rounded-full border-2 border-rangka bg-oker-muda px-2 py-0.5 text-xs font-bold leading-none text-oker-teks">
                          Pribadi
                        </span>
                      )}
                    </span>
                    {e.rinci && <span className="line-clamp-2 text-[13px] leading-snug text-redup">{e.rinci}</span>}
                  </span>
                  {(e.nilai != null || e.hok || e.nilai_sub) && (
                    <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                      {e.nilai != null && <span className="num whitespace-nowrap text-base font-extrabold leading-snug">{formatRupiah(e.nilai)}</span>}
                      {e.hok && <span className="num whitespace-nowrap text-base font-extrabold leading-snug">{e.hok}</span>}
                      {e.nilai_sub && <span className="num whitespace-nowrap text-[13px] font-semibold leading-snug text-redup">{e.nilai_sub}</span>}
                    </span>
                  )}
                  <IkonPanah className={`flex-none text-redup ${satuBaris ? "" : "mt-1"}`} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
