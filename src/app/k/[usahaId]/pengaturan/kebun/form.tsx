"use client";
import { Isian } from "@/ui/dasar";
import { FormAksi, type HasilAksi } from "@/ui/form-aksi";
import { LabelIsian } from "@/ui/galat-isian";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

/** Nama dan lokasi kebun (§5.8): satu tombol simpan rata kiri; isian diperiksa server (`noValidate`, §5.5). */
export function FormKebun({ aksi, nama, lokasi }: { aksi: Aksi; nama: string; lokasi: string }) {
  return (
    <FormAksi aksi={aksi} tombol="Simpan" rataKiri noValidate>
      {(hasil) => (
        <>
          <LabelIsian nama="nama" judul="Nama kebun" wajib bantuan="2 sampai 80 huruf. Tampil di bagian atas setiap halaman.">
            <Isian name="nama" maxLength={80} defaultValue={hasil?.nilai?.nama ?? nama} />
          </LabelIsian>
          <LabelIsian nama="lokasi" judul="Lokasi" bantuan="Boleh dikosongkan. Misalnya: Desa …, Kabupaten ….">
            <Isian name="lokasi" maxLength={120} defaultValue={hasil?.nilai?.lokasi ?? lokasi} />
          </LabelIsian>
        </>
      )}
    </FormAksi>
  );
}
