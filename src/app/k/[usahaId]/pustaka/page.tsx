import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { konteksKini } from "@/app/_server/sesi";
import { ambilModul } from "@/inti/kontrak/modul";
import { formatAngka } from "@/inti/angka";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { JudulHalaman, Kartu } from "@/ui/dasar";
import { IkonBuka } from "@/ui/ikon";
import { muatPustaka, potongPustaka } from "@/modul/tanaman/tampil";
import type { DtoPustaka } from "@/modul/tanaman/tampil/jenis";
import { kosongPustaka } from "@/modul/tanaman/tampil/teks";
import { TabLahan } from "../lahan/_bagian/tab-lahan";
import { SaringPustaka } from "./saring";

export const metadata: Metadata = { title: "Pustaka" };

/**
 * Pustaka budidaya (rancangan Tahap 5 §5.1, §6.2; catatan-layar §4.6; keputusan kritik ux W-4). Terlihat semua peran;
 * "Ubah di Pengaturan" hanya Pemodal (href dari proyektor).
 *
 * - Halaman server tanpa mesin hitung: pustaka dan templat dibaca lewat `muatPustaka` (lapisan akses) dan dipotong
 *   `potongPustaka`, jadi `konteksKini` cukup (tidak memanggil `hitungKini`). Kebun bermodul lain → 404.
 * - Ke pulau klien (`SaringPustaka`) hanya `dto.halaman`.
 * - Urutan DOM (375 px): judul → tab → daftar halaman (saringan judul) → templat timeline (dapat dibuka per templat) →
 *   tautan ubah. Laptop: daftar halaman 320 px di samping templat. Tabel templat di dalam `overflow-x-auto`.
 */
export default async function HalamanPustaka({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();

  const modul = ambilModul(kx.usaha.modul);
  const unitJamak = modul?.istilah.unit_jamak ?? "Lahan";
  const p = penontonDari(kx);
  const dto = potongPustaka(p, await muatPustaka(kx));
  const kosong = dto.halaman.length === 0 && dto.templat.length === 0;
  const peran = p.peran === "pemodal" ? "pemodal" : "pengelola";
  const istilah = { umur: modul?.layar?.istilahUmur?.singkat ?? "", ukuran: modul?.istilah.satuan_ukuran ?? "m²" };

  return (
    <>
      <JudulHalaman judul="Pustaka budidaya" keterangan="Budidaya · Panduan & templat" />
      <TabLahan dasar={`/k/${kx.usaha_id}`} aktif="pustaka" labelUnit={unitJamak} />

      {dto.href_ubah && (
        <div className="flex justify-end">
          <Link href={dto.href_ubah} className="inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks">
            Ubah di Pengaturan ›
          </Link>
        </div>
      )}

      {kosong ? (
        <Kartu judul="Belum ada pustaka budidaya">
          <p className="text-base text-redup">{kosongPustaka(peran)}</p>
        </Kartu>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
          <section className="flex min-w-0 flex-col gap-3" aria-labelledby="judul-halaman-pustaka">
            <h2 id="judul-halaman-pustaka" className="text-lg font-extrabold leading-tight">
              Halaman
            </h2>
            {dto.halaman.length > 0 ? (
              <SaringPustaka halaman={dto.halaman} />
            ) : (
              <p className="text-base text-redup">{kosongPustaka(peran)}</p>
            )}
          </section>
          <section className="flex min-w-0 flex-col gap-3" aria-labelledby="judul-templat-pustaka">
            <h2 id="judul-templat-pustaka" className="text-lg font-extrabold leading-tight">
              Templat timeline
            </h2>
            {dto.templat.length > 0 ? (
              dto.templat.map((t) => <KartuTemplat key={t.id} templat={t} istilah={istilah} />)
            ) : (
              <p className="text-base text-redup">Belum ada templat timeline.</p>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function teksDosis(r: DtoPustaka["templat"][number]["baris"][number]): string | null {
  if (r.dosis == null) return r.bahan;
  return [r.bahan, formatAngka(r.dosis), r.satuan].filter(Boolean).join(" ");
}

/** Satu templat: ringkas tertutup, isi baris saat dibuka (ponsel: daftar bertumpuk; laptop: tabel). */
function KartuTemplat({ templat: t, istilah }: { templat: DtoPustaka["templat"][number]; istilah: { umur: string; ukuran: string } }) {
  return (
    <details className="group min-w-0 rounded-kartu border-2 border-rangka bg-kartu">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-extrabold break-words">{t.nama}</span>
          <span className="text-sm text-redup">{[t.komoditas, `${formatAngka(t.banyak, 0)} baris`].filter(Boolean).join(" · ")}</span>
        </span>
        <IkonBuka className="shrink-0 text-redup transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-garis px-4 py-3">
        {t.baris.length === 0 ? (
          <p className="text-sm text-redup">Templat ini belum punya baris.</p>
        ) : (
          <>
            <ol className="flex flex-col divide-y divide-garis md:hidden">
              {t.baris.map((r, i) => (
                <li key={i} className="flex flex-col gap-0.5 py-2">
                  <span className="text-base font-bold break-words">
                    {r.hst != null ? `${[formatAngka(r.hst, 0), istilah.umur].filter(Boolean).join(" ")} · ` : ""}
                    {r.kegiatan || "Kegiatan"}
                  </span>
                  <span className="text-sm text-redup break-words">{[r.fase, teksDosis(r)].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ol>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-rangka text-left text-[13px] text-tinta">
                    <th scope="col" className="py-2 pr-3 text-right font-bold">
                      {istilah.umur || "Umur"}
                    </th>
                    <th scope="col" className="py-2 pr-3 font-bold">
                      Fase
                    </th>
                    <th scope="col" className="py-2 pr-3 font-bold">
                      Kegiatan
                    </th>
                    <th scope="col" className="py-2 font-bold">
                      Bahan dan dosis per 1.000 {istilah.ukuran}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {t.baris.map((r, i) => (
                    <tr key={i} className="border-b border-garis align-top last:border-b-0">
                      <td className="num py-2 pr-3 text-right">{r.hst != null ? formatAngka(r.hst, 0) : "—"}</td>
                      <td className="py-2 pr-3">{r.fase ?? "—"}</td>
                      <td className="py-2 pr-3">{r.kegiatan || "—"}</td>
                      <td className="py-2">{teksDosis(r) ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
