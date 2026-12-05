/**
 * Potongan tampilan layar Hari ini (komponen server; hanya menerima DTO dari src/inti/tampil/hari-ini.ts).
 * Gaya dan urutan mengikuti prototipe Hari ini (Main.dc.html, 390 px): kartu putih bergaris, sudut 16 px,
 * tombol tinggi ≥ 48 px.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { DanaHariIni, EntriHariIni, JatahHariIni, PanelHariIni } from "@/inti/tampil/hari-ini";
import { teksCukupHari } from "@/inti/tampil/teks-umum";
import { TEKS_SPANDUK_BELUM_SIAP } from "@/inti/tampil/persiapan";

function batas(n: number, min: number, maks: number) {
  return Math.min(maks, Math.max(min, n));
}

const KARTU = "flex flex-col gap-3 rounded-kartu border border-garis bg-kartu p-4";

/**
 * Kartu utama: sisa dana operasional (DO-5), perkiraan cukup hari (DO-8) dengan bilah berskala ambang SR-2.
 * "cukup ±N hari" dibulatkan ROUND Excel lewat `teksCukupHari` (rancangan Tahap 3 D-10), sama dengan KA-6 dan Buku › Dana.
 * `judul` dan `pesanTalangan` opsional (kritik ux S-1): bawaannya salinan untuk Pengelola di Hari ini; dashboard
 * Pemodal mengirim salinannya sendiri.
 */
