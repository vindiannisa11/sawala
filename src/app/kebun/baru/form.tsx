"use client";
import { useActionState } from "react";
import { aksiBuatKebun } from "./aksi";
import { Isian, Label, Pesan } from "@/ui/dasar";
import { TombolKirim } from "@/ui/form-aksi";
import { IsianKunci, useKunciSesudahOk } from "@/ui/draf/isian-kirim";

type PilihanIsi = { kode: string; nama: string; keterangan: string };

export function FormKebunBaru({ pilihan }: { pilihan: PilihanIsi[] }) {
  const [hasil, kirim] = useActionState(aksiBuatKebun, null);
  // Satu kebun per kunci: kiriman ulang (useOffline, ketukan ganda) membuka kebun yang sama, bukan kebun kedua.
  const kunci = useKunciSesudahOk(hasil);
  const semua: PilihanIsi[] = [
    ...pilihan,
    { kode: "kosong", nama: "Mulai kosong", keterangan: "Tanpa kategori, bahan, dan daftar pilihan. Semua diisi sendiri." },
  ];
  const terpilih = hasil?.nilai?.isi_awal ?? semua[0].kode;
  return (
    <form action={kirim} className="flex flex-col gap-4 rounded-kartu border border-garis bg-kartu p-5">
      <IsianKunci kunci={kunci} />
      <Label judul="Nama kebun" wajib>
        <Isian name="nama" required minLength={2} maxLength={80} defaultValue={hasil?.nilai?.nama} placeholder="Kebun Gantar" />
      </Label>
      <Label judul="Lokasi" bantuan="Boleh dikosongkan.">
        <Isian name="lokasi" maxLength={120} defaultValue={hasil?.nilai?.lokasi} placeholder="Desa, kecamatan" />
      </Label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-bold">Isi awal</legend>
        <p className="text-xs text-redup">Daftar pilihan yang langsung tersedia. Sesudah kebun dibuat, semuanya bisa diubah, ditambah, atau dinonaktifkan.</p>
        {semua.map((s) => (
          <label key={s.kode} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[10px] border border-garis bg-white p-3 has-[:checked]:border-hijau">
            <input type="radio" name="isi_awal" value={s.kode} defaultChecked={s.kode === terpilih} className="mt-0.5 h-5 w-5 shrink-0 accent-hijau" />
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-bold">{s.nama}</span>
              <span className="text-sm text-redup">{s.keterangan}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      <TombolKirim>Buat kebun</TombolKirim>
    </form>
  );
}
