import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { konteksKini } from "@/app/_server/sesi";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { muatHalamanPustaka, potongHalamanPustaka } from "@/modul/tanaman/tampil";
import { hrefPustaka } from "@/modul/tanaman/tampil/tujuan";
import { paragrafPustaka } from "../paragraf";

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
    <article className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-4">
      <Link href={hrefPustaka(`/k/${kx.usaha_id}`)} className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-hijau-teks">
        ‹ Pustaka
      </Link>
      <h1 className="text-2xl font-extrabold tracking-tight break-words">{dto.judul}</h1>
      <div className="flex flex-col gap-3 text-base leading-relaxed">
        {paragrafPustaka(dto.isi).map((p, i) => (
          <p key={i} className="whitespace-pre-line break-words">
            {p}
          </p>
        ))}
      </div>
      {dto.sumber && <p className="text-sm text-redup break-words">Sumber: {dto.sumber}</p>}
      {dto.href_ubah && (
        <Link href={dto.href_ubah} className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-hijau-teks">
          Ubah di Pengaturan
        </Link>
      )}
    </article>
  );
}
