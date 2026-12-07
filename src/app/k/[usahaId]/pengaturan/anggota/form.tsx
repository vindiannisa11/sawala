"use client";
import { useActionState } from "react";
import { Isian, Label, Pesan, Pilih } from "@/ui/dasar";
import { TombolKirim, type HasilAksi } from "@/ui/form-aksi";
import { KotakTautan } from "@/ui/salin";
import { IsianKirim, useKunciSesudahOk } from "@/ui/draf/isian-kirim";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;
/** Kebun dan akun pengirim untuk kolom kiriman (kunci_kirim, usaha_draf, pengguna_draf). */
type Pengirim = { usahaId: string; penggunaId: string };

/** Formulir undangan. Tautan hanya ditampilkan sekali, dari hasil aksi. */
export function FormUndang({ aksi, pengirim }: { aksi: Aksi; pengirim: Pengirim }) {
  const [hasil, kirim] = useActionState(aksi, null);
  // Satu undangan per kunci: kiriman ulang (useOffline) tidak membuat undangan kedua.
  const kunci = useKunciSesudahOk(hasil);
  const tautan = hasil?.nilai?.tautan;
  return (
    <div className="flex flex-col gap-4">
      <form action={kirim} className="flex flex-col gap-4">
        <IsianKirim kunci={kunci} usahaId={pengirim.usahaId} penggunaId={pengirim.penggunaId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Label judul="Peran" wajib bantuan="Pengelola mencatat kegiatan dan belanja. Pemodal punya akses penuh.">
            <Pilih name="peran" required defaultValue="pengelola">
              <option value="pengelola">Pengelola</option>
              <option value="pemodal">Pemodal</option>
            </Pilih>
          </Label>
          <Label judul="Nama (opsional)" bantuan="Mengisi awal formulir pendaftaran orang yang diundang.">
            <Isian name="nama" maxLength={80} autoComplete="off" />
          </Label>
        </div>
        {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
        <div>
          <TombolKirim>Buat tautan undangan</TombolKirim>
        </div>
      </form>
      {tautan && (
        <div className="flex flex-col gap-2">
          <Pesan ragam="ok">Tautan undangan untuk {hasil?.nilai?.untuk ?? "anggota baru"} sudah dibuat. Berlaku 7 hari.</Pesan>
          <KotakTautan tautan={tautan} pesanWa={hasil?.nilai?.pesan_wa ?? "Undangan bergabung di Sawala."} />
        </div>
      )}
    </div>
  );
}

/** Tombol pembuat tautan atur ulang sandi untuk satu anggota. */
export function FormAturUlang({ aksi, penggunaId, nama, pengirim }: { aksi: Aksi; penggunaId: string; nama: string; pengirim: Pengirim }) {
  const [hasil, kirim] = useActionState(aksi, null);
  const kunci = useKunciSesudahOk(hasil);
  const tautan = hasil?.nilai?.tautan;
  return (
    <div className="flex flex-col gap-2">
      <form action={kirim} className="flex flex-col">
        <IsianKirim kunci={kunci} usahaId={pengirim.usahaId} penggunaId={pengirim.penggunaId} />
        <input type="hidden" name="pengguna_id" value={penggunaId} />
        <TombolKirim ragam="kedua">Buat tautan atur ulang sandi</TombolKirim>
      </form>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {tautan && (
        <div className="flex flex-col gap-2">
          <Pesan ragam="ok">Tautan atur ulang sandi untuk {nama} sudah dibuat. Berlaku 1 hari.</Pesan>
          <KotakTautan tautan={tautan} pesanWa={hasil?.nilai?.pesan_wa ?? "Tautan atur ulang kata sandi Sawala."} />
        </div>
      )}
    </div>
  );
}
