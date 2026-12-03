import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JudulHalaman } from "@/ui/dasar";
import { konfigDaftar } from "../../_editor/konfigurasi";
import { EditorDaftar } from "../../_editor/editor";

type Params = Promise<{ usahaId: string; daftar: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const k = konfigDaftar((await params).daftar);
  return { title: k?.kelompok === "daftar" ? k.judul : "Daftar pilihan" };
}

/** Penyunting daftar pilihan (RANCANGAN §5.3, §11 Tahap 0). Hanya kode berkelompok "daftar" yang diterima. */
export default async function HalamanDaftar({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId, daftar: kode } = await params;
  const k = konfigDaftar(kode);
  if (!k || k.kelompok !== "daftar") notFound();
  const sp = await searchParams;
  return (
    <>
      <div className="flex flex-col gap-2">
        <JudulHalaman judul={k.judul} keterangan="Pengaturan · Daftar pilihan" />
        <p className="max-w-3xl text-[15px] text-redup">{k.keterangan}</p>
      </div>
      <EditorDaftar kode={k.kode} usahaId={usahaId} tampilNonaktif={sp.nonaktif === "1"} />
    </>
  );
}
