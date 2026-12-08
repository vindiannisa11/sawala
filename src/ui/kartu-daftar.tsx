/**
 * Kartu daftar berkepala (§4.6): daftar yang dikelompokkan (per tanggal di Catatan, per jenis di Kasbon) di dalam
 * `Kartu`, judul di kiri dan ringkasan di slot `aksi` kanan (`num text-sm font-bold text-redup`: *1 entri, Rp 150.000*).
 * Baris (`<li>` dari pemanggil) dipisah `divide-y divide-garis`, kepala dipisah garis tipis di atas daftar. Bila daftar
 * kosong, `kosong` (biasanya `Kosong`) tampil sebagai ganti daftar. `catatan`: kalimat kaki `text-[13px] text-redup`.
 * Komponen server dan klien tanpa status.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Kartu, rapatkanRp } from "./dasar";
import { GAYA_TANDA, IkonPanah, IkonTanda, type NadaKotak, type NamaIkon } from "./ikon";

/**
 * Baris daftar entri kegiatan/belanja/kasbon (§4.6). Judul dan nominal berbagi baris atas, lalu keping dan
 * keterangan memakai lebar penuh agar kolom nominal di HP tidak menjepit keterangan maupun memotong nomor bukti.
 */
export function BarisEntri({
  href,
  tanda,
  judul,
  nilai,
  nilaiSub,
  keping,
  rinci,
  meta,
}: {
  href?: string | null;
  tanda: keyof typeof GAYA_TANDA;
  judul: ReactNode;
  nilai?: ReactNode;
  nilaiSub?: ReactNode;
  keping?: ReactNode;
  rinci?: string | null;
  meta?: ReactNode;
}) {
  const satuBaris = !keping && !rinci && !nilaiSub && !meta;
  const isi = (
    <>
      <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${satuBaris ? "" : "mt-0.5"} ${GAYA_TANDA[tanda]}`}>
        <IkonTanda tanda={tanda} ukuran={20} />
      </span>
      <span className="flex min-w-0 grow flex-col gap-1">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-base font-extrabold leading-snug text-tinta">{judul}</span>
          {(nilai != null || nilaiSub != null) && (
            <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
              {nilai != null && <span className="num whitespace-nowrap text-base font-extrabold leading-snug text-tinta">{nilai}</span>}
              {nilaiSub != null && <span className="num whitespace-nowrap text-[13px] font-semibold leading-snug text-redup">{nilaiSub}</span>}
            </span>
          )}
        </span>
        {keping && <span className="flex flex-wrap items-center gap-1.5">{keping}</span>}
        {rinci && <span className="text-[13px] leading-snug text-redup">{rapatkanRp(rinci)}</span>}
        {meta && <span className="flex flex-wrap items-center gap-2 pt-0.5">{meta}</span>}
      </span>
      {href && <IkonPanah className={`flex-none text-redup ${satuBaris ? "" : "mt-1"}`} />}
    </>
  );
  const gaya = `flex min-h-14 gap-2.5 py-3 text-tinta no-underline hover:bg-latar sm:-mx-2 sm:gap-3 sm:rounded-xl sm:px-2 ${satuBaris ? "items-center" : "items-start"}`;
  return href ? (
    <Link href={href} className={gaya}>
      {isi}
    </Link>
  ) : (
    <div className={gaya}>{isi}</div>
  );
}

export function KartuDaftar({
  judul,
  ringkasan,
  kosong,
  catatan,
  ikon,
  nadaIkon,
  children,
}: {
  judul: ReactNode;
  ringkasan?: ReactNode;
  /** Diisi bila daftar kosong: tampil sebagai ganti `<ul>`. */
  kosong?: ReactNode;
  catatan?: ReactNode;
  ikon?: NamaIkon;
  nadaIkon?: NadaKotak;
  children?: ReactNode;
}) {
  return (
    <Kartu judul={judul} ikon={ikon} nadaIkon={nadaIkon} aksi={ringkasan != null ? <span className="num basis-full text-sm font-bold text-redup sm:basis-auto">{ringkasan}</span> : undefined}>
      {kosong ?? <ul className="-mb-2 flex flex-col divide-y divide-garis border-t border-garis">{children}</ul>}
      {catatan && <p className="text-[13px] text-redup">{catatan}</p>}
    </Kartu>
  );
}
