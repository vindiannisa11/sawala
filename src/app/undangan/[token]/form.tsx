"use client";
import { aksiDaftar } from "./aksi";
import { Isian, Kartu } from "@/ui/dasar";
import { IsianSandi } from "@/ui/sandi";
import { FormAksi } from "@/ui/form-aksi";
import { LabelIsian } from "@/ui/galat-isian";

/** Formulir daftar lewat undangan. Isian diperiksa aksi dengan pesan berbahasa Indonesia (§5.5). */
export function FormDaftar({ token, namaUsulan, sandiMin, tombol }: { token: string; namaUsulan: string; sandiMin: number; tombol: string }) {
  return (
    <Kartu>
      <FormAksi aksi={aksiDaftar} noValidate tombol={tombol} labelProses="Membuat akun…">
        {(hasil) => (
          <>
            <input type="hidden" name="token" value={token} />
            <LabelIsian nama="nama" judul="Nama" wajib>
              <Isian name="nama" autoComplete="name" required minLength={2} maxLength={80} defaultValue={hasil?.nilai?.nama ?? namaUsulan} />
            </LabelIsian>
            <LabelIsian nama="pengenal" judul="Email atau nomor HP" wajib bantuan="Dipakai untuk masuk ke Sawala.">
              <Isian
                name="pengenal"
                autoComplete="username"
                inputMode="text"
                required
                maxLength={254}
                defaultValue={hasil?.nilai?.pengenal}
                placeholder="0812xxxxxxxx"
              />
            </LabelIsian>
            <LabelIsian nama="sandi" judul="Kata sandi" wajib bantuan={`Minimal ${sandiMin} karakter.`}>
              <IsianSandi name="sandi" autoComplete="new-password" required minLength={sandiMin} maxLength={200} />
            </LabelIsian>
            <LabelIsian nama="ulangi" judul="Ulangi kata sandi" wajib>
              <IsianSandi name="ulangi" autoComplete="new-password" required minLength={sandiMin} maxLength={200} />
            </LabelIsian>
          </>
        )}
      </FormAksi>
    </Kartu>
  );
}