export function HeroDana({
  dana,
  children,
  judul = "Sisa dana operasional",
  pesanTalangan = "Belanja melebihi kiriman. Minta Pemodal mengirim dana.",
}: {
  dana: DanaHariIni;
  children?: ReactNode;
  judul?: string;
  pesanTalangan?: string;
}) {
  const kritis = dana.status === "kritis";
  const skala = Math.max(1, dana.hari_perhatian * 2);
  const persen = batas((dana.cukup_hari / skala) * 100, 0, 100);
  const tandaPersen = batas((dana.hari_perhatian / skala) * 100, 0, 100);
  const warnaBar = kritis ? "bg-merah" : dana.status === "perhatian" ? "bg-oker" : "bg-hijau";
  const cukup = teksCukupHari(dana.cukup_hari, dana.laju_per_hari);
  let keterangan: ReactNode;
  if (dana.talangan > 0) {
    keterangan = (
      <div className="flex flex-col gap-1">
        <span className="inline-flex min-h-[26px] items-center self-start rounded-full bg-merah-muda px-2.5 text-sm font-extrabold text-merah">
          Talangan {formatRupiah(dana.talangan)}
        </span>
        <span className="text-sm text-redup">{pesanTalangan}</span>
      </div>
    );
  } else if (cukup == null) {
    keterangan = <span className="text-[15px] font-semibold text-redup">Perkiraan cukup berapa hari muncul sesudah ada kiriman dan belanja.</span>;
  } else if (kritis) {
    keterangan = (
      <span className="inline-flex min-h-[26px] items-center self-start rounded-full bg-merah-muda px-2.5 text-sm font-extrabold text-merah">
        cukup ± {cukup} hari
      </span>
    );
  } else {
    keterangan = (
      <span className={`text-[15px] font-bold ${dana.status === "perhatian" ? "text-oker-teks" : "text-hijau-teks"}`}>cukup ± {cukup} hari</span>
    );
  }
  return (
    <section className={KARTU}>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[13px] font-semibold text-redup">{judul}</h2>
        <p className="num text-[34px] font-extrabold leading-tight tracking-tight">{formatRupiah(dana.nilai)}</p>
        {keterangan}
      </div>
      {dana.laju_per_hari > 0 && dana.talangan <= 0 && (
        <div className="flex flex-col gap-1.5">
          <div
            role="img"
            aria-label={`Dana cukup sekitar ${formatAngka(dana.cukup_hari, 1)} hari; batas aman ${dana.hari_perhatian} hari`}
            data-jalur=""
            className="relative h-3 overflow-hidden rounded-md bg-[#e8ebe3]"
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
      {children}
    </section>
  );
}

/** Bagian jatah di dalam kartu dana: belanja pribadi minggu ini dibanding jatah (DO-10, K-11). */
export function BagianJatah({ jatah, tombol }: { jatah: JatahHariIni; tombol: ReactNode }) {
  const persen = jatah.per_minggu && jatah.per_minggu > 0 ? batas(Math.round((jatah.terpakai_minggu_ini / jatah.per_minggu) * 100), 0, 100) : 0;
  return (
    <>
      <div className="h-px bg-[#e8ebe3]" />
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="font-bold">Belanja pribadi minggu ini</span>
          <span className="num whitespace-nowrap font-semibold text-redup">
            {formatRupiah(jatah.terpakai_minggu_ini)}
            {jatah.per_minggu != null ? ` / ${formatRupiah(jatah.per_minggu)}` : ""}
          </span>
        </div>
        {jatah.per_minggu != null && (
          <div role="img" aria-label={`Belanja pribadi ${persen} persen dari jatah mingguan`} className="h-2.5 overflow-hidden rounded-[5px] bg-[#e8ebe3]">
            <div className={`h-full rounded-[5px] ${jatah.lewat ? "bg-merah" : "bg-hijau"}`} style={{ width: `${persen}%` }} />
          </div>
        )}
      </div>
      {tombol}
      <p className="text-xs leading-snug text-redup">Jatah dicatat sebagai kasbon dan dipotong saat bagi hasil.</p>
    </>
  );
}

/** Dua tombol besar Catat kegiatan / Catat belanja (RANCANGAN §7.2). */
export function TombolCatat({ usahaId }: { usahaId: string }) {
  const gaya = "flex min-h-24 flex-col items-start justify-between gap-2.5 rounded-kartu border border-garis bg-kartu p-3.5 text-left text-tinta no-underline";
  return (
    <div className="grid grid-cols-2 gap-3">
      <Link href={`/k/${usahaId}/catatan/kegiatan`} className={gaya}>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-hijau-muda text-hijau-teks">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 22V11" />
            <path d="M12 11C12 7 9 4 4 4c0 4 3 7 8 7z" />
            <path d="M12 14c0-3 2.5-6 7-6 0 3.5-2.5 6-7 6z" />
          </svg>
        </span>
        <span className="text-[17px] font-extrabold">Catat kegiatan</span>
      </Link>
      <Link href={`/k/${usahaId}/catatan/belanja`} className={gaya}>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-oker-muda text-oker-teks">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="6" width="18" height="13" rx="2" />
            <path d="M3 10h18" />
            <path d="M7 15h4" />
          </svg>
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
  tautanJadwal,
  tombolRambut,
}: {
  panel: PanelHariIni | null;
  tautanJadwal?: { href: string; teks: string } | null;
  tombolRambut?: (u: PanelHariIni["unit"][number]) => ReactNode;
}) {
  if (!panel || (!panel.unit.length && !panel.jadwal.length)) return null;
  return (
    <section className={KARTU}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-extrabold">{panel.judul}</h2>
        {tautanJadwal && (
          <Link href={tautanJadwal.href} className="-my-2 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks">
            {tautanJadwal.teks}
          </Link>
        )}
      </div>
      {panel.unit.length > 0 && (
        <ul className="flex flex-col divide-y divide-[#e8ebe3]">
          {panel.unit.map((x) => {
            const tombol = x.rambut && tombolRambut ? tombolRambut(x) : null;
            return (
              <li key={x.unit_id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-2.5">
                <PilLahan kode={x.lahan} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-bold">
                    {x.umur != null ? `${x.umur} ${panel.istilah_umur ?? "hari"}` : "Umur belum diketahui"}
                    {x.fase ? ` · ${x.fase}` : ""}
                  </span>
                  {x.panen && <span className="text-sm text-redup">{x.panen}</span>}
                </div>
                {tombol && <div className="shrink-0">{tombol}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {/* Temuan walkthrough S-3: lahan ikut yang belum bertanggal tanam; tautan hanya bila boleh catat_tanam. */}
      {panel.tanpa_tanggal && panel.tanpa_tanggal.lahan.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-redup">
          <span>{`Belum ada tanggal tanam: ${panel.tanpa_tanggal.lahan.join(", ")}`}</span>
          {panel.tanpa_tanggal.href && (
            <Link href={panel.tanpa_tanggal.href} className="inline-flex min-h-11 items-center font-bold text-hijau-teks">
              Isi ›
            </Link>
          )}
        </p>
      )}
      {panel.jadwal.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">Terjadwal hari ini</h3>
          <ul className="flex flex-col gap-2">
            {panel.jadwal.map((j, i) => (
              <li key={i} className="flex items-start gap-3">
                <PilLahan kode={j.lahan} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-bold">{j.uraian}</span>
                  {j.keterangan && <span className="text-sm text-redup">{j.keterangan}</span>}
                  {j.status_catat && <ChipStatusCatat status={j.status_catat} />}
                </div>
                {/* Tahap 6 W-4: Catat dari jadwal menaut catatan ke baris ini; hilang sesudah tertaut. */}
                {j.href_catat && (
                  <Link
                    href={j.href_catat}
                    className="-my-1 inline-flex min-h-11 shrink-0 items-center rounded-xl border border-garis px-3 text-sm font-bold text-hijau-teks no-underline"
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
      className={`inline-flex min-h-6 items-center self-start rounded-full px-2.5 text-xs font-extrabold ${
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
    <p role="status" className="rounded-kartu border border-garis bg-info-muda px-4 py-3 text-[15px] font-semibold text-info-teks">
      {TEKS_SPANDUK_BELUM_SIAP.judul}. {TEKS_SPANDUK_BELUM_SIAP.ket}
    </p>
  );
}

export function PilLahan({ kode }: { kode: string | null }) {
  return (
    <span className="flex h-7 min-w-9 shrink-0 items-center justify-center rounded-full bg-hijau-muda px-2 text-[13px] font-extrabold text-hijau-teks">{kode ?? "Umum"}</span>
  );
}

const GAYA_TANDA: Record<EntriHariIni["tanda"], string> = {
  KEG: "bg-hijau-muda text-hijau-teks",
  BLJ: "bg-oker-muda text-oker-teks",
  PRB: "bg-info-muda text-info-teks",
};

/** Entri hari ini (sendiri), bisa diketuk untuk diubah. */
export function DaftarEntri({ entri }: { entri: EntriHariIni[] }) {
  return (
    <section className={KARTU}>
      <h2 className="text-base font-extrabold">Entri hari ini</h2>
      {entri.length === 0 ? (
        <p className="text-[15px] text-redup">Belum ada entri hari ini. Catatan kegiatan dan belanja akan muncul di sini.</p>
      ) : (
        <ul className="flex flex-col">
          {entri.map((e) => (
            <li key={e.id} className="border-t border-[#e8ebe3] first:border-t-0">
              <Link href={e.href} className="flex min-h-14 items-center gap-3 py-2.5 text-tinta no-underline">
                <span className={`flex h-9 w-11 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${GAYA_TANDA[e.tanda]}`}>{e.tanda}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-extrabold">{e.judul}</span>
                  {e.rinci && <span className="truncate text-[13px] text-redup">{e.rinci}</span>}
                </span>
                {e.nilai != null && <span className="num whitespace-nowrap text-[15px] font-extrabold">{formatRupiah(e.nilai)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
