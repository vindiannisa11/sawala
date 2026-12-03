"use client";
import { useActionState } from "react";
import { Isian, Label, Pesan } from "@/ui/dasar";
import { TombolKirim, type HasilAksi } from "@/ui/form-aksi";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export function FormKebun({ aksi, nama, lokasi }: { aksi: Aksi; nama: string; lokasi: string }) {
  const [hasil, kirim] = useActionState(aksi, null);
  return (
    <form action={kirim} className="flex flex-col gap-4">
      <Label judul="Nama kebun" wajib bantuan="2 sampai 80 huruf. Tampil di bagian atas setiap halaman.">
        <Isian name="nama" required minLength={2} maxLength={80} defaultValue={hasil?.nilai?.nama ?? nama} />
      </Label>
      <Label judul="Lokasi" bantuan="Boleh dikosongkan. Misalnya: Desa Gantar, Kabupaten Indramayu.">
        <Isian name="lokasi" maxLength={120} defaultValue={hasil?.nilai?.lokasi ?? lokasi} />
      </Label>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {hasil?.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      <div>
        <TombolKirim>Simpan</TombolKirim>
      </div>
    </form>
  );
}
