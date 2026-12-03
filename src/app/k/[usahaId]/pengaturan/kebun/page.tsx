import type { Metadata } from "next";
import { ambilModul } from "@/inti/kontrak/modul";
import { konteksKini } from "../../../../_server/sesi";
import { JudulHalaman, Kartu } from "@/ui/dasar";
import { aksiUbahKebun } from "./aksi";
import { FormKebun } from "./form";

export const metadata: Metadata = { title: "Data kebun" };

export default async function HalamanDataKebun({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  // Layout Pengaturan sudah menampilkan pesan untuk Pengelola; halaman ini cukup berhenti sebelum membaca data.
  if (kx.peran !== "pemodal") return null;
  const modul = ambilModul(kx.usaha.modul);
  return (
    <>
      <JudulHalaman judul="Data kebun" keterangan="Pengaturan" />
      <Kartu judul="Nama dan lokasi">
        <FormKebun aksi={aksiUbahKebun.bind(null, usahaId)} nama={kx.usaha.nama} lokasi={kx.usaha.lokasi ?? ""} />
      </Kartu>
      <Kartu judul="Jenis usaha" keterangan="Ditentukan saat kebun dibuat dan tidak bisa diubah.">
        <dl className="grid gap-1 text-[15px]">
          <dt className="text-sm font-bold text-redup">Modul</dt>
          <dd className="font-semibold">{modul?.nama ?? kx.usaha.modul}</dd>
        </dl>
      </Kartu>
    </>
  );
}
