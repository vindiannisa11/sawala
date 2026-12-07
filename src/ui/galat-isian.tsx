"use client";
/**
 * Galat satu isian (§5.5). Pembungkus formulir (`FormAksi`, `FormLembar`, `FormTL`, `FormDraf`) menyediakan galat
 * terakhir beserta nama isiannya (`HasilAksi.isian`, atau `periksa` yang mengembalikan `{ pesan, isian }`); isian di
 * dalamnya membaca lewat `useGalatIsian(nama)` dan meneruskan hasilnya ke `Label galat idGalat` dan `Isian idGalat`
 * (atau `galat` pada `IsianRupiah`/`IsianDesimal`/`PilihanTombol`).
 *
 * Galat yang tidak menyangkut satu isian tetap `Pesan` tingkat formulir.
 */
import { cloneElement, createContext, isValidElement, useContext, useId, type ReactElement, type ReactNode } from "react";
import { Label } from "./dasar";

export type GalatIsian = { isian: string; pesan: string } | null;

const KonteksGalatIsian = createContext<GalatIsian>(null);

export function PenyediaGalatIsian({ galat, children }: { galat: GalatIsian; children: ReactNode }) {
  return <KonteksGalatIsian.Provider value={galat}>{children}</KonteksGalatIsian.Provider>;
}

/**
 * Galat isian bernama `nama`, bila galat terakhir formulir menyangkut isian itu. `idGalat` selalu stabil; pasang di
 * `Label idGalat` dan di isiannya hanya bila `galat` terisi (`idIsian`).
 */
export function useGalatIsian(nama: string): { galat?: string; idGalat: string; idIsian?: string } {
  const g = useContext(KonteksGalatIsian);
  const idGalat = useId();
  const galat = g && g.isian === nama ? g.pesan : undefined;
  return { galat, idGalat, idIsian: galat ? idGalat : undefined };
}

/** Fokus ke isian bernama `nama` di formulir `form` (sesudah galat isian tampil). */
export function fokusIsian(form: HTMLFormElement | null, nama: string | undefined) {
  if (!form || !nama) return;
  const el = form.elements.namedItem(nama);
  const sasaran = el instanceof RadioNodeList ? (el[0] as HTMLElement | undefined) : (el as HTMLElement | null);
  sasaran?.focus?.({ preventScroll: false });
}

/**
 * `Label` (§4.3) yang membaca galat isian `nama` dari formulir terdekat (§5.5). Anaknya satu isian (`Isian`, `Pilih`,
 * `IsianSandi`, atau elemen `<input>`/`<textarea>`): saat salah, `aria-invalid` dan `aria-describedby` dipasang padanya.
 * Bisa dipakai dari Server Component. Bentuk fungsi `{(g) => <Isian idGalat={g} />}` untuk isian yang perlu `idGalat`
 * sendiri (hanya dari Client Component).
 */
export function LabelIsian({
  nama,
  judul,
  bantuan,
  wajib,
  children,
}: {
  nama: string;
  judul: ReactNode;
  bantuan?: ReactNode;
  wajib?: boolean;
  children: ReactElement<{ "aria-invalid"?: unknown; "aria-describedby"?: string }> | ((idGalat: string | undefined) => ReactNode);
}) {
  const { galat, idGalat, idIsian } = useGalatIsian(nama);
  let isi: ReactNode;
  if (typeof children === "function") isi = children(idIsian);
  else if (idIsian && isValidElement(children)) {
    const lama = children.props["aria-describedby"];
    isi = cloneElement(children, { "aria-invalid": true, "aria-describedby": lama ? `${lama} ${idIsian}` : idIsian });
  } else isi = children;
  return (
    <Label judul={judul} bantuan={bantuan} wajib={wajib} galat={galat} idGalat={idGalat}>
      {isi}
    </Label>
  );
}
