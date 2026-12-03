import type { Metadata } from "next";
import { JudulHalaman } from "@/ui/dasar";
import { EditorDaftar } from "../_editor/editor";

export const metadata: Metadata = { title: "Tahun usaha dan musim" };

/** Tahun usaha dan musim (RANCANGAN §5.3 tabel `tahun_usaha` dan `siklus`). */
export default async function HalamanMusim({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  return (
    <>
      <div className="flex flex-col gap-2">
        <JudulHalaman judul="Tahun usaha dan musim" keterangan="Pengaturan · Kebun" />
        <p className="max-w-3xl text-[15px] text-redup">
          Setiap musim berada di dalam satu tahun usaha. Transaksi dan kegiatan dicatat ke musim, dan laba serta bagi hasil dihitung per musim.
        </p>
      </div>
      <EditorDaftar kode="tahun-usaha" usahaId={usahaId} tampilJudul />
      <EditorDaftar kode="musim" usahaId={usahaId} tampilJudul />
    </>
  );
}
