/**
 * Kembaran tabel tiap grafik (komponen server; catatan-grafik §2 "Tabel"): `<details>` "Lihat sebagai tabel" yang
 * bekerja tanpa JS. `<caption>`, `<th scope="col">`, sel pertama tiap baris `<th scope="row">`, angka rata kanan
 * dengan `.num` (tabular-nums hanya di kolom angka).
 *
 * Cetak (Tahap 6 D-23): `beforeprint` membuka `<details>`, jadi tabel ini tercetak di bawah grafiknya (jaminan untuk
 * kertas hitam-putih); ringkasan "Lihat sebagai tabel" tidak dicetak (`data-cetak-sembunyi`) dan kolom label boleh
 * pindah baris.
 */
import type { ReactNode } from "react";
import { IkonBuka } from "../ikon";
import { WadahGulirTabel } from "../tabel-gulir";
import { nilaiAtauBelumAda } from "../tabel";

export type KolomTabel = { judul: string; angka?: boolean };
export type BarisTabel = { kunci: string; sel: ReactNode[] };

export function TabelGrafik({
  caption,
  kolom,
  baris,
  kaki,
}: {
  caption: string;
  kolom: readonly KolomTabel[];
  baris: readonly BarisTabel[];
  /** Baris jumlah (tfoot), sel sejajar `kolom`. */
  kaki?: ReactNode[] | null;
}) {
  const rata = (i: number) => (kolom[i]?.angka ? "num text-right" : "text-left");
  return (
    <details className="group/tabel border-t border-garis pt-1 text-sm">
      {/* Lipatan sekunder (§4.9): `list-none`, penanda bawaan disembunyikan, `IkonBuka` di kanan. Grup bernama agar panah
          tidak ikut berputar saat kartu lipat pembungkusnya (`wadah.tsx`) terbuka. */}
      <summary
        data-cetak-sembunyi=""
        className="-my-1.5 flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-redup [&::-webkit-details-marker]:hidden"
      >
        Lihat sebagai tabel
        <IkonBuka className="flex-none text-redup transition-transform group-open/tabel:rotate-180" />
      </summary>
      {/* Tabel lebar (§3.4 butir 2): kembaran grafik berkolom 5 sampai 8 meluap di HP 390px, jadi tepi kanannya
          memudar selama masih ada kolom di kanan (`WadahGulirTabel`, satu sumber dengan `Tabel lebar`). Tetap tabel di
          HP karena grafiknya sendiri sudah rupa HP (§3.5 butir 4). */}
      <WadahGulirTabel>
        <table className="w-full border-collapse text-sm">
          <caption className="pb-2 text-left text-xs text-redup">{caption}</caption>
          <thead>
            <tr className="border-b-2 border-rangka">
              {kolom.map((k, i) => (
                <th key={k.judul} scope="col" className={`whitespace-nowrap px-2 py-1.5 font-bold ${rata(i)}${i === 0 ? " print:whitespace-normal" : ""}`}>
                  {k.judul}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baris.map((b) => (
              <tr key={b.kunci} className="border-b border-garis">
                {b.sel.map((s, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="whitespace-nowrap px-2 py-1.5 text-left font-semibold print:whitespace-normal">
                      {s}
                    </th>
                  ) : (
                    <td key={i} className={`whitespace-nowrap px-2 py-1.5 ${rata(i)}`}>
                      {nilaiAtauBelumAda(s)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
          {kaki && (
            <tfoot>
              <tr className="font-bold">
                {kaki.map((s, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="whitespace-nowrap px-2 py-1.5 text-left">
                      {s}
                    </th>
                  ) : (
                    <td key={i} className={`whitespace-nowrap px-2 py-1.5 ${rata(i)}`}>
                      {nilaiAtauBelumAda(s)}
                    </td>
                  ),
                )}
              </tr>
            </tfoot>
          )}
        </table>
      </WadahGulirTabel>
    </details>
  );
}
