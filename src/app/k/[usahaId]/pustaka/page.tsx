import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { konteksKini } from "@/app/_server/sesi";
import { ambilModul } from "@/inti/kontrak/modul";
import { formatAngka } from "@/inti/angka";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { JudulHalaman, Kartu, Kosong, TautanTombol } from "@/ui/dasar";
import { BelumAda, SEL, SEL_ANGKA, TR_BARIS, TR_KEPALA } from "@/ui/tabel";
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
 * - Urutan DOM (375 px): judul (dengan tombol Ubah di Pengaturan di slot aksi) → tab → daftar halaman (saringan judul)
 *   → templat timeline (kartu lipat per templat). Laptop: daftar halaman 320 px di samping templat. Tabel templat di dalam `overflow-x-auto`.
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
      <JudulHalaman
        judul="Pustaka budidaya"
        ikon="pustaka"
        keterangan="Budidaya"
        aksi={
          dto.href_ubah ? (
            <TautanTombol href={dto.href_ubah} ukuran="padat">
              Ubah di Pengaturan
            </TautanTombol>
          ) : undefined
        }
      />
      <TabLahan dasar={`/k/${kx.usaha_id}`} aktif="pustaka" labelUnit={unitJamak} />

      {kosong ? (
        <Kartu judul="Belum ada pustaka budidaya">
          <Kosong ikon="pustaka">{kosongPustaka(peran)}</Kosong>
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
              <Kartu>
                <Kosong ikon="pustaka">{kosongPustaka(peran)}</Kosong>
              </Kartu>
            )}
          </section>
          <section className="flex min-w-0 flex-col gap-3" aria-labelledby="judul-templat-pustaka">
            <h2 id="judul-templat-pustaka" className="text-lg font-extrabold leading-tight">
              Templat timeline
            </h2>
            {dto.templat.length > 0 ? (
              dto.templat.map((t) => <KartuTemplat key={t.id} templat={t} istilah={istilah} />)
            ) : (
              <Kartu>
                <Kosong ikon="timeline">Belum ada templat timeline.</Kosong>
              </Kartu>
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
    <details className="group min-w-0 rounded-kartu border-2 border-rangka bg-kartu px-4 sm:px-5">
      {/* Kartu lipat (§4.9): `list-none`, penanda bawaan disembunyikan, `IkonBuka` di kanan. */}
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-col">
          <span className="text-lg font-extrabold leading-tight break-words">{t.nama}</span>
          <span className="text-sm text-redup">{t.komoditas ? `${t.komoditas}, ${formatAngka(t.banyak, 0)} baris` : `${formatAngka(t.banyak, 0)} baris`}</span>
        </span>
        <IkonBuka />
      </summary>
      <div className="border-t border-garis pt-3 pb-4">
        {t.baris.length === 0 ? (
          <Kosong padat ikon="timeline">
            Templat ini belum punya baris.
          </Kosong>
        ) : (
          <>
            <ol className="flex flex-col divide-y divide-garis md:hidden">
              {t.baris.map((r, i) => (
                <li key={i} className="flex gap-3 py-2">
                  <span className="num w-16 shrink-0 text-sm font-bold text-redup">
                    {r.hst != null ? [formatAngka(r.hst, 0), istilah.umur].filter(Boolean).join(" ") : <BelumAda />}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-base font-bold break-words">{r.kegiatan || "Kegiatan"}</span>
                    <span className="text-sm text-redup break-words">{[r.fase, teksDosis(r)].filter(Boolean).join(", ")}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className={TR_KEPALA}>
                    <th scope="col" className={SEL_ANGKA}>
                      {istilah.umur || "Umur"}
                    </th>
                    <th scope="col" className={SEL}>
                      Fase
                    </th>
                    <th scope="col" className={SEL}>
                      Kegiatan
                    </th>
                    <th scope="col" className={SEL}>
                      Bahan dan dosis per 1.000 {istilah.ukuran}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {t.baris.map((r, i) => (
                    <tr key={i} className={`${TR_BARIS} align-top last:border-b-0`}>
                      <td className={SEL_ANGKA}>{r.hst != null ? formatAngka(r.hst, 0) : <BelumAda />}</td>
                      <td className={SEL}>{r.fase ?? <BelumAda />}</td>
                      <td className={SEL}>{r.kegiatan || <BelumAda />}</td>
                      <td className={SEL}>{teksDosis(r) ?? <BelumAda />}</td>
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
