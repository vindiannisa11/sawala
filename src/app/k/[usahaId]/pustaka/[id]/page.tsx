import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { konteksKini } from "@/app/_server/sesi";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { muatHalamanPustaka, potongHalamanPustaka } from "@/modul/tanaman/tampil";
import { hrefPustaka } from "@/modul/tanaman/tampil/tujuan";
import { KepalaSubHalaman, TautanTombol, rapatkanRp } from "@/ui/dasar";
import { blokPustaka } from "../paragraf";


export const metadata: Metadata = { title: "Pustaka" };

/**
 * Satu halaman Pustaka (rancangan Tahap 5 §6.2; catatan-layar §4.6). Terlihat semua peran; "Ubah di Pengaturan" hanya
 * Pemodal. Id kebun lain atau tidak ada → 404. Isi dirender sebagai teks biasa (paragraf), tidak pernah sebagai HTML.
 * Tanpa mesin hitung: `konteksKini` lalu `muatHalamanPustaka` (lapisan akses).
 */
export default async function HalamanSatuPustaka({ params }: { params: Promise<{ usahaId: string; id: string }> }) {
  const { usahaId, id } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();
  const dto = potongHalamanPustaka(penontonDari(kx), await muatHalamanPustaka(kx, id));
  if (!dto) notFound();

  return (
    <article className="flex w-full min-w-0 flex-col gap-4">
      <KepalaSubHalaman
        kembali={hrefPustaka(`/k/${kx.usaha_id}`)}
        labelKembali="Kembali ke Pustaka"
        judul={dto.judul}
        keterangan="Pustaka"
        aksi={
          dto.href_ubah ? (
            <TautanTombol href={dto.href_ubah} ukuran="padat">
              Ubah di Pengaturan
            </TautanTombol>
          ) : undefined
        }
      />
      {/* Teks panjang (§4.9): lebar baris dibatasi `max-w-prose`. */}
      <div className="flex max-w-prose flex-col gap-3 text-base leading-relaxed">
        {blokPustaka(dto.isi).map((b, i) =>
          b.jenis === "paragraf" ? (
            <p key={i} className="whitespace-pre-line break-words">
              {rapatkanRp(b.teks)}
            </p>
          ) : b.urut ? (
            <ol key={i} className="flex list-decimal flex-col gap-1.5 pl-5 break-words">
              {b.butir.map((butir, j) => (
                <li key={j}>{rapatkanRp(butir)}</li>
              ))}
            </ol>
          ) : (
            <ul key={i} className="flex list-disc flex-col gap-1.5 pl-5 break-words">
              {b.butir.map((butir, j) => (
                <li key={j}>{rapatkanRp(butir)}</li>
              ))}
            </ul>
          ),
        )}




      </div>
      {dto.sumber && <p className="max-w-prose text-sm text-redup break-words">Sumber: {dto.sumber}</p>}
    </article>
  );
}
