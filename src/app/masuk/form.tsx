"use client";
import { useActionState } from "react";
import { aksiMasuk } from "./aksi";
import { Isian, Label, Pesan } from "@/ui/dasar";
import { TombolKirim } from "@/ui/form-aksi";

export function FormMasuk({ lanjut }: { lanjut: string }) {
  const [hasil, kirim] = useActionState(aksiMasuk, null);
  return (
    <form action={kirim} className="flex flex-col gap-4 rounded-kartu border border-garis bg-kartu p-5">
      <input type="hidden" name="lanjut" value={lanjut} />
      <Label judul="Email atau nomor HP">
        <Isian name="pengenal" autoComplete="username" inputMode="email" required defaultValue={hasil?.nilai?.pengenal} placeholder="0812xxxxxxxx" />
      </Label>
      <Label judul="Kata sandi">
        <Isian name="sandi" type="password" autoComplete="current-password" required />
      </Label>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      <TombolKirim>Masuk</TombolKirim>
      <p className="text-sm text-redup">Lupa kata sandi? Minta tautan atur ulang kepada Pemodal kebun Anda.</p>
    </form>
  );
}
