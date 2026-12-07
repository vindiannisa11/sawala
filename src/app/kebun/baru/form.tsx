"use client";
import { useActionState } from "react";
import { aksiBuatKebun } from "./aksi";
import { Isian, Label, Pesan, TautanTombol } from "@/ui/dasar";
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
  // Kebun sudah dibuat dengan peringatan isi awal (rancangan Tahap 6 §3.2): formulir disembunyikan agar tidak terkirim
  // lagi dengan kunci baru (kebun kedua).
  if (hasil?.ok && hasil.nilai?.id) return <PeringatanKebunBaru usahaId={hasil.nilai.id} peringatan={(hasil.nilai.peringatan ?? "").split("\n").filter(Boolean)} />;
  return (
    <form action={kirim} className="flex flex-col gap-4 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <IsianKunci kunci={kunci} />
      <Label judul="Nama kebun" wajib>
        <Isian name="nama" required minLength={2} maxLength={80} defaultValue={hasil?.nilai?.nama} placeholder="Kebun Sawah Utara" />
      </Label>
      <Label judul="Lokasi" bantuan="Boleh dikosongkan.">
        <Isian name="lokasi" maxLength={120} defaultValue={hasil?.nilai?.lokasi} placeholder="Desa, kecamatan" />
      </Label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-base font-bold">Isi awal</legend>
        <p className="text-sm text-redup">Daftar pilihan yang langsung tersedia. Sesudah kebun dibuat, semuanya bisa diubah, ditambah, atau dinonaktifkan.</p>
        {semua.map((s) => (
          <label key={s.kode} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[14px] border-2 border-rangka bg-white p-3 has-[:checked]:bg-hijau-muda has-[:checked]:shadow-tombol">
            <input type="radio" name="isi_awal" value={s.kode} defaultChecked={s.kode === terpilih} className="mt-0.5 h-6 w-6 shrink-0 accent-hijau" />
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-bold">{s.nama}</span>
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

/** Kebun sudah dibuat; peringatan isi awal ditampilkan sekali sebelum lanjut (catatan-akun §2.5). */
export function PeringatanKebunBaru({ usahaId, peringatan }: { usahaId: string; peringatan: string[] }) {
  return (
    <div className="flex flex-col gap-4 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <Pesan ragam="ok">Kebun sudah dibuat. Anda menjadi Pemodalnya.</Pesan>
      <div role="status" className="rounded-xl border-2 border-rangka bg-oker-muda px-3.5 py-3 text-base font-semibold text-oker-teks">
        <p className="font-bold">Sebagian isi awal tidak tersalin:</p>
        <ul className="mt-1 list-disc pl-5">
          {peringatan.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </div>
      <p className="text-sm text-redup">Kekurangannya bisa dilengkapi sendiri di Pengaturan sesudah ini.</p>
      <div>
        <TautanTombol href={`/k/${encodeURIComponent(usahaId)}`} ragam="utama">
          Lanjut ke kebun
        </TautanTombol>
      </div>
    </div>
  );
}
