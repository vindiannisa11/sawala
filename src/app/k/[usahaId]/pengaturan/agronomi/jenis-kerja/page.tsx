import type { Metadata } from "next";
import { JudulHalaman } from "@/ui/dasar";
import { konfigDaftar } from "../../_editor/konfigurasi";
import { EditorDaftar } from "../../_editor/editor";
import { gerbangAgronomi } from "../parameter/_bagian/muat";

export const metadata: Metadata = { title: "Jenis kerja" };

/**
 * Pengaturan › Agronomi › Jenis kerja (rancangan Tahap 5 §6.2, D-18; keputusan kritik ux W-5). Penyunting daftar umum
 * (`EditorDaftar`) dengan entri `jenis-kerja` (kelompok "agronomi"); rute umum `daftar/[daftar]` menolak kelompok lain
 * selain "daftar", jadi halaman ini yang memasangnya. "Sudah dipakai → nonaktifkan saja" bawaan penyunting.
 *
 * Hanya Pemodal dengan `atur_usaha` (diperiksa di sini); kebun bermodul lain → 404. Tidak memanggil mesin hitung.
 */
export default async function HalamanJenisKerja({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const kx = await gerbangAgronomi(usahaId);
  if (!kx) return null;
  const sp = await searchParams;
  const k = konfigDaftar("jenis-kerja")!;
  return (
    <>
      <div className="flex flex-col gap-2">
        <JudulHalaman judul={k.judul} keterangan="Pengaturan" ikon="kegiatan" ikonSelalu />
        <p className="max-w-3xl text-base text-redup">{k.keterangan}</p>
      </div>
      <EditorDaftar kode="jenis-kerja" usahaId={usahaId} tampilNonaktif={sp.nonaktif === "1"} />
    </>
  );
}
