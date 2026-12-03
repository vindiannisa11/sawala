"use client";
import { useActionState } from "react";
import { aksiDaftar } from "./aksi";
import { Isian, Label, Pesan } from "@/ui/dasar";
import { TombolKirim } from "@/ui/form-aksi";

export function FormDaftar({ token, namaUsulan, sandiMin, tombol }: { token: string; namaUsulan: string; sandiMin: number; tombol: string }) {
  const [hasil, kirim] = useActionState(aksiDaftar, null);
  return (
    <form action={kirim} className="flex flex-col gap-4 rounded-kartu border border-garis bg-kartu p-5">
      <input type="hidden" name="token" value={token} />
      <Label judul="Nama" wajib>
        <Isian name="nama" autoComplete="name" required minLength={2} maxLength={80} defaultValue={hasil?.nilai?.nama ?? namaUsulan} />
      </Label>
      <Label judul="Email atau nomor HP" wajib bantuan="Dipakai untuk masuk ke Sawala.">
        <Isian
          name="pengenal"
          autoComplete="username"
          inputMode="email"
          required
          maxLength={254}
          defaultValue={hasil?.nilai?.pengenal}
          placeholder="0812xxxxxxxx"
        />
      </Label>
      <Label judul="Kata sandi" wajib bantuan={`Minimal ${sandiMin} karakter.`}>
        <Isian name="sandi" type="password" autoComplete="new-password" required minLength={sandiMin} maxLength={200} />
      </Label>
      <Label judul="Ulangi kata sandi" wajib>
        <Isian name="ulangi" type="password" autoComplete="new-password" required minLength={sandiMin} maxLength={200} />
      </Label>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      <TombolKirim>{tombol}</TombolKirim>
    </form>
  );
}
