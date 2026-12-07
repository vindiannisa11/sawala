/**
 * Kartu seksi formulir catatan (§5.7 butir 2): `Kartu` berjudul `text-lg font-extrabold` dengan isi berjarak `gap-4`.
 * Satu sumber untuk formulir Belanja, Kegiatan, dan Penjualan. Komponen server dan klien tanpa status.
 */
import type { ReactNode } from "react";
import { Kartu } from "./dasar";

export function KartuSeksi({ judul, children }: { judul: ReactNode; children: ReactNode }) {
  return (
    <Kartu judul={judul}>
      <div className="flex flex-col gap-4">{children}</div>
    </Kartu>
  );
}
