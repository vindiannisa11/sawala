"use client";
import { useActionState } from "react";
import { aksiTautanAturUlang, aksiUndangPemodal } from "./aksi";
import { Isian, Label, Pesan } from "@/ui/dasar";
import { TombolKirim } from "@/ui/form-aksi";
import { KotakTautan } from "@/ui/salin";
import { IsianKunci, useKunciSesudahOk } from "@/ui/draf/isian-kirim";

export function FormUndangPemodal() {
  const [hasil, kirim] = useActionState(aksiUndangPemodal, null);
  // Satu undangan per kunci: kiriman ulang (useOffline) tidak membuat undangan kedua.
  const kunci = useKunciSesudahOk(hasil);
  return (
    <div className="flex flex-col gap-3">
      <form action={kirim} className="flex flex-col gap-4">
        <IsianKunci kunci={kunci} />
        <Label judul="Nama calon Pemodal" bantuan="Boleh dikosongkan. Nama ini mengisi awal formulir pendaftaran.">
          <Isian name="nama" autoComplete="off" maxLength={80} />
        </Label>
        {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
        <TombolKirim>Buat tautan undangan</TombolKirim>
      </form>
      {hasil?.ok && hasil.nilai?.tautan && (
        <>
          {hasil.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
          <KotakTautan key={hasil.nilai.tautan} tautan={hasil.nilai.tautan} pesanWa="Undangan membuat kebun di Sawala. Buka tautan ini untuk membuat akun (berlaku 7 hari):" />
        </>
      )}
    </div>
  );
}

export function FormTautanAturUlang() {
  const [hasil, kirim] = useActionState(aksiTautanAturUlang, null);
  const kunci = useKunciSesudahOk(hasil);
  return (
    <div className="flex flex-col gap-3">
      <form action={kirim} className="flex flex-col gap-4">
        <IsianKunci kunci={kunci} />
        <Label judul="Email atau nomor HP akun" wajib>
          <Isian name="pengenal" autoComplete="off" inputMode="email" required maxLength={254} defaultValue={hasil?.nilai?.pengenal} placeholder="0812xxxxxxxx" />
        </Label>
        {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
        <TombolKirim>Buat tautan atur ulang</TombolKirim>
      </form>
      {hasil?.ok && hasil.nilai?.tautan && (
        <>
          {hasil.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
          <KotakTautan key={hasil.nilai.tautan} tautan={hasil.nilai.tautan} pesanWa="Tautan atur ulang kata sandi Sawala (berlaku 24 jam):" />
        </>
      )}
    </div>
  );
}
