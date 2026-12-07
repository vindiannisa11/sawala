"use client";
import { useActionState } from "react";
import { aksiMasuk } from "./aksi";
import { Isian, Label, Pesan } from "@/ui/dasar";
import { IsianSandi } from "@/ui/sandi";
import { TombolKirim } from "@/ui/form-aksi";

/** Batas panjang sama dengan aksi (W2): 254 untuk email/nomor HP, 200 untuk kata sandi. */
export function FormMasuk({ lanjut }: { lanjut: string }) {
  const [hasil, kirim] = useActionState(aksiMasuk, null);
  return (
    <form action={kirim} className="flex flex-col gap-4 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <input type="hidden" name="lanjut" value={lanjut} />
      <Label judul="Email atau nomor HP">
        <Isian
          name="pengenal"
          autoComplete="username"
          inputMode="text"
          required
          maxLength={254}
          defaultValue={hasil?.nilai?.pengenal}
          placeholder="0812xxxxxxxx"
        />
      </Label>
      <Label judul="Kata sandi">
        <IsianSandi name="sandi" autoComplete="current-password" required maxLength={200} />
      </Label>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      <TombolKirim>Masuk</TombolKirim>
      <p className="text-sm text-redup">
        Lupa kata sandi? Minta tautan atur ulang kepada Pemodal kebun Anda. Pemodal: minta kepada admin situs.
      </p>
    </form>
  );
}
