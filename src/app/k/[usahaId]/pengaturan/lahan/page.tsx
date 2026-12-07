import type { Metadata } from "next";
import { JudulHalaman } from "@/ui/dasar";
import { konfigDaftar } from "../_editor/konfigurasi";
import { EditorDaftar } from "../_editor/editor";

export const metadata: Metadata = { title: "Lahan" };

/** Pengaturan lahan (RANCANGAN §5.3 tabel `unit`). */
export default async function HalamanLahanPengaturan({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const sp = await searchParams;
  const k = konfigDaftar("lahan")!;
  return (
    <>
      <div className="flex flex-col gap-2">
        <JudulHalaman judul={k.judul} keterangan="Pengaturan" ikon="lahan" ikonSelalu />
        <p className="max-w-3xl text-base text-redup">{k.keterangan}</p>
      </div>
      <EditorDaftar kode="lahan" usahaId={usahaId} tampilNonaktif={sp.nonaktif === "1"} />
    </>
  );
}
