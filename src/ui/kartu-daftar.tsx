/**
 * Kartu daftar berkepala (§4.6): daftar yang dikelompokkan (per tanggal di Catatan, per jenis di Kasbon) di dalam
 * `Kartu`, judul di kiri dan ringkasan di slot `aksi` kanan (`num text-sm font-bold text-redup`: *1 entri, Rp 150.000*).
 * Baris (`<li>` dari pemanggil) dipisah `divide-y divide-garis`, kepala dipisah garis tipis di atas daftar. Bila daftar
 * kosong, `kosong` (biasanya `Kosong`) tampil sebagai ganti daftar. `catatan`: kalimat kaki `text-[13px] text-redup`.
 * Komponen server dan klien tanpa status.
 */
import type { ReactNode } from "react";
import { Kartu } from "./dasar";
import type { NadaKotak, NamaIkon } from "./ikon";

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
    <Kartu judul={judul} ikon={ikon} nadaIkon={nadaIkon} aksi={ringkasan != null ? <span className="num text-sm font-bold text-redup">{ringkasan}</span> : undefined}>
      {kosong ?? <ul className="-mb-2 flex flex-col divide-y divide-garis border-t border-garis">{children}</ul>}
      {catatan && <p className="text-[13px] text-redup">{catatan}</p>}
    </Kartu>
  );
}
